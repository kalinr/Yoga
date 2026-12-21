#!/usr/bin/env python3
"""Check the built site in a headless browser: screenshots of the main pages, and a full run
of the player with a stand-in speech engine that logs what it would say.

    python3 scripts/build.py && python3 scripts/check_site.py

Needs Playwright (pip install playwright) and a Chrome or Chromium. It uses the browser in
$CHROME if set, else /usr/bin/google-chrome if present, else Playwright's own
(`playwright install chromium`). Screenshots go to build/shots/ (gitignored).

Real speech can't be heard or tested headless, so the player runs against a fake
speechSynthesis that "speaks" each sentence in a few milliseconds. What this proves: the
phases run in order, both sides happen, pause freezes the clock, a shared link loads, the left
side mirrors its text, and no page throws a JavaScript error. Listening on real devices is
still needed (docs/notes/hurdles.md, "Reading aloud").
"""

import base64
import functools
import http.server
import json
import os
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "outputs" / "web"
SHOTS = ROOT / "build" / "shots"

FAKE_SPEECH = """
(() => {
  window.__spoken = [];
  let current = null;
  const fake = {
    speaking: false, paused: false, pending: false,
    getVoices: () => [{name: 'Test Voice', lang: 'en-US', default: true, localService: true}],
    speak(u) {
      current = u; this.speaking = true;
      if (u.text.trim()) window.__spoken.push(u.text);
      u.__t = setTimeout(() => {
        if (current === u) { current = null; this.speaking = false; u.onend && u.onend({}); }
      }, Math.min(300, 20 + u.text.length * 2));
    },
    cancel() {
      if (current) { const u = current; current = null; clearTimeout(u.__t); u.onerror && u.onerror({error: 'interrupted'}); }
      this.speaking = false;
    },
    pause() {}, resume() {}, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', {value: fake, configurable: true});
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
})();
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(SITE))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}/"


def share_code(title, steps):
    raw = json.dumps({"t": title, "s": steps}, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def main():
    if not (SITE / "index.html").exists():
        sys.exit("Build first: python3 scripts/build.py")
    SHOTS.mkdir(parents=True, exist_ok=True)
    server, base = serve()
    chrome = os.environ.get("CHROME") or ("/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None)
    problems, errors = [], []

    def expect(ok, what):
        print(("  ok    " if ok else "  FAIL  ") + what)
        if not ok:
            problems.append(what)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda e: errors.append(f"{page.url}: {e}"))

        print("Pages")
        poses = json.loads((SITE / "data" / "poses.json").read_text())["poses"]
        for url in ["index.html", "cards.html", "player.html"] + [f"poses/{x['id']}.html" for x in poses]:
            page.goto(base + url)
            page.wait_for_timeout(150)
            page.screenshot(path=str(SHOTS / (url.replace("/", "-").replace(".html", ".png"))), full_page=True)
        expect(not errors, "no JavaScript errors on any page")

        two_sided = next((x for x in poses if x["sides"] == "both"), None)
        if two_sided:
            page.set_viewport_size({"width": 960, "height": 560})
            page.goto(base + f"poses/{two_sided['id']}.html?embed&side=left")
            text = page.locator(".steps").inner_text()
            right = " ".join(two_sided["steps"])
            expect(("left" in right) == ("right" in text) and ("right" in right) == ("left" in text),
                   f"left side swaps left and right in the steps ({two_sided['id']})")
            page.screenshot(path=str(SHOTS / "embed-left.png"))

        page.set_viewport_size({"width": 1280, "height": 900})
        page.goto(base + "cards.html")
        expect(page.locator(".sheet").count() > 0, "cards page lays out sheets")

        print("Player")
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        ctx.add_init_script(FAKE_SPEECH)
        ctx.add_init_script("try { localStorage.setItem('yoga.settings', JSON.stringify({gap: 1, halfway: 2})) } catch (e) {}")
        pl = ctx.new_page()
        pl.on("pageerror", lambda e: errors.append(f"player: {e}"))
        ids = [x["id"] for x in poses]
        steps = [[ids[0], 1, "both"]]
        if two_sided:
            steps.append([two_sided["id"], 2, "both"])
        steps.append([ids[-1], 3, "both"])
        pl.goto(base + "player.html#p=" + share_code("Check", steps))
        pl.wait_for_timeout(300)
        expect(pl.locator(".step-row").count() == len(steps), "a shared link loads its program")
        pl.click("#btn-play")
        seen, paused_ok = [], None
        t0 = time.time()
        while time.time() - t0 < 60:
            s = pl.evaluate("Yoga.player.state()")
            if not seen or seen[-1] != (s["phase"], s["idx"]):
                seen.append((s["phase"], s["idx"]))
            if paused_ok is None and s["phase"] == "hold" and s["idx"] == len(s["run"]) - 1:
                pl.click("#btn-play")
                pl.wait_for_timeout(400)
                frozen = pl.evaluate("Yoga.player.state()")["left"]
                pl.wait_for_timeout(700)
                paused_ok = abs(pl.evaluate("Yoga.player.state()")["left"] - frozen) < 1
                pl.click("#btn-play")
            if s["phase"] == "done":
                break
            pl.wait_for_timeout(40)
        run_len = len(pl.evaluate("Yoga.player.state()")["run"])
        expect(seen[-1][0] == "done", "the program runs to the end")
        expect(sorted({i for _, i in seen}) == list(range(run_len)), f"every pose and side played ({run_len})")
        expect(bool(paused_ok), "pause freezes the countdown")
        spoken = pl.evaluate("window.__spoken")
        if two_sided:
            expect("Now the left side." in spoken, "the second side is announced")
        expect(spoken[-1].startswith("That's the end"), "the ending is spoken")
        (SHOTS / "spoken.txt").write_text("\n".join(spoken))
        expect(not errors, "no JavaScript errors in the player")
        for e in errors:
            print("    " + e)
        browser.close()
    server.shutdown()
    print(f"\nScreenshots and the spoken script are in {SHOTS.relative_to(ROOT)}/")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
