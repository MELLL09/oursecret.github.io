/* Sign-in lock screen (Supabase Auth). Passcode-only if PARTNER_EMAILS is set in config.js. */
(() => {
  const $ = id => document.getElementById(id);
  const SESSION = "lpfu-unlocked";

  const lockScreen = $("lockScreen");
  const shell = $("appShell");
  const form = $("lockForm");
  const input = $("lockCurrent");
  const errorEl = $("lockError");
  const submit = $("lockSubmit");

  let failures = 0;
  let started = false;
  let busy = false;
  let entering = false;

  // Passcode-only: try each partner account with the typed passcode; the matching account signs in.
  const EMAILS = (typeof PARTNER_EMAILS !== "undefined" ? PARTNER_EMAILS : [])
    .filter(e => e && !/^(YOUR|HER)_EMAIL/i.test(e));

  async function signIn(pass) {
    for (const email of EMAILS) {
      try {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass });
        if (!error) return true;
      } catch { /* try the next one */ }
    }
    return false;
  }

  function showLock() {
    shell.hidden = true;
    lockScreen.hidden = false;
    input.value = "";
    if (!window.proposalPending) input.focus(); // the proposal screen focuses it after Yes
  }

  function openApp(withReveal) {
    try { sessionStorage.setItem(SESSION, "1"); } catch { /* ignore */ }
    failures = 0;
    errorEl.textContent = "";
    input.value = "";
    lockScreen.hidden = true;
    shell.hidden = false;
    if (withReveal) shell.classList.add("reveal"); // gentle fade-in after the welcome letter
    if (!started) {
      started = true;
      window.startApp();
    }
  }

  function throttle() {
    // After 3 wrong tries, wait a few seconds before allowing another try.
    let seconds = Math.min(30, (failures - 2) * 5);
    submit.disabled = true;
    const tick = () => {
      if (seconds <= 0) {
        submit.disabled = false;
        errorEl.textContent = "";
        return;
      }
      errorEl.textContent = `Too many tries. Please wait ${seconds}s.`;
      seconds -= 1;
      setTimeout(tick, 1000);
    };
    tick();
  }

  // Correct passcode: fade the lock card out, then play the welcome surprise
  // (flowers -> envelope -> letter) before showing the homepage.
  function enterWithWelcome() {
    entering = true;
    errorEl.textContent = "";
    if (typeof window.startIntro !== "function") { openApp(); return; }
    lockScreen.classList.add("is-leaving");
    setTimeout(() => {
      lockScreen.hidden = true;
      lockScreen.classList.remove("is-leaving");
      window.startIntro(() => openApp(true));
    }, 550);
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || entering || submit.disabled) return;
    if (!navigator.onLine) { errorEl.textContent = "You're offline. Connect to the internet to come in."; return; }
    busy = true;
    errorEl.textContent = "";
    try {
      if (await signIn(input.value)) {
        enterWithWelcome();
      } else {
        failures += 1;
        errorEl.textContent = EMAILS.length ? "That passcode is not right. Please try again." : "Setup needed: add the two sign-in emails in config.js.";
        input.value = "";
        input.focus();
        if (failures >= 3) throttle();
      }
    } finally {
      busy = false;
    }
  });

  $("lockNow").addEventListener("click", async () => {
    try { await sb.auth.signOut(); } catch { /* ignore */ }
    try { sessionStorage.removeItem(SESSION); } catch { /* ignore */ }
    location.reload(); // clears everything shown on screen
  });

  /* ---------- Start ---------- */
  try { localStorage.removeItem("lpfu-lock"); } catch { /* clean up the old custom passcode, if any */ }
  // Stay unlocked only across a quick refresh of the same tab. Opening the site again
  // (new visit, restarted server, reopened browser or restored tab) shows the lock screen.
  const LAST_SEEN = "lpfu-last-seen";
  const REFRESH_WINDOW_MS = 10000;
  const markSeen = () => { try { sessionStorage.setItem(LAST_SEEN, String(Date.now())); } catch { /* ignore */ } };
  window.addEventListener("pagehide", markSeen);
  window.addEventListener("beforeunload", markSeen);

  function isQuickRefresh() {
    try {
      if (sessionStorage.getItem(SESSION) !== "1") return false;
      const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (nav && nav.type !== "reload") return false;
      const seen = Number(sessionStorage.getItem(LAST_SEEN) || 0);
      return Date.now() - seen < REFRESH_WINDOW_MS;
    } catch { return false; }
  }

  if (isQuickRefresh()) openApp();
  else {
    try { sessionStorage.removeItem(SESSION); } catch { /* ignore */ }
    showLock();
  }
})();
