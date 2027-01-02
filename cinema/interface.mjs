// Connects cinema/ui/cinemaWeb.js to the pinned Nuvio screens. Every change is inert on TVs.
import {cp,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const FROM='"../../cinema/cinemaWeb.js"';

export async function patchInterface(source,edit){
 const files=[];
 const patch=async(...args)=>files.push(await edit(source,...args));
 await mkdir(join(source,'js/ui/cinema'),{recursive:true});
 await cp(join(resolve(import.meta.dirname),'ui','cinemaWeb.js'),join(source,'js/ui/cinema/cinemaWeb.js'));
 await cp(join(resolve(import.meta.dirname),'ui','glass.js'),join(source,'js/ui/cinema/glass.js'));
 files.push('js/ui/cinema/cinemaWeb.js','js/ui/cinema/glass.js');

 // Home: one page that scrolls, with a featured title, Continue Watching, then the catalogs.
 const home='js/ui/screens/home/';
 await patch(home+'homeScreenMethods-23-render.js',[
  ['export function createHomeScreenMethods23() {',`import {
  decorateCinemaRows,
  isCinemaWeb,
  rememberCinemaRows,
  renderCinemaHero
} from ${FROM};

export function createHomeScreenMethods23() {`],
  ['          showCatalogAddonName,\n          showCatalogTypeSuffix,\n          focusedRowKey: focusState?.rowKey || "",\n          focusedItemIndex: Number.isFinite(focusState?.itemIndex) ? focusState.itemIndex : -1,\n          expandFocusedPoster: false,',
   '          showCatalogAddonName: showCatalogAddonName && !isCinemaWeb(),\n          showCatalogTypeSuffix,\n          focusedRowKey: focusState?.rowKey || "",\n          focusedItemIndex: Number.isFinite(focusState?.itemIndex) ? focusState.itemIndex : -1,\n          expandFocusedPoster: false,'],
  ['        this.catalogSeeAllMap = legacyRowsPayload.catalogSeeAllMap;\n        mainContentMarkup = `',
   `        this.catalogSeeAllMap = legacyRowsPayload.catalogSeeAllMap;
        if (isCinemaWeb()) rememberCinemaRows(this.rows);
        mainContentMarkup = isCinemaWeb() ? \`
            <div class="cx-home">
              \${renderCinemaHero((this.heroCandidates || []).filter((item) => !isCollectionFolderItem(item)).map((item) => ({ ...item, ...normalizeCatalogItem(item, "movie") })))}
              \${decorateCinemaRows(continueHtml)}
              \${decorateCinemaRows(upcomingHtml)}
              \${decorateCinemaRows(legacyRowsPayload.markup)}
            </div>\` : \``]
 ]);
 await patch(home+'homeScreenMethods-21-load-data.js',[
  ['this.layoutMode = String(prefs.homeLayout || "classic").toLowerCase();','this.layoutMode = isCinemaWeb() ? "classic" : String(prefs.homeLayout || "classic").toLowerCase();'],
  ['export function createHomeScreenMethods21() {',`import { isCinemaWeb } from ${FROM};\n\nexport function createHomeScreenMethods21() {`]
 ]);
 await patch(home+'homeScreenMethods-20-mount.js',[
  ['this.layoutMode = String(this.layoutPrefs.homeLayout || "classic").toLowerCase();','this.layoutMode = isCinemaWeb() ? "classic" : String(this.layoutPrefs.homeLayout || "classic").toLowerCase();'],
  ['export function createHomeScreenMethods20() {',`import { isCinemaWeb } from ${FROM};\n\nexport function createHomeScreenMethods20() {`]
 ]);
 await patch(home+'homeScreenMethods-27-enrich-continue-watching.js',[
  ['        catalogType: node.dataset.catalogType || node.dataset.itemType || "movie"\n      });\n    },\n    openCollectionFolderFromNode',
   '        catalogType: node.dataset.catalogType || node.dataset.itemType || "movie",\n        playOnLoad: node.dataset.cxPlay === "1"\n      });\n    },\n    openCollectionFolderFromNode']
 ]);
 await patch(home+'homeUtils.js',[
  ['export function formatCatalogRowTitle(catalogName, type, showTypeSuffix = true) {',`import { cinemaRowTitle, isCinemaWeb } from ${FROM};

export function formatCatalogRowTitle(catalogName, type, showTypeSuffix = true) {
  if (isCinemaWeb()) return cinemaRowTitle(catalogName, type);`]
 ]);

 // Navigation: one bar (top on computers, bottom on phones) whatever sidebar style the profile synced.
 await patch('js/ui/components/sidebarNavigationHelpers-03-render-root-sidebar.js',[
  ['  if (layout?.modernSidebar) {\n    return renderModernSidebar({','  if (layout?.modernSidebar && !isCinemaWeb()) {\n    return renderModernSidebar({'],
  ['export function renderRootSidebar({','import { isCinemaWeb } from "../cinema/cinemaWeb.js";\n\nexport function renderRootSidebar({']
 ]);
 await patch('js/ui/components/sidebarNavigationHelpers-02-get-sidebar-avatar-catalog.js',[
  ['      <div class="home-nav-list">\n        ${items','      ${cinemaBrand()}\n      <div class="home-nav-list">\n        ${items'],
  ['export function renderLegacySidebar({',`function cinemaBrand() {
  const web = globalThis.document?.documentElement?.classList?.contains("cinema-web");
  return web ? '<div class="cx-brand">Drew\\u2019s Cinema</div>' : "";
}

export function renderLegacySidebar({`]
 ]);

 // Title page: one line of facts, a short resume line, and plain button names.
 const detail='js/ui/screens/detail/metaDetailsScreenMethods-07-merge-stream-items.js';
 await patch(detail,[
  ['      const episodeText = episodeParts.join(" - ");\n      const remaining = formatResumeRemaining(progress);',
   `      const episodeText = episodeParts.join(" - ");
      const remaining = formatResumeRemaining(progress);
      if (isCinemaWeb()) {
        const label = [episode > 0 ? \`S\${season} E\${episode}\` : "", title].filter(Boolean).join(" ");
        return \`<div class="detail-resume-indicator"><span class="cx-resume-bar"><i style="width:\${percent}%"></i></span><span>\${escapeHtml([label, remaining].filter(Boolean).join(", "))}</span></div>\`;
      }`],
  ['      const yearText = formatMovieReleaseDate(meta);','      const yearText = isCinemaWeb()\n        ? String(meta?.releaseInfo || meta?.year || formatMovieReleaseDate(meta) || "").replace(/[-\\u2013]$/, "\\u2013 now")\n        : formatMovieReleaseDate(meta);'],
  ['      const genresText = normalizeGenreList(meta).slice(0, 6).map(localizedGenreLabel).join(" • ");','      const genresText = normalizeGenreList(meta).slice(0, isCinemaWeb() ? 3 : 6).map(localizedGenreLabel).join(isCinemaWeb() ? ", " : " • ");'],
  ['      const countryText = normalizeCountryLabel(','      const countryText = isCinemaWeb() ? "" : normalizeCountryLabel('],
  ['escapeHtml(t("detail.playFromBeginning", {}, "Play from Beginning"))','escapeHtml(isCinemaWeb() ? "Start over" : t("detail.playFromBeginning", {}, "Play from Beginning"))'],
  ['<button class="series-circle-btn focusable${this.isSavedInLibrary ? " is-library-selected" : ""}" data-action="toggleLibrary">','<button class="series-circle-btn focusable${this.isSavedInLibrary ? " is-library-selected" : ""}" data-action="toggleLibrary" aria-label="${this.isSavedInLibrary ? "Remove from library" : "Add to library"}">'],
  ['                ${trailerButton}\n              </div>','                ${trailerButton}\n                ${isCinemaWeb() ? `<button class="series-circle-btn" type="button" data-cx-versions="open" aria-label="Choose a version"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.500h10M18 6.500h2M4 12h2M10 12h10M4 17.500h8M16 17.500h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="6.500" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="17.500" r="2"/></svg></button>` : ""}\n              </div>'],
  ['export function createMetaDetailsScreenMethods07() {',`import { isCinemaWeb } from ${FROM};\n\nexport function createMetaDetailsScreenMethods07() {`]
 ]);

 // Play starts the first version this browser can decode; the list is one tap away.
 const stream='js/ui/screens/stream/';
 await patch(stream+'streamScreenMethods-03-mount.js',[
  ['      this.autoPlayAttempted = returningFromPlayer;','      this.autoPlayAttempted = returningFromPlayer;\n      beginCinemaPlay(this, { back: Boolean(navigationContext?.isBackNavigation) });'],
  ['import * as internals from "./streamScreen.js";',`import * as internals from "./streamScreen.js";\nimport { beginCinemaPlay } from ${FROM};`]
 ]);
 await patch(stream+'streamScreenMethods-05-maybe-auto-resume-stream.js',[
  ['    maybeAutoPlayStream({ allLoaded = false } = {}) {','    maybeAutoPlayStream({ allLoaded = false } = {}) {\n      if (this.cxFinding && !this.autoResumeUiActive) return cinemaAutoPlay(this, allLoaded);'],
  ['import * as internals from "./streamScreen.js";',`import * as internals from "./streamScreen.js";\nimport { cinemaAutoPlay } from ${FROM};`]
 ]);
 await patch(stream+'streamScreenMethods-09-render.js',[
  ['      const routeContent = this.autoResumeUiActive\n        ? ""','      const routeContent = this.cxFinding\n        ? renderCinemaFinding(this, { logo, title, episode: [episodeLabel, subtitle].filter(Boolean).join("  ") })\n        : this.autoResumeUiActive\n        ? ""'],
  ['import * as internals from "./streamScreen.js";',`import * as internals from "./streamScreen.js";\nimport { renderCinemaFinding } from ${FROM};`]
 ]);

 // Search: results are headed by kind, and the empty page offers things to watch.
 await patch('js/ui/screens/search/searchScreenMethods-02-load-discover-rows.js',[
  ['export function createSearchScreenMethods02() {',`import { cinemaRowTitle, isCinemaWeb, renderCinemaBrowse } from ${FROM};\n\nexport function createSearchScreenMethods02() {`],
  ['          return this.renderRecentSearches();\n        }','          return this.renderRecentSearches() + (isCinemaWeb() ? renderCinemaBrowse() : "");\n        }\n        const browse = isCinemaWeb() && !String(this.query || "").trim() ? renderCinemaBrowse() : "";\n        if (browse) return browse;'],
  ['<h3 class="search-results-title" dir="${contentTextDirection(row.title)}">${row.title}</h3>','<h3 class="search-results-title" dir="${contentTextDirection(row.title)}">${isCinemaWeb() && this.mode === "search" ? cinemaRowTitle("", row.type) : row.title}</h3>'],
  ['            ${row.subtitle ? `<div class="search-results-subtitle"','            ${row.subtitle && !(isCinemaWeb() && new Set(this.rows.map((entry) => entry.addonName)).size < 2) ? `<div class="search-results-subtitle"']
 ]);
 await patch('js/ui/screens/library/libraryController.js',[
  ['    return t("library_empty_local_title", [selectedTypeLabel], `No ${selectedTypeLabel} yet`);','    if (globalThis.document?.documentElement?.classList?.contains("cinema-web")) return "Nothing saved yet";\n    return t("library_empty_local_title", [selectedTypeLabel], `No ${selectedTypeLabel} yet`);']
 ]);
 await patch('js/ui/screens/catalog/catalogSeeAllScreenMethods-02-handle-grid-dpad.js',[
  ['      const title = descriptor.catalogName || "Catalog";','      const title = isCinemaWeb() ? cinemaRowTitle(descriptor.catalogName, descriptor.type) : descriptor.catalogName || "Catalog";'],
  ['export function createCatalogSeeAllScreenMethods02() {',`import { cinemaRowTitle, isCinemaWeb } from ${FROM};\n\nexport function createCatalogSeeAllScreenMethods02() {`]
 ]);
 // A chevron already says a settings group is closed.
 await patch('js/ui/screens/settings/settingsScreenMethods-04-render-collapsible-row.js',[
  ['<span class="settings-row-value">${expanded ? t("common.open") : t("common.closed")}</span>','<span class="settings-row-value">${document.documentElement.classList.contains("cinema-web") ? "" : expanded ? t("common.open") : t("common.closed")}</span>']
 ]);
 await patch('index.html',[['<title>Nuvio TV</title>','<title>Drew\u2019s Cinema</title>']]);
 return files;
}
