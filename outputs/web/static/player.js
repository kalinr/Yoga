/* The program builder and player (player.html).

   A program is a list of steps: { pose, hold (seconds), sides: both | right | left }.
   Presets come from data/programs/*.yaml (built into the page as JSON); people can edit them,
   save their own in this browser, or share one as a link (the program rides in the #hash, so
   no server is needed).

   Playing expands the program into a run of items (a two-sided pose becomes right, then left)
   and steps through each one in phases:
     intro    show the pose page in the frame and read its name, instructions and hold time
     hold     count down the hold (with a "Halfway." for long holds)
     release  chime, say "Release."
     gap      a few quiet seconds to move, with the next pose already on screen
   The player never leaves this page: each pose page is shown in an <iframe> in embed mode,
   because a page that navigates away loses its permission to speak (docs/notes/hurdles.md). */
(function () {
  "use strict";
  const DATA = JSON.parse(document.getElementById("player-data").textContent);
  const POSES = DATA.poses;
  const $ = (id) => document.getElementById(id);

  // localStorage can throw (private modes, file:// in some browsers), so every use is guarded.
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem("yoga." + key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem("yoga." + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
  };

  const settings = Object.assign(
    { gap: 4, instructions: "first", chime: true, rate: 0.95, halfway: 40, voice: "" },
    DATA.settings,
    store.get("settings", {})
  );
  const saveSettings = () => store.set("settings", settings);

  // ======================================================================================
  // Builder
  // ======================================================================================

  let program = { title: "", description: "", steps: [] };

  /** Programs travel in links as base64url JSON: {t: title, s: [[pose, hold, sides], ...]}. */
  function encodeProgram(p) {
    const compact = { t: p.title, s: p.steps.map((s) => [s.pose, s.hold, s.sides || "both"]) };
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeProgram(code) {
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const c = JSON.parse(json);
    return {
      title: String(c.t || "Shared program"),
      description: "",
      steps: (c.s || [])
        .filter((s) => POSES[s[0]])
        .map((s) => ({ pose: s[0], hold: Math.max(1, parseInt(s[1], 10) || POSES[s[0]].hold), sides: s[2] || "both" })),
    };
  }

  function clone(p) {
    return {
      title: p.title || "",
      description: p.description || "",
      steps: (p.steps || []).map((s) => ({ pose: s.pose, hold: s.hold || POSES[s.pose].hold, sides: s.sides || "both" })),
    };
  }

  function savedPrograms() {
    return store.get("programs", {});
  }

  function fillProgramPicker(selected) {
    const pick = $("program-pick");
    pick.innerHTML = "";
    const group = (label) => {
      const g = document.createElement("optgroup");
      g.label = label;
      pick.append(g);
      return g;
    };
    const presets = group("Programs");
    DATA.programs.forEach((p) => presets.append(new Option(p.title, "preset:" + p.id)));
    const saved = savedPrograms();
    const titles = Object.keys(saved).sort();
    if (titles.length) {
      const mine = group("Saved in this browser");
      titles.forEach((t) => mine.append(new Option(t, "saved:" + t)));
    }
    pick.append(new Option("New program…", "new"));
    if (selected === "shared") pick.prepend(new Option("Shared with a link", "shared"));
    pick.value = selected;
  }

  function loadChoice(value) {
    if (value.startsWith("preset:")) {
      program = clone(DATA.programs.find((p) => "preset:" + p.id === value));
    } else if (value.startsWith("saved:")) {
      program = clone(savedPrograms()[value.slice(6)]);
    } else if (value === "new") {
      program = { title: "My program", description: "", steps: [] };
    }
    renderBuilder();
    if (phase === "idle") preview();
  }

  function poseSelect(selected) {
    const sel = document.createElement("select");
    const groups = {};
    DATA.order.forEach((id) => {
      const p = POSES[id];
      if (!groups[p.level]) {
        groups[p.level] = document.createElement("optgroup");
        groups[p.level].label = DATA.levels[p.level];
        sel.append(groups[p.level]);
      }
      groups[p.level].append(new Option(p.name, id));
    });
    if (selected) sel.value = selected;
    return sel;
  }

  function renderBuilder() {
    $("program-title").value = program.title;
    $("program-desc").textContent = program.description || "";
    const list = $("steps");
    list.innerHTML = "";
    program.steps.forEach((step, i) => {
      const li = document.createElement("li");
      li.className = "step-row";

      // The pose, and for two-sided poses which sides, share one cell so narrow screens wrap them.
      const cell = document.createElement("span");
      cell.className = "pose-cell";
      const pose = poseSelect(step.pose);
      pose.setAttribute("aria-label", `Step ${i + 1} pose`);
      pose.addEventListener("change", () => {
        step.pose = pose.value;
        step.hold = POSES[step.pose].hold;
        step.sides = "both";
        changed();
      });
      cell.append(pose);

      if (POSES[step.pose].sides === "both") {
        const sides = document.createElement("select");
        sides.setAttribute("aria-label", `Step ${i + 1} sides`);
        [["both", "Both sides"], ["right", "Right only"], ["left", "Left only"]].forEach(([v, t]) => sides.append(new Option(t, v)));
        sides.value = step.sides || "both";
        sides.addEventListener("change", () => {
          step.sides = sides.value;
          changed(false);
        });
        cell.append(sides);
      }
      li.append(cell);

      const hold = document.createElement("label");
      hold.className = "hold-input";
      hold.innerHTML = `<input type="number" min="1" max="600" step="1" aria-label="Step ${i + 1} hold, seconds"> s`;
      const input = hold.querySelector("input");
      input.value = step.hold;
      input.addEventListener("change", () => {
        step.hold = Math.max(1, parseInt(input.value, 10) || POSES[step.pose].hold);
        changed(false);
      });
      li.append(hold);

      const tools = document.createElement("span");
      tools.className = "step-tools";
      const tool = (label, title, fn, disabled) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn icon small";
        b.textContent = label;
        b.title = title;
        b.setAttribute("aria-label", `${title}: step ${i + 1}`);
        b.disabled = disabled;
        b.addEventListener("click", fn);
        tools.append(b);
      };
      tool("↑", "Move up", () => move(i, -1), i === 0);
      tool("↓", "Move down", () => move(i, 1), i === program.steps.length - 1);
      tool("✕", "Remove", () => {
        program.steps.splice(i, 1);
        changed();
      });
      li.append(tools);
      list.append(li);
    });
    $("total").textContent = describeTotal();
  }

  function move(i, by) {
    const [s] = program.steps.splice(i, 1);
    program.steps.splice(i + by, 0, s);
    changed();
  }

  /** Something in the program changed. rerender=false when only a number or side changed. */
  function changed(rerender = true) {
    if (rerender) renderBuilder();
    else $("total").textContent = describeTotal();
    if (phase === "idle") preview();
  }

  /** A two-sided pose becomes two run items: right, then left. */
  function expand(p) {
    const run = [];
    p.steps.forEach((s) => {
      const pose = POSES[s.pose];
      if (!pose) return;
      const sides = pose.sides === "both" ? s.sides || "both" : "none";
      if (sides === "both" || sides === "right") run.push({ pose: s.pose, side: "right", hold: s.hold });
      if (sides === "both" || sides === "left") run.push({ pose: s.pose, side: "left", hold: s.hold });
      if (sides === "none") run.push({ pose: s.pose, side: null, hold: s.hold });
    });
    return run;
  }

  function describeTotal() {
    const run = expand(program);
    if (!run.length) return "No poses yet. Add some below.";
    // Rehearse the intros to estimate how long the talking takes.
    const seenBefore = new Set();
    let ms = 0;
    run.forEach((item, i) => {
      introFor(run, i, seenBefore).forEach((t) => (ms += Yoga.estimateMs(t, settings.rate)));
      seenBefore.add(item.pose);
      ms += item.hold * 1000 + (i < run.length - 1 ? settings.gap * 1000 + 1000 : 3000);
    });
    const holds = run.reduce((t, r) => t + r.hold, 0);
    return `${run.length} ${run.length === 1 ? "pose" : "poses and sides"}, about ${minutes(ms / 1000)} in all (${minutes(holds)} of holding).`;
  }

  function minutes(sec) {
    if (sec < 90) return `${Math.round(sec)} seconds`;
    return `${Math.round(sec / 60)} minutes`;
  }

  /** How a hold is said aloud: "30 seconds", "1 minute", "1 minute 30 seconds". */
  function spokenDuration(sec) {
    if (sec < 60) return `${sec} ${sec === 1 ? "second" : "seconds"}`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    const mins = `${m} ${m === 1 ? "minute" : "minutes"}`;
    return s ? `${mins} ${s} seconds` : mins;
  }

  /** The sentences read when a run item starts. */
  function introFor(run, i, seenBefore) {
    const item = run[i];
    const pose = POSES[item.pose];
    const lines = [];
    const sameAsBefore = i > 0 && run[i - 1].pose === item.pose; // the second side, straight after the first
    if (sameAsBefore && item.side) {
      lines.push(`Now the ${item.side} side.`);
    } else {
      lines.push(pose.name + ".");
      if (item.side) lines.push(item.side === "left" ? "Left side." : "Right side.");
    }
    const full = settings.instructions === "always" || (settings.instructions === "first" && !seenBefore.has(item.pose));
    if (full) pose.spoken.forEach((t) => lines.push(item.side === "left" ? Yoga.mirrorSides(t) : t));
    lines.push(`Hold for ${spokenDuration(item.hold)}.`);
    return lines;
  }

  // ======================================================================================
  // Player
  // ======================================================================================

  const speaker = new Yoga.Speaker({ rate: settings.rate, voiceName: settings.voice });
  const frame = $("frame");
  let run = [];
  let idx = -1;
  let phase = "idle"; // idle | intro | hold | release | gap | ending | done
  let paused = false;
  let seen = new Set();
  let intro = [];
  let introPos = 0;
  let left = 0; // ms left in the current hold or gap
  let deadline = 0;
  let ticker = null;
  let halfwayDone = false;
  let wakeLock = null;
  let audio = null;
  let frameSrc = "";

  function showPose(item) {
    const src = POSES[item.pose].url + "?embed" + (item.side ? "&side=" + item.side : "");
    if (src !== frameSrc) {
      frameSrc = src;
      frame.src = src;
    }
  }

  /** Before starting: show the first pose so the screen isn't empty. */
  function preview() {
    const first = expand(program)[0];
    if (first) showPose(first);
    render();
  }

  function go(i) {
    clearTimer();
    speaker.cancel();
    if (i < 0) i = 0;
    if (i >= run.length) return finish();
    idx = i;
    showPose(run[i]);
    intro = introFor(run, i, seen);
    introPos = 0;
    seen.add(run[i].pose);
    phase = "intro";
    caption("");
    render();
    if (!paused) playIntro();
  }

  function playIntro() {
    const mine = idx;
    speaker
      .speak(intro, {
        start: introPos,
        onSentence: (k, text) => {
          introPos = k;
          caption(text);
        },
      })
      .then((result) => {
        if (result !== "done" || mine !== idx || phase !== "intro" || paused) return;
        startHold();
      });
  }

  function startHold() {
    phase = "hold";
    left = run[idx].hold * 1000;
    halfwayDone = !settings.halfway || run[idx].hold < settings.halfway;
    caption("");
    startTimer();
  }

  function startTimer() {
    clearTimer();
    deadline = performance.now() + left;
    ticker = setInterval(tick, 200);
    tick();
  }

  function clearTimer() {
    if (ticker) clearInterval(ticker);
    ticker = null;
  }

  function tick() {
    left = Math.max(0, deadline - performance.now());
    if (phase === "hold") {
      if (!halfwayDone && left <= (run[idx].hold * 1000) / 2) {
        halfwayDone = true;
        speaker.say("Halfway.");
      }
      if (left <= 0) return endHold();
    } else if (phase === "gap" && left <= 0) {
      return go(idx + 1);
    }
    renderTimer();
  }

  function endHold() {
    clearTimer();
    if (settings.chime) chime();
    const last = idx >= run.length - 1;
    phase = last ? "ending" : "release";
    if (!last) showPose(run[idx + 1]); // the next pose appears while people move
    render();
    const lines = last ? ["Release.", "That's the end of the program. Well done."] : ["Release."];
    speaker.speak(lines, { onSentence: (k, t) => caption(t) }).then((result) => {
      if (result !== "done" || paused) return;
      if (last) return finish();
      startGap();
    });
  }

  function startGap() {
    phase = "gap";
    left = settings.gap * 1000;
    render();
    startTimer();
  }

  function finish() {
    clearTimer();
    phase = "done";
    paused = false;
    caption("Done. Well done.");
    releaseWakeLock();
    render();
  }

  function start() {
    run = expand(program);
    if (!run.length) {
      status("Add a pose first.");
      return;
    }
    seen = new Set();
    paused = false;
    requestWakeLock();
    go(0);
  }

  function pause() {
    if (paused || !["intro", "hold", "release", "gap", "ending"].includes(phase)) return;
    paused = true;
    speaker.cancel();
    if (ticker) {
      left = Math.max(0, deadline - performance.now());
      clearTimer();
    }
    render();
  }

  function resume() {
    paused = false;
    if (phase === "intro") playIntro();
    else if (phase === "hold" || phase === "gap") startTimer();
    else if (phase === "release") startGap();
    else if (phase === "ending") finish();
    render();
  }

  function stop() {
    clearTimer();
    speaker.cancel();
    phase = "idle";
    paused = false;
    idx = -1;
    caption("");
    releaseWakeLock();
    preview();
  }

  // --- Screen, sound -------------------------------------------------------------------------

  async function requestWakeLock() {
    // Keeps the screen on during a session (Chrome, Edge, Safari 16.4+). Silently skipped elsewhere.
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch (e) {
      wakeLock = null;
    }
  }

  function releaseWakeLock() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  document.addEventListener("visibilitychange", () => {
    // The browser drops the lock when the tab is hidden; take it back on return.
    if (document.visibilityState === "visible" && !["idle", "done"].includes(phase)) requestWakeLock();
  });

  function ensureAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (e) {
      audio = null;
    }
  }

  /** A soft bell made on the spot (no sound files): three sine partials fading out. */
  function chime() {
    if (!audio) return;
    const t = audio.currentTime;
    [[528, 0.16], [1056, 0.05], [1584, 0.025]].forEach(([freq, gain]) => {
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      osc.connect(amp).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 3);
    });
  }

  // --- Display --------------------------------------------------------------------------------

  function caption(text) {
    $("hud-caption").textContent = text;
  }

  function status(text) {
    $("status").textContent = text;
    if (text) setTimeout(() => $("status").textContent === text && ($("status").textContent = ""), 5000);
  }

  function renderTimer() {
    const el = $("hud-timer");
    if (phase === "hold" || phase === "gap") {
      const s = Math.ceil(left / 1000);
      el.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s);
      el.dataset.phase = phase;
    } else {
      el.textContent = "";
    }
  }

  function render() {
    const playing = !["idle", "done"].includes(phase);
    const item = playing ? run[idx] : expand(program)[0];
    const total = playing ? run.length : expand(program).length;
    const btn = $("btn-play");
    btn.textContent = !playing ? (phase === "done" ? "Start again" : "Start") : paused ? "Resume" : "Pause";
    $("btn-prev").disabled = !playing || idx <= 0;
    $("btn-next").disabled = !playing;
    $("btn-stop").disabled = !playing;
    $("hud-count").textContent = playing ? `${idx + 1} of ${total}` : total ? `${total} in this program` : "";
    let name = "Choose a program and press Start";
    let side = "";
    if (phase === "release" || phase === "gap") {
      const next = run[idx + 1];
      name = "Next: " + POSES[next.pose].name;
      side = next.side ? `· ${next.side === "left" ? "Left" : "Right"} side` : "";
    } else if (phase === "done") {
      name = "Finished";
    } else if (item) {
      name = POSES[item.pose].name;
      side = item.side ? `· ${item.side === "left" ? "Left" : "Right"} side` : "";
    }
    $("hud-name").textContent = name;
    $("hud-side").textContent = side;
    $("hud-progress").value = playing ? idx / total : phase === "done" ? 1 : 0;
    document.body.classList.toggle("is-playing", playing);
    document.body.classList.toggle("is-paused", paused);
    renderTimer();
  }

  // --- Wiring ---------------------------------------------------------------------------------

  $("btn-play").addEventListener("click", () => {
    // Everything that needs a click to be allowed (speech, sound) starts here.
    speaker.unlock();
    ensureAudio();
    if (phase === "idle" || phase === "done") start();
    else if (paused) resume();
    else pause();
  });
  $("btn-next").addEventListener("click", () => go(idx + 1));
  $("btn-prev").addEventListener("click", () => go(idx - 1));
  $("btn-stop").addEventListener("click", stop);
  $("btn-full").addEventListener("click", () => {
    const stage = $("stage");
    if (document.fullscreenElement) document.exitFullscreen();
    else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => stage.classList.toggle("faux-full"));
    else stage.classList.toggle("faux-full"); // iPhone Safari has no element full screen
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea, button")) return;
    if (e.key === " ") {
      e.preventDefault();
      $("btn-play").click();
    } else if (e.key === "ArrowRight" && !$("btn-next").disabled) go(idx + 1);
    else if (e.key === "ArrowLeft" && !$("btn-prev").disabled) go(idx - 1);
  });

  $("program-pick").addEventListener("change", (e) => loadChoice(e.target.value));
  $("program-title").addEventListener("input", (e) => (program.title = e.target.value));
  const add = poseSelect();
  add.id = "add-pose";
  $("add-pose").replaceWith(add);
  $("btn-add").addEventListener("click", () => {
    const id = $("add-pose").value;
    program.steps.push({ pose: id, hold: POSES[id].hold, sides: "both" });
    changed();
  });
  $("btn-save").addEventListener("click", () => {
    const title = (program.title || "").trim() || "My program";
    program.title = title;
    const all = savedPrograms();
    all[title] = clone(program);
    status(store.set("programs", all) ? `Saved as “${title}”.` : "This browser won't let the page save. Use a link instead.");
    fillProgramPicker("saved:" + title);
  });
  $("btn-share").addEventListener("click", () => {
    const url = location.href.split("#")[0] + "#p=" + encodeProgram(program);
    history.replaceState(null, "", url);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(
        () => status("Link copied."),
        () => status("The link is in the address bar.")
      );
    } else {
      status("The link is in the address bar.");
    }
  });

  // Settings
  const voiceSel = $("voice");
  function fillVoices() {
    const voices = speaker.voices();
    voiceSel.innerHTML = "";
    voiceSel.append(new Option("Device default", ""));
    voices.forEach((v) => voiceSel.append(new Option(`${v.name}${v.localService ? "" : " (online)"}`, v.name)));
    voiceSel.value = voices.some((v) => v.name === settings.voice) ? settings.voice : "";
    $("voice-note").textContent = !speaker.available
      ? "This browser can't read aloud, so the player will show the words instead, timed as if spoken."
      : voices.length
      ? "Voices come from your device and browser, so they differ from one to the next."
      : "Loading voices…";
  }
  if (window.speechSynthesis) speechSynthesis.addEventListener("voiceschanged", fillVoices);
  fillVoices();
  voiceSel.addEventListener("change", () => {
    settings.voice = speaker.voiceName = voiceSel.value;
    saveSettings();
  });
  $("rate").value = settings.rate;
  $("rate").addEventListener("change", (e) => {
    settings.rate = speaker.rate = parseFloat(e.target.value);
    saveSettings();
    changed(false);
  });
  $("instructions").value = settings.instructions;
  $("instructions").addEventListener("change", (e) => {
    settings.instructions = e.target.value;
    saveSettings();
    changed(false);
  });
  $("gap").value = settings.gap;
  $("gap").addEventListener("change", (e) => {
    settings.gap = Math.max(0, parseInt(e.target.value, 10) || 0);
    saveSettings();
    changed(false);
  });
  $("chime").checked = settings.chime;
  $("chime").addEventListener("change", (e) => {
    settings.chime = e.target.checked;
    saveSettings();
  });

  // First load: a shared link (#p=...), then ?program=<id>, then the first preset.
  const hash = location.hash.match(/[#&]p=([^&]+)/);
  const wanted = new URLSearchParams(location.search).get("program");
  let shared = null;
  if (hash) {
    try {
      shared = decodeProgram(hash[1]);
    } catch (e) {
      shared = null;
    }
  }
  if (shared) {
    program = shared;
    fillProgramPicker("shared");
    renderBuilder();
    preview();
  } else {
    const first = DATA.programs.find((p) => p.id === wanted) || DATA.programs[0];
    fillProgramPicker(first ? "preset:" + first.id : "new");
    loadChoice(first ? "preset:" + first.id : "new");
  }

  // A shared link pasted into a tab that already has the player open only changes the hash.
  window.addEventListener("hashchange", () => {
    const m = location.hash.match(/[#&]p=([^&]+)/);
    if (!m) return;
    try {
      program = decodeProgram(m[1]);
    } catch (e) {
      return;
    }
    stop();
    fillProgramPicker("shared");
    renderBuilder();
    preview();
  });

  // For testing in a browser console (docs/notes/hurdles.md): Yoga.player.state()
  window.Yoga.player = { state: () => ({ phase, idx, paused, left, run, caption: $("hud-caption").textContent }) };
})();
