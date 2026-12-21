# Open questions

Decisions waiting on Kalin. Tick each with the date and what was decided.

## The project
- [ ] **Name.** "Yoga Poses" is a placeholder (`web/site.yaml`).
- [ ] **Who it's for.** Claude's draft (VISION): people practising on their own, mostly beginners and improvers. Anyone else in mind: teachers, kids, older people, chair yoga?
- [ ] **How many poses, and which.** Candidate list in `docs/notes/pose-list.md`; first batch of 30–40?
- [ ] **Hosting.** www.kalinflash.com/yoga/, uploaded by hand like History of Spaceflight? Or GitHub Pages from this repo (free, updates on every push)?
- [ ] **Does anyone check the instructions?** A yoga teacher reading over each batch would help a lot.

## Names and tags
- [ ] **Which tradition's names and alignment come first** when they differ? Claude's suggestion: the common modern Hatha/Iyengar-influenced names, with others under `aka`.
- [ ] **Three levels** (beginner, intermediate, advanced), or more?
- [ ] **Holds in seconds or breaths?** The data uses seconds; pages could say "about 5 breaths".

## Pictures
- [ ] **Which tool for the first AI set?** Stable Diffusion + ControlNet on the second PC (best control, free, more setup), or a hosted tool? Claude can also try the Canva connector's image generator.
- [ ] **Are the simple figures good enough for set one**, with AI characters as set two? Or AI from the start?
- [ ] **The character:** one person or several? Look, age, outfit, style (flat vector, soft 3D, watercolour, line art)?
- [ ] **One or two images per pose:** the pose itself plus what for the second: the setup, a variation, a different angle, the easier version?

## Cards
- [ ] **Sizes** to support: postcard (6 × 4 in), playing card (2.5 × 3.5 in), one per page? Tarot size (2.75 × 4.75 in) is common for yoga decks.
- [ ] **Home printer or print shop?** A print shop needs bleed, crop marks and a PDF.
- [ ] **Short text for small cards:** add a `card_steps` field (3–4 short steps), or show only the cue on the back?

## The player
- [ ] **Browser voices or pre-made audio?** Decide after trying the player on your phone and computer (hurdles, "Reading aloud").
- [ ] **What it should say:** is name + instructions + "Hold for 30 seconds" + "Halfway" + "Release" the right amount? Countdown in the last few seconds?
- [ ] **Flows** like Sun Salutation (one breath per movement): a mode of their own?
- [ ] **Music or ambient sound** under the voice?
