# Instructions for Claude sessions in this repo

## Start every session by reading
1. `docs/PLAN.md`: status checkboxes and the next steps.
2. `docs/VISION.md`: who this is for, the voice, and the safety rules for instructions.
3. `docs/SCHEMA.md`: before touching `data/`.
4. `docs/notes/open-questions.md`: what's still undecided.

`git pull` first: more than one chat may push to this repo.

## Rules
- **Data is the source of truth.** Pose pages, cards, the player and `poses.json` are all generated from `data/`. Never hand-edit anything in `outputs/web/`.
- **One file per pose**, `data/poses/<id>.yaml`. The id is the file name and the page URL, so **never rename an id once the site is live**; add the new name to `aka` instead.
- **Write in your own words.** No copying instructions from books, sites or apps. Use sources to check facts and safety, then write it fresh.
- **Every pose needs sources** before `verified: true`. Prefer established references (Iyengar's *Light on Yoga*, Yoga Journal, Yoga International, Yoga Alliance resources) and, for cautions, medical sources (NIH/NCCIH, Mayo Clinic, physiotherapy guidance). Leave `verified: false` until checked, with what's missing in `notes`.
- **Safety first** (VISION, "Safety"): conservative cautions, an easier version for every pose, no health claims beyond what a pose stretches or strengthens.
- **Steps and cues are written for the right side** (SCHEMA, "Sides"). In `steps`, `cue` and `release`, "right" and "left" may only mean sides; the player swaps them for the left side. `build.py` rejects a few phrases like "right away".
- **The spoken `cue` is written for the ear** (VISION, "Writing for the voice"): short sentences, one action each, no lists, numbers or parentheses.
- **Figures:** after changing a pose's `figure` keypoints, look at the result (a screenshot of the page or `outputs/web/img/figures/<id>.svg`); a figure that's wrong is worse than none.
- **Images:** each needs `style`, `file`, `alt` and `made_with` (and the prompt, if AI-made) before it's used. Web-sized files go in `outputs/web/img/poses/<style>/`; originals and rejected candidates stay out of Git (`media/`, gitignored). See SCHEMA, "Images".
- **Run `python3 scripts/build.py`** after any data or template change. It must pass before committing. Commit `outputs/web/` with the change.
- **After changing anything in `web/static/*.js`**, run `python3 scripts/check_site.py` (needs Playwright). It runs the player end to end with a fake speech engine.
- **Research:** Kalin prefers the Exa connector for discovery searches; use web search and fetch to verify.
- **Open questions** go in `docs/notes/open-questions.md` as checkboxes; tick them with the date and what was decided.
- **Commit after each batch** with a clear message, and update the status in `docs/PLAN.md`.
- **Log Kalin's prompts** that set direction in `PROMPTS.md` (date + text).
- Kalin is a senior front-end engineer (Angular/TypeScript). Technical explanations can assume that.
