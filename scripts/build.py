#!/usr/bin/env python3
"""Validate the pose data and build the static site into outputs/web/.

    python3 scripts/build.py           # validate, then build
    python3 scripts/build.py --check   # validate only

Needs PyYAML and Jinja2 (pip install pyyaml jinja2).

Everything on the site comes from data/ (docs/SCHEMA.md): one YAML file per pose in
data/poses/, the tag lists in data/taxonomy.yaml, image styles in data/image-styles.yaml
and preset programs in data/programs/. Templates and static files live in web/, settings
in web/site.yaml. The output is plain HTML, CSS and JavaScript with relative links, so the
folder works from any web host, inside a WordPress page's iframe, or opened from disk.

Pages built:
    index.html             all poses, with filters
    poses/<id>.html        one page per pose (?embed gives the bare version the player shows)
    cards.html             printable cards, laid out in the browser
    player.html            the program builder and player (reads aloud with the browser's voices)
    data/poses.json        the pose data, for anyone who wants to build on it
    img/figures/<id>.svg   each pose's simple figure as a standalone SVG
"""

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape

sys.path.insert(0, str(Path(__file__).resolve().parent))
import figure  # noqa: E402  (scripts/figure.py)

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
WEB = ROOT / "web"
OUT = ROOT / "outputs" / "web"

ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
REQUIRED = ["id", "name", "level", "position", "categories", "sides", "hold", "summary", "steps", "figure"]
LISTS = ["aka", "categories", "steps", "easier", "harder", "stretches", "strengthens", "cautions", "related", "images", "sources"]


def load_yaml(path):
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def load():
    """Read everything in data/ and web/site.yaml. Returns a dict; validation is separate."""
    poses = []
    for path in sorted((DATA / "poses").glob("*.yaml")):
        pose = load_yaml(path) or {}
        pose["_file"] = path.name
        poses.append(pose)
    programs = []
    for path in sorted((DATA / "programs").glob("*.yaml")):
        program = load_yaml(path) or {}
        program["_file"] = path.name
        programs.append(program)
    return {
        "site": load_yaml(WEB / "site.yaml"),
        "taxonomy": load_yaml(DATA / "taxonomy.yaml"),
        "styles": load_yaml(DATA / "image-styles.yaml"),
        "poses": poses,
        "programs": programs,
    }


def validate(d):
    """Return a list of problems (empty when the data is good)."""
    errors = []
    tax = d["taxonomy"]
    levels = {x["id"] for x in tax["levels"]}
    positions = {x["id"] for x in tax["positions"]}
    categories = {x["id"] for x in tax["categories"]}
    style_ids = {s["id"] for s in d["styles"]}
    ids = [p.get("id") for p in d["poses"]]

    for p in d["poses"]:
        where = p["_file"]
        for key in REQUIRED:
            if p.get(key) in (None, "", []) and key != "categories":
                errors.append(f"{where}: missing {key}")
        pid = p.get("id", "")
        if pid and (not ID_RE.match(pid) or f"{pid}.yaml" != where):
            errors.append(f"{where}: id {pid!r} must be lowercase-with-hyphens and match the file name")
        if ids.count(pid) > 1:
            errors.append(f"{where}: duplicate id {pid!r}")
        for key in LISTS:
            if key in p and not isinstance(p[key], list):
                errors.append(f"{where}: {key} must be a list")
        if p.get("level") not in levels:
            errors.append(f"{where}: unknown level {p.get('level')!r} (data/taxonomy.yaml)")
        if p.get("position") not in positions:
            errors.append(f"{where}: unknown position {p.get('position')!r}")
        for c in p.get("categories") or []:
            if c not in categories:
                errors.append(f"{where}: unknown category {c!r}")
        if p.get("sides") not in ("none", "both"):
            errors.append(f"{where}: sides must be none or both")
        if not isinstance(p.get("hold"), int) or p.get("hold", 0) <= 0:
            errors.append(f"{where}: hold must be a whole number of seconds")
        for r in p.get("related") or []:
            if r not in ids:
                errors.append(f"{where}: related pose {r!r} doesn't exist")
        for img in p.get("images") or []:
            if img.get("style") not in style_ids:
                errors.append(f"{where}: image style {img.get('style')!r} not in data/image-styles.yaml")
            for key in ("file", "alt", "made_with"):
                if not img.get(key):
                    errors.append(f"{where}: image {img.get('file', '?')} needs {key}")
        if p.get("verified") not in (True, False):
            errors.append(f"{where}: verified must be true or false")
        if p.get("verified") is True and not p.get("sources"):
            errors.append(f"{where}: verified poses need sources")
        try:
            figure.validate(p.get("figure"))
        except figure.FigureError as e:
            errors.append(f"{where}: {e}")
        # The player reads the right-side cue aloud with left and right swapped for the left
        # side, so "right" and "left" may only mean sides (SCHEMA, "Sides").
        text = " ".join([p.get("cue") or ""] + [s for s in p.get("steps") or [] if isinstance(s, str)])
        for phrase in ("right away", "all right", "just right", "right now", "left over", "nothing left"):
            if phrase in text.lower():
                errors.append(f"{where}: avoid {phrase!r}; right/left must only mean sides")

    for prog in d["programs"]:
        where = f"programs/{prog['_file']}"
        if f"{prog.get('id')}.yaml" != prog["_file"]:
            errors.append(f"{where}: id must match the file name")
        if not prog.get("title"):
            errors.append(f"{where}: missing title")
        for i, step in enumerate(prog.get("steps") or [], 1):
            if step.get("pose") not in ids:
                errors.append(f"{where}: step {i} uses unknown pose {step.get('pose')!r}")
            if step.get("sides", "both") not in ("both", "right", "left"):
                errors.append(f"{where}: step {i} sides must be both, right or left")
            if "hold" in step and (not isinstance(step["hold"], int) or step["hold"] <= 0):
                errors.append(f"{where}: step {i} hold must be a whole number of seconds")
        if not prog.get("steps"):
            errors.append(f"{where}: no steps")
    return errors


def sentences(text):
    """Split spoken text into sentences. The player speaks one at a time: Chrome's network
    voices stop dead after about 15 seconds of continuous speech (docs/notes/hurdles.md)."""
    text = re.sub(r"\s+", " ", (text or "").strip())
    if not text:
        return []
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", text) if s.strip()]


def spoken(pose):
    """What the player says for a pose: its `cue`, or its steps when it has no cue."""
    return sentences(pose.get("cue") or " ".join(pose["steps"]))


def build(d):
    site, tax = d["site"], d["taxonomy"]
    level_order = {x["id"]: i for i, x in enumerate(tax["levels"])}
    names = {
        "levels": {x["id"]: x["name"] for x in tax["levels"]},
        "positions": {x["id"]: x["name"] for x in tax["positions"]},
        "categories": {x["id"]: x["name"] for x in tax["categories"]},
    }
    # Gallery order, which is also each page's previous/next: by level, then name.
    poses = sorted(d["poses"], key=lambda p: (level_order[p["level"]], p["name"].lower()))
    by_id = {p["id"]: p for p in poses}
    for i, p in enumerate(poses):
        p["prev"] = poses[i - 1] if i > 0 else None
        p["next"] = poses[i + 1] if i < len(poses) - 1 else None
        p["svg"] = figure.render(p["figure"], f"{p['name']}: simple figure", uid=f"fig-{p['id']}")
        p["spoken"] = spoken(p)

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "poses").mkdir(parents=True)
    (OUT / "img" / "figures").mkdir(parents=True)
    (OUT / "data").mkdir()
    shutil.copytree(WEB / "static", OUT / "static")

    env = Environment(
        loader=FileSystemLoader(WEB / "templates"),
        autoescape=select_autoescape(["html"]),
        undefined=StrictUndefined,
        trim_blocks=True,
        lstrip_blocks=True,
    )
    common = {"site": site, "tax": tax, "names": names, "poses": poses, "by_id": by_id}

    def write(rel, template, root, **extra):
        html = env.get_template(template).render(root=root, page=rel, **common, **extra)
        (OUT / rel).write_text(html, encoding="utf-8")

    write("index.html", "index.html", "")
    for p in poses:
        write(f"poses/{p['id']}.html", "pose.html", "../", pose=p)
        svg = figure.standalone(figure.render(p["figure"], p["name"], uid=p["id"]))
        (OUT / "img" / "figures" / f"{p['id']}.svg").write_text(svg, encoding="utf-8")
    write("cards.html", "cards.html", "")

    # The player gets the data it needs inline, so it also works opened from disk (no fetch).
    player_data = {
        "poses": {
            p["id"]: {
                "name": p["name"],
                "sanskrit": p.get("sanskrit", ""),
                "say": p.get("say", ""),
                "level": p["level"],
                "position": p["position"],
                "sides": p["sides"],
                "hold": p["hold"],
                "spoken": p["spoken"],
                "url": f"poses/{p['id']}.html",
            }
            for p in poses
        },
        "order": [p["id"] for p in poses],
        "programs": [
            {k: v for k, v in prog.items() if not k.startswith("_")} for prog in d["programs"]
        ],
        "settings": site.get("player", {}),
        "levels": names["levels"],
    }
    # "<\/" keeps a stray "</script>" in the data from closing the tag early.
    player_json = json.dumps(player_data, ensure_ascii=False).replace("</", "<\\/")
    write("player.html", "player.html", "", player_json=player_json)

    public = [
        {k: v for k, v in p.items() if not k.startswith("_") and k not in ("prev", "next", "svg")}
        for p in poses
    ]
    (OUT / "data" / "poses.json").write_text(
        json.dumps({"poses": public, "taxonomy": tax}, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    return poses


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="validate the data only")
    args = ap.parse_args()

    d = load()
    errors = validate(d)
    if errors:
        print(f"{len(errors)} problem(s):", file=sys.stderr)
        for e in errors:
            print("  " + e, file=sys.stderr)
        sys.exit(1)
    counts = {}
    for p in d["poses"]:
        counts[p["level"]] = counts.get(p["level"], 0) + 1
    unverified = sum(1 for p in d["poses"] if not p.get("verified"))
    print(
        f"OK: {len(d['poses'])} poses ("
        + ", ".join(f"{n} {lvl}" for lvl, n in counts.items())
        + f"; {unverified} not yet checked against sources), {len(d['programs'])} programs"
    )
    if args.check:
        return
    build(d)
    print(f"Built {OUT.relative_to(ROOT)}/")


if __name__ == "__main__":
    main()
