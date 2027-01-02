// Drew's Cinema glass: the artwork behind the whole app, and the material that floats over it.
// The edge refraction follows the displacement-map technique published by samasante/liquid-glass and
// archisvaze/liquid-glass (both MIT). This is a small independent version with no dependencies.

const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wide = () => innerWidth > 760;

/* ---------- Artwork canvas ---------- */

// Metahub and TMDB both serve small copies. The blurred layer never needs more than that.
const softUrl = (url) => url.replace(/\/background\/(medium|large|big)\//, "/background/small/").replace(/\/t\/p\/\w+\//, "/t/p/w300/");
const sharpUrl = (url) => url.replace("/background/medium/", "/background/large/").replace(/\/t\/p\/w\d+\//, "/t/p/w1280/");

function makeCanvas() {
  const node = document.createElement("div");
  node.className = "cx-canvas";
  node.setAttribute("aria-hidden", "true");
  node.innerHTML = '<div class="cx-soft"></div><div class="cx-sharp"></div>';
  return { node, soft: node.firstChild, sharp: node.lastChild, art: "" };
}

let canvas = null;
let depth = 0;

const picture = (src) => {
  const img = new Image();
  img.alt = "";
  img.decoding = "async";
  img.src = src;
  return img;
};

const ready = (img) => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise((done) => ((img.onload = done), (img.onerror = done))));

// Blurring the whole screen live costs every frame, so each picture is blurred once, small, and then stretched.
// Offset copies averaged together make the blur, which works on any image in any browser.
function wash(img, board) {
  const small = document.createElement("canvas");
  const w = (small.width = board.width), h = (small.height = board.height);
  const scratch = small.getContext("2d"), out = board.getContext("2d");
  const fit = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * fit, dh = img.naturalHeight * fit;
  scratch.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  for (const step of [7, 5, 3, 2, 1]) {
    out.globalAlpha = 1;
    out.drawImage(small, 0, 0);
    let count = 1;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      out.globalAlpha = 1 / ++count;
      // Stretch a little past the edges so the offset never pulls in emptiness.
      out.drawImage(small, x * step - step, y * step - step, w + step * 2, h + step * 2);
    }
    scratch.globalAlpha = 1;
    scratch.drawImage(board, 0, 0);
  }
  // Darker, so white text reads on any film.
  out.globalAlpha = 0.5;
  out.fillRect(0, 0, w, h);
}

function layer(stack, key, src) {
  const found = [...stack.children].find((img) => img.dataset.key === key);
  if (found) return found;
  let img;
  if (stack.className === "cx-soft") {
    img = document.createElement("canvas");
    img.width = wide() ? 112 : 64;
    img.height = wide() ? 70 : 112;
    const source = picture(src);
    img.drawn = ready(source).then(() => {
      if (!source.naturalWidth) return false;
      wash(source, img);
      return true;
    });
  } else img = picture(src);
  img.dataset.key = key;
  img.style.opacity = "0";
  stack.append(img);
  return img;
}

// Fade a layer in over whatever is there, then drop what it covered.
function settle(stack, img, ms) {
  if (img !== stack.lastChild) stack.append(img);
  const from = Number(img.style.opacity) || 0;
  img.style.opacity = "1";
  const clear = () => stack.lastChild === img && [...stack.children].forEach((other) => other !== img && other.remove());
  if (from === 1 || calm.matches || !ms) return clear();
  img.animate({ opacity: [from, 1] }, { duration: ms, easing: "ease-out" }).finished.then(clear, () => {});
}

// Put a title's artwork behind the app. `soft` is for mood only (a row's colors while browsing).
export function showArt(url, { ms = 700, soft = "" } = {}) {
  if (!canvas || (!url && !soft)) return;
  const key = url || soft;
  if (canvas.art === key) return;
  const target = canvas;
  target.art = key;
  // Nobody can see the old picture at this depth, so don't let it flash on the way back up.
  if (url && depth > 0.9 && ![...target.sharp.children].some((img) => img.dataset.key === key)) target.sharp.replaceChildren();
  const still = () => target.art === key;
  const mood = layer(target.soft, key, soft || softUrl(url));
  mood.drawn.then((drawn) => still() && drawn && settle(target.soft, mood, ms));
  if (!url) return;
  const picture = layer(target.sharp, key, sharpUrl(url));
  ready(picture).then(() => still() && picture.naturalWidth && settle(target.sharp, picture, ms));
  try {
    localStorage.setItem("cx.art", url);
  } catch {}
}

// Two featured titles mixed by how far the finger has travelled between them.
export function mixArt(a, b, amount) {
  if (!canvas || !a || !b) return;
  canvas.art = "";
  for (const [stack, make] of [[canvas.soft, softUrl], [canvas.sharp, sharpUrl]]) {
    const under = layer(stack, a, make(a));
    const over = layer(stack, b, make(b));
    if (under.nextSibling !== over || over.nextSibling) stack.append(under, over);
    under.style.opacity = "1";
    over.style.opacity = String(amount);
  }
}

// 0 is the sharp picture, 1 is only its colors.
export function setDepth(value) {
  const next = Math.max(0, Math.min(1, value));
  if (!canvas || Math.abs(next - depth) < 0.004) return;
  depth = next;
  canvas.sharp.style.opacity = String(1 - next);
  canvas.sharp.style.visibility = next === 1 ? "hidden" : "";
}
export const getDepth = () => depth;

// A poster opens into its own world: the new artwork grows out of the poster until it is the whole screen.
export function openFrom(node, posterSrc, artUrl) {
  if (!canvas || calm.matches || !node || !artUrl) return showArt(artUrl);
  const box = node.getBoundingClientRect();
  if (box.width < 20 || box.bottom < 0 || box.top > innerHeight) return showArt(artUrl);
  const old = canvas;
  const next = makeCanvas();
  const inset = `inset(${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px round 16px)`;
  next.node.classList.add("cx-opening");
  next.node.style.clipPath = inset;
  const poster = picture(posterSrc);
  poster.className = "cx-opening-poster";
  Object.assign(poster.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  next.node.append(poster);
  document.body.append(next.node);
  root.toggleAttribute("data-cx-opening", true);
  canvas = next;
  depth = 0;
  showArt(artUrl, { ms: 260 });
  const timing = { duration: 520, easing: "cubic-bezier(.3, .9, .25, 1)", fill: "forwards" };
  const grow = Math.max(innerWidth / box.width, innerHeight / box.height);
  poster.animate(
    { transform: ["none", `translate(${innerWidth / 2 - box.left - box.width / 2}px, ${innerHeight / 2 - box.top - box.height / 2}px) scale(${grow})`], opacity: [1, 0.9, 0] },
    timing
  );
  next.node.animate({ clipPath: [inset, "inset(0px 0px 0px 0px round 0px)"] }, timing).finished.then(() => {
    next.node.getAnimations().forEach((animation) => animation.cancel());
    next.node.style.clipPath = "";
    next.node.classList.remove("cx-opening");
    poster.remove();
    old.node.remove();
    root.removeAttribute("data-cx-opening");
    // The page rises into place once its picture has landed.
    const rise = { duration: 460, easing: "cubic-bezier(.2, .9, .3, 1)" };
    document.querySelector("#detail .detail-hero-section")?.animate({ transform: ["translateY(26px)", "none"] }, rise);
    document.querySelector("#detail .detail-hero-brand")?.animate({ opacity: [0, 1] }, rise);
  }, () => root.removeAttribute("data-cx-opening"));
}

/* ---------- Glass ---------- */

const GLASS = [
  ".root-sidebar-legacy .home-nav-list", ".root-sidebar-legacy .home-profile-pill", ".cx-tray", ".cx-btn:not(.cx-btn-main)", ".cx-page",
  ".series-circle-btn", ".detail-hero-section .series-secondary-btn", ".cx-finding-pill", ".player-controls-bar", "#cxBack", "#cxFull", ".search-input-field"
].join(",");

// Only Chromium can bend the live page behind an element. Everyone else gets the same glass without the bend.
const bends = CSS.supports("backdrop-filter", "url(#a)") && Boolean(navigator.userAgentData?.brands?.some((brand) => brand.brand === "Chromium"));
const lenses = new Map();
let defs = null;
let sheet = null;

// A rounded slab with a curved rim. Red and green store which way, and how far, each pixel looks inward.
function rimMap(w, h, radius, rim) {
  const board = document.createElement("canvas");
  board.width = w;
  board.height = h;
  const context = board.getContext("2d");
  const image = context.createImageData(w, h);
  const px = image.data;
  const halfW = w / 2, halfH = h / 2;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const cx = x + 0.5 - halfW, cy = y + 0.5 - halfH;
      const qx = Math.abs(cx) - (halfW - radius), qy = Math.abs(cy) - (halfH - radius);
      let nx = 0, ny = 0, inside;
      if (qx > 0 && qy > 0) {
        const length = Math.hypot(qx, qy) || 1;
        nx = qx / length;
        ny = qy / length;
        inside = radius - length;
      } else if (qx > qy) {
        nx = 1;
        inside = radius - qx;
      } else {
        ny = 1;
        inside = radius - qy;
      }
      const t = Math.max(0, Math.min(1, 1 - inside / rim));
      const bend = 1 - Math.sqrt(1 - t * t);
      px[i] = 128 - Math.sign(cx) * nx * bend * 127;
      px[i + 1] = 128 - Math.sign(cy) * ny * bend * 127;
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return board.toDataURL();
}

function lensFor(w, h, radius) {
  const key = `${w}x${h}x${radius}`;
  if (lenses.has(key)) return lenses.get(key);
  const id = lenses.size + 1;
  const rim = Math.min(26, h / 2, w / 2);
  const reach = rim * 2.4;
  const pass = (scale, row, name) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/><feColorMatrix in="d${name}" values="${row}" result="${name}"/>`;
  defs.insertAdjacentHTML("beforeend", `<filter id="cxLens${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${rimMap(w, h, radius, rim)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    ${pass(reach, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "r")}
    ${pass(reach * 0.93, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "g")}
    ${pass(reach * 0.86, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0", "b")}
    <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>
  </filter>`);
  sheet.insertRule(`[data-lens="${id}"] { --cx-frost: blur(2px) url(#cxLens${id}) blur(.6px) saturate(1.7) brightness(.94) !important; }`, sheet.cssRules.length);
  lenses.set(key, id);
  return id;
}

function grind(target) {
  const w = Math.round(target.offsetWidth), h = Math.round(target.offsetHeight);
  if (w < 24 || h < 24 || w * h > 260000) return;
  const radius = Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, w / 2, h / 2);
  target.dataset.lens = lensFor(w, h, Math.round(radius));
}
// New glass is cut at once. While a window is being resized, the old cut stays until the size settles.
const settling = new WeakMap();
const sizes = bends && new ResizeObserver((entries) => {
  for (const { target } of entries) {
    clearTimeout(settling.get(target));
    if (target.dataset.lens) settling.set(target, setTimeout(grind, 180, target));
    else grind(target);
  }
});
const seen = new WeakSet();

export function polishGlass() {
  if (!bends) return;
  for (const node of document.querySelectorAll(GLASS)) {
    if (seen.has(node)) continue;
    seen.add(node);
    sizes.observe(node);
  }
}

/* ---------- Posters that lean toward the pointer ---------- */

const TILT = ".home-poster-card, .home-continue-card, .search-result-card, .library-grid-card, .seeall-card, .series-episode-card, .cx-tray button";
function followPointer() {
  const rule = sheet.cssRules[sheet.insertRule(".cx-lean {}", sheet.cssRules.length)];
  let leaning = null;
  const drop = () => {
    leaning?.classList.remove("cx-lean");
    leaning = null;
  };
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    if (wide() && canvas && !calm.matches && depth < 0.9) canvas.sharp.style.translate = `${(0.5 - event.clientX / innerWidth) * 18}px ${(0.5 - event.clientY / innerHeight) * 12}px`;
    const card = event.target?.closest?.(TILT);
    if (card !== leaning) {
      drop();
      leaning = card;
      card?.classList.add("cx-lean");
    }
    if (!card || calm.matches) return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    rule.style.setProperty("--cx-rx", `${((0.5 - y) * 14).toFixed(2)}deg`);
    rule.style.setProperty("--cx-ry", `${((x - 0.5) * 16).toFixed(2)}deg`);
    rule.style.setProperty("--cx-gx", `${(x * 100).toFixed(1)}%`);
    rule.style.setProperty("--cx-gy", `${(y * 100).toFixed(1)}%`);
  }, { passive: true });
  document.addEventListener("pointerleave", drop);
}

export function startGlass() {
  const style = document.createElement("style");
  document.head.append(style);
  sheet = style.sheet;
  if (bends) {
    root.classList.add("cx-bends");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "cx-lenses");
    svg.setAttribute("aria-hidden", "true");
    document.body.append(svg);
    defs = svg;
  }
  canvas = makeCanvas();
  document.body.prepend(canvas.node);
  const edge = document.createElement("div");
  edge.id = "cxEdge";
  document.body.append(edge);
  let last = "";
  try {
    last = localStorage.getItem("cx.art") || "";
  } catch {}
  if (last) showArt(last, { ms: 400 });
  // The very first visit has nothing to remember, so it opens on something people are watching now.
  else
    fetch("https://v3-cinemeta.strem.io/catalog/movie/top.json")
      .then((response) => response.json())
      .then(({ metas }) => canvas.art || showArt(metas.slice(0, 8).filter((meta) => meta.background)[new Date().getDate() % 5]?.background, { ms: 900 }))
      .catch(() => {});
  followPointer();
  polishGlass();
}
