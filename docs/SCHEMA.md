# Data format

One set of data feeds every output: the pose pages, the gallery, the cards, the player and `poses.json`. Nothing is written twice. YAML, because it's easy to read and edit in a GitHub diff. `python3 scripts/build.py --check` validates everything.

- `data/poses/<id>.yaml`: one file per pose. A session only loads the poses it's working on.
- `data/taxonomy.yaml`: the levels, positions and categories every pose's tags must come from.
- `data/image-styles.yaml`: the picture styles.
- `data/programs/<id>.yaml`: preset programs for the player.
- `web/site.yaml`: site settings, including the player's defaults.

## A pose

```yaml
id: tree                      # lowercase-with-hyphens; the file name and the page URL. Never rename once live.
name: Tree Pose               # the English name used everywhere
sanskrit: Vṛkṣāsana           # with diacritics (IAST)
say: vrik SHAH sah nah        # how to say it: a plain respelling, stressed syllable in capitals
aka: [Vrksasana]              # other names people search for (plain-ASCII Sanskrit, other traditions' names)
level: beginner               # from taxonomy.yaml: beginner | intermediate | advanced
position: standing            # one, from taxonomy.yaml: where the body is
categories: [balance, hip-opener]   # any number, from taxonomy.yaml: what the pose does
sides: both                   # none | both: whether it's done on each side
hold: 30                      # default hold in seconds (per side)
summary: >-                   # one or two sentences, the lead on the page
  ...
steps:                        # 4-7 written steps, for the right side (see "Sides")
  - Start in Mountain Pose and shift your weight onto your left foot.
cue: >-                       # optional: the spoken version the player reads (VISION, "Writing for the voice").
  ...                         # Without it, the player reads the steps.
release: ...                  # optional: how to come out
easier: [...]                 # ways to make it easier (every pose should have one)
harder: [...]                 # ways to make it harder (optional)
stretches: [...]              # plain body parts; shown as "Where you'll feel it"
strengthens: [...]
cautions: [...]               # "Take care": who should skip it, what to watch for
related: [mountain, warrior-2]    # ids of poses that go well with it
figure: {...}                 # keypoints for the simple figure; see "Figures"
images: []                    # see "Images"
sources:                      # what the facts and cautions were checked against
  - title: ...
    url: ...
verified: false               # true only once checked against sources
notes: ""                     # internal: open questions, what's left to check (never shown)
```

Optional fields can be left out. `build.py` checks: required fields, known tags, `sides`, whole-second holds, that `related` poses exist, image fields, that `verified: true` has sources, the figure, and the side words (below).

### Sides

Two-sided poses (`sides: both`) are **written for the right side**: the steps, cue, release and figure all describe the right side. What "the right side" means is whatever the steps call right: in Tree Pose that's the lifted right foot.

The player and the pages get the left side for free: they swap "left" and "right" in the text and mirror the figure. So in `steps`, `cue` and `release`, **"right" and "left" may only mean sides**: no "right away", "all right", "nothing left". `build.py` rejects the common ones.

## Figures

The simple figures are drawn by `scripts/figure.py` from keypoints in each pose's `figure` block, and those keypoints are meant to steer AI images later too (PLAN, "Images"), so they're the one record of what the pose looks like.

```yaml
figure:
  view: side          # front | side | back: how we see the figure
  near: l             # side views only: which of the figure's own sides faces us (l or r)
  look: down          # where the face points on screen: left | right | up | down | front
  points:             # [x, y]; y grows downward, the floor is y = 185, a standing figure is about 170 tall
    head: [67, 158]
    neck: [75, 151]
    shoulder: [80, 145]       # one point for both sides (side views): the far limb is drawn just behind
    elbow: [59, 165]
    wrist: [40, 182]
    hand: [27, 185]           # optional: the end of the hand
    hip: [115, 111]
    knee: [137, 145]
    ankle: [160, 178]
    toe: [147, 185]           # optional
```

- Every joint is given once (both sides the same, for side views) or as `_l` and `_r` (the figure's own left and right). In a front view the figure's right is on the viewer's left.
- Required: `head`, `neck`, and `shoulder`, `elbow`, `wrist`, `hip`, `knee`, `ankle` for both sides. `hand` and `toe` are optional.
- Proportions to start from (Mountain Pose): head radius 11, upper arm 29, forearm 26, torso 50, thigh 41, shin 40.
- The figure is drawn for the right side; the player mirrors it for the left.
- These map onto the OpenPose body keypoints (nose ≈ head, neck, shoulders, elbows, wrists, hips, knees, ankles, toes), which is what ControlNet's pose model takes.

## Images

```yaml
images:
  - style: simple               # an id from data/image-styles.yaml
    file: simple/tree-1.webp    # under outputs/web/img/poses/
    view: front                 # front | side | back, as in the figure
    alt: A cartoon woman balancing on her left leg, right foot on her inner left thigh, palms together overhead.
    made_with: Stable Diffusion XL + ControlNet OpenPose   # the tool (and model) that made it
    prompt: >-                  # the prompt, so the set can be redone
      ...
    seed: 1234                  # optional: anything else needed to reproduce it
    status: draft               # draft | approved: only approved images appear on the site
    notes: ""
```

*(Not built into the pages yet: they show the simple figure until the first set arrives. `build.py` already checks the fields.)*

A pose can have one or two images per style (for example the pose itself and a setup or variation). The first approved image in the default style leads the page and the card. Web-sized files (WebP, about 1200 px on the long side) are committed; originals and rejected candidates go in the gitignored `media/` folder.

## Image styles

`data/image-styles.yaml` lists each style: `id`, `name`, `kind` (`drawn` for the built-in figures, `generated` for AI sets), `status` (`planned` | `active`) and a `description`. A style's character sheet, prompts and settings go in `docs/notes/style-<id>.md`.

## Programs

```yaml
id: gentle-start              # the file name
title: Gentle start
description: >-
  ...
level: beginner
steps:
  - pose: mountain            # a pose id
    hold: 30                  # seconds per side; defaults to the pose's own hold
  - pose: tree
    hold: 30
    sides: both               # both (default) | right | left; ignored for one-sided poses
```

The player expands each two-sided step into the right side, then the left. For each pose it says its name (and side), reads the instructions (by default only the first time the pose comes up), says the hold time, counts it down (saying "Halfway" in long holds), chimes, says "Release", and leaves a few quiet seconds to move with the next pose already on screen. The defaults are under `player:` in `web/site.yaml`; people can change them in the player.

A program shared as a link carries its steps in the URL's hash as base64url JSON: `{"t": title, "s": [[pose, hold, sides], ...]}`.

## Taxonomy

`data/taxonomy.yaml` has three lists, each entry with an `id`, a `name` and an optional `description`:

- `levels`: beginner, intermediate, advanced.
- `positions`: where the body is (one per pose), so people can filter for what they can do: standing, seated, kneeling, on hands and feet, lying face down, lying on the back, upside down, balancing on the arms.
- `categories`: what the pose does (any number): foundation, balance, strength, forward fold, backbend, twist, side bend, hip opener, inversion, arm balance, rest.
