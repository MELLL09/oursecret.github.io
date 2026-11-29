/* ---------- Helpers ---------- */
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  sb.from("settings").upsert({ key, value }).then(() => {}, () => {}); // shared copy
}

/* ---------- Navigation ---------- */
const nav = $("mainNav");
const menuToggle = $("menuToggle");
const pages = [...document.querySelectorAll(".page")];
const navLinks = [...document.querySelectorAll(".nav-link")];

function showPage(name) {
  pages.forEach(page => page.classList.toggle("active", page.id === name));
  navLinks.forEach(link => link.classList.toggle("active", link.dataset.page === name));
  nav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

navLinks.forEach(link => link.addEventListener("click", () => showPage(link.dataset.page)));
document.querySelectorAll("[data-go]").forEach(button =>
  button.addEventListener("click", () => showPage(button.dataset.go))
);
menuToggle.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
});

/* ---------- Letter (editable, saved in this browser) ---------- */
const DEFAULT_LETTER = {
  greeting: "To someone special,",
  body:
    "This little place is still just beginning, but I made it because I want somewhere to keep the moments that make me smile. I hope that, over time, we can fill it with pictures, laughter, silly game screenshots, and memories that mean something to us.\n\n" +
    "Until then, here's a little reminder: I'm glad our paths crossed.",
  sign: "With love ♡"
};
let letter = { ...DEFAULT_LETTER, ...loadJSON("lpfu-letter", {}) };

const letterDialog = $("letterDialog");
const letterView = $("letterView");
const letterForm = $("letterForm");

function renderLetter() {
  $("letterGreeting").textContent = letter.greeting;
  $("letterSignatureView").textContent = letter.sign;
  const body = $("letterBody");
  body.innerHTML = "";
  letter.body.split(/\n\s*\n/).filter(p => p.trim()).forEach(text => {
    const p = document.createElement("p");
    p.textContent = text.trim();
    body.appendChild(p);
  });
  const firstParagraph = letter.body.split(/\n\s*\n/)[0].trim();
  $("letterPreview").textContent = firstParagraph.length > 190 ? firstParagraph.slice(0, 187).trimEnd() + "…" : firstParagraph;
  $("letterSignature").textContent = letter.sign;
}
function setLetterEditing(editing) {
  letterView.hidden = editing;
  letterForm.hidden = !editing;
}
$("openLetter").addEventListener("click", () => { setLetterEditing(false); letterDialog.showModal(); });
$("closeLetter").addEventListener("click", () => letterDialog.close());
letterDialog.addEventListener("click", event => { if (event.target === letterDialog) letterDialog.close(); });
$("editLetter").addEventListener("click", () => {
  $("greetingInput").value = letter.greeting;
  $("bodyInput").value = letter.body;
  $("signInput").value = letter.sign;
  setLetterEditing(true);
});
$("cancelEdit").addEventListener("click", () => setLetterEditing(false));
letterForm.addEventListener("submit", event => {
  event.preventDefault();
  letter = {
    greeting: $("greetingInput").value.trim() || DEFAULT_LETTER.greeting,
    body: $("bodyInput").value.trim() || DEFAULT_LETTER.body,
    sign: $("signInput").value.trim() || DEFAULT_LETTER.sign
  };
  saveJSON("lpfu-letter", letter);
  renderLetter();
  setLetterEditing(false);
});

/* ---------- Our date & day counter ---------- */
const DAY = 86400000;
let ourDate = loadJSON("lpfu-date", null); // "YYYY-MM-DD" or null

function parseDate(value) {
  const [y, m, d] = value.split("-").map(Number);
  return { y, m, d, utc: Date.UTC(y, m - 1, d) };
}
function todayUTC() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}
function nextMonthsary(start, today) {
  // Next date with the same day-of-month as the start (clamped for short months).
  for (let i = 0; i < 14; i++) {
    const month = new Date(Date.UTC(start.y, start.m - 1 + i, 1));
    const lastDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    const candidate = Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), Math.min(start.d, lastDay));
    if (candidate > start.utc && candidate >= today) return candidate;
  }
  return null;
}
function prettyDate(utc) {
  return new Date(utc).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
function plural(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }

function renderDate() {
  const hasDate = Boolean(ourDate);
  $("clearDate").hidden = !hasDate;
  $("nextMilestone").hidden = true;
  $("dayMilestone").hidden = true;

  if (!hasDate) {
    $("calendarIntro").textContent = "No countdown just yet. We'll start counting when you both decide it's time.";
    $("calendarEyebrow").textContent = "OUR STORY IS WAITING";
    $("calendarTitle").textContent = "The day you say yes.";
    $("calendarCopy").textContent = "Whenever that day comes, we'll save it here as the beginning of our story.";
    $("dayCount").textContent = "—";
    $("dayLabel").textContent = "days together";
    $("dateText").textContent = "Our special date hasn't been set yet.";
    $("dateInput").value = "";
    return;
  }

  const start = parseDate(ourDate);
  const today = todayUTC();
  const diff = Math.round((today - start.utc) / DAY);
  $("dateInput").value = ourDate;

  if (diff < 0) {
    const left = Math.abs(diff);
    $("calendarIntro").textContent = "Something lovely is coming up.";
    $("calendarEyebrow").textContent = "COUNTING DOWN";
    $("calendarTitle").textContent = "Almost our day.";
    $("calendarCopy").textContent = "We'll start counting the moment it arrives.";
    $("dayCount").textContent = left;
    $("dayLabel").textContent = left === 1 ? "day to go" : "days to go";
    $("dateText").textContent = prettyDate(start.utc);
    return;
  }

  $("calendarIntro").textContent = "Every day since the beginning, counted with care.";
  $("calendarEyebrow").textContent = "OUR STORY BEGAN";
  $("calendarTitle").textContent = diff === 0 ? "Today is the day." : "Together, day by day.";
  $("calendarCopy").textContent = "Thank you for every one of them.";
  $("dayCount").textContent = diff.toLocaleString();
  $("dayLabel").textContent = diff === 1 ? "day together" : "days together";
  $("dateText").textContent = `Since ${prettyDate(start.utc)}`;

  const next = nextMonthsary(start, today);
  if (next) {
    const until = Math.round((next - today) / DAY);
    $("nextMilestone").textContent = until === 0 ? "Happy monthsary today ♡" : `Next monthsary in ${plural(until, "day")} · ${prettyDate(next)}`;
    $("nextMilestone").hidden = false;
  }
  const mark = [100, 200, 300, 365, 500, 730, 1000, 1500, 2000, 3000].find(n => n >= diff);
  if (mark) {
    $("dayMilestone").textContent = mark === diff ? `Day ${mark} today ♡` : `Day ${mark} in ${plural(mark - diff, "day")}`;
    $("dayMilestone").hidden = false;
  }
}

$("dateForm").addEventListener("submit", event => {
  event.preventDefault();
  const value = $("dateInput").value;
  if (!value) return;
  ourDate = value;
  saveJSON("lpfu-date", ourDate);
  renderDate();
});
$("clearDate").addEventListener("click", () => {
  if (!confirm("Clear our date?")) return;
  ourDate = null;
  try { localStorage.removeItem("lpfu-date"); } catch { /* ignore */ }
  sb.from("settings").delete().eq("key", "lpfu-date").then(() => {}, () => {});
  renderDate();
});

/* ---------- Start (called by lock.js once the passcode is accepted) ---------- */
async function startApp() {
  try {
    const { data } = await sb.from("settings").select("*");
    (data || []).forEach(r => {
      if (r.key === "lpfu-letter") letter = { ...DEFAULT_LETTER, ...r.value };
      if (r.key === "lpfu-date") ourDate = r.value;
    });
  } catch { /* offline: use the local copy */ }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); // ask browser not to wipe our data
  renderLetter();
  renderDate();
  if (window.initScrapbook) window.initScrapbook(); // memories
  if (window.initBucket) window.initBucket(); // bucket list
}
