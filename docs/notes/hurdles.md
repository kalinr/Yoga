# The hard parts

*(2026-12-20, at setup.)* What's likely to be hardest, roughly in order, and what the setup already does about each.

## 1. AI pictures of bodies in yoga poses

Image models are good at people standing, sitting and walking, and bad at unusual body shapes: limbs that merge or multiply, extra or missing fingers, knees bending the wrong way, the wrong foot forward, a twist that turns into something anatomically impossible. Yoga poses are exactly the shapes they get wrong. On a page that teaches people how to hold their bodies, a wrong picture is a safety problem, not a cosmetic one.

On top of that, a set needs to be **consistent**: the same character, proportions, outfit and camera angle across 60-odd poses and two images each.

What helps:
- **Steer by pose, not just by prompt.** ControlNet's OpenPose model (with Stable Diffusion, which Kalin has run on his second PC) takes a stick-figure skeleton and draws a character in that exact pose. Our figure keypoints map straight onto it (SCHEMA, "Figures"), so the skeletons come free. Hosted tools that accept a pose or reference image are the fallback.
- **One character, fixed:** a character sheet, a fixed seed or character reference (or a small LoRA trained on approved images), and every prompt recorded in the data.
- **Expect to make several per keeper.** A few to ten generations per usable image is likely for the hard poses; two images × 60 poses makes each style a real chunk of work, so a style is worth piloting on five poses first.
- **Check each one against the steps** before it goes in: which foot is forward, where the hands are, the side, the view.
- **Mirroring:** the player shows the left side by mirroring the right-side picture. That works only if the character has nothing asymmetric (a side parting, a logo, a watch). Worth writing into the style guide.

The simple figures in this setup are a hedge: they're always right, cost nothing, and may be good enough to be the first set themselves.

## 2. Getting the instructions right, and safe

Neither of us is a yoga teacher. The instructions need checking against good sources, the cautions need to be conservative, and nothing can be copied (CC0 means it all has to be ours). Names, alignment cues and even what counts as "beginner" differ between traditions (Iyengar, Ashtanga, Hatha, Yin, Bikram); the same name can mean different poses (Half Moon is a standing balance in most styles and a side bend in Bikram). Rules for this are in CLAUDE.md and VISION; a yoga teacher reading over each batch would be worth a lot, if Kalin knows one.

## 3. Reading aloud in the browser

The Web Speech API is free and needs no server, but it has quirks that shaped the player:

- **A page may only speak after the person clicks or taps something on it.** Chrome made `speechSynthesis.speak()` fail without a user activation in version 71 ([Chrome 71 deprecations](https://developer.chrome.com/blog/chrome-71-deps-rems)); Safari on iPhone is at least as strict. Navigating to a new page can start that over: Chrome has carried the permission across same-site page loads, but other browsers don't promise it, and a page opened from disk has no site at all. **So the player never navigates.** It's one page that shows each pose page in a frame, in a bare "embed" mode (`?embed&side=left`), and does all the talking itself. The Start button speaks inside its own click handler.
- **Chrome's online ("Google") voices stop after about 15 seconds of continuous speech** and then never report that they finished ([Chromium issue 41294170](https://issues.chromium.org/issues/41294170), open since 2017; [workarounds](https://stackoverflow.com/questions/21947730/chrome-speech-synthesis-with-longer-texts)). The player speaks one sentence at a time, and a watchdog moves on if a sentence never reports its end. That's one more reason the `cue` is written in short sentences.
- **Voices differ on every device and browser.** Some are lovely, some robotic. The player lists the device's voices and remembers the choice.
- **Phones sleep.** The player asks for a screen wake lock while it runs (Chrome, Edge, and Safari since 16.4). A locked phone pauses the page's timers and speech, so the session pauses.
- **Sanskrit comes out mangled** in English voices, so the player only says the English name. Each pose has a `say` respelling if we later want to try.
- **The voice's timing is unknown ahead of time**, so the hold countdown starts after the instructions finish, not when the pose appears.

If browser voices disappoint, the upgrade is pre-made audio: each pose's cue recorded once with a good neural voice and committed as small audio files. That gives one consistent voice everywhere, at the cost of a generation step and some hosting. Worth deciding after hearing the browser voices on Kalin's devices.

All of this is tested with a fake speech engine in `scripts/check_site.py`, but only real devices can tell us how it sounds and whether iPhone Safari behaves.

## 4. Printing cards

- **Text versus size:** six steps fit a postcard comfortably, but on a playing-card back they only fit at about 6 pt, which is too small to read on a mat. Small cards need a short version of the steps (open questions).
- **Double-sided alignment:** the cards page mirrors each row of backs so they land behind their fronts when the sheet flips on its long edge. Home printers shift the back by a millimetre or two, which is why the cut lines are generous. A print shop needs a PDF with bleed and crop marks instead (PLAN, Phase 5).
- **Browser print dialogs** add margins and scale unless told not to; the page reminds people.

## 5. Left and right

Everything two-sided is written and drawn for the right side, and the left side is made by swapping words and mirroring the figure (SCHEMA, "Sides"). That keeps the data half the size and the sides consistent, but it depends on "right" and "left" only ever meaning sides in the text. `build.py` catches the usual slips.

## 6. Volume

About 60 poses × (steps, cue, cautions, sources, figure, two images × each style). The data-first setup keeps the generated parts free, but the writing, checking and images are real work. Batches of about ten, each checked before the next, the way History of Spaceflight went decade by decade.
