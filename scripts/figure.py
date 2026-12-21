"""Draw a simple, faceless figure for a pose as an SVG, from the keypoints in its data file.

Each pose's `figure` block (docs/SCHEMA.md, "Figures") lists where the body's joints are:

    figure:
      view: side          # front | side | back
      near: l             # side views: which of the figure's sides faces the viewer (l or r)
      look: left          # where the face points on screen: left | right | up | down | front
      points:             # x, y in figure units; y grows downward and the floor is y = 185
        head: [68, 158]
        shoulder: [80, 145]        # one point serves both sides (side views) ...
        wrist_l: [124, 103]        # ... or give _l and _r separately (the figure's own left and right)

The same points are meant to drive AI image generation later (an OpenPose skeleton for
ControlNet; see docs/notes/hurdles.md), so the figure and every image style share one
source of truth for what the pose looks like.

The drawing is deliberately plain: rounded limbs, no face, no gender, one calm colour, with
the far-side limbs a lighter shade behind the body so side views read as 3D.
"""

FLOOR_Y = 185

# Limb widths in figure units. A 170-unit-tall figure: head radius 11, torso 50 long.
WIDTH = {
    "upper_arm": 9, "forearm": 8, "hand": 7,
    "thigh": 13, "shin": 10, "foot": 7,
    "neck": 9, "torso_depth": 26, "torso_edge": 10,
}
HEAD_R = 11
GAP = 3.2  # extra width of the background-coloured outline that separates overlapping limbs

# The joints that make up each limb, in drawing order.
LIMBS = {
    "arm": ["shoulder", "elbow", "wrist", "hand"],
    "leg": ["hip", "knee", "ankle", "toe"],
}
SEGMENT_WIDTH = {
    ("shoulder", "elbow"): "upper_arm", ("elbow", "wrist"): "forearm", ("wrist", "hand"): "hand",
    ("hip", "knee"): "thigh", ("knee", "ankle"): "shin", ("ankle", "toe"): "foot",
}


class FigureError(ValueError):
    pass


def _point(points, name, side):
    """The figure's `name` joint on `side` ('l' or 'r'): `name_side` if given, else the shared `name`."""
    value = points.get(f"{name}_{side}", points.get(name))
    if value is None:
        return None
    if not (isinstance(value, (list, tuple)) and len(value) == 2):
        raise FigureError(f"point {name}_{side} must be [x, y], got {value!r}")
    return (float(value[0]), float(value[1]))


def _shared(points, name):
    """True if the joint is given once for both sides (so the far copy should be nudged to show depth)."""
    return name in points and f"{name}_l" not in points and f"{name}_r" not in points


def validate(fig):
    """Raise FigureError if a figure block is unusable. Returns nothing."""
    if not isinstance(fig, dict):
        raise FigureError("figure must be a mapping")
    if fig.get("view") not in ("front", "side", "back"):
        raise FigureError("figure.view must be front, side or back")
    if fig.get("view") == "side" and fig.get("near") not in ("l", "r"):
        raise FigureError("side views need figure.near: l or r")
    if fig.get("look", "front") not in ("left", "right", "up", "down", "front"):
        raise FigureError("figure.look must be left, right, up, down or front")
    pts = fig.get("points") or {}
    for name in ("head", "neck"):
        if name not in pts:
            raise FigureError(f"figure.points needs {name}")
    for side in "lr":
        for name in ("shoulder", "elbow", "wrist", "hip", "knee", "ankle"):
            if _point(pts, name, side) is None:
                raise FigureError(f"figure.points needs {name} or {name}_{side}")
    for key in pts:
        base = key[:-2] if key.endswith(("_l", "_r")) else key
        if base not in ("head", "neck", *LIMBS["arm"], *LIMBS["leg"]):
            raise FigureError(f"unknown figure point {key!r}")


def _bounds(fig):
    xs, ys = [], []
    for value in fig["points"].values():
        xs.append(value[0])
        ys.append(value[1])
    pad = HEAD_R + 8
    x0, x1 = min(xs) - pad, max(xs) + pad
    y0, y1 = min(ys) - pad, max(FLOOR_Y + 6, max(ys) + pad)
    # Keep figures from looking cramped: at least a 4:3-ish box around small poses.
    w, h = x1 - x0, y1 - y0
    if w < h * 0.75:
        extra = (h * 0.75 - w) / 2
        x0, x1 = x0 - extra, x1 + extra
    return x0, y0, x1 - x0, y1 - y0


def _fmt(n):
    return f"{n:.1f}".rstrip("0").rstrip(".")


def _polyline(pts):
    return " ".join(f"{_fmt(x)},{_fmt(y)}" for x, y in pts)


def render(fig, title="", css_class="figure", uid="f"):
    """Return the figure as an <svg> string. `title` becomes its accessible name."""
    validate(fig)
    pts = fig["points"]
    view = fig["view"]
    near = fig.get("near", "l")
    far = "r" if near == "l" else "l"
    # In side views the far limbs sit a little up and back, so they peek out from behind.
    nudge = (2.5, -2.5) if view == "side" else (0, 0)
    if view == "side" and fig.get("look") == "right":
        nudge = (-2.5, -2.5)

    def limb_points(kind, side, shift=False):
        out = []
        for name in LIMBS[kind]:
            p = _point(pts, name, side)
            if p is None:
                continue
            if shift and _shared(pts, name):
                p = (p[0] + nudge[0], p[1] + nudge[1])
            out.append((name, p))
        return out

    def limb_svg(kind, side, cls, shift=False, gap=True):
        joints = limb_points(kind, side, shift)
        parts = []
        segments = list(zip(joints, joints[1:]))
        if gap:
            for (a, pa), (b, pb) in segments:
                w = WIDTH[SEGMENT_WIDTH[(a, b)]] + GAP
                parts.append(f'<polyline class="gap" points="{_polyline([pa, pb])}" stroke-width="{_fmt(w)}"/>')
        for (a, pa), (b, pb) in segments:
            w = WIDTH[SEGMENT_WIDTH[(a, b)]]
            parts.append(f'<polyline class="{cls}" points="{_polyline([pa, pb])}" stroke-width="{_fmt(w)}"/>')
        return "".join(parts)

    sh = {s: _point(pts, "shoulder", s) for s in "lr"}
    hp = {s: _point(pts, "hip", s) for s in "lr"}
    mid_sh = ((sh["l"][0] + sh["r"][0]) / 2, (sh["l"][1] + sh["r"][1]) / 2)
    mid_hp = ((hp["l"][0] + hp["r"][0]) / 2, (hp["l"][1] + hp["r"][1]) / 2)
    neck = tuple(pts["neck"])
    head = tuple(pts["head"])

    x, y, w, h = _bounds(fig)
    out = [
        f'<svg class="{css_class}" viewBox="{_fmt(x)} {_fmt(y)} {_fmt(w)} {_fmt(h)}" '
        f'role="img" aria-labelledby="{uid}-t" xmlns="http://www.w3.org/2000/svg">',
        f'<title id="{uid}-t">{_escape(title)}</title>',
        f'<line class="floor" x1="{_fmt(x + 4)}" y1="{FLOOR_Y + 2}" x2="{_fmt(x + w - 4)}" y2="{FLOOR_Y + 2}"/>',
        '<g class="body" fill="none" stroke-linecap="round" stroke-linejoin="round">',
    ]

    # 1. Far side, lighter, behind everything (side views; front views draw both sides as near).
    if view == "side":
        out.append(limb_svg("leg", far, "far", shift=True, gap=False))
        out.append(limb_svg("arm", far, "far", shift=True, gap=False))
        near_sides = [near]
    else:
        near_sides = ["l", "r"]

    # 2. Legs, then the torso over the tops of the thighs.
    for s in near_sides:
        out.append(limb_svg("leg", s, "limb", gap=view == "side"))
    torso = [sh["l"], sh["r"], hp["r"], hp["l"]]
    out.append(f'<polyline class="limb" points="{_polyline([mid_sh, mid_hp])}" stroke-width="{WIDTH["torso_depth"]}"/>')
    out.append(f'<polygon class="limb fill" points="{_polyline(torso)}" stroke-width="{WIDTH["torso_edge"]}"/>')

    # 3. Neck and head.
    out.append(f'<polyline class="limb" points="{_polyline([mid_sh, neck])}" stroke-width="{WIDTH["neck"] + 4}"/>')
    out.append(f'<polyline class="limb" points="{_polyline([neck, head])}" stroke-width="{WIDTH["neck"]}"/>')
    out.append(f'<circle class="head" cx="{_fmt(head[0])}" cy="{_fmt(head[1])}" r="{HEAD_R}"/>')
    look = fig.get("look", "front")
    if look != "front":
        # A small nose shows which way the face points.
        dx, dy = {"left": (-1, 0), "right": (1, 0), "up": (0, -1), "down": (0, 1)}[look]
        tip = (head[0] + dx * (HEAD_R + 2.5), head[1] + dy * (HEAD_R + 2.5))
        base1 = (head[0] + dx * (HEAD_R - 2) - dy * 3.5, head[1] + dy * (HEAD_R - 2) + dx * 3.5)
        base2 = (head[0] + dx * (HEAD_R - 2) + dy * 3.5, head[1] + dy * (HEAD_R - 2) - dx * 3.5)
        out.append(f'<polygon class="nose" points="{_polyline([base1, tip, base2])}"/>')

    # 4. Arms last, with a thin outline so they read where they cross the body.
    for s in near_sides:
        out.append(limb_svg("arm", s, "limb"))

    out.append("</g></svg>")
    return "".join(out)


def standalone(svg, color="#3f6f60", far="#a9c4b8", bg="#ffffff"):
    """Wrap a rendered figure with inline colours, for use outside the site (a plain .svg file)."""
    style = (
        f"<style>.floor{{stroke:#d9cdb8;stroke-width:3;stroke-linecap:round}}"
        f".limb{{stroke:{color}}}.fill{{fill:{color}}}.far{{stroke:{far}}}"
        f".gap{{stroke:{bg}}}.head,.nose{{fill:{color}}}</style>"
    )
    return svg.replace("<g ", style + "<g ", 1)


def _escape(text):
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
