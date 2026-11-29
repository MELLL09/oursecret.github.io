/* Welcome surprise: blooming flowers -> envelope -> letter -> homepage.
   Exposes window.startIntro(onEnter). onEnter is called when she taps "Enter Our Secret Place". */
(() => {
  const intro = document.getElementById("intro");
  if (!intro) return;

  const openBtn = document.getElementById("openLetterBtn");
  const enterBtn = document.getElementById("enterPlaceBtn");
  const letterCard = document.getElementById("introLetter");
  const bouquet = document.getElementById("introBouquet");
  const petalLayer = document.getElementById("introPetals");

  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // How long each stage waits before moving on (ms).
  const TIMING = reduceMotion
    ? { flowers: 1200, opening: 700, leaving: 300 }
    : { flowers: 5600, opening: 1900, leaving: 950 };

  // Flowers: x = % across the bouquet, h = stem height (px), size = head scale, tilt = degrees.
  const FLOWERS = [
    { x: 50, h: 250, size: 1.25, tilt: 0,   delay: 0.2,  p1: "#f2a9b9", p2: "#fad2da" },
    { x: 28, h: 196, size: 1.0,  tilt: -10, delay: 0.65, p1: "#f7c1cb", p2: "#fde3e7" },
    { x: 72, h: 206, size: 1.05, tilt: 9,   delay: 0.9,  p1: "#eb9aac", p2: "#f8c6d0" },
    { x: 10, h: 128, size: 0.72, tilt: -18, delay: 1.2,  p1: "#fbdcc9", p2: "#fff1e6" },
    { x: 90, h: 140, size: 0.78, tilt: 17,  delay: 1.4,  p1: "#f7c1cb", p2: "#fde3e7" }
  ];

  let stage = "flowers";
  let timer = null;
  let onEnter = null;
  let built = false;

  function el(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function makeFlower(f) {
    const flower = el("div", "flower");
    flower.style.setProperty("--x", f.x + "%");
    flower.style.setProperty("--h", f.h + "px");
    flower.style.setProperty("--size", f.size);
    flower.style.setProperty("--tilt", f.tilt + "deg");
    flower.style.setProperty("--delay", f.delay + "s");
    flower.style.setProperty("--p1", f.p1);
    flower.style.setProperty("--p2", f.p2);

    flower.appendChild(el("div", "stem"));
    [["right", 0.3], ["left", 0.5]].forEach(([side, at]) => {
      const leaf = el("div", "leaf " + side);
      leaf.style.setProperty("--ly", Math.round(f.h * at) + "px");
      flower.appendChild(leaf);
    });

    const head = el("div", "head");
    for (let i = 0; i < 8; i++) {
      const petal = el("div", "petal");
      petal.style.setProperty("--a", i * 45 + "deg");
      petal.style.setProperty("--i", i);
      head.appendChild(petal);
    }
    for (let i = 0; i < 6; i++) {
      const petal = el("div", "petal inner");
      petal.style.setProperty("--a", 30 + i * 60 + "deg");
      petal.style.setProperty("--i", i);
      head.appendChild(petal);
    }
    head.appendChild(el("div", "core"));
    flower.appendChild(head);
    return flower;
  }

  function makePetals() {
    const count = window.innerWidth < 600 ? 9 : 14;
    for (let i = 0; i < count; i++) {
      const petal = el("span", "fall-petal");
      petal.style.setProperty("--l", Math.round(Math.random() * 96) + "%");
      petal.style.setProperty("--s", 9 + Math.round(Math.random() * 8) + "px");
      petal.style.setProperty("--t", 9 + Math.random() * 6 + "s");
      petal.style.setProperty("--d", 1.2 + Math.random() * 9 + "s");
      petal.style.setProperty("--sway", Math.round(Math.random() * 90 - 45) + "px");
      petalLayer.appendChild(petal);
    }
  }

  function setStage(next) {
    stage = next;
    intro.dataset.stage = next;
  }

  function toEnvelope() {
    if (stage !== "flowers") return;
    clearTimeout(timer);
    setStage("envelope");
    setTimeout(() => { if (stage === "envelope") openBtn.focus({ preventScroll: true }); }, 1400);
  }

  function openEnvelope() {
    if (stage !== "envelope") return;
    setStage("opening");
    timer = setTimeout(showLetter, TIMING.opening);
  }

  function showLetter() {
    if (stage !== "opening") return;
    setStage("letter");
    letterCard.scrollIntoView({ block: "center" });
    // Move focus to the button once the lines have faded in.
    setTimeout(() => { if (stage === "letter") enterBtn.focus({ preventScroll: true }); }, reduceMotion ? 100 : 3200);
  }

  function enterSite() {
    if (stage !== "letter") return;
    setStage("leaving");
    if (typeof onEnter === "function") onEnter(); // reveals the homepage underneath while this fades
    setTimeout(() => {
      intro.hidden = true;
      setStage("flowers");
    }, TIMING.leaving);
  }

  openBtn.addEventListener("click", openEnvelope);
  enterBtn.addEventListener("click", enterSite);
  // Tap anywhere during the flowers to skip ahead to the envelope.
  intro.addEventListener("click", () => { if (stage === "flowers") toEnvelope(); });

  window.startIntro = callback => {
    onEnter = callback;
    if (!built) {
      FLOWERS.forEach(f => bouquet.appendChild(makeFlower(f)));
      makePetals();
      built = true;
    }
    setStage("flowers");
    intro.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(toEnvelope, TIMING.flowers);
  };
})();
