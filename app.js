let currentTranslation = null;
let annotations = [];

const bookSelect = document.getElementById("book-select");
const chapterSelect = document.getElementById("chapter-select");
const translationSelect = document.getElementById("translation-select");
const searchInput = document.getElementById("search-input");
const reader = document.getElementById("reader");
const drawer = document.getElementById("drawer");
const drawerTitle = document.getElementById("drawer-title");
const drawerBody = document.getElementById("drawer-body");

async function init() {
  const annRes = await fetch("data/annotations.json");
  annotations = await annRes.json();
  await loadTranslation(translationSelect.value);
}

async function loadTranslation(code) {
  const res = await fetch(`data/translations/${code}.json`);
  currentTranslation = await res.json();
  populateBooks();
  renderChapter();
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

function renderChapter() {
  const book = currentTranslation.books[bookSelect.value];
  const ch = chapterSelect.value;
  const verses = book.chapters[ch];

  reader.innerHTML = `<h1>${book.book_name} ${ch}</h1>`;
  verses.forEach((v) => {
    const span = document.createElement("span");
    span.className = "verse";
    span.dataset.canonicalId = v.id;

    const verseAnns = annotations.filter((a) => a.canonical_id === v.id);
    let html = escapeHtml(v.text);

    verseAnns.forEach((ann) => {
      const target = escapeHtml(ann.selected_text);
      const replacement = `<span class="gloss-trigger" data-ann-id="${ann.id}" title="Click to expand">${target}</span>`;
      html = html.replace(target, replacement);
    });

    span.innerHTML = `<span class="verse-num">${v.v}</span>${html} `;
    reader.appendChild(span);
  });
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
      target.textContent = `[${ann.expanded_gloss}]`;
      target.classList.remove("gloss-trigger");
      target.classList.add("gloss-expanded");
    }
    openDrawer(ann);
  } else if (target.classList.contains("gloss-expanded")) {
    const ann = annotations.find((a) => a.id === target.dataset.annId);
    if (!ann) return;
    target.textContent = ann.selected_text;
    target.classList.remove("gloss-expanded");
    target.classList.add("gloss-trigger");
  }
});

function openDrawer(ann) {
  drawer.classList.remove("hidden");
  drawerTitle.textContent = `"${ann.selected_text}"`;
  let html = ann.commentary ? `<p>${escapeHtml(ann.commentary)}</p>` : "";
  if (ann.cross_refs && ann.cross_refs.length) {
    html += `<div><strong>Related passages:</strong><br/>`;
    ann.cross_refs.forEach((ref) => {
      html += `<span class="ref-chip" data-cid="${ref.canonical_id}">${escapeHtml(ref.label)}</span>`;
    });
    html += `</div>`;
  }
  drawerBody.innerHTML = html || "<p>No commentary yet.</p>";
}

drawerBody.addEventListener("click", (e) => {
  if (e.target.classList.contains("ref-chip")) {
    jumpToCanonicalId(Number(e.target.dataset.cid));
  } else if (e.target.closest(".search-result")) {
    jumpToCanonicalId(Number(e.target.closest(".search-result").dataset.cid));
  }
});

function jumpToCanonicalId(cid) {
  const bookNum = Math.floor(cid / 1_000_000);
  const chNum = Math.floor((cid % 1_000_000) / 1000);
  const bIdx = currentTranslation.books.findIndex((b) => b.book_number === bookNum);
  if (bIdx === -1) return;
  bookSelect.value = bIdx;
  populateChapters();
  chapterSelect.value = String(chNum);
  renderChapter();
}

function runSearch(query) {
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
    const combined = `${ann.selected_text} ${ann.expanded_gloss || ""} ${ann.commentary || ""}`.toLowerCase();
    if (combined.includes(q)) {
      results.push({ cid: ann.canonical_id, label: `Note on "${ann.selected_text}"`, snippet: ann.expanded_gloss || ann.commentary });
    }
  });

  drawer.classList.remove("hidden");
  drawerTitle.textContent = `Search: "${query}"`;
  if (!results.length) {
    drawerBody.innerHTML = "<p>No matches found.</p>";
    return;
  }
  drawerBody.innerHTML = results
    .map((r) => `<div class="search-result" data-cid="${r.cid}"><div class="search-meta">${escapeHtml(r.label)}</div><div>${escapeHtml(r.snippet)}</div></div>`)
    .join("");
}

document.getElementById("close-drawer").onclick = () => drawer.classList.add("hidden");
bookSelect.onchange = () => { populateChapters(); renderChapter(); };
chapterSelect.onchange = renderChapter;
translationSelect.onchange = () => loadTranslation(translationSelect.value);
searchInput.addEventListener("input", (e) => runSearch(e.target.value));

init();
