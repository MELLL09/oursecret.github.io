/* The question before the passcode. The head of index.html sets <html data-proposal="ask"> on a first visit,
   which shows the screen. Yes saves the answer on this device and goes on to the passcode.
   No just says "Try again" (the No button is not really working, hehe). */
(() => {
  const root = document.documentElement;
  const box = document.getElementById("proposal");
  if (!box || root.getAttribute("data-proposal") !== "ask") return;
  window.proposalPending = true; // lock.js waits before focusing the passcode box

  const $ = id => document.getElementById(id);
  const yes = $("proposalYes"), no = $("proposalNo"), note = $("proposalNote"), hearts = $("proposalHearts"), lock = $("lockScreen");
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let tries = 0, done = false;
  if (lock) lock.inert = true; // keyboard and screen readers stay on the question
  yes.focus({ preventScroll: true });

  no.addEventListener("click", () => {
    if (done) return;
    tries += 1;
    note.textContent = "Try again ♡";
    no.classList.remove("shake");
    void no.offsetWidth; // restart the shake
    no.classList.add("shake");
    yes.style.setProperty("--grow", String(Math.min(1 + tries * 0.08, 1.5))); // Yes gets a little bigger each time
  });

  function burst() {
    for (let i = 0; i < 22; i++) {
      const h = document.createElement("span");
      h.textContent = "♥";
      h.style.setProperty("--l", Math.round(Math.random() * 96) + "%");
      h.style.setProperty("--s", 14 + Math.round(Math.random() * 20) + "px");
      h.style.setProperty("--t", 2.2 + Math.random() * 1.6 + "s");
      h.style.setProperty("--d", Math.random() * 0.7 + "s");
      hearts.appendChild(h);
    }
  }

  function finish() {
    box.classList.add("leaving");
    setTimeout(() => {
      root.removeAttribute("data-proposal");
      box.classList.remove("leaving");
      window.proposalPending = false;
      if (lock) lock.inert = false;
      const input = $("lockCurrent");
      if (input && lock && !lock.hidden) input.focus();
    }, reduce ? 50 : 600);
  }

  yes.addEventListener("click", () => {
    if (done) return;
    done = true;
    try { localStorage.setItem("lpfu-proposal", "yes"); } catch { /* ask again next time */ }
    note.textContent = "Yay! ♡";
    yes.disabled = true;
    no.hidden = true;
    burst();
    setTimeout(finish, reduce ? 400 : 1900);
  });
})();
