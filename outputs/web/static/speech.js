/* Reading aloud with the browser's own voices (the Web Speech API), shared by the pose
   pages ("Read it to me") and the player. Exposes window.Yoga.Speaker and helpers.

   What this works around (docs/notes/hurdles.md, "Reading aloud"):
   - Browsers only let a page speak after the person has clicked or tapped something on that
     page (Chrome since version 71; Safari on iPhone is stricter still). So the first speak
     must happen inside a click handler: call unlock() there. This is also why the player
     stays on one page and shows each pose page in a frame, instead of navigating to it.
   - Chrome's online "Google" voices stop dead after about 15 seconds of continuous speech
     and never report that they finished. We speak one sentence at a time, and a watchdog
     moves on if a sentence never reports its end.
   - Voices load late and differ on every device, so the list is read when it changes.
   With no speech engine at all, the Speaker still "speaks": it shows each sentence for
   about as long as it would take to say, so the player keeps its rhythm as captions. */
(function () {
  "use strict";
  const synth = window.speechSynthesis || null;

  /** Swap "left" and "right", keeping capitals: reads a right-side cue for the left side. */
  function mirrorSides(text) {
    return text.replace(/\b(left|right)\b/gi, (word) => {
      const swap = /^l/i.test(word) ? "right" : "left";
      if (word === word.toUpperCase()) return swap.toUpperCase();
      if (word[0] === word[0].toUpperCase()) return swap[0].toUpperCase() + swap.slice(1);
      return swap;
    });
  }

  /** Split text into sentences (the build already does this for pose cues). */
  function splitSentences(text) {
    return (text || "")
      .replace(/\s+/g, " ")
      .trim()
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
      .filter(Boolean);
  }

  /** Roughly how long a sentence takes to say, in ms (about 150 words a minute at rate 1). */
  function estimateMs(text, rate) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return Math.max(900, ((words / 2.5) * 1000) / (rate || 1));
  }

  class Speaker {
    constructor({ rate = 1, voiceName = "", lang = document.documentElement.lang || "en" } = {}) {
      this.rate = rate;
      this.voiceName = voiceName;
      this.lang = lang.toLowerCase();
      this.token = 0; // bumped on every new speak() or cancel(); stale callbacks compare against it
      this.silent = !synth;
      this.unlocked = false;
      this._current = null; // Chrome can garbage-collect an utterance mid-speech and skip its "end"
    }

    get available() {
      return !!synth;
    }

    /** Voices in this page's language: the device default first, then on-device ones, then by name. */
    voices() {
      if (!synth) return [];
      return synth
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith(this.lang))
        .sort((a, b) => b.default - a.default || b.localService - a.localService || a.name.localeCompare(b.name));
    }

    voice() {
      return this.voices().find((v) => v.name === this.voiceName) || null;
    }

    /** Call from inside a click or tap handler, before any speech that might come later. */
    unlock() {
      if (!synth || this.unlocked) return;
      this.unlocked = true;
      try {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      } catch (e) {
        /* speech not allowed or not available: captions still work */
      }
    }

    /** Stop speaking now. Any pending speak() resolves "cancelled". */
    cancel() {
      this.token++;
      if (synth) synth.cancel();
    }

    /**
     * Say a list of sentences in order. Resolves "done" when the last one ends, or
     * "cancelled" if cancel() or another speak() interrupts it.
     * onSentence(index, text) runs as each sentence starts (for captions, and so a paused
     * player knows where to pick up again).
     */
    speak(list, { start = 0, onSentence = null } = {}) {
      const token = ++this.token;
      if (synth) synth.cancel();
      return new Promise((resolve) => {
        let i = start;
        const next = () => {
          if (token !== this.token) return resolve("cancelled");
          if (i >= list.length) return resolve("done");
          const text = list[i];
          if (onSentence) onSentence(i, text);
          i++;
          this._sayOne(text, token).then(next);
        };
        next();
      });
    }

    /** Fire-and-forget for short cues ("Halfway."). */
    say(text) {
      return this.speak([text]);
    }

    _sayOne(text, token) {
      return new Promise((resolve) => {
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(watchdog);
          resolve();
        };
        // Silent: wait as long as the sentence would take. Speaking: give up well past that.
        const wait = this.silent ? estimateMs(text, this.rate) : estimateMs(text, this.rate) * 2.5 + 2000;
        const watchdog = setTimeout(() => {
          if (!this.silent && synth && token === this.token) synth.cancel();
          finish();
        }, wait);
        if (this.silent) return;
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.rate = this.rate;
          const v = this.voice();
          if (v) {
            u.voice = v;
            u.lang = v.lang;
          } else {
            u.lang = document.documentElement.lang || "en";
          }
          u.onend = finish;
          u.onerror = finish;
          this._current = u;
          if (synth.paused) synth.resume();
          synth.speak(u);
        } catch (e) {
          finish();
        }
      });
    }
  }

  window.Yoga = Object.assign(window.Yoga || {}, { Speaker, mirrorSides, splitSentences, estimateMs });
})();
