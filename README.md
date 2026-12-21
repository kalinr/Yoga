# Yoga Poses

*(Working title.)* One page per yoga pose: what it is, how to get into it, how to make it easier or harder, and what to be careful of. Every pose has a picture, a level and tags, and the same data becomes several things:

1. **Web pages:** one per pose, plus a gallery you can filter by level, position and kind of pose.
2. **Printable cards:** picture on the front, instructions on the back, in a few sizes, laid out for double-sided printing.
3. **A program player:** put poses in order with hold times, press Start, and it shows each pose page in turn, reads the instructions aloud with the browser's own voices, counts down each hold and moves on. Programs can be saved in the browser or shared as a link.
4. **Open data:** every pose as JSON (`data/poses.json` on the site), for anyone to build on.

Pictures come in **styles**. For now every pose has a simple figure drawn from body keypoints in its data file. The first AI-made set will be simple characters, and more styles can follow; each pose can carry one or two images per style.

Started by Kalin Ringkvist with Claude in December 2026, on the same pattern as [History of Spaceflight](https://github.com/kalinr/history-of-spaceflight).

## Where things are

| Path | What |
|---|---|
| [`docs/PLAN.md`](docs/PLAN.md) | Phases, status, what's next |
| [`docs/VISION.md`](docs/VISION.md) | Editorial guide: who it's for, voice, safety, how instructions are written |
| [`docs/SCHEMA.md`](docs/SCHEMA.md) | Data format for poses, figures, images and programs |
| [`docs/notes/hurdles.md`](docs/notes/hurdles.md) | The hard parts, and how the setup deals with them |
| [`docs/notes/open-questions.md`](docs/notes/open-questions.md) | Decisions waiting on Kalin |
| [`docs/notes/pose-list.md`](docs/notes/pose-list.md) | Candidate list of poses for the first batches |
| `data/poses/` | One YAML file per pose: the source of truth |
| `data/taxonomy.yaml` | Levels, positions and categories every tag must come from |
| `data/image-styles.yaml` | The picture styles |
| `data/programs/` | Preset programs for the player |
| `scripts/build.py` | Validates the data and builds the site into `outputs/web/` |
| `scripts/figure.py` | Draws each pose's simple figure as SVG from its keypoints |
| `scripts/check_site.py` | Checks the built site in a headless browser, including a full player run |
| `web/` | Templates, styles and scripts for the site; settings in `web/site.yaml` |
| [`outputs/web/`](outputs/web/) | The built site, committed, ready to upload |
| [`PROMPTS.md`](PROMPTS.md) | Running log of the prompts that drive the project |

## Status

Phase 0, setup, is done: the data format, the build, the gallery, pose pages, cards and the player all work end to end with six sample poses (written from general knowledge and not yet checked against sources). See [`docs/PLAN.md`](docs/PLAN.md).

## Building

```sh
pip install pyyaml jinja2
python3 scripts/build.py          # validate and build into outputs/web/
python3 scripts/build.py --check  # validate only
```

Open `outputs/web/index.html` straight from disk, or serve the folder (`python3 -m http.server -d outputs/web`). Everything uses relative links, so the folder can be uploaded anywhere. The player reads aloud only after you press Start (browsers require a click first) and works best in Chrome, Edge or Safari.

To check the build in a headless browser: `pip install playwright`, then `python3 scripts/check_site.py`.

## License

Everything written for this project (the pose text, the data, the scripts and the docs) is dedicated to the public domain under [CC0 1.0](LICENSE). Fork it, change it, sell it, build on it: no permission or credit needed, though credit is always appreciated.

To the extent possible under law, Kalin Ringkvist has waived all copyright and related or neighboring rights to this project. This work is published from: United States.

Images made with AI tools are offered on the same terms, as far as the law allows; each image's entry in the data records the tool that made it. Anything that isn't ours (a quoted source, an outside image) keeps its own terms, recorded beside it.

*The pages describe poses. They aren't a substitute for a teacher or for medical advice.*
