/* Our Little Memories (polaroid gallery, month filter, downloadable Our Story).
   ONE set of records feeds both views: `memories` (details) + `memory_photos` (one row per photo,
   files in the private "memories" bucket). Every save/edit/delete re-renders the gallery
   from the same list, so they can never disagree. Uses `sb` and `$` from script.js. */
(() => {
  const BUCKET = "memories", MAX_PHOTOS = 12, MAX_MB = 30, THUMB_SIDE = 900, SIGN_SECONDS = 6 * 3600;
  const CATS = { dates: "Our Dates", occasions: "Special Occasions", random: "Random Moments", travel: "Travel Together" };
  const TILTS = [-2.2, 1.6, -1.1, 2.4, -1.8, 1.2];

  let memories = [], partners = new Map(), me = null, filter = "all", month = "all";
  let viewingId = null, editing = null, saving = false, statusTimer = null;
  let draft = { existing: [], removed: [], added: [] };

  const viewDlg = $("memoryDialog"), formDlg = $("memoryFormDialog"), photoDlg = $("photoDialog");

  /* ---------- tiny helpers ---------- */
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const newId = () => crypto.randomUUID ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
  const find = id => memories.find(m => m.memory_id === id);
  function prettyDay(s, month = "long") {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: "numeric", month, day: "numeric" });
  }
  function todayISO() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  }
  function addedBy(m) {
    if (!m.user_id) return "Added with love ♡";
    return "Added with love ♡"; // one shared account, so no per-person label
  }
  function friendly(err) {
    console.error(err);
    const msg = (err && err.message) || "";
    if (/row-level security|permission|not authorized|jwt/i.test(msg)) return "That wasn't allowed. Try locking and signing in again.";
    if (/network|failed to fetch/i.test(msg)) return "Couldn't reach the server. Check your connection and try again.";
    return "Something went wrong. Please try again.";
  }
  function setStatus(text, error = false) {
    ["memoryStatus"].forEach(id => {
      const n = $(id); n.textContent = text; n.hidden = !text; n.classList.toggle("error", error);
    });
  }
  function flash(text) {
    setStatus(text);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => setStatus(""), 4500);
  }
  function closeOnBackdrop(dlg) {
    dlg.addEventListener("click", e => {
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
  }

  /* ---------- data (single source of truth) ---------- */
  const filesOf = rows => rows.flatMap(r => [r.photo_url, r.thumb_url]).filter(Boolean); // originals + thumbnails
  async function load() {
    const { data, error } = await sb.from("memories").select("*, memory_photos(*)");
    if (error) throw error;
    const paths = data.flatMap(m => m.memory_photos.flatMap(p => [p.photo_url, p.thumb_url])).filter(Boolean);
    const urls = new Map();
    if (paths.length) {
      const { data: signed, error: e2 } = await sb.storage.from(BUCKET).createSignedUrls(paths, SIGN_SECONDS);
      if (e2) throw e2;
      (signed || []).forEach(s => { if (s.signedUrl) urls.set(s.path, s.signedUrl); });
    }
    memories = data.map(m => ({
      ...m,
      photos: m.memory_photos
        .sort((a, b) => a.sort_order - b.sort_order || a.uploaded_at.localeCompare(b.uploaded_at))
        .map(p => ({ ...p, full: urls.get(p.photo_url) || "", url: urls.get(p.thumb_url) || urls.get(p.photo_url) || "" }))
    }));
  }
  async function refresh() {
    try { await load(); setStatus(""); }
    catch (err) { console.error(err); setStatus("Couldn't load our memories right now. Check your connection, or that supabase-setup.sql has been run.", true); }
    renderAll();
  }
  async function loadPartners() {
    try {
      const { data } = await sb.from("partners").select("user_id, nickname");
      partners = new Map((data || []).map(p => [p.user_id, p.nickname]));
    } catch { /* labels fall back to "Her" */ }
  }

  /* ---------- rendering ---------- */
  /* ---------- home: A Memory for Today ---------- */
  function renderToday() {
    const box = $("todayCard");
    box.replaceChildren();
    box.hidden = false;
    const head = el("h2", "today-head", "A Memory for Today ");
    head.appendChild(el("span", "", "♡"));
    box.appendChild(head);
    if (!memories.length) { // nothing saved yet
      const empty = el("div", "today-empty");
      empty.append(el("div", "empty-heart", "♡"), el("h3", "", "Our first memory is waiting"),
        el("p", "today-caption", "Add a photo and a few words, and one of our memories will greet us here every day."));
      const add = el("button", "button button-primary", "Add our first memory"); add.type = "button";
      add.addEventListener("click", () => { showPage("memories"); const nb = document.querySelector("#memories .new-memory"); if (nb) nb.click(); });
      empty.appendChild(add);
      box.appendChild(empty);
      return;
    }
    const iso = todayISO(), md = iso.slice(5), yr = Number(iso.slice(0, 4));
    const withPhoto = memories.filter(m => m.photos[0] && m.photos[0].url);
    const all = withPhoto.length ? withPhoto : memories; // prefer memories that have a real photo
    const same = all.filter(m => m.memory_date.slice(5) === md && Number(m.memory_date.slice(0, 4)) < yr);
    const pool = (same.length ? same : all).slice().sort((a, b) => a.memory_id.localeCompare(b.memory_id));
    let h = 0;
    for (const ch of iso) h = (h * 31 + ch.charCodeAt(0)) >>> 0; // same pick all day, a new one tomorrow
    const m = pool[h % pool.length];
    const n = yr - Number(m.memory_date.slice(0, 4));
    const open = () => { showPage("memories"); openView(m.memory_id); };
    const photo = el("button", "today-photo"); photo.type = "button";
    photo.setAttribute("aria-label", `Open memory: ${m.title}`);
    photo.addEventListener("click", open);
    photo.appendChild(coverEl(m));
    const text = el("div", "today-text");
    text.append(
      el("p", "today-when", same.length ? `${n} ${n === 1 ? "year" : "years"} ago today` : "Remember this little moment?"),
      el("h3", "", m.title),
      el("time", "today-date", prettyDay(m.memory_date))
    );
    if (m.description) text.appendChild(el("p", "today-caption", m.description.length > 170 ? m.description.slice(0, 167).trimEnd() + "…" : m.description));
    const view = el("button", "text-button", "View this memory →"); view.type = "button";
    view.addEventListener("click", open);
    text.appendChild(view);
    box.append(photo, text);
  }

  function renderAll() {
    fillMonths();
    renderGallery();
    renderToday();
    if (viewDlg.open) renderView();
  }
  function emptyState(title, text) {
    const box = el("div", "empty-state");
    box.append(el("div", "empty-heart", "♡"), el("h2", "", title), el("p", "", text));
    const b = el("button", "button button-primary new-memory", "Add a memory");
    b.type = "button";
    box.appendChild(b);
    return box;
  }
  function favButton(m) {
    const b = el("button", "fav-button" + (m.is_favorite ? " on" : ""), m.is_favorite ? "♥" : "♡");
    b.type = "button";
    b.setAttribute("aria-pressed", String(!!m.is_favorite));
    b.setAttribute("aria-label", m.is_favorite ? "Remove from favorites" : "Mark as favorite");
    b.addEventListener("click", e => { e.stopPropagation(); toggleFavorite(m.memory_id); });
    return b;
  }
  function coverEl(m) {
    const cover = m.photos[0];
    if (cover && cover.url) {
      const img = el("img"); img.src = cover.url; img.alt = m.title; img.loading = "lazy";
      return img;
    }
    return el("div", "photo-missing", "♡");
  }

  function renderGallery() {
    const grid = $("memoryGrid");
    grid.replaceChildren();
    const term = $("memorySearch").value.trim().toLowerCase();
    const list = memories
      .filter(m => (month === "all" || m.memory_date.startsWith(month)) &&
        (filter === "all" || (filter === "favorites" ? m.is_favorite : m.category === filter)) &&
        (!term || m.title.toLowerCase().includes(term) || (m.description || "").toLowerCase().includes(term)))
      .sort((a, b) => b.memory_date.localeCompare(a.memory_date) || b.created_at.localeCompare(a.created_at));

    if (!list.length) {
      grid.appendChild(memories.length
        ? emptyState("Nothing here yet", "Try another category, or add something new.")
        : emptyState("Our scrapbook starts here", "Add the first photos and the story behind them. Pick a month later to download it as our story."));
      return;
    }
    list.forEach((m, i) => {
      const card = el("article", "polaroid" + (m.photos.length > 1 ? " stacked" : ""));
      card.style.setProperty("--tilt", TILTS[i % TILTS.length] + "deg");
      card.style.setProperty("--n", Math.min(i, 10));
      const open = el("button", "polaroid-open");
      open.type = "button";
      open.setAttribute("aria-label", `Open memory: ${m.title}`);
      const frame = el("div", "polaroid-frame");
      frame.appendChild(coverEl(m));
      if (m.photos.length > 1) frame.appendChild(el("span", "photo-count", `${m.photos.length} photos`));
      const cap = el("div", "polaroid-caption");
      cap.append(el("div", "polaroid-title", m.title), el("div", "polaroid-date", prettyDay(m.memory_date, "short")));
      open.append(frame, cap);
      open.addEventListener("click", () => openView(m.memory_id));
      card.append(el("span", "tape"), favButton(m), open);
      grid.appendChild(card);
    });
  }

  /* ---------- months ---------- */
  function fillMonths() {
    const sel = $("monthSelect");
    const keys = [...new Set(memories.map(m => m.memory_date.slice(0, 7)))].sort().reverse();
    if (month !== "all" && !keys.includes(month)) month = "all";
    sel.replaceChildren(new Option("All months", "all"), ...keys.map(k => {
      const [y, mo] = k.split("-");
      return new Option(new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }), k);
    }));
    sel.value = month;
  }
  /* ---------- monthly archive (ZIP) + single photo download ---------- */
  let lightPhoto = null;
  const slug = t => String(t).normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "memory";
  const photoName = (m, i, p) => `${m.memory_date}_${slug(m.title)}_${i + 1}.${(p.photo_url.split(".").pop() || "jpg").toLowerCase()}`;
  async function fetchOriginal(p) {
    const { data, error } = await sb.storage.from(BUCKET).download(p.photo_url); // the untouched original
    if (error || !data) throw error || new Error("missing");
    return data;
  }
  function saveBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function downloadPhoto(m, p, i) {
    try { saveBlob(await fetchOriginal(p), photoName(m, i, p)); }
    catch { alert("Couldn't download that photo. It may be missing, or the connection dropped. Please try again."); }
  }
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // The "Our Story" page saved inside the ZIP. It reads the photos from the Photos folder next to it.
  const STORY_CSS = `body{margin:0;padding:40px 16px;background:#fbf6f2;color:#403735;font-family:"DM Sans",system-ui,sans-serif}
h1{margin:0 0 6px;text-align:center;font:500 clamp(36px,7vw,56px) "Playfair Display",Georgia,serif}h1 span{color:#c98291;font-style:italic}
.sub{margin:0 0 30px;text-align:center;color:#897d78}
ol{position:relative;max-width:860px;margin:0 auto;padding:0;list-style:none}
ol:before{content:"";position:absolute;top:0;bottom:0;left:50%;width:2px;background:#c98291;opacity:.5}
.yr{position:relative;margin:20px 0;text-align:center}.yr span{padding:6px 20px;border:1px solid #eee3dd;border-radius:22px;background:#fbf6f2;color:#a96576;font:18px Georgia,serif}
.it{position:relative;box-sizing:border-box;width:50%;padding:0 40px 30px 0}.it.r{margin-left:50%;padding:0 0 30px 40px}
.dot{position:absolute;top:22px;display:grid;place-items:center;width:28px;height:28px;border:2px solid #c98291;border-radius:50%;background:#fffdfb;color:#a96576;font-size:12px}.l .dot{right:-14px}.r .dot{left:-14px}
.card{padding:18px 20px;border:1px solid #eee3dd;border-radius:14px;background:#fffdfb;box-shadow:0 18px 55px rgba(95,65,58,.07)}
time{color:#a96576;font:italic 14px Georgia,serif}h3{margin:4px 0 0;font:500 22px Georgia,serif}
.ph{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px}.ph a{display:block}.ph img{display:block;width:96px;height:96px;padding:4px 4px 14px;object-fit:cover;background:#fff;box-shadow:0 4px 12px rgba(95,65,58,.16)}
p{color:#716560;font-size:13px;line-height:1.7;white-space:pre-wrap}.by{margin-top:10px;color:#a96576;font-style:italic}
@media(max-width:640px){ol:before{left:14px}.it,.it.r{width:100%;margin-left:0;padding:0 0 26px 48px}.l .dot,.r .dot{left:0;right:auto}}`;
  function storyPage(label, list) {
    let year = null, items = "";
    list.forEach((m, i) => {
      if (m.date.slice(0, 4) !== year) { year = m.date.slice(0, 4); items += `<li class="yr"><span>${year}</span></li>`; }
      const imgs = m.photos.filter(p => !p.missing).map(p => `<a href="Photos/${encodeURI(p.filename)}"><img src="Photos/${encodeURI(p.filename)}" alt=""></a>`).join("");
      items += `<li class="it ${i % 2 ? "r" : "l"}"><span class="dot">♥</span><div class="card"><time>${esc(prettyDay(m.date))}</time><h3>${esc(m.title)}</h3>${imgs ? `<div class="ph">${imgs}</div>` : ""}${m.description ? `<p>${esc(m.description)}</p>` : ""}<div class="by">Added with love ♡</div></div></li>`;
    });
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Our story · ${esc(label)}</title><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=Playfair+Display:wght@500&display=swap" rel="stylesheet"><style>${STORY_CSS}</style></head><body><h1>Our <span>story.</span></h1><p class="sub">${esc(label)}</p><ol>${items}</ol></body></html>`;
  }
  /* ---------- save a month as a picture (PNG, same look as Our Story) ---------- */
  const monthMemories = () => memories.filter(m => month === "all" || m.memory_date.startsWith(month))
    .sort((a, b) => a.memory_date.localeCompare(b.memory_date) || a.created_at.localeCompare(b.created_at));
  const PIC = { W: 1000, S: 2, MAXH: 3600, CARD: 400 }; // logical width, pixel scale, max page height, card width
  const FONT = { serif: '"Playfair Display", Georgia, serif', sans: '"DM Sans", system-ui, sans-serif' };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function wrapLines(g, text, maxW, maxLines) {
    const lines = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + " " + word : word;
        if (g.measureText(t).width > maxW && line) { lines.push(line); line = word; } else line = t;
      }
      lines.push(line);
    }
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
    return lines;
  }
  function fit(g, text, maxW) {
    if (g.measureText(text).width <= maxW) return text;
    while (text.length > 1 && g.measureText(text + "…").width > maxW) text = text.slice(0, -1);
    return text.trimEnd() + "…";
  }
  function box(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  async function loadThumb(p) { // small preview is enough for a picture; fall back to the original
    try {
      const { data, error } = await sb.storage.from(BUCKET).download(p.thumb_url || p.photo_url);
      if (error || !data) return null;
      try { return await createImageBitmap(data, { imageOrientation: "from-image", resizeWidth: 300, resizeQuality: "high" }); }
      catch { return await createImageBitmap(data); }
    } catch { return null; }
  }
  function drawPage(pg, n, label, count) {
    const { W, S, CARD } = PIC;
    const H = pg.top + pg.items.reduce((t, it) => t + it.h, 0) + 30;
    const c = document.createElement("canvas");
    c.width = W * S; c.height = H * S;
    const g = c.getContext("2d");
    g.scale(S, S);
    g.fillStyle = "#fbf6f2"; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(201,130,145,.5)"; g.fillRect(W / 2 - 1, n === 0 ? 150 : 0, 2, H);
    g.textBaseline = "alphabetic";
    if (n === 0) {
      g.font = `500 54px ${FONT.serif}`; const w1 = g.measureText("Our ").width;
      g.font = `italic 500 54px ${FONT.serif}`; const w2 = g.measureText("story.").width;
      const x0 = W / 2 - (w1 + w2) / 2;
      g.textAlign = "left";
      g.font = `500 54px ${FONT.serif}`; g.fillStyle = "#403735"; g.fillText("Our ", x0, 82);
      g.font = `italic 500 54px ${FONT.serif}`; g.fillStyle = "#c98291"; g.fillText("story.", x0 + w1, 82);
      g.textAlign = "center"; g.font = `400 15px ${FONT.sans}`; g.fillStyle = "#897d78"; g.fillText(label, W / 2, 116);
    }
    let y = pg.top;
    pg.items.forEach(it => {
      if (it.year) {
        g.font = `400 18px ${FONT.serif}`;
        const w = g.measureText(it.year).width + 40;
        box(g, W / 2 - w / 2, y, w, 36, 18); g.fillStyle = "#fbf6f2"; g.fill(); g.strokeStyle = "#eee3dd"; g.lineWidth = 1; g.stroke();
        g.fillStyle = "#a96576"; g.textAlign = "center"; g.fillText(it.year, W / 2, y + 24);
        y += it.h; return;
      }
      const x = it.side ? W / 2 + 40 : W / 2 - 40 - CARD;
      g.fillStyle = "#f5e6e7"; g.fillRect(it.side ? W / 2 : x + CARD, y + 36, 40, 2);
      g.save(); g.shadowColor = "rgba(95,65,58,.12)"; g.shadowBlur = 24; g.shadowOffsetY = 8;
      box(g, x, y, CARD, it.card, 14); g.fillStyle = "#fffdfb"; g.fill(); g.restore();
      box(g, x, y, CARD, it.card, 14); g.strokeStyle = "#eee3dd"; g.lineWidth = 1; g.stroke();
      g.beginPath(); g.arc(W / 2, y + 37, 14, 0, Math.PI * 2); g.fillStyle = "#fffdfb"; g.fill(); g.strokeStyle = "#c98291"; g.lineWidth = 2; g.stroke();
      g.textAlign = "center"; g.fillStyle = "#a96576"; g.font = `400 12px ${FONT.sans}`; g.fillText("♥", W / 2, y + 41);
      g.textAlign = "left";
      const tx = x + 20;
      g.font = `italic 400 14px ${FONT.serif}`; g.fillStyle = "#a96576"; g.fillText(prettyDay(it.m.memory_date), tx, y + 34);
      g.font = `500 22px ${FONT.serif}`; g.fillStyle = "#403735"; g.fillText(fit(g, it.m.title, CARD - 40), tx, y + 64);
      let cy = y + 78;
      if (it.imgs.length) {
        it.imgs.forEach((b, k) => {
          const fx = tx + k * 112;
          g.save(); g.shadowColor = "rgba(95,65,58,.2)"; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = "#fff"; g.fillRect(fx, cy, 104, 118); g.restore();
          const side = Math.min(b.width, b.height);
          g.drawImage(b, (b.width - side) / 2, (b.height - side) / 2, side, side, fx + 4, cy + 4, 96, 96);
        });
        if (it.m.photos.length > 3) { g.font = `700 14px ${FONT.sans}`; g.fillStyle = "#897d78"; g.fillText(`+${it.m.photos.length - 3}`, tx + 3 * 112, cy + 62); }
        cy += 132;
      }
      if (it.lines.length) {
        g.font = `400 13px ${FONT.sans}`; g.fillStyle = "#716560";
        it.lines.forEach((ln, i) => g.fillText(ln, tx, cy + 24 + i * 20));
        cy += 10 + it.lines.length * 20;
      }
      g.font = `italic 400 15px ${FONT.serif}`; g.fillStyle = "#a96576"; g.fillText("Added with love ♡", tx, cy + 24);
      y += it.h;
    });
    return c;
  }
  async function savePicture() {
    if (month === "all") return flash("Pick a month first, then save it as a picture.");
    const list = monthMemories();
    if (!list.length) return flash("No memories in this month yet.");
    const btn = $("savePicture"), bitmaps = [];
    btn.disabled = true;
    flash("Drawing our story…");
    try {
      await Promise.all([`500 22px ${FONT.serif}`, `italic 500 14px ${FONT.serif}`, `400 13px ${FONT.sans}`].map(f => document.fonts.load(f).catch(() => {})));
      const label = new Date(month.slice(0, 4), month.slice(5, 7) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const g = document.createElement("canvas").getContext("2d");
      g.font = `400 13px ${FONT.sans}`;
      const items = []; let year = null, side = 0;
      for (const m of list) {
        if (m.memory_date.slice(0, 4) !== year) { year = m.memory_date.slice(0, 4); items.push({ year, h: 54 }); }
        const imgs = [];
        for (const p of m.photos.slice(0, 3)) { const b = await loadThumb(p); if (b) { imgs.push(b); bitmaps.push(b); } }
        const lines = m.description ? wrapLines(g, m.description, PIC.CARD - 40, 4) : [];
        const card = 78 + (imgs.length ? 132 : 0) + (lines.length ? 10 + lines.length * 20 : 0) + 38;
        items.push({ m, imgs, lines, card, h: card + 34, side: side++ % 2 });
      }
      const pages = []; let cur = [], used = 150;
      for (const it of items) {
        if (cur.length && used + it.h > PIC.MAXH) { pages.push({ items: cur, top: pages.length ? 40 : 150 }); cur = []; used = 40; }
        cur.push(it); used += it.h;
      }
      pages.push({ items: cur, top: pages.length ? 40 : 150 });
      for (const [n, pg] of pages.entries()) {
        const blob = await new Promise(r => drawPage(pg, n, label, pages.length).toBlob(r, "image/png"));
        if (!blob) throw new Error("couldn't draw");
        saveBlob(blob, `Our-Story-${label.replace(" ", "-")}${pages.length > 1 ? "-" + (n + 1) : ""}.png`);
        if (n < pages.length - 1) await sleep(600);
      }
      flash(pages.length > 1 ? `Saved ${pages.length} pictures ♡ If your browser asks, allow multiple downloads.` : "Saved our story as a picture ♡");
    } catch (err) { setStatus(friendly(err), true); }
    finally { bitmaps.forEach(b => b.close && b.close()); btn.disabled = false; }
  }

  async function downloadMonth() {
    const list = monthMemories();
    if (!list.length) return flash("No memories in this month yet.");
    if (typeof JSZip === "undefined") return setStatus("The download tool didn't load. Check your connection and refresh the page.", true);
    const btn = $("downloadStory");
    btn.disabled = true;
    const label = month === "all" ? "All-Memories"
      : new Date(month.slice(0, 4), month.slice(5, 7) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }).replace(" ", "-");
    const zip = new JSZip(), folder = zip.folder("Photos"), used = new Set(), out = [];
    const total = list.reduce((n, m) => n + m.photos.length, 0);
    let done = 0, missing = 0;
    try {
      for (const m of list) {
        const photos = [];
        for (const [i, p] of m.photos.entries()) {
          let filename = photoName(m, i, p), k = 1;
          while (used.has(filename)) filename = photoName(m, i, p).replace(/(\.\w+)$/, `-${++k}$1`);
          used.add(filename);
          flash(`Packing photo ${++done} of ${total}…`);
          const entry = { filename, original_name: p.original_name || null };
          try { folder.file(filename, await fetchOriginal(p), { compression: "STORE" }); }
          catch { missing++; entry.missing = true; }
          photos.push(entry);
        }
        out.push({ title: m.title, date: m.memory_date, description: m.description || "", category: CATS[m.category] || m.category, favorite: !!m.is_favorite, photos });
      }
      zip.file("Our-Story.html", storyPage(label.replace("-", " "), out));
      zip.file("memories.json", JSON.stringify({ archive: label, exported_at: new Date().toISOString(), memories: out }, null, 2));
      saveBlob(await zip.generateAsync({ type: "blob" }), `Our-Story-${label}.zip`);
      flash(missing ? `Downloaded, but ${missing} photo(s) couldn't be included. They're marked "missing" in memories.json.` : "Download ready ♡ Unzip it, then open Our-Story.html.");
    } catch (err) { setStatus(friendly(err), true); }
    finally { btn.disabled = false; }
  }

  /* ---------- open a memory ---------- */
  function openView(id) {
    viewingId = id;
    renderView();
    if (!viewDlg.open) viewDlg.showModal();
  }
  function renderView() {
    const m = find(viewingId);
    if (!m) { viewDlg.close(); return; }
    $("memoryCategory").textContent = (CATS[m.category] || "Memory").toUpperCase();
    $("memoryTitle").textContent = m.title;
    $("memoryDate").textContent = prettyDay(m.memory_date);
    const box = $("memoryPhotos");
    box.replaceChildren();
    box.classList.toggle("single", m.photos.length === 1);
    m.photos.forEach((p, i) => {
      const b = el("button", "view-photo");
      b.type = "button";
      b.style.setProperty("--tilt", TILTS[i % TILTS.length] + "deg");
      b.setAttribute("aria-label", `Enlarge photo ${i + 1} of ${m.photos.length}`);
      const img = el("img"); img.src = p.url; img.alt = `${m.title}, photo ${i + 1}`; img.loading = "lazy";
      b.appendChild(img);
      b.addEventListener("click", () => { lightPhoto = { m, p, i }; $("photoLarge").src = p.full || p.url; $("photoLarge").alt = img.alt; photoDlg.showModal(); });
      const wrap = el("div", "vp"), dl = el("button", "photo-dl", "⬇");
      dl.type = "button"; dl.title = "Download original";
      dl.setAttribute("aria-label", `Download original of photo ${i + 1}`);
      dl.addEventListener("click", () => downloadPhoto(m, p, i));
      wrap.append(b, dl);
      box.appendChild(wrap);
    });
    $("memoryStory").textContent = m.description || "";
    $("memoryStory").hidden = !m.description;
    $("memoryBy").textContent = addedBy(m);
    const fav = $("favMemory");
    fav.textContent = m.is_favorite ? "♥ Favorite" : "♡ Mark as favorite";
    fav.setAttribute("aria-pressed", String(!!m.is_favorite));
  }

  async function toggleFavorite(id) {
    const m = find(id);
    if (!m) return;
    m.is_favorite = !m.is_favorite;
    renderAll();
    const { data, error } = await sb.from("memories").update({ is_favorite: m.is_favorite }).eq("memory_id", id).select("memory_id");
    if (error || !data || !data.length) {
      m.is_favorite = !m.is_favorite;
      renderAll();
      setStatus("Couldn't update the favorite. Please try again.", true);
    }
  }

  async function deleteMemory(id) {
    const m = find(id);
    if (!m || !confirm(`Delete “${m.title}” and its photos?`)) return;
    const { data, error } = await sb.from("memories").delete().eq("memory_id", id).select("memory_id");
    if (error || !data || !data.length) { setStatus(error ? friendly(error) : "That wasn't allowed.", true); return; }
    await sb.storage.from(BUCKET).remove(filesOf(m.photos)); // photo rows go with the memory (cascade)
    memories = memories.filter(x => x.memory_id !== id);
    viewDlg.close();
    renderAll();
    flash("Memory deleted.");
  }

  /* ---------- add / edit form ---------- */
  function setFormError(text) { $("memFormError").textContent = text; }
  function progress(text) { $("memProgress").textContent = text; }

  function openForm(m) {
    editing = m || null;
    draft = { existing: m ? m.photos.slice() : [], removed: [], added: [] };
    $("formEyebrow").textContent = m ? "EDIT THIS MEMORY" : "A NEW MEMORY";
    $("memTitle").value = m ? m.title : "";
    $("memDate").value = m ? m.memory_date : todayISO();
    $("memCategory").value = m ? m.category : "dates";
    $("memStory").value = m ? m.description : "";
    $("memSave").textContent = m ? "Save changes" : "Save memory";
    setFormError(""); progress(""); renderPreviews();
    formDlg.showModal();
  }
  function renderPreviews() {
    const box = $("photoPreviews");
    box.replaceChildren();
    const all = [...draft.existing.map(ref => ({ ref, kind: "old" })), ...draft.added.map(ref => ({ ref, kind: "new" }))];
    all.forEach((it, i) => {
      const wrap = el("div", "preview");
      const img = el("img"); img.src = it.ref.url; img.alt = `Photo ${i + 1}`;
      const x = el("button", "preview-remove", "×");
      x.type = "button";
      x.setAttribute("aria-label", `Remove photo ${i + 1}`);
      x.addEventListener("click", () => {
        if (it.kind === "old") { draft.existing = draft.existing.filter(p => p !== it.ref); draft.removed.push(it.ref); }
        else { URL.revokeObjectURL(it.ref.url); draft.added = draft.added.filter(a => a !== it.ref); }
        renderPreviews();
      });
      wrap.append(img, x);
      if (i === 0) wrap.appendChild(el("span", "preview-cover", "Cover"));
      box.appendChild(wrap);
    });
    $("photoCount").textContent = `${all.length} of ${MAX_PHOTOS} photos · the first one is the cover`;
    $("photoAddLabel").classList.toggle("disabled", all.length >= MAX_PHOTOS);
  }

  // Keeps the ORIGINAL file untouched (never resized or re-encoded) and makes a small WebP
  // thumbnail for fast loading. Only JPG, JPEG and PNG are accepted.
  async function prepare(file) {
    if (!/^image\/(jpeg|png)$/.test(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) throw new Error(`“${file.name}” isn't a JPG or PNG photo.`);
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`“${file.name}” is too big (max ${MAX_MB} MB).`);
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { throw new Error(`“${file.name}” couldn't be read. Try a JPG or PNG.`); }
    const k = Math.min(1, THUMB_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    const thumb = await new Promise(r => c.toBlob(r, "image/webp", 0.8));
    const png = file.type === "image/png" || /\.png$/i.test(file.name);
    return { blob: file, thumb: thumb && thumb.type === "image/webp" ? thumb : null, ext: png ? "png" : "jpg", type: png ? "image/png" : "image/jpeg", name: file.name };
  }

  $("memPhotos").addEventListener("change", async e => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const mine = draft, errors = [];
    const room = Math.max(0, MAX_PHOTOS - mine.existing.length - mine.added.length);
    if (files.length > room) errors.push(`Up to ${MAX_PHOTOS} photos per memory.`);
    $("memSave").disabled = true;
    for (const file of files.slice(0, room)) {
      try {
        progress(`Preparing ${file.name}…`);
        const photo = await prepare(file);
        if (draft !== mine) return; // form was closed meanwhile
        mine.added.push({ id: newId(), ...photo, url: URL.createObjectURL(photo.thumb || photo.blob) });
        renderPreviews();
      } catch (err) { errors.push(err.message); }
    }
    progress("");
    $("memSave").disabled = false;
    setFormError(errors.join(" "));
  });

  async function uploadPhotos(memoryId, startOrder) {
    const rows = [];
    try {
      for (let i = 0; i < draft.added.length; i++) {
        progress(`Uploading photo ${i + 1} of ${draft.added.length}…`);
        const a = draft.added[i], path = `${memoryId}/${a.id}.${a.ext}`;
        const { error } = await sb.storage.from(BUCKET).upload(path, a.blob, { contentType: a.type, upsert: false });
        if (error) throw error;
        const row = { photo_id: a.id, memory_id: memoryId, photo_url: path, thumb_url: null, original_name: a.name, sort_order: startOrder + i };
        rows.push(row);
        if (a.thumb) {
          const tpath = `${memoryId}/thumb/${a.id}.webp`;
          const { error: e2 } = await sb.storage.from(BUCKET).upload(tpath, a.thumb, { contentType: "image/webp", upsert: false });
          if (!e2) row.thumb_url = tpath; // no thumbnail is fine: the original is used instead
        }
      }
    } catch (err) {
      if (rows.length) await sb.storage.from(BUCKET).remove(filesOf(rows));
      throw err;
    }
    return rows;
  }
  const dropFiles = rows => rows.length ? sb.storage.from(BUCKET).remove(filesOf(rows)) : null;

  async function saveNew(fields) {
    const id = newId();
    const rows = await uploadPhotos(id, 0);
    const { error } = await sb.from("memories").insert({ memory_id: id, ...fields });
    if (error) { await dropFiles(rows); throw error; }
    const { error: e2 } = await sb.from("memory_photos").insert(rows);
    if (e2) { await sb.from("memories").delete().eq("memory_id", id); await dropFiles(rows); throw e2; }
    return id;
  }
  async function saveEdit(fields) {
    const id = editing.memory_id;
    const start = Math.max(-1, ...draft.existing.map(p => p.sort_order)) + 1;
    const rows = await uploadPhotos(id, start);
    const { data, error } = await sb.from("memories").update(fields).eq("memory_id", id).select("memory_id");
    if (error || !data.length) { await dropFiles(rows); throw error || new Error("not authorized"); }
    if (rows.length) {
      const { error: e2 } = await sb.from("memory_photos").insert(rows);
      if (e2) { await dropFiles(rows); throw e2; }
    }
    if (draft.removed.length) {
      const { error: e3 } = await sb.from("memory_photos").delete().in("photo_id", draft.removed.map(p => p.photo_id));
      if (e3) throw e3;
      await sb.storage.from(BUCKET).remove(filesOf(draft.removed));
    }
    return id;
  }

  $("memoryForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (saving) return;
    const fields = {
      title: $("memTitle").value.trim(), memory_date: $("memDate").value,
      category: $("memCategory").value, description: $("memStory").value.trim()
    };
    const total = draft.existing.length + draft.added.length;
    if (!fields.title) return setFormError("Give this memory a title.");
    if (fields.title.length > 80) return setFormError("Keep the title under 80 characters.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.memory_date) || isNaN(Date.parse(fields.memory_date))) return setFormError("Pick the date this happened.");
    if (!CATS[fields.category]) return setFormError("Pick a category.");
    if (fields.description.length > 4000) return setFormError("The story is a bit long. Please keep it under 4000 characters.");
    if (total < 1) return setFormError("Add at least one photo.");

    saving = true; $("memSave").disabled = true; setFormError("");
    try {
      const wasEdit = Boolean(editing);
      const id = wasEdit ? await saveEdit(fields) : await saveNew(fields);
      formDlg.close();
      await refresh();
      if (wasEdit) openView(id); else flash("Saved ♡ It's in our memories.");
    } catch (err) {
      setFormError(friendly(err));
    } finally {
      saving = false; $("memSave").disabled = false; progress("");
    }
  });
  formDlg.addEventListener("cancel", e => { if (saving) e.preventDefault(); });
  formDlg.addEventListener("close", () => { draft.added.forEach(a => URL.revokeObjectURL(a.url)); draft = { existing: [], removed: [], added: [] }; });
  $("closeMemoryForm").addEventListener("click", () => { if (!saving) formDlg.close(); });
  $("memCancel").addEventListener("click", () => { if (!saving) formDlg.close(); });

  /* ---------- wiring ---------- */
  document.addEventListener("click", e => { if (e.target.closest(".new-memory")) openForm(null); });
  $("closeMemory").addEventListener("click", () => viewDlg.close());
  $("favMemory").addEventListener("click", () => toggleFavorite(viewingId));
  $("editMemory").addEventListener("click", () => { const m = find(viewingId); if (m) { viewDlg.close(); openForm(m); } });
  $("deleteMemory").addEventListener("click", () => deleteMemory(viewingId));
  $("closePhoto").addEventListener("click", () => photoDlg.close());
  closeOnBackdrop(viewDlg); closeOnBackdrop(photoDlg);
  $("memorySearch").addEventListener("input", renderGallery);
  $("monthSelect").addEventListener("change", e => { month = e.target.value; renderGallery(); });
  $("downloadStory").addEventListener("click", downloadMonth);
  $("savePicture").addEventListener("click", savePicture);
  $("savePhoto").addEventListener("click", () => { if (lightPhoto) downloadPhoto(lightPhoto.m, lightPhoto.p, lightPhoto.i); });
  document.querySelectorAll(".filter").forEach(btn => btn.addEventListener("click", () => {
    filter = btn.dataset.filter;
    document.querySelectorAll(".filter").forEach(b => b.classList.toggle("active", b === btn));
    renderGallery();
  }));

  // Called by script.js once the sign-in is accepted.
  window.initScrapbook = async () => {
    const { data } = await sb.auth.getSession();
    me = data.session ? data.session.user.id : null;
    if (!me) { setStatus("Please lock and sign in again to see our memories.", true); return; }
    await loadPartners();
    await refresh();
  };
})();
