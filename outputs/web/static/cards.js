/* Lays out the printable cards (cards.html) into page-sized sheets.

   Every card is built once by the build, front and back, in #card-source. This script
   copies the chosen ones onto sheets: a sheet of fronts, then (for double-sided printing)
   a sheet of backs with each row mirrored, so that when the paper flips on its long edge
   each back lands behind its own front. Empty cells keep their place so the grid lines up. */
(function () {
  "use strict";
  const form = document.getElementById("card-form");
  if (!form) return;
  const cards = [...document.querySelectorAll("#card-source .card")];
  const sheets = document.getElementById("sheets");
  const count = form.querySelector(".count");
  const LAYOUTS = { poker: { cols: 3, rows: 3 }, postcard: { cols: 1, rows: 2 }, full: { cols: 1, rows: 1 } };
  const pageRule = document.createElement("style");
  document.head.append(pageRule);

  function chosen(f) {
    return cards.filter(
      (c) =>
        (!f.level || c.dataset.level === f.level) &&
        (!f.position || c.dataset.position === f.position) &&
        (!f.category || c.dataset.categories.split(" ").includes(f.category))
    );
  }

  /** A copy of one face, with ids removed (the originals keep theirs). */
  function face(card, which) {
    const el = card.querySelector(".card-" + which).cloneNode(true);
    el.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    el.querySelectorAll("[aria-labelledby]").forEach((n) => n.removeAttribute("aria-labelledby"));
    return el;
  }

  function sheet(faces, kind) {
    const s = document.createElement("section");
    s.className = "sheet sheet-" + kind;
    s.setAttribute("aria-label", kind === "backs" ? "Backs" : "Fronts");
    faces.forEach((f) => {
      const cell = document.createElement("div");
      cell.className = "cell" + (f ? "" : " empty");
      if (f) cell.append(f);
      s.append(cell);
    });
    return s;
  }

  function layout() {
    const f = Object.fromEntries(new FormData(form));
    const { cols, rows } = LAYOUTS[f.size];
    const per = cols * rows;
    document.body.dataset.size = f.size;
    document.body.dataset.paper = f.paper;
    pageRule.textContent = `@page { size: ${f.paper === "a4" ? "A4" : "letter"} portrait; margin: 0; }`;
    sheets.style.setProperty("--cols", cols);
    sheets.innerHTML = "";
    const list = chosen(f);
    for (let start = 0; start < list.length; start += per) {
      const chunk = list.slice(start, start + per);
      const fronts = Array.from({ length: per }, (_, k) => (chunk[k] ? face(chunk[k], "front") : null));
      sheets.append(sheet(fronts, "fronts"));
      if (f.sides === "duplex") {
        // Flipping on the long edge mirrors each row left to right.
        const backs = new Array(per).fill(null);
        chunk.forEach((c, k) => {
          const row = Math.floor(k / cols);
          const col = k % cols;
          backs[row * cols + (cols - 1 - col)] = face(c, "back");
        });
        sheets.append(sheet(backs, "backs"));
      }
    }
    const pages = sheets.children.length;
    count.textContent = `${list.length} ${list.length === 1 ? "card" : "cards"}, ${pages} ${pages === 1 ? "page" : "pages"}`;
  }

  form.addEventListener("input", layout);
  layout();
})();
