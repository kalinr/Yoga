/* Small things every page needs: show the parts that only work with JavaScript, filter the
   gallery, mirror the steps for a left-side view in the player, and the "Read it to me" button. */
(function () {
  "use strict";
  const root = document.documentElement;
  root.classList.add("js");
  document.querySelectorAll(".js-only[hidden]").forEach((el) => (el.hidden = false));

  // --- Gallery filters (index.html) -------------------------------------------------------
  const filters = document.querySelector(".gallery-page .filters");
  if (filters) {
    const tiles = [...document.querySelectorAll(".pose-tile")];
    const empty = document.querySelector(".gallery-page .empty");
    const count = filters.querySelector(".count");
    const apply = () => {
      const f = Object.fromEntries(new FormData(filters));
      const q = (f.q || "").trim().toLowerCase();
      let shown = 0;
      tiles.forEach((t) => {
        const ok =
          (!f.level || t.dataset.level === f.level) &&
          (!f.position || t.dataset.position === f.position) &&
          (!f.category || t.dataset.categories.split(" ").includes(f.category)) &&
          (!q || t.dataset.search.includes(q));
        t.hidden = !ok;
        if (ok) shown++;
      });
      empty.hidden = shown > 0;
      count.textContent = shown === tiles.length ? `${shown} poses` : `${shown} of ${tiles.length} poses`;
    };
    filters.addEventListener("input", apply);
    apply();
  }

  // --- Left side in the player (pose.html?embed&side=left) ----------------------------------
  // Steps are written for the right side (SCHEMA, "Sides"); on the left, swap the words and
  // mirror the figure (the CSS flips it).
  if (root.classList.contains("side-left") && window.Yoga) {
    document.querySelectorAll("[data-mirror]").forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) n.nodeValue = Yoga.mirrorSides(n.nodeValue);
    });
  }

  // --- "Read it to me" (pose pages) -------------------------------------------------------
  const listen = document.querySelector("button.listen");
  if (listen && window.Yoga) {
    const speaker = new Yoga.Speaker({ rate: 0.95, voiceName: readVoice() });
    if (!speaker.available) {
      listen.closest(".listen-row").hidden = true;
    } else {
      const label = listen.textContent;
      let speaking = false;
      listen.addEventListener("click", () => {
        if (speaking) {
          speaker.cancel();
          return;
        }
        speaker.unlock();
        const lines = [document.querySelector(".pose-head h1").textContent + "."].concat(JSON.parse(listen.dataset.say));
        if (listen.dataset.sides === "both") lines.push("Then do the same on the left side.");
        speaking = true;
        listen.textContent = "Stop reading";
        speaker.speak(lines).then(() => {
          speaking = false;
          listen.textContent = label;
        });
      });
    }
  }

  // The voice picked in the player, if any, so pages sound the same.
  function readVoice() {
    try {
      return (JSON.parse(localStorage.getItem("yoga.settings")) || {}).voice || "";
    } catch (e) {
      return "";
    }
  }
})();
