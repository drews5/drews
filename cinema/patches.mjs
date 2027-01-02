// Downstream source patches applied to the pinned Nuvio Web checkout.
// Each patch asserts its anchor exists exactly once so an upstream bump fails
// loudly instead of silently shipping an unpatched build.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const PUBLISHABLE_KEY='sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';

async function edit(source,file,edits){
 const path=join(source,file);
 let text=await readFile(path,'utf8');
 for(const [find,replace] of edits){
  const count=text.split(find).length-1;
  if(count!==1)throw Error(`Upstream changed: expected one match in ${file} for ${JSON.stringify(find.slice(0,80))}, found ${count}`);
  text=text.replace(find,()=>typeof replace==='function'?replace(find):replace);
 }
 await writeFile(path,text);
 return file;
}

export async function patchUpstream(source){
 const files=[];
 // Browsers get a responsive viewport and a runtime class used to scope the
 // Cinema design layer. Tizen and webOS keep the untouched TV layout.
 files.push(await edit(source,'index.html',[
  ['width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no','width=device-width, initial-scale=1.0, viewport-fit=cover'],
  ['<meta name="apple-mobile-web-app-capable" content="yes" />',`<meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="theme-color" content="#0b0b0c" />
    <script>
      (function markCinemaRuntime() {
        var root = document.documentElement;
        var ua = String(navigator.userAgent || "").toLowerCase();
        var tv = window.__NUVIO_PLATFORM__ === "tizen" || window.tizen || ua.indexOf("tizen") !== -1 ||
          ua.indexOf("webos") !== -1 || ua.indexOf("web0s") !== -1 || window.PalmSystem;
        if (tv) { root.classList.add("cinema-tv"); return; }
        root.classList.add("cinema-web");
        var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        root.classList.add(coarse ? "cinema-touch" : "cinema-pointer");
      })();
    </script>`],
  ['</head>','<link rel="stylesheet" href="assets/cinema.css?v=dev" /></head>']
 ]));

 const props=await readFile(join(source,'local.example.properties'),'utf8');
 if(!/^NUVIO_SUPABASE_URL=/m.test(props)||!/^NUVIO_SUPABASE_ANON_KEY=/m.test(props))throw Error('Upstream authentication configuration changed');
 // Nuvio documents this publishable identifier for public clients: https://nuvio.tv/docs/server-api
 await writeFile(join(source,'local.properties'),props
  .replace(/^NUVIO_SUPABASE_URL=.*$/m,'NUVIO_SUPABASE_URL=https://api.nuvio.tv')
  .replace(/^NUVIO_SUPABASE_ANON_KEY=.*$/m,'NUVIO_SUPABASE_ANON_KEY='+PUBLISHABLE_KEY));

 // The official server advertises email_password_auth in /.well-known/nuvio.
 // Upstream hides it because TVs have no comfortable keyboard; browsers do.
 files.push(await edit(source,'js/data/local/serverConfigurationStore.js',[
  ['capabilities: { emailPasswordAuth: false, tvLogin: true, watchParty: true },',
   'capabilities: { emailPasswordAuth: isCinemaBrowserRuntime(), tvLogin: true, watchParty: true },'],
  ['function officialConfiguration() {',`function isCinemaBrowserRuntime() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web"));
}

function officialConfiguration() {`]
 ]));

 // Upstream only wires mouse/touch to the focus engine on webOS (Magic Remote).
 // Browsers need the same path, or tapping hero/stream buttons does nothing.
 files.push(await edit(source,'js/ui/navigation/focusEngine.js',[
  ['import { Platform } from "../../platform/index.js";\n',`import { Platform } from "../../platform/index.js";

function isCinemaBrowser() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web"));
}

function pointerInputEnabled() {
  return Platform.isWebOS() || isCinemaBrowser();
}

// Hover-to-focus suits mice; on touch it would scroll rows under the finger.
function pointerHoverEnabled() {
  return Platform.isWebOS() || (isCinemaBrowser() && !document.documentElement.classList.contains("cinema-touch"));
}
`],
  ['    if (Platform.isWebOS()) {\n      document.addEventListener("mousemove", this.boundHandlePointerMove, true);\n      document.addEventListener("pointermove", this.boundHandlePointerMove, true);\n      document.addEventListener("click", this.boundHandlePointerClick, true);\n',
   '    if (pointerInputEnabled()) {\n      document.addEventListener("mousemove", this.boundHandlePointerMove, true);\n      document.addEventListener("pointermove", this.boundHandlePointerMove, true);\n      document.addEventListener("click", this.boundHandlePointerClick, true);\n    }\n    if (Platform.isWebOS()) {\n'],
  ['  handlePointerMove(event) {\n    if (!Platform.isWebOS()) {','  handlePointerMove(event) {\n    if (!pointerHoverEnabled()) {'],
  ['  processPointerMove(event) {\n    if (!Platform.isWebOS()) {','  processPointerMove(event) {\n    if (!pointerHoverEnabled()) {'],
  ['  handlePointerClick(event) {\n    if (!Platform.isWebOS()) {','  handlePointerClick(event) {\n    if (!pointerInputEnabled()) {']
 ]));

 // The focus engine stops propagation whenever onPointerActivate returns a promise, which
 // swallowed clicks for overlays with their own listeners (Watch Party panel, stream info).
 files.push(await edit(source,'js/ui/screens/player/playerScreenMethods-70-on-pointer-activate.js',[
  ['    async onPointerActivate(target, event) {\n      if (!target || this.isExternalFrameMode()) {',
   `    onPointerActivate(target, event) {
      if (target?.closest?.("#playerPartyPanel, #playerPartyScrim, .player-stream-info-overlay")) {
        return false;
      }
      return this.onPointerActivateAsync(target, event);
    },
    async onPointerActivateAsync(target, event) {
      if (!target || this.isExternalFrameMode()) {`]
 ]));

 // On phones the modern sidebar panel is the always-visible bottom bar, so it must stay
 // exposed to assistive technology even while "collapsed".
 const phoneNav=['import { I18n } from "../../i18n/index.js";\n',`import { I18n } from "../../i18n/index.js";

function cinemaPhoneNavigation() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web") &&
    globalThis.matchMedia?.("(max-width: 760px)")?.matches);
}
`];
 files.push(await edit(source,'js/ui/components/sidebarNavigationHelpers-02-get-sidebar-avatar-catalog.js',[phoneNav,
  ['<aside class="modern-sidebar-panel" aria-hidden="${expanded ? "false" : "true"}">',
   '<aside class="modern-sidebar-panel" aria-hidden="${expanded || cinemaPhoneNavigation() ? "false" : "true"}">']
 ]));
 // Rotating across the breakpoint does not re-render the sidebar, so resync collapsed panels.
 const phoneNavSync=[phoneNav[0],phoneNav[1]+`
globalThis.matchMedia?.("(max-width: 760px)")?.addEventListener?.("change", () => {
  document.querySelectorAll(".modern-sidebar-shell:not(.expanded) .modern-sidebar-panel")
    .forEach((panel) => panel.setAttribute("aria-hidden", cinemaPhoneNavigation() ? "false" : "true"));
});
`];
 files.push(await edit(source,'js/ui/components/sidebarNavigationHelpers-04-set-modern-sidebar-expanded.js',[phoneNavSync,
  ['      if (panel) panel.setAttribute("aria-hidden", "true");',
   '      if (panel) panel.setAttribute("aria-hidden", cinemaPhoneNavigation() ? "false" : "true");'],
  ['if (panel) {\n      panel.setAttribute("aria-hidden", "true");',
   'if (panel) {\n      panel.setAttribute("aria-hidden", cinemaPhoneNavigation() ? "false" : "true");']
 ]));

 const mount='js/ui/screens/account/authQrSignInScreenMethods-01-mount.js';
 files.push(await edit(source,mount,[
  ['<h1 class="qr-title">${I18n.t("auth.qr.title")}</h1>',
   '<h1 class="qr-title">${this.useEmailLogin && !this.isSignedIn ? I18n.t("auth.email.signIn") : I18n.t("auth.qr.title")}</h1>'],
  // Make the alternate sign-in method a visible control instead of only a
  // hidden server-menu entry, so phones can reach QR and email directly.
  ['      return `${refreshAction}${continueLabel}`;',
   `      const switchAction = !this.isSignedIn && this.supportsEmailAuth && this.supportsQrAuth
        ? \`<button type="button" class="qr-action-btn qr-action-btn-secondary cinema-login-switch focusable" data-action="\${this.useEmailLogin ? "login-qr" : "login-email"}">
            \${escapeHtml(I18n.t(this.useEmailLogin ? "server_options_login_with_qr" : "server_options_login_with_email"))}
          </button>\`
        : "";
      return \`\${refreshAction}\${switchAction}\${continueLabel}\`;`]
 ]));

 files.push(await edit(source,'js/ui/screens/account/authQrSignInScreenMethods-03-to-friendly-email-error.js',[
  ['if (this.useEmailLogin) return I18n.t("auth.email.hint");',
   'if (this.useEmailLogin) return this.serverConfiguration?.isCustom ? I18n.t("auth.email.hint") : I18n.t("auth.email.instruction");']
 ]));

 const qr='js/ui/screens/account/authQrSignInScreenMethods-02-bind-controls.js';
 const manualLine='manualText.innerText = manualUrl && (displayCode || code) ? I18n.t("auth.qr.manualInstruction", { url: manualUrl }) : "";';
 files.push(await edit(source,qr,[
  [manualLine,`${manualLine}
        // A phone cannot scan its own screen: offer the approval page directly.
        if (location.protocol === "https:" && /^https:\\/\\//i.test(content)) {
          const link = document.createElement("a");
          link.className = "cinema-pair-link";
          link.href = content;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Open sign-in on this device";
          manualText.append(link);
        }`],
  ['expiryNode.innerText = I18n.t("auth.qr.expires", {\n            duration: formatDuration(remaining)\n          });','expiryNode.textContent = "Expires in " + formatDuration(remaining);'],
  ['if (remaining <= 0) {\n          this.setStatus','if (remaining <= 0) {\n          this.clearQr();\n          this.setStatus']
 ]));

 // Browser playback hardening. TVs keep the untouched upstream behavior.
 // 1) Flag streams whose container/codec browsers generally cannot decode.
 // 2) When a stream fails at startup, advance to the next playable source
 //    instead of leaving the user on a dead player.
 // 3) Debrid proxies answer uncached torrents with a short "downloading"
 //    placeholder clip; detect it and advance instead of playing 30s of it.
 await writeFile(join(source,'js/core/util/cinemaBrowserPlayback.js'),`// Cinema browser-only playback helpers. Not part of upstream Nuvio.

export function isCinemaBrowserRuntime() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web"));
}

let cachedCaps = null;
export function cinemaBrowserCaps() {
  if (cachedCaps) return cachedCaps;
  const video = document.createElement("video");
  const probe = (mime) => {
    try { return video.canPlayType(mime) !== ""; } catch { return false; }
  };
  cachedCaps = {
    hevc: probe('video/mp4; codecs="hvc1.1.6.L93.90"') || probe('video/mp4; codecs="hev1.1.6.L93.90"'),
    av1: probe('video/mp4; codecs="av01.0.08M.08"'),
    matroska: probe("video/x-matroska"),
    mpegts: probe("video/mp2t")
  };
  return cachedCaps;
}

// Conservative: only flag a stream when its release text positively indicates
// a format browsers cannot decode. Unknown formats stay playable.
export function cinemaStreamTextCompatible(text) {
  if (!isCinemaBrowserRuntime()) return true;
  const lower = String(text || "").toLowerCase();
  if (!lower.trim()) return true;
  const caps = cinemaBrowserCaps();
  const tokens = lower.split(/[\\s.\\-_+|[\\]()]+/).filter(Boolean);
  const has = (...names) => names.some((name) => tokens.includes(name));
  if (/\\.mkv(\\b|$)/.test(lower) && !caps.matroska) return false;
  if (/\\.(ts|m2ts)(\\b|$)/.test(lower) && !caps.mpegts) return false;
  if (/\\.(avi|wmv)(\\b|$)/.test(lower)) return false;
  if (has("hevc", "h265", "x265") && !caps.hevc) return false;
  if (has("av1") && !caps.av1) return false;
  return true;
}

export function cinemaStreamCompatible(stream) {
  if (!stream) return true;
  const hints = stream.behaviorHints || stream.raw?.behaviorHints || {};
  const text = [
    stream.name, stream.title, stream.headline, stream.description, stream.label,
    hints.filename, hints.output, stream.raw?.filename, stream.raw?.title, stream.raw?.name
  ].filter(Boolean).join(" ");
  return cinemaStreamTextCompatible(text);
}

// Next un-failed candidate after the current one, browser-compatible first.
export function cinemaPickNextStreamCandidate(screen) {
  const list = Array.isArray(screen.streamCandidates) ? screen.streamCandidates : [];
  if (!list.length) return null;
  const failedIds = screen.failedPlaybackStreamIds || new Set();
  const failedUrls = screen.failedPlaybackUrls || new Set();
  const fresh = list.filter((candidate) =>
    !failedIds.has(String(candidate?.id || "").trim()) &&
    !failedUrls.has(String(candidate?.url || "").trim())
  );
  if (!fresh.length) return null;
  const currentId = String(screen.getCurrentStreamCandidate?.()?.id || "").trim();
  const currentPos = fresh.findIndex((candidate) => String(candidate?.id || "").trim() === currentId);
  const ordered = currentPos >= 0 ? [...fresh.slice(currentPos + 1), ...fresh.slice(0, currentPos + 1)] : fresh;
  return ordered.find((candidate) => cinemaStreamCompatible(candidate)) || ordered[0];
}

// Debrid proxies (Comet/Meteor etc.) redirect uncached torrents to a short
// status clip instead of the movie.
export function cinemaIsDebridPlaceholder(src, durationSeconds) {
  const url = String(src || "").toLowerCase();
  if (url.includes("/status/video/") || url.includes("downloading.mp4")) return true;
  const duration = Number(durationSeconds || 0);
  return duration > 0 && duration <= 45 && /download|preparing|placeholder/.test(url);
}

export const CINEMA_COMPAT_WARNING = "\\u26a0 May not play in this browser";
`);

 const playbackImport='import * as internals from "./playerScreenContext.js";';
 const playbackHelpers=playbackImport+'\nimport {\n  cinemaIsDebridPlaceholder,\n  cinemaPickNextStreamCandidate,\n  isCinemaBrowserRuntime\n} from "../../../core/util/cinemaBrowserPlayback.js";';
 files.push(await edit(source,'js/ui/screens/player/playerVideoEventHandlers.js',[
  [playbackImport,playbackHelpers],
  [`      this.markPlaybackSourceFailed(this.activePlaybackUrl);
      const startupErrorMessage = this.getStartupErrorMessage(mediaErrorCode, playbackErrorDetail, currentSourceCandidate);`,
   `      this.markPlaybackSourceFailed(this.activePlaybackUrl);
      if (isCinemaBrowserRuntime()) {
        const nextCandidate = cinemaPickNextStreamCandidate(this);
        if (nextCandidate) {
          const nextIndex = this.streamCandidates.indexOf(nextCandidate);
          if (nextIndex >= 0) this.currentStreamIndex = nextIndex;
          this.lastPlaybackErrorAt = 0;
          this.loadingVisible = true;
          this.paused = false;
          this.sourcesError = null;
          this.updateLoadingVisibility();
          console.warn("Cinema: playback failed at startup; trying next source", {
            from: this.activePlaybackUrl,
            mediaErrorCode,
            next: nextCandidate?.url || nextCandidate?.name || ""
          });
          void this.playStreamCandidate(nextCandidate, {});
          return;
        }
      }
      const startupErrorMessage = this.getStartupErrorMessage(mediaErrorCode, playbackErrorDetail, currentSourceCandidate);`]
 ]));
 files.push(await edit(source,'js/ui/screens/player/playerVideoLifecycleHandlers.js',[
  [playbackImport,playbackHelpers],
  [`  const onLoadedMetadata = () => {
    if (this.isStartupErrorVisible()) {
      return;
    }`,
   `  const onLoadedMetadata = () => {
    if (this.isStartupErrorVisible()) {
      return;
    }
    if (isCinemaBrowserRuntime() &&
      cinemaIsDebridPlaceholder(video?.currentSrc || video?.src || this.activePlaybackUrl, video?.duration)) {
      console.warn("Cinema: debrid stream is still downloading; trying next source", {
        url: this.activePlaybackUrl
      });
      this.markPlaybackSourceFailed?.(this.activePlaybackUrl);
      const nextCandidate = cinemaPickNextStreamCandidate(this);
      if (nextCandidate) {
        const nextIndex = this.streamCandidates.indexOf(nextCandidate);
        if (nextIndex >= 0) this.currentStreamIndex = nextIndex;
        void this.playStreamCandidate(nextCandidate, {});
      } else {
        this.showStartupError?.(
          "This stream is still downloading on your debrid service. Try again in a few minutes or choose another source.",
          { reason: "debrid-placeholder", streamCandidate: this.getCurrentStreamCandidate?.() }
        );
      }
      return;
    }`]
 ]));
 files.push(await edit(source,'js/ui/screens/stream/streamScreenMethods-08-build-web-os-native-player-launch-parameters.js',[
  ['import * as internals from "./streamScreen.js";','import * as internals from "./streamScreen.js";\nimport { cinemaStreamCompatible, CINEMA_COMPAT_WARNING } from "../../../core/util/cinemaBrowserPlayback.js";'],
  ['      const descriptionLines = getStreamDescriptionLines(stream);',`      const descriptionLines = getStreamDescriptionLines(stream);
      const cinemaCompatWarn = cinemaStreamCompatible(stream)
        ? ""
        : \`<div class="stream-route-card-line secondary cinema-compat-warn">\${escapeHtml(CINEMA_COMPAT_WARNING)}</div>\`;`],
  ['${escapeHtml(line).replace(/([._-])(?=\\S)/g, "$1<wbr>")}</div>`).join("")}',
   '${escapeHtml(line).replace(/([._-])(?=\\S)/g, "$1<wbr>")}</div>`).join("")}\n                ${cinemaCompatWarn}']
 ]));
 // A dead/private addon endpoint must not stall every catalog, search and
 // stream load: getInstalledAddons awaits all manifests. Give browser fetches
 // a timeout and drop loopback-only addon URLs when the app itself is hosted.
 await writeFile(join(source,'js/core/network/cinemaBrowserNet.js'),`// Cinema browser-only network guards. Not part of upstream Nuvio.

export function isCinemaBrowserRuntimeNet() {
  return Boolean(globalThis.document?.documentElement?.classList?.contains("cinema-web"));
}

export function cinemaManifestTimeoutMs(fallback = undefined) {
  return isCinemaBrowserRuntimeNet() ? 8000 : fallback;
}

export function cinemaUsableAddonUrl(url) {
  if (!isCinemaBrowserRuntimeNet()) return true;
  try {
    const host = new URL(String(url)).hostname.toLowerCase().replace(/^\\[|\\]$/g, "");
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) {
      const pageHost = String(globalThis.location?.hostname || "").toLowerCase().replace(/^\\[|\\]$/g, "");
      return pageHost === "localhost" || pageHost === "127.0.0.1" || pageHost === "::1";
    }
  } catch (_) {}
  return true;
}
`);
 files.push(await edit(source,'js/data/repository/addonRepository.js',[
  [`import { AddonApi } from "../remote/api/addonApi.js";`,
   `import { AddonApi } from "../remote/api/addonApi.js";
import { cinemaManifestTimeoutMs, cinemaUsableAddonUrl } from "../../core/network/cinemaBrowserNet.js";`],
  [`      DEFAULT_ADDON_URLS
    );
  }`,
   `      DEFAULT_ADDON_URLS
    );
  }`],
  [`  async fetchAddon(baseUrl, options = {}) {
    const cleanBaseUrl = this.canonicalizeUrl(baseUrl);`,`  async fetchAddon(baseUrl, options = {}) {
    const cleanBaseUrl = this.canonicalizeUrl(baseUrl);
    if (!cinemaUsableAddonUrl(cleanBaseUrl)) {
      return { status: "error", message: "addon_unreachable_from_browser" };
    }`],
  [`        AddonApi.getManifest(manifestUrl, timeoutMs === undefined ? {} : { timeoutMs })`,
   `        AddonApi.getManifest(manifestUrl, { timeoutMs: timeoutMs === undefined ? cinemaManifestTimeoutMs() : timeoutMs })`],
  [`    const addons = selectedUrls
      .map((url) => this.manifestCache.get(this.canonicalizeUrl(url)))
      .filter(Boolean);`,`    const addons = selectedUrls
      .filter((url) => cinemaUsableAddonUrl(url))
      .map((url) => this.manifestCache.get(this.canonicalizeUrl(url)))
      .filter(Boolean);`]
 ]));
 files.push(await edit(source,'js/ui/screens/player/playerScreenMethods-63-get-source-request-key.js',[
  [playbackImport,playbackImport+'\nimport { cinemaStreamCompatible, CINEMA_COMPAT_WARNING } from "../../../core/util/cinemaBrowserPlayback.js";'],
  [`<div class="player-source-desc" dir="\${contentTextDirection(sourceDescription)}">\${escapeHtml(sourceDescription)}</div>`,
   `<div class="player-source-desc" dir="\${contentTextDirection(sourceDescription)}">\${escapeHtml(sourceDescription)}</div>
                      \${cinemaStreamCompatible(stream) ? "" : \`<div class="player-source-desc cinema-compat-warn">\${escapeHtml(CINEMA_COMPAT_WARNING)}</div>\`}`]
 ]));
 files.push(await edit(source,'js/app.js',[
  ['async function checkForAppUpdateOnStartup() {','async function checkForAppUpdateOnStartup() {\n  if (!Platform.isTizen() && !Platform.isWebOS()) return;'],
  // The add-on manager page bootstraps separately and otherwise renders raw string keys.
  ['async function bootstrapAddonRemoteMode() {\n  await renderAddonRemotePage();','async function bootstrapAddonRemoteMode() {\n  await I18n.init();\n  await renderAddonRemotePage();']
 ]));
 const audioPath='js/ui/screens/player/cinemaAudio.js';
 await writeFile(join(source,audioPath),await readFile(new URL('./audio.js',import.meta.url)));
 files.push(audioPath,'js/core/util/cinemaBrowserPlayback.js');
 const player='js/ui/screens/player/';
 files.push(await edit(source,player+'playerVideoLifecycleHandlers.js',[
  ['export function createPlayerVideoLifecycleHandlers(', 'import {discover} from "./cinemaAudio.js";\nexport function createPlayerVideoLifecycleHandlers('],
  ['  const onLoadedMetadata = () => {','  const onLoadedMetadata = () => {\n    void discover(this, video, PlayerController).catch(() => {});']
 ]));
 files.push(await edit(source,player+'playerScreenMethods-60-get-audio-entries.js',[
  [playbackImport,playbackImport+'\nimport {directTracks} from "./cinemaAudio.js";'],
  ['    getAudioEntries() {','    getAudioEntries() {\n      const direct=directTracks(PlayerController.video);\n      if (direct) return direct;'],
  ['label: display.label,\n        secondary: display.secondary,\n        selected: true,','label: track.language ? display.label : "Source default",\n        secondary: display.secondary,\n        selected: true,']
 ]));
 files.push(await edit(source,player+'playerScreenMethods-61-apply-audio-track.js',[
  [playbackImport,playbackImport+'\nimport {selectDirect, trackNote} from "./cinemaAudio.js";'],
  ['      if (Number.isFinite(selectedEntry.avplayAudioTrackIndex)) {',`      if (Number.isInteger(selectedEntry.cinemaIndex)) {
        selectDirect(selectedEntry.cinemaIndex,rememberSelection);
        return;
      }
      if (Number.isFinite(selectedEntry.avplayAudioTrackIndex)) {`],
  ['const supportNotice = this.getAudioDialogSupportNotice();','const supportNotice = trackNote(PlayerController.video,entries) || this.getAudioDialogSupportNotice();']
 ]));
 return files;
}
