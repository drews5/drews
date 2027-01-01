// Drew's Cinema browser interface. Copied to js/ui/cinema/cinemaWeb.js at build time; not part of upstream Nuvio.
// TVs never run any of this: every entry point checks isCinemaWeb() first.

import { Router } from "../navigation/routerState.js";

export function isCinemaWeb() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web"));
}

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const PLURAL = { movie: "movies", series: "shows", tv: "channels", channel: "channels", anime: "anime" };

// "Popular" + movie -> "Popular movies". Names that already say what they hold stay as they are.
export function cinemaRowTitle(name, type) {
  const plural = PLURAL[String(type || "movie").toLowerCase()] || String(type || "titles");
  const base = String(name || "").trim();
  if (!base) return plural.charAt(0).toUpperCase() + plural.slice(1);
  const label = base.charAt(0).toUpperCase() + base.slice(1);
  return /\b(movies?|films?|cinema|series|shows?|tv|anime|channels?)$/i.test(label) ? label : `${label} ${plural}`;
}

const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.2v15.6c0 .8.9 1.3 1.6.8l12-7.800a1 1 0 0 0 0-1.600l-12-7.800C7.900 2.900 7 3.400 7 4.200Z"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'
};

const genreText = (item) =>
  (Array.isArray(item.genres) ? item.genres : String(item.genres || item.genre || "").split(","))
    .map((g) => String(g).trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");

function runtimeText(item) {
  const raw = String(item.runtime || "").trim();
  const hm = raw.match(/(\d+)\s*h(?:\D+(\d+))?/i);
  const minutes = hm ? Number(hm[1]) * 60 + Number(hm[2] || 0) : Number((raw.match(/\d+/) || [0])[0]);
  if (!minutes) return "";
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`;
}

const yearText = (item) => (String(item.releaseInfo || item.year || item.released || "").match(/\d{4}/) || [""])[0];

// Metahub serves the same backdrop at 720p and 1080p. Use the larger one on large screens.
function backdropUrl(url) {
  const src = String(url || "");
  return globalThis.innerWidth > 900 ? src.replace("/background/medium/", "/background/large/").replace(/\/t\/p\/w\d+\//, "/t/p/original/") : src;
}

function cardData(item, action) {
  return `data-action="${action}" data-item-id="${esc(item.id)}" data-item-type="${esc(item.type || "movie")}" data-item-title="${esc(item.name)}" data-poster-src="${esc(item.poster)}" data-backdrop-src="${esc(item.background || item.backdrop)}" data-addon-base-url="${esc(item.addonBaseUrl)}" data-addon-id="${esc(item.addonId)}" data-addon-name="${esc(item.addonName)}" data-catalog-type="${esc(item.catalogType || item.type || "movie")}"`;
}

function heroSlide(item, index) {
  const backdrop = backdropUrl(item.background || item.backdrop);
  const facts = [genreText(item), yearText(item), runtimeText(item), item.imdbRating ? `IMDb ${item.imdbRating}` : ""].filter(Boolean);
  return `
    <article class="cx-slide" aria-label="${esc(item.name)}">
      <img class="cx-slide-bg" src="${esc(backdrop)}" alt="" decoding="async" ${index ? 'loading="lazy"' : 'fetchpriority="high"'}>
      <div class="cx-slide-copy">
        ${item.logo ? `<img class="cx-logo" src="${esc(item.logo)}" alt="${esc(item.name)}" decoding="async"><h2 class="cx-slide-title" hidden>${esc(item.name)}</h2>` : `<h2 class="cx-slide-title">${esc(item.name)}</h2>`}
        <p class="cx-facts">${facts.map((fact) => `<span>${esc(fact)}</span>`).join("")}</p>
        <p class="cx-slide-text">${esc(item.description)}</p>
        <div class="cx-actions">
          <button type="button" class="cx-btn cx-btn-main focusable" data-cx-play="1" data-nav-zone="main" data-nav-row="-1" data-nav-col="0" data-nav-row-key="cinema_hero_${index}" ${cardData(item, "openDetail")}>${ICON.play}Play</button>
          <button type="button" class="cx-btn focusable" data-nav-zone="main" data-nav-row="-1" data-nav-col="1" data-nav-row-key="cinema_hero_${index}" ${cardData(item, "openDetail")}>${ICON.info}Details</button>
        </div>
      </div>
    </article>`;
}

// Start each day on a different title so the top of Home is not the same film for a week.
export function renderCinemaHero(candidates = []) {
  const items = candidates.filter((item) => item?.id && (item.background || item.backdrop) && String(item.description || "").length > 40).slice(0, 7);
  if (!items.length) return "";
  const now = new Date();
  const shift = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5) % items.length;
  const ordered = [...items.slice(shift), ...items.slice(0, shift)];
  return `
    <section class="cx-hero" id="cxHero" aria-label="Featured">
      <div class="cx-slides">${ordered.map(heroSlide).join("")}</div>
      ${ordered.length > 1 ? `<div class="cx-dots">${ordered.map((item, index) => `<button type="button" class="${index ? "" : "is-on"}" data-cx-go="${index}" aria-label="Show ${esc(item.name)}"></button>`).join("")}</div>` : ""}
    </section>`;
}

const pager = `<button type="button" class="cx-page cx-prev" data-cx-page="-1" tabindex="-1" aria-label="Scroll back">${ICON.left}</button><button type="button" class="cx-page cx-next" data-cx-page="1" tabindex="-1" aria-label="Scroll forward">${ICON.right}</button>`;

// Rows come from upstream; this adds paging buttons for mice and turns the trailing "See all" card into a heading link.
export function decorateCinemaRows(markup) {
  return String(markup || "")
    .replace(/(<section class="home-row[^]*?<\/section>)/g, (section) => {
      const more = section.match(/<article class="home-content-card home-seeall-card[^]*?<\/article>/);
      let next = section;
      if (more) {
        const attributes = more[0].match(/^<article class="[^"]*"([^>]*)>/)[1];
        next = next.replace(more[0], "").replace("</h2>", `</h2><button type="button" class="cx-more focusable"${attributes}>See all</button>`);
      }
      return next.replace(/<div class="home-track/, `${pager}$&`);
    });
}

let browseRows = [];
export function rememberCinemaRows(rows = []) {
  browseRows = rows.filter((row) => row?.rowKind !== "collection" && row?.result?.data?.items?.length);
}

// Search opens on something to watch instead of an empty page.
export function renderCinemaBrowse() {
  return browseRows
    .slice(0, 4)
    .map((row, rowIndex) => `
      <section class="search-results-row" data-row-key="cinema_browse_${rowIndex}">
        <h3 class="search-results-title">${esc(cinemaRowTitle(row.catalogName, row.type))}</h3>
        <div class="search-results-track">${row.result.data.items
          .slice(0, 18)
          .map((item, index) => `
          <article class="search-result-card focusable" tabindex="0" role="button" aria-label="${esc(item.name)}" data-row-key="cinema_browse_${rowIndex}" data-nav-zone="results" data-nav-row="${rowIndex}" data-nav-col="${index}" ${cardData({ ...item, type: item.type || row.type, addonBaseUrl: row.addonBaseUrl, addonId: row.addonId, addonName: row.addonName, catalogType: row.type }, "openDetail")}>
            <div class="search-result-poster-wrap"><img class="search-result-poster" src="${esc(item.poster)}" alt="${esc(item.name)}" loading="lazy" decoding="async"></div>
            <div class="search-result-name">${esc(item.name)}</div>
            <div class="search-result-date">${esc(yearText(item))}</div>
          </article>`)
          .join("")}</div>
      </section>`)
    .join("");
}

// Some title logos are black artwork made for light pages. Measure them and flip the dark ones to white.
const LOGOS = ".cx-logo, .series-detail-logo, .stream-route-logo, .player-loading-logo";
const logoIsDark = new Map();
// Metahub sends a malformed permission header, so its pixels cannot be read directly. cinema/logo-worker.js relays them.
function readableLogo(src) {
  const id = (src.match(/metahub\.space\/logo\/\w+\/(tt\d+)\//) || [])[1];
  if (!id) return `${src}${src.includes("?") ? "&" : "?"}logo=1`;
  const own = /(^cinema\.drews\.click|\.pages\.dev|^localhost)$/.test(location.hostname);
  return `${own ? "" : "https://cinema.drews.click"}/api/logo?id=${id}`;
}
function checkLogo(img) {
  const src = img.currentSrc || img.src;
  const apply = () => img.classList.toggle("cx-logo-flip", Boolean(logoIsDark.get(src)));
  if (logoIsDark.has(src)) return apply();
  const copy = new Image();
  copy.crossOrigin = "anonymous";
  copy.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 80;
      canvas.height = 32;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(copy, 0, 0, 80, 32);
      const { data } = context.getImageData(0, 0, 80, 32);
      let weight = 0, light = 0, color = 0;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        const high = Math.max(data[i], data[i + 1], data[i + 2]);
        weight += alpha;
        light += high * alpha;
        color += (high - Math.min(data[i], data[i + 1], data[i + 2])) * alpha;
      }
      logoIsDark.set(src, weight > 0 && weight < 2300 && light / weight < 70 && color / weight < 40);
      apply();
    } catch {
      logoIsDark.set(src, false);
    }
  };
  copy.src = readableLogo(src);
}

function updateDots(track) {
  const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  track.parentElement?.querySelectorAll(".cx-dots button").forEach((dot, i) => dot.classList.toggle("is-on", i === index));
}

function updatePager(track) {
  const row = track.closest(".home-row, .search-results-row");
  if (!row) return;
  row.classList.toggle("cx-at-start", track.scrollLeft < 8);
  row.classList.toggle("cx-at-end", track.scrollLeft + track.clientWidth > track.scrollWidth - 8);
}

if (isCinemaWeb()) {
  document.addEventListener("load", (event) => event.target?.matches?.(LOGOS) && checkLogo(event.target), true);
  document.addEventListener("error", (event) => {
    if (!event.target?.matches?.(".cx-logo")) return;
    event.target.hidden = true;
    event.target.nextElementSibling?.removeAttribute("hidden");
  }, true);
  document.addEventListener("scroll", (event) => {
    const node = event.target;
    if (node?.matches?.(".cx-slides")) updateDots(node);
    else if (node?.matches?.(".home-track, .search-results-track")) updatePager(node);
    else if (node?.matches?.(".series-detail-content")) node.parentElement.style.setProperty("--cx-scroll", `${node.scrollTop}px`);
    else if (node?.matches?.(".home-main")) node.parentElement?.classList.toggle("cx-scrolled", node.scrollTop > 24);
  }, true);
  document.addEventListener("pointerover", (event) => {
    const track = event.target?.closest?.(".home-row, .search-results-row")?.querySelector(".home-track, .search-results-track");
    if (track) updatePager(track);
  });
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.("[data-cx-go], [data-cx-page], #cxBack");
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.id === "cxBack") return history.back();
    const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (button.dataset.cxGo) {
      const track = button.closest(".cx-hero").querySelector(".cx-slides");
      track.scrollTo({ left: Number(button.dataset.cxGo) * track.clientWidth, behavior: smooth });
    } else {
      const track = button.parentElement.querySelector(".home-track, .search-results-track");
      track.scrollBy({ left: Number(button.dataset.cxPage) * track.clientWidth * 0.85, behavior: smooth });
    }
  }, true);
  // Icon-only buttons explain themselves on hover.
  document.addEventListener("pointerover", (event) => {
    const button = event.target?.closest?.(".series-circle-btn[aria-label]");
    if (button) button.title = button.getAttribute("aria-label");
  });
  // Selection outlines only while someone is steering with a keyboard.
  const keys = (on) => document.documentElement.classList.toggle("cx-keys", on);
  document.addEventListener("keydown", (event) => /^(Arrow|Tab|Enter)/.test(event.key) && !event.target?.matches?.("input") && keys(true), true);
  document.addEventListener("pointerdown", () => keys(false), true);
  const back = document.createElement("button");
  back.id = "cxBack";
  back.type = "button";
  back.setAttribute("aria-label", "Back");
  back.innerHTML = ICON.left;
  document.body.append(back);

  // Player: what people expect from a video on the web.
  const player = () => (getComputedStyle(document.getElementById("player")).display === "none" ? null : Router.getCurrentScreen?.());
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {});
  if (document.fullscreenEnabled) {
    const full = document.createElement("button");
    full.id = "cxFull";
    full.type = "button";
    full.setAttribute("aria-label", "Full screen");
    full.title = "Full screen (F)";
    full.innerHTML = ICON.full;
    full.addEventListener("click", fullscreen);
    document.body.append(full);
  }
  let moved = 0;
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || event.timeStamp - moved < 200) return;
    moved = event.timeStamp;
    const screen = player();
    if (!screen?.setControlsVisible) return;
    if (!screen.controlsVisible) screen.setControlsVisible(true, { focus: false });
    else screen.resetControlsAutoHide?.();
  }, true);
  document.addEventListener("click", (event) => {
    if (event.target?.id !== "videoPlayer" || event.pointerType !== "mouse") return;
    const screen = player();
    if (!screen?.togglePause || screen.isDialogOpen?.()) return;
    event.stopImmediatePropagation();
    screen.togglePause({ focusControls: false });
  }, true);
  document.addEventListener("dblclick", (event) => event.target?.id === "videoPlayer" && document.fullscreenEnabled && fullscreen());
  document.addEventListener("keydown", (event) => {
    if (event.target?.matches?.("input, textarea") || event.ctrlKey || event.metaKey || event.altKey) return;
    const screen = /^( |f)$/i.test(event.key) ? player() : null;
    if (!screen || screen.isDialogOpen?.()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === " ") screen.togglePause?.({ focusControls: false });
    else if (document.fullscreenEnabled) fullscreen();
  }, true);
}
