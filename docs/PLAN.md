# Plan

## Status

- [x] **Phase 0: Setup** *(2026-12-20)*. Repo, docs, data format, build (`scripts/build.py`), simple figures from keypoints (`scripts/figure.py`), gallery, pose pages, printable cards, the program player with speech, a browser check (`scripts/check_site.py`), and six sample poses (Mountain, Tree, Warrior II, Downward-Facing Dog, Child's Pose, Cobra) written from general knowledge, `verified: false`. Two preset programs.
- [ ] **Phase 1: The pose list.** Settle the decisions in `docs/notes/open-questions.md` (audience, scope, naming, levels), then agree on the poses and their order. A candidate list of about 60 is in `docs/notes/pose-list.md`; the first batch is probably 30–40 beginner and intermediate poses.
- [ ] **Phase 2: Writing and checking the poses.** Batches of about ten: each pose sourced, its steps, cue, release, easier and harder versions and cautions written, figure keypoints added and looked at, `verified: true`. The six samples get checked in the first batch.
- [ ] **Phase 3: The first image set (simple characters).** Choose the tool and the character (open questions), make a style guide and a test batch of five poses, then the rest. Every image checked against its steps before it goes in. See "Images" below.
- [ ] **Phase 4: The website.** Name, hosting (www.kalinflash.com/yoga/?), an about page, a style switcher once there are two image styles, a sitemap, `noindex` off at launch. WordPress embedding works the same way as History of Spaceflight (upload the folder; link or iframe it).
- [ ] **Phase 5: Cards.** Decide sizes and whether they're printed at home or by a print shop. Short card text for small cards (`card_steps`, see open questions). For a print shop: a PDF with bleed and crop marks, made by headless Chrome from the cards page.
- [ ] **Phase 6: The player.** Test on real devices (iPhone Safari, Android Chrome, desktop Chrome, Edge, Firefox) and fix what they find. More presets (morning, bedtime, desk break, a Sun Salutation). Breath-paced holds, flows (one breath per pose, no instructions), maybe a quiet background track, and working offline (a PWA) so it runs without a connection.
- [ ] **Phase 7: More image styles.** Each a new entry in `data/image-styles.yaml` and a folder of images; the pages switch between them.

## Images

Getting accurate, consistent pictures of bodies in yoga poses is the hardest part of this project (`docs/notes/hurdles.md`). The plan:

1. **The keypoints are the source of truth for the shape of a pose.** Each pose's `figure` block says where the joints are, and the simple figure is drawn from it. The same points can be exported as an OpenPose skeleton to steer an image model (ControlNet), so every style shows the same pose, the same way round.
2. **Pick a tool that can be steered by pose**, not just by prompt: Stable Diffusion with ControlNet on Kalin's second PC is the strongest option; hosted tools with a pose or reference image are the alternative. To do once chosen: `scripts/openpose.py`, which writes each pose's skeleton as a ControlNet input image.
3. **One character, one look:** a written character sheet and style guide, a fixed seed or character reference, and the prompts recorded in each image's data so a set can be redone.
4. **Test batch first:** five poses (one front view, one side view, a balance, a floor pose, a twist), judged against the figures and the steps, before doing the rest.
5. **Check every image** against its steps (which foot is forward, where the hands are, which way it faces) before it goes in.

## The player

Built and working with fake speech in a headless browser. How it works, and why it's one page with a frame rather than navigating from pose page to pose page, is in `docs/notes/hurdles.md`, "Reading aloud". Programs are data (`data/programs/`), and people can build their own, save them in the browser and share them as links. Still to do: real-device testing (Phase 6).
