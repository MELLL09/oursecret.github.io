/* Installable app: registers the service worker and offers an "Install app" button.
   Android/Chrome shows the native install prompt; iPhone/iPad (Safari) shows the Add to Home Screen steps. */
(() => {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
  const btn = document.getElementById("installBtn");
  const dlg = document.getElementById("installDialog");
  if (!btn || !dlg) return;
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferred = null;

  if (!standalone() && isIOS) btn.hidden = false; // iOS has no install prompt, so show the steps instead
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; if (!standalone()) btn.hidden = false; });
  window.addEventListener("appinstalled", () => { deferred = null; btn.hidden = true; });
  btn.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      try { await deferred.userChoice; } catch { /* ignore */ }
      deferred = null;
      btn.hidden = true;
    } else dlg.showModal();
  });
  document.getElementById("closeInstall").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
})();
