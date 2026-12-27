"use strict";

const book = window.PROPHECY_BOOK;
const reader = document.querySelector("#book");
const contents = document.querySelector("#contents");
const chapters = document.querySelector("#chapters");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const effectsButton = document.querySelector("#effects");
const screenButton = document.querySelector("#fullscreen");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const lastPage = book.pages.length;
const titles = ["Cover", ...book.pages.map(page => page.title)];
const effectKey = "prophecy-reader-effects";
let effectsEnabled = preference() !== "off";
let currentPage;
let activeEffect;
let effectTimer;

function element(tag, className, copy) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (copy !== undefined) node.textContent = copy;
  return node;
}

function preference() {
  try {
    return localStorage.getItem(effectKey);
  } catch {
    return null;
  }
}

function pageHash(page) {
  return page === 0 ? "#cover" : "#page-" + page;
}

function routeFromHash() {
  const match = location.hash.match(/^#page-(\d+)$/);
  const page = match ? Number(match[1]) : 0;
  return page <= lastPage ? page : 0;
}

function goTo(page) {
  if (page < 0 || page > lastPage || page === currentPage) return;
  history.pushState(null, "", pageHash(page));
  render(page, true);
}

function makeLinks() {
  const dots = document.querySelector("#page-dots");
  const list = document.querySelector("#chapter-list");
  titles.forEach((title, page) => {
    const label = page ? "Page " + page + " — " + title : title;
    const dot = element("a");
    dot.href = pageHash(page);
    dot.setAttribute("aria-label", label);
    dot.title = label;
    dots.append(dot);

    const link = element("a");
    link.href = pageHash(page);
    const number = element("span", "", page ? String(page).padStart(2, "0") : "✦");
    number.setAttribute("aria-hidden", "true");
    link.append(number, document.createTextNode(title));
    list.append(link);

    for (const target of [dot, link]) {
      target.dataset.page = page;
      target.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        if (contents.open) contents.close();
        goTo(page);
      });
    }
  });
}

function coverPage() {
  const cover = element("section", "cover");
  const art = element("img", "cover-picture");
  art.src = book.coverArt;
  art.alt = "Hadriel and his friends discover the star-shaped time capsule, with a glimpse of their school in 2046.";
  art.fetchPriority = "high";
  const copy = element("div", "cover-copy");
  const [occasion, title, subtitle, setting, motto, author, classLine] = book.cover;
  const heading = element("h1");
  const breakAt = title.indexOf(" ");
  heading.append(element("span", "", title.slice(0, breakAt)), document.createTextNode(title.slice(breakAt)));
  const start = element("button", "primary", "Start reading →");
  start.type = "button";
  start.addEventListener("click", () => goTo(1));
  copy.append(
    element("p", "occasion", occasion), heading, element("p", "subtitle", subtitle),
    element("p", "setting", setting), element("p", "motto", motto),
    element("p", "author", author), element("p", "class-line", classLine), start
  );
  cover.append(art, copy);
  return cover;
}

function scene(frame, index, page) {
  const figure = element("figure", frame.bakedNumber ? "baked-number" : "");
  const art = element("img");
  art.src = frame.src;
  art.alt = frame.alt;
  art.width = frame.width;
  art.height = frame.height;
  const number = element("span", "scene-number", String(index + 1).padStart(2, "0"));
  number.setAttribute("aria-hidden", "true");
  figure.append(art, number);
  if (page.effect?.panel === index) {
    figure.dataset.effect = page.effect.name;
    const replay = element("button", "effect-button", "↻ Replay effect");
    replay.type = "button";
    replay.setAttribute("aria-label", page.effect.label);
    replay.addEventListener("click", () => playEffect(figure));
    figure.append(replay);
  }
  return figure;
}

function storyPage(page) {
  const article = element("article", "page");
  const heading = element("header", "page-heading");
  const number = element("span", "number", String(page.page).padStart(2, "0"));
  number.setAttribute("aria-hidden", "true");
  heading.append(element("h1", "", page.title), number);

  const content = element("div", "page-content");
  const copy = element("div", "story-copy");
  for (const paragraph of page.text.split("\n\n")) {
    const emphasis = paragraph.startsWith("We came last,") ||
      paragraph.startsWith("Nurture,") || paragraph.startsWith("Technology may change");
    copy.append(element("p", emphasis ? "highlight" : "", paragraph));
  }
  const illustrations = element("div", "illustrations " + page.layout);
  illustrations.append(...page.frames.map((frame, index) => scene(frame, index, page)));
  content.append(copy, illustrations);
  article.append(heading, content);
  return article;
}

function render(page, focus = false) {
  if (page === currentPage) return;
  currentPage = page;
  stopEffect();
  reader.replaceChildren(page ? storyPage(book.pages[page - 1]) : coverPage());
  document.title = page ? titles[page] + " · Prophecy of Stars" : "Prophecy of Stars";
  document.querySelector("#page-status").textContent = page ? "Page " + page + " of " + lastPage : "Cover";
  for (const link of document.querySelectorAll("[data-page]")) {
    if (Number(link.dataset.page) === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  previous.disabled = page === 0;
  document.querySelector("#next-label").textContent = page === lastPage ? "Back to cover" : "Next";
  updateEffectsControls();
  if (focus) {
    window.scrollTo(0, 0);
    const heading = reader.querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  if (effectsAvailable()) {
    const figure = reader.querySelector("[data-effect]");
    if (figure) {
      const observer = new IntersectionObserver(([entry]) => {
        if (!figure.isConnected || entry.isIntersecting) {
          observer.disconnect();
          if (figure.isConnected && !figure.dataset.played) playEffect(figure);
        }
      }, { threshold: 0.35 });
      observer.observe(figure);
    }
  }
}

const effectDesigns = {
  prophecy: { center: [53, 50], color: "#fff0ac", streaks: false },
  outbound: { center: [83, 45], color: "#9ddfff", streaks: true },
  constellation: {
    center: [43, 50], color: "#ffe5a0", streaks: false,
    nodes: [[18, 41], [24, 22], [33, 28], [42, 20], [53, 24], [59, 39]],
  },
  homeward: { center: [82, 48], color: "#ffdfa3", streaks: true },
};

function effectsAvailable() {
  return effectsEnabled && !reducedMotion.matches;
}

function stopEffect() {
  clearTimeout(effectTimer);
  activeEffect?.remove();
  activeEffect = undefined;
}

function particle(layer, kind, x, y, properties) {
  const node = element("span", kind);
  node.style.setProperty("--x", x + "%");
  node.style.setProperty("--y", y + "%");
  for (const [key, value] of Object.entries(properties)) node.style.setProperty("--" + key, value);
  layer.append(node);
}

function playEffect(figure) {
  if (!effectsAvailable()) return;
  stopEffect();
  figure.dataset.played = "true";
  const design = effectDesigns[figure.dataset.effect];
  const [x, y] = design.center;
  const light = design.color;
  const layer = element("div", "motion-layer");
  layer.setAttribute("aria-hidden", "true");
  particle(layer, "glow", x, y, { light, size: design.streaks ? "59%" : "47%" });
  for (let index = 0; index < 11; index++) {
    const angle = index * 2.39996;
    const distance = 7 + index % 4 * 3;
    particle(layer, "spark", x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, {
      light, size: (7 + index % 4 * 3) + "px", delay: (70 + index * 55) + "ms",
      dx: (Math.cos(angle) * 30) + "px", dy: (Math.sin(angle) * 24) + "px",
    });
  }
  design.nodes?.forEach(([nx, ny], index) => {
    particle(layer, "glow", nx, ny, { light, size: "18%", delay: (400 + index * 105) + "ms" });
  });
  if (design.streaks) {
    for (let index = 0; index < 5; index++) {
      particle(layer, "trail", 40 + index * 8, 53 + (index % 3) * 12, {
        light, angle: "-20deg", delay: (index * 125) + "ms",
      });
    }
  }
  figure.append(layer);
  activeEffect = layer;
  effectTimer = setTimeout(stopEffect, 2900);
}

function updateEffectsControls() {
  const enabled = effectsAvailable();
  effectsButton.querySelector(".effects-label").textContent = enabled ? "Effects on" : "Effects off";
  effectsButton.setAttribute("aria-pressed", String(enabled));
  effectsButton.disabled = reducedMotion.matches;
  if (reducedMotion.matches) effectsButton.title = "Your device is set to reduce motion";
  else effectsButton.removeAttribute("title");
  for (const replay of reader.querySelectorAll(".effect-button")) replay.hidden = !enabled;
  if (!enabled) stopEffect();
}

function updateScreenControl() {
  const expanded = Boolean(document.fullscreenElement) || document.body.classList.contains("focus-mode");
  screenButton.setAttribute("aria-pressed", String(expanded));
  screenButton.querySelector(".screen-label").textContent = expanded ? "Exit full screen" : "Full screen";
}

chapters.addEventListener("click", () => {
  contents.showModal();
  contents.querySelector("[aria-current]").focus();
});
previous.addEventListener("click", () => goTo(currentPage - 1));
next.addEventListener("click", () => goTo(currentPage === lastPage ? 0 : currentPage + 1));
effectsButton.addEventListener("click", () => {
  effectsEnabled = !effectsEnabled;
  try {
    localStorage.setItem(effectKey, effectsEnabled ? "on" : "off");
  } catch {
    // The controls also work when the browser blocks local storage.
  }
  updateEffectsControls();
});
screenButton.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (document.body.classList.contains("focus-mode")) {
    document.body.classList.remove("focus-mode");
  } else if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      document.body.classList.add("focus-mode");
    }
  } else {
    document.body.classList.add("focus-mode");
  }
  updateScreenControl();
});
document.addEventListener("fullscreenchange", updateScreenControl);
reducedMotion.addEventListener("change", updateEffectsControls);

window.addEventListener("hashchange", () => {
  if (location.hash !== "#book") render(routeFromHash(), true);
});
window.addEventListener("popstate", () => {
  if (location.hash !== "#book") render(routeFromHash(), true);
});
document.querySelector(".wordmark").addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  goTo(0);
});
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  reader.focus();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.body.classList.contains("focus-mode") && !contents.open) {
    document.body.classList.remove("focus-mode");
    updateScreenControl();
  }
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || contents.open) return;
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!direction || window.getSelection()?.toString()) return;
  event.preventDefault();
  goTo(currentPage + direction);
});

let touchStart;
reader.addEventListener("touchstart", event => {
  touchStart = event.touches.length === 1 && !event.target.closest("a, button")
    ? [event.touches[0].clientX, event.touches[0].clientY]
    : undefined;
}, { passive: true });
reader.addEventListener("touchcancel", () => { touchStart = undefined; }, { passive: true });
reader.addEventListener("touchend", event => {
  if (!touchStart) return;
  const [startX, startY] = touchStart;
  touchStart = undefined;
  const dx = event.changedTouches[0].clientX - startX;
  const dy = event.changedTouches[0].clientY - startY;
  if (Math.abs(dx) > 64 && Math.abs(dx) > 1.7 * Math.abs(dy)) goTo(currentPage - Math.sign(dx));
}, { passive: true });

makeLinks();
render(routeFromHash());
