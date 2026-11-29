/* Someday, With You: shared bucket list (Supabase table bucket_items + optional photo in the private bucket).
   Called by script.js once the sign-in is accepted. Both partners share one account, so both can edit. */
(() => {
  const $ = id => document.getElementById(id);
  const BUCKET = "memories", SIGN_SECONDS = 6 * 3600;
  const TILTS = [-2.2, 1.6, -1.1, 2.4, -1.8, 1.2];
  let items = [], filter = "all", editing = null, photo = null, removePhoto = false, saving = false, statusTimer = null;
  const dlg = $("bucketDialog");

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const newId = () => crypto.randomUUID ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
  const todayISO = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
  const pretty = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); };
  function friendly(err) {
    console.error(err);
    const msg = (err && err.message) || "";
    if (/row-level security|permission|not authorized|jwt/i.test(msg)) return "That wasn't allowed. Try locking and signing in again.";
    if (/network|failed to fetch/i.test(msg)) return "Couldn't reach the server. Check your connection and try again.";
    return msg && /JPG|PNG|photo/i.test(msg) ? msg : "Something went wrong. Please try again.";
  }
  function setStatus(text, error = false) { const n = $("bucketStatus"); n.textContent = text; n.hidden = !text; n.classList.toggle("error", error); }
  function flash(text) { setStatus(text); clearTimeout(statusTimer); statusTimer = setTimeout(() => setStatus(""), 4000); }
  const formError = t => { $("bError").textContent = t || ""; };

  /* ---------- data ---------- */
  async function load() {
    const { data, error } = await sb.from("bucket_items").select("*");
    if (error) throw error;
    const urls = new Map(), paths = data.map(i => i.photo_url).filter(Boolean);
    if (paths.length) {
      const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, SIGN_SECONDS);
      (signed || []).forEach(s => { if (s.signedUrl) urls.set(s.path, s.signedUrl); });
    }
    items = data.map(i => ({ ...i, url: urls.get(i.photo_url) || "" }));
  }
  async function refresh() {
    try { await load(); setStatus(""); }
    catch (err) { console.error(err); setStatus("Couldn't load our bucket list. Check your connection, or that supabase-bucket.sql has been run.", true); }
    render();
  }

  /* ---------- render ---------- */
  function render() {
    const total = items.length, done = items.filter(i => i.is_done).length, pct = total ? Math.round(done / total * 100) : 0;
    $("bucketCount").textContent = total ? `${done} of ${total} ${total === 1 ? "wish" : "wishes"} done` : "No wishes yet";
    $("bucketPct").textContent = pct + "%";
    $("bucketBar").style.width = pct + "%";
    $("bucketBar").parentElement.setAttribute("aria-valuenow", String(pct));

    const grid = $("bucketGrid");
    grid.replaceChildren();
    const list = items.filter(i => filter === "all" || (filter === "done" ? i.is_done : !i.is_done))
      .sort((a, b) => (a.is_done - b.is_done) || (a.is_done ? (b.completed_on || "").localeCompare(a.completed_on || "") : b.created_at.localeCompare(a.created_at)));
    if (!list.length) {
      const box = el("div", "empty-state");
      box.append(el("div", "empty-heart", "♡"),
        el("h2", "", items.length ? "Nothing here yet" : "Our wish list starts here"),
        el("p", "", items.length ? "Try another filter, or add a new wish." : "Add the first thing we want to do together, someday."));
      const b = el("button", "button button-primary new-wish", "Add a wish");
      b.type = "button";
      box.appendChild(b);
      grid.appendChild(box);
      return;
    }
    list.forEach((it, i) => {
      const card = el("article", "wish" + (it.is_done ? " done" : ""));
      card.style.setProperty("--tilt", TILTS[i % TILTS.length] + "deg");
      card.style.setProperty("--n", Math.min(i, 10));
      card.appendChild(el("span", "tape"));
      if (it.is_done) card.appendChild(el("span", "stamp", it.completed_on ? `Done ♡ ${pretty(it.completed_on)}` : "Done ♡"));
      const ph = el("div", "wish-photo");
      if (it.url) { const img = el("img"); img.src = it.url; img.alt = it.title; img.loading = "lazy"; ph.appendChild(img); } else ph.textContent = "♡";
      card.append(ph, el("h3", "", it.title));
      if (it.description) card.appendChild(el("p", "", it.description));
      const foot = el("div", "wish-foot");
      const done = el("button", "wish-done" + (it.is_done ? " on" : ""), it.is_done ? "✓ Done" : "○ Mark done");
      done.type = "button"; done.setAttribute("aria-pressed", String(!!it.is_done));
      done.addEventListener("click", () => toggleDone(it));
      const edit = el("button", "wish-mini", "✎ Edit"); edit.type = "button";
      edit.addEventListener("click", () => openForm(it));
      const del = el("button", "wish-mini danger", "Delete"); del.type = "button";
      del.addEventListener("click", () => remove(it));
      foot.append(done, edit, del);
      card.appendChild(foot);
      grid.appendChild(card);
    });
  }

  /* ---------- actions ---------- */
  async function toggleDone(it) {
    const was = { d: it.is_done, c: it.completed_on };
    it.is_done = !it.is_done; it.completed_on = it.is_done ? todayISO() : null;
    render();
    const { data, error } = await sb.from("bucket_items").update({ is_done: it.is_done, completed_on: it.completed_on }).eq("item_id", it.item_id).select("item_id");
    if (error || !data || !data.length) { it.is_done = was.d; it.completed_on = was.c; render(); setStatus("Couldn't update that wish. Please try again.", true); }
    else flash(it.is_done ? "We did it ♡" : "Back on our list.");
  }
  async function remove(it) {
    if (!confirm(`Delete “${it.title}”?`)) return;
    const { data, error } = await sb.from("bucket_items").delete().eq("item_id", it.item_id).select("item_id");
    if (error || !data || !data.length) { setStatus(error ? friendly(error) : "That wasn't allowed.", true); return; }
    if (it.photo_url) await sb.storage.from(BUCKET).remove([it.photo_url]);
    items = items.filter(x => x.item_id !== it.item_id);
    render();
    flash("Wish deleted.");
  }

  /* ---------- add / edit form ---------- */
  async function shrink(file) {
    if (!/^image\/(jpeg|png)$/.test(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) throw new Error("Please choose a JPG or PNG photo.");
    if (file.size > 20 * 1024 * 1024) throw new Error("That photo is too big (max 20 MB).");
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { throw new Error("That photo couldn't be read as a JPG or PNG photo."); }
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.88));
    if (!blob) throw new Error("That photo couldn't be prepared as a JPG.");
    return blob;
  }
  function renderPreview() {
    const box = $("bPreview");
    box.replaceChildren();
    const src = photo ? photo.url : (!removePhoto && editing && editing.url) || "";
    $("bAddLabel").hidden = !!src;
    if (!src) return;
    const w = el("div", "preview"), img = el("img"), x = el("button", "preview-remove", "×");
    img.src = src; img.alt = "";
    x.type = "button"; x.setAttribute("aria-label", "Remove photo");
    x.addEventListener("click", () => { if (photo) { URL.revokeObjectURL(photo.url); photo = null; } else removePhoto = true; renderPreview(); });
    w.append(img, x);
    box.appendChild(w);
  }
  function openForm(item) {
    editing = item || null; photo = null; removePhoto = false;
    $("bucketEyebrow").textContent = item ? "EDIT THIS WISH" : "A NEW WISH";
    $("bTitle").value = item ? item.title : "";
    $("bDesc").value = item ? item.description || "" : "";
    $("bDone").checked = !!(item && item.is_done);
    $("bDate").value = item && item.completed_on ? item.completed_on : todayISO();
    $("bDoneRow").hidden = !$("bDone").checked;
    formError(""); $("bProgress").textContent = "";
    renderPreview();
    dlg.showModal();
  }
  $("bDone").addEventListener("change", () => { $("bDoneRow").hidden = !$("bDone").checked; });
  $("bPhoto").addEventListener("change", async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    $("bSave").disabled = true; $("bProgress").textContent = "Preparing photo…";
    try {
      const blob = await shrink(file);
      if (photo) URL.revokeObjectURL(photo.url);
      photo = { blob, url: URL.createObjectURL(blob) };
      formError("");
      renderPreview();
    } catch (err) { formError(friendly(err)); }
    $("bProgress").textContent = ""; $("bSave").disabled = false;
  });
  $("bucketForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (saving) return;
    const title = $("bTitle").value.trim(), done = $("bDone").checked, date = $("bDate").value || todayISO();
    if (!title) return formError("Give this wish a title.");
    if (title.length > 80) return formError("Keep the title under 80 characters.");
    if (done && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return formError("Pick the date we did it.");
    saving = true; $("bSave").disabled = true; formError(""); $("bProgress").textContent = "Saving…";
    const fields = { title, description: $("bDesc").value.trim(), is_done: done, completed_on: done ? date : null };
    const oldPath = editing && editing.photo_url;
    let newPath = null;
    try {
      if (photo) {
        newPath = `bucket/${newId()}.jpg`;
        const { error } = await sb.storage.from(BUCKET).upload(newPath, photo.blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
        fields.photo_url = newPath;
      } else if (removePhoto) fields.photo_url = null;
      if (editing) {
        const { data, error } = await sb.from("bucket_items").update(fields).eq("item_id", editing.item_id).select("item_id");
        if (error || !data || !data.length) throw error || new Error("not authorized");
        if ((photo || removePhoto) && oldPath) await sb.storage.from(BUCKET).remove([oldPath]);
      } else {
        const { error } = await sb.from("bucket_items").insert({ item_id: newId(), ...fields });
        if (error) throw error;
      }
      if (photo) { URL.revokeObjectURL(photo.url); photo = null; }
      dlg.close();
      await refresh();
      flash("Saved ♡");
    } catch (err) {
      if (newPath) await sb.storage.from(BUCKET).remove([newPath]);
      formError(friendly(err));
    } finally { saving = false; $("bSave").disabled = false; $("bProgress").textContent = ""; }
  });
  $("bCancel").addEventListener("click", () => dlg.close());
  $("closeBucket").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { if (photo) { URL.revokeObjectURL(photo.url); photo = null; } });
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest(".new-wish")) openForm(); });
  document.querySelectorAll(".bfilter").forEach(btn => btn.addEventListener("click", () => {
    filter = btn.dataset.bfilter;
    document.querySelectorAll(".bfilter").forEach(b => b.classList.toggle("active", b === btn));
    render();
  }));

  window.initBucket = refresh;
})();
