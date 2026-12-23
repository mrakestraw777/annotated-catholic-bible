let currentTranslation = null;
let annotations = [];
let odrAnnotations = {};
let bookNameByNum = {};
let isNotesView = false;
let isRosaryView = false;
let rosaryData = null;
let prayersData = null;
let activeRosaryKey = null;
let jumpHistory = [];

const toggleViewBtn = document.getElementById("toggle-view-btn");
const bookSelect = document.getElementById("book-select");
const chapterSelect = document.getElementById("chapter-select");
const translationSelect = document.getElementById("translation-select");
const searchInput = document.getElementById("search-input");
const toggleOdr = document.getElementById("toggle-odr");
const reader = document.getElementById("reader");
const notesView = document.getElementById("notes-view");
const rosaryView = document.getElementById("rosary-view");
const rosaryViewBtn = document.getElementById("rosary-view-btn");
const drawer = document.getElementById("drawer");
const drawerTitle = document.getElementById("drawer-title");
const drawerBody = document.getElementById("drawer-body");

async function init() {
  const [annRes, odrRes, rosRes, prRes] = await Promise.all([
    fetch("data/annotations.json"),
    fetch("data/odr_annotations.json"),
    fetch("data/rosary.json"),
    fetch("data/prayers.json"),
  ]);
  annotations = await annRes.json();
  odrAnnotations = await odrRes.json();
  rosaryData = await rosRes.json();
  prayersData = await prRes.json();
  await loadTranslation(translationSelect.value);
}

async function loadTranslation(code) {
  const res = await fetch(`data/translations/${code}.json`);
  currentTranslation = await res.json();
  bookNameByNum = {};
  currentTranslation.books.forEach((b) => {
    bookNameByNum[b.book_number] = b.book_name;
  });
  populateBooks();
  if (!applyHashRoute()) {
    renderChapter();
  }
}

function applyHashRoute() {
  const raw = window.location.hash.replace("#", "").trim();
  if (!raw) return false;
  if (raw === "notes") {
    setView(true);
    return true;
  }
  if (raw === "rosary") {
    setRosaryView(true);
    return true;
  }
  const cid = Number(raw);
  if (!Number.isFinite(cid) || cid <= 0) return false;
  jumpToCanonicalId(cid, false);
  return true;
}

function formatRef(cid) {
  const num = Number(cid);
  const bookNum = Math.floor(num / 1_000_000);
  const chNum = Math.floor((num % 1_000_000) / 1000);
  const vNum = num % 1000;
  const name = bookNameByNum[bookNum] || `Book ${bookNum}`;
  return `${name} ${chNum}:${vNum}`;
}

function populateBooks() {
  bookSelect.innerHTML = "";
  currentTranslation.books.forEach((b, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = b.book_name;
    bookSelect.appendChild(opt);
  });
  populateChapters();
}

function populateChapters() {
  const book = currentTranslation.books[bookSelect.value];
  chapterSelect.innerHTML = "";
  Object.keys(book.chapters).forEach((ch) => {
    const opt = document.createElement("option");
    opt.value = ch;
    opt.textContent = `Chapter ${ch}`;
    chapterSelect.appendChild(opt);
  });
}

function getAdjacentChapter(step) {
  const bIdx = Number(bookSelect.value);
  const book = currentTranslation.books[bIdx];
  const chapters = Object.keys(book.chapters);
  const cIdx = chapters.indexOf(chapterSelect.value);

  if (cIdx + step >= 0 && cIdx + step < chapters.length) {
    return { bIdx, ch: chapters[cIdx + step] };
  }
  const nextBIdx = bIdx + step;
  if (nextBIdx < 0 || nextBIdx >= currentTranslation.books.length) return null;
  const nextChapters = Object.keys(currentTranslation.books[nextBIdx].chapters);
  return {
    bIdx: nextBIdx,
    ch: step > 0 ? nextChapters[0] : nextChapters[nextChapters.length - 1],
  };
}

function renderChapter(highlightCid = null, updateHash = true) {
  const bIdx = Number(bookSelect.value);
  const book = currentTranslation.books[bIdx];
  const ch = chapterSelect.value;
  const verses = book.chapters[ch];
  const showOdr = toggleOdr.checked;

  if (updateHash) {
    const cid = highlightCid || (book.book_number * 1_000_000 + Number(ch) * 1000);
    const targetHash = `#${cid}`;
    if (window.location.hash !== targetHash) {
      history.pushState(null, "", targetHash);
    }
  }

  reader.innerHTML = `<h1>${book.book_name} ${ch}</h1>`;
  verses.forEach((v) => {
    const span = document.createElement("span");
    span.className = "verse";
    span.dataset.canonicalId = v.id;

    const verseAnns = annotations.filter((a) => a.canonical_id === v.id);
    let html = escapeHtml(v.text);

    verseAnns.forEach((ann) => {
      if (!ann.selected_text || !ann.selected_text.trim()) {
        const label = ann.note_type ? ann.note_type.charAt(0).toUpperCase() + ann.note_type.slice(1) : "Note";
        const marker = label.charAt(0);
        html += `<sup class="verse-note-trigger" data-ann-id="${ann.id}" title="${escapeHtml(label)} (${escapeHtml(ann.source || "Personal")})">${escapeHtml(marker)}</sup>`;
        return;
      }
      const phrases = ann.selected_text.split("|").map((x) => x.trim()).filter(Boolean);
      phrases.forEach((phrase, idx) => {
        const target = escapeHtml(phrase);
        const replacement = `<span class="gloss-trigger" data-ann-id="${ann.id}" data-phrase-idx="${idx}" title="Click to expand">${target}</span>`;
        html = html.replace(target, replacement);
      });
    });

    const odrNotes = showOdr ? odrAnnotations[String(v.id)] : null;
    const odrHtml = odrNotes
      ? `<span class="odr-marker" data-odr-cid="${v.id}" title="View 1609/1582 note">†</span>`
      : "";
    const backlinks = getBacklinks(v.id);
    const backlinkHtml = backlinks.length
      ? `<span class="backlink-marker" data-backlink-cid="${v.id}" title="Referenced by ${backlinks.length} note(s)">⇄</span>`
      : "";

    span.innerHTML = `<span class="verse-num">${v.v}</span>${html}${odrHtml}${backlinkHtml} `;
    reader.appendChild(span);
  });

  const prev = getAdjacentChapter(-1);
  const next = getAdjacentChapter(1);
  const nav = document.createElement("nav");
  nav.className = "chapter-nav";
  nav.innerHTML = `
    <button class="nav-btn" id="prev-ch-btn" ${prev ? "" : "disabled"}>← ${prev ? `${currentTranslation.books[prev.bIdx].book_name} ${prev.ch}` : "Start"}</button>
    <button class="nav-btn" id="next-ch-btn" ${next ? "" : "disabled"}>${next ? `${currentTranslation.books[next.bIdx].book_name} ${next.ch}` : "End"} →</button>
  `;
  reader.appendChild(nav);

  document.getElementById("prev-ch-btn").onclick = () => {
    if (!prev) return;
    bookSelect.value = prev.bIdx;
    populateChapters();
    chapterSelect.value = prev.ch;
    renderChapter();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  document.getElementById("next-ch-btn").onclick = () => {
    if (!next) return;
    bookSelect.value = next.bIdx;
    populateChapters();
    chapterSelect.value = next.ch;
    renderChapter();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (highlightCid) {
    const targetVerse = reader.querySelector(`.verse[data-canonical-id="${highlightCid}"]`);
    if (targetVerse) {
      targetVerse.classList.add("verse-active");
      targetVerse.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
}

function renderNotesView(filterQuery = "") {
  const q = filterQuery.trim().toLowerCase();
  const showOdr = toggleOdr.checked;
  let html = `<h1>Study Notes</h1>`;

  const matchingPersonal = annotations.filter((a) => {
    if (!q) return true;
    const source = a.source || "Personal";
    const hay = `${formatRef(a.canonical_id)} ${source} ${a.selected_text} ${a.expanded_gloss || ""} ${a.commentary || ""}`.toLowerCase();
    return hay.includes(q);
  });

  html += `<div class="notes-section-title">Personal Notes (${matchingPersonal.length})</div>`;
  if (!matchingPersonal.length) {
    html += `<p style="color:var(--muted);">No matching personal notes.</p>`;
  } else {
    html += matchingPersonal
      .map((a) => {
        const ref = formatRef(a.canonical_id);
        const source = a.source || "Personal";
        return `<div class="note-card">
          <div class="note-card-header">
            <a class="note-verse-link" href="#${a.canonical_id}" data-cid="${a.canonical_id}">${escapeHtml(ref)} →</a>
            <span class="note-badge">${escapeHtml(source)}</span>
          </div>
          <div><strong>${a.selected_text ? `"${escapeHtml(a.selected_text.replaceAll("|", "\" / \""))}"` : escapeHtml(a.note_type ? a.note_type.charAt(0).toUpperCase() + a.note_type.slice(1) : "Whole-verse note")}</strong></div>
          ${a.expanded_gloss ? `<div class="note-gloss">→ [${escapeHtml(a.expanded_gloss)}]</div>` : ""}
          ${a.commentary ? `<div>${escapeHtml(a.commentary)}</div>` : ""}
        </div>`;
      })
      .join("");
  }

  if (showOdr) {
    const odrItems = [];
    for (const [cid, list] of Object.entries(odrAnnotations)) {
      const ref = formatRef(cid);
      for (const n of list) {
        if (q) {
          const hay = `${ref} Douay-Rheims 1609 1582 ${n.title || ""} ${n.text || ""}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        odrItems.push({ cid, ref, ...n });
      }
    }
    odrItems.sort((a, b) => Number(a.cid) - Number(b.cid));

    html += `<div class="notes-section-title">1609/1582 Douay-Rheims Notes (${odrItems.length})</div>`;
    const preview = odrItems.slice(0, 150);
    html += preview
      .map((n) => {
        const marginHtml =
          n.margin_notes && n.margin_notes.length
            ? `<div class="odr-margin">${n.margin_notes.map(escapeHtml).join(" • ")}</div>`
            : "";
        return `<div class="note-card">
          <div class="note-card-header">
            <a class="note-verse-link" href="#${n.cid}" data-cid="${n.cid}">${escapeHtml(n.ref)} →</a>
            <span class="note-badge">Douay-Rheims (1609/1582)</span>
          </div>
          ${n.title ? `<div class="odr-note-title">${escapeHtml(n.title)}</div>` : ""}
          <div>${escapeHtml(n.text)}</div>
          ${marginHtml}
        </div>`;
      })
      .join("");

    if (odrItems.length > preview.length) {
      html += `<p style="color:var(--muted); font-size:0.88rem;">Showing first ${preview.length} of ${odrItems.length} notes. Use the search bar to filter.</p>`;
    }
  }

  notesView.innerHTML = html;
}

function setView(notesMode, updateHash = true) {
  isNotesView = notesMode;
  isRosaryView = false;
  rosaryView.classList.add("hidden");
  rosaryViewBtn.classList.remove("active");
  toggleViewBtn.classList.toggle("active", isNotesView);
  toggleViewBtn.textContent = isNotesView ? "Scripture View" : "Notes View";
  reader.classList.toggle("hidden", isNotesView);
  notesView.classList.toggle("hidden", !isNotesView);
  bookSelect.classList.toggle("hidden", isNotesView);
  chapterSelect.classList.toggle("hidden", isNotesView);
  if (isNotesView) {
    drawer.classList.add("hidden");
    if (updateHash) history.replaceState(null, "", "#notes");
    renderNotesView(searchInput.value);
  }
}


function getBacklinks(cid) {
  const numCid = Number(cid);
  const hits = [];
  annotations.forEach((ann) => {
    if (!ann.cross_refs) return;
    ann.cross_refs.forEach((ref) => {
      if (Number(ref.canonical_id) === numCid) {
        hits.push({ ann, note: ref.note || "" });
      }
    });
  });
  return hits;
}

function openBacklinksDrawer(cid) {
  setActiveVerseHighlight(cid);
  const hits = getBacklinks(cid);
  if (!hits.length) return;
  drawer.classList.remove("hidden");
  drawerTitle.textContent = `Referenced in (${hits.length})`;
  let html = hits.map(({ ann, note }) => {
    const label = formatRef(ann.canonical_id);
    return `<div class="backlink-item">
      <span class="ref-chip" data-cid="${ann.canonical_id}">${escapeHtml(label)} — "${escapeHtml(ann.selected_text)}"</span>
      ${note ? `<div class="backlink-note">${escapeHtml(note)}</div>` : ""}
    </div>`;
  }).join("");
  drawerBody.innerHTML = html;
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

reader.addEventListener("click", (e) => {
  const target = e.target;
  if (target.classList.contains("gloss-trigger")) {
    const ann = annotations.find((a) => a.id === target.dataset.annId);
    if (!ann) return;
    if (ann.expanded_gloss) {
      const glossParts = (ann.expanded_gloss || "").split("|").map((x) => x.trim());
      const pIdx = Number(target.dataset.phraseIdx ?? -1);
      const gloss = (pIdx >= 0 && glossParts[pIdx]) ? glossParts[pIdx] : ann.expanded_gloss;
      target.textContent = `[${gloss}]`;
      target.classList.remove("gloss-trigger");
      target.classList.add("gloss-expanded");
    }
    openDrawer(ann);
  } else if (target.classList.contains("verse-note-trigger")) {
    const ann = annotations.find((a) => a.id === target.dataset.annId);
    if (ann) openDrawer(ann);
  } else if (target.classList.contains("gloss-expanded")) {
    const ann = annotations.find((a) => a.id === target.dataset.annId);
    if (!ann) return;
    const phraseParts = (ann.selected_text || "").split("|").map((x) => x.trim());
    const pIdx = Number(target.dataset.phraseIdx ?? -1);
    target.textContent = (pIdx >= 0 && phraseParts[pIdx]) ? phraseParts[pIdx] : ann.selected_text;
    target.classList.remove("gloss-expanded");
    target.classList.add("gloss-trigger");
  } else if (target.classList.contains("odr-marker")) {
    openOdrDrawer(target.dataset.odrCid);
  } else if (target.classList.contains("backlink-marker")) {
    openBacklinksDrawer(target.dataset.backlinkCid);
  }
});

notesView.addEventListener("click", (e) => {
  const link = e.target.closest(".note-verse-link");
  if (!link) return;
  e.preventDefault();
  jumpToCanonicalId(Number(link.dataset.cid));
});


function setActiveVerseHighlight(cid) {
  reader.querySelectorAll(".verse-active").forEach((el) => el.classList.remove("verse-active"));
  if (!cid) return;
  const target = reader.querySelector(`.verse[data-canonical-id="${cid}"]`);
  if (target) {
    target.classList.add("verse-active");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function openDrawer(ann) {
  setActiveVerseHighlight(ann.canonical_id);
  const source = ann.source || "Personal";
  drawer.classList.remove("hidden");
  drawerTitle.textContent = ann.selected_text ? `"${ann.selected_text.replaceAll("|", "\" / \"")}"` : `${formatRef(ann.canonical_id)} (${ann.note_type ? ann.note_type.charAt(0).toUpperCase() + ann.note_type.slice(1) : "Note"})`;
  let html = `<div class="drawer-source">Source: ${escapeHtml(source)}</div>`;
  html += ann.commentary ? `<p>${escapeHtml(ann.commentary)}</p>` : "";
  if (ann.cross_refs && ann.cross_refs.length) {
    html += `<div><strong>Related passages:</strong><br/>`;
    ann.cross_refs.forEach((ref) => {
      html += `<span class="ref-chip" data-cid="${ref.canonical_id}">${escapeHtml(ref.label)}</span>`;
    });
    html += `</div>`;
  }
  drawerBody.innerHTML = html;
}

function openOdrDrawer(cid) {
  setActiveVerseHighlight(cid);
  const notes = odrAnnotations[String(cid)];
  if (!notes) return;
  drawer.classList.remove("hidden");
  drawerTitle.textContent = `${formatRef(cid)}`;
  const sourceHtml = `<div class="drawer-source">Source: Douay-Rheims (1609/1582)</div>`;
  drawerBody.innerHTML = sourceHtml + notes
    .map((n) => {
      const marginHtml =
        n.margin_notes && n.margin_notes.length
          ? `<div class="odr-margin">${n.margin_notes.map(escapeHtml).join(" • ")}</div>`
          : "";
      return `<div class="odr-note-block">
        ${n.title ? `<div class="odr-note-title">${escapeHtml(n.title)}</div>` : ""}
        <div>${escapeHtml(n.text)}</div>
        ${marginHtml}
      </div>`;
    })
    .join("");
}

drawerBody.addEventListener("click", (e) => {
  if (e.target.classList.contains("back-chip")) {
    const prevCid = jumpHistory.pop();
    if (prevCid) {
      jumpToCanonicalId(prevCid, true);
      updateBackButton();
    }
  } else if (e.target.classList.contains("ref-chip")) {
    const currentHashCid = Number(window.location.hash.replace("#", ""));
    if (currentHashCid) jumpHistory.push(currentHashCid);
    jumpToCanonicalId(Number(e.target.dataset.cid), true);
    updateBackButton();
  } else if (e.target.closest(".search-result")) {
    jumpToCanonicalId(Number(e.target.closest(".search-result").dataset.cid), true);
  }
});

function updateBackButton() {
  const existing = drawerBody.querySelector(".back-chip");
  if (existing) existing.remove();
  if (!jumpHistory.length) return;
  const prevCid = jumpHistory[jumpHistory.length - 1];
  const btn = document.createElement("button");
  btn.className = "back-chip";
  btn.type = "button";
  btn.textContent = `← Back to ${formatRef(prevCid)}`;
  drawerBody.prepend(btn);
}

function jumpToCanonicalId(cid, updateHash = true) {
  const bookNum = Math.floor(cid / 1_000_000);
  const chNum = Math.floor((cid % 1_000_000) / 1000);
  const bIdx = currentTranslation.books.findIndex((b) => b.book_number === bookNum);
  if (bIdx === -1) return;
  setView(false, false);
  bookSelect.value = bIdx;
  populateChapters();
  chapterSelect.value = String(chNum);
  renderChapter(cid % 1000 > 0 ? cid : null, updateHash);
}

function runSearch(query) {
  if (isNotesView) {
    renderNotesView(query);
    return;
  }
  const q = query.trim().toLowerCase();
  if (!q) {
    drawer.classList.add("hidden");
    return;
  }
  const results = [];
  currentTranslation.books.forEach((book) => {
    Object.entries(book.chapters).forEach(([ch, verses]) => {
      verses.forEach((v) => {
        if (v.text.toLowerCase().includes(q)) {
          results.push({ cid: v.id, label: `${book.book_name} ${ch}:${v.v}`, snippet: v.text });
        }
      });
    });
  });
  annotations.forEach((ann) => {
    const source = ann.source || "Personal";
    const combined = `${source} ${ann.selected_text} ${ann.expanded_gloss || ""} ${ann.commentary || ""}`.toLowerCase();
    if (combined.includes(q)) {
      results.push({ cid: ann.canonical_id, label: `[${source}] "${ann.selected_text}" (${formatRef(ann.canonical_id)})`, snippet: ann.expanded_gloss || ann.commentary });
    }
  });

  drawer.classList.remove("hidden");
  drawerTitle.textContent = `Search: "${query}"`;
  if (!results.length) {
    drawerBody.innerHTML = "<p>No matches found.</p>";
    return;
  }
  drawerBody.innerHTML = results
    .slice(0, 100)
    .map((r) => `<div class="search-result" data-cid="${r.cid}"><div class="search-meta">${escapeHtml(r.label)}</div><div>${escapeHtml(r.snippet)}</div></div>`)
    .join("");
}

toggleViewBtn.onclick = () => {
  const next = !isNotesView;
  setView(next);
  if (!next) renderChapter();
};
document.getElementById("close-drawer").onclick = () => { drawer.classList.add("hidden"); setActiveVerseHighlight(null); };
bookSelect.onchange = () => { populateChapters(); renderChapter(); };
chapterSelect.onchange = () => renderChapter();
translationSelect.onchange = () => loadTranslation(translationSelect.value);
toggleOdr.onchange = () => isNotesView ? renderNotesView(searchInput.value) : renderChapter();
searchInput.addEventListener("input", (e) => runSearch(e.target.value));
window.addEventListener("hashchange", applyHashRoute);


function setRosaryView(on, updateHash = true) {
  isRosaryView = on;
  isNotesView = false;
  notesView.classList.add("hidden");
  toggleViewBtn.classList.remove("active");
  toggleViewBtn.textContent = "Notes View";
  rosaryViewBtn.classList.toggle("active", on);
  reader.classList.toggle("hidden", on);
  rosaryView.classList.toggle("hidden", !on);
  bookSelect.classList.toggle("hidden", on);
  chapterSelect.classList.toggle("hidden", on);
  if (on) {
    drawer.classList.add("hidden");
    if (updateHash) history.replaceState(null, "", "#rosary");
    renderRosaryView(new Date(), activeRosaryKey);
  }
}

function renderPrayer(label, text) {
  if (!text) return "";
  return `<div class="prayer-block"><span class="prayer-label">${escapeHtml(label)}</span><p class="prayer-text">${escapeHtml(text)}</p></div>`;
}

function renderHailMarys(count) {
  if (!prayersData || !prayersData.hail_mary) return "";
  let out = "";
  for (let i = 1; i <= count; i++) {
    out += renderPrayer(`Hail Mary (${i} of ${count})`, prayersData.hail_mary);
  }
  return out;
}

function renderRosaryView(dateObj, overrideKey = null) {
  if (!rosaryData) return;
  const info = getLiturgicalInfo(dateObj);
  const key = overrideKey || info.key;
  activeRosaryKey = key;
  const set = rosaryData[key];
  const dateStr = dateObj.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const isSuggested = key === info.key;

  const tabsHtml = ["joyful", "luminous", "sorrowful", "glorious"].map((k) => {
    const label = rosaryData[k].name.replace(" Mysteries", "");
    return `<button class="rosary-tab ${k === key ? "active" : ""}" data-rosary-key="${k}">${label}</button>`;
  }).join("");

  const openingHtml = prayersData ? `
    <div class="rosary-section">
      <h2>Opening Prayers</h2>
      ${renderPrayer("Sign of the Cross", prayersData.sign_of_cross)}
      ${renderPrayer("The Apostles’ Creed", prayersData.apostles_creed)}
      ${renderPrayer("Our Father", prayersData.our_father)}
      ${renderHailMarys(3)}
      ${renderPrayer("Glory Be", prayersData.glory_be)}
      ${renderPrayer("Fatima Prayer", prayersData.fatima)}
    </div>
  ` : "";

  const cardsHtml = set.mysteries.map((m) => {
    const beadsHtml = (m.beads && m.beads.length)
      ? `<div class="bead-list">${m.beads.map((b) => `
          <div class="bead-row">
            <div class="bead-header">
              <span class="bead-num">${b.num}.</span>
              <a class="bead-ref note-verse-link" href="#${b.cid}" data-cid="${b.cid}">${escapeHtml(b.ref)}</a>
            </div>
            <p class="bead-scripture">${escapeHtml(b.text)}</p>
            ${prayersData ? renderPrayer("Hail Mary", prayersData.hail_mary) : ""}
          </div>
        `).join("")}</div>`
      : (prayersData ? renderHailMarys(10) : "");

    return `
    <div class="mystery-card">
      <div class="mystery-header">
        <span class="mystery-title">${m.num}. ${escapeHtml(m.title)}</span>
        <a class="note-verse-link" href="#${m.cid}" data-cid="${m.cid}">${escapeHtml(m.ref)} →</a>
      </div>
      ${m.summary ? `<p class="mystery-summary">${escapeHtml(m.summary)}</p>` : ""}
      <div class="mystery-fruit"><strong>Fruit:</strong> ${escapeHtml(m.fruit)}</div>
      ${prayersData ? `
        <details class="decade-toggle" open>
          <summary>Pray Decade ${m.num}</summary>
          ${renderPrayer("Our Father", prayersData.our_father)}
          ${beadsHtml}
          ${renderPrayer("Glory Be", prayersData.glory_be)}
          ${renderPrayer("Fatima Prayer", prayersData.fatima)}
        </details>
      ` : ""}
    </div>
  `;
  }).join("");

  const closingHtml = prayersData ? `
    <div class="rosary-section">
      <h2>Closing Prayers</h2>
      ${renderPrayer("Hail, Holy Queen", prayersData.hail_holy_queen)}
      ${renderPrayer("Concluding Prayer", prayersData.concluding)}
      ${renderPrayer("Sign of the Cross", prayersData.sign_of_cross)}
      <details class="decade-toggle">
        <summary>Optional Prayers (Fatima Prayer #2, Litany, Memorare)</summary>
        ${renderPrayer("Fatima Prayer #2", prayersData.fatima_2)}
        ${renderPrayer("Litany of the Blessed Virgin Mary", prayersData.litany)}
        ${renderPrayer("Memorare of St. Bernard", prayersData.memorare)}
      </details>
    </div>
  ` : "";

  rosaryView.innerHTML = `
    <h1>${escapeHtml(set.name)}</h1>
    <div class="rosary-meta">
      <span>${escapeHtml(dateStr)}</span>
      <span class="rosary-badge">${escapeHtml(info.reason)}${isSuggested ? " • Recommended Today" : ""}</span>
    </div>
    <div class="rosary-tabs">${tabsHtml}</div>
    ${openingHtml}
    ${cardsHtml}
    ${closingHtml}
  `;
}

rosaryViewBtn.onclick = () => {
  const next = !isRosaryView;
  activeRosaryKey = null;
  setRosaryView(next);
  if (!next) renderChapter();
};

rosaryView.addEventListener("click", (e) => {
  const tab = e.target.closest(".rosary-tab");
  if (tab) {
    renderRosaryView(new Date(), tab.dataset.rosaryKey);
    return;
  }
  const link = e.target.closest(".note-verse-link");
  if (link) {
    e.preventDefault();
    jumpToCanonicalId(Number(link.dataset.cid), true);
  }
});

init();
