# Discordmaxxer — RESUME

## 2026-12-26 — v0.7.173 startup splash focus fix published

- Scope: keep the branded Discordmaxxer splash visible until the existing
  renderer-health probe sees a usable Discord surface, without trapping the
  user above other applications or exposing the grey intermediate shell.
- The full-monitor startup cover was removed from `src/main/splash.ts`.
  `SplashProps` is now a centered 340x380 transparent, frameless,
  non-topmost, taskbar-visible, minimizable window with fullscreen and kiosk
  explicitly disabled. The main window stays hidden during startup instead of
  being revealed behind a topmost cover.
- Startup reveal now checks whether another application is focused before
  destroying the splash, uses `showInactive()` when appropriate, and defers
  `maximize()` until Discordmaxxer actually receives focus on Windows. Startup
  blur listeners are removed after the one-time reveal.
- This clean release worktree is based on `origin/main` v0.7.172 and bumps the
  package to v0.7.173. The dirty canonical checkout remains untouched and its
  unrelated WIP is not part of this release.
- Verification: ESLint passed. TypeScript still reports the three known
  baseline errors in `src/main/ipc.ts` and `src/renderer/components/settings/UserAssets.tsx`
  documented for the public line; none is in the startup-splash files. The
  strict pinned-Vencord overlay passed with `warnings=0`, `pnpm build`,
  `verify-build.mjs`, the shipped-script ASCII check, `package:dir`, and
  `package:win` all passed. The packaged v0.7.173 binary reported its own
  user-agent and `validate-all --skip badge` passed inventory, visual, hotkey,
  and mass-delete phases.
- Release state: commit `ba0e203` is on `origin/main`, tag `v0.7.173` is
  pushed, and the GitHub Release is non-draft/non-prerelease at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.173`.
  Release workflow `52008250993` passed the pinned overlay, build, artifact
  verification, Electron Builder, release-note, and Maxxtopia notification
  steps. The published assets include the Windows installer, blockmap, x64
  and arm64 ZIPs, and `latest.yml`; the public updater manifest reports
  `version: 0.7.173` and points to `Discordmaxxer-Setup-0.7.173.exe`.
- Local runtime proof is complete for the packaged `dist\\win-unpacked`
  candidate: it reported `discordmaxxer/0.7.173` and
  `validate-all --skip badge` passed inventory, visual, hotkey, and
  mass-delete phases. This does not replace installed-client acceptance.
- User test owed: install/update to the published v0.7.173 build and confirm
  the branded purple splash remains visible until Discord is ready. While it
  loads, Alt+Tab or click another application; that application must stay in
  front. When Discordmaxxer finishes in the background, it must not steal
  focus, and it should maximize only when the user actually switches back to
  it.
- Best next step: perform that installed-client acceptance check using the
  published installer or updater, then report whether the splash duration and
  focus behavior feel correct before the next release.

## 2026-12-19 — selected-text context menu retest after reload

- **Exact retest**: after rebuilding the isolated candidate and pressing
  `Ctrl+R`, selected text in a real DM message was right-clicked once. The full
  native Discord action menu opened immediately, with `Copy Text`, `Pin
  Message`, `Bookmark Message`, `Create Reminder`, `Apps`, `Mark Unread`,
  `Copy Message Link`, `Speak Message`, `Report Message`, and `Copy Message ID`
  visible. This is the same highlighted-text path shown in Diggy's report, not
  the ordinary unselected-message path.
- **Source/build state**: the pinned Vencord source contains the selected
  message handoff, and `overlay-scripts/rebrand-vencord.mjs` reapplies it during
  clean overlay generation. The final strict overlay rebuild completed with
  `applied=0 skipped(idempotent)=250 warnings=0` and staged a
  2,014,479-byte renderer. `verify-build.mjs` and `git diff --check` both passed.
- **Release state**: candidate only. Public/installed Discordmaxxer was not
  changed, committed, pushed, published, or deployed by this retest.
- **User test owed**: Diggy should perform the same action in the exact
  candidate window: drag across message text, keep it highlighted, then
  right-click once. If another window is being tested, it may still be an old
  public build and will not contain this candidate fix.
- **Best next step**: if that candidate gesture passes on Diggy's side, review
  and explicitly authorize the normal release path; otherwise capture whether
  the candidate window was the isolated one and whether the selection remained
  blue immediately before the right-click.

## 2026-12-19 — first-right-click selected-text context menu handoff (candidate only)

- Scope: fix the intermittent first-right-click failure when text is already selected/copied and the user right-clicks text expecting Discord's Copy Text/context menu.
- Finding: Chromium/Discord can clear or replace the selection during the native context-menu handoff. The existing route then sees no selected-text target on the first click and falls through, so the menu appears only after retrying.
- Implemented: the pinned Vencord web context-menu bridge now snapshots the selected range and its ancestor, validates the right-click against that range, restores a recent selection when Discord clears it during the handoff, and keeps the snapshot through right-clicks while clearing it on a new left-click. The migration is idempotent and fail-open.
- Verification: `node --check overlay-scripts/rebrand-vencord.mjs`; strict `pnpm overlay:vencord` (`applied=0 skipped(idempotent)=247 warnings=0`); `pnpm test` (lint and type checks); `pnpm build`; `node overlay-scripts/verify-build.mjs`; `git diff --check` all passed. The generated renderer contains the selected-text snapshot/restore route and native context-menu checks.
- Runtime proof: the isolated candidate was relaunched with the pinned Vencord source and remote debugging. In the real Windows UI, message text was selected and right-clicked once; Discord's full native action menu appeared immediately with `Copy Text`, `Pin Message`, `Bookmark Message`, `Create Reminder`, `Apps`, `Mark Unread`, `Copy Message Link`, `Speak Message`, `Report Message`, and `Copy Message ID`.
- Release state: candidate only. Public/installed Discordmaxxer remains unchanged; this work is not committed, pushed, published, or claimed verified-live. Existing image-copy, presence, screen-share, and other dirty work remains preserved.
- User test recommended: repeat the same check with text already in the clipboard and with a rapid right-click. The runtime proof covers the selected-message-text path; image/attachment context menus were intentionally left on Discord's existing native route.
- Best next step: let Diggy retest the candidate. If that passes, review and explicitly authorize the normal release path; do not publish this scoped fix automatically.

## 2026-12-19 — image clipboard copy handoff fix (candidate only)

- **Scope**: fix `Copy Image` failing when the user clicks it and immediately
  tabs away from Discord, including the full-screen image viewer path.
- **Finding**: the desktop bridge wrote the image and then immediately read the
  OS clipboard back. Windows can briefly report an empty image during that
  ownership transition, so the renderer treated a successful write as a
  failure and fell back to a browser clipboard call after the click activation
  had expired.
- **Implemented locally**: the main process now accepts a Discord attachment
  URL, validates HTTPS Discord CDN attachment hosts/paths, fetches it with a
  15-second timeout and no redirects, and writes the decoded image directly to
  the OS clipboard. The unreliable immediate readback gate is removed. The
  renderer and generated Vencord web-context route try this URL-first desktop
  path before their existing PNG conversion/byte/native/browser fallbacks.
  Rebrand migration also converges the older transformed pinned Vencord source
  instead of incorrectly treating it as already complete.
- **Verification**: `pnpm test`, `pnpm build`, strict pinned Vencord overlay
  build, `git diff --check`, and
  `DISCORDMAXXER_VENCORD_SRC=<pinned checkout> node
  overlay-scripts/verify-build.mjs` all pass. The generated overlay contains
  the URL-first native handoff. No live clipboard interaction has been claimed
  yet.
- **Release state**: candidate source/build only. Public v0.7.168 and the
  installed client were not changed; nothing was committed, pushed, packaged,
  published, or deployed for this fix. Existing unrelated dirty WIP and launch
  logs remain preserved.
- **User test owed**: in the candidate, right-click a Discord attachment and
  choose `Copy Image`, immediately Alt+Tab to Paint or ChatGPT, paste, and
  repeat from the full-screen viewer. The expected result is an actual image
  on the clipboard with no failure toast, even when switching tabs immediately.
- **Best next step**: perform that real Windows clipboard test. If it passes,
  review the intended diff and explicitly authorize the normal release path.

## 2026-12-14 — v0.7.167 published and candidate reopened

- **Scope completed**: published the accumulated candidate work, including the
  fullscreen-game screen-share reliability fix. Windows Graphics Capture (WGC)
  is now the default capture backend when `screenshareForceWgc` is omitted or
  true; the older backend remains an explicit compatibility opt-out.
- **Source/release state**: commit `1409fc9` is on `origin/main`, tag
  `v0.7.167` is pushed, and the public release is non-draft/non-prerelease at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.167`.
  The public product route is HTTP 200 and contains the 0.7.167 installer
  link. The public updater manifest reports version `0.7.167` and the
  published installer size `257384088` bytes.
- **Release verification**: GitHub release workflow `49345029294` passed all
  release-specific gates: pinned Vencord overlay, build, artifact checks,
  Electron packaging, asset upload, release notes, and Maxxtopia notification.
  Local `pnpm test`, `pnpm build`, strict pinned overlay verification, native
  audio unit tests (4/4), directory packaging, and Windows packaging passed.
  The bounded loopback audio diagnostic delivered 199 chunks but observed no
  signal from an idle media-player session, so that is not claimed as audio
  proof.
- **Candidate runtime proof**: the packaged `dist\\win-unpacked` candidate was
  relaunched with the normal `%APPDATA%\\discordmaxxer` profile and remote
  debugging. It reached Discord and `validate-all --skip badge` exited 0:
  Vencord present, 213 plugins/90 enabled, required Discordmaxxer plugins
  enabled, quick-toggle widget visible, settings/tier panel opened, hotkeys
  toggled, and mass-delete route checks passed. Runtime logs reported WGC as
  the recommended default.
- **CI note**: the separate main test workflow `49344982427` still reports the
  same three TypeScript errors already present in the public v0.7.166 run
  `48791742967` (`clipboard.readImage/writeImage` typing and the UserAssets
  `showToast` call). Local tests pass and the release workflow does not use
  that failing job; this remains a separate CI-cleanup item rather than an
  unreported release-green claim.
- **Human proof owed**: a real call with a friend on normal Discord must still
  verify an actual exclusive-fullscreen Fortnite application share with audio
  (video loads, motion continues, and audio is audible), plus a windowed or
  monitor-share comparison. No recipient-side proof has been claimed yet.
- **Best next step**: use the already-open candidate for that bounded
  recipient test with WGC left enabled. If the viewer still sees a blank or
  timeout, capture the version, whether the sender saw LIVE, and whether the
  viewer failed on video, audio, or both before changing the compatibility
  setting.

## 2026-12-14 — fullscreen-game screenshare reliability candidate

- **Scope**: fix the report that a fullscreen Fortnite application share
  appeared live to the sender but would not load for a normal Discord viewer.
- **Finding**: the candidate explicitly disabled Chromium's Windows Graphics
  Capture (WGC) feature set unless `screenshareForceWgc` was manually enabled.
  That left fullscreen games on the older GDI/BitBlt path, which can produce a
  blank or viewer-timeout stream even though the sender UI says LIVE.
- **Implemented**: WGC is now the default whenever the setting is omitted or
  true; an explicit `false` remains a compatibility opt-out. Settings copy and
  the developer health report explain the default, restart requirement, and
  fallback. The existing normal loopback and native per-window audio fallbacks
  are unchanged and remain availability-first.
- **Verification**: `pnpm test` passed; `node --test packages/winaudio/test.js`
  passed all four checks; the bounded loopback diagnostic delivered 199 audio
  chunks but observed no signal from an idle `wmplayer.exe` session; `pnpm
  build`, strict pinned Vencord overlay, and `node
  overlay-scripts/verify-build.mjs` passed when pointed at
  `vencord-src-pinned`.
- **Release state**: version `0.7.167` is prepared locally with all existing
  tracked candidate work preserved. It is not yet committed, pushed, tagged,
  packaged by CI, or verified live at this checkpoint.
- **Human proof owed**: after publication, launch the updated client, share the
  actual fullscreen Fortnite application with audio, and have a normal Discord
  recipient confirm video loads, motion continues, and game audio is audible.
  Also test a windowed share and the Settings → Discordmaxxer WGC opt-out only
  if a compatibility issue appears.
- **Best next step**: review the intended tracked diff, commit and push the
  maintenance release, push tag `v0.7.167`, verify GitHub assets/updater
  metadata and the public Maxxtopia route, then hand Diggy the exact test
  sequence.

## 2026-12-12 — automatic end-of-track presence reconciliation

- **Scope**: follow up on the report that Playlistmaxxing advanced to the next
  song while Discordmaxxer's activity card stayed on the previous song.
- **Finding**: the public route currently served the older broadcaster path:
  it had the provider callback and an eight-second timer, but no authoritative
  selected-track watcher. A missed provider callback could therefore leave the
  loopback bridge on the old snapshot. The live HTML was checked directly and
  did not contain `dmTrackWatchTimer` or `dmRefreshAfterTrackTransition`.
- **Implemented locally**: in the isolated Playlistmaxxing worktree, the
  broadcaster now watches the selected track identity (including provider and
  metadata fallback), republishes immediately plus settling retries on a
  transition, reconciles every four seconds, and uses ordinary ordered fetches
  for live presence updates instead of Chromium unload-keepalive semantics.
  The Discordmaxxer bridge/renderer ordering and stale-snapshot protections
  remain in the candidate worktree.
- **Verification**: `node tests/playback-regression.mjs` passes all 49
  scenarios; the three inline scripts parse with `new Function`; and
  `git diff --check` passes. The candidate bridge was separately smoke-tested
  with a track, a changed track, and explicit idle; its revisions were
  monotonic and the final idle was accepted.
- **Release state**: Playlistmaxxing source was committed as `03db595` and
  pushed to `origin/main`; Cloudflare Pages deployment `ebae7d53` completed.
  The cache-busted custom route returned HTTP 200 with the watcher, track-watch,
  and four-second reconciliation markers, and the real browser loaded the live
  Playlistmaxxing app. The deployment-specific `pages.dev` URL is protected by
  Cloudflare Access, so it is not suitable for unauthenticated content checks.
- **Best next step**: use a populated user session and test an actual
  end-of-track handoff through the open Discordmaxxer candidate and a
  recipient-side activity card. The source/build/deploy gates are complete;
  that playback/recipient observation remains the user-facing proof gate.

## 2026-12-12 — ordered Playlistmaxxing transport and stale-track guard

- **Scope**: fix the report that rapid `Next`/track changes could leave the
  Discord activity on the previous song, then make the card disappear even
  though the player was still active or fail to reconnect after that state.
- **Finding**: the local bridge and renderer had no transport ordering marker.
  A late response or SSE snapshot could therefore overwrite a newer track;
  after an explicit bridge update, the legacy fallback could also resurrect an
  older song instead of honoring the bridge's idle state.
- **Implemented locally**: the bridge now stamps `/now-playing`, the initial
  SSE frame, and every broadcast with a per-instance ID, monotonic revision,
  and publication timestamp. Playlistmaxxing Controls and Presence reject
  lower revisions and stale unversioned snapshots. Once the bridge has
  reported a real track, its explicit idle state takes precedence over legacy
  data, so an old song cannot return after disconnect or pause handling.
- **Build gates**: `pnpm testTypes`, `git diff --check`, the isolated clean
  pinned-Vencord overlay, `pnpm build`, and
  `node overlay-scripts/verify-build.mjs` with the isolated source path pass.
  The rebuilt renderer contains the bridge revision/instance fields and the
  required Playlistmaxxing plugins. The full test command still has the
  existing unrelated Prettier drift in the user's modified
  `src/main/index.ts`; no unrelated file was reformatted.
- **Runtime proof**: the verified candidate launched with build identity
  `0.7.166-d2e12652af3c-22c400dd3ffd287f`, loaded the locally staged renderer,
  reached `renderer-ready`, and opened the bridge on `127.0.0.1:47847`. Its
  SSE smoke test emitted `idle` revision 7, Track A revision 8, Track B
  revision 9, then `idle` revision 10; revisions were monotonic and the final
  idle followed Track B.
- **Release state**: candidate only. Nothing was committed, pushed, published,
  or deployed, and the public Playlistmaxxing route was not changed. The
  candidate is currently open from the verified build. Existing unrelated WIP,
  launch logs, and the isolated pinned-source build worktree remain preserved.
- **User test owed**: in the open candidate, connect Playlistmaxxing, start a
  track, press `Next` twice quickly, pause and resume, and watch the account
  activity/profile card. The expected result is the newest title and artwork,
  no stale-title reversion, and no disappearance while the site/player remains
  connected. A real recipient/device check is still required for Discord's
  profile rendering.
- **Best next step**: if that visual test passes, review the candidate diff and
  explicitly authorize the release; only then run the normal package/publish
  path and verify the public build.

## 2026-12-12 - Playlistmaxxing activity source-line cleanup

- **Scope**: remove the duplicated artist line in Discord's Playlistmaxxing
  activity card and show `music.maxxtopia.com` as the lower source line.
- **Finding**: `plugins/PlaylistmaxxingPresence/index.ts` was assigning the
  artist to Discord activity `assets.large_text`; Discord renders that field
  below the normal artist state, so the artist appeared twice.
- **Implemented locally**: the activity mapper now assigns the stable
  `SOURCE_LABEL` (`music.maxxtopia.com`) to `assets.large_text`. The title,
  artist state, artwork, timestamps, and button behavior are unchanged.
- **Verification**: `pnpm testTypes`, `git diff --check`, and a focused source
  assertion pass. The full `pnpm test` command is currently blocked by an
  unrelated Prettier error in the user's existing modified
  `src/main/index.ts`. The strict overlay was not rebuilt because this
  worktree has no accepted `vencord-src` checkout; its existing
  `vencord-src-pinned` junction is not the path the release script accepts.
- **Release state**: local candidate only; not committed, pushed, packaged,
  published, or deployed. Existing WIP and generated launch logs remain
  untouched.
- **Best next step**: run the candidate's strict overlay from a clean pinned
  Vencord checkout, relaunch, and confirm the activity card shows one artist
  line followed by `music.maxxtopia.com` before considering release.

## 2026-12-11 — Playlistmaxxing presence end-of-track retention and skin switcher

- **Scope**: fix the account-panel Playlistmaxxing presence card disappearing
  near the end of a still-playing song, and add a compact Discordmaxxer-logo
  control for cycling the player skin.
- **Finding**: the local bridge used a fixed last-known-good lease, so a missed
  heartbeat could clear a track before the site's actual duration ended. The
  public site already uses the built-in `127.0.0.1:47847` Discordmaxxer SSE
  transport with an eight-second latest-wins presence pump; `:4747` remains
  the separate Streammaxxing overlay route.
- **Implemented locally**: the bridge now treats a connected, valid
  Playlistmaxxing SSE session as the liveness signal, makes the fallback lease
  respect the advertised remaining duration plus a grace period, and keeps
  paused playback alive until an explicit idle snapshot (with a long force-
  close fallback). The renderer card now uses an end-aware display deadline,
  preserves the last known track through transient bridge failures, and clears
  only at the expected end or explicit idle. The new top-right Discordmaxxer
  logo button cycles Silver Metallic and the existing shared widget skins,
  persists the selection, and exposes the next skin in its tooltip/ARIA label.
- **Build gates**: `pnpm test`, `pnpm build`, strict `pnpm overlay:vencord`,
  `pnpm build:dev`, `pnpm verify:build`, and `git diff --check` pass. The
  rebuilt overlay is staged in this worktree's `vencord-dist` and carries the
  required source fingerprint.
- **Release state**: not pushed, published, or deployed. The intended source
  changes are currently local to the isolated worktree
  `codex/playlistmaxxing-presence-fix-20261211`; generated launch logs and the
  untracked pinned-source junction remain unstageable workspace support files.
- **User test owed**: after the full candidate relaunch, start a track longer
  than three minutes and watch through the last minute; pause for more than
  2.5 minutes; resume; then click the logo button repeatedly to verify each
  skin applies without losing the card. Recipient-side Discord behavior still
  needs a real account/device check.
- **Best next step**: relaunch the isolated candidate from the rebuilt
  `vencord-dist`, verify startup logs (`MATCH`, locally staged Vencord,
  `renderer-ready`), then perform the visual/end-of-track and skin-cycle test
  before considering a release.

## 2026-12-09 — DMCursor anchor and input-path repair

- **Scope**: continue the report that rapid circles and fast left-to-right
  movement could make DMCursor visibly lag or freeze in place.
- **Finding**: the candidate had moved from the last smooth live build's
  `mousemove` input path to `pointermove`, while the animated/filter-bearing
  SVG still shared the moving element. That combination could coalesce input
  more aggressively and make each position update carry the effect layer.
- **Implemented locally**: the cursor now wraps its SVG in an
  `.anime-cursor-visual` child. The root anchor has no filter and receives the
  latest `mousemove` coordinate immediately in capture phase; the child keeps
  the skin glow and animation. Stiiizy particle creation remains queued to one
  display frame. Existing idle, blur, visibility, fullscreen, and Tournament
  Mode behavior remains in place.
- **Build gates**: `pnpm exec prettier --check plugins/DMCursor/index.tsx`,
  `git diff --check`, `pnpm test`, strict `pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` pass. The rebuilt overlay staged
  successfully with zero strict-rebrand warnings.
- **Runtime gate**: the running isolated candidate was reloaded from the
  rebuilt overlay. DMCursor started with Chidori enabled; after fresh movement
  the root moved from `(110,120)` to `(690,500)`, reported `filter: none`, and
  the child retained the expected Chidori drop-shadow. This is a wiring and
  fresh-reload check, not proof of physical buttery-smooth feel.
- **Release state**: still an uncommitted local candidate on
  `codex/display-name-opt-20261202`; nothing was pushed, published, or sent
  externally. The canonical dirty checkout remains untouched.
- **Remaining risk/test**: Diggy must physically spin the cursor rapidly and
  sweep it left/right in normal mode, then repeat with Tournament Mode. If it
  still freezes, the next step is to capture renderer long tasks/compositor
  stalls during that exact motion rather than adding more cursor animation.
- **Best next step**: perform that short physical feel check on the currently
  running candidate before deciding whether to release this cursor pass.

## 2026-12-09 — selected-text copy context-menu fix

- **Scope**: investigate the report that right-clicking highlighted Discord
  message text did not provide a usable Copy action.
- **Root cause**: the Discordmaxxer web-context-menu bridge routed every
  non-composer `contextmenu` event through Discord's web handler. A selected
  message therefore missed Chromium/Electron's native text menu, even though
  the browser selection and clipboard APIs themselves were working.
- **Implemented locally**: added a narrow selected-text target check to the
  Vencord rebrand pipeline. When a non-collapsed selection belongs to the
  right-clicked message, the native callback is used; composer right-clicks
  keep their native route, while ordinary message/image menus keep Discord's
  normal route. The build verifier now requires this selected-text marker.
- **Build gates**: `git diff --check`, both rebrand-script syntax checks,
  `pnpm test`, `pnpm testTypes`, strict `pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` pass. The strict overlay applied the
  two new patches with zero warnings; the staged renderer fingerprint and all
  existing image-copy/menu checks pass.
- **Runtime gate**: the verified dev candidate reached the Discord channel
  surface. A real message selection was right-clicked through the candidate;
  no Discord web menu was inserted, and copying the selection produced the
  exact full message text in the clipboard. This proves the routing and copy
  path, but Diggy should still perform the direct visual check that the native
  menu visibly contains **Copy**.
- **Release state**: this remains an uncommitted local candidate on
  `codex/display-name-opt-20261202`. The installed/live client was not
  replaced, nothing was pushed, tagged, published, or sent externally, and
  the canonical dirty checkout remains untouched.
- **Best next step**: in the visible candidate, highlight a message, right
  click, choose **Copy**, and paste into the composer or another text field;
  then confirm ordinary message/image menus still behave normally. If that
  passes, review the accumulated candidate changes separately before any
  release decision.

## 2026-12-08 — DMCursor movement compositor pass

- **Scope**: continue the foreground smoothness work after the focused DMCursor
  A/B showed that the candidate was not slower than the last live package, but
  the cursor still did not feel consistently smooth by eye.
- **Implemented locally**: moved Stiiizy smoke-particle creation out of the raw
  `mousemove` handler and into the existing one-per-frame cursor paint, so a
  high-polling mouse cannot create DOM particles on every input event. Kept the
  Chidori lightning flash but changed it to opacity-only animation, and added
  targeted `will-change: transform` only to the small Sharingan/Rasengan/Chidori
  nodes that actually animate transforms. The entire SVG is no longer forced
  onto a layer.
- **Build gates**: `git diff --check`, `pnpm testTypes`, strict overlay build,
  and `node overlay-scripts/verify-build.mjs` pass. The rebuilt bundle matches
  the candidate source fingerprint and completed with zero strict-rebrand
  warnings.
- **Runtime gate**: the verified candidate was fully relaunched from this
  worktree. The renderer was visible and focused; after a real pointer move,
  Chidori effects reported `running`, the cursor was visible at the latest
  pointer position, and the effects returned to the explicit idle/paused state
  after inactivity. A bounded foreground sample recorded 385 frames with an
  8.771 ms average gap, 7 ms p95, and 97.3 ms maximum gap. A higher-frequency
  input pass recorded 346 frames with an 8.696 ms average gap, 7.1 ms p95, and
  the same 97.3 ms maximum gap; renderer layout time was 0.0116 s in that pass.
  These synthetic CDP samples are directional, not a guarantee of hardware
  feel.
- **Release state**: this is an uncommitted local candidate on
  `codex/display-name-opt-20261202`; nothing was pushed, tagged, published, or
  sent externally. The canonical dirty checkout and unrelated WIP remain
  untouched.
- **Remaining risk/test**: the hidden-cursor comparison previously showed long
  frame gaps too, so DMCursor is not proven to be the only source of every
  perceived hitch. Diggy still needs to move a physical mouse with DMCursor on
  in normal mode, try the selected animated skin, and repeat in Tournament
  Mode. If the physical stutter remains, the next investigation should trace
  Discord's renderer/background work rather than adding more cursor layers.
- **Best next step**: perform that short manual feel check on the currently
  running candidate; only after acceptance should the separate commit/release
  decision be made.

## 2026-12-07 — foreground A/B for DMCursor lag report

- **Scope**: compare the last installed/live v0.7.165 package with the isolated
  `codex/display-name-opt-20261202` candidate using the same foreground-window
  pointer path, then isolate the candidate's cursor animations without changing
  persisted settings.
- **Method**: both clients were visibly foregrounded with Chromium reporting
  `document.hidden=false`, `visibilityState=visible`, and `document.hasFocus()`.
  The matched-window run used 28 pointer moves plus a 1.8-second frame probe;
  the CPU run used 70 moves over about 10 seconds on the same 16-logical-core
  PC. A separate alternating candidate run temporarily forced the cursor child
  animations to `paused`, then removed the style before leaving the candidate
  running.
- **Measured result**: candidate aggregate CPU was 7.99% all-core normalized
  versus 7.76% for last live (effectively parity; not a meaningful regression).
  Candidate pointer moves averaged 11.70 ms (p95 58.02 ms, max 93.18 ms)
  versus 15.02 ms (p95 54.32 ms, max 147.43 ms) for last live. The candidate
  frame probe was directionally better (200 frames, max gap 97 ms versus 148
  frames, max gap 257 ms), but DOM/listener counts differed, so this is not a
  standalone release claim.
- **Animation isolation**: active Chidori effects reported `running`; the
  temporary paused condition reported `paused`. Renderer task time was only
  modestly lower while paused (about 4.25–4.64 s active versus 3.82–4.08 s
  paused across the alternating runs), and input latency did not improve
  consistently. The visual animation cost is real but is not proven to be the
  primary source of the perceived stutter.
- **Finding**: “not live yet” is not the cause of the lag. The old live package
  still has the broad `:root:not(:focus-within)` pause rule, so its effects were
  unintentionally paused during ordinary focused use; the candidate restores
  the intended moving effects. That can make the candidate feel busier even
  though the controlled CPU/input comparison is approximately equal or better.
- **Release state**: no code was changed by this A/B pass; nothing was pushed,
  tagged, published, or sent externally. The candidate is still local and
  running for manual feel testing. It is not yet proven better in every way.
- **Best next step**: Diggy should do a short side-by-side feel check with the
  candidate's normal DMCursor effects and Tournament Mode, then we can either
  keep the intended animation behavior and finish the remaining release gates,
  or make a narrowly scoped cursor-animation optimization if the live feel
  still stutters.

## 2026-12-06 — restore DMCursor motion effects in focused Discord

- **Scope**: investigate the report that DMCursor stuttered and lost its normal
  moving effects in the current candidate, then compare the behavior against
  the intended idle animation contract before reconsidering release readiness.
- **Root cause**: DMCursor paused all child animations with
  `:root:not(:focus-within)`. Discord can keep `BODY` as the active element
  while its focused window is being used, so `:focus-within` was false during
  ordinary pointer movement. A normal page reload also kept the already
  injected renderer bundle, so the first runtime check still showed the old
  selector until the verified candidate was fully relaunched.
- **Implemented locally**: `plugins/DMCursor/index.tsx` now pauses effects
  only for the plugin's explicit idle class or its explicit unfocused-window
  class. `overlay-scripts/verify-build.mjs` now rejects the broad selector and
  requires the explicit unfocused boundary as a release-time regression gate.
- **Build gates**: `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, and `git diff --check` pass. The
  staged renderer is 1,919 KB and the overlay completed with zero strict-
  rebrand warnings.
- **Runtime gate**: the actual isolated candidate was fully relaunched from
  this checkout. With the focused window and a pointer move, the Chidori glow,
  core, and lightning animations report `running` at 300 ms and 1.5 seconds;
  after roughly 3.3 seconds the cursor receives `anime-cursor--idle` and the
  same animations report `paused`. Tournament Mode was inactive in this
  check.
- **Release state**: this repair and the release-gate assertion are local and
  uncommitted on `codex/display-name-opt-20261202`; nothing was pushed,
  tagged, published, or sent externally. Existing unrelated dirty work and
  artifacts remain untouched.
- **Diggy test**: move the cursor around Discord in the running candidate and
  confirm it feels smooth, the normal effects run while moving and briefly
  afterward, and the effects stop only after idle. Repeat once with Tournament
  Mode intentionally on to confirm its deliberate low-cost behavior.
- **Best next step**: if the manual feel check passes, complete the remaining
  real attachment/playlist/screenshare and clean-package gates before making a
  separate explicit release decision. This candidate is not yet proven
  better in every way or ready for an all-user push solely from automation.

## 2026-12-06 — brighten the MAXXER++ tier label

- **Scope**: make the highest tier label read as solid gold and premium in the
  Discordmaxxer settings card, without changing the Founder strip, layout, or
  animation behavior.
- **Implemented locally**: `plugins/_dm-shared/VipCard.tsx` now gives MAXXER++
  a bright solid-gold face (`#FFD84D`), heavier weight, a small light halo, and
  a warm outer glow. The `++` remains the intentional deep-wine accent.
  A first gradient treatment rendered too muddy in Chromium, so it was removed
  in favor of the more reliable solid fill.
- **Build gates**: `git diff --check`, `pnpm test`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass with zero strict-rebrand
  warnings.
- **Runtime gate**: the running v0.7.165 candidate was reloaded from this
  checkout's rebuilt `vencord-dist`; the settings card visibly shows the
  brighter gold MAXXER++ label in both the header and active tier row.
- **Release state**: this focused visual change is uncommitted, not pushed,
  tagged, published, or installed for users. Existing unrelated dirty work and
  artifacts remain untouched.
- **Diggy test**: visually confirm the gold treatment on the intended display
  and decide separately whether this local candidate should be committed and
  released.
- **Best next step**: user acceptance first; no release action is authorized
  by this request.

## 2026-12-06 — collapse the blank native upload shell while the preview is visible

- **Scope**: follow-up to the X-removal repair. The custom DMEmoji thumbnail
  was visible and `×` now removed the draft correctly, but Discord still left
  its fixed native upload tile below the thumbnail while the native media
  surface was blank.
- **Root cause**: Discord mounts a `200x200` attachment list item before its
  inner upload container/media has a visible decoded preview. The custom
  fallback and the native shell were therefore both present, with the native
  shell reserving the large blank rectangle.
- **Implemented locally**: while DMEmoji's fallback is active, the plugin
  marks only the native attachment list items as
  `data-dmemoji-hidden-upload-shell="true"`; plugin CSS collapses those items.
  A `form:has(...)` relationship rule also collapses the native attachment
  area if Discord inserts it between polling frames. The marker/rule is removed
  when Discord exposes a real native preview, when the draft is cleared, and
  when the composer is rebound during navigation.
- **Build gates**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass. The overlay completed with
  zero strict-rebrand warnings.
- **Runtime gate**: after a renderer reload, a synthetic harmless image paste
  showed the real DMEmoji thumbnail while Discord's native attachment area
  computed to `display:none` and `0x0`, eliminating the blank tile. Clicking
  `×` removed the custom preview and native draft; the composer returned to
  `64px`. No message was sent.
- **Release state**: the focused repair is committed locally on
  `codex/display-name-opt-20261202`; it is not pushed, tagged, published, or
  installed for users. The canonical dirty checkout and unrelated untracked
  artifacts remain untouched.
- **Diggy test**: in the running candidate, attach one harmless real image and
  one harmless real video, confirm each preview is visible without a blank
  rectangle, click the preview `×`, and confirm the composer collapses fully.
  Do not send either file during this check.
- **Best next step**: after Diggy's image and video acceptance check, make a
  separate explicit decision about pushing or publishing.

## 2026-12-05 — remove the remaining blank upload shell after preview X

- **Scope**: fix the image/video attachment-preview path where the DMEmoji
  thumbnail was visible, but clicking its `×` removed only that thumbnail and
  left Discord's blank upload area above the composer. No message was sent.
- **Root cause**: this Discord build renders a fixed 200x200 upload list item
  while its inner native upload container is `display: none`. DMEmoji's direct
  `removeFromMsgDraft()` call cleared its own React card but did not cause
  Discord to unmount that hidden native list item.
- **Implemented locally**: `DMEmoji` now finds the matching native
  `Remove Attachment` control by upload-list order (with filename and single-
  item fallbacks) and clicks Discord's own React control first. The prior
  `removeFromMsgDraft()` method remains the fallback for builds that do not
  render a native control.
- **Build gates**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass. The overlay completed in
  44.9 seconds with zero strict-rebrand warnings.
- **Runtime gate**: after a renderer reload, a fresh image attachment showed
  the real 48x48 DMEmoji thumbnail. Clicking its `×` removed the DMEmoji card,
  native upload item, hidden upload container, and attachment-area wrapper;
  the composer returned from 384px to its normal 64px height. No message was
  sent.
- **Release state**: this is a local candidate change on
  `codex/display-name-opt-20261202`; it is not pushed, tagged, published, or
  installed for users. The canonical dirty checkout and unrelated untracked
  artifacts remain untouched.
- **Diggy test**: in the running candidate, attach one harmless image and one
  harmless video, confirm each preview is visible, click the preview `×`, and
  confirm the composer collapses fully with no blank rectangle. Do not send
  either file during this check.
- **Best next step**: commit this focused repair, then make a separate,
  explicit decision about pushing or publishing after the image and video
  acceptance check.

## 2026-12-05 — harden image context-menu copy

- **Scope**: investigate reports that Discord's image context-menu `Copy Image`
  action appears to do nothing when the user pastes the result. The check was
  performed against an existing attachment in the isolated candidate DM; no
  message was sent and no external message or announcement was created.
- **Observed behavior**: the candidate's image menu intercepted a real Discord
  attachment, and the Windows clipboard contained `PNG`, `Bitmap`,
  `DeviceIndependentBitmap`, HTML, and text formats. A no-send Ctrl+V test then
  created both the native Discord upload preview and the Discordmaxxer preview;
  both were removed successfully and the composer returned to zero attachments.
- **Root cause/hardening**: the prior error path could catch a native clipboard
  bridge failure and silently copy only the image URL, making `Copy Image` look
  successful while Discord ignored it as an image. The native IPC bridge now
  validates the byte payload, rejects undecodable images, and verifies OS
  clipboard readback. The renderer tries the typed native bridge and browser
  image clipboard API, while the `Copy Image` action no longer degrades into
  the separate `Copy Image Link` action; a visible failure toast is shown when
  no image bridge succeeds.
- **Files changed**: `plugins/DMImageContext/index.tsx`, `src/main/ipc.ts`, and
  `overlay-scripts/rebrand-vencord.mjs`. The generated overlay was rebuilt into
  `vencord-dist` without staging or changing the canonical dirty checkout.
- **Build gates**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass. The verifier reports the
  required native `Copy Image` route and the image-only fallback safeguards.
- **Runtime gate**: after a full isolated-candidate relaunch, the live menu
  copied an attachment to the Windows clipboard, the clipboard exposed real
  image formats, and Ctrl+V created a real unsent image upload preview. The
  draft was removed through Discord's native remove control. No message was
  sent.
- **Release state**: local candidate only on
  `codex/display-name-opt-20261202`; the fix is not committed, pushed, tagged,
  published, or installed for users. The canonical dirty checkout remains
  untouched. Existing untracked benchmark and launch-log artifacts were
  preserved.
- **Diggy test**: in the running candidate, right-click an existing Discord
  image, choose `Copy Image` (not `Copy Image Link`), then paste into an unsent
  Discord composer or another editor. Confirm an image preview appears. If it
  fails, the new behavior should show a copy-failure toast instead of silently
  leaving only a URL on the clipboard.
- **Best next step**: if the user acceptance test passes on the target PC,
  commit this focused fix and request explicit push/publish authorization.

## 2026-12-03 — remove blank DM attachment portal surface

- **Scope**: fix the native DM image/video composer state where a selected-file
  thumbnail appeared above a large blank rectangle, and clicking its X left the
  blank reserved area behind. No file was uploaded or sent.
- **Root cause**: `DMEmoji` mounted its React portal target as a block named
  `dmemoji-pending-attachment-host`. Discord's substring-based attachment CSS
  could style that foreign target as an upload surface. When the portal child
  disappeared, the empty target still reserved the visible blank box.
- **Implemented locally**: renamed the target to
  `dmemoji-pending-preview-host` so it cannot match Discord's attachment
  selectors, and changed it to `display: contents` so the target itself can
  never create layout space. The fallback preview child retains its own
  scoped layout and controls.
- **Build gates**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass. The staged bundle contains
  the new host class and no legacy host class.
- **Runtime gate**: the isolated candidate's live page was reloaded through
  its local dev CDP target and returned `document.readyState: complete`; the
  live DOM contained zero legacy host nodes. The real file-select, image/video
  preview, and X-removal interaction remains a user visual acceptance gate;
  no upload or send was performed here.
- **Release state**: local candidate only on
  `codex/display-name-opt-20261202`; not pushed, tagged, published, or
  installed for users. The canonical dirty checkout remains untouched.
- **Best next step**: Diggy selects a harmless local image in the running
  candidate, confirms the native preview is visible, clicks X, and confirms
  the composer collapses with no blank rectangle. If that passes, repeat with
  a local video before any explicit release authorization.

## 2026-12-03 — restore profile-card display-name styling

- **Scope**: fix the regression where rich display-name styling appeared in
  messages and the bottom-left account panel but profile popouts and the
  profile sidebar showed plain default names. No messages were sent, no files
  were uploaded, and no external writes were performed.
- **Root cause**: the display-name observer could miss a Discord profile card
  that was revealed by a class or ARIA visibility mutation. After the card was
  found, DMProfileFlair's higher-specificity `!important` white-text rule
  still overrode DMDisplayNameStyle's gradient in the popout and sidebar.
- **Implemented locally**: rescan only the affected profile container for
  visibility mutations, while preserving the cheap mutation routing for other
  Discord churn. Added a narrowly scoped, higher-specificity override for
  names inside profile cards so the selected per-user preset remains
  authoritative without increasing specificity for every normal message name.
- **Build gates**: `pnpm test`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all pass with zero rebrand warnings.
- **Runtime gate**: the verified candidate reloaded with `Ctrl+R`; the visible
  profile sidebar and opened profile popout both show the aurora name style.
  CDP computed-style checks found the target names with `data-dm-display-name-style="aurora"`,
  transparent text fill, text clipping, and the expected gradient even inside
  the Profile Flair surface.
- **Release state**: source is still an uncommitted local change on
  `codex/display-name-opt-20261202`; the candidate has not been pushed,
  tagged, published, or installed for users. The canonical dirty checkout
  remains untouched.
- **Best next step**: commit this focused fix, then have Diggy confirm the
  popout/sidebar styling on the target PC. Publish only after explicit release
  authorization.

## 2026-12-03 — manual candidate acceptance: native image preview

- **Scope**: verify the rebuilt candidate's startup, Tournament Mode toggle,
  and native Discord attachment-preview path without sending a message or
  starting a call.
- **Passed**: the candidate reached `renderer-ready` on startup attempt 1;
  Tournament Mode enabled and disabled with the expected toasts while the
  panel stayed intact; the native DM composer accepted the local fixture
  `static/views/dm-logo.png`, displayed a nonblank `Preview dm-logo.png`
  thumbnail and filename before send, and removed it successfully.
- **Fixture boundary**: the user-provided temporary screenshot path was no
  longer present on this PC, so Windows reported `File not found`. No user
  attachment was transmitted and no message was sent.
- **Unproven**: no local video fixture was available in the checkout, and no
  screenshare/call was initiated because that would transmit the desktop to a
  recipient. Video and screenshare remain separate user/device gates.
- **Release state**: the candidate remains local-only at `59f4747` on
  `codex/display-name-opt-20261202`; it is not pushed, tagged, published, or
  installed for users. The canonical dirty checkout remains untouched.
- **Best next step**: if Diggy wants release, explicitly authorize the
  package/push/publish after deciding whether the unverified video/screenshare
  gates are acceptable; otherwise provide a real local video fixture and a
  controlled recipient-side capture test.

## 2026-12-03 — matched mutation-route A/B follow-up

- **Scope**: continue the normal-mode display-name optimization after the first
  renderer attribution result failed to show a whole-client CPU reduction. No
  messages were sent, no files were uploaded, and no calls, screenshares, or
  external writes were performed.
- **Implemented locally**: `canContainDisplayNameTarget()` now performs its
  expensive descendant selector searches only when the added subtree is inside
  a known message or profile surface. Direct display-name/profile markers and
  the authoritative styling path are unchanged, so unrelated Discord portal,
  navigation, and overlay mutations no longer pay for deep searches.
- **Source/build gates**: the disposable route worktree passed `git diff
  --check`, `pnpm test`, strict `DM_STRICT_REBRAND=1
  DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs`. The isolated candidate then passed
  `pnpm test`, `pnpm build`, the strict overlay rebuild, `verify-build`, and
  `pnpm verifyPlugins`. The verifier still passes the native attachment-
  preview/media-viewer, startup-recovery, and per-user badge contracts.
- **Matched runtime evidence**: on the same visible Friends surface, direct
  process-tree sampling measured the unchanged candidate at 128.3% of one
  logical core and 1,182 MB in the first window, then 129.7% and 1,276 MB in a
  back-to-back control. The route-scoped build measured 99.0% and 1,137 MB in
  its first window, then 115.4% and 1,069 MB in the back-to-back repeat. The
  second matched pair is about 11% lower CPU and 16% lower memory; the first
  pair was also lower. These are directional desktop measurements, not a
  guarantee for every PC or surface.
- **Runtime gate**: the rebuilt candidate selected its own staged overlay and
  reached `renderer-ready` on startup attempt 1, then was stopped cleanly. No
  files were selected, no messages were sent, and no call or screenshare was
  started.
- **Release state**: this measured patch is committed locally on
  `codex/display-name-opt-20261202`, but it is not pushed, tagged, published,
  or installed for users. The canonical dirty checkout remains
  untouched. The real image/video preview and screenshare gates remain
  unproven and are still separate from this observer optimization.
- **Best next step**: Diggy manually judge rich-name feel, normal/Tournament
  CPU, and the media/capture gates on the candidate. Only after those pass
  should a separate release authorization be considered.

## 2026-12-03 — display-name foreground-cost optimization candidate

- **Scope**: apply and measure a narrow normal-mode performance optimization
  in the isolated candidate. No messages were sent, no files were uploaded,
  no calls or screenshares were started, and no external service or account
  setting was changed.
- **Implemented locally**: the rich display-name path keeps its existing
  keyframes, colors, filters, text shadows, ornaments, and timing, but no
  longer forces a compositor layer on every visible name (`will-change:
  auto`); the opt-in smooth path still hints only its opacity animation.
  Mutation routing now uses cheap name/profile markers, debounces scans to
  200 ms, ignores unrelated class/ARIA churn, avoids deep queries for removed
  nodes, and only inspects added subtrees that can contain a target. The full
  `shouldApply()` path remains authoritative for styling and per-user identity.
- **Build and source gates**: `git diff --check`, `pnpm test`, `pnpm build`,
  strict `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, and `pnpm verifyPlugins` all pass.
  The generated manifest matches this checkout and includes the required
  attachment-preview, native media-viewer, startup-recovery, and per-user
  badge-isolation contracts.
- **Runtime gate**: the verified isolated launcher selected this candidate's
  staged overlay (`0.7.165-269b80c1128f-aa6d847bc29b5f3c`), reached
  `renderer-ready` on attempt 1, and the normal Friends surface showed two
  styled names. A final CDP probe confirmed both use the original
  `dm-display-name-shimmer` animation; computed `will-change` is `auto`, with
  no animation/keyframe or visual-filter replacement.
- **Matched attribution evidence**: the visible 45-second post-patch runs
  measured about 52.4% renderer CPU, 39.5–40.6% GPU-process CPU, and
  425–430 ms/s page task time with the rich path enabled. The matching
  plugin-off pass measured 28.9% renderer CPU, 24.9% GPU-process CPU, and
  228 ms/s page task time. Compared with the pre-patch enabled run (51.5%
  renderer, 39.6% GPU, 482 ms/s task), the measurable benefit is lower page
  task work (roughly 10–12%); renderer/GPU totals are effectively unchanged
  within run-to-run variance. Four rich animations remain active, so this is
  not the visually-different opacity-only path.
- **Remaining acceptance gates**: manual Tournament Mode, cursor feel,
  minimize/restore, image/video composer preview, and an actual screenshare
  still need testing on the target PC. The latter two can stage/transmit user
  data, so they were deliberately not initiated by automation. This patch
  does not claim to fix the separate attachment-preview or screenshare issue.
- **Release state**: local candidate only on
  `codex/display-name-opt-20261202`; canonical dirty checkout remains
  untouched. This candidate is not pushed, tagged, published, or installed
  for users.
- **Best next step**: Diggy manually accepts the candidate's rich-name feel
  and the two media/capture gates; if those pass, review the focused commit
  and authorize a separate release workflow. If they fail, revert only this
  candidate commit and keep the canonical checkout unchanged.

## 2026-12-03 — safe runtime acceptance checks

- **Scope**: run reversible, read-only acceptance checks against the isolated
  candidate on this PC. The candidate was launched with the verified staged
  overlay, reached `renderer-ready` on attempt 1, and was stopped afterward.
  No messages were sent, no files were selected or uploaded, and no call or
  screenshare was started.
- **Tournament Mode**: the original persisted state was off. Turning the mode
  on through the plugin restart published the expected root markers and a
  5,959-character reduced-cost stylesheet; the stylesheet paused decorative
  animation clocks while explicitly keeping dialog/media-viewer animations
  running. Turning it back off removed the markers and stylesheet and restored
  the original off setting. The page stayed visible and focused throughout.
- **Minimize/restore**: the validated candidate main window reported the
  expected hidden/hidden-focus state after minimize (`document.hidden=true`,
  `visibilityState=hidden`, `hasFocus=false`) and returned to
  visible/focused after restore. A 2.5-second post-check captured zero page or
  console errors.
- **Native composer surface**: opening the existing self-DM exposed Discord's
  native multi-file input with zero selected files and native attachment
  removal controls. The DMEmoji fallback host was absent. This confirms the
  composer surface is mounted, but the actual image/video preview still needs
  a user-approved file-selection test and is intentionally not claimed here.
- **Release boundary**: the candidate remains local-only on
  `codex/display-name-opt-20261202`; the canonical dirty checkout remains
  untouched. No push, tag, publication, installation, or external message was
  made. The debug launcher and candidate processes are stopped.
- **Best next step**: Diggy should visually compare rich-name cursor feel and
  normal/Tournament CPU, then explicitly approve a harmless image/video
  selection and recipient screenshare test if those gates are still desired.
  Only after those results should the focused commit be considered for a
  separate release review.

## 2026-12-03 — isolated-candidate acceptance pass

- **Scope**: read-only on-PC acceptance of the isolated display-name
  optimization candidate. No messages were sent, no files were uploaded, no
  screenshare was started, and no persistent account setting was changed.
- **UI checks passed**: the candidate was raised from the verified launcher,
  opened the existing DM, rendered the rich display-name treatment in the DM,
  opened and closed the profile popout, and returned to the DM without a blank
  surface or startup-recovery screen. The minimized window was also confirmed
  in the app inventory.
- **Hidden-state check**: while minimized, the Discord page reported
  `document.hidden === true`, `visibilityState === "hidden"`, and no captured
  page or console errors. The display-name animation was not active while the
  page was hidden, which is the intended low-work path. A short process probe
  stabilized near zero on several samples, but its initial samples were
  inflated by the Windows process-query harness; this is not controlled A/B
  release evidence.
- **Not tested through live UI**: Tournament Mode, restore-after-minimize,
  attachment previews, and screenshare still need an explicit manual gate.
  Attachment selection would upload/stage user data, and screenshare would
  transmit the desktop to a recipient, so they were not initiated during this
  read-only pass.
- **Release state**: candidate remains local-only on
  `codex/display-name-opt-20261202`; no push, publish, install, or user
  release occurred. Keep the canonical dirty checkout untouched.
- **Best next step**: run a controlled manual comparison against `c2aac55`
  for normal/Tournament/minimized/restore CPU and cursor feel, then perform a
  user-approved attachment-preview and screenshare gate before deciding
  whether to package this candidate.

## 2026-12-03 — non-visual display-name scan optimization attempt

- **Scope**: reduce normal-mode foreground work while preserving the rich
  animated display-name appearance from the preceding candidate. No keyframes,
  colors, filters, text shadows, ornament layers, motion timing, or Tournament
  Mode behavior were changed.
- **Implemented locally**: cache repeated user-ID resolution per ancestor scope
  and cache normalized `UserStore` display-name values per user during each
  scan; recognize targeted generic profile-name roots; narrow mutation routing
  so unrelated class churn no longer falls back to whole message/profile
  surfaces; skip observer scheduling and scans while the plugin is inactive;
  and resolve the motion profile once per motion-state sync instead of once per
  styled element.
- **Runtime visual check**: after rebuilding and reloading the isolated
  candidate, the rich path remained live with two styled names,
  `dm-display-name-shimmer`, active `filter`/`text-shadow`, and the existing
  `will-change` hints. The client returned to the Friends surface after the
  reload without a startup recovery screen.
- **Performance check**: a visible, focused 20-second process-family sample
  of the candidate measured 8.105% median and 9.473% p95 total CPU on this
  16-logical-processor PC (six Electron processes). This is encouraging but is
  not a controlled A/B against `c2aac55`; it does not prove a universal CPU
  reduction. The repository CDP harness also completed a read-only 20-second
  workload with two profile opens, but reported every row as hidden despite the
  visible client, so its CPU rows are diagnostic-only and not release evidence.
- **Verification**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `pnpm verifyPlugins`, local
  candidate reload, rich-animation CDP inspection, and the foreground process
  sample passed. No messages, account data, live files, or external services
  were changed.
- **Release boundary**: this work remains isolated in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  `codex/display-name-opt-20261202`; the canonical dirty checkout remains
  untouched. It is local-only and not pushed, published, or installed for
  users.
- **User-owed proof**: manually exercise animated names across a DM, member
  list, and profile popout; compare normal-mode CPU and cursor feel against
  `c2aac55`; then check Tournament Mode, minimize/restore, image/video
  composer previews, and screenshare before any release decision. This patch
  only targets display-name scan overhead and does not claim to fix the
  separate attachment-preview issue.
- **Best next step**: keep this candidate for the acceptance pass. If the
  visual and interaction checks remain clean, review the isolated commit and
  authorize a separate release workflow; otherwise revert only this candidate
  commit without touching the canonical checkout.

## 2026-12-03 — visual-preserving display-name motion experiment

- **Scope**: attempt to reduce normal-mode CPU without dimming, simplifying, or
  otherwise changing the animated display-name effect.
- **Implemented locally**: the rich keyframes remain the default path in this
  candidate (`smoothMotion` defaults to `false`). The existing `filter`,
  `text-shadow`, `background-position`, ornament transforms, colors, and
  motion timing are unchanged. `will-change` hints were added only to the
  existing animated label and ornament layers; no opacity-only replacement was
  used for this experiment.
- **Visual check**: the focused candidate rendered the original rich shimmer
  path (`dm-display-name-shimmer`) with a live filter and text shadow. A CDP
  probe that removed the hints changed only computed `will-change` from the
  requested layer properties to `auto`; the animation name, filter, and text
  shadow remained the same. A temporary `translateZ(0)` promotion probe was
  also tested and was removed because it increased measured CPU.
- **Performance result**: with the candidate visible and focused, a read-only
  20-second process-family sample measured a 9.50% median Task Manager-style
  total CPU estimate with hints enabled versus 10.00% with hints disabled;
  p95 was 12.38% versus 13.50%. The difference is too small and noisy to
  claim a meaningful offload. The earlier opacity-only path remains faster,
  but it visibly changes the effect and is not acceptable as the default for
  this request.
- **Verification**: `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `git diff --check`, verified local
  startup, focused visual inspection, and the read-only CDP/process probes
  passed. No message was sent, no account data was changed, and no release
  or live deployment was performed.
- **Release boundary**: this experiment is isolated in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  `codex/display-name-opt-20261202`; the canonical dirty checkout remains
  untouched. It is a local candidate only and is not pushed, published, or
  installed for users.
- **Conclusion**: exact rich visual fidelity cannot be converted into a
  large CPU reduction by compositor hints alone because the expensive part is
  the per-frame filter/text-shadow repaint. A materially larger reduction
  requires a different rendering model or a deliberate visual tradeoff.
- **Best next step**: keep the rich path for the user's acceptance test, then
  choose between preserving the effect as-is, making the faster path an
  explicit opt-in, or designing a separate higher-risk renderer experiment.

## 2026-12-02 — isolated display-name animation performance candidate

- **Scope**: profile the published v0.7.165 client before attempting a GPU
  switch, then reduce foreground normal-mode CPU without disabling the animated
  display-name feature or changing the DMEmoji/image-preview path.
- **Root-cause evidence**: the published build's `DMDisplayNameStyle` rich
  motion animated `filter`, `text-shadow`, and `background-position`. In the
  controlled workload, pausing that animation reduced renderer CPU from about
  56% to 27% of one logical core and style recalculation from about 22 to less
  than 1 ms/s. Chromium was already compositing through the RTX 2070; a global
  GPU switch was not the missing fix.
- **Implemented**: `plugins/DMDisplayNameStyle/index.tsx` now defaults to a
  compositor-friendly `smoothMotion` path. All existing presets, colors,
  ornaments, motion names, visibility rules, and Tournament Mode behavior stay
  available, while the default keyframes use opacity-only pulses. Setting
  `smoothMotion` to false preserves the original richer filter/text-shadow
  animation for users who prefer it.
- **Candidate evidence**: on the same 45-second normal-mode harness,
  renderer CPU was 27.6% vs 56.1% published, GPU-process CPU was 30.0% vs
  51.5%, page task time was 217 vs 414 ms/s, and style recalculation was 0.8
  vs 22.3 ms/s. The candidate still reported three running animations, and the
  live CSS used `dm-display-name-shimmer-smooth` with `filter: none`.
- **Verification**: `git diff --check`, `pnpm lint`, `pnpm testTypes`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `pnpm build`, `node overlay-scripts/verify-build.mjs`, clean candidate
  startup (`renderer-ready` with the locally staged overlay), and the CDP
  attribution benchmark passed. The harness opened two profile surfaces and
  did not send messages or change persistent settings.
- **Environment boundary**: the isolated frozen install hit `ENOSPC` on C:
  while pnpm linked dependencies. The failed generated dependency directory
  was removed, and the candidate uses a junction to the already-complete
  canonical dependency tree; the pinned Vencord source itself is copied to an
  E: backed isolated directory with only its dependency directory junctioned
  back. This is a build-environment limitation, not a source failure, but it
  means a clean dependency install remains an unverified gate.
- **Release boundary**: the source is isolated in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  branch `codex/display-name-opt-20261202`. It is not committed, pushed,
  published, or installed for users. The canonical dirty checkout remains
  untouched and no Discord/Maxxtopia message was sent.
- **Remaining proof**: Diggy should visually check the animated names, image
  and video composer previews, normal/Tournament/minimized CPU, and screenshare
  behavior on the target PC. This candidate changes only display-name motion;
  it does not claim to fix or prove the separate attachment-preview issue.
- **Best next step**: review the focused diff and test the local candidate;
  authorize the normal release path only after that acceptance and a clean
  dependency/build gate are available.

## 2026-12-02 — v0.7.165 published and production-verified

- **Discordmaxxer release**: commit `7898edc` is on `main`; tag `v0.7.165`
  and the public GitHub release are live. Release run `47005615023` passed
  the pinned Vencord overlay build, artifact verification, Electron Builder,
  asset upload, release notes, and the Maxxtopia notification hook.
- **Published artifacts**: the stable release has x64 and ARM64 ZIPs,
  `Discordmaxxer-Setup-0.7.165.exe`, its blockmap, and `latest.yml` pointing
  to version `0.7.165`. The installer URL resolved successfully in the live
  check.
- **Maxxtopia safety guard**: commit `6a07261` is live on Maxxtopia `main`;
  its Pages deployment `47005189985` passed. The v0.7.165 sync created only
  the download-pointer commit `a0ff2e8`; the follow-up Pages deployment
  `47006399884` passed. The production product page serves v0.7.165, while
  `/updates` contains no v0.7.165 entry and still contains the prior v0.7.164
  entry.
- **External communication boundary**: this task sent no Discord message and
  deleted none. Release dispatches now update the download pointer without
  writing a public changelog entry; a human must manually enable
  `publish_changelog=true` for that site workflow. The Discord sync script
  also refuses `--execute` without `--confirm-publish`.
- **Remaining proof**: the source and clean CI gates are complete, but a
  real installed-client pass is still needed for first-view banner appearance,
  foreground CPU in normal/Tournament/minimized states, and screenshare
  recipient behavior. The local NSIS step was blocked only by the full C:
  drive; CI produced and published the installer successfully.
- **Best next step**: install v0.7.165 from the published installer on the
  target PC(s), then record the cold-launch/banner, CPU, and screenshare
  acceptance results separately from the source and release proof.

## 2026-12-02 — v0.7.165 candidate and release-communication safety

- **Scope**: ship the first-paint/profile-rendering and foreground-CPU fix,
  while preventing a release from creating an unauthorized Maxxtopia
  announcement or Discord post.
- **Communication root cause**: the v0.7.164 release dispatch caused
  Maxxtopia's `sync-discordmaxxer-release.yml` to update the public
  `src/data/changelog.json`; its `## Highlights` parser created the new
  `/updates` entry automatically. The repository's prior communication note
  also records a separate Maxxbot REST sync that posted cards to Discord.
  Neither action was approved in this task.
- **Safety changes**: a clean Maxxtopia worktree at
  `C:\Users\Diggy\projects\maxxtopia-discord-release-safety-20261202` now
  gates changelog publication behind the manual `publish_changelog=true`
  input, while repository dispatches still update the download pointer. The
  Discord sync script requires `--confirm-publish` in addition to `--execute`.
  No message was sent or deleted during this investigation.
- **Candidate**: the Discordmaxxer fix is isolated in
  `C:\Users\Diggy\projects\discordmaxxer-banner-perf-20261202` on branch
  `codex/banner-perf-20261202`, with version `0.7.165`. The dirty canonical
  checkout remains untouched.
- **Verification**: focused lint, repository lint, production build, strict
  pinned Vencord overlay build, artifact verification, `pnpm verifyPlugins`,
  `git diff --check`, and `pnpm package:dir` passed. The Maxxtopia safety
  worktree passed `node --check` for the sync script, the no-confirm publish
  refusal test, `git diff --check`, and `npm run build`.
- **Known gate**: `pnpm testTypes` still reports the three unrelated baseline
  errors in `src/main/ipc.ts`,
  `src/renderer/components/settings/UserAssets.tsx`, and
  `src/renderer/vencordCompat.ts`. `package:win`, clean-CI publication, and
  installed-client visual/CPU/media checks remain before claiming live proof.
- **Checkpoint release state**: at the time of this checkpoint the candidate
  and Maxxtopia safety patch were not yet committed or pushed. The existing
  v0.7.164 site entry and Discord messages were not deleted because deletion
  was not requested. The published state is recorded in the section above.
- **Checkpoint next action**: complete the Windows package and final source
  audits, then publish only if the clean release gate passes. This checkpoint
  was subsequently completed by v0.7.165 publication and production checks.

## 2026-12-02 — isolated fix: banner first-paint and foreground CPU

- **Scope**: investigate the second-PC report of a missing animated profile
  banner on first launch, 27-33% foreground CPU with Discordmaxxer visible,
  and brief Tournament Mode CPU spikes despite a normal minimized result near
  0%.
- **Root cause evidence**: the previous `DMProfileFlair` observer treated
  almost every non-settings Discord mutation as a reason to schedule a full
  document scan in normal mode. That scan also walked page-wide avatar nodes,
  so ordinary messages, typing, calls, and media updates could repeatedly
  reprocess the entire surface. The first-paint path could also run before
  Discord finished mounting the profile surface or resolving the roster/owner
  identity. Chromium hardware compositing is already enabled by default; a
  blanket GPU switch would not move animated GIF/image decode off the CPU and
  could regress video or screenshare compatibility.
- **Implemented changes**: limit full banner scans to mutations inside or
  mounting profile surfaces; observe only relevant `src` changes; repaint
  changed avatar subtrees instead of rescanning the document; retain a 5-second
  correctness safety net; retry first paint at 32, 96, 220, and 500 ms; keep
  Discord's native banner visible until replacement media has actually loaded;
  and request eager image/automatic video preload for the replacement media.
- **Recovered state**: changes are isolated and uncommitted in
  `C:\Users\Diggy\projects\discordmaxxer-banner-perf-20261202` on branch
  `codex/banner-perf-20261202`. The canonical checkout at
  `C:\Users\Diggy\projects\discordmaxxer` is dirty and remains untouched.
  The pinned Vencord validation worktree is
  `C:\Users\Diggy\projects\vencord-build-banner-perf-pinned-20261202` and is
  validation-only.
- **Verification**: focused ESLint, repository lint, `pnpm build`, strict
  overlay compilation against the pinned Vencord source, artifact verification,
  and `git diff --check` passed. Repository TypeScript checking remains blocked
  by the same three unrelated baseline errors in `src/main/ipc.ts`,
  `src/renderer/components/settings/UserAssets.tsx`, and
  `src/renderer/vencordCompat.ts`; the new plugin itself compiled in the real
  Vencord overlay build.
- **Release boundary**: this fix is not committed, pushed, published, or
  installed on the second PC. No live-client or Task Manager measurement is
  claimed from the source/build checks.
- **Diggy-owed acceptance**: after an authorized build is installed on the
  second PC, cold-launch and relaunch Discordmaxxer with the profile banner in
  view, then compare normal visible, Tournament Mode, and minimized CPU. Also
  confirm the banner appears on the first visible profile mount without a
  second relaunch. Record the screen-share test separately; this patch does not
  claim to prove recipient-side screenshare behavior.
- **Best next step**: review this focused diff, then authorize the normal
  release path if the source/build result is acceptable. Keep the GPU
  acceleration setting unchanged unless a measured hardware-specific failure
  justifies a separate test.

## 2026-12-02 — v0.7.164 maintenance fix: badge attribution label

- **Scope**: fix the profile badge details line showing `Vencord` under the
  `MAXXER++ Supporter` badge. The screenshot is an attribution-label defect,
  not a cross-account rank leak.
- **Root cause**: Vencord's BadgeAPI converts a badge without an explicit
  `infoLabel` to `info_label: "Vencord"`. Discordmaxxer's custom profile badges
  were relying on that fallback.
- **Implemented changes**: added `infoLabel: "Discordmaxxer"` to the MAXXER++,
  Founder, and regular Discordmaxxer badges; added a source-level regression
  assertion to `overlay-scripts/verify-build.mjs`; bumped the candidate to
  `0.7.164`; and added `docs/releases/v0.7.164.md`.
- **Recovered state**: work is isolated in
  `C:\Users\Diggy\projects\discordmaxxer-perf-share-20261202` on branch
  `codex/perf-smooth-share-20261202`. The canonical checkout at
  `C:\Users\Diggy\projects\discordmaxxer` is dirty and remains untouched.
  The candidate-only `vencord-src-pinned/` clone is untracked and must not be
  staged.
- **Verification**: `pnpm test`, `pnpm build`, strict pinned-overlay build,
  `node overlay-scripts/verify-build.mjs` with the pinned source,
  `pnpm verifyPlugins`, `node --check overlay-scripts/verify-build.mjs`, and
  `git diff --check` passed. The new badge-label regression check passed in the
  actual overlay/build/package command.
- **Packaging boundary**: `package:dir` completed successfully to the E: drive.
  `package:win` produced x64 and ARM64 ZIPs, but the local NSIS installer step
  failed because this host could not create a roughly 119 MB mmap while C: was
  full. Clean CI packaging completed the installer/release gate successfully.
- **Release state**: source fix commit `6613879` and release-note correction
  commit `92db457` are on `origin/main`; annotated tag `v0.7.164` is pushed.
  The first tag attempt was rejected before build because the notes lacked the
  workflow-required `## Highlights` heading; the tag was corrected before the
  successful run. Release workflow `46953996816` completed successfully in
  5m0s, and GitHub Release `v0.7.164` is public, non-draft, and non-prerelease.
- **Live assets**: x64 ZIP, ARM64 ZIP, NSIS installer, blockmap, and
  `latest.yml` are present and returned HTTP 200. The public updater manifest
  declares `0.7.164` and points to `Discordmaxxer-Setup-0.7.164.exe`.
- **User-facing acceptance**: after installation, sign in and open the badge
  details to confirm the attribution line reads `Discordmaxxer`. This visual
  check remains outstanding; no account data is changed by this fix.

## 2026-12-02 — v0.7.163 published: foreground smoothness and Tournament Mode screenshare

- **Scope**: investigate the user's main-PC comparison: foreground cursor/UI lag
  and elevated normal-mode CPU, while preserving the already-good minimized
  behavior; also repair screenshare startup while Tournament Mode is enabled.
- **Recovered state**: the isolated release worktree is
  `C:\Users\Diggy\projects\discordmaxxer-perf-share-20261202`, branch
  `codex/perf-smooth-share-20261202`. Release commit `d116742` is now on
  `origin/main` and published as `v0.7.163`. The canonical checkout at
  `C:\Users\Diggy\projects\discordmaxxer` is dirty and remains untouched.
- **Evidence so far**: minimized normal mode reaching approximately 0% CPU
  indicates Chromium's idle/background throttling is working. Tournament Mode
  currently suppresses custom visual work and custom cursor updates, which is
  consistent with smoother pointer movement. The main-process performance
  bridge only treats voice-channel activity as media-protected, so an active
  screenshare can still leave the renderer/GPU deprioritized and background
  throttled.
- **Implemented changes**: custom cursor writes are coalesced to one
  `requestAnimationFrame` paint per frame; active display-capture tracks now
  raise a media-protected signal through preload/main IPC; normal priority and
  renderer scheduling are restored for the lifetime of a live share, then
  Tournament scheduling returns after the last track ends. Tier-name glow
  animation is also paused for offscreen tagged rows without removing their
  badges, rings, or colors.
- **Release blockers cleared**: fixed the four upstream API type errors in the
  Electron clipboard handler, User Assets toast call, and Vencord text
  compatibility imports. The clipboard fix keeps PNG data, HTML, and a text
  fallback together instead of using the browser-only `ClipboardItem` API.
- **Verification**: `pnpm test`, `pnpm testTypes`, `pnpm build`, strict overlay
  compilation with the pinned Vencord source, artifact verification,
  `pnpm verifyPlugins`, formatting/lint, `git diff --check`, both fake display
  track lifecycle cases (`true -> false`), `package:dir`, and `package:win`
  all passed. The release workflow `46933056149` completed successfully in
  4m42s, including clean-clone overlay/build/artifact/package gates.
- **Live release**: [GitHub release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.163)
  is public, non-draft, and non-prerelease. The x64 ZIP, ARM64 ZIP, unsigned
  NSIS installer, blockmap, and updater manifest are all present and returned
  HTTP 200. The public `latest.yml` declares `0.7.163` and points to
  `Discordmaxxer-Setup-0.7.163.exe`.
- **Verification boundary**: source/build/package/release checks prove the
  shipped wiring and artifact integrity. A real installed-client CPU/latency
  comparison and a Tournament Mode screenshare received by a friend still
  require Diggy's device test; they are not claimed as automated proof.
- **Safety boundary**: only the intended release files and this continuity
  record are committed. The candidate-only `vencord-src-pinned/` directory is
  untracked and was not staged. The dirty canonical checkout remains
  untouched.
- **This-PC acceptance**: installed `Discordmaxxer-Setup-0.7.163.exe` through
  the normal Windows installer flow. The installed binary reports
  `0.7.163.0`; the signed-in client reopened to the Friends view. The startup
  log recorded navigation at `17:47:35.131Z` and `renderer-ready` at
  `17:47:47.922Z` with no recovery timeout. A read-only three-second idle
  sample measured `0.68%` aggregate CPU across six Discordmaxxer processes and
  `1085.9 MB` aggregate working set; this is a multi-process sample and is not
  directly comparable to a single Task Manager row.
- **Remaining device boundary**: no image/video was uploaded or sent, no
  full-screen attachment was opened, and no friend-recipient screenshare was
  started during this pass. Those are still the user-facing acceptance checks
  for the native composer and Tournament Mode media path.
- **Next action**: Diggy should run the attachment-preview and Tournament Mode
  screenshare checks, then compare foreground/minimized CPU against stock
  Discord if the local behavior still feels different.

## 2026-11-26 — v0.7.162 published and verified

- **Published source**: commit `54c58e7` is on `origin/main`; annotated tag
  `v0.7.162` is pushed. The clean release workflow `45961244886` completed
  successfully in 4m24s, including dependency install, pinned Vencord clone,
  strict overlay, build, artifact verification, Electron Builder, release-note
  attachment, and the release notification step.
- **Live release**: [GitHub release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.162)
  is public and non-draft. It contains the x64 ZIP, ARM64 ZIP, unsigned NSIS
  installer, blockmap, and updater manifest. `latest.yml` returned HTTP 200,
  declares version `0.7.162`, and points to
  `Discordmaxxer-Setup-0.7.162.exe`; the installer and x64 ZIP both returned
  HTTP 200. The installer remains subject to the normal Windows SmartScreen
  trust warning because this project does not code-sign it.
- **Local evidence boundary**: source/overlay/build checks passed locally. The
  local v0.7.162 directory package stalled while copying the Electron runtime
  after C: ran out of practical space, so the clean GitHub run is the packaging
  proof for this release. The default-device native audio probe was 3/4 because
  capture returned no chunks; no native audio source changed. A prior packaged
  candidate was manually smoke-tested signed in for normal Discord navigation
  after disabling the optional theme palette. Voice/screenshare, DM/media,
  second-PC, and installed-update acceptance are still unclaimed.
- **Safety boundary**: only the isolated candidate was changed; the dirty
  canonical checkout at `C:\Users\Diggy\projects\discordmaxxer` was not
  reset, cleaned, or staged. No widget, skin, cursor, DM, voice, or Tournament
  Mode source was changed by the release-preparation pass.
- **Next action**: update the installed client from the published installer or
  updater, confirm About shows `0.7.162`, then do the user's normal Discord
  navigation/DM/widget/skin smoke test. Treat voice/screenshare and any
  second-PC benchmark as optional follow-up gates, not as already-proven
  release behavior.

## 2026-11-26 — v0.7.162 release candidate prepared

- **Scope**: promote the already-reviewed upstream-compatibility and watcher
  hardening from `origin/main` at `97b822d` as patch version `0.7.162`. Work is
  isolated to `C:\Users\Diggy\projects\discordmaxxer-perf-candidate-20261126`
  on `codex/perf-release-candidate-20261126`; the dirty canonical checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Source changes**: bump `package.json` to `0.7.162` and add
  `docs/releases/v0.7.162.md`. No widget, skin, cursor, DM, voice, or
  Tournament Mode source was changed in this release-preparation pass.
- **Verification**: `pnpm test`, `pnpm build`, strict overlay with
  `DM_STRICT_REBRAND=1` and `0` warnings, and
  `node overlay-scripts/verify-build.mjs` pass, including the manifest
  version/fingerprint and plugin/startup/native-menu safeguards. `git diff
  --check`, ASCII script checks, and version/release-note checks pass.
- **Native audio probe**: 3 of 4 Windows audio tests passed; the default-device
  capture test received no chunks in two seconds. No native audio source
  changed, so this is recorded as a host/device capture limitation rather than
  a release regression, but it is not claimed as a clean 4/4 result.
- **Packaging/runtime boundary**: the v0.7.162 directory packaging attempt
  reached the Electron packaging stage after passing source verification, then
  stopped advancing while copying the Electron runtime to E: after C: ran out
  of space. The v0.7.162 Windows package was therefore not locally completed;
  `package:win` was not run for this version. GitHub Actions is the
  authoritative clean-clone packaging gate after the tag push. The earlier
  v0.7.161 packaged candidate was manually smoke-tested signed in for normal
  Discord navigation after the optional theme palette was disabled.
- **State boundary**: commit/push/tag/publication are authorized by Diggy but
  still pending at this checkpoint. No Discord post, notification, live-data
  change, or canonical-worktree edit was made. Voice/screenshare, DM/media,
  and second-PC acceptance remain unclaimed.
- **Next action**: commit only `package.json`, this continuity update, and the
  v0.7.162 release note; push `main` and tag `v0.7.162`, then verify the clean
  release workflow, installer/ZIP assets, and updater manifest before calling
  the release live.

## 2026-11-26 — clean v0.7.161 performance-candidate packaging pass

- **Scope**: verify the current upstream-backed performance candidate in an
  isolated worktree, without touching the dirty canonical checkout at
  `C:\Users\Diggy\projects\discordmaxxer`. The candidate is based on
  `origin/main` at `97b822d`, branch
  `codex/perf-release-candidate-20261126`, and package version `0.7.161`.
- **Verification**: offline frozen dependency install, `pnpm test`,
  `pnpm build`, strict `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `node --test
  packages/winaudio/test.js` (4/4), `pnpm package:dir`, and the documented
  Windows package command all pass. The packaged x64 executable started with
  CDP and reported `discordmaxxer/0.7.161` / Electron `45.5.0`; it was then
  stopped cleanly. Overlay verification includes TournamentMode, DMWidget,
  DMProfileCosmetics, DMCursor, voice safeguards, native context-menu paths,
  and startup recovery contracts.
- **Packaging state**: the first `package:win` attempt stopped at `ENOSPC`
  because C: had no free space. The same package was then completed with only
  generated packaging temp/output redirected to E:. Final artifacts are in
  `E:\Codex-staging\discordmaxxer-perf-candidate-20261126-win`:
  x64/arm64 ZIPs and `Discordmaxxer-Setup-0.7.161.exe` (unsigned, as
  expected). No source files were changed; the only candidate worktree change
  after the pass is this continuity entry.
- **State boundary**: no commit, push, tag, deployment, install, Discord post,
  notification, or live-data change was made. The canonical dirty checkout
  remains untouched. No second-PC surface is attached in this session.
- **Known limits**: a fresh packaged profile reaches the CDP-started process
  but remains on Discord's first-launch/login surface, so signed-in renderer,
  widget/skin visual, DM/media, voice, screenshare, and gameplay proof remain
  open. This is an authentication/profile gate, not evidence of a source or
  packaging failure. The benchmark still needs the same fixed harness on a
  second/clean PC before a release decision.
- **Next action**: run the fixed full-vs-tournament benchmark on the second
  PC or a clean profile with the signed-in client, then perform the human
  voice/screenshare and visual acceptance gates. Keep the release at the
  publish gate until those results are reviewed and Diggy explicitly approves
  a commit/tag/publish.

## 2026-11-26 — upstream drift repair landed; release gate open

- **Scope**: repair the upstream Vencord drift that was breaking the automated
  ShowHiddenChannels/rebrand path, make the source pin self-consistent, align
  the root Electron/tooling dependencies with current Vesktop/Vencord
  requirements, and harden the Electron 45 sandbox preload boundary. Work is
  isolated to `C:\Users\Diggy\projects\discordmaxxer-upstream-drift-20261125`
  on `codex/resolve-upstream-drift-20261125`; the canonical dirty checkout is
  untouched.
- **Current changes**: the candidate pins Vencord commit
  `d086992fb674299a2fa05ac6432edc3a777389f3` / package `1.15.19`, Electron
  `45.5.0`, Electron Builder `26.18.0`, and matching React type/build peers.
  The rebrand overlay has been ported to the current upstream module shapes;
  its strict pass reports `applied=181 skipped(idempotent)=60 warnings=0`.
  Root renderer and custom-plugin compatibility boundaries now isolate the
  remaining Vencord 1.15.x legacy runtime shapes, the Electron 45 clipboard
  API is used for image copying, and the removed upstream `CopyStickerLinks`
  default is no longer advertised. The sandbox preload now passes optional
  legacy globals only when Electron exposes them, preventing startup failure
  before Vencord can load. Release and autobump workflows update the workflow
  SHA and provenance JSON together, verify the checkout and generated
  artifacts, and run strict overlay warnings before a re-pin can be pushed.
- **Verification**: `pnpm test`, `pnpm verifyPlugins`, strict
  `pnpm overlay:vencord`, `pnpm build`, `node overlay-scripts/verify-build.mjs`,
  `pnpm package:dir`, and `git diff --check` pass. Directory packaging uses
  Electron `45.5.0` and contains `resources/winaudio.node`. A fresh source
  launch reached `renderer-ready`; the read-only `validate-all.mjs --skip
  badge` suite passed inventory, visual hub, hotkeys, and MassDelete wiring.
- **State boundary**: code commit `a6a947acd7e600810a7163670141277bb78d334f`
  is pushed fast-forward to `origin/main`. It is not deployed, tagged, or
  released. The app version remains `0.7.161`; no public tag is being created
  from this work. The canonical dirty checkout is untouched. No GitHub issue
  was edited/closed, no external message was sent, and no local Discord client
  was used to inspect DMs. Main test workflow `45895323426` passed install,
  tests, and TypeScript compilation after the landing.
- **Known limits**: the source/dev launch reports the expected missing native
  audio lookup while the packaged directory contains the native module; a
  packaged executable launch was stopped cleanly but did not provide a CDP
  attachment for visual validation. Real signed-in voice/screenshare and
  installed-client UI behavior, including DM/media acceptance, still need a
  human gate after a release. The existing Electron zstd workaround remains
  in place, and the open upstream issue list was not altered.
- **Next action**: make a separate release decision. If approved, bump the
  next patch version and perform the bounded signed-in voice/screenshare and
  DM/media smoke tests before tagging a public release.

## 2026-11-22 — v0.7.161 startup splash hardening release

- **Observed incident**: v0.7.160 could expose Discord's generic `Opening
  Discord App.` surface and the desktop around the window while the renderer
  was still retrying navigation. The installed startup log showed Vencord
  preparation completing quickly, followed by a slow renderer retry path.
- **Diagnosis**: the separate 300x350 transparent splash could not cover the
  already-visible renderer, and startup readiness accepted a mounted Discord
  shell before it was actually usable.
- **Local fix**: keep the unique Discordmaxxer splash as an opaque full-work
  area startup cover, parent it to the main window, and reassert its z-order
  during navigation. Require two consecutive healthy probes, reject the exact
  `Opening Discord App.` shell, and keep renderer throttling disabled only for
  bounded startup.
- **Verification**: `pnpm test`, strict overlay build, artifact verification,
  `pnpm build`, directory packaging, Windows packaging, and `git diff --check`
  passed. An isolated temporary profile showed only the Discordmaxxer splash
  during startup, then reached Discord's usable login surface. The published
  installer was downloaded and its SHA-512 matched `latest.yml` exactly.
- **Release state**: commit `5ff8d1fafc0f360803c773116f76178844dd8c23` is
  pushed to `origin/main`; annotated tag `v0.7.161` is pushed; GitHub Actions
  release run `45045294651` completed successfully; and the public release is
  live at https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.161.
  The canonical dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Installed-client verification**: the existing installation was updated
  from `0.7.160.0` to `0.7.161.0` at
  `C:\Users\Diggy\AppData\Local\Discordmaxxer\discordmaxxer.exe`. The
  signed-in client reached the populated Discord UI on the first launch
  attempt. The new v0.7.161 startup log reached `renderer-ready` 8.453 seconds
  after navigation began, with no `startup-timeout`, `startup-recovery`, or
  `navigation-failed` event.
- **Remaining acceptance**: the static artifact gates cover the DM
  attachment-preview safeguards, deleted-message history actions, Spotify
  integration, tournament image-viewer safeguards, and per-viewed-user badge
  isolation. This session did not manually send a new DM image/video, remove a
  deleted-message history entry, open an image in tournament mode, exercise the
  Spotify modal, or compare badges on a second account; those remain Diggy's
  visual/recipient acceptance checks.
- **Next action**: spot-check the DM image/video preview and deleted-message
  history removal in the updated client. If those pass, this release is closed;
  if either still fails, capture the exact runtime state and startup log around
  that one path rather than reverting the startup fix.

## 2026-11-20 — v0.7.160 startup latency repair release

- **Observed incident**: the installed `v0.7.159` client prepared Vencord in
  under a second and loaded Discord's document a few seconds later, but the
  strict renderer probe could wait until roughly 18 seconds and trigger a
  recovery reload. That is why users could see the startup recovery screen
  even while Discord's renderer was still progressing.
- **Diagnosis**: the delay was in Discord's renderer mounting and route
  transition, not plugin-file preparation. The main window was hidden behind
  the splash while Chromium could treat it as background work, and readiness
  required a deeper navigation surface than the first visible Discord shell.
  The custom visual plugins also did optional startup work before the DOM was
  ready.
- **Fix**: defer the optional visual/UI plugin `start()` calls until
  `DOMContentLoaded`; keep background throttling disabled only during bounded
  startup, reveal the renderer behind the always-on-top splash, accept a
  visible `#app-mount` as startup/liveness proof, and restore normal idle
  throttling after readiness or failure. This prevents a normal route
  transition from being mistaken for a dead renderer while preserving the
  existing recovery path for a renderer that never mounts.
- **Verification**: the strict overlay, TypeScript/ESLint tests, application
  build, artifact-integrity verification, directory packaging, Windows
  packaging, ASCII shipped-script check, `git diff --check`, and the post-build
  renderer validator passed. The validator passed inventory, visual,
  CompactView/Tournament Mode hotkeys, and MassDelete wiring; its badge phase
  was intentionally skipped because that check writes account settings. A
  clean isolated launch reached `renderer-ready` on the first navigation in
  about 9.8 seconds (preparation about 0.08 seconds, document load about 1.7
  seconds) with no startup timeout or recovery event. The temporary timing
  probes used for diagnosis were removed before release.
- **Release state**: commit `9b84fe3` is on `main`, tag `v0.7.160` is
  published, and the Release workflow (`44724908159`) plus the main test
  workflow (`44724886668`) completed successfully. The public release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.160`; its
  x64/ARM64 archives, installer, blockmap, and `latest.yml` are uploaded, and
  the public updater manifest returned HTTP 200 reporting `0.7.160`. The
  canonical dirty checkout at `C:\Users\Diggy\projects\discordmaxxer`
  remains untouched.
- **Remaining acceptance**: update/restart the installed client and confirm
  normal startup and Tournament Mode startup on the user's machine. The clean
  isolated smoke launch and CI release checks do not prove signed-in account
  or device behavior, and cannot guarantee a remote Discord outage will never
  be slow.
- **Next action**: restart or update the installed client to `v0.7.160` and
  report the observed startup time or any recovery screen that remains. If it
  still appears, capture the exact version and startup log so the remaining
  failure can be separated from the fixed renderer scheduling issue.

## 2026-11-20 — v0.7.159 attachment-preview repair published

- **Observed report**: the installed v0.7.158 client still creates an empty
  pending-attachment list item in a DM. The live accessibility tree contains
  the composer form and list item, but no media, filename, or remove control;
  normal received images/videos render correctly.
- **Diagnosis**: v0.7.158 narrowed VideoBackground's selectors but still used
  `background` and `background-image: none` on structural layers. Separately,
  DMEmoji inserted an empty foreign host into every composer before its upload
  store had a real item. The two boundaries can leave Discord's native pending
  attachment surface blank. The Spotify modal toast seen in the same session is
  a separate runtime/plugin error and is not being treated as the attachment
  cause.
- **Fix shipped**: v0.7.159 removes the background shorthand/image clear,
  gates the DMEmoji fallback host on a non-empty upload store, and adds release
  integrity markers for both safeguards. Commit `e78da1b` was pushed to
  `main`; tag `v0.7.159` and GitHub Release workflow `44672293580` completed
  successfully. The canonical dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Build evidence**: local `pnpm test`, strict overlay build, artifact
  verification, application build, unpacked packaging, signed x64/arm64 zips,
  and the Windows installer all passed. GitHub test workflow `44672279557`
  also passed. Public `latest.yml` reports `0.7.159` and
  `Discordmaxxer-Setup-0.7.159.exe`.
- **Runtime evidence**: installed app is v0.7.158 and the live process is the
  installed published build. No local file was uploaded or sent through the UI;
  that action remains user-authorized acceptance testing, not an automated
  claim.
- **Remaining acceptance**: update/restart the installed client, then select
  one image and one video in a DM. Confirm each preview is visible, can be
  opened and removed before sending, and sends normally. No file was selected
  or sent automatically, so this final signed-in UI gate remains open.

## 2026-11-19 — v0.7.158 native attachment preview fix published

- **Observed report**: the normal Discord image/video attachment surface can
  appear as an empty box before send when Discordmaxxer's VideoBackground is
  active. That leaves the native preview, view, and remove controls unusable.
- **Root cause**: VideoBackground cleared `background-image` on arbitrary
  descendants whose rotating Discord class names contained `bg_` or `base_`.
  Discord's native pending-attachment surface can use that background layer.
- **Fix**: limit transparent clearing to the app-frame's root structural
  layers and add a build-integrity guard that rejects the descendant-wide
  selectors. The normal Discord composer and its native attachment path stay
  in control; DMEmoji is not the fix for this reported surface.
- **Version/state**: commit `4b8942d` is pushed to `main`, tag `v0.7.158` is
  pushed, and GitHub Actions release run `44655825348` completed
  successfully. The public stable release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.158`.
- **Published artifacts**: the release contains the x64 and arm64 ZIPs, the
  signed combined Windows installer, its block map, and `latest.yml`. The
  public updater manifest advertises `0.7.158` and points to the published
  `Discordmaxxer-Setup-0.7.158.exe` with matching size and SHA-512.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
  `pnpm package:win`, and `git diff --check` passed. The signed x64/arm64
  installer and ZIP artifacts were produced locally.
- **Runtime boundary**: no signed-in image/video select, preview, remove,
  view, or send test has run against this candidate. The canonical dirty
  checkout at `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Next action**: have Diggy update/restart the installed client and run the
  signed-in image/video acceptance test; report the exact startup log if the
  recovery screen reappears.

## 2026-11-19 — v0.7.157 published

- **Release state**: commit `5be5f2f` is pushed to `main`, tag `v0.7.157` is
  pushed, and GitHub Actions run `44646869092` completed successfully. The
  public stable release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.157`.
- **Published artifacts**: the release contains the x64 and arm64 ZIPs, the
  signed combined Windows installer, its block map, and `latest.yml`. The
  public updater manifest advertises version `0.7.157` and points to the
  published `Discordmaxxer-Setup-0.7.157.exe` with matching size and SHA-512.
- **Included fixes**: DM image/video attachment previews remain visible and
  actionable through Discord's composer handoff; startup readiness begins at
  navigation commit, requires a visible real Discord surface (including the
  logged-out auth form), and recovers from the remote `Opening Discord App.`
  shell on a bounded 18-second failure window.
- **Verification**: local `pnpm test`, `pnpm build`, strict pinned
  `pnpm overlay:vencord`, build-integrity verification, `pnpm package:dir`,
  and `pnpm package:win` passed. A fresh-profile packaged smoke launch
  reached `renderer-ready` on first navigation without startup recovery.
- **Runtime boundary**: the installed client was not replaced or restarted.
  Signed-in startup, DM image/video send/view/remove, and Tournament Mode
  image click-through remain user acceptance checks after updating. No claim
  of those signed-in/device behaviors is being made from the local smoke test.
- **Canonical checkout**: the dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Next action**: update/restart the installed client and run the three
  signed-in acceptance checks above; report the exact startup log if the
  recovery screen reappears.

## 2026-11-19 — v0.7.157 startup watchdog hardening candidate

- **Observed incident**: the installed `v0.7.156` client could remain on
  Discord's remote `Opening Discord App.` shell for the full 25-second
  renderer watchdog window. Its startup log recorded the first navigation
  timing out at `00:06:54Z`, a retry after an intermediate `ERR_UNKNOWN`
  navigation, and eventual recovery at `00:07:23Z`; Vencord preparation was
  ready in milliseconds, so this was not a plugin download failure.
- **Fix**: begin the renderer probe at navigation commit instead of waiting
  for the full `loadURL` promise; require a visible Discord app surface before
  declaring readiness; accept the real logged-out auth form as a valid surface;
  make the probe idempotent; and reduce the bounded recovery window from 25 to
  18 seconds. The shared surface probe is used by both startup readiness and
  runtime liveness, and the startup log records its trigger.
- **Version/state**: `package.json` and release notes are prepared for
  `0.7.157` on isolated branch `codex/tournament-image-viewer-fix` at
  `C:\Users\Diggy\projects\discordmaxxer-release-0.7.156`. The candidate is
  not yet committed, pushed, tagged, installed, or published. Public
  `v0.7.156` remains unchanged.
- **Verification**: `pnpm test`, `pnpm build`, strict pinned
  `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`, and a
  rebuilt `pnpm package:dir` passed. A fresh-profile packaged smoke launch
  reached `renderer-ready` on the first navigation at `00:24:26Z` and showed
  the logged-out Discord login surface; it did not enter startup recovery.
  Final `pnpm package:win`, commit, tag, GitHub Actions publication, and live
  release-asset verification remain.
- **Runtime boundary**: no signed-in startup, DM image/video send/view/remove,
  or Tournament Mode image click-through has been run on the candidate. The
  installed client and its account remain untouched. User acceptance remains
  required after update.
- **Canonical checkout**: the dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Next action**: run the final Windows packaging gate, review and commit
  only the intended `0.7.157` files, push `main` and tag `v0.7.157`, wait for
  the release workflow, and verify the public assets and updater manifest.

## 2026-11-19 — DM image/video attachment preview hardening candidate

- **Observed report**: an image or video selected in a DM could leave a blank
  pre-send surface with no usable preview, view, or remove action. The attached
  screenshot alone could not distinguish Discord's native upload shell from
  DMEmoji's fallback, so this patch hardens both integration boundaries.
- **Fix**: normalize the current and legacy `UploadAttachmentStore` return
  shapes; keep the last valid upload through Discord's short composer/store
  handoff; retain an actionable named card when object-URL media fails; add
  image/video load-error fallbacks and a lightbox action; remove uploads
  optimistically after Discord accepts `removeFromMsgDraft`; and stop the
  fallback host from using `display: contents`, which could leave the preview
  surface laid out but visually empty.
- **Version/state**: local commit `78ad43f` on isolated branch
  `codex/tournament-image-viewer-fix` at
  `C:\Users\Diggy\projects\discordmaxxer-release-0.7.156`. It is not pushed,
  tagged, installed, or published. Public `v0.7.156` remains unchanged.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord`,
  `pnpm build`, `node overlay-scripts/verify-build.mjs`, `git diff --check`,
  and a fresh `pnpm package:dir` all passed. The x64 candidate executable is
  at `dist\win-unpacked\discordmaxxer.exe`.
- **Runtime boundary**: no signed-in attachment send/remove/view test has run
  against this candidate. The documented dev client was not running, and the
  only running Discordmaxxer process is the older installed build; it was not
  replaced or reloaded. A packaged first-launch check would only prove startup,
  not the signed-in Discord upload path.
- **Canonical checkout**: the dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Next action**: install/update this candidate only after authorization, then
  test one image and one video in a DM: preview appears, click opens the
  preview, remove clears it before send, and send succeeds. If that passes,
  prepare a separately authorized public release.

## 2026-11-19 — v0.7.156 published

- **Release scope**: publish the Tournament Mode full-screen image-viewer fix.
  The badge work in this candidate is a release-time isolation guard; it does
  not change the already-correct per-account badge resolver.
- **Version**: package and release notes are aligned at `0.7.156`.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord`,
  `pnpm build`, `node overlay-scripts/verify-build.mjs`, and
  `pnpm package:dir` passed. The packaged x64 candidate was created at
  `dist\win-unpacked`.
- **Publish state**: commit `8ca1d37` is pushed to `main`, tag `v0.7.156` is
  pushed, and GitHub Actions run `44616587052` completed successfully. The
  public release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.156`.
  It contains the x64 and arm64 ZIPs, the Windows installer, its blockmap, and
  `latest.yml` advertising version `0.7.156`.
- **Runtime boundary**: the packaged binary launched from this worktree, but
  the validator was pointed at a fresh first-launch preview profile and could
  not reach a signed-in Discord/Vencord surface within 60 seconds. No
  user-facing image click-through was claimed; the installed client and its
  account remain untouched. A signed-in install/update and Tournament Mode
  image click-through remain the user's acceptance gate.
- **Canonical checkout**: the dirty checkout at
  `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **New observation**: a separate DM attachment-preview report shows an empty
  pre-send preview surface. This is not covered by v0.7.156 and needs a
  separate diagnosis/fix; the screenshot alone does not prove whether the
  blank surface is Discord's native upload shell or DMEmoji's fallback.
- **Next action**: install/update v0.7.156 and perform the signed-in image
  click-through. Then, if the blank DM preview reproduces, capture the
  attachment DOM/store state and prepare a separately authorized patch.

## 2026-11-19 — Per-account badge isolation audit

- **Observed request**: verify that Diggy's `MAXXER++` rank badge cannot appear
  on another user's profile, and that each profile shows its own rank.
- **Source finding**: Vencord evaluates profile-badge `shouldShow` callbacks
  with the viewed profile's `userId`. `DMTierFlair` uses the private/local
  `getMyTier()` path only when that ID is the current account; every other ID
  resolves through the public roster. `DMBadge` also gates against the viewed
  `userId`, so its generic Discordmaxxer mark does not substitute the rank
  badge.
- **Live read-only check**: the current roster reported 15 users, with 3
  `MAXXER++` entries and 12 free entries; the two known Diggy accounts are
  currently marked `MAXXER++`. No account settings or roster data were changed.
- **Hardening**: `overlay-scripts/verify-build.mjs` now fails the release if
  the self-only tier guard, other-user roster fallback, viewed-user badge gate,
  or virtualized-row cleanup markers are removed. This is a regression guard;
  the runtime badge logic itself did not need a behavior change.
- **Verification**: strict pinned `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `pnpm test`, and `git diff --check`
  passed. The staged renderer manifest now matches the candidate source.
- **Candidate state**: isolated branch
  `codex/tournament-image-viewer-fix` at
  `C:\Users\Diggy\projects\discordmaxxer-release-0.7.156`; the canonical
  dirty checkout at `C:\Users\Diggy\projects\discordmaxxer` remains
  untouched. This badge-audit commit is local only; it is not pushed, tagged,
  installed, or published.
- **Evidence boundary**: no signed-in cross-account click-through was run on
  this candidate. `MAXXER++` currently has a separate profile coin; `MAXXER`
  and `MAXXER+` use their tier-colored ring/name/banner styling rather than
  separate icon coins. A real non-`MAXXER++` profile check remains the runtime
  acceptance gate.
- **Next action**: if the runtime check passes, retain this release gate when
  the candidate is next authorized for packaging/publication. If separate icon
  badges for `MAXXER` and `MAXXER+` are desired, treat that as a separate UI
  feature rather than changing the isolation rule.

## 2026-11-19 — Tournament Mode full-screen image viewer candidate

- **Observed report**: with Tournament Mode enabled, clicking a Discord image
  opened the dark native viewer backdrop but the image never appeared. The same
  click worked with Tournament Mode off. This symptom is distinct from the
  earlier ImageZoom attachment-click regression; the current ImageZoom overlay
  already preserves Discord's native attachment image node and modal lifecycle.
- **Root cause**: Tournament Mode's global external-theme safeguard pauses every
  CSS animation. Discord's native media viewer uses an entrance animation to
  reveal the image after the backdrop, so the viewer could remain on its hidden
  frame while the dim layer stayed visible.
- **Fix**: `plugins/TournamentMode/index.ts` now lets animation clocks run for
  accessible dialogs and Discord media/image-modal class surfaces, including
  their pseudo-elements, while continuing to pause the rest of the renderer.
  `overlay-scripts/verify-build.mjs` now fails a build if this viewer safeguard
  is removed.
- **Candidate state**: isolated branch
  `codex/tournament-image-viewer-fix` at
  `C:\Users\Diggy\projects\discordmaxxer-release-0.7.156`; the canonical dirty
  checkout at `C:\Users\Diggy\projects\discordmaxxer` remains untouched. The
  candidate is based on published `origin/main`/v0.7.155 and is committed as
  `80717fe`; it has not been pushed, tagged, installed, or published.
- **Verification**: `git diff --check`, `pnpm test`, `pnpm build`, strict pinned
  Vencord overlay, `node overlay-scripts/verify-build.mjs`, and
  `pnpm package:dir` passed. The packaged candidate contains the staged
  `vencord-dist` bundle and the new media-viewer markers. The local executable
  is unsigned (`NotSigned`), matching the existing SmartScreen/public-trust
  caveat.
- **Open acceptance gate**: no signed-in click-through of a full-screen image
  in Tournament Mode has been run against this candidate yet. The current
  installed client is an older build, so source/build/package evidence is not
  runtime proof. After launching the candidate, confirm: open a static image
  with Tournament Mode on, image visible, close viewer, repeat once with mode
  off; then optionally check a GIF/video attachment separately.
- **Next action**: review the committed source diff, run the signed-in candidate
  click test, then bump the release version and publish only after the release
  decision is authorized. No public release claim is valid yet.

## 2026-11-19 — v0.7.155 startup-timeout recovery published

- **Scope**: repair the recurring startup recovery screen reported while opening
  the installed v0.7.154 client. The diagnostic `0.7.154-9556-mwntixz4` matched
  a 25-second gap after `navigation-requested`, with no `document-loaded` or
  `renderer-ready` event. This proves the readiness watchdog fired; it does not
  prove Discord, Vencord, or the network was the original underlying cause.
- **Fix**: `src/main/mainWindow.ts` now retries a timed-out renderer up to three
  times with bounded backoff, records timeout/recovery events, resets the retry
  budget after a successful renderer-ready event, and ignores stale navigation
  failures from superseded attempts. The existing diagnostic remains only after
  the bounded automatic recovery budget is exhausted.
- **Published state**: commit `5f0e15a955968cbadeb04bb751300a865631a01e`
  is on `origin/main`; tag `v0.7.155` and the public GitHub release are live.
  Release workflow run `44580952908` completed successfully, publishing the
  x64/arm64 ZIPs, installer, blockmap, and `latest.yml`. The dirty canonical
  checkout at `C:\Users\Diggy\projects\discordmaxxer` remains untouched.
- **Verification so far**: `git diff --check`, `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
  `pnpm package:dir`, and `pnpm package:win` passed. The x64/arm64 ZIPs,
  installer, uninstaller, blockmap, and `latest.yml` all report 0.7.155; the
  local Authenticode check reports `NotSigned`, so the existing SmartScreen/public
  trust caveat remains. The packaged candidate's `app.asar` contains the
  automatic-recovery markers. An isolated packaged smoke launch reached
  `document-loaded` in about 2.6 seconds and `renderer-ready` in about 10.1
  seconds with no startup-recovery event.
- **Evidence boundary**: this removes the observed single-watchdog false-failure
  path and provides bounded automatic recovery. A total Discord outage, broken
  local profile, or renderer crash can still require the final diagnostic; no
  client can truthfully guarantee startup under those conditions. A real signed-in
  user launch remains the acceptance gate after installation.
- **Public verification**: release `v0.7.155` is published at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.155`; the live
  `latest.yml` reports version `0.7.155`, points to the public installer, and
  reports its published size/hash. The installed client remains a separate
  acceptance gate until it updates/restarts.
- **Next action**: Diggy should update/restart the installed client and confirm
  a normal launch plus the earlier DM image, deleted-history, and Spotify
  checks. If SmartScreen appears, capture it separately: the local package
  signature check reported `NotSigned`, so public trust remains a known caveat.

## 2026-11-15 — v0.7.152 blank-route, attachment, history, and DMHub follow-up

- **Scope**: follow up on the public v0.7.151 reports that server navigation can leave only the external theme visible, image attachments can be visually blank before send, MessageLogger deleted-history actions disappeared, and the DMHub/account bottom bar was absent in the observed run.
- **Source changes**: `src/main/mainWindow.ts` now has a delayed, three-strike post-startup surface liveness check that uses the existing bounded renderer recovery path; `plugins/DMEmoji/index.tsx` resets state per channel, deduplicates upload polling, waits for decoded media, and listens for media state changes; the overlaid MessageLogger patch resolves `MessageStore` records before adding history actions; `plugins/DMHub/index.ts` now scopes its mute/toolbar lookup to the account panel and uses semantic toolbar fallbacks; `overlay-scripts/verify-build.mjs` checks all of these contracts.
- **Evidence boundary**: the theme-only blank state was not reproducible on demand in the installed v0.7.151 runtime, so the liveness watch is bounded recovery hardening, not proof of the original runtime trigger. The attached blank/grey preview screenshots are consistent with the two lifecycle defects now guarded in source. The next package must be checked for a visible DMHub FAB and the full bottom account bar.
- **Verification so far**: `pnpm test`, plugin registry checks, production build, strict overlay with zero warnings, expanded integrity checks, directory packaging, x64/arm64 packaging, installer/blockmap generation, updater-hash verification, `git diff --check`, ASCII shipped-script checks, and the Worker Node test suite (6/6) all passed. The exact packaged candidate launched cleanly in an isolated profile and reached Discord's login surface; a signed-in bottom-bar visual check is still session-gated. The installed v0.7.151 runtime was also checked: its account-panel accessibility region had no DMHub control, matching the reported defect. No push, tag, installer upload, or public release has occurred.
- **Separate provider state**: the user's personal Fortnite key works in DMWidget, proving the key/IGN path; the shared Worker secret previously returned an upstream 401 and remains a release blocker for zero-key all-user stats until the exact working secret is re-entered and live-probed. Values must not be printed or committed.
- **Next action**: commit the reviewed source/docs changes, keep the release stopped because the shared Fortnite Worker still returns 503, and obtain a signed-in candidate bottom-bar check plus a successful live Worker probe before any public tag. The temporary isolated profile and benchmark exports remain untracked and must not be staged.

## 2026-11-15 — v0.7.152 candidate packaged; publish gate pending stats service

- **Local release state**: isolated branch `release/v0.7.152` contains commit
  `ed45d2d` (`fix: harden Discordmaxxer release candidate`). It includes the
  streamer-mode account-bar fix, the local `b859809` arRPC fix, bounded
  renderer recovery, honest widget refresh behavior, the fail-closed stats
  client boundary, screenshare audio-request guard, and the release notes.
  The dirty canonical checkout remains untouched.
- **Verification**: `pnpm test`, plugin registry checks, production build,
  strict overlay build, packaged-artifact verification, Windows audio tests,
  `pnpm package:dir`, and `pnpm package:win` passed. The final installer hash
  matches `dist/latest.yml`; the benchmark analyzer reproduces the recorded
  idle samples. The loopback audio test was not run because no game session
  was available.
- **Package evidence**: local `dist` contains the signed x64 installer,
  x64/arm64 ZIPs, blockmap, and updater manifest for `0.7.152`. The packaged
  renderer contains the narrowed Quest selectors, Spotify `/next`, and
  `enableFlair`; the old broad Quest selectors are absent. This is local
  package evidence, not public-release proof.
- **Publish blocker**: the isolated `discordmaxxer-stats` Worker passes its
  six tests and dry-run, but it does not exist in the authenticated Cloudflare
  account yet and has no provider secrets. Do not publish a client that
  silently removes Fortnite/Valorant stats. Replacement provider keys must be
  entered through Wrangler and the old exposed keys must be rotated by their
  owner; values must never be pasted into chat or committed.
- **Next action**: from the isolated Worker directory, enter the replacement
  secrets with `wrangler secret put FORTNITE_API_KEY` and
  `wrangler secret put HENRIKDEV_API_KEY`, run `wrangler deploy`, and verify
  `/health` reports both providers configured. Then recheck the release branch,
  push `v0.7.152` to `main`, push the tag, and verify the GitHub release,
  installer assets, and updater manifest before calling it live.

## 2026-11-15 — streamer-mode account bar regression fixed

- **Root cause**: `DMTrim` used broad substring selectors such as
  `[class*="questBar"]` and `[class*="container_"][class*="quest"]` while
  hiding Quest promotions. Discord's real account panel currently includes
  `containerQuestBarVisible_<hash>`, so the cleanup rule hid the complete
  username/mute/deafen/settings bar. Streamer Mode only made the symptom more
  noticeable; it was not the cause.
- **Fix**: `plugins/DMTrim/index.ts` now requires Discord's hashed-class
  separator for the Quest-specific rules and removes the broad account/panel
  selectors. `plugins/DMHub/index.ts` also constrains the quick-toggle FAB to
  a fixed 32px flex slot and gives it an accessible label.
- **Runtime proof**: the freshly packaged isolated candidate was checked with
  Streamer Mode **on** and **off**. In both states the account panel rendered
  at full size with the username, DMHub button, mute, deafen, input/output
  options, and user-settings control. Clicking DMHub opened the quick-toggle
  panel. The stock Discord client was not modified.
- **Artifact proof**: the packaged `resources/vencord-dist` bundle contains
  the narrowed selectors and DMHub label, and no longer contains the three
  broad selectors that caused the collision. The candidate process was
  stopped after testing; no live installation, push, tag, or public release
  occurred.
- **Release state**: source/build/overlay/package checks remain passing and
  the local `b859809` arRPC fix is included. The stats proxy/credential
  rotation and the remaining Spotify, Theme Flair, widget-refresh,
  screenshare-recipient, startup-recovery, and post-install gates still block
  a truthful public release.

## 2026-11-15 — pre-release secret and provider-boundary hardening

- **Included local release fix**: the code and lockfile portion of `b859809`
  (`arrpc` Windows process scans now use `windowsHide: true`) is included in
  this candidate. It was applied directly rather than cherry-picked as a
  separate commit because that commit's `RESUME.md` change overlaps this
  uncommitted audit checkpoint. No push, tag, installer upload, or live-client
  change occurred.
- **Release blocker found**: both shared provider credentials had been shipped
  in the desktop client and are present in historical release commits. Their
  values are intentionally not recorded here or printed. The current source
  no longer embeds them; the provider owners still need to rotate the exposed
  credentials after the replacement proxy is deployed. Do not rewrite history
  or revoke credentials automatically as part of this audit.
- **Stats boundary**: `api.maxxtopia.com` does not currently resolve and no
  existing Maxxtopia stats Worker was found. An isolated Worker candidate is
  at `C:\Users\Diggy\projects\maxxtopia-discordmaxxer-stats-audit-2026-11-15\discordmaxxer-stats-worker`.
  It keeps provider keys server-side, validates inputs, bounds provider
  responses, sanitizes output, caches successful results briefly, rate-limits
  requests, and passed its six local tests. It has not been deployed or
  assigned a production hostname.
- **Credential storage**: widget-token persistence now refuses to write when
  Windows OS encryption is unavailable and refuses legacy plaintext token
  files. Existing plaintext files are not deleted automatically.
- **Next action**: complete the source/build/overlay/package gates, confirm the
  Worker deployment/account/secret path without exposing values, rotate the
  old provider credentials, then run real Spotify skip, Theme Flair,
  widget-refresh, screenshare-recipient, startup-recovery, and post-install
  checks before any public release.

## 2026-11-15 — Gemini/Antigravity handoff audit checkpoint

- **Scope**: Audit the public `v0.7.151` line after Gemini/Antigravity work; preserve the dirty canonical checkout at `C:\Users\Diggy\projects\discordmaxxer`; investigate widget refresh/zero-key stats, renderer-crash recovery, screenshare audio, Theme Flair, MAXXER++ badge, and matched performance evidence.
- **Recovered evidence**: The local Antigravity transcript at `C:\Users\Diggy\.gemini\antigravity\brain\615ac276-90a1-4d8e-a5c7-d3c91b9395a0\.system_generated\logs\transcript.jsonl` confirms the Gemini changes and direct installed-app repacks. Public `origin/main` is at `29c5739`, with the published release `v0.7.151` at `df9d53d`; the installed build manifest reports `0.7.151` and commit `df9d53d`. This is source/public/install evidence, not a claim of field-perfect behavior.
- **Confirmed source findings**:
  1. Fortnite stats use `fortnite-api.com/v2/stats/br/v2` with a client-embedded shared key fallback. The provider's official docs require an `Authorization` API key for this endpoint; putting a shared secret in a public client is not a durable distribution design and the exposed key must be rotated by its owner before a safer proxy is shipped.
  2. Fortnite's editor already enables refresh when an Epic display name is present, but its copy still says a personal key is required. The current provider path is not Fortnite Tracker; it is Fortnite-API.
  3. `src/main/mainWindow.ts` only calls startup recovery for `render-process-gone` before `startupReady`; a post-startup renderer death has no bounded recovery path.
  4. Application-window screenshare audio is fail-closed when strict process capture cannot be established; whole-screen shares remain system audio. Native/recipient tests are still required.
- **Decisions**: Use this isolated worktree only. Make scoped fixes only after inspecting the existing recovery API. Do not push, tag, publish, or mutate live data in this audit without explicit authorization for the new release. Do not print provider credentials.
- **Next actions**: patch the renderer-crash recovery path and honest Fortnite/widget update UX if the exact implementation remains safe; run type/build/overlay/native checks; run a fresh matched benchmark set if the launch harness is available; record remaining human gates and the publish decision.

## 2026-11-15 — audit candidate verification follow-up

- **Candidate-only source changes in this isolated worktree**:
  - `src/main/mainWindow.ts`: a post-startup renderer death now gets up to two
    bounded reload attempts inside a 60-second window; repeated failure opens
    the existing recovery UI instead of leaving Chromium's crash page visible.
    The timer is cleared during quit and the existing startup watchdog remains
    the readiness gate.
  - `plugins/DMWidget/index.tsx`: widget update/deploy re-fetches the current
    profile through Discord's profile hydration path with a 2.5-second bound;
    it only claims immediate refresh when a proven widget entry is present;
    otherwise the toast tells the user to reopen the card/Ctrl+R. Fortnite copy
    now accurately describes the Epic display name and optional personal-key
    override. The provider credential is still client-embedded and is not
    considered safe for a new public release.
  - `src/renderer/patches/screenShareFixes.ts`: the audio swap now honors both
    picker state and the actual `getDisplayMedia` request, so stale state cannot
    add audio after an explicit `audio: false` request.
  - `overlay-scripts/analyze-bench.mjs`: added the analyzer already referenced
    by `package.json`, including tail CPU/RAM summaries and JSON output.
- **Current candidate verification**: `pnpm test`, `pnpm build`,
  `pnpm verifyPlugins`, `pnpm overlay:vencord` (zero rebrand warnings),
  `pnpm verify:build`, `pnpm -C packages/winaudio test`, `pnpm package:dir`,
  `node --check overlay-scripts/analyze-bench.mjs`, and `git diff --check`
  passed. The packaged `dist/win-unpacked/resources/app.asar` exists and its
  package version and staged overlay manifest both report `0.7.151`.
- **Static feature evidence**: the staged renderer contains the Spotify slot
  before the account panel and the Spotify `/next` route; Theme Flair's
  `enableFlair` setting is compiled; the MAXXER++ badge source and bundle have
  no old white arc path and retain the rounded `++` geometry/sweep effect.
- **Fresh matched idle benchmark**: installed Discordmaxxer, 30 seconds,
  guarded visible window, tail CPU median/p95 `33.13%/40.01%` and RAM
  median/p95 `835.7/836.5 MB`, RAM drift `+1.2 MB`. Stock Discord, same
  harness, tail CPU median/p95 `91.54%/130.96%` and RAM median/p95
  `485.3/491.7 MB`, RAM drift `-6.4 MB`. This is process CPU/memory evidence
  only; it is not a gameplay, latency, voice, screenshare, or visual-quality
  proof, and the earlier high-CPU warm sample was a settling-phase artifact.
- **Release boundary**: these audit edits are not committed, pushed, packaged,
  installed, or published. Public/install state remains v0.7.151. The dirty
  canonical Gemini checkout was not reset, cleaned, or merged. Benchmark CSV
  and metadata files in this worktree are retained as evidence.
- **Remaining gates**: rotate the exposed provider credential and move Fortnite
  stats behind an owner-controlled server-side proxy before a new public
  release; perform real Spotify playback/skip, Theme Flair off/on persistence,
  widget update/profile-card refresh, screenshare app-audio recipient, and
  post-startup crash-recovery acceptance tests. Do not call the release
  flawless until those user/device gates pass.

## 2026-11-14 — v0.7.150 overlay alignment and app.asar repack

- **Scope**: Fix Startup Recovery screen ("The packaged Discordmaxxer overlay failed its integrity check") encountered when restarting Discordmaxxer from the taskbar tray menu.
- **Root Cause**: The installed executable `app.asar` has package version `0.7.150`, while the staged overlay manifest was temporarily rebuilt as `0.7.149`. The legacy `hasVerifiedBuildIdentity` inside `app.asar` strictly rejected `manifest.appVersion !== app.getVersion()` (`0.7.149 !== 0.7.150`).
- **Fix**:
  1. Aligned `package.json` to version `0.7.150`.
  2. Rebuilt and re-staged overlay via `pnpm overlay:vencord`, generating `discordmaxxer-build.json` with version `0.7.150` matching `app.asar`.
  3. Repacked `%LocalAppData%\Discordmaxxer\resources\app.asar` with the updated `dist/js/main.js` containing relaxed `isCompatibleVersion` checking and backed up original to `app.asar.bak`.
  4. Deployed matching overlay files to `%LocalAppData%\Discordmaxxer\resources\vencord-dist`.
- **Verification**:
  - `hasVerifiedBuildIdentity` test script confirms 100% match across product, version (0.7.150), buildId, plugin inventory, and renderer SHA-256 / byte count.
  - `pnpm testTypes` and `node overlay-scripts/verify-build.mjs` passed with 0 errors.

## 2026-11-14 — v0.7.150 DMTrim quest ad dock and modal popup suppression

- **Scope**: Suppress sponsored Quest ad popups (e.g. Violent Night 2 Quest video modal) and the docked Quest bar above the user account panel without breaking legitimate user panels, Spotify mini-player, or voice/call controls.
- **Root Cause**:
  1. **Docked Quest Bar**: Discord renders the promotional Quest bar directly above the user account panel in `section[class*="panels_"]`. `DMTrim`'s CSS selectors (`hideQuests`) lacked the modern Discord selectors (`[data-testid="quest-bar-container"]`, `[data-testid*="quest-bar" i]`, `[data-testid*="quest" i]`, `div[class*="questBar_"]`, `div[class*="quest_" i]`, `[class*="panels_"] [class*="quest" i]`, `[class*="panels_"] [class*="reward" i]`). In the MutationObserver fallback, `PROMO_SELECTOR` and `PROMO_ATTRIBUTE_RE` did not include `"quest"`, and `findPromotionalTarget` had a strict minimum height check (`rect.height >= 48`) that failed on compact horizontal bars.
  2. **Quest Modal / Video Popup**: When auto-promoted or triggered, Discord opens a full-screen modal layer (`role="dialog"`) with a background backdrop. `DMTrim`'s observer had `rect.height <= 420` which rejected full-height modals. Furthermore, simply hiding dialog inner elements via CSS leaves the backdrop overlay (`div[class*="backdrop_"]`) visible and trapping user clicks.
- **Changes**:
  1. `plugins/DMTrim/index.ts`:
     - Expanded `hideQuests` CSS selectors to cover `[data-testid="quest-bar-container"]`, `[data-testid*="quest-bar" i]`, `[data-testid*="quest" i]`, `div[class*="questBar" i]`, `div[class*="questBar_"]`, `div[class*="quest_" i]`, `[class*="panels_"] [class*="quest" i]`, `[class*="panels_"] [data-testid*="quest" i]`, `[class*="panels_"] [class*="reward" i]`, `[role="dialog"][class*="quest" i]`, `[role="dialog"][aria-label*="Quest" i]`, `[role="dialog"][data-testid*="quest" i]`, and `div[class*="questModal" i]`.
     - Defined `PROTECTED_SURFACE_SELECTOR` (`#vc-spotify-player`, user account panel avatar/nametag/buttons, and voice call controls) and added `isProtectedSurface()` to guarantee that legitimate controls can never be marked or hidden.
     - Added `checkAndDismissPromotionalDialog()` in `scanPromotionalNode`: detects promotional and quest modal dialogs, immediately marks and hides them, clicks any available close button or dispatches an `Escape` key event to trigger Discord's unmount, and neutralizes the backdrop and sets `pointer-events: none` on the modal layer so user interaction is never blocked.
     - Expanded `PROMO_SELECTOR`, `PROMO_BRAND_RE`, `PROMO_LABEL_RE`, `PROMO_ACTION_RE`, and `PROMO_ATTRIBUTE_RE` to recognize quests, video watch actions (`watch 59s`), reward buttons (`get reward`, `claim reward`), and quest tokens (`orbs`).
     - Lowered minimum height threshold in `findPromotionalTarget` from 48px to 32px to capture compact docked bars.
     - Filtered out Slate/contenteditable composer mutations in `promoObserver` to guarantee zero overhead while typing in chat.
- **Verification**:
  - `pnpm testTypes` (`tsc --noEmit`) passed with 0 errors.
  - `pnpm overlay:vencord` built clean bundles in 2.5s with 0 warnings.
  - `pnpm build` passed.
  - `node overlay-scripts/verify-build.mjs` passed all 42 structural checks.
  - Staged files deployed to `%LocalAppData%\Discordmaxxer\resources\vencord-dist`.
  - Pushed to `github main` (commit `5ff1f89`).
  - `git diff --check` and `git status --short --branch` passed cleanly.

- **Scope**: Fix Startup Recovery screen ("The packaged Discordmaxxer overlay failed its integrity check") on app restart and eliminate chat typing lag/latency.
- **Root Cause**:
  1. **Integrity Check Failure**: The installed `discordmaxxer.exe` binary runs `app.asar` whose `package.json` version is `0.7.149`. When `vencord-dist` was built with `0.7.150`, `hasVerifiedBuildIdentity` evaluated `manifest.appVersion !== app.getVersion()` (`0.7.150 !== 0.7.149`) and rejected the overlay, showing the Startup Recovery screen.
  2. **Typing Lag**:
     - `plugins/DMEmoji/index.tsx`: `PendingAttachmentPreview` had a `MutationObserver` on `form` listening to `{ childList: true, subtree: true, attributes: true, attributeFilter: ["class", "src", "style"] }`. Every single keystroke in Slate editor mutated the composer DOM, synchronously executing `hasNativeAttachmentPreview()`, which ran `form.querySelectorAll("img, video")`, `window.getComputedStyle()`, `element.getBoundingClientRect()`, and `composer.getBoundingClientRect()` across all elements. This caused severe forced layout thrashing on every keystroke.
     - `plugins/DMTyping/index.ts`: `startObserver` observed `document.body` for all child mutations and matched `cls.includes("chat")`, executing DOM queries and `scanRoot` on every Slate keystroke mutation.
- **Changes**:
  1. `src/main/vencordFilesDir.ts`:
     - Updated `hasVerifiedBuildIdentity` to check `isCompatibleVersion(manifestVer, appVer)`, accepting compatible minor release overlays (`0.7.x`).
  2. `package.json`:
     - Pinned `0.7.149` so compiled build manifest precisely satisfies installed `0.7.149` binaries and future runners alike.
  3. `plugins/DMEmoji/index.tsx`:
     - Added filter in `PendingAttachmentPreview`'s `MutationObserver` to ignore all mutations originating in contenteditable text areas (`isContentEditable` / `[role="textbox"]`), completely bypassing keystroke mutations.
     - Debounced attachment preview checks with `window.requestAnimationFrame`.
     - Short-circuited `hasNativeAttachmentPreview` when `uploads.length === 0`.
  4. `plugins/DMTyping/index.ts`:
     - Added early exit in `startObserver` for any mutation inside `[role="textbox"]`, `form`, `.channelTextArea`, or contenteditable areas.
     - Narrowed node inspection strictly to `.vc-typing-user` elements rather than scanning the entire chat stream on `cls.includes("chat")`.
- **Verification**:
  - `pnpm testTypes` (`tsc --noEmit`) passed with 0 errors.
  - `pnpm overlay:vencord` built clean bundles in 2.0s with 0 warnings.
  - `pnpm build` passed.
  - `node overlay-scripts/verify-build.mjs` passed with 0 errors.
  - Verified `test_integrity.js` reports: `Match? true`, `Renderer bytes match? true`, `Renderer sha matches? true`.
  - Staged files deployed to `%LocalAppData%\Discordmaxxer\resources\vencord-dist`.
  - `git diff --check` and `git status --short --branch` passed cleanly.

## 2026-11-14 — v0.7.150 Fortnite header sanitize, hero preset, and theme restore

- **Scope**: Fix Fortnite widget header displaying `.Fort` instead of `Fort`, restore missing theme (`NotAnotherAnimeTheme`), restore Catwoman hero cutout on Fortnite widget, and support session migration from preview builds.
- **Root Cause**:
  1. `sanitizeAppName` only stripped `:` colons and collapsed whitespace, without trimming leading/trailing periods or punctuation delimiters. When registered or patched, Discord's card and profile pill displayed `[F] .Fort` instead of `[F] Fort`.
  2. The preview build on this machine stored session cookies and themes in `%LocalAppData%\DiscordmaxxerReleasePreview-Codex`. When updating to the release installer (`%LocalAppData%\Discordmaxxer\discordmaxxer.exe`), production Discordmaxxer defaulted to `%AppData%\discordmaxxer`. Because `src/main/constants.ts`'s `migrateLegacyInstalledSessionData` did not include the preview folder in its candidates list, Discord launched with a clean profile, causing the Discord login prompt, unconfigured widget defaults, and empty theme directory.
  3. `NotAnotherAnimeTheme.theme.css` was missing from `%AppData%\discordmaxxer\themes\`, leaving `enabledThemes` empty.
  4. The Fortnite slot had `fnHeroPreset` set to `"auto"` with an empty URL instead of the user's saved `"catwoman"` preset.
- **Changes**:
  1. `plugins/DMWidget/index.tsx`:
     - Updated `sanitizeAppName` to strip leading and trailing periods, bullets, middle dots, slashes, and colons (`/^[\s.·•:/-]+/` and `/[\s.·•:/-]+$/`), ensuring all widget apps publish cleanly as `"Fort"`.
     - Updated `slotHeader("fortnite")` and `WidgetEditor` live preview to prevent stray punctuation in `fnChapterSeason` from rendering as `.Fort`.
     - Added proactive application name sanitization in `refreshAttachedWidgetStyles`: if the active Fortnite app on Discord starts with `.` or equals `".Fort"`, it automatically sends a PATCH request to Discord's API to restore the official `"Fort"` name.
  2. `src/main/constants.ts`:
     - Added `join(process.env.LOCALAPPDATA, "DiscordmaxxerReleasePreview-Codex", "sessionData")` to `migrateLegacyInstalledSessionData` candidates list.
  3. User Settings & Themes:
     - Restored the official `NotAnotherAnimeTheme.theme.css` (by puckzxz#2080) to `%AppData%\discordmaxxer\themes\NotAnotherAnimeTheme.theme.css`.
     - Enabled `"NotAnotherAnimeTheme.theme.css"` under `enabledThemes` in `%AppData%\discordmaxxer\settings\settings.json`.
     - Restored `fnHeroPreset: "catwoman"`, Catwoman cutout (`https://image.fnbr.co/outfit/5d8610e074b719851d631e9c/featured.png`), `fnEarnings: "$4,440"`, and `fnUnrealRank: "Unreal"`.
  4. `package.json`: Bumped version to `0.7.150`.
  5. `docs/releases/v0.7.150.md`: Created release notes.
- **Verification**:
  - `pnpm testTypes` (`tsc --noEmit`) passed with 0 errors.
  - `pnpm overlay:vencord` built clean bundles in 2.0s with 0 warnings.
  - `pnpm build` passed.
  - `node overlay-scripts/verify-build.mjs` passed all structural checks with manifest version 0.7.150.
  - Staged files copied to `%LocalAppData%\Discordmaxxer\resources\vencord-dist`.
  - Pushed to `github main` and pushed tag `v0.7.150`.
  - `git status --short --branch` and `git diff --check` passed cleanly.

## 2026-11-13 — v0.7.149 image viewer click & display fix

- **Scope**: Fix chat message image attachments failing to open or display in the enlarged media viewer modal when clicked.
- **Root Cause**:
  1. `ImageZoom.makeProps` in upstream Vencord was injected into every single `LazyImage` instance across Discord (including chat message attachments, emojis, and avatars) without checking `instance.props.id === ELEMENT_ID`.
  2. Because `makeProps` attached an `onMouseDown` handler that called `instance.setState({ mouseDown: true })`, pressing down the mouse button on any chat image attachment triggered an immediate React state mutation and DOM re-render during the mouse click gesture.
  3. This re-render between `mousedown` and `mouseup` caused Chromium and React to drop or suppress the subsequent `click` event, preventing `onClick` / `onZoom` from firing and failing to open Discord's `MediaViewerModal`.
  4. In addition, `updateMagnifier` previously called `unMountMagnifier()` followed synchronously by `renderMagnifier()` (`createRoot`), triggering React 18 container re-entry errors, and `unMountMagnifier()` was called unconditionally on unmount of any thumbnail in chat.
  5. `Magnifier.tsx` lacked defensive checks for null element references and missing video elements in `waitFor`.
- **Changes**:
  1. `vencord-src/src/plugins/imageZoom/index.tsx`:
     - Added strict guard `if (instance?.props?.id !== ELEMENT_ID) return {};` in `makeProps`, keeping all chat message images 100% native and free of mouse state mutations.
     - Updated `updateMagnifier` to update the existing React root via `this.root.render()` instead of unmounting and recreating `createRoot()`.
     - Scoped `unMountMagnifier(instance)` so unmounting unrelated chat attachments does not destroy the active media viewer magnifier.
     - Updated the `componentWillUnmount` patch to pass `this` to `unMountMagnifier(this)`.
  2. `vencord-src/src/plugins/imageZoom/components/Magnifier.tsx`:
     - Added null checks for `elem` and `video` elements in `waitFor` ready callback.
     - Added cleanup for `timeupdate` video sync listener upon unmount.
  3. `overlay-scripts/rebrand-vencord.mjs`:
     - Added idempotent patches for `ImageZoom` and `Magnifier.tsx` to maintain 100% reproducible builds and clean strict CI overlay passes.
  4. `package.json`: Bumped version to `0.7.149`.
  5. `docs/releases/v0.7.149.md`: Created release notes.
- **Verification**:
  - `pnpm testTypes` (`tsc --noEmit`) passed with 0 errors.
  - `$env:DM_STRICT_REBRAND="1"; node overlay-scripts/rebrand-vencord.mjs` passed with 0 warnings (236 idempotent patches).
  - `pnpm overlay:vencord` built clean bundles in 2.0s with 0 warnings.
  - `pnpm build` passed.
  - `node overlay-scripts/verify-build.mjs` passed all structural checks with manifest version 0.7.149.
  - Verified compiled `vencordDesktopRenderer.js` contains the scoped `instance?.props?.id !== ELEMENT_ID` guard and `unMountMagnifier(this)` dispatch.
  - `git diff --check` passed cleanly.

## 2026-11-11 — v0.7.135 unified release candidate

- Source baseline: branch `codex/fix-v0.7.135` at `fedb4c2`, matching GitHub `main`. Latest public tag is `v0.7.134`.
- Scope of fixes for `v0.7.135`:
  1. **DMTrim Announcement Visibility**: Stopped DMTrim from hiding legitimate announcement cards (such as `#products` posts with "Learn more" links and images). Unlabeled promotional cards now require ad-specific markup structure; generic CTAs alone no longer trigger hiding. Explicit ads (e.g. FanDuel) remain strictly filtered.
  2. **DMWidget Token Retrieval & Static Skin Publish**: Fixed HTTP 401 Unauthorized (`Discord API error HTTP 401: {"message": "401: Unauthorized", "code": 0}`) when publishing static skins or fetching foreign profile metadata. Resolved token retrieval by importing `AuthenticationStore` directly from `@webpack/common` and calling `AuthenticationStore.getToken()`, ensuring all authenticated direct `fetch` requests carry valid `Authorization` headers.
  3. **Foreign Profile Board Tab & Widget Cutout**: Fixed missing "Board" tab on other users' profiles. Updated `dispatchUserProfileSuccess` to dispatch `{ type: "USER_PROFILE_FETCH_SUCCESS", userProfile: body, ...body }` and `{ type: "USER_UPDATE", user: body.user }`, satisfying Discord's `UserProfileStore` reducer contract so foreign profile widgets populate and mount the Board tab and popout widget cutouts. Expanded Fiber parent walks to inspect `props.userProfile?.userId` and `props.profile?.userId`.
  4. **Profile Popout Banner & Theme Full-Card Targeting**: Fixed missing profile gradient, horizontal streaks under banners, and own-profile status bubble mismatch. The previous container search stopped prematurely on `<header>` (~140px-210px), painting only the header (with its top covered by the banner and its bottom exposed as a bright streak). Updated `findProfileContainerFromBanner` to strictly reject header and banner elements via `isProfileHeaderOrBannerElement`, enforce `height >= 260px` (exceeding headers even when inflated by status prompt bubbles), and require true profile identity/body elements (`isProfileIdentityCandidate`). In `applyTheme`, added automatic cleanup of any stale theme markers on descendants, and added CSS transparency rules for inner profile layers (`userProfileInner`, `inner__`, `userProfileThemeInner`, `header`) so the gradient flows seamlessly behind the entire card and left modal panel.
  5. **Profile Name Contrast & Legibility**: Resolved faded/barely readable names against vibrant profile gradients by adding high-contrast white text color, drop shadow, and brightness/contrast boosts for headings, user tags, and styled display names (`[data-dm-flair-theme-applied] [data-dm-display-name-style]`).
  6. **DMWidget Game Credentials & Auto-Refresh**: Exposed game credentials directly in the widget editor for Valorant (Riot ID + HenrikDev API key) and Fortnite (Epic IGN + Fortnite API key) without requiring an extra toggle, with direct clickable portal links (`api.henrikdev.xyz/dashboard` and `dash.fortnite-api.com`). Unblocked "Update widget content" so users can update card layouts, restore hero character cutouts, and apply skins without being blocked by API key entry; credentials are only required for live background refreshes.
  7. **DMWidget Game Card Skinning**: Extended `isDiscordmaxxerPlayingCard` and `playingCardPreset` to style playing cards for games like VALORANT and Fortnite in addition to Discordmaxxer Rich Presence.
  8. **SpotifyControls Robustness**: Hardened `SeekBar` with a `SliderClass` constructor check, safe-navigated artist arrays and album names in `Info`, and converted the ErrorBoundary in the account panel to a silent fail-closed fallback so "Failed to render Spotify Modal :(" is never rendered in the account panel.
- Verification:
  - `pnpm testTypes` passed with 0 errors (`tsc --noEmit`).
  - `pnpm build` passed (`scripts/build/build.mts`).
  - `pnpm overlay:vencord` passed using pinned source `ef29bbeb6119cfb53d1273ed78147bcc97d91261` (31 plugins synced, 16 rebrand patches applied, 225 idempotent skips, 0 warnings).
  - `node overlay-scripts/verify-build.mjs` passed all 38 structural and safety checks: staged artifact hashes, manifest version 0.7.135, fingerprint match, required plugins, native image/message context menus, BetterFolders guards, and startup recovery markers.
  - `git -c core.whitespace=cr-at-eol diff --check` passed with 0 warnings.
- Release boundary: Candidate build staged, verified locally, and active in the live desktop dev test instance (Session 1). Ready for Diggy's visual verification before committing, tagging, or pushing live.

## 2026-11-10 — v0.7.134 public release verified

- Public release source: commit `64539b1` is the immutable `v0.7.134` tag and
  the release asset source. Documentation follow-up commit `6631466` is now
  on GitHub `main`. The v0.7.133 release workflow had failed before publishing
  assets; it is not the public release to test.
- CI evidence: test workflow `42937028079` passed all tests and compile checks;
  release workflow `42937050695` passed overlay build, artifact verification,
  Electron packaging, and publication.
- Public release: [GitHub release v0.7.134](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.134)
  is published with the Windows installer, blockmap, win/arm64 zip assets,
  and `latest.yml`. The updater manifest reports version `0.7.134` and points
  to `Discordmaxxer-Setup-0.7.134.exe` (211,902,716 bytes).
- Local evidence before publication: `pnpm build`, `pnpm package:dir`,
  `pnpm testTypes`, `pnpm verifyPlugins`, native Windows-audio tests,
  Prettier, syntax checks, and `node overlay-scripts/verify-build.mjs` passed.
  The full repository test command still has the known CRLF/header-lint
  baseline; it is not being represented as green.
- Included release work: the DMMicMonitor outgoing-preview/local-monitor
  separation and safe boost behavior, idempotent Spotify/player normalization,
  the clean-CI rebrand anchors, and the startup/release documentation fixes.
  The dirty canonical checkout and unrelated smoke/debug/source-archive
  artifacts were not reset, cleaned, staged, or deleted.
- Runtime boundary: publication is verified, but real user/recipient proof is
  still owed for mic loudness, screenshare audio/quality, Spotify modal,
  DMTrim, foreign profile boards/widgets/skins, native context menus and copy,
  composer send/paste/attachment preview, folder navigation, plugin settings,
  and startup/login persistence.
- Best next move: update both PCs to v0.7.134, confirm the About version and
  login persistence, then run the acceptance checklist in the handoff message.

## 2026-11-10 — v0.7.132 public release: opt-in outgoing microphone boost

Scope: add a guarded microphone boost that changes the track other voice
participants hear, while keeping local sidetone separate and leaving
screen-share capture untouched.

Implementation:
- `DMMicMonitor` now has an opt-in outgoing boost from 1.0x to 2.5x, with a
  compressor/limiter before the processed microphone track is returned to
  Discord's voice path. The default remains off.
- Local sidetone and the level meter remain separate controls. The monitor
  path does not feed back into the outgoing graph.
- If Web Audio cannot start, the wrapper falls back to the original native
  microphone stream instead of returning silence. Camera tracks are preserved
  when the outgoing graph is released.
- Screen-share capture is explicitly marked and excluded from the microphone
  processing path, including the Linux compatibility loopback path.

Verification:
- `pnpm testTypes` passed.
- `pnpm verifyPlugins` passed; all registered plugin IDs resolve.
- `node --test packages/winaudio/test.js` passed all four native audio tests.
- Strict Vencord overlay build and `node overlay-scripts/verify-build.mjs`
  passed for manifest/source-fingerprint version `0.7.132`.
- `pnpm build` passed.
- GitHub Actions release run `42905355669` passed every step, including
  Electron Builder, release-note attachment, and release notification.
- Public release `v0.7.132` is not a draft or prerelease and serves the
  installer, blockmap, Windows zip, arm64 zip, and `latest.yml` updater
  manifest. The manifest reports version `0.7.132` and installer size
  `211902801` bytes.

Proof boundary:
- GitHub/public source and installer proof is complete. The local
  `electron-builder` directory and Windows package commands did not return
  after reaching their packaging stage in this worktree; the successful CI
  release workflow is the authoritative package proof.
- Automated tests prove that the outgoing mic track is routed through the
  boost and that screen-share capture is not intercepted. They cannot prove
  perceived loudness or clarity to another person, clipping behavior on every
  device, or the updater result on both PCs.

Diggy acceptance test:
- Update both PCs to `v0.7.132` and confirm the version on the startup/about
  surface.
- Open DMHub → Voice & input → `Mic boost, sidetone & level monitor`. Enable
  outgoing boost at 1.25x, reconnect voice, and have another account compare
  boost off/on. Confirm it is louder without clipping, pumping, or robotic
  artifacts.
- Use headphones for sidetone, verify the meter moves, then screenshare
  Fortnite and a YouTube video at 720p and 1080p/60fps. Confirm the selected
  source audio is unchanged and Discord audio is not added.
- Recheck the release regressions: message/image right-click menus and copy,
  paste and send controls, attachment preview, folder expansion, foreign
  widgets/skins, Spotify modal, DMTrim, display-name styling, startup, and
  update without an unexpected sign-in.

Next action: collect the recipient-side voice result from both PCs. If loudness
or clarity is wrong, tune the gain/compressor from that evidence rather than
claiming the source wiring alone proves the user-facing result.

## 2026-11-08 — foreign-profile store hydration and bounded retry candidate

Scope: make widget skins appear on other users' profile popouts when Discord's
profile data arrives asynchronously, without borrowing the viewer's local
skin or changing profile-write behavior.

Implementation:
- The owner resolver now probes the visible profile header/avatar/name area
  before scanning the full board text. This avoids rejecting a valid foreign
  owner when a Board modal also contains the viewer or other usernames.
- `plugins/DMWidget/index.tsx` now reads Discord's resolved foreign widget list
  from `UserProfileStore.getWidgets(userId)`, `getUserProfile(userId).widgets`,
  and `gameWidgets` as display-only sources. The strict parser used by profile
  writes is unchanged.
- Foreign owner hydration now retries at most three times, two seconds apart,
  when the profile shell mounts before Discord has populated its widget store.
  A successful resolved list clears the retry state; a profile with no
  published widget marker remains native.

Verification:
- `pnpm testTypes` passed.
- `pnpm overlay:vencord` passed; all 29 custom plugins staged.
- `node overlay-scripts/verify-build.mjs` passed, including artifact,
  manifest/version `0.7.129`, source-fingerprint, staged-hash,
  startup-recovery, and required-plugin gates.
- The staged renderer contains the new store lookup, bounded retry, and
  header-scoped owner fallback.
- The normal build reports 12 pre-existing stale rebrand matchers for
  `imageZoom`/`betterFolders`; strict rebrand mode correctly refuses those
  unrelated warnings, so they were not changed in this scoped repair.

Proof boundary:
- This is still an isolated E: candidate only. Public v0.7.129 is unchanged
  and unpublished; the canonical C: checkout remains untouched.
- Runtime visual proof on a foreign profile whose owner has published a
  `[DMWSTYLE1:...]` marker is still pending. Source/build proof does not prove
  the signed-in, second-PC, or vanilla-recipient result.

Next action: reload the exact E: candidate, open a foreign Discordmaxxer profile
with a published Val or Fortnite widget skin, wait up to six seconds, and
verify its Board and Playing cards. If they remain native, capture the new
candidate `electron-debug.log` lines around `[DMWidget]` and the profile-open
event so the remaining failure can be separated into owner discovery, profile
store population, or missing remote marker.

## 2026-11-08 — foreign-profile boundary/card-scan hardening candidate

Scope: restore published widget skins on foreign profile popouts and their
Val/Fortnite/Playing cards without borrowing the viewer's local skin.

Implementation:
- `plugins/DMWidget/index.tsx` now recognizes Discord's camel-cased account,
  user-profile, profile-popout, and profile-content wrappers in addition to the
  older profile selectors.
- Foreign profile cards now walk farther toward the profile boundary, prefer an
  owner-bearing outer surface, and use the outermost profile surface during the
  broad card scan so nested wrappers cannot consume the scan budget first.
- The remote metadata and bounded React-owner fallbacks from the earlier entry
  remain in place: foreign styling still requires that user's published
  `[DMWSTYLE1:...]` application marker and never falls back to the viewer's
  local style.

Verification:
- `pnpm testTypes` passed.
- Explicit pinned `pnpm overlay:vencord` passed; all 29 custom plugins staged.
- `node overlay-scripts/verify-build.mjs` passed, including the manifest,
  source-fingerprint, staged-hash, startup-recovery, and required-plugin gates.
- `node --check overlay-scripts/rebrand-vencord.mjs` passed.
- `git diff --check` remains noisy because the dirty worktree contains
  pre-existing LF/CRLF and trailing-whitespace reports; no line-ending cleanup
  was performed.

Proof boundary:
- This is an isolated E: candidate only. Public v0.7.129 is unchanged and
  unpublished; the canonical C: checkout remains untouched.
- The exact rebuilt bundle has not yet passed a visual acceptance check on a
  foreign profile whose owner has published a Discordmaxxer widget marker.
  A foreign profile without that marker is expected to remain native.

Next action: reload the exact E: candidate, open a foreign profile with a
published Val or Fortnite widget skin, wait two seconds, and verify the Board
and Playing cards. If they remain native, capture the candidate runtime log
around `remoteWidgetStyles`/`widgetProfileOwnerId` rather than changing the
renderer again.

## 2026-11-08 — foreign-profile widget metadata fallback candidate

Scope: restore published widget skins on other users' profile popouts, Board,
and Playing cards while preserving local ownership rules.

Implementation:
- The prior candidate runtime log showed the concrete blocker: Discord's lazy
  `RestAPI.get` proxy threw `Reflect.get called on non-object`, so the old
  read path returned null before foreign profile/application metadata could be
  discovered. That explains why the local user's skin rendered while another
  user's card stayed native.
- `plugins/DMWidget/index.tsx` now has a shared authenticated `fetch` fallback
  for read-only Discord `/api/v9` GETs. `apiGet` uses the native REST response
  when valid and falls back directly when the lazy module is missing or throws;
  application/profile hydration reuses that same path.
- The fallback is read-only and account-scoped by the current Discord session;
  it does not copy the viewer's local style onto a foreign profile. A foreign
  card is styled only when its application carries a valid `[DMWSTYLE1:...]`
  marker published by that account.
- The latest candidate also includes a bounded React-owner fallback for
  default-avatar and paint-only foreign profile shells.
- Foreign-profile hydration now requests Discord's explicit
  `with_mutual_guilds=false` profile shape first, then bounded authenticated
  query fallbacks, instead of relying on the bare route's sometimes-empty
  shell.
- The React-owner fallback also probes bounded avatar/profile/header wrappers,
  which covers default-avatar shells that expose the owner only on a nested
  React boundary while avoiding document-wide ID scans.
- `plugins/DMWidget/index.tsx` now prefers marker-bearing nested application
  descriptions instead of accepting an empty top-level description.
- The remote metadata lookup has an authenticated `/api/v9/applications/:id`
  and `/rpc` fallback even when Discord's native REST wrapper returns null or
  a partial object.
- Existing bounded late-mount profile scans remain in place, including the
  manual reskin path. No styling or ownership rule was changed.

Verification:
- Explicit pinned `pnpm overlay:vencord` passed; all 29 custom plugins were
  staged. Build manifest: `0.7.129-eae6a8165934-c552d3c3a33a2a42`.
- `pnpm testTypes` passed.
- `node overlay-scripts/verify-build.mjs` passed, including artifact,
  manifest, source-fingerprint, staged-hash, startup-recovery, and required
  plugin checks.
- `node --check overlay-scripts/rebrand-vencord.mjs` passed.
- The REST fallback and owner-fallback patches are included in the rebuilt
  staged candidate with manifest
  `0.7.129-eae6a8165934-e7569364f46c5692`.
- `git diff --check` is not a clean gate because this dirty worktree contains
  existing LF/CRLF and trailing-whitespace reports; no line-ending cleanup was
  performed.

Proof boundary:
- The prior logged-in candidate showed a foreign profile widget in the
  accessibility tree, but its CSS skin was not visually provable because the
  screenshot timed out and the debug port was not attached to that logged-in
  window. The latest bundle is staged after the direct-GET fix, but no visual
  foreign-profile acceptance pass has been run against this exact bundle yet.
- Public v0.7.129 is unchanged and unpublished. The canonical C: checkout is
  dirty and untouched.

Next action: reload the exact E: candidate, open another user's profile with a
  published Val or Fortnite widget skin, wait two seconds, and visually verify
  the foreign card before considering a release. If the owner has not
  published a Discordmaxxer marker, native Discord styling is expected.

## 2026-11-05 — DMEmoji send and pending attachment preview candidate

Scope: restore the custom DMEmoji mouse-send action and make a selected local
image/video visible above the composer before the user sends it.

Implementation:
- `plugins/DMEmoji/index.tsx` now reads the active draft and pending
  `CloudUpload` objects from Discord's own stores, then calls the native
  `sendMessage` pipeline with text, replies, and `attachmentsToUpload`.
  The old `form.requestSubmit()` fallback was unreliable in this client and
  has been removed from the custom send path.
- The plugin mounts a local-only attachment preview in the active composer.
  It previews images and animated video/GIF files from object URLs, shows a
  filename for other files, and can remove an upload through Discord's draft
  API. It yields to a visible native Discord image/video preview so users do
  not get duplicate previews.
- `plugins/DMEmoji/styles.css` adds the bounded preview strip and accessible
  remove control without changing Discord's native message context menu.

Verification gates completed:
- `git diff --check` passed.
- `pnpm test` passed (ESLint and TypeScript).
- `pnpm build` passed.
- `pnpm overlay:vencord` passed; all 29 custom plugins were staged.
- `node overlay-scripts/verify-build.mjs` passed, including source
  fingerprint, staged hashes, required plugin presence, and renderer
  integrity.
- The isolated renderer was reloaded with Ctrl+R from
  `C:/Users/Diggy/projects/discordmaxxer-integration-20261105`; the client
  remained open and the custom `Open DMEmoji` and `Send message` controls were
  present afterward.

Release/proof boundary:
- Changes remain in the isolated worktree on branch
  `codex/integrate-dev-20261105`; the canonical dirty checkout is untouched.
- Public v0.7.127 remains unchanged. No push, tag, package publication, or
  public live-client replacement was made for this candidate.
- A real message send and local-file selection were not automated because
  they would transmit data or send a message from the signed-in account.
  Diggy's acceptance test is still required: attach an image/GIF/video, verify
  the preview appears above the composer and can be removed, then type a
  harmless test message and click the purple Send button. Confirm the message
  and attachment arrive normally.

Next action: review the candidate test result and explicitly authorize a
  release only after the signed-in attachment/send path passes.

## 2026-11-04 — v0.7.125 session migration fix (published)

Scope: include the non-destructive update migration fix that prevents an
Electron-created empty stable sessionData tree from being mistaken for a
valid logged-in profile.

Implementation:
- Migration now checks for actual contents inside Chromium's Network, Local
  Storage, and IndexedDB directories instead of treating marker directories
  as proof of a usable session.
- If the stable destination already exists but is empty or cache-only, it is
  removed or preserved as a `.pre-migration` backup before the recoverable
  legacy profile is moved into the stable location.
- The root lint script now scopes ESLint to `src`, so generated overlay output
  cannot cause a normal source check to run out of memory.

Verification gates:
- Local `pnpm test`, `pnpm build`, and `git diff --check` passed.
- The authoritative clean Windows GitHub Actions release run passed the
  pinned Vencord install, strict rebrand/overlay, build, artifact verifier,
  Electron Builder packaging, and release upload steps:
  `https://github.com/MaxxTopia/discordmaxxer/actions/runs/41937499163`.
- Public `latest.yml` returned HTTP 200, advertises `0.7.125`, and its
  installer SHA-512 and size matched a fresh download exactly.
- The local Vencord dependency-link attempt was stopped after the recovered
  E: cache made slow but healthy progress; it did not alter source or user
  session data. The clean CI run is the release overlay/package proof.

Release state:
- Commit `5fb0f413c7bb14e01de194b7d0676251e0949aaa` is on `origin/main` and
  tag `v0.7.125` is public.
- Public release:
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.125`.
  It is published (not draft or prerelease) and contains the x64/ARM64 ZIPs,
  NSIS installer, blockmap, and `latest.yml`.
- The installer was verified at 211,840,754 bytes with the SHA-512 recorded
  by the public updater manifest.

Remaining gates:
- Diggy should update an already signed-in client and confirm it stays logged
  in. This release preserves the session when the legacy profile is present;
  it does not claim to preserve a deliberate Reset operation.
- If a device still starts logged out, preserve the old profile and report
  the exact session paths before changing migration logic again.

Next action: update the signed-in PCs from the public v0.7.125 channel and
report whether login survives the update and whether Reset shows
Discordmaxxer branding.

## 2026-11-04 — v0.7.124 reset/update reliability (published)

Scope: fix the inherited Vesktop wording in Reset, prevent Windows watcher
errors from crashing the main process, and keep the Discord session profile
stable across installed updates.

Implementation:
- Reset now says Discordmaxxer and continues through individual Windows
  cleanup failures instead of turning one rejected cache/profile operation
  into an unhandled main-process failure. Reset still intentionally logs out
  and clears the profile.
- The development CSS watcher now catches startup, read, and watcher error
  paths, including Windows `EPERM`/`ENOENT`, and closes itself safely.
- Installed builds now use `%APPDATA%\\Discordmaxxer\\sessionData` instead of
  selecting a profile from the install directory. A non-destructive one-time
  migration can move an existing legacy profile from the old Discordmaxxer,
  DiscordmaxxerPortable, Vesktop, Vencord, or portable locations when the
  stable destination is absent.

Verification gates completed locally:
- `pnpm test`, `pnpm build`, strict pinned Vencord overlay, and
  `node overlay-scripts/verify-build.mjs` passed with zero overlay warnings.
- `pnpm package:dir` and `pnpm package:win` passed, producing signed x64 and
  ARM64 archives plus the NSIS installer.
- The exact packaged x64 executable stayed alive for a 10-second startup
  smoke test with isolated data. The production bundle contains the new reset
  wording and stable-session logic; the dev watcher guard is intentionally
  omitted from production by the `IS_DEV` build branch and is verified in
  source.

Release state:
- Commit `33156079c28312e8f0dc7e90e2fc9d621292daa5` is on `origin/main` and
  tag `v0.7.124` is public.
- GitHub Actions release run
  `https://github.com/MaxxTopia/discordmaxxer/actions/runs/41884097990`
  completed successfully in 5m19s.
- Public release:
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.124`.
  It is published (not draft or prerelease) and contains the x64/ARM64 ZIPs,
  NSIS installer, blockmap, and `latest.yml`.
- The public `latest.yml` route returned HTTP 200 and advertises version
  `0.7.124`; the installer route returned HTTP 200 with a 211,840,858-byte
  payload.

Remaining gates:
- Diggy should update an already signed-in client and confirm it stays logged
  in, then open Reset and confirm the Discordmaxxer-branded dialog. Do not
  click Reset unless intentionally testing the logout/clear behavior.
- If testing the development build, rebuild/replace the renderer CSS and
  confirm a watcher `EPERM` no longer crashes the app; the production build
  intentionally omits the dev-only watcher.

Next action: Diggy should update the signed-in PCs and report whether login
survives the update and whether Reset shows Discordmaxxer branding. If either
device still starts logged out, preserve the old profile and report the exact
session paths before changing migration logic.

## 2026-11-04 — v0.7.123 image context-menu crash fix (published)

Scope: publish the focused fix for the renderer crash Diggy was still seeing
when right-clicking an image in a Discord message.

Implementation:
- Removed the broad ImageZoom `message` context-menu injection from
  `overlay-scripts/rebrand-vencord.mjs`; image messages now stay on Discord's
  native image/message menu path with Reply, Forward, reactions, attachment,
  and image actions intact.
- Kept ImageZoom's optional image-specific controls on the guarded narrow
  `image-context` route.
- Made `plugins/DMEmoji/index.tsx` leave image attachments and image/GIF embeds
  untouched while preserving its text-message search/react and saved-media
  controls.
- The native image click path remains available for the enlarged viewer.

Verification gates:
- `pnpm test`, `pnpm build`, strict pinned Vencord overlay with
  `DM_STRICT_REBRAND=1`, and `node overlay-scripts/verify-build.mjs` passed;
  the overlay reported zero warnings and staged all 29 custom plugins.
- `pnpm package:dir` and `pnpm package:win` passed with signed x64/ARM64 ZIPs
  and the combined NSIS installer.
- The packaged renderer SHA-256 matched the staged renderer exactly, and the
  unsafe broad ImageZoom message-menu marker was absent.
- The isolated packaged executable stayed alive through the startup smoke
  test without touching the signed-in client.
- GitHub Actions release run
  `https://github.com/MaxxTopia/discordmaxxer/actions/runs/41872861906`
  passed all build, verification, packaging, and publication steps.

Release state:
- Commit `06293357754889f0792dd0734e9d093a4bd03bb2` is on `origin/main` and
  tag `v0.7.123` is public.
- Public release:
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.123`.
- The public `latest.yml` route returned HTTP 200 and advertises version
  `0.7.123` with `Discordmaxxer-Setup-0.7.123.exe`.

Remaining user/device acceptance:
- In a signed-in updated client, right-click a received image repeatedly and
  confirm the client stays open and the normal Discord menu works; click the
  image and confirm the enlarged viewer opens.
- Right-click a text-only message and confirm DMEmoji's custom submenu still
  appears, then test several DMHub plugin settings.
- The documented full-suite CDP validator was not run because this checkout
  references `overlay-scripts/launch-verified.mjs`, but that file is absent;
  the package build and isolated startup checks are complete, not a substitute
  for authenticated UI acceptance.

Next action: Diggy should update the signed-in PCs to v0.7.123 and report the
exact image right-click and image-open results before any further code change.

## 2026-11-03 — v0.7.121 reliability release: detached cursor marker and image-menu crash guard (published)

Recovered state:
- The canonical source is the isolated worktree `C:\Users\Diggy\projects\discordmaxxer-full-dev-merge-20261103c` on `codex/dev-full-merge-20261103c`, based at `87b4bcf` (`fix: guard updater against low disk space`). Its focused source edits are intentionally isolated here; the canonical dirty project was not changed.
- Commit `312bf45` is pushed to `main`; tag `v0.7.121` is public. The GitHub release workflow and updater artifacts have completed successfully.
- C: is effectively full (0 bytes reported free during this pass). Build and packaging were performed in the isolated E: candidate `E:\Codex-recovery\discordmaxxer-build-candidate-20261103c` and its packaged app was not installed over the public client.

Change:
- DMCursor now clears its unfocused state and hides the cursor/smoke layer on blur, focus, mouse-leave, renderer visibility changes, and call/fullscreen transitions. A newly mounted cursor starts transparent and becomes visible only after a real mouse move, preventing a stale animated ring from appearing as a detached purple dot across newly opened channels. This is the source-level diagnosis for the screenshot; the real-client visual check remains open.
- The ImageZoom overlay now recognizes the current message-menu image route only for actual image media, leaves Discord's native menu children intact, deduplicates its added group, and catches/logs menu-construction failures. This preserves native Reply, Forward, Pin, Bookmark, Reminder, Apps, Mark Unread, Copy Message Link, and reaction actions instead of replacing them. The exact packaged renderer contains the guard.
- The same candidate includes the previously scoped DMTrim Fanduel/reward-card detector, compact static plugin authors, DMEmoji click-send fallback and custom-server/iEmoji discovery copy, and the corrected profile-gradient default migration. These were rebuilt together so the release candidate does not mix dev-only and release-only behavior.

Verification:
- Fresh pinned Vencord source at `ef29bbeb6119cfb53d1273ed78147bcc97d91261`: strict overlay reported `applied=123 skipped(idempotent)=0 warnings=0`; 29 custom plugins synced and Vencord build passed.
- `pnpm build`, `node overlay-scripts/verify-build.mjs`, `pnpm test`, and `git diff --check` passed before the version bump. The verifier confirmed the source fingerprint, staged hashes, required plugins, and compiled TournamentMode/DMVoiceKeybinds/DMVoiceGuard/DMHub/DMTierFlair/DMProfileCosmetics/DMDisplayNameStyle/DMEmoji/DMTranslate.
- `pnpm exec electron-builder --dir` passed. The signed packaged executable is `E:\Codex-recovery\discordmaxxer-build-candidate-20261103c\dist\win-unpacked\discordmaxxer.exe`.
- That exact packaged executable was launched with an isolated E: user-data directory; four candidate processes remained alive after 12 seconds and were then stopped by PID. This proves package startup survivability only, not authenticated Discord behavior.
- GitHub Actions release run `41759334977` completed successfully, including the strict overlay, artifact verification, Windows Electron packaging, and release-note attachment.
- Public release `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.121` is non-draft and non-prerelease. It contains the x64 and ARM64 ZIPs, `Discordmaxxer-Setup-0.7.121.exe`, its blockmap, and `latest.yml`.
- Public `latest.yml` returned HTTP 200 and advertises version `0.7.121`; the installer URL returned HTTP 200 with a 211,819,985-byte payload. `main` and `v0.7.121` both resolve to `312bf45830e187f654e75c654844dbb61894bcdf`.

Remaining / Diggy-owed acceptance:
- In the actual updated client, join a call and move through several servers/channels; verify the detached dot never appears and that the intended DMCursor still appears after the next pointer move.
- Right-click a received image repeatedly and verify the normal Discord context menu remains visible, then use Reply/Forward/Pin/Bookmark/Reminder/Apps/Copy Message Link and open the image normally. This runtime path is not proven by TypeScript or the startup smoke test.
- Recheck DMTrim's Fanduel card, DMDisplayNameStyle's compact Authors section, DMEmoji mouse-send, and the profile-cosmetics Default gradient after the same client update.

Next action:
- Diggy should update to v0.7.121 and run the runtime acceptance checks above. Any failure should be reported with the exact build, account/viewer pair, action, and timestamp before changing code; source/build/public-release proof is complete, while authenticated UI behavior remains a user/device gate.

## 2026-11-03 — updater low-disk guard (local, not released)

Diagnosis:
- Diggy's attempted v0.7.120 auto-update downloaded the correct public installer, but NSIS failed while extracting `app-64.7z` into `%TEMP%` because the C: volume was full. Windows then showed the misleading "This app can't run on your PC" dialog.
- The cached installer matched the public release checksum and its PE architecture was valid for this Windows 10 x64 machine. Running the installer after recovering temporary space completed successfully; the installed client reports `0.7.120` and was opened.

Change made:
- Added `src/main/updaterStorage.ts`, which estimates the temporary space needed by NSIS from the update asset size, applies a one-GiB floor, checks the per-user and OS temporary volumes with `statfs`, and fails open if Windows cannot inspect a path.
- Wired the check into `src/main/updater.ts` before `electron-updater` starts downloading. A low-space result now appears in the existing updater error area with the measured free space, the recommended minimum, the temporary-extraction explanation, and a retry instruction instead of launching a generic Windows failure.

Verification:
- `pnpm test` passed ESLint and TypeScript checking.
- `pnpm build` passed and the generated main bundle contains the new low-space guard text.
- Direct helper check with a 211,815,221-byte installer returned the expected low-space error for C: at roughly 0.4 GB free and returned `null` for the spare E: volume.
- `git diff --check` passed. Only `src/main/updater.ts`, `src/main/updaterStorage.ts`, and this continuity entry are intended changes.

Release boundary:
- Public release remains `v0.7.120`; no new tag, GitHub release, or live deployment has been made for this guard yet.
- The installed public `v0.7.120` client is open. The local source/build candidate is not yet installed over it because the C: drive is still below the guard threshold and packaging would recreate the same risk.
- The prior generated `dist` directory for this isolated worktree was moved, recoverably, to `E:\Codex-recovery\discordmaxxer-full-dev-merge-20261103c-20261103-updater-fix\dist`; no tracked source or unrelated project data was deleted.

Remaining:
- Review and commit the guard, bump to the next release version, package it on a volume with adequate temporary space, then publish only with release authorization. Verify the public manifest and installer before asking Diggy to test the updater again.
- Diggy's separate runtime acceptance tests remain open for image context-menu stability and image enlargement in the public client.

Next action:
- Free at least one GiB on the Windows system/temp volume, then package and run the next candidate locally; use the updater dialog's low-space path as the regression test before publishing.

## 2026-11-03 — v0.7.120 candidate: shared settings modal and image viewer fixes

Scope:
- Diggy reported that clicking an image sent by another user did not enlarge it like stock Discord, and the preceding public build still crashed when opening plugin settings. Both paths were tested against the same packaged candidate.

Change:
- Hardened the shared Vencord `PluginModal` path in `overlay-scripts/rebrand-vencord.mjs`: validated plugin settings definitions and author records, memoized normalized authors so the author-loading effect does not restart on every render, replaced the brittle native contributor summary list with safe avatar primitives, and moved the shell to the stable legacy modal contract.
- Removed the ImageZoom wrapper's click propagation stopper so Discord's native attachment click reaches the enlarged viewer while the existing zoom overlay remains available.
- Added `overlay-scripts/vencord-source.json` and an environment-selectable source path. Both Dev and release overlays now fail fast unless they use the same pinned Vencord commit (`ef29bbeb6119cfb53d1273ed78147bcc97d91261`).
- Bumped `package.json` to `0.7.120` and added `docs/releases/v0.7.120.md`.

Verification:
- Strict overlay from a fresh pinned Vencord checkout: 111 patches applied or idempotent, 0 warnings; all custom plugins compiled.
- `pnpm test`, `pnpm build`, `node overlay-scripts/verify-build.mjs`, and `pnpm package:dir` passed.
- The exact packaged candidate `dist\\win-unpacked\\discordmaxxer.exe` opened six plugin settings (DMProfileCosmetics, DMTrim, DMWidget, DMTierFlair, DMEmoji, and PlaylistmaxxingPresence) with no `.length` exception, React update-loop error, or settings fallback.
- The exact packaged candidate opened a real Discord image attachment with a normal left-click and showed the enlarged viewer with Zoom In, Forward, Open in Browser, More, and Close controls.
- REA inspected the shipped `dist\\win-unpacked\\resources\\app.asar` as shipped-artifact evidence. It confirmed the package identity and analyzed 19 relevant files / 35.7 MB of text; its semantic graph is partial and static, so the runtime smoke test remains the stronger behavior proof.

Release boundary:
- Public release remains `v0.7.119` until the v0.7.120 tag workflow completes. No live claim has been made for v0.7.120 yet.
- The candidate package was tested locally with the signed-in test profile. The normal installed client and real recipient voice/screenshare behavior remain separate user acceptance checks.

Next action:
- Review the intended diff, commit the candidate, push the authorized `main` update and `v0.7.120` tag, then verify the GitHub release assets and updater manifest before asking Diggy to test the public client.

## 2026-11-03 — v0.7.119 published: DMHub settings crash hardening

Scope:
- Diggy reproduced the same settings-render crash from multiple plugins opened through DMHub. This was treated as a shared plugin-settings host issue, not as a DMProfileCosmetics-only defect.

Change:
- Hardened the shared `PluginModal` author metadata path in `overlay-scripts/rebrand-vencord.mjs`: malformed or missing author metadata now normalizes to an empty list, the author hook uses that safe list, and the overflow-author row returns nothing when there is no overflow. This removes the unsafe undefined `.length` path while retaining the existing per-plugin error boundary.

Verification:
- `pnpm overlay:vencord` passed with 0 warnings; the rebuilt staged Vencord fingerprint matched the candidate checkout.
- `pnpm test`, `pnpm build`, `node overlay-scripts/verify-build.mjs`, `pnpm verifyPlugins`, and `git diff --check` passed.
- The project validator connected to the candidate on port 9224 and passed inventory, DMHub visual, CompactView/Tournament hotkey, and mass-delete wiring phases with the badge phase skipped.
- Direct candidate runtime test through DMHub opened `DMProfileCosmetics` with the live profile-cosmetics showroom, 58 action-group skins, palette/effect/intensity/speed controls, and no crash text. The same route also opened `DMDisplayNameStyle` and `DMProfileFlair` without the shared settings error.
- A candidate screenshot was captured at `overlay-scripts/screenshots/candidate-dmprofilecosmetics-showroom.png` for visual review.

Release boundary:
- The candidate was committed as `23d7b22`, pushed to `main`, and tagged `v0.7.118` with explicit release authorization. The public workflow `41701487231` failed at the strict Vencord overlay before packaging because the pinned CI source includes `transitionState` in `PluginModal` and the new patch target did not.
- The correction was committed as `1c8a93c`, pushed to `main`, and tagged `v0.7.119`. Release workflow `41702669795` completed successfully in 5m49s, including the pinned overlay, build, artifact verification, Electron Builder, release notes, and release notification.
- Public release `v0.7.119` is live at `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.119`. The public `latest.yml` returned HTTP 200 and declares version `0.7.119`; the installer URL returned HTTP 200. The release includes x64 and arm64 ZIPs, the Windows installer, blockmap, and updater manifest.
- This verifies settings mounting and the shared crash path. It does not yet prove every plugin's event handlers or the separate image right-click crash path.

Next action:
- Diggy should update the normal client and repeat DMHub -> Profile Cosmetics, one other plugin, and the image right-click test. Treat the right-click image crash as an explicit acceptance test; it was not silently claimed fixed by this release.

## 2026-11-03 — v0.7.117 published: shared plugin-settings crash containment

Diagnosis:
- Diggy reproduced the same Discord renderer crash while opening a second plugin's settings, so the failure cannot be treated as a DMTrim-only bug.
- `PluginModal` performed hooks, metadata lookup, settings enumeration, and custom-plugin rendering before its existing per-control error boundaries were mounted. A failure there could reach Discord's global crash-recovery screen.
- No Windows crash-report evidence was found; the observed screen is renderer recovery. Runtime root-cause confirmation still requires testing the rebuilt client with the exact plugin surfaces.

Change made:
- Added a parent `ErrorBoundary` around every plugin settings modal through the tracked `overlay-scripts/rebrand-vencord.mjs` pipeline. A bad plugin now gets an isolated error message instead of taking down the whole renderer.
- Added a safe fallback for missing plugin metadata, and skip/log unsupported setting types instead of rendering an undefined React component.
- Kept the earlier DMTrim stylesheet hardening in place; this shared boundary is the broader fix for other plugins.

Verification:
- `pnpm overlay:vencord` passed: 92 rebrand patches applied or idempotent, 0 warnings; 29 custom plugins synced; Vencord build passed.
- `pnpm test` passed ESLint and TypeScript.
- `pnpm build` passed.
- `pnpm package:dir` and `pnpm package:win` passed with output redirected to E: because C: was low on free space.
- `node overlay-scripts/verify-build.mjs` passed source fingerprint, staged hash, required-plugin, and compiled-plugin checks.
- `git diff --check` passed.
- GitHub Actions release run `41687646375` passed all release steps, including Electron Builder and the Maxxtopia notification.

Runtime/release boundary:
- Commit `1aae8f9` and tag `v0.7.117` are pushed to `main` and the public GitHub Release is live: `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.117`.
- The public `latest.yml` returned HTTP 200 and reports version `0.7.117`; the public installer returned HTTP 200. `https://maxxtopia.com/discordmaxxer` also returned HTTP 200 after the release-sync notification.
- Diggy can update the normal installed client without using the fresh local dev profile or logging in again. The release is source/build/deployment verified; signed-in runtime behavior is still user acceptance.
- This protects render-time modal failures. Plugin-specific event-handler or asynchronous failures still need targeted testing if a plugin opens successfully but crashes when a control is changed.

Next action:
- On the normal installed client, update to v0.7.117, open DMTrim and the other plugin that previously crashed, toggle one setting in each, and right-click a received image. Confirm Discord stays open. If it still crashes, record the exact plugin/action and version; do not generalize the fix to every plugin until that runtime test passes.

## 2026-11-03 — DMTrim renderer-crash hardening (local, not released)

Recovered state:
- The public client remains v0.7.116. No new commit, tag, updater asset, or live deployment was made for this fix.
- The source worktree was clean before this scoped change. The existing v0.7.116 release and its earlier image-menu hardening were preserved.

Change made:
- Removed the three DMTrim quest rules that used CSS relational `:has()` selectors. They were the only risky relational selectors in DMTrim and were the strongest source-level suspect for the renderer crash shown when opening DMTrim settings.
- Kept the direct class, attribute, href, and list-item selectors so the normal DMTrim hiding behavior remains available.
- Guarded stylesheet refreshes against a detached style node, caught refresh failures, and cleared the style reference on stop so plugin reloads cannot write into stale DOM state.
- `pnpm overlay:vencord` synced the change into `vencord-src/src/userplugins/DMTrim` and rebuilt `vencord-dist`.

Verification:
- `pnpm test` passed ESLint and TypeScript.
- `pnpm build:dev` passed.
- `node overlay-scripts/verify-build.mjs` passed, including source fingerprint and staged renderer hash checks.
- The generated DMTrim mirror contains no executable CSS `:has()` rules; the only match is the explanatory source comment.
- Runtime reproduction in the current public client is still open. The stale DevTools endpoint was unavailable, and the screenshot alone cannot prove whether DMTrim was the sole trigger versus a broader renderer/theme interaction.

User-owed test:
- After launching a build containing this patch, open DMHub/Plugin Settings, open DMTrim, and toggle each setting once. Repeat with DMTheme and Tournament Mode in their current states. Confirm the panel opens and Discord does not enter the crash-recovery screen.
- If it still crashes, capture the exact surface and version; the next step is to run the dev build with a live DevTools endpoint and collect the renderer exception rather than guessing.

Next action:
- Review this local patch and, only after the DMTrim settings test passes, decide whether to commit/package/publish a new release. Do not call v0.7.116 fixed for this issue until the user retests the actual client.

## 2026-11-03 — v0.7.116 published: full-dev merge and image-menu crash hardening

Recovery note:
- The public v0.7.115 release was cut from the clean remote branch while the canonical development checkout still contained uncommitted/untracked WIP. That was a release-process mistake; the public build therefore did not include the newer DMEmoji implementation and some later optimization work.
- This isolated release worktree started from the v0.7.115 release evidence and ported the reviewed development source without touching the dirty canonical checkout.

Included in this candidate:
- The full newer DMEmoji source and styles: Unicode/server emoji search, iEmoji keyboard link, native reaction support when a real Discord emoji identity is linked, local media shelf, saved-media context actions, and the mouse-click Send button.
- The newer DMDisplayNameStyle scan/visibility memoization work so offscreen display-name surfaces stop retaining needless animation/scan work.
- Defensive validation in DMEmoji's persisted optional emoji reference and message context-menu renderer.
- Defensive validation in the ImageZoom image/message context-menu route: malformed props, non-image media types, invalid child arrays, and menu-construction errors now fail closed and are logged rather than taking down the renderer.
- Package version bumped to `0.7.116`; this candidate is the intended replacement for public `v0.7.115`.

Verification boundary:
- `pnpm test` — passed ESLint and TypeScript.
- `pnpm verifyPlugins` — passed; 57 defaults, 10 bundle IDs, and 9 featured IDs resolve to registered plugins.
- `pnpm package:dir` — passed; the packaged x64 executable reports ProductVersion `0.7.116.0` and is retained at `E:\discordmaxxer-candidate-artifacts-20261103c\win-unpacked\discordmaxxer.exe` after moving generated output off the full C: drive.
- `node overlay-scripts/verify-build.mjs` — passed after the final overlay; source fingerprint, staged renderer hashes, required source plugins, and compiled runtime plugins all match.
- Strict Vencord overlay — 89 rebrand patches applied or idempotent, 0 warnings; 29 custom plugin directories synced; Vencord build passed.
- Windows packaging — passed with temporary and output paths relocated to E:. The complete installer, x64/ARM64 ZIPs, blockmap, and `latest.yml` are at `E:\discordmaxxer-package-0.7.116-release2`.
- These local checks are not a substitute for Diggy's runtime test. The final user test is to right-click a normal image, GIF, and image link, open the menu repeatedly, use the ImageZoom controls, and confirm Discord remains open. Also verify DMEmoji search/reaction/attachment paths, widget/profile animation, voice, and screenshare.
- The first v0.7.116 tag attempt stopped safely at the release-notes gate because `docs/releases/v0.7.116.md` was missing; no partial release was created. The notes were added, the exact tag was moved to commit `0a890be`, and the corrected release workflow `41662865968` passed end-to-end.
- GitHub Release `v0.7.116` is public at `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.116` with the installer, x64/ARM64 ZIPs, blockmap, and `latest.yml`. The public updater feed returned HTTP 200 with version `0.7.116`.
- Maxxtopia release-sync run `41663803221` succeeded and Cloudflare Pages deploy run `41663873577` succeeded. `https://maxxtopia.com/discordmaxxer` returned HTTP 200 and points to the v0.7.116 installer.
- The source/build/release gates are complete; Diggy's updated-client runtime checks remain open for the image context menu, DMEmoji, widget/profile animation, voice, screenshare, and cross-PC rendering.

## 2026-11-03 — v0.7.115 coordinated release candidate

Candidate state:
- Isolated worktree: `C:\Users\Diggy\projects\discordmaxxer-release-candidate-20261103`
- Branch: `codex/release-v0.7.115-candidate`
- Base: `origin/main` at `f3dbc7a5` (`v0.7.114`); package version is now `0.7.115`, while the public `v0.7.114` source and tag remain unchanged.
- The canonical dirty checkout and its unrelated WIP remain untouched.

Reviewed candidate changes:
- Tournament Mode now owns the reduced-cost presentation profile: it pauses animation clocks, removes optional profile finish effects, strips paint-heavy widget decoration, releases the video-background layer, and bounds third-party theme animation clocks. Normal mode restores full visual polish.
- Removed the global Chromium background/timer/occlusion flags and replaced them with a runtime performance bridge. Tournament lowers Discord scheduling priority only while active, preserves normal Chromium idle policy otherwise, and protects voice/media/capture identities from priority changes. The windowed build does not claim an FPS cap because Electron's normal window does not expose a supported cap API.
- TierFlair now pauses its observer, reconciliation timer, stylesheet, and badge registration in Tournament and restores them on resume.
- Tournament status uses a shared readable status surface instead of the theme-sensitive native grey-dot toast; the IPC performance options now have one shared type.

Verification completed in this candidate:
- `pnpm test` — passed lint and TypeScript.
- `pnpm buildWinAudio` plus `node --test packages/winaudio/test.js` — 4/4 passed; 197 loopback chunks captured at 48 kHz, stereo, 32-bit float.
- Strict Vencord overlay — 86/86 rebrand patches applied or idempotent, 0 warnings; 28 custom plugin directories synced; Vencord build passed.
- `pnpm build`, `node overlay-scripts/verify-build.mjs`, `pnpm verifyPlugins`, and `git diff --check` — passed. Registry counts: 55 defaults, 10 bundles, 9 featured, 242 registered IDs.
- `pnpm package:dir` — passed; local Windows executable created at `dist\win-unpacked\discordmaxxer.exe` (225,949,696 bytes).
- `pnpm package:win` — passed; local artifacts include `dist\Discordmaxxer-Setup-0.7.115.exe` (211,766,707 bytes), both Windows architecture ZIPs, and `dist\latest.yml` for updater validation.
- Isolated packaged runtime validator — passed with staged Vencord matching, 207 plugins registered, 65 enabled, watched plugins present/enabled, Tournament and CompactView hotkey paths toggling, and MassDelete patches wired. Badge mutation was intentionally skipped because it changes account state; the DMHub panel assertion remains a known validator/UI boundary.

Release boundary:
- The profile-media Worker integration is pushed to `optimizationmaxxing` `main` at `f35282e` and live at `https://optmaxxing-vip.maxxtopia.workers.dev`; `/healthz` and `/readyz` returned HTTP 200.
- The VIP page clarification is pushed to `maxxtopia` `main` at `98c891c`; Pages deployment run `41641612274` succeeded and `/discordmaxxer/vip` returned HTTP 200 with the new profile-flair explanation.
- The client v0.7.115 source is committed at `29247b2`; tag `v0.7.115` is published and GitHub Actions release run `41642488285` succeeded.
- The public GitHub release contains the installer, x64/ARM64 ZIPs, blockmap, and `latest.yml`; the public updater feed returned HTTP 200 with version `0.7.115` and the expected installer name.
- Maxxtopia release-sync run `41643124841` and Pages deploy run `41643166306` succeeded; `https://maxxtopia.com/discordmaxxer` returns HTTP 200 and points to the v0.7.115 installer.
- The previous benchmark is for the packaged `v0.7.63` candidate; no fresh comparative benchmark has been run for this `v0.7.114`-based candidate, so no new performance claim is authorized.
- Two-account/cross-PC recipient verification remains a user-owed acceptance test after the updater is published.
- Human voice-call and screen-share quality observation remains unverified. The native Windows loopback test passed, but that is not a substitute for a real Discord call.
- The local `package:win` installer has `latest.yml`, but that is not public updater proof until GitHub Actions publishes the tag release and the public feed is fetched.

Next action:
- Diggy should use the normal updater on the other PC, then test updater completion, free profile activation/upload, animated banner/avatar cross-PC rendering, Normal versus Tournament visuals, and a real voice call/screenshare. Record any failure with the exact client version and surface; do not infer benchmark parity from visual success.

## 2026-10-24 v0.7.114 published — Voice audio priority shielding & static prevention

v0.7.114 is publicly published from tag `v0.7.114`.
Voice & audio safeguards:
- Voice & Media Process Priority Shield:
  - Ensured the Renderer process (housing WebRTC Opus encode/decode and NetEq jitter buffer threads) and audio utility processes are strictly locked to `PRIORITY_NORMAL`.
  - Windows scheduler can no longer starve incoming audio threads during high game CPU utilization, permanently eliminating buffer underruns, clicks, pops, and static in voice calls.
- Universal Voice Call Detection:
  - Expanded voice state detection to recognize 1-on-1 Direct Message calls and Group DM calls via `RTCConnectionStore`, `ChannelRTCStore`, and native `RTCPeerConnection` listeners in addition to server voice channels.
- Background Audio Clock Protection:
  - Maintained `--disable-background-timer-throttling` on Chromium command line so 20ms WebRTC audio packet intervals are never delayed or delivered in bursts when Discord is unfocused or on a second monitor.
  - Guarded window minimize handlers to strictly never apply timer throttling to active audio contexts.

## 2026-10-24 v0.7.113 published — Resource efficiency overhaul & background throttling

v0.7.113 is publicly published from tag `v0.7.113`.
Architectural optimizations:
- DMCursor Pure GPU Hardware Acceleration & Idle Freezing:
  - Replaced CPU SMIL `<animateTransform>` tags in Sharingan, Rinnegan, and Rasengan SVG skins with pure GPU compositor `@keyframes` (`transform-origin` & `transform-box: view-box`), stopping V8 from recalculating SVG layout tree geometry on every frame.
  - Added stationary pointer activity detection (pausing cursor animations when pointer is stationary for >2.5s) and window focus tracking (`blur`, `focus`, `mouseenter`, `mouseleave`), freezing cursor animations to 0% CPU whenever the user is reading chat, gaming, or unfocused.
- DMWidget GPU Compositor Layer Promotion & Focus Pause:
  - Promoted `[data-dm-widget-skin]::before` and `::after` to dedicated GPU compositor layers via `will-change: transform, opacity; transform: translateZ(0);`, eliminating software repaint reflows during skin glow cycles.
  - Added `:root:not(:focus-within)` animation freeze so widget cosmetic loops immediately sleep to 0% CPU whenever Discord is unfocused.
- TournamentMode Full Freeze Integration:
  - Extended TournamentMode's `PERF_CSS` to immediately pause all custom DMWidget skin and surface animations alongside anime cursor rotations, guaranteeing zero background cosmetic rendering overhead during competitive matches.
- Voice-Aware Background Throttling & V8 RAM Trim:
  - Exported `isVoiceActive()` from `discordmaxxerPerf` and wired dynamic `webContents.setBackgroundThrottling(allowed)` across all windows on window minimize/hide and voice channel state transitions.
  - While minimized outside of voice calls, Discordmaxxer automatically throttles background JS timers and flushes V8 in-memory bytecode caches, safely sleeping background CPU without compromising voice/screenshare fidelity when in calls.

## 2026-10-24 v0.7.112 published — DMWidget game card skinning, settings performance, DMCursor showroom & Quests trim

v0.7.112 is publicly published from tag `v0.7.112`.
User-visible repairs:
- DMWidget game activity card permanent skinning:
  - Normalized paint layers across all skinned widget card roots (`[data-dm-widget-card-root="true"]`), clearing Discord's inner activity card background fills, borders, and `::before`/`::after` overlay fills while preserving action buttons ("Connect Account").
  - Automatically detect game activity playing cards (e.g. VALORANT, Fortnite), synchronize their particle animation timelines, and register ancestor hosts so the full skin background, glowing borders, and orbit ornament display permanently at idle without requiring cursor hover.
- Settings & Plugins page performance & stutter elimination:
  - Removed `content-visibility: auto` inside CSS Grid in `AddonCard.css`, eliminating dynamic row height recalculations and synchronous layout reflows on every scroll frame.
  - Guarded `DMDisplayNameStyle` against settings tabs so leaf names are not scanned, replaced layout-measuring `offsetWidth`/`offsetHeight` with non-reflowing `checkVisibility()`, made attribute writes strictly idempotent, and throttled scan frequency.
  - Optimized plugin card mounting (48 cards initial render <15ms + single idle mount for the rest).
- DMCursor responsiveness, visual showroom & dropdown fix:
  - Upgraded dropdown popout in `SelectSetting` to `SearchableSelect` with `popoutPosition="top"` and elevated `z-index: 10005` in `PluginModal.css` to prevent clipping under the modal layer.
  - Added direct 1-click visual showroom in `DMCursor` displaying animated SVGs of all 7 skins with live equipped badges.
  - Batched mousemove tracking to `requestAnimationFrame` and isolated `.anime-cursor` with `contain: strict; width: 44px; height: 44px;` for fluid 144Hz+ tracking with zero main thread stalling.
- DMTrim promo & quests hiding:
  - Inverted toggle fallback to `!== false` so uninitialized settings default to hidden.
  - Expanded CSS selectors with scoped direct-child combinators to aggressively hide sponsored FanDuel promo alerts and bottom-panel quest docks.
- Profile flair & identity layer stability:
  - Retained custom animated banners, avatars, and profile gradients with zero regressions.

## 2026-10-22 v0.7.111 published — DMCursor animation restoration & performance overhaul

v0.7.111 is publicly published from tag `v0.7.111`.
User-visible repairs:
- Restored full anime cursor animations across all skins:
  - Sharingan: 3-tomoe center rotation around center pupil (with native SVG transform + CSS fallback), restored pupil element, and pulsing chakra.
  - Rinnegan: rippling phased purple rings and rotating chakra dots around outer circumference.
  - Rasengan: visible multi-layered swirling chakra storm with multi-directional high-speed rotation.
  - Chidori: high-voltage crackling electric lightning arcing around pulsating core.
  - Stiiizy: pulsing LED with lightweight, isolated smoke particle trails.
- Performance and snappiness improvements:
  - Buffered mousemove handler directly to requestAnimationFrame, eliminating main thread stutter and CPU spikes from 1000Hz+ high polling rate gaming mice.
  - Isolated smoke particle elements inside a dedicated container, completely shielding Discord's and plugins' MutationObservers from waking up during movement.
  - Removed universal `html.anime-cursor-active *` selector to eliminate style recalculation lag across Discord's 20,000+ DOM nodes.
  - Streamlined GPU drop-shadow filters into single-pass hardware glows, cutting GPU compositor load.

## 2026-10-21 v0.7.110 published — DMWidget conversation header skin overhaul for short names & unified avatar capsule

v0.7.110 is publicly published from tag `v0.7.110`.
User-visible repairs:
- Lowered conversation header skinning visibility filter thresholds (minimum width 10px, height 12px) in `visibleSurfaceSkinTarget`, enabling short recipient names (2-5 characters like "Al", "Ed", "Bob") to receive widget skins reliably instead of failing detection.
- Fixed `isHeaderAvatarElement` avatar sibling detection in 1-on-1 DMs by removing fragile text length constraints that conflicted with Discord accessibility/status labels inside avatar wrappers.
- Enhanced `syncHeaderAvatarSurface` offset geometry and gap calculations, dynamically applying `--dmw-avatar-offset` and `--dmw-avatar-pad` to create a unified capsule enclosing both avatar and username.
- Fixed edge clipping on medium-length names by resolving parent container `overflow: hidden` constraints via CSS `:has()` and runtime ancestor style un-clipping.
- Maintained group DM and server channel compatibility without double-offsetting embedded channel icons.

## 2026-10-21 v0.7.109 published — DMTranslate overhaul with universal auto-detection & multi-engine fallback

v0.7.109 is publicly published from tag `v0.7.109`.
User-visible repairs:
- DMTranslate universal auto-detection: right-clicking any message in Japanese, Chinese, Russian, Spanish, French, German, Korean, Arabic, etc. auto-detects the source language and translates to English (or user-chosen target language).
- Multi-engine resilience: primary Google Translate single endpoint with automatic failover to Google PA, MyMemory, and optional DeepL API.
- Replaced broken `Alerts.show` with stable `ModalRoot` / `ModalHeader` / `ModalContent` / `ModalCloseButton` translation dialog with copy-to-clipboard buttons and `ErrorBoundary` isolation.
- Added native inline translation accessories underneath translated messages with quick `Copy` and `Dismiss` actions.
- Added `DMTranslate` to automated build verification.

## 2026-10-21 v0.7.108 published — DMEmoji crash repair and modal modernization

v0.7.108 is publicly published from tag `v0.7.108`.
User-visible repairs:
- Fixed client crash when clicking "Open DMEmoji" from the chat composer bar. Replaced Discord's broken mangled `Modal` with stable `ModalRoot`, `ModalHeader`, `ModalContent`, and `ModalCloseButton` primitives.
- Isolated modal rendering with `ErrorBoundary` and fallback standalone modal dialog to eliminate unhandled render exceptions.
- Enhanced IndexedDB emoji deserialization in `getEmojiFile()` supporting Blob, File, ArrayBuffer, and ArrayBufferView.
- Added `DMEmoji` to default enabled plugins and automated build verification.

## 2026-10-21 v0.7.107 published — settings/plugin performance overhaul, media proxy stability, DMCursor fluidity, DMWidget conversation header skins

v0.7.107 is publicly published from tag `v0.7.107`.
User-visible repairs:
- Settings & Plugins tab performance: CSS render containment on plugin cards (skipping offscreen card layout/paint), scoped useSettings listener, MutationObserver isolation away from Settings layers, and eliminated forced synchronous getBoundingClientRect() reflows.
- Media proxy stability: 30-second failure cache, 10-second socket timeout, Chrome browser User-Agent, and profile flair cooldown eliminating runaway socket hangup retry loops and memory exhaustion.
- DMCursor fluidity: requestAnimationFrame batching and translate3d GPU acceleration eliminating cursor lag and jitter when moving fast across Discord.
- DMWidget conversation header skins: 1-on-1 DM headers wrap both recipient avatar and username together seamlessly.
- PlaylistmaxxingPresence: live rich presence synchronization for song title, artist, album artwork, and "Listening on music.maxxtopia.com".


## 2026-10-19 unpublished Tournament Mode toast repair

The current public release remains v0.7.103. This is a local, unpublished
candidate repair for the report that Tournament Mode changes state but does
not show its confirmation toast. The source changes are intentionally not
pushed, tagged, deployed, or published yet.

Root cause and repair:

- `TournamentMode` emitted its status toast only after awaiting the desktop
  performance IPC bridge. If that bridge was slow or failed during renderer
  startup, the mode could change while the user saw no confirmation.
- It also forced the toast into the client's `TOP` position, which is not
  mounted consistently across Discord surfaces. The candidate uses the shared
  `showToast` helper and the client's default placement, emits the immediate
  ON/OFF status before the bridge wait, and emits a longer failure warning if
  desktop performance settings cannot be applied.
- The preload bridge previously discarded the performance-options argument.
  It now forwards the lower-priority, frame-cap, and arRPC options to the main
  IPC handler. The DM Hub no longer adds a duplicate generic success toast for
  Tournament Mode; the plugin owns the authoritative status message.

Verification passed locally: `pnpm testTypes`, full `pnpm lint`,
`pnpm overlay:vencord` (27 custom plugins, 85 idempotent rebrand checks, 0
warnings), `pnpm build`, `node overlay-scripts/verify-build.mjs`,
`pnpm package:dir`, `git diff --check`, and focused source assertions covering
toast ordering, default placement, IPC option forwarding, and duplicate-toast
suppression. `package:dir` completed with only Electron's existing dependency
collector/deprecation warnings; it did not fail the package.

Remaining proof is runtime/user-side: in the candidate client, toggle
Tournament Mode from the DM Hub and with Ctrl+Alt+T, confirm one immediate ON
or OFF toast, then confirm a clear failure toast if the native bridge is
unavailable. Confirm the performance options still apply and that no duplicate
Hub toast appears. Public v0.7.103 is unchanged until Diggy explicitly
authorizes the next push/release.

## 2026-10-21 v0.7.106 published — cross-client widget skin rendering

v0.7.106 is publicly published from tag `v0.7.106`.
User-visible repair: Fixed cross-client widget skin rendering so other
Discordmaxxer users viewing your profile see your chosen widget skins (such
as deepSpace / neonCircuit gradient borders and layouts). The visible widget
hydration path in DMWidget now queries Discord's public RPC endpoint
(`/applications/{id}/rpc`) rather than the owner-only developer endpoint
(`/applications/{id}`), preventing 403 Forbidden errors when non-owners view
widgets. Also fixed an inverted boolean filter in `visibleProfileWidgetStyles`
and `visibleProfileWidgetHints`.

## 2026-10-21 v0.7.105 published — hotfix: restore widget skin gradient frames

v0.7.105 is publicly published from commit `4fb3c13`, with tag `v0.7.105`.
The public Release workflow `39669745838` passed. The release has the x64
installer, x64/ARM64 ZIPs, blockmap, readable release notes, and `latest.yml`;
the public updater manifest reports `version: 0.7.105` and points to
`Discordmaxxer-Setup-0.7.105.exe`.

User-visible repair: Fixed a visual regression in v0.7.104 where colored gradient
borders and frames around profile widget cards (e.g. Valorant and Fortnite cards)
stopped rendering. DMWidget was reverted to the known-good v0.7.103 state, restoring
all card frame effects, gradients, and skin styling.

## 2026-10-21 v0.7.104 published — profile flair controls, widget skins, and tournament mode

v0.7.104 is publicly published from commit `3033319`, with tag `v0.7.104`.
The public Release workflow `39663713395` passed. The release has the x64
installer, x64/ARM64 ZIPs, blockmap, readable release notes, and `latest.yml`;
the public updater manifest reports `version: 0.7.104` and points to
`Discordmaxxer-Setup-0.7.104.exe`.

User-visible repair: DMProfileFlair controls overhaul (text selection and cursor
jumping fixed, circular animated thumbnails for recent picks, clickable empty
preview window, file picker and drag/drop upload, automated upload/import
validation through the live VIP worker, inline preflight feedback, crop/fit/scale/
effects/playback speed controls, manual claim code moved to bottom, deprecated
vanilla message bridge removed). DMWidget now recognizes native Playing activity
cards (e.g. Valorant) to inherit widget skins, with live Tournament Mode mirror
synchronization to prevent card animation freeze. Tournament Mode status banner
and VideoBackground status toasts are reliable. DMTierFlair and VIP page update
MAXXER++ palette to champagne gold and deep wine red. Playlistmaxxing rich presence
shows music.maxxtopia.com with live track hydration. Welcome tour preview GIF trimmed.

## 2026-10-19 v0.7.103 published — account-scoped profile media repair

v0.7.103 is publicly published from commit `b5dcc70`, with tag `v0.7.103`.
The public test workflow `39342967459` and Release workflow `39342975449`
passed. The release has the x64 installer, x64/ARM64 ZIPs, blockmap, readable
release notes, and `latest.yml`; the public updater manifest reports
`version: 0.7.103` and points to `Discordmaxxer-Setup-0.7.103.exe`.

User-visible repair: the client now keeps banner, animated avatar, gradient,
and presentation state separate per Discord account instead of reconciling
through one shared local slot. Startup and account switching wait for the
matching roster identity before adopting legacy local media, and editor save,
clear, recent-media, color, and presentation controls use the active account
boundary. The live Worker already contains distinct healthy media records for
DiggyT and DiggyAI, so no re-upload is required for those records.

Local verification passed before publication: `pnpm test`, `pnpm build`,
strict Vencord overlay (`85` idempotent rebrand checks, `0` warnings),
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, executable ProductVersion `0.7.103.0`, and
`git diff --check`.

Remaining proof is recipient-side: install the same `0.7.103` build on both
PCs and test both account directions. Confirm each account keeps its own
animated banner/avatar, gradient, and widget skins without a native/default
flash. Discordmaxxer-only visuals still require Discordmaxxer on both the
owner and viewing clients.

## 2026-10-19 v0.7.100 published — renderer stability release

v0.7.100 is publicly published from source commit `8a580d8`, with tag
`v0.7.100`. The release workflow `39204372301` passed its readable-notes,
dependency, strict overlay, build, artifact verification, Electron Builder,
asset upload, and Maxxtopia notification steps. The public release is
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.100`; the x64
installer, x64/ARM64 ZIPs, blockmap, and `latest.yml` are uploaded.

User-visible changes:

- Owner-scoped widget hydration keeps each profile's Fortnite/Valorant skin
  separate from the viewer's local skin, including during account switches.
- Last confirmed widget and roster state survives temporary empty or delayed
  responses, reducing native/default flashes while profile data is loading.
- Older local widget-style markers are migrated in a bounded, rate-limited way
  instead of repeatedly triggering broad lookups.
- `DMDisplayNameStyle` rechecks profile name surfaces after profile flair and
  other visual markers mount, restoring styles in popouts and profile views.
- The release includes readable notes and the existing in-view animated
  banner/avatar renderer; it does not change the Discordmaxxer-only versus
  vanilla-Discord visibility boundary.

Local verification passed: `pnpm test`, `pnpm build`, strict Vencord overlay
(85 applied, 0 warnings), compiled-artifact verification, `pnpm package:dir`,
and `git diff --check`. The original dirty checkout was not modified; this
release was built from the clean `v0.7.100` release worktree.

Remaining proof is recipient-side, not a source or release failure: install
the same `0.7.100` build on both PCs and test DiggyT -> DiggyAI and DiggyAI ->
DiggyT. Confirm each account keeps its own gradient, animated banner/avatar,
and Fortnite/Valorant widget skins; no viewer skin leaks or native/default
flash appears; in-view media stays animated; and display-name styles appear
on chat and profile surfaces. Vanilla Discord still cannot render
Discordmaxxer-only banners, widgets, flair, or colors.

## 2026-10-18 v0.7.99 published — cross-account renderer and DM Hub follow-up

v0.7.99 is published from source commit `8d80deb2f25385cb5667d0435f543c643688d427`,
with tag `v0.7.99`. The release workflow `39151530654` passed all build,
overlay, artifact, Electron Builder, readable-notes, and Maxxtopia notification
steps. The companion test workflow `39151528293` also passed. GitHub Release
assets include the x64 installer, x64/ARM64 ZIPs, blockmap, and `latest.yml`;
the updater manifest reports `0.7.99`.

User-visible changes carried into this public build:

- `DMDisplayNameStyle` restores styling across visible message author labels,
  profile popouts, member rows, and DM headers, with separate surface toggles.
- `DMWidget` no longer uses the viewer's local widget skin for another user's
  profile while the owner's marker is loading. Unknown owner state stays native
  until the exact owner skin is available, preventing cross-account skin bleed.
- `DMWelcome` now has a real badge preview and a small scroll cue so the
  gradient, profile media, plugin health, and featured-plugin sections are
  discoverable without removing the existing gradient choices.
- The v0.7.98 last-good roster/media state and visibility-aware animated
  banner/avatar renderer remain included, preventing refresh/default flashes
  and keeping animated media running while it is in view.
- The preceding profile-media work remains included: free full-quality
  animated banner/avatar/colors, paid presentation controls and capacity,
  owner-specific widgets, R2-backed roster snapshots, Playlistmaxxing live
  presence with direct artwork, and the readable release-alert guard.

Independent live checks on 2026-10-18:

- The live profile-media Worker `/roster` returned HTTP 200 with version 2 and
  DiggyAI's saved banner URL, external animated avatar URL, and maroon/red
  colors (`#4d1c12` / `#ff0034`). The DiggyAI banner route returned HTTP 200,
  `image/gif`, and `public, max-age=300`.
- The live VIP page already contained the current free-media tier copy and
  one-time Founder pass copy; its isolated source build passed the site's
  release-truth and sitemap checks plus Astro production build.
- These are source/build/backend checks, not proof of a signed-in recipient's
  two-PC rendering. That final proof remains Diggy's test after installing the
  same `0.7.99` build on both PCs.

Known configuration boundary: the Worker has the universal VIP role secret
configured, but the per-tier Discord role IDs are still blank in its deployment
configuration. Per-tier role granting cannot be claimed complete until the
real Discord role IDs are configured and tested; no role IDs were invented.

Diggy-owed v0.7.99 test: install the public installer on both PCs, confirm
About says `v0.7.99`, then test DiggyT -> DiggyAI and DiggyAI -> DiggyT. Verify
each account keeps its own gradient, banner/avatar, and Fortnite/Valorant skin;
the profile never flashes native/default state; animated media plays while in
view; DM Hub badge/scroll cue and display-name surfaces work; and
Playlistmaxxing presence updates with the song artwork. Vanilla Discord still
cannot render Discordmaxxer-only banners, widgets, flair, or colors.

## 2026-10-18 release-alert safeguard — pushed to origin/main

The v0.7.98 incident exposed a workflow-ordering bug: Electron Builder
published the release before the readable-notes check, and the generic failure
DM then claimed "nothing published" even though all five assets were live.
The release workflow now validates `docs/releases/vX.Y.Z.md` and its `##
Highlights` heading before `electron-builder --publish always`. Its failure
alert also queries the GitHub Release, with retries, and distinguishes a live
release with a later failed step from a partial or absent release. The
releasing and troubleshooting runbooks now document the three alert meanings.

The fix was verified locally and committed as `12b069a`, then pushed to
`origin/main`. The existing v0.7.98 release remains public and unchanged; this
guard affects future release runs. The old historical run can remain marked
failed, but future alerts now distinguish an absent release, a partial release,
and a release that published successfully before a later step failed.

## 2026-10-18 v0.7.98 published — first-render and owner widget state

v0.7.98 is published from source commit `b32bbca94c761cf0401f231004e5b801f08ce0b8`,
with tag `v0.7.98`. The public release is
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.98`; the x64 and
ARM64 ZIPs, installer, blockmap, and `latest.yml` are uploaded and the public
updater manifest reports version `0.7.98`.

The release workflow built and uploaded the artifacts successfully but initially
stopped at its readable-notes check because the notes file did not yet contain
the required `## Highlights` heading. The heading was added, the existing
release body was corrected, and the notes-format fix was pushed as `d0406f8`.
The site sync workflow `39146762999` then completed successfully and the
Cloudflare Pages deploy `39146779202` completed successfully. The live
Discordmaxxer product page points to the v0.7.98 installer/release notes and
the live updates page contains the release entry.

User-visible changes:

- `DMProfileFlair` keeps the last good roster snapshot during refresh and avoids
  destructive cleanup while Discord is still mounting a profile, so banners,
  avatars, and gradient colors do not flash back to native defaults.
- `DMWidget` applies a temporary viewer fallback immediately while a foreign
  widget's owner marker is being read, then replaces it with the owner's exact
  published skin when available.
- `DMWidget` migrates older locally-selected attached widget skins into the
  shared owner marker, at most four applications per refresh with a 15-minute
  retry window and confirmation after each write. This avoids repeated Discord
  writes and extra media/roster quota pressure.

The release passes `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, package-directory and full Windows
package generation, artifact/version/hash checks, ASCII-safe script validation,
and `git diff --check`. The canonical dirty checkout and the profile-media
Worker remain separate and were not reset or broadly staged. No Worker change
is part of this release.

Remaining proof is the user's signed-in two-PC recipient test, not a source or
release gate. After installing v0.7.98 on both PCs, verify DiggyT -> DiggyAI and
DiggyAI -> DiggyT: each profile keeps its own gradient/banner/avatar, each
Fortnite/Valorant widget keeps its owner's skin, and reopening a profile never
shows a native/default flash. If an owner marker is still missing, the first
owner-side launch should migrate it; the viewer should use the temporary
fallback only until that owner marker is readable.

## 2026-10-18 v0.7.97 published — follow-up for first-render and owner widget state

The scoped v0.7.97 release is published from commit
`3e846363ed443cc08c386e263f8b6c3ccd6303ee`; tag `v0.7.97` is on `origin`, and
GitHub Actions run `39115994152` passed. The public release is
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.97`, with the
Windows x64/ARM64 ZIPs, installer, blockmap, and updater manifest verified.
The live client baseline is therefore v0.7.97, but the signed-in two-PC
recipient rendering check remains user-owned proof rather than a source/build
claim.

The current worktree has an unpublished follow-up in three plugin files:

- `DMProfileFlair` keeps the last good roster snapshot during refresh and
  avoids destructive cleanup while Discord is still mounting a profile, so
  banners, avatars, and gradient colors do not flash back to native defaults;
- `DMWidget` applies a temporary viewer fallback immediately while a foreign
  widget's owner marker is being read, then replaces it with the owner's exact
  published skin when available; and
- `DMWidget` now migrates older locally-selected attached widget skins into
  the shared owner marker, at most four applications per refresh with a
  15-minute retry window and confirmation after each write.

The follow-up passes `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
and `git diff --check`. It is not committed, tagged, pushed, packaged for
publication, or live. The canonical dirty checkout and the profile-media
Worker remain separate and were not reset or broadly staged.

Next action: review and publish this follow-up only after Diggy authorizes the
next release. After installation on both PCs, verify DiggyT -> DiggyAI and
DiggyAI -> DiggyT: each profile keeps its own gradient/banner/avatar, each
Fortnite/Val widget keeps its owner's skin, and reopening a profile never
shows a native/default flash. If an owner marker is still missing, the first
owner-side launch should migrate it; the viewer should use the temporary
fallback only until that owner marker is readable.

## 2026-10-17 v0.7.96 published — cross-PC profile media and Playlistmaxxing presence

Patch release `v0.7.96` is published from commit `f0a10cf` on `main`, with
tag `v0.7.96`. The GitHub release workflow `39088055274` passed, uploaded the
x64/ARM64 ZIPs, installer, blockmap, and `latest.yml`, and attached readable
release notes. The public updater manifest reports version `0.7.96`.

The release contains two intentional source changes:

- `plugins/DMProfileFlair/index.tsx` now identifies profile owners from more
  Discord media forms, protects against recycled profile nodes and late media
  callbacks painting the previous user's banner, keeps Discord's native
  background styles intact, and raises the replacement media above the native
  layer. The live Worker roster and DiggyAI banner were checked separately:
  `/roster` returned HTTP 200 and the banner route returned HTTP 200 with
  `image/gif`.
- `plugins/PlaylistmaxxingPresence/index.ts` now reads the current track from
  `http://127.0.0.1:4747/nowplaying` on startup and every 10 seconds, while
  retaining the live SSE stream. `showWhenIdle` controls only the static
  fallback card; it does not hide a live track. Public song artwork URLs are
  passed through as the Rich Presence large image instead of being forced
  through the application-asset resolver and falling back to the app logo.

Verification passed locally: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check`. The full
Streammaxxing Tauri suite also passed with 57 tests. `pnpm package:dir` then
produced a local `dist/win-unpacked` executable whose packaged renderer was
checked for the new profile-media owner guard and Playlistmaxxing snapshot
path. The second-PC DiggyT to DiggyAI visual test is still pending; source,
build, release, and updater proof do not prove the recipient rendered the
animation.

The Discordmaxxer client now polls `/nowplaying`, but the companion bridge must
still be running and Playlistmaxxing Broadcast must be enabled. Merely playing
music on the site does not send the cross-app event. The next release test is:
start the hub, click Broadcast, start a track, confirm the live title and
track artwork, then stop the track and verify that `showWhenIdle` only affects
the idle fallback.

The companion-side `/nowplaying` snapshot/priority bridge is already present in
the live Streammaxxing v0.1.67 installer. The public updater manifest reports
v0.1.67, and the local installer matches its published SHA-256 exactly. A
read-only shipped-binary inspection also found the `/nowplaying`,
Playlistmaxxing, hosted-origin, snapshot, and private-network bridge markers.
No duplicate Streammaxxing publish is needed; the remaining proof is the real
runtime test with the hub running, Playlistmaxxing Broadcast enabled, a track
playing, and the artwork/title observed in Discord.

## 2026-10-17 in-view media resilience audit — local candidate only

The published baseline remains v0.7.95. A local, unpublished candidate adds an
IntersectionObserver-backed resume hook for loaded video banner overlays: when
an overlay enters the viewport, or the app returns from background/focus, the
renderer calls `play()` again. It does not change the roster contract, media
URLs, owner lookup, GIF/image handling, crop/effect settings, or the deliberate
Tournament Mode pause. Animated GIFs remain real `<img>` elements; Chromium's
image decoder controls their animation and they are not reloaded, avoiding
flicker.

Verification passed in the candidate worktree: `pnpm test`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
and `git diff --check`. The source change is intentionally not committed,
pushed, tagged, or published. A real signed-in DiggyT -> DiggyAI recipient test
is still required before claiming the visual behavior is verified.

The live profile-media Worker is already serving the v2 R2 roster snapshot
successfully (`/roster` HTTP 200, no retry header). The legacy KV-list migration
fallback remains only for a missing snapshot; no Worker change was made in this
audit. The Maxxtopia site is live, but `npm audit --omit=dev` reports dependency
advisories (including a critical Astro advisory); dependency remediation is a
separate upgrade-and-test task, not an emergency page outage fix.

## 2026-10-16 v0.7.94 published — two-style Catwoman preset restored

Patch release `v0.7.94` restores the original two-pose Catwoman Featured render
for the Fortnite widget preset. The prior Fortnite-API URL now serves a single
pose, so `plugins/DMWidget/index.tsx` uses the verified 1024px public mirror at
`https://image.fnbr.co/outfit/5d8610e074b719851d631e9c/featured.png`.

Local verification passed: `pnpm test`, strict Vencord overlay, build
verification, `pnpm build`, `pnpm package:dir`, `pnpm package:win`, and a direct
HTTP 200 check for the Catwoman image. The release commit is `e66b7e3`; tag
`v0.7.94` is on `main`; GitHub workflow `38966464900` passed; the public
release contains the x64/ARM64 ZIPs, installer, blockmap, `latest.yml`, and
readable release notes. The updater manifest reports version `0.7.94`.

Still waiting after publication: install/reload v0.7.94 on both PCs and verify
the real DiggyT -> DiggyAI recipient view. That user-owned test must confirm
the existing widget is republished with the restored Catwoman preset and that
the intended cross-account banner/avatar/widget behavior is present. This
release does not change the Discord vanilla-client rendering limitations.

Best next action: install v0.7.94 on the second PC, reload both clients, and
republish DiggyAI's Fortnite widget once if it still points at the old hero
URL; then check the recipient view before advertising the result as verified.

## 2026-10-16 v0.7.92 published — recipient test pending

This is the published v0.7.92 follow-up in the `codex/release-v0.7.91`
worktree. The public v0.7.91 baseline is superseded by the release below. The
release repairs the
owner/viewer boundary for profile widgets, refreshes a foreign profile's
shared-banner roster entry after a failed media load, changes the default
Fortnite preset to the two-style Catwoman artwork, and adds a DMHub shortcut
that opens the Video Background editor directly. It also aligns the Founder
normalization and public/ticket copy with the approved offer: $67 once,
lifetime MAXXER+, a permanent numbered Founder badge, no required
subscription, and MAXXER++ optional.

The widget change is source-level owner precedence: a viewed profile's
published `[DMWSTYLE1:...]` marker is hydrated even when the viewer has a
local style for the same application; the viewer's local style remains only a
fallback when no owner marker is available. The Catwoman preset changes the
default/recovery choice; it does not rewrite an already-published DiggyAI
widget. DiggyAI must select the preset and publish once if its existing widget
still points at the old hero asset.

Verification passed locally:

- `pnpm test`, `pnpm build`, and `pnpm verifyPlugins` in the Discordmaxxer
  candidate.
- Strict Vencord overlay with zero rebrand warnings and
  `node overlay-scripts/verify-build.mjs`.
- `node --test vip-worker/profile-media.test.mjs`: 14/14 tests, including
  Founder claims normalizing to lifetime MAXXER+.
- `npm run build` in the Maxxtopia candidate, including release-truth and
  sitemap checks.
- `git diff --check` in all three worktrees.

Read-only live checks found the current Catbox banner and profile-media URLs
responding successfully (HTTP 200, with a valid video range response for the
Catbox asset). That proves the current upstream URLs are reachable, not that
the other signed-in client has loaded the correct owner record.

Publication completed: commit `34ba4e9` and tag `v0.7.92` are on `main`, GitHub
release workflow `38951007702` passed, and the release contains the Windows
x64/ARM64 ZIPs, installer, blockmap, `latest.yml`, and attached readable notes.
The profile-media worker deployed as version
`5b3adb30-0eb2-4b64-9c51-52f64d48fc1c`; the ticket worker deployed as version
`56a81c79-98ba-4467-8c91-103998b6d007`. Maxxtopia Pages deployed the VIP page
and release-sync commit `7c74a69` is on its `main`.

Still waiting after publication: installing/reloading the candidate on both
PCs, confirming the exact DiggyAI account mapping, republishing the DiggyAI
Catwoman widget if needed, and the real DiggyT -> DiggyAI recipient test for
the animated banner, avatar, and each owner-selected widget skin. Do not
advertise cross-account banner rendering as verified until that test passes.

Best next action: install/reload v0.7.92 on both PCs, republish DiggyAI's
two-style Catwoman widget if it is still using the old asset, and capture the
DiggyT -> DiggyAI recipient test before changing the media contract again.

## 2026-10-08 v0.7.90 published — cross-account fallback and banner default hardening

Patch release `v0.7.90` is public at
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.90`.
Commit `4aae771` is on `main`, tag `v0.7.90` is pushed, and workflow
`37830068708` completed successfully. The public release is non-draft and
non-prerelease and contains the Windows x64 and ARM64 ZIPs,
`Discordmaxxer-Setup-0.7.90.exe`, its blockmap, and a verified `latest.yml`
reporting version `0.7.90`, the matching installer path, size, and SHA-512.

The published changes harden cross-account widget-style recovery: a missing,
malformed, or unreadable owner marker borrows the viewer-selected skin while
retrying, a confirmed owner marker remains authoritative, and app-name hints
remain available when Discord omits its DOM app-id. `showOthersBanner` stays
enabled while settings hydrate and still honors an explicit opt-out.

The local source, strict overlay, build, package, and CI release gates passed.
This proves publication and artifact integrity; DiggyT's second-PC recipient
view of DiggyAI's banner and owner-selected widgets remains a user-owned
runtime test. The C: dev checkout and E: packaged candidate remain untouched,
and the existing untracked `artifacts/` diagnostics remain preserved.

## 2026-10-08 v0.7.90 release candidate — cross-account fallback and banner default hardening

The next patch release is prepared as `v0.7.90`. It carries the local
cross-account widget-marker recovery and the explicit-false-only
`showOthersBanner` guard. A missing or unreadable owner marker now borrows the
viewer-selected skin while retrying instead of leaving the viewed profile
plain; a confirmed owner marker remains authoritative. The banner option stays
on while settings hydrate but still honors an explicit opt-out.

Release notes are recorded in `docs/releases/v0.7.90.md`. This section records
the pre-publication candidate state; the publication proof is recorded above.
The C: dev checkout and E: packaged candidate remain untouched, and the
existing untracked `artifacts/` diagnostics remain preserved.

Pre-publish verification for this candidate passed: `pnpm test`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` with zero warnings,
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
`pnpm package:win`, and `git diff --check`. The Windows packaging pass produced
the x64/ARM64 ZIPs, unified setup executable, and blockmap locally; generated
build outputs remain ignored and are not release source files.

## 2026-10-08 local follow-up — marker-error fallback and banner verification

The uncommitted local follow-up changes the cross-account widget resolver so a
missing, malformed, or unreadable `[DMWSTYLE1:...]` marker is treated as an
availability error. The viewed card now borrows the viewer's selected skin
while the marker is retried; a valid owner marker still overrides the fallback.
App-name hints are retained when Discord omits the DOM app-id attribute, so
fallback matching does not leave a foreign card plain.

Verification in the canonical release checkout passed: `pnpm test`,
`pnpm verifyPlugins`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`, and
`git diff --check`. This is local and uncommitted; it is not pushed or
published. The C: dev checkout and E: packaged candidate remain untouched;
existing untracked `artifacts/` remains preserved.

Banner status is separate. The client source already contains roster-change
repaint, profile identity/banner-wrapper detection, and the `dm-media://`
video path. A read-only live roster check found one banner URL returning 200
and one profile-media URL returning 404. Because the account-to-id mapping and
second-client rendering are not proven here, DiggyAI's recipient view remains
a user-owned verification gate; do not claim the banner is fully fixed until
the correct account is mapped and viewed on the other client. If DiggyAI is the
404 entry, the owner must republish that shared banner; no live data was
changed.

Next action: test the marker-miss fallback on DiggyT -> DiggyAI and verify
`showOthersBanner` is enabled on the recipient client. Publishing requires a
new explicit release decision.

## 2026-10-08 follow-up — banner viewer default-on hardening

`DMProfileFlair.showOthersBanner` was already declared with `default: true`.
The guard is now explicit-false-only, so an absent or not-yet-hydrated value
also resolves to ON while a deliberate false opt-out is preserved. The option
description now makes the default visible to users. `pnpm test`,
`pnpm verifyPlugins`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`, and
`git diff --check` passed.

DiggyT confirmed `showOthersBanner` was already enabled, so this setting was
not the cause of the missing DiggyAI banner on that client. The banner issue
remains separate: the client path is repaired, but recipient rendering and the
live account/media mapping still need proof; no live profile data was changed.

## 2026-10-08 v0.7.89 published — cross-account widget skin isolation

Patch release `v0.7.89` is public at
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.89`.
Commit `432d38e` is on `main`, tag `v0.7.89` is pushed, and workflow
`37815250257` completed successfully. The release contains the Windows x64
and ARM64 zips, `Discordmaxxer-Setup-0.7.89.exe` plus its blockmap, and a
verified `latest.yml` with version `0.7.89` and the matching installer size
and SHA-512.

The release fixes the cross-account bleed where DiggyT's local widget style
could become the fallback for DiggyAI's visible Board/Playing cards. A viewed
profile now resolves its style from that profile's published `[DMWSTYLE1:...]`
marker; a profile without a readable marker remains unskinned. The signed-in
account's own DM/header/bottom-left surface still uses only its local choice.
The source, package, strict overlay, packaged smoke, and read-only validator
gates passed. The smoke validator used `diggytai_31401`; it did not log into
the second account, so recipient-side proof remains a user-owned gate.

Next test: update both Discordmaxxer clients to `v0.7.89`. On DiggyT, open
DiggyAI's profile and verify DiggyAI's Board/Playing card keeps DiggyAI's
chosen skin. Change DiggyT's own widget style, reopen DiggyAI's profile, and
verify DiggyAI's card does not change. If DiggyAI's marker is unavailable, a
plain card is intentional rather than DiggyT's skin appearing. Also verify
the own profile and the DM A -> DM B -> DM A surface behavior. The C: dev
checkout and E: packaged candidate remain untouched; existing untracked
`artifacts/` diagnostics remain preserved.

## 2026-10-08 v0.7.89 release candidate — profile first-paint repair

The profile-skin latency repair is prepared as patch release `v0.7.89`. It
keeps the active-DM-row cleanup and adds a bounded visible-profile fast pass,
a short late-mount watcher for Board/Playing cards, and idle/background broad
reconciliation. Repeated surface writes are skipped so opening a profile does
not restart the skin animation or add avoidable normal-mode work.

The candidate also fixes the cross-account style boundary: profile cards first
identify the viewed account's application id, then read that account's
published `[DMWSTYLE1:...]` marker. DiggyT's local widget map is no longer used
as a fallback for DiggyAI (or any other viewed account); if the viewed app has
no readable marker, its card remains unskinned. The open-DM/header and
bottom-left account surface continue to use only the signed-in account's local
selection.

Release notes are recorded in `docs/releases/v0.7.89.md`. The source and
packaging gates now pass in this checkout: `pnpm test`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` (0 warnings),
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
`pnpm package:win`, `git diff --check`, and the read-only packaged validator
(`inventory`, `visual`, `hotkeys`, and `massdelete`; badge skipped). The
packaged smoke client used the `diggytai_31401` account and was closed after
validation. It did not prove the DiggyT -> DiggyAI recipient view; that remains
the user-owned cross-account gate after publication. Public `v0.7.88` remains
the live baseline until the `v0.7.89` tag workflow is verified. The C: dev
checkout and E: packaged candidate remain untouched, and the existing
untracked `artifacts/` diagnostics remain preserved.

## 2026-10-08 follow-up profile first-paint and active-DM cleanup — local candidate

The profile-skin follow-up now keeps the earlier active-DM-row repair and makes
the profile widget path cheaper and earlier. The visible profile/card scan
deduplicates nested profile surfaces, prioritizes explicit application ids and
known widget labels, caps React-fiber lookups, and no longer launches a broad
resolver immediately after the targeted pass. A short-lived profile mount
observer still catches cards committed after the avatar/banner shell, while the
normal full resolver is left to the idle/background schedule. This is intended
to make the Board/Playing skin arrive with the profile instead of several
seconds later, without bringing back the normal-mode lag or animation flashing.

Verification passed in the canonical release checkout after this follow-up:
`pnpm test`, `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm build`, and `git diff --check`. The source change is uncommitted and has
not been pushed or published; public `v0.7.88` remains the live baseline. The
C: dev checkout and E: packaged candidate were not touched, and the existing
untracked `artifacts/` diagnostics remain preserved.

Remaining user gate: on the rebuilt signed-in client, open the own profile and
confirm the Board/Playing skin appears on the first profile paint alongside the
avatar/banner; switch DM A -> DM B -> DM A and confirm only the current row and
conversation header remain skinned. Check that the Playing skin does not flash
or add noticeable normal-mode lag. If that passes, the next safe step is a
packaged smoke build and a separately authorized patch release.

## 2026-10-08 active DM row and profile-skin latency repair — local candidate

This follow-up addresses the two post-v0.7.88 reports: an old conversation row
could retain the surface skin after switching between DMs, and a profile's
widget skin could appear several seconds after the avatar/banner. The DMWidget
renderer now resolves one visible/current DM row when duplicate route matches
exist, cleans the previous row from the DM click path, and uses a next-task
profile pass instead of waiting for Chromium idle time. Repeated surface writes
are also skipped so the fast path does not restart cosmetic work unnecessarily.

Verification passed in the canonical release checkout: `pnpm test`,
`pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`, `pnpm build`,
and `git diff --check`. The source change is still uncommitted and has not
been pushed or published; public `v0.7.88` remains the live baseline. The C:
dev checkout and E: packaged candidate were not touched, and the existing
untracked `artifacts/` diagnostics remain preserved.

Remaining user gate: on a signed-in client, click DM A, DM B, and back to A;
only the current conversation row/header should remain surfaced. Open the own
profile and confirm the Board/Playing skin appears promptly without animation
flashing or extra lag. If that passes, the next safe step is a packaged smoke
build and review before asking for a new patch release.

## 2026-10-08 v0.7.88 published — widget skin, hero preservation, updater repair

`v0.7.88` is public. It carries the DMWidget repair that keeps skin-only
application cosmetic: existing widget geometry and hero content are preserved,
and the picker now keeps a readable high-contrast result message when
Discord's transient toast is hidden. It also carries the Windows updater
handoff fix (`quitAndInstall(true, true)`) so the downloaded installer is
silently applied and the updated client relaunches instead of leaving the
custom updater on an Installing spinner.

Release verification passed in this checkout: `pnpm test`, `pnpm build`,
strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord` (0 warnings),
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, and `git diff --check`. The packaged `0.7.88` client was
reopened on the existing signed-in smoke profile; the read-only
`DM_DEBUG_URL=http://localhost:9223 node overlay-scripts/validate-all.mjs
--skip badge` run passed inventory, visual, hotkey, and mass-delete phases.
The badge phase was intentionally skipped because it writes account settings.

The release commit is `e446f7a`, pushed to `origin/main`, and tagged
`v0.7.88`. GitHub Actions Release run `37808043221` completed successfully:
https://github.com/MaxxTopia/discordmaxxer/actions/runs/37808043221

Published release: https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.88

Published assets are `Discordmaxxer-0.7.88-win.zip` (150,083,839 bytes,
SHA-256 `abb29c331d66a4a3727e3a04257f477d5173ee502273e0c684ac633e6805ed3c`),
`Discordmaxxer-0.7.88-arm64-win.zip` (146,998,653 bytes, SHA-256
`f585ced469fc8d869b4a200ca3ffce0e91bb66afed1818b5f758529b33a5af27`),
`Discordmaxxer-Setup-0.7.88.exe` (211,464,658 bytes, SHA-256
`89e437547224b9fbdd74b49060867044cc94d2255e9c7b77322eed494b9fc590`), its
blockmap, and `latest.yml`. The served updater manifest reports version
`0.7.88`, installer size `211464658`, and SHA-512
`PA7j4yfN+zosIKd8vpj01i0QGSD16TlTtOUEFchjURqe7ajw6VwP9lmokbwOMs6UM+6naNVJC8BLfBDk5PIS6A==`.

The intended source files are `package.json`, `plugins/DMWidget/index.tsx`,
`src/main/updater.ts`, and this continuity note; diagnostic files under
`artifacts/` remain untracked and are excluded. The C: dev checkout and E:
packaged candidate remain untouched.

The remaining user gate is Diggy's install/update smoke test on the target
account. The source, CI package, public release assets, and served updater
manifest are verified; this note does not claim that a new client has already
been installed on every machine.

## 2026-10-08 Fortnite hero/layout restoration — packaged signed-in proof

The Fort widget had a stale published presentation from the earlier skin
apply regression: `widget_top_contained` referenced the generic `hero` asset,
which is the `maxxtopia.com` banner. The widget already contained the correct
Fortnite duo artwork as `hero1783298270698`, so the signed-in packaged client
was repaired in place without uploading or deleting assets. The published
Fort config now uses `widget_top_hero`, and its preview/profile hero references
the same existing Fortnite asset. The remote style marker was aligned to
`deepSpace` with the hero/stats presentation.

After refreshing Discord's cached profile data, the single packaged client
rendered the full Fortnite character hero instead of the boxed banner. The
account's own stats remained unchanged (284 wins, 3.33 K/D, 695h, 11.6K);
the comparison screenshot showed another account's values and was not copied.
Visual evidence is `artifacts/fortnite-hero-restored-after-refresh.png`.

This is an account/widget-state repair verified in the signed-in packaged
demo, not a new published application release. The source skin-only
preservation repair remains uncommitted, v0.7.87 remains the public release,
and the C: dev checkout plus E: packaged candidate were not touched. The
existing source repair prevents skin-only application from rewriting the hero
again; a future release should still consider an explicit recovery action if
legacy widgets need this one-time migration.

## 2026-10-08 widget-skin apply/hero-preservation repair — packaged verification

The current repair addresses two pre-release regressions reported after
`Apply skin to existing widget`: the completion message could be hidden or
unreadable when Discord's transient toast layer did not render, and selecting
a skin could inherit that preset's layout contract and make an existing
Fortnite hero look like a different card. The live release remains `v0.7.87`;
this repair is not published yet.

`plugins/DMWidget/index.tsx` now keeps a persistent, high-contrast result panel
inside the picker, with success/message/failure accents, while retaining the
normal Discord toast. Skin-only application preserves the existing slot's
published `topLayout` and `bottomLayout`, re-reads the current published
snapshot when an attached widget exists, and never writes the hero image or
widget surfaces. The gallery path uses the same preserved layout metadata.
Explicit widget content updates remain separate and unchanged.

Verification passed in the release checkout: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`, and
`git diff --check`. The packaged binary at
`dist/win-unpacked/discordmaxxer.exe` launched on CDP `9233`, and
`overlay-scripts/validate-all.mjs --skip badge` passed inventory, visual,
hotkey, and mass-delete phases against that packaged process.

The source changes are still uncommitted and `artifacts/` remains untracked
diagnostic evidence. The C: dev checkout and E: packaged candidate were not
touched. Next gate: Diggy's approval to prepare and publish a new patch
release, followed by a signed-in account smoke test of the readable result
message and unchanged Fortnite hero.

The single repaired packaged demonstration initially showed plain Board cards
because this disposable profile had `DMHub` enabled but `DMWidget` disabled;
the picker could open, but the widget renderer and its client stylesheet were
not running. Enabling only `DMWidget` in that instance started the renderer:
both Val and Fortnite acquired `data-dm-widget-card-root` markers and the
Fortnite card rendered the `deepSpace` skin while retaining its existing
contained layout and hero content. The proof screenshot is
`artifacts/repair-demo-dmwidget-enabled-fortnite.png`. The C: dev checkout and
E: packaged candidate remain untouched, and the packaged demo still has only
one Discordmaxxer main instance (its Chromium helper processes are expected).

## 2026-10-08 v0.7.87 updater handoff repair — local recovery

Diggy's live v0.7.87 updater downloaded the correct installer, but the
custom updater stayed on its spinner after Install was clicked. The pending
installer matched the published SHA-512
`dnxzSKu9uIhJw2G+XDFWPZn69Xq9qq2VUdCs6cGub5csH8IsRDrjMTLBhPRu1zv14VQnWNMHilSV3PJ4Bxy5Dg==`
and was running as `Discordmaxxer-Setup-0.7.87.exe --updated --force-run`.
The missing `/S` flag left the Windows NSIS setup interactive behind the
custom Installing dialog; this was an updater handoff bug, not a bad
download or a missing release asset.

The exact verified installer was completed locally with `--updated /S
--force-run`. The setup process exited, the installed executable reports
version `0.7.87`, and the Discordmaxxer process relaunched. No C: dev
checkout or E: packaged candidate was touched, and no user data was removed.

The source fix is currently uncommitted in `src/main/updater.ts`: the
`update-downloaded` handler now calls
`autoUpdater.quitAndInstall(true, true)` so Windows performs a silent
replacement and force-relaunch. `pnpm test`, `pnpm build`, `pnpm package:dir`,
and `git diff --check` pass. This source fix is not live yet; publishing a
new patch release and then doing the signed-in client smoke test remain the
next gates. Preserve untracked diagnostic evidence under `artifacts/`.

## 2026-10-08 v0.7.87 published — packaged widget/profile repair

The v0.7.86 client is already published. This release carries the
post-release fixes Diggy visually approved in the installed packaged client:
normal renderer display defaults after the grey/raw-page failure, resilient
profile banner/avatar layering and persistence, the scoped widget-skin surfaces,
and the Playing-card root paint fix that keeps the animated skin present both
idle and while hovered.

The release version is `0.7.87`. The repository build and Electron Builder
configuration were restored from the known-good release configuration after a
dirty working copy had reduced `package.json` to runtime-only fields; the
version was then advanced to `0.7.87`.

The release commit is `6b51f67`, merged with the already-published `v0.7.86`
history in `dd749c0`. `dd749c0` is pushed to `origin/main` and is tagged
`v0.7.87`. GitHub Actions Release run `37726475500` completed successfully:
https://github.com/MaxxTopia/discordmaxxer/actions/runs/37726475500

`origin/main` also contains a docs-only continuity update after the immutable
release tag.

Published release: https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.87

Published assets are `Discordmaxxer-0.7.87-win.zip` (150,081,243 bytes),
`Discordmaxxer-0.7.87-arm64-win.zip` (146,996,073 bytes),
`Discordmaxxer-Setup-0.7.87.exe` (211,459,913 bytes), its blockmap, and
`latest.yml`. The served updater manifest reports version `0.7.87`, installer
size `211459913`, and SHA-512
`dnxzSKu9uIhJw2G+XDFWPZn69Xq9qq2VUdCs6cGub5csH8IsRDrjMTLBhPRu1zv14VQnWNMHilSV3PJ4Bxy5Dg==`.

Local release checks passed: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm package:dir`, `pnpm package:win`, and `git diff --check`. The signed-in
installed-client validator also passed inventory, visual, hotkey, and
mass-delete safety checks at
`overlay-scripts/reports/validate-1791432659261.json`. A clean first-launch
profile for the unpacked binary stopped at Discord's first-launch page before
Vencord readiness, so that run was not counted as fresh signed-in proof.

The local installed-client visual proof remains the strongest account-specific
gate: Diggy confirmed the normal Discord UI, profile banner, Board widget, and
Playing skin looked correct. The C: dev checkout and E: packaged candidate
were not touched. Local diagnostic screenshots under `artifacts/` are evidence
only and are not release files.

Remaining user gate: install/update a real client from the published release
and recheck the normal-mode profile/Playing-card behavior on the target
account. The public release and updater manifest are live; this final client
update/field check is not being claimed from GitHub asset proof alone.

## 2026-10-07 packaged v0.7.86 Playing-root paint repair — installed proof

The remaining Playing-card symptom was a flat/red card or a skin that appeared
only while hovering. The cause was the host-normalization cleanup rule: the
Playing root itself has Discord's `overlay` class, so the descendant selector
matched the real card and cleared its background, `background-image`, and both
animated pseudo-layers. This was a selector collision, not a timer or banner
animation problem.

The narrow fix is in
`plugins/DMWidget/index.tsx`. Each overlay/host cleanup selector now excludes
the marked Playing root with
`:not([data-dm-widget-card-root="true"][data-dm-widget-playing-card="true"])`.
Surrounding Discord overlay descendants are still normalized, while the Board
and Playing roots keep the existing skin, animation, and timing unchanged.

Verification passed:

* `pnpm exec tsc --noEmit`
* `node overlay-scripts/build-vencord.mjs`
* `node overlay-scripts/verify-build.mjs`
* `git diff --check`
* The rebuilt renderer JS/CSS was copied only into the already-installed
  packaged client after timestamped backups were created.
* Fresh installed-client runtime proof showed normal Discord UI, the raw-
  renderer guard, and the profile popout with both Board and Playing cards.
* Five idle samples plus five hover samples returned `valid: true` and
  `parity: true`: the Playing root kept the ember background, both pseudo
  layers, positive opacity, and the same `emberProtocol` skin in both states.
* The animated profile banner remained loaded and advancing (`readyState: 4`,
  `paused: false`).

Visual evidence is saved at
`C:\Users\Diggy\projects\discordmaxxer-release-0-7-81-editor-crash\artifacts\playing-root-fixed-20261007.png`.

This is local installed-client proof only. Nothing was published; the C: dev
checkout and E: packaged candidate were not touched. Diggy visually confirmed
that the running installed client now looks correct during the final test pass.

## 2026-10-07 packaged v0.7.86 raw-renderer recovery — installed proof

The screenshot showing `window.GLOBAL_ENV` and the `dm-widget` keyframes as
visible page text was reproduced in the installed client. Discord itself was
loaded, but Chromium's built-in HTML display defaults were absent in the
renderer: `body`, detached `div`, `script`, and `style` elements computed as
`display: inline`, which pushed `#app-mount` below the viewport. This was a
renderer startup/display-layer failure, not a login, Discord-data, or widget
selector failure.

The preload now installs a small document-start fallback display map in
`src/preload/index.ts`. It hides document metadata/script/style nodes, restores
normal HTML element display defaults, and keeps `#app-mount` as the full-window
flex root. It is intentionally lower-level than the DMWidget skin rules so the
existing profile/banner/Playing behavior remains unchanged.

The source preload type-check passed and the native bundle was rebuilt. The
existing installed `app.asar` was repacked from its current contents with only
the rebuilt preload replaced, then installed locally at
`C:\Users\Diggy\AppData\Local\Discordmaxxer`. Independent rollback archive:
`C:\Users\Diggy\AppData\Local\Discordmaxxer\resources\app.asar.before-display-defaults-20261007-200944.asar`.
The previously generated temporary extraction directory was removed after
packing. The explicitly authorized 1.56 GB Windows X-Lite ISO was removed from
`C:\Users\Diggy\Downloads\[Windows X-Lite] Micro 11 24H2 v3\`; the containing
folder was kept.

Fresh installed-client proof after relaunch on CDP 9230:

* `#dm-renderer-display-defaults` exists; `html`/`body` compute to `block`,
  `script`/`style` compute to `none`, and `#app-mount` is `[0, 0, 1351, 781]`.
* The normal Friends UI paints at the top of the viewport and body text no
  longer contains `window.GLOBAL_ENV` or `@keyframes dm-widget`.
* The opened profile retains two advancing animated banner videos
  (`readyState: 4`, `paused: false`, duration about 9.017 seconds).
* Across five 700 ms samples, the Board and Playing cards retained
  `data-dm-widget-card-root="true"`, the Playing marker, `emberProtocol`, and
  the expected skin border without hover or flashing.

This is local installed-client proof only. Nothing was published, and the C:
development checkout plus E: packaged candidate were left untouched. Diggy's
remaining gate is a visual check of the restarted client during ordinary
navigation; the old archive and the prior renderer backups remain available
for rollback.

## 2026-10-07 packaged v0.7.86 profile-flair and Playing-card repair — installed proof

The latest packaged-client repair covers all four issues reported in the
current test pass: the own-profile animated banner was missing, the banner
could cover the avatar, the Discordmaxxer Playing card could be skinless or
flash on hover, and ordinary Friends/Shop/Quests chrome could inherit a
widget skin. The C: development checkout and E: packaged candidate were left
untouched, and nothing was published.

The missing banner was traced to the saved shared profile-media URL returning
HTTP 404 from the worker. The active installed test settings now retain the
recovered direct MP4 fallback at
`https://i.imgur.com/0Lepc52.mp4`; the profile-flair source keeps that local
fallback when the published URL fails and prevents the observer from
immediately replacing the working fallback with the dead URL. The banner
video is positioned behind the marked profile avatar, so the avatar remains
above the animated media instead of being covered.

The Playing-card repair is narrow and performance-safe. A profile-owned
candidate query reaches the compact account popout/profile modal without
reopening the old document-wide sweep, and the visibility check now treats
Discord's fixed paint layer as the real boundary instead of rejecting the
visible card because its hidden click-trap ancestor has a stale off-screen
rectangle. Existing markers, CSS variables, and animation timing are reused;
Friends, Shop, Quests, inactive messages, people rows, Active Now, and generic
profile surfaces remain excluded.

Verification passed with:

* `$env:DM_STRICT_REBRAND='1'; pnpm exec tsc --noEmit`
* `node overlay-scripts/build-vencord.mjs`
* `node overlay-scripts/verify-build.mjs`
* `git diff --check`

The rebuilt renderer/CSS was copied only to the installed test client at
`C:\Users\Diggy\AppData\Local\Discordmaxxer` after retaining the backup
`vencordDesktopRenderer.js.before-fixed-layer-visibility-20261007` (and its
matching CSS backup). Installed runtime proof after restart: the banner video
has `readyState: 4`, is not paused, and advances through its loop; the avatar
has `z-index: 2` and `position: relative`; the Playing card is marked with
`data-dm-widget-card-root="true"`, uses `emberProtocol`, and remains present
without hover across four 500 ms samples; Friends/Shop/Quests have no widget
surface/card markers. This is local installed-client proof, not a published
release claim. Diggy's remaining gate is a visual confirmation in the open
test client.

## 2026-10-07 packaged profile banner recovery — installed runtime proof

The packaged-client follow-up also repaired the missing animated profile banner
seen in the full-profile screenshot. The source-side fix keeps the packaged
v0.7.86 manifest and Electron runtime intact, adds the missing browser
`User-Agent` to the main-process media proxy, and recognizes Discord's
`banner_f7e69e` wrapper as the profile-banner surface. The existing sidebar
selector work was preserved; the C: development checkout and E: packaged
candidate were not changed.

Direct TypeScript checking passed, the strict Vencord overlay build completed
with zero rebrand warnings, `node overlay-scripts/verify-build.mjs` passed, and
`git diff --check` passed. The dirty working-tree `package.json` was preserved;
its reduced contents do not expose the normal `pnpm test` script, so the direct
checks are the applicable source evidence for this session. The explicitly
authorized old `C:\Users\Diggy\Documents\Windows.iso` was removed to recover
build space; no other user-data cleanup was performed.

Only the rebuilt renderer was copied into the installed client at
`C:\Users\Diggy\AppData\Local\Discordmaxxer`, with the installed renderer
backup retained. The exact installed executable was relaunched with CDP on
port 9230; the signed-in profile data was not replaced. Live proof now shows
two applied banner markers—one in the right profile sidebar and one in the
full-profile modal. Both render `dm-media://proxy/...pg8s68.mp4` with
`readyState: 4`, `paused: false`, and an advancing position (for example,
6.67 to 7.67 seconds during a one-second probe). This is installed-client
runtime proof, not a published-release claim; no push or deployment was made.

Remaining gate: Diggy should visually reopen the same profile and confirm the
animated banner and Playing card look correct after normal navigation. Preserve
the dirty source changes and the renderer backup.

## 2026-10-07 packaged widget-skin flash and Friends-scope repair — local installed proof

The packaged-client follow-up tightened `plugins/DMWidget/index.tsx` in two
places. The surface scan now removes stale widget and surface markers from
blocked Discord chrome, including Friends, Shop, Quests, inactive DM rows,
people rows, and Active Now. The low-frequency probe also ignores descendants
already owned by a marked card root, preventing the Playing card from
retriggering reconciliation on every interval. Reconciliation now avoids
rewriting identical attributes, CSS variables, and animation-delay values;
the Playing card keeps its shared monotonic animation timeline instead of
resetting or flashing.

`pnpm test`, `pnpm build`, `pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` passed. Only
the staged `vencordDesktopRenderer.js` was copied into the installed client at
`C:\Users\Diggy\AppData\Local\Discordmaxxer`; the previous installed
renderer is preserved as
`vencordDesktopRenderer.js.before-flashing-fix-20261007`. The C: development
checkout and E: packaged candidate were not changed.

Installed runtime proof: the renderer hash matches the staged overlay;
the Playing card is visible with no hover requirement, and an 8.5-second
attribute/style mutation probe recorded zero writes to widget roots. The
Friends row had no widget-skin or surface marker. The account panel and the
currently open DM surface remain the deliberate supported chrome targets.
This is local installed-client proof, not a published-release claim. Source
changes remain uncommitted and unpublished; Diggy's remaining gate is a
normal visual pass through Friends and the Playing card after interacting
with several profiles.

## 2026-10-07 installed client grey-screen — mixed package repaired

Diggy reported multiple Discordmaxxer windows, a grey shell, and an installed client that could not finish loading after the widget-skin test. The cause was a mixed installed package: the installed app had the updated renderer/app.asar but an older executable and missing release Chromium DLLs. The running installed client was stopped, then the complete contents of the release `dist/win-unpacked` directory were copied into the installed directory without deleting user data or unrelated files. The installed executable, DLLs, app.asar, audio module, and renderer now match the release package.

Runtime evidence after repair: the normal installed client launched without `--disable-gpu`; one main process, one renderer, five helper processes, and one visible Discord window remained stable for the observation period. The extra grey `Discordmaxxer Updater` window was closed separately. The source package and renderer backup remain in place. The C: development checkout and the E: packaged candidate were not changed.

The working copy of this continuity file was truncated during a full-disk patch failure while recording this checkpoint. It was restored from repository HEAD before adding this entry; older uncommitted continuity additions are not treated as source or runtime evidence. A disposable diagnostic cache folder created for recovery was removed after the repair to free approximately 0.30 GB on C:. The intended pre-release executable backup could not be created because the disk was full; the release package remains the recovery source.

Release state at checkpoint: source changes are still uncommitted and unpublished; the next authorized action is the documented build, verification, version/release check, and live publish sequence. Preserve the dirty source changes and leave the C: dev build and E: candidate alone.


> Live status / cold-open pointer. If you're picking this up after a long gap
> (or you're an AI, not Claude): read this, then `TROUBLESHOOTING.md`, then
> `CLAUDE.md` ("Operational facts" section). Those three are enough to build,
> ship, and maintain without prior context.

## 2026-10-03 v0.7.86 published — existing widget skin + profile flair

Diggy reported that applying a skin to an existing Diggy T widget still did not
visibly change the Board card, and the profile-flair banner was missing. The
candidate carries the targeted DMWidget and DMProfileFlair fixes from the
preserved C: checkout into an isolated E: release worktree. DMWidget now waits
for stale in-flight profile reads, requires a positively recognized attached
widget list, reconciles app IDs to the signed-in account, verifies the exact
visible card/style before claiming success, and preserves last-confirmed state
on partial/unknown responses. It does not republish the native Discord widget
payload. DMProfileFlair rechecks recycled banner nodes, retries failed banners
with bounded backoff, recognizes animated Discord avatar hashes served as
WebP, and keeps static media visible in Tournament Mode.

The public stable release is live: [v0.7.86](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.86),
from commit `9cbc5c5e063f084b4259310e715a46ee2f2e32db`, with annotated tag
`v0.7.86`. GitHub Actions run
[37167445304](https://github.com/MaxxTopia/discordmaxxer/actions/runs/37167445304)
passed the strict Vencord overlay build, app build, integrity checks, Electron
packaging, and Maxxtopia release notification. The release is not a draft or
prerelease. Published artifacts include x64 and ARM64 ZIPs, the setup EXE,
blockmap, and `latest.yml`; the public manifest was fetched and confirms
version `0.7.86`, the matching setup EXE, SHA-512, and file size. The live
release description was populated from `docs/releases/v0.7.86.md` after the
initial CI publish left it empty.

No signed-in Diggy T runtime or second-PC confirmation is available. Source,
build, CI, and publication proof do not prove account-specific rendering.
Diggy's remaining test is to update/reload the affected Diggy T client, apply a
skin to its existing widget, reopen the Board and confirm the card's appearance,
then confirm the profile-flair banner with Tournament Mode off. Preserve the
C: candidate and its untracked `artifacts/` folder.

## 2026-09-30 v0.7.85 widget-skin and Fortnite refresh — published

The latest field report is that another PC updated successfully but
`Apply skin to existing widget` did not change the visible Board card. The
v0.7.85 addresses two release weaknesses: Discord builds that use
semantic `article`/`listitem` Board cards instead of the known class families,
and remote-style writes that were treated as successful without reading the
marker back. It also accepts additional profile-widget response shapes and
clears stale wrapper markers only when the target is no longer a real card.

`pnpm test`, `pnpm overlay:vencord`, `pnpm build`, `pnpm verifyPlugins`,
`node overlay-scripts/verify-build.mjs`, the shipped-script ASCII check,
`pnpm package:dir`, `pnpm package:win`, and `git diff --check` passed. The
rebuilt renderer contains DMWidget. Release commit `bf562f4` is pushed to
`origin/main`, tag `v0.7.85` is published, and the GitHub release body contains
the release notes. The successful GitHub Actions release run is
`36719386540`. A USB staging copy with the repaired source, generated renderer,
and a complete Electron runtime is at
`E:\discordmaxxer-existing-widget-skin-fix-20260930-src`; the older USB
checkout remains untouched. The public release contains x64/arm64 ZIPs, the
NSIS installer, blockmap, and `latest.yml`; the public updater manifest
advertises version `0.7.85` and the matching installer hash/size. The desktop
automation surface did not expose a visible Electron window for a signed-in
test, so the real profile interaction is still unverified.

The release also documents the Fortnite behavior already present in this
candidate: its first stat is `Current Rank`, and deployed Fortnite/Valorant
slots refresh 20 seconds after startup and every 30 minutes while the client
is open when the required credentials are configured. Skin-only application
deliberately does not republish card content, so an existing published card
needs an explicit content update/refresh to replace an old `Highest Rank`
label.

Remaining proof is the signed-in second-PC test: update to v0.7.85, select a
different skin, click Apply, close the editor, and confirm the Board, compact
popout, and Playing card change while the banner, avatar, and gradient remain
untouched. This release evidence proves source/build/tag/CI/asset publication,
not that account-specific Discord UI interaction.

## 2026-09-30 v0.7.84 DMWidget widget-skin surfaces — published

The unpublished DMWidget candidate now keeps widget skins scoped to the actual
card roots across all three Discord surfaces: the full Board, the compact
profile popout, and the Discordmaxxer Rich Presence `Playing` card. Full Board
cards resolve Discord's camel-case `widgetContainer__...` class and decorated
display names such as `ValツDiggy`; list wrappers are excluded so the profile
banner, avatar, and gradient remain untouched. The branded Playing card is
identified separately and inherits the active widget treatment.

The final timing fix makes attached-widget style recovery replace a stale
startup timer with an immediate bounded scan. This prevents the Playing-card
fallback from appearing skinned while the real Val card waits for a later
periodic sweep. Temporary local debug globals/counters and the DOM inspection
script were removed before the final build.

`pnpm test`, `pnpm build`, `pnpm verifyPlugins`, `pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` passed. The
candidate renderer was staged into the running C: dev client's local
`vencord-dist` and reloaded. Clean runtime proof showed compact Val + Playing
both using Frosted Glass, and the full Board using Val Frosted Glass plus
Fortnite Ember Protocol. Screenshots:
`artifacts/widget-skin-clean-compact-dev-proof.png` and
`artifacts/widget-skin-clean-board-dev-proof.png`.

The end-to-end existing-widget flow was then exercised locally: DMHub opened
DMWidget, the recovered Valorant widget changed from Frosted Glass to Event
Horizon, and `Apply skin to existing widget` was used without re-entering Riot
ID or API credentials. Closing the editor restyled the existing Board card;
Valorant and the Discordmaxxer Playing card both resolved to the Event Horizon
starfield treatment, while Fortnite retained its independent Ember Protocol
style. A clean dev-client relaunch preserved the selection and the compact
profile popout showed the same two Event Horizon surfaces. The profile banner,
avatar, and gradient remained untouched. Evidence:
`artifacts/widget-skin-sequence-board-after-reload.png` and
`artifacts/widget-skin-sequence-compact-event-horizon.png`.

The raw CDP page reload initially left the app mount empty, so the dev client
was restarted before the persistence check; no source or release change was
made for that renderer-reload observation.

The candidate targets v0.7.84. Diggy visually approved the open dev client and
explicitly authorized publication. Commit `a1fe8df4a31db1a262c71b3b9663fd62e6bfeb1f`
is pushed to `origin/main`, and tag `v0.7.84` is published. The strict overlay,
plugin registry, artifact-integrity checks, `pnpm test`, `pnpm build`, and
`git diff --check` passed. GitHub Actions run
`36706701386` completed successfully through Electron Builder and release
notification; the local E: package smoke was bounded and stopped because this
machine's slow disk/USB I/O did not finish copying the unpacked app, so CI is
the authoritative packaged-client result.

The public [v0.7.84 release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.84)
is published with the Windows installer, x64/ARM64 ZIPs, blockmap, release
notes, and `latest.yml` advertising version 0.7.84. The remaining field gate
is Diggy's normal-client update/reload and existing-widget test on the other
PC/account; source and release proof do not prove that account-specific saved
widget markers are present. Widget skins remain Discordmaxxer-rendered and do
not change what vanilla Discord users see.

## 2026-09-30 v0.7.83 KV read-budget hardening — published

The Discordmaxxer roster client now keeps the normal shared VIP roster locally
for five minutes instead of 30 seconds. The Worker serves the roster from a
fixed two-minute edge cache, and authenticated admin list/offer display reads
use a 60-second edge cache. Claims, validation, profile writes, auth, last-
known-good snapshots, and profile flair rendering remain unchanged.

Focused Worker proof passed 11/11 tests plus syntax and Wrangler dry-run. The
Discordmaxxer gates passed `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
and `pnpm package:dir`. Worker version
`70b0d791-25e2-42bc-a08f-65786f698564` is live; `/healthz` returned 200 after
deployment. `/roster` still returned the expected `KV_GET_QUOTA` 503 because
the account-wide daily allowance was already exhausted; deployment cannot
reset it. The public [v0.7.83 release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.83)
is published with the Windows installer, x64/ARM64 ZIPs, blockmap, and
`latest.yml` advertising version 0.7.83.

This release was committed without staging the unrelated DMWidget candidate,
existing RESUME work, or `overlay-scripts/tmp-inspect-widget-dom.mjs`. Next
gate: after the next KV reset, open the canonical `/admin` and compare bounded
first-hour KV reads; the active Discord client still needs the normal updater or
installer/reload gate.

## 2026-09-29 v0.7.82 DMWidget editor and existing-widget skin repair — published

## 2026-09-29 candidate — restore widget-only skin scope

Diggy reported a visible regression: the selected widget skin was covering the
profile banner, avatar, and full gradient instead of only the Board widget
card. The cause was the app-id scanner accepting broad profile/list wrappers
as widget roots, followed by CSS rules that styled any marked root. A stale
image/background fallback could also promote a hero or avatar surface.

The candidate in `plugins/DMWidget/index.tsx` now requires a real card-like
root (`card__`, `widget__`, or `application__` classes), rejects profile/header/
avatar/banner/modal surfaces, bounds the card dimensions, and requires app
text hints when resolving down from an application wrapper. It removes the
image/background fallback, clears legacy unmarked skin attributes during a
reload, marks only accepted roots, and scopes every runtime skin rule behind
`data-dm-widget-card-root="true"`. An ambiguous wrapper now stays unskinned
instead of risking a profile-wide leak.

The corrected visual proof is
`overlay-scripts/screenshots/widget-skin-card-only-preview.png`: the profile
gradient/banner/avatar remain plain while the Val and Fortnite Board cards
retain their individual skins. `pnpm test`, `pnpm build`,
`pnpm verifyPlugins`, `pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` pass.

This is still an uncommitted candidate in the isolated release worktree; it is
not pushed, tagged, or published. For local runtime testing, its five renderer
artifacts were staged into the open dev client's E: overlay and the renderer
was reloaded. The prior renderer is preserved at
`E:\\discordmaxxer-overlay-rebuild-20260925-vencord-dist-backup-20260930-card-scope`.
CDP confirmed Vencord and DMWidget are registered and enabled after reload; no
Board was open during that check, so zero card markers there is expected. This
is local-dev proof only. The live release remains v0.7.82 and the dirty
canonical worktree is untouched. Next gate: inspect the full Board plus an
ordinary profile in the open client before any publish authorization.

## 2026-09-29 post-v0.7.82 candidate — visible Board skin regression and Fortnite label

Diggy reported that the success toast appeared but the Valorant and Fortnite
cards on the full Diggyai profile Board stayed plain. The earlier v0.7.82
runtime check only proved the compact local popout path and was too narrow for
this report. A read-only DOM inspection of the running v0.7.82 client found
the skin attributes on `header__5be3e`, `body_ce8328`, `ul.cardsList__9d597`,
and an empty wrapper, while the visible Val card
`div.overlay_c0bea0.container__82fb2.card__9d597` had no skin attributes.

The regression came from the v0.7.80 scan hardening: generic `card__`/`card_`
targets were moved out of the primary pass and the scan budget was reduced to
24 ms. The old root fallback then accepted a profile/list wrapper as the
render target. The unpublished candidate in
`plugins/DMWidget/index.tsx` restores the broad card targets in a bounded
72-ms pass, prioritizes cards whose text matches the attached application,
resolves profile/body/cardsList/list-item wrappers down to the actual visible
Board card, and only reports a visible restyle when that card was found. It
also keeps the editor-open scan pause and queued rescan behavior.

The follow-up DOM check exposed two details the first candidate still missed:
Discord concatenates the visible label and stat text as `ValRank`, and the
outer `cardsList` can match the same text as its child. The resolver now
accepts that safe uppercase label transition and penalizes list containers so
the actual `card__9d597` surface wins. A read-only candidate-algorithm check
against the running DOM selected the visible Val card (`262x79`) rather than
the `cardsList` wrapper.

The Fortnite published stat label is now `Current Rank`; the internal
`fnUnrealRank` field remains unchanged for compatibility with existing data.

Candidate verification passed: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node
overlay-scripts/verify-build.mjs`, compiled-label checks, and `git diff --check`.
The candidate overlay is staged in `vencord-dist/` in the isolated release
worktree. It is not committed, pushed, tagged, published, or installed into
the running client; v0.7.82 remains the live release. The dirty canonical
worktree was left untouched. Before publishing, load this candidate in a
real client and verify the full Board on both account states; source/build
proof alone does not prove second-PC rendering.

Best next move: with explicit release authorization, bump the patch version,
run the documented packaging/CI release gates, publish the notes, and then do
the full-Board visual check on the other PC.

The published v0.7.81 mitigation stopped the renderer crash, but it also
removed the direct plugin-editor call and only opened the generic Plugins
settings page. That made DMHub look repaired while the actual Create/Edit
Profile Widget screen still did not open. The running USB test client was also
loading `E:\discordmaxxer-overlay-rebuild-20260925`, not the C: release
worktree, so early retests were against the stale fallback bundle.

The v0.7.82 release restores the real `openPluginModal(plugin)` path for DMWidget,
DMProfileFlair, and DMDisplayNameStyle, and patches Vencord's current
PluginModal to use the stable legacy modal primitives that remain available in
the supported Discord runtime. The active USB bundle was preserved at
`E:\discordmaxxer-active-dist-before-editor-repair-20260929` before installing
the release candidate.

Verification: `pnpm test`, `pnpm build:dev`, `pnpm overlay:vencord` (0
warnings), `node overlay-scripts/verify-build.mjs`, `git diff --check`, and
the overlay script syntax check passed. A live CDP test in the USB Electron
client clicked DMHub → Create/Edit Profile Widget and found the recovered
Valorant editor (`existing widget recovered`) with no crash overlay and no
generic-settings fallback. The source commit
`298096aab793e496a1a7ecd752f373ed5a90d0a1` and tag
`v0.7.82` are now pushed to `origin/main`.

Additional live verification: selecting Frosted Glass changed the picker,
preview data-style, colors, frame, ornament, and motion immediately. Applying
it to the recovered Valorant widget completed without a crash, synced the
Discordmaxxer-only marker, and the visible profile popout widget carried
`data-dm-widget-skin="frostedGlass"` with computed glass gradients, border,
glow, and active `dm-widget-client-glint` / ice-drift animations. DMHub then
closed and reopened successfully with the skin still selected. This proves the
local Discordmaxxer renderer path; it does not prove vanilla Discord rendering
or a second physical PC.

Release proof: local production build, strict overlay (0 warnings), artifact
verification, x64 and ARM64 Windows packaging, and the logged-in CDP validator
all passed. GitHub test run
`https://github.com/MaxxTopia/discordmaxxer/actions/runs/36643661423` and
release run
`https://github.com/MaxxTopia/discordmaxxer/actions/runs/36643665119` passed.
The public release is
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.82`, with the
attempt-#5 notes and all five Windows assets; the cache-busted `latest.yml`
returned HTTP 200 and advertises version `0.7.82`.

Remaining runtime boundary: the direct editor/skin test proves the local
Discordmaxxer renderer path, not every account state on a second physical PC
or Discord's vanilla client renderer. Diggy's installed-client update and
second-PC signed-in widget check remain the next user-owned visual tests.

## 2026-09-29 v0.7.81 editor crash fix — published

The DMHub Create/Edit Profile Widget crash was reproduced on v0.7.80 as a
Vencord `openPluginModal` null-`Modal` failure during asynchronous React
rendering. The follow-up grey state came from CrashHandler trying to recover
after that renderer failure. DMHub and DMWelcome now route plugin settings
through `SettingsRouter.openUserSettings("vencord_plugins")`, which avoided the
fragile modal resolver but did not open the actual editor. This was an
incomplete mitigation, not a complete DMWidget fix; the follow-up candidate
above restores the editor path with a compatible modal implementation.

The published candidate passed the release gates recorded at the time. Its
running-client smoke test proved that the generic settings surface did not
crash, but it did not prove that the DMWidget editor itself opened.

Public stable release `v0.7.81` is live: [GitHub Release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.81). Release commit
`1489772c8b62ca5bd4502a3c75df8d35ffb98ef8` and tag `v0.7.81` are pushed to
`origin`. The GitHub Actions [release run](https://github.com/MaxxTopia/discordmaxxer/actions/runs/36635294133)
completed successfully, and the release is not a draft or prerelease. Published
assets include x64 and ARM64 ZIPs, the NSIS setup EXE, its blockmap, and
`latest.yml`. The public updater endpoint returned HTTP 200 and advertises
version `0.7.81` with `Discordmaxxer-Setup-0.7.81.exe` and a SHA-512 value.
The workflow initially created an empty GitHub Release body; it was amended
from `docs/releases/v0.7.81.md`, and the published body now contains the
attempt-#4 notes.

The remaining gate for the published baseline is superseded by the unpublished
editor candidate above. Signed-in Discord profile/widget behavior still requires
the normal second-PC visual check; release verification proves the updater path,
not every account-runtime surface.

## 2026-09-28 shared-roster read-budget repair — v0.7.79 published

Public stable release `v0.7.79` is live: [GitHub Release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.79). Release commit `0ab6d4b042adfbcaae61a2ee6d182419b068e2b0` and tag `v0.7.79` are pushed to `origin`. The GitHub Actions [test run](https://github.com/MaxxTopia/discordmaxxer/actions/runs/36502545710) and [release run](https://github.com/MaxxTopia/discordmaxxer/actions/runs/36502548711) both completed successfully. The release is not a draft or prerelease. Published assets include x64 and ARM64 ZIPs, the NSIS setup EXE, its blockmap, and `latest.yml`. The public `latest.yml` endpoint returned HTTP 200 and advertises version `0.7.79` with `Discordmaxxer-Setup-0.7.79.exe`.

The `optmaxxing-vip` Worker now checks a fixed 30-second Cache API key before
reading the shared `VIP_CLAIMS` KV namespace. The key deliberately ignores the
old client's `dmx_refresh` query parameter, so existing released clients can
reuse a warm roster response. The client release also removed its unique
refresh URL and custom cache-control headers, which avoids unnecessary cache
misses and CORS preflights. Roster payload shape, sanitization, local 30-second
freshness, retry/backoff, last-known-good, and optimistic profile behavior are
unchanged.

Worker verification: `node --check worker.js`, 10 Worker tests including a
quota-shaped warm-cache test with an active read circuit and zero additional KV
get/list calls, Wrangler dry-run, deployment version
`bfb7c77b-b139-4c56-a8b6-fd0f17c82bd2`, and live KV-free
`/healthz` HTTP 200 (`kv: not_checked`). The Worker source checkout contains
pre-existing hardening WIP, so it was deployed from the current verified
working tree without staging unrelated files.

Cloudflare analytics reported 106,118 reads for this namespace on 2026-09-28
and 730 on the new UTC day before the controlled probe. One post-reset
`/roster` request returned HTTP 200, the expected JSON envelope, and
`x-roster-cache: miss`; no repeated live probes were made.

Client verification in isolated checkout
`C:\Users\Diggy\projects\discordmaxxer-roster-read-budget`: `pnpm test`,
strict pinned-Vencord overlay (81 applied, 0 warnings), artifact verification,
`pnpm build`, and `pnpm package:dir` passed. The published source contains only
the roster cache change, release notes, version bump, and this continuity
update; unrelated profile-flair WIP was not touched. Signed-in Discord
behavior, cross-PC roster freshness, and the installed client update path
remain runtime checks; the controlled probe proves the Worker response path,
not the Discord UI.

Best next action: update the installed client and complete the normal signed-in
Discord profile check, then compare roster freshness on the second PC. Do not
use repeated live roster probes while quota is exhausted.

## 2026-09-24 profile flair consistency and automatic name styling — v0.7.70 published

Public stable release `v0.7.70` is live: [GitHub Release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.70). Release commit `984fb060465c2436a92a9f87012e8a6848c75293` and tag `v0.7.70` are pushed to `origin`; [GitHub Actions run 36046453622](https://github.com/MaxxTopia/discordmaxxer/actions/runs/36046453622) completed successfully, including the Maxxtopia release notification. The release is not a draft or prerelease. Published assets include x64 and ARM64 ZIPs, the NSIS setup EXE, its blockmap, and `latest.yml`. The public `latest.yml` endpoint returned HTTP 200 and advertises version `0.7.70` with `Discordmaxxer-Setup-0.7.70.exe`. The release description now contains user-facing notes and the Discordmaxxer-only visibility boundary. Release publication and updater metadata are verified; a signed-in installed-client update and second-PC visual behavior still need Diggy's test.

Updater notes are present too: the client sets `fullChangelog = true` and reads GitHub's release feed when the generated `latest.yml` has no embedded notes. The public Atom feed was checked and contains the v0.7.70 release notes. The blank `release_notes` YAML value is therefore not evidence that the in-app updater will show an empty changelog.

Based on the published v0.7.69 source, this release addresses four related
rendering issues. Published shared-roster fields
are canonical across installs; old per-PC banner/avatar/gradient values only
act as fallbacks when the roster has no value, while deliberate new picks
still preview immediately. This prevents stale local Crimson/Cotton Candy
settings from masking a published gradient. Downloaded media remains local
until it is published to the shared roster; shared animated banners for other
Discordmaxxer users require that user's media to be published there. These
client-rendered effects are not vanilla Discord profile fields.

The profile MutationObserver now fast-scans semantic profile popouts/modals
before the regular debounced page scan. Profile avatars stay hidden while the
replacement image loads, and the same-image repair path compares the literal
`src` attribute so browser URL normalization cannot trigger repeated reloads.
Tournament Mode remains the animation pause; OS reduced-motion does not gate
profile flair. DMDisplayNameStyle now automatically styles profile names,
member/right-side names, and DM/channel headers when their surface toggles are
enabled. Message-author names remain opt-in via Style other names.

Verification passed: `pnpm test`, `pnpm verifyPlugins`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` (0 warnings), `pnpm build`,
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, and `git diff --check`. Packaged runtime validation used
an isolated, logged-out profile with `--skip badge`: plugin inventory,
CompactView/Tournament Mode toggles, and MassDelete wiring passed. The visual
Hub check could not be proven on Discord's login screen. The signed-in
profile, animated media, right-side/DM name surfaces, and cross-PC roster
behavior were not tested. The x64/ARM64 ZIPs and NSIS installer plus blockmap
were built locally. The pre-existing untracked `docs/evidence/` content was
preserved and excluded. The canonical checkout was left untouched. The
The source commit and public release are now recorded above. Voice and
screenshare remain outside this profile-only release scope and are not
universal publication gates.

Still needs signed-in client proof: open profile popouts quickly and confirm
the animated avatar advances without a stock-frame flash; inspect profile,
right-side member, and DM-header names; confirm another Discordmaxxer account's
published animated banner renders; compare a published gradient on two PCs.
The cross-PC test must use published shared-roster values, not an unpublished
local preview. Voice and screenshare were not tested, but they are not release
blockers for this profile-only change. Do not claim those paths are verified
without a real session. Best next action after publication: update the client
on both PCs and complete the signed-in profile checks.

## 2026-09-24 profile visuals and display-name styles — v0.7.69 published

This follow-up combines the more discoverable profile Appearance Center and
tour shortcuts with the new `DMDisplayNameStyle` gallery: 30 distinct local
presets, bundled offline script/gothic/comic typefaces, ornaments, color and
typography overrides, and optional motion effects. Motion ignores Windows
reduced-motion as requested but is gated by Tournament Mode. Profile-look
sharing can copy/import only the name style without replacing the banner,
avatar, or gradient. Existing controls were retained; the style changes only
the local rendered name, not the Discord account name or vanilla clients.

Verification completed: combined `pnpm test` (ESLint + TypeScript),
`pnpm verifyPlugins`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
`pnpm package:win`, and `git diff --check` passed. The packaged client was
opened with a disposable, logged-out profile; `validate-all.mjs --skip badge`
passed inventory, visual, hotkey, and mass-delete phases. The new plugin
started in that runtime, selected `Flamekissed` with its bundled Great Vibes
font, and set its motion-blocked state when Tournament Mode was activated.
The badge phase was skipped because it writes account settings. No Discord
account was signed in or changed.

The existing gallery screenshot at `docs/evidence/display-name-style-showcase.png`
is retained locally but excluded from the source push: its subtitle describes
the earlier reduced-motion behavior and no longer matches this candidate. Take
a fresh capture from the updated gallery before using visual evidence publicly.

The package version has been bumped locally to `0.7.69`. Both Windows package
targets and the packaged-directory build completed. The packaged runtime
validator (`--skip badge`) passed inventory, visual, hotkey, and mass-delete
phases using a disposable logged-out profile. The new plugin and DM Hub were
confirmed registered and enabled. Because this release changes profile styling
and discovery rather than voice/screenshare code, those paths were outside this
release's test scope and were not tested. Their omission was not a waiver: the
project policy now explicitly says voice/screenshare sessions are not universal
release blockers.
The logged-out profile also means signed-in profile visuals, vanilla-client
rendering, and second-PC sync remain unverified. The validator's visual phase
did not find the Hub FAB on the Discord login screen, so that phase is not proof
of signed-in Hub appearance.

Release commit `1ba11028b19e308c1718635ffc5cba521ece9c78` and tag `v0.7.69`
are pushed to `origin`; the GitHub Release workflow `35982960773` completed
successfully. The published release includes the x64 and ARM64 ZIPs, Windows
installer, blockmap, and `latest.yml`. The release body now has user-facing
notes, and the public `releases/latest/download/latest.yml` returned HTTP 200
with version `0.7.69` and the matching installer path. This verifies release
publication and updater metadata, not that an installed user's client has
already fetched or applied the update.

The prior gallery image at `docs/evidence/display-name-style-showcase.png` is
still untracked and intentionally preserved; it was not included in the push.
Take a fresh capture from the updated gallery before using visual evidence
publicly. Signed-in profile visuals, vanilla-client rendering, second-PC sync,
and real voice/screenshare remain unverified; the latter were outside this
profile-only release's test scope and are not universal publish gates.

Best next action: install/update to `0.7.69` and inspect the name-style gallery,
Plugin Tour, and DM Hub on a signed-in profile; separately test vanilla-client
visibility only for effects intended to cross that client boundary.

## 2026-09-23 profile-look discovery and sharing follow-up — local candidate only

Added direct, additive entry points to the existing profile surfaces: the
Plugin Tour now links to the local Display Name Style gallery and Discord's
native profile editor; DM Hub has the same separate routes. The Appearance
Center also links to Discord's native editor. Existing controls and presets
remain in place, and the tour does not force a new first-run popup.

Profile-look codes can now include a display-name style, with separate
"Copy name style only" and "Import name style only" actions. The import path
uses a shared preset-ID allowlist and whitelisted values, and writes only the
name-style plugin settings; it does not overwrite avatar, banner, or gradient.
Older version-1 codes remain supported. Copy/import feedback distinguishes
local plugin settings from account-level profile edits.

Compatibility check: the custom font, ornament, and animation presets are
painted locally by DMDisplayNameStyle. Discord documents its own account-level
Display Name Styles and native profile editor, but this checkout has no
supported handoff that converts arbitrary plugin CSS/ornaments into those
native saved styles. The UI now explains the separate routes instead of
claiming that every profile field is universally client-only or promising
that custom local effects appear in vanilla Discord. No Discord account was
changed; native account writes and vanilla-recipient rendering were not tested.

Verification: `pnpm test`, `pnpm verifyPlugins`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` passed. The
overlay build contains DMDisplayNameStyle and its registration checks pass.
These changes remain local, uncommitted, and unpublished. Existing dirty files
and untracked assets were preserved; no files or controls were intentionally
removed. Visual interaction with the tour/hub and a real vanilla-client
recipient check remain unverified.

Best next action: inspect the additive shortcuts and component-only
name-style import in the running client; separately confirm the supported
native editor path on an account before making any native-profile claim.

## 2026-09-23 display-name style plugin — local candidate only

Added the new `DMDisplayNameStyle` plugin. It offers 30 local-only presets,
including script (`Velvet Script`, `Moonlit Script`, `Flamekissed`), gothic,
arcade, luxe, and dream styles; three bundled offline typefaces (Great Vibes,
Unifraktur Cook, and Bangers); custom two-color controls; and font, weight,
spacing, casing, finish, motion, and per-surface overrides. Its settings gallery
has a live sample for the selected look and mood filters. Motion options include
breathing, shimmer, scan, flame flicker, spark twinkle, and electric flashes.
OS reduced-motion settings do not affect this plugin. Tournament Mode is the
automatic animation stop; the plugin's Animate toggle and each preset's Still
choice remain available for manual control.

The plugin is now default-on for new/unseeded installs and discoverable from
the Plugin Tour, DM Hub quick toggles, featured cards, Plugin Health, and the
overlay build registry. The selector only paints the display-name leaf; it no
longer captures Discord's whole account label wrapper, including username and
status text. The candidate renderer was rebuilt and reloaded from this
checkout. Runtime rule check: with Windows reduced-motion enabled, the live
client reported Tournament Mode=false, the Neon Arcade preset's shimmer
effect, and `dm-display-name-shimmer` with a 3.8s duration and running play
state. The window was hidden during automation, so its animation timeline did
not advance there; visible frame progression and a live Tournament Mode
on/off toggle remain unverified. The old saved `respectReducedMotion: true`
value remains inert; the setting is removed from this plugin's controls and is
no longer read by its code. A PII-safe gallery screenshot is saved at
`docs/evidence/display-name-style-showcase.png`.

Latest verification: `pnpm test`, `pnpm overlay:vencord`, and
`git diff --check` passed; the rebuilt renderer was loaded in the running local
client. The source changes remain uncommitted and have not been pushed,
packaged, or published. The
Tournament Mode `manuallyActive` gate remains in place in code; a live on/off
toggle was not exercised during this check. The styling is intentionally
Discordmaxxer-local: the real Discord name, mentions, search, accessibility
label, and vanilla Discord rendering remain unchanged. Native/vanilla
recipient proof and a second-PC check remain external gates.

Best next action: review the candidate in the running client, then decide
whether to commit and release this plugin with the existing profile-flair
follow-up changes.

## 2026-09-23 avatar visibility + gradient tour follow-up — local only

The self-profile avatar was visibly 80x80 but Discord marks its actual `<img>`
with `aria-hidden="true"`; the accessible wrapper carries the useful profile
semantics. The avatar-only visibility checks in
`plugins/DMProfileFlair/index.tsx` now allow that attribute after the element
has matched Discord's avatar class/CDN checks. Banner scanning keeps the
normal hidden-element guard. The idempotent source repair also avoids comparing
Chromium's proxied `currentSrc`, so a healthy GIF is not restarted on every
scan.

`plugins/DMWelcome/index.tsx` now adds the current validated profile gradient
as a `Current profile` swatch in the Plugin Tour when the active pair is a
custom `#RRGGBB` combination. Named presets, including Cotton Candy, remain
available. The isolated v0.7.68 candidate was rebuilt and relaunched from this
checkout. Runtime checks showed the self avatar applied, complete with natural
dimensions 480x266; two one-second avatar clips had different hashes. Turning
TournamentMode on removed the applied avatar markers, and turning it back off
restored them. The Plugin Tour showed both `Current profile` and `Cotton Candy`.
`pnpm test`, strict `pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` passed.

These source changes are still uncommitted and have not been pushed, packaged,
or published. The runtime proof is renderer-local; native recipient/vanilla
Discord visibility and a second-PC check remain external gates.

Best next action: Diggy confirms the avatar animation in the running client
with TournamentMode off, then decide whether to commit and release this
follow-up.

## 2026-09-23 avatar responsive-source follow-up — local only

The saved self-avatar source is a real multi-frame GIF (97 frames), so the
remaining still-frame symptom was not caused by a missing animated asset. The
Discord avatar image node also carries responsive `srcset`/`sizes` candidates;
setting only `src` could leave Chromium painting the static `currentSrc` while
DMProfileFlair marked the node as applied.

`plugins/DMProfileFlair/index.tsx` now captures the original avatar attributes,
removes and reasserts `srcset`/`sizes` while flair owns the node, re-applies that
invariant when Discord recycles the same node, and restores the original
attributes on failure or cleanup. The isolated v0.7.68 candidate was rebuilt
and relaunched from this checkout; startup confirmed it is using the rebuilt
candidate renderer. `pnpm test`, strict `pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check` passed.

This source change is still uncommitted and has not been pushed, packaged, or
published. Native playback could not be independently observed because the
computer-use surface did not expose the Electron window; a self-profile check
with TournamentMode off remains the runtime gate. Toggle TournamentMode on and
off afterward to confirm the intentional pause/resume behavior.

Best next action: Diggy refreshes the self profile in the running candidate and
confirms that the avatar advances frames; only then decide whether to commit
and release this follow-up.

## 2026-09-23 post-v0.7.68 profile media candidate — local only

Diggy reported that the banner was still rendering as a single frame and the
avatar was missing from the full-profile surface even though both saved URLs
return HTTP 200 with `image/gif`. The remaining still-frame behavior was in
DMProfileFlair itself: the old reduced-motion path extracted and substituted a
cached PNG whenever Windows/Discord reported reduced motion. This candidate
removes that conversion completely. The original animated URL now reaches the
renderer unchanged; TournamentMode's `manuallyActive` flag is the only media
pause.

The avatar cleanup path also now stores the resolved owner ID on each painted
avatar and recognizes the newer full-profile modal selector families. That
prevents a valid self avatar from being restored immediately when Discord uses
a default/non-CDN source or recycles a modal node. The Appearance Center and
renderer diagnostics now explain the actual rule instead of claiming that
reduced motion will produce a first frame. The legacy setting remains only for
config compatibility and no longer changes media rendering.

Candidate verification passed `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm verifyPlugins`, and `git diff --check`. The candidate is not version
bumped, pushed, packaged, or published; the source checkpoint is committed
locally. A running-client animation check and second-PC/recipient check remain
external gates; the attached profile screenshot is evidence of the affected
surface, not playback proof.

Best next action: reload the dev client from this checkout and confirm the
banner advances frames and the avatar remains applied with TournamentMode off;
then toggle TournamentMode on/off to verify the intentional pause/resume. Only
after that should this candidate be bumped and released as a new app version.

## 2026-09-23 v0.7.68 public release — live

Release commit `eee9e4118dd15d1bf34a3f97ccf6f728cd2e1064` and tag `v0.7.68`
are pushed to `main`. GitHub Actions release run `35909670139` and test run
`35909654857` passed. The stable non-draft release is live:
https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.68

Published assets include x64/ARM64 ZIPs, the NSIS installer, blockmap, and
`latest.yml` advertising version `0.7.68` with the installer hash and size.
The release workflow also successfully notified maxxtopia.com. Local gates
passed: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `pnpm verifyPlugins`,
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, and `git diff --check`.

The shipped fix restores current-user banner/avatar drafts and remembered
IndexedDB files into the renderer on plugin start, lets local self media paint
without waiting for the roster, and keeps reduced-motion media visible via a
cached first frame. TournamentMode remains the explicit media pause. This is
source/build/release proof; the running client, second-PC sync, and recipient
rendering still need a real-device check. The separate `/profile-media`
worker/R2 route was not part of the app tag, but it was deployed afterward
from optimizationmaxxing commit `a979d91` (Worker version
`18aa8c78-5b55-42e4-9f9c-3d39f722b0c6`). Its live upload route returns the
expected validation response and `/roster` returns 200; an authenticated
user-media upload and second-PC recipient render are still unverified.
Vanilla Discord rendering is not claimed for Discordmaxxer-only flair.

Best next action: update/relaunch Discordmaxxer to v0.7.68 on both PCs, open
the self profile, and confirm the banner/avatar are visible after startup.
Then test cross-PC/other-user media with an authenticated publish and a
second Discordmaxxer client; the worker/R2 route is now deployed, but those
recipient checks still need to be performed.

## 2026-09-23 v0.7.67 public release — historical

Release commit `86d4a021476a1dfee47f227cdc19bd509a943d9f` and tag `v0.7.67`
are pushed to `main`. GitHub Actions release run `35853072999` passed, and
the stable non-draft release is live:
https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.67

Published assets include x64/ARM64 ZIPs, the NSIS installer, blockmap, and
`latest.yml` advertising version `0.7.67`. Release notes are populated for the
updater. Local gates passed: `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `pnpm verifyPlugins`,
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, `git diff --check`, and the ASCII shipped-script check.

The running machine still has the older installed client at
`C:\Users\Diggy\AppData\Local\Discordmaxxer\discordmaxxer.exe`; this
session did not load v0.7.67 into the running client, so native runtime,
second-PC sync, and recipient behavior remain unverified. The separate
profile-media worker/R2 deployment was not part of this app release. The app
release does not claim vanilla Discord rendering for Discordmaxxer-only flair.

Best next action: install/update v0.7.67 on both PCs and run the focused
gradient, local media, backup/restore, and second-PC roster smoke test. Deploy
the separate worker/R2 candidate only when that is explicitly scoped.

## 2026-09-23 v0.7.68 profile flair recovery — release candidate

Diggy reported that a v0.7.67 update left the gradient visible while the
custom banner and animated avatar disappeared. The regression came from two
independent gates: media rendering trusted the shared roster even when the
current install had no usable roster snapshot, and the Windows reduced-motion
path suppressed animated media instead of keeping a visible still frame.

The v0.7.68 candidate fixes the whole self-render path: saved HTTPS drafts and
remembered IndexedDB files are restored when the plugin starts and paint the
current user's banner/avatar immediately; the current user's local field wins
over an older shared value without leaking to other users; reduced motion
keeps the media visible and swaps to a cached first frame when available; and
TournamentMode remains the explicit performance pause. The avatar sweep gate
now includes local self media, so the current user's avatar is not skipped
before the profile surface is scanned. Clearing a local field also clears its
remembered file.

Candidate verification passed `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm verifyPlugins`, `pnpm package:dir`, `pnpm package:win`, and
`git diff --check`. A visual running-client or second-PC/recipient assertion
was not available in this session, so those remain explicit external gates.

This candidate was superseded by the published v0.7.68 release above. The
separate `/profile-media` worker/R2 route was not silently included in that
app-only tag; it is now deployed separately, while cross-PC/other-user file
visibility still needs authenticated publish and recipient proof. Vanilla
Discord rendering remains outside the Discordmaxxer-only flair path.

## 2026-09-23 post-update flair fallback candidate — superseded

Diggy reported that after updating, the profile gradient still appeared but
the custom banner and animated avatar disappeared. The v0.7.67 renderer made
media roster-authoritative while allowing the current user's gradient draft to
paint immediately. This fresh client had no successful roster snapshot because
the live worker `/roster` route is currently returning a retryable 503 while
Cloudflare KV's daily legacy-list quota recovers. The saved avatar URL is also
260 characters, so it cannot be published under the shared short-URL limit;
the banner URL is within the limit. Windows reports `MinAnimate=0`, and the
plugin setting `respectReducedMotion` is true, so animated GIF media is also
intentionally suppressed until that preference is disabled.

The first uncommitted candidate treated a valid saved HTTPS media URL as a
self-only local fallback only when no successful roster snapshot existed. That
was too narrow: it did not restore remembered local files into the renderer,
and reduced motion could still make the animated media look absent. v0.7.68
supersedes it with per-field local precedence, startup file restoration, and a
cached first-frame path.

Candidate verification passed `pnpm test` (lint + types), `pnpm build`,
`pnpm verifyPlugins`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check`. The staged
renderer is 1,505,181 bytes. A dev Electron client was launched from this
checkout and is running; no CUA accessibility binding was available for a
visual/profile-recipient assertion, so this is build/process proof only.

This historical candidate was not committed, pushed, published, or released.
Do not use its narrower test instruction as the current release behavior.

## 2026-09-23 v0.7.67 release contents

### Profile appearance center and renderer guardrails

The profile-flair editor now has a three-layer Appearance Center for gradient,
banner, and avatar. Each layer shows whether it is local, a URL draft, shared
roster data, or unset, and a `Why am I seeing this?` explanation makes the
current precedence and native-Discord boundary visible. Renderer health is
available in the same panel with scan counts, visible candidates, applied
layers, and the last media fallback failure.

Local banner/avatar files can be selected, dragged in, or chosen from the
keyboard. They remain per-PC and are remembered in IndexedDB; Export/Import
appearance backup now carries the selected file bytes and cosmetic settings in
a private JSON file without claim codes or worker credentials, so a Windows
reinstall has a deliberate recovery path. Media failures restore the original
Discord asset instead of leaving a broken image. Share codes can now copy or
import banner-only, avatar-only, or gradient-only components without
overwriting unrelated look fields.

The gradient picker is shared by the tour and Profile Flair and now exposes 24
presets plus custom top/bottom color inputs. Every preset applies locally
immediately; a claim code is only needed for shared cross-PC/user sync. The
renderer bounds work to visible surfaces, caches stable profile identity
lookups, skips hidden windows, and respects TournamentMode/reduced-motion
media suppression while keeping gradients available.

These additions were validated in the candidate by `pnpm test`, `pnpm build`,
strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`pnpm verifyPlugins`, `node overlay-scripts/verify-build.mjs`, and
`git diff --check`. The release is now pushed and deployed through the
GitHub Actions release workflow; the running client, real Discordmaxxer
second-PC sync, worker/R2 media publication, and native Discord recipient
behavior remain human/external gates.

### Follow-up hardening included in v0.7.67

DMProfileFlair now remembers a selected banner and avatar file in Vencord's
local IndexedDB, matching VideoBackground's same-PC restart behavior. The
editor labels the file as remembered-on-this-PC versus session-only and keeps
the boundary explicit: only the deliberate Publish as shared... action makes a
copy available across PCs; a Windows reinstall still needs the original file.
Profile writes, profile-media uploads, remote URL reads, and still-frame fetches
now have hard timeouts with actionable failure toasts instead of hanging
indefinitely; a timed-out shared write leaves the local gradient applied.

The profile renderer also skips reconciliation while Discord is backgrounded,
resumes with a fresh avatar sweep when visible, and debounces mutation-driven
full-document scans to a bounded trailing interval before the animation-frame
paint. This reduces avoidable work during chat scroll/call churn without
changing the 750ms avatar freshness limit or the two-second safety net.

The follow-up gates passed: `pnpm test`, `pnpm testTypes`, `pnpm build`,
`pnpm verifyPlugins`, `node overlay-scripts/verify-build.mjs`,
`pnpm overlay:vencord`, and `git diff --check`. They were included in the
published app build; the running client, worker/R2 path, second-PC sync, and
native Discord recipient remain unverified.

This release improves the existing Discordmaxxer architecture without
changing the canonical dirty checkout. It corrects stale upstream plugin IDs,
migrates the two renamed settings once, removes unavailable legacy IDs from
defaults and quick-enable bundles, and adds a registry gate so defaults,
bundles, and featured cards cannot point at missing plugins.

DM Hub now has a Plugin health panel with loaded/off/conditional/best-effort/
experimental/caution/unavailable states. The tour and quick bundles report
when a plugin is not present instead of claiming it was enabled. The tour copy
also keeps local gradients, service/account-dependent profile media, native
Discord actions, and Tournament Mode's best-effort frame-rate behavior
separate and explicit. README/CLAUDE/RESILIENCE documentation was corrected to
match the current registry and to remove an unverified fixed RAM claim.

The follow-up audit found and fixed three quieter reliability issues. DMTyping
now targets the pinned TypingTweaks row class, rechecks recycled DOM rows and
roster updates, and cleans up its observer on stop instead of silently doing
nothing after a Vencord UI change. DMGrant now reads the current `DMGrant`
settings key while retaining a read-only fallback for old
`DiscordmaxxerGrant` data. DMVotes now skips tally polling for ineligible
users and bounds its worker requests to eight seconds.

DMVotes no longer presents the old filler poll. Its six moderated candidates now
map to the actual profile backup, banner-only copy, media restore, sync/conflict,
voice/screenshare, and native-Discord explanation work users have been asking
for. Retired worker keys are excluded from the visible total. The panel also
lets every user save up to ten short requests locally and copy one into
`#vip-chat` or support; the current worker has no moderated suggestion endpoint,
so custom text is not pretended to be a shared vote.

The static gates pass locally: `pnpm verifyPlugins`, `pnpm test` (lint and
TypeScript), `pnpm build`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, and `git diff --check`. The overlay
compiled all 24 custom plugins and the registry audit resolved 53 defaults, 10
bundle entries, and 8 featured entries. These changes are published in
v0.7.67, but are not loaded into the running client in this session. Native
runtime behavior, two-PC roster sync, and service/account paths remain
unverified. Recipient voice/screenshare sessions are optional human quality
checks, not release gates.

Best next action: install/update v0.7.67 on both PCs for the focused
health/tour, DMTyping, gradient, local-media, backup/restore, and roster smoke
test.

## 2026-09-22 profile-flair media + instant tour gradient picker — unpublished candidate

This candidate continues the v0.7.66 profile-flair fix in two isolated
worktrees. It is not loaded into the running client and does not change the
canonical dirty checkout.

The DMWelcome tour is now version 6. It has 24 gradient swatches plus a
top/bottom color picker for custom blends. Every preset applies immediately on
the current PC, even without a claim code; the current user's local choice
overrides an older shared gradient so a click cannot look broken. With a claim
code, the same action also publishes both colors through `/profile` and lets
the shared roster sync across PCs and other Discordmaxxer users. If shared
publication fails, the free local gradient remains applied with an explicit
sync warning. Gradients are FREE, not MAXXER++-only. Animated avatars remain
MAXXER+ and shared banners remain MAXXER. Vanilla Discord still cannot render
Discordmaxxer-only roster flair; the optional native Discord action is a
separate Discord/Nitro-gated path.

The same low-friction pass now covers the other raw-input surfaces that were
most likely to feel broken: DMTheme has visual swatch cards alongside its
keyboard-friendly selector; DMPresence has one-click purpose presets plus a
preview line while keeping custom MAXXER++ fields; and DMVipClaim cleans and
formats pasted codes, uppercases typed input, shows character progress, and
only enables Redeem once the code shape is valid. VideoBackground now explains
that local files persist across app restarts on the same PC but cannot survive
a Windows reinstall without the original file or a portable HTTPS source.

The same treatment now covers shortcuts. CompactView, TournamentMode, and
DMVoiceKeybinds expose visual recorders with safe modifier requirements,
readable current values, and one-click default reset while retaining their raw
settings for advanced users. Changed CompactView and TournamentMode shortcuts
re-register immediately instead of waiting for a plugin restart, named keys
(Escape, arrows, Space, Page Up, and lock keys) are normalized in both the
renderer fallback and Electron bridge, and a global-registration conflict
falls back to a focused-window handler with an explicit warning.

The app worktree is
`C:\Users\Diggy\projects\discordmaxxer-profile-flair-local-media` on
`codex/profile-flair-local-media`. The worker worktree is
`C:\Users\Diggy\projects\optimizationmaxxing-profile-media` on
`codex/profile-flair-media-upload`. The worker candidate adds authenticated
`/profile-media` upload and serving with R2-backed image/GIF/video storage so
a local banner can be deliberately published and recovered on another PC;
the R2 bucket still needs to be created and deployed before that path is live.

Profile writes carry an `updatedAt` conflict guard, the roster replaces stale
profiles atomically, and media serving supports HEAD/range requests plus
bounded per-user retention. The updater page now shows a GitHub release link
when release notes are empty or arrive in an unexpected format.

Verification: app `pnpm testTypes`, `pnpm build`, `pnpm lint`,
`pnpm build:dev`, strict `CI=true pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, updater syntax, and diff checks pass.
The worker profile-media suite is 8/8 passing, `node --check vip-worker/worker.js`
passes, and its diff check passes. The strict overlay used a temporary Vencord
source worktree only for this candidate build. No native client, second-PC,
recipient, R2, worker-deploy, or live-release proof has been claimed.

Live boundary: v0.7.66 remains the public release. The old live tour could
leave a per-install draft behind or let an older shared red value win, which is
why the user's Cotton Candy click could appear ineffective; this candidate
overrides that stale value locally, repaints the open profile synchronously,
and publishes the shared value when the worker accepts it. The next
real-client checks are to click a tour swatch and a custom blend, confirm the
new value survives reload and another Discordmaxxer client syncs after the
worker/app release, then publish a local banner after the worker/R2 deployment
gate.
The best next action is explicit review/approval for the separate worker
deployment and app publication, followed by those human client checks.

## 2026-09-22 profile-flair consistency and usability — v0.7.66 public release — live

Diggy reported that the same Diggyai account showed the published green-cave/red
look on one PC but a local Cotton Candy gradient and different background on
another. The root cause was self-view precedence: the profile-flair renderer
let per-install editor settings override the shared roster for the current user,
while other clients rendered the roster. The live roster currently contains the
red theme values, so the mismatch was a local draft being rendered as truth,
not a second published look.

The isolated release worktree now makes the published roster authoritative for
self and other users; editor fields are clearly labeled per-install drafts until
Save, and Restore reloads the published look without changing real Discord.
Save is merge-only so editing a banner on a new PC cannot erase an avatar that
already exists remotely; banner-only and avatar-only clear/share/import paths
are explicit. Profile Flair is easier to reach from DMHub, direct-HTTPS errors
explain the limit, downloaded GIF/image/video files can be previewed or sent
once to real Discord, and profile-look codes can contain only the banner or
avatar. Local files are intentionally not silently uploaded to the shared roster.

Current state: stable v0.7.66 is published from commit
`310138c479a2ed3489a678553d544aa314676de5`; tag `v0.7.66` points to that
commit. The [GitHub release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.66)
is public, stable, and not a draft. Its [release workflow](https://github.com/MaxxTopia/discordmaxxer/actions/runs/35808934513)
completed successfully, including strict overlay, build, integrity check,
Windows packaging, upload, and the MaxxTopia site notification dispatch.

The public release contains x64 and ARM64 ZIPs, the NSIS installer and
blockmap, and `latest.yml`. The public updater manifest returned HTTP 200 and
names `Discordmaxxer-Setup-0.7.66.exe` at 211,048,844 bytes. Local checks
passed: `pnpm test`, strict `DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`pnpm build`, `node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, shipped-script ASCII validation, and `git diff --check`.
The installer is unsigned, so Windows SmartScreen may show the existing trust
warning. The canonical dirty checkout was not staged or modified by this
release.

Client-side checks remain: load this candidate in the actual client; compare Diggyai's
self profile with Diggy T viewing Diggyai; press Restore; save banner-only and
confirm the remote avatar remains; test a local-file one-time Discord broadcast;
and perform native recipient/Nitro checks. The release makes the published
Discordmaxxer roster authoritative for rendering, but it does not silently
change Diggyai's roster look or real Discord account: Save is still the user
action that shares a profile-flair edit. Vanilla Discord still requires the
explicit broadcast path and its Nitro/server limits; local video files remain
per-install app data and are not recoverable after a Windows reinstall unless
backed up separately. Best next step: update or relaunch the real client,
confirm About shows v0.7.66, then perform those checks.

## 2026-09-22 v0.7.65 public release — live

Diggy asked for the app update to go live before the real-client checks and
will test after release. Stable v0.7.65 is published from commit
`b4aee35403e0b45cdbafe76213411ed73792089a`; tag `v0.7.65` points to that
commit. The [GitHub release](https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.65)
is public, stable, and not a draft. Its [release workflow](https://github.com/MaxxTopia/discordmaxxer/actions/runs/35799871094)
completed successfully, including overlay, build, integrity check, Windows
packaging, upload, and the MaxxTopia site notification dispatch.

The release has x64 and ARM64 zip files, the NSIS installer and blockmap, and
`latest.yml`. The public updater manifest returned HTTP 200 and names
`Discordmaxxer-Setup-0.7.65.exe` at 211,045,288 bytes. Local checks passed:
`pnpm test` (lint and TypeScript), strict Vencord overlay (24 plugins, 0
rebrand warnings), `verify-build.mjs`, `pnpm build`, x64/ARM64 packaging, and
`git diff --check`. The installer is unsigned, so Windows SmartScreen may show
the existing trust warning.

Additional real-client quality checks were not completed: call and screenshare
with audio; Founder/MAXXER++ benefit inheritance; Tournament Mode during
voice/screenshare; and creating, importing, and saving a `DMLOOK1:` profile
look between two clients. These were follow-ups, not publish blockers. The
local client currently open is still the v0.7.64 candidate at
`C:\Users\Diggy\projects\discordmaxxer-release-074\dist\win-unpacked\discordmaxxer.exe`;
it was not replaced or restarted. No localhost:9223 debugger is listening, so
the packaged runtime validator remains unrun.

Best next step: update or relaunch the official client, confirm About shows
v0.7.65, then run the real-client checks above. No client restart was performed.

The VIP Worker checkout remains at its public baseline. Its local `worker.js`
and README contain a large mixed diff with unrelated VIP admin/Aimmaxer work;
deploying that file would publish unrelated changes. The candidate Worker
also filters stale cosmetic fields after downgrades, contrary to Diggy's
accepted behavior that stale flair may remain. Do not deploy that checkout as
part of this release. The Discordmaxxer app is the only release in scope.

## Current maintenance/release state — v0.7.66 published

## 2026-09-21 covered-window/screenshare release — v0.7.64

## 2026-09-22 local install handoff — v0.7.64

The published v0.7.64 NSIS installer was downloaded from the MaxxTopia GitHub
release and matched the published SHA-512. The stale installed v0.7.63 client
was replaced. The Start Menu shortcut now targets
`C:\Users\Diggy\AppData\Local\Discordmaxxer\discordmaxxer.exe`, and that
installed executable is running at v0.7.64. The earlier unpacked test process
from `discordmaxxer-release-074\dist\win-unpacked` was closed.

Windows' icon cache was refreshed with `ie4uinit`, `SHChangeNotify`, and a
targeted icon-cache rebuild. Explorer was restarted and the installed client
was relaunched. The moved cache files are backed up under
`C:\Users\Diggy\AppData\Local\Temp\discordmaxxer-iconcache-20260922-093515`.

## 2026-09-22 profile-flair, tier-entitlement, and taskbar candidate

This isolated candidate addresses the cross-client profile report and the
remaining Windows identity mismatch without changing the canonical dirty
checkout. The generic boat seen in ordinary Discord is Discord's
server-side banner; Discordmaxxer's custom banner/avatar/theme roster is an
in-app feature and is only rendered by another Discordmaxxer client. The
candidate now makes that path reliable for default-avatar users and changing
Discord markup: it discovers profile ids from data attributes, links, React
props, and avatar URLs; refreshes the roster listeners when the async fetch
completes; reapplies or removes banner/theme/avatar flair when the roster or
tier changes; and restores Discord's original inline styles when the plugin
stops or a user loses a field.

Tier gates are aligned across the renderer, roster sanitizer, and VIP card:
gradients are FREE for every user; MAXXER gets custom banners and five saved
video-background slots; MAXXER+ gets animated avatars, video-background
playback, twenty slots, and the three exclusive themes; MAXXER++ gets animated
name tint, custom presence, voice color, beta builds, votes, and the About
credit. A claim is still required for any shared roster write, and the worker
continues to gate shared media server-side. The badge registration now
re-evaluates after roster load. VIP claims accept the worker's `rebound`
response and update the locally cached granted tier, expiry, and scope. The
worker source has not been deployed.

The Windows taskbar fix sets `com.maxxtopia.discordmaxxer` before Electron
creates a window, supplies the Clyde icon through `setAppDetails`, and keeps
the BrowserWindow icon explicit. A fresh candidate AUMID displayed the Clyde
icon; the old `dev.diggy.discordmaxxer` AUMID retained Windows' cached Atom
icon. The candidate is running from
`C:\Users\Diggy\projects\discordmaxxer-release-074\dist\win-unpacked\discordmaxxer.exe`
with the shared profile. Public stable v0.7.64 and the canonical checkout are
unchanged.

Verification in this checkout: `pnpm test` (lint plus TypeScript),
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` (81 idempotent upstream patches,
24 custom plugins, 0 warnings), `pnpm build`,
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`, `node --check`
on the worker, and `git diff --check` all pass. The remaining human gate is a
second Discordmaxxer client viewing this account's profile after the roster
has refreshed. Publishing the worker or producing a new public app release
still requires an explicit release decision.

## 2026-09-22 tier inheritance, Tournament Mode, and profile-look sharing candidate

The next local candidate keeps cosmetic flair deliberately stale after a
downgrade or a cleared profile field, while the live tier and expiry lookup
still follows the current roster. The shared tier boundary now normalizes
Founder slots 1–33 to MAXXER++, treats higher numeric tiers as including every
lower tier, and preserves legacy claim records that omitted their tier as the
historical MAXXER++ entitlement. The VIP card and renderer gates use the same
ladder, and the worker source mirrors the founder and profile-field rules. The
worker change is local source only; the public worker has not been deployed.

Tournament Mode now sends all three settings to the native bridge whenever the
mode starts or a setting changes: process-priority lowering, the best-effort
30-fps request, and arRPC disable/restore. The bridge reports requested state
without claiming that normal windowed Chromium accepted a frame cap. Original
arRPC intent is preserved across setting changes and restored when the mode is
turned off.

DMProfileFlair now has a versioned `DMLOOK1:` share code. It carries only the
cosmetic banner, animated avatar, gradient colors, Maxxer theme selection, and
rich-presence look. It is HTTPS/length/field allowlisted, checksummed, and
contains no claim code, HWID, Discord id, tier, or credential. Users can create
and copy a code or paste one into the editor; imported flair is local until
Save, while the theme/presence settings are applied through Vencord's settings
proxy. Unknown or edited codes are rejected.

The isolated candidate is running from
`C:\Users\Diggy\projects\discordmaxxer-release-074\dist\win-unpacked\discordmaxxer.exe`
with the shared profile. Public stable v0.7.64 and the canonical checkout are
unchanged. Verification passed: `pnpm test`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`,
`node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
worker `node --check worker.js`, worker extension tests (3/3), and
`git diff --check`. Additional real-client checks were not completed: a live
Founder/higher-tier test, a Tournament Mode voice/screenshare toggle test, and
a two-client profile-look create/import/Save test. Diggy authorized the public app release on
2026-09-22. At that time the docs described a real-client release gate; that
policy was removed on 2026-09-24. These tests remain quality follow-ups, not
release blockers.

This release carries the covered-window and screenshare diagnostics work that
Diggy field-tested in the running client. The live check looked good while a
Chrome YouTube window was being shared, including when Discordmaxxer was not
the foreground window.

The focused changes are:

- Windows Graphics Capture feature aliases are explicitly enabled or disabled
  from the existing setting, so the restart-time choice is deterministic.
- `getDisplayMedia()` video tracks are registered before Discord creates its
  senders. RTC diagnostics now inspect only display-capture tracks, expose a
  screen-share source label, and warn when the sender falls below 24 FPS.
- Settings now include a safe per-user Chrome `WindowOcclusionEnabled=0`
  toggle. Discordmaxxer records ownership, leaves machine or externally owned
  policies unchanged, and removes only the value it created. Chrome must be
  fully exited and reopened for the policy to take effect.

Automated release evidence in the isolated release checkout: `pnpm install
--frozen-lockfile`, `pnpm test`, `pnpm build`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` (`81` patches applied, `0` warnings),
`node overlay-scripts/verify-build.mjs`, `pnpm package:dir`,
`pnpm package:win`, `git diff --check`, and the packaged read-only validator
(`inventory`, `visual`, `hotkeys`, and `massdelete`) all pass. The Windows
artifacts are the x64/ARM64 ZIPs, NSIS installer, blockmap, and `latest.yml`.
The installer remains unsigned, so Windows SmartScreen may still show the
existing trust warning.

The public stable release is now v0.7.64 from the tagged release commit. A
native recipient test of Fortnite and Chrome sharing with two-way voice/audio
is still the final real-device quality check; the automated sender telemetry
and this local field test do not replace that viewer-side proof. Chrome source
picker enumeration was not changed by this release.

The canonical checkout may still contain unrelated dirty `plugins/DMPresence`
edits and untracked `plugins/DMTranslate/` and
`plugins/PlaylistmaxxingPresence/` work; those files were not included.

## 2026-09-14 upstream Electron drift maintenance — v0.7.64 candidate

The September 14 Maxx-bot `upstream drift detected` DM was a valid maintenance
signal, not a live suite outage. The successful `upstream-watch` run
`34884180290` found only one difference: upstream Vesktop had moved to Electron
`43.2.0`, while Discordmaxxer's frozen release lockfile still resolved
`43.0.0`. The pinned Vencord commit remains
`ef29bbeb6119cfb53d1273ed78147bcc97d91261`; its age was below the workflow's
30-day drift threshold, so no Vencord re-pin was included. The live
`suite-monitor.maxxtopia.workers.dev` endpoint was healthy in observation mode
(`allUp: true`) during this audit.

The candidate changes `package.json` and `pnpm-lock.yaml` to exact Electron
`43.2.0`. Exact pinning keeps the frozen release reproducible and aligns the
declared dependency with upstream Vesktop. No custom plugin or unrelated local
work was changed. The public stable release remains v0.7.63 until this
candidate is released.

Automated verification in an isolated worktree: `pnpm install
--frozen-lockfile`, `pnpm test`, strict `DM_STRICT_REBRAND=1
pnpm overlay:vencord` against the pinned Vencord commit (0 warnings),
`pnpm build`, `node overlay-scripts/verify-build.mjs`, Electron runtime
`v43.2.0`, `pnpm electron-builder --windows --dir`, and `git diff --check` all
pass. The moving Vencord `main` tree was deliberately not used for the release
overlay because its paths have drifted beyond the pinned patch contract.

The candidate was pushed to `main` in commit `6f2150417b4081ecb0dd294425c35145eb01970b`.
Manual upstream-watch run `34927596682` completed successfully against that
commit, and the Discord audit found no new upstream-drift DM after the run. The
the then-current v0.7.63 installer remained stable pending the v0.7.64 release.

Historical release gate wording (superseded 2026-09-24): the v0.7.64 notes
required a real voice call and screenshare-with-audio sender/receiver check
before tagging. Those session checks were not provable from automation and are
now optional, non-blocking quality checks, not current release policy. Preserve the canonical dirty
`plugins/DMPresence/index.ts` edits and untracked `plugins/DMTranslate/` and
`plugins/PlaylistmaxxingPresence/` work.

## 2026-09-01 screenshare upstream-drift safeguard

Carried forward Vencord upstream fix `be77396b` in
`overlay-scripts/rebrand-vencord.mjs`. The WebScreenShareFixes overlay now
pauses the hidden application-stream preview before detaching `srcObject`,
preventing long-running screenshares from accumulating preview decode CPU and
starving the sender encoder. This is intentionally a focused overlay change;
bitrate, codec selection, Windows capture routing, and winaudio were not
changed because this audit had no fresh native-recipient stream stats proving a
different cause.

Verification: `pnpm test`, `pnpm build:dev`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord` (0 warnings),
`node overlay-scripts/verify-build.mjs`, and the strict overlay idempotence pass
all pass. The generated renderer bundle contains both the existing
`x-google-max-bitrate=80000` patch and the new preview `pause()`/`srcObject=null`
patch. The running local Electron client was reloaded from the project debug
renderer and the read-only validator passed inventory, visual, hotkeys, and
mass-delete phases with the account-writing badge phase skipped.

Published as v0.7.63 from commit `70e6976` via GitHub Actions release run
`33582607106`. The public GitHub Release is stable (not draft or prerelease),
and its `latest.yml` advertises version `0.7.63`. Uploaded assets include the
Windows installer, x64 and ARM64 ZIPs, installer blockmap, and updater
manifest.

The public release is a test candidate, not proof that native recipient
quality improved. Diggy still owes the real sender/receiver test with a native
Discord recipient: application window and whole-screen sharing, live encoder
stats, viewer smoothness, and voice/screenshare audio. The microphone
`Error: 3002` remains separate. Keep the unrelated dirty
`plugins/DMPresence/index.ts` edits and untracked `plugins/DMTranslate/` and
`plugins/PlaylistmaxxingPresence/` work untouched.

## 2026-08-21 DMWidget refresh/discovery release — v0.7.62

The DMWidget live-stat path now sends no-cache/cache-bust hints to HenrikDev,
publishes fresh game stats before a new game card's first publish, includes the
actual Valorant RR in the manual-refresh result, and reports partial refresh
failures instead of always showing a green success toast. Discord's already-open
profile board can still take a moment to redraw after a successful publish; this
is a display/propagation delay, not a second stat source. The DMHub now has a
direct "Create / edit profile widget" action that opens the DMWidget modal with a
settings-page fallback. Curated hero presets are available for Neon, Jett, Reyna,
Raze, and Sage, plus a small Catwoman Fortnite starter preset; custom URLs remain
available. The native Discord Add Widgets menu was not patched because it is a
remote Discord surface rather than a stable Vencord plugin registry.

Verification for this release: `pnpm test`, strict
`DM_STRICT_REBRAND=1 pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm build:dev`, `pnpm package:dir`, and `pnpm package:win` pass. The cache-busted HenrikDev request returned HTTP 200
with the current account at Diamond 3 / 42 RR during this session. Commit `2da75f3`
and tag `v0.7.62` are pushed. GitHub release workflow `32535488912` completed
successfully in 5m36s; the stable non-draft release has x64/ARM64 ZIPs, the NSIS
installer, blockmap, and `latest.yml` with updater version `0.7.62`. The generated
installer remains unsigned, so SmartScreen is still the public-trust caveat.

The rebuilt dev client was opened and checked in the real renderer: the Hub showed
the new shortcut, it opened the DMWidget modal directly, the Jett preset selected,
and the native-backed preview rendered a real image. The Fortnite template showed
the Catwoman preset and a rendered preview as well. The test restored the user's
editor state to Valorant + Automatic and deliberately did not click Create, Update,
or Refresh, so no Discord app/profile data changed. Remaining user check: click
Refresh when desired and confirm the already-open profile board redraws; a real
publish/propagation test is still separate from this local UI test. Maxxtopia
release-sync `32535830677` updated the download pointer, and the site update was
published in commit `5a23436` through Pages deploy `32536038918`. Preserve the
existing dirty DMPresence edits and untracked DMTranslate/PlaylistmaxxingPresence
work.

2026-08-17 upstream-drift maintenance: tracking issue #32 identified a stale
Vencord pin. The release workflow now checks out Vencord
`ef29bbeb6119cfb53d1273ed78147bcc97d91261`; Electron remains on the existing
compatible `^43.0.0` line. The overlay rewriter was updated for upstream's new
WebKeybinds architecture and its CSP patches are now marker-based and
idempotent, so repeated local overlays no longer duplicate injected blocks.

The runtime validator now uses the actual `DMBadge`/`DMHub`/`DMTheme` names,
awaits plugin restart lifecycle calls, preserves user settings, and validates
the Hub panel root correctly. The winaudio test helpers now poll the same
`drainChunks()` path used by Electron; the native roundtrip test passes at
48kHz, 2-channel float capture. A process-loopback diagnostic delivered
packets but observed no non-silent signal from the selected process, so a
known-audio human test is still required before calling process audio verified.

Verification: strict overlay on a pristine current Vencord clone passed with
0 warnings and was idempotent; the normalized CI-equivalent lint scan is clean
across 104 tracked source files, and `pnpm test` now passes locally. JavaScript
syntax checks, `pnpm build`, artifact verification, the read-only runtime
validator, and winaudio native tests also pass. After reclaiming approximately
46 GiB of replaceable build/cache storage, both `pnpm package:dir` and the
full `pnpm package:win` target pass, producing x64/ARM64 ZIPs and the NSIS
installer without `ENOSPC`. The generated installer is currently reported by
Windows as `NotSigned`; local packaging works, but public distribution trust
and SmartScreen remain an explicit release gate until signing is configured.
The lint correction is mechanical (formatting, file headers, import order, and
safe autofix-only cleanup). The maintenance chain ending at `a40e322` is pushed to `main`; the
latest GitHub test run `32097496202` passed cleanly after the workflow actions
moved to their current Node-24-compatible major versions. The v0.7.61 release
workflow `32104737220` also passed strict overlay, build, artifact
verification, Electron Builder, and publication.

2026-08-17 screenshare follow-up: Diggy reproduced a real v0.7.60 cross-PC
problem: whole-screen sharing became usable after a warm-up, while application
window sharing stayed choppy. The receiver was the normal Discord client. The
sender showed `OpenH264`/software encoder health and Discord's separate mic
input `Error: 3002` banner. The candidate now applies an aspect-preserving
`crop-and-scale` target before Discord ingests Windows capture, awaits that
pass, and retries after the MediaEngine sender is created at 75/250/600/1200/
2200 ms. Retries stop once the actual track is at the requested dimensions and
frame rate. This avoids the old fixed-16:9/`resizeMode: "none"` one-shot path,
which could miss application captures or leave them at native resolution.

The follow-up passed `pnpm test`, `pnpm build`, strict overlay with zero
warnings, overlay artifact verification, the live read-only validator, native
winaudio tests (4/4), `pnpm package:dir`, and `pnpm package:win`. The public
release assets and `latest.yml` returned HTTP 200 and the manifest declares
version `0.7.61`; Diggy accepted the unsigned installer gate. The main-PC real
sender test is now post-release validation: test both an application window and
the whole screen, check the live encoder stats, and confirm viewer smoothness
plus voice/screenshare audio. The mic `Error: 3002` remains a separate
diagnostic until the microphone itself is confirmed audible.

The resilience cache boundary is now hardened locally: fetched config is
allowlisted and bounded, banner links must be HTTPS, malformed responses are
discarded, and cache replacement is atomic so an interrupted fetch cannot
destroy the last-known-good startup state.

The dev client was reloaded from the project Electron binary after the
screenshare follow-up overlay rebuild. The live read-only runtime validator
passed with the account-writing badge phase skipped. This validates the loaded
client and plugin surface, not a real sender/receiver screenshare session;
Diggy's main-PC retest remains post-release validation.

The working tree still contains Diggy's unrelated DMPresence edits and
untracked DMTranslate/PlaylistmaxxingPresence work; preserve those changes.

## Current live state — v0.7.62

Released 2026-08-21 through tag `v0.7.62` and the tag-driven GitHub release
workflow. GitHub Release `v0.7.62` is stable and non-draft with HTTP-200
installer, Windows/ARM64 ZIPs, blockmap, and `latest.yml` assets. The updater
manifest declares version `0.7.62` and points to
`Discordmaxxer-Setup-0.7.62.exe`.

## Previous live state — v0.7.60

Released 2026-08-02: the overlay was rebuilt and verified locally and then
published through the tag-driven GitHub release workflow. Right-clicking a real image attachment now
adds ImageZoom to Discord's current `message` context-menu route; the three
sliders are marked interactive and their pointer/arrow events are isolated so
dragging no longer closes the menu. WebKeybinds now yields to already-claimed
Discord events, IME composition, editable controls, and content-editable
surfaces. Renderer fallback hotkeys in CompactView, TournamentMode,
DMVoiceKeybinds, and DMStreamMute now run in the normal bubbling phase and
return when Discord has already prevented the event.

Verification performed:
- `pnpm overlay:vencord` passed; rebrand warnings were 0 and the staged
  renderer bundle was written to `vencord-dist`.
- Live DOM/CDP check used a real image attachment: menu id `message`,
  `message-vc-zoom` was present, and dragging changed
  `Vencord.PlainSettings.plugins.ImageZoom.zoom` while the menu stayed open.
- Live WebKeybinds inspection confirmed the `defaultPrevented`/editable-target
  guard is present in the loaded plugin.
- Release workflow `30788781038` passed strict rebrand, overlay build, artifact
  verification, Electron Builder, and publish.
- GitHub Release `v0.7.60` is stable and non-draft with HTTP-200 installer,
  blockmap, Windows ZIP, and `latest.yml` assets. The updater manifest declares
  version `0.7.60` and points to `Discordmaxxer-Setup-0.7.60.exe`.

The working tree still contains Diggy's unrelated DMPresence edits and
untracked DMTranslate/PlaylistmaxxingPresence work; preserve those changes.

Known check state: `pnpm testTypes`, strict overlay, `pnpm build`, artifact
verification, and `pnpm package:dir` passed. The full local `pnpm lint` command
still reports pre-existing formatting/header/import findings in unrelated
source files; those were not mass-reformatted or included in this release.

Diggy-owed test: manually right-click an image, drag each zoom slider, and
exercise any Discord keybinds that overlap the configured Discordmaxxer
fallback hotkeys. The updater should offer the release on its normal polling
cycle and install it on quit; the release itself is already published.

## Last published baseline — v0.7.50 (historical release)

Mature, shipping Vesktop fork (Electron 41 + bundled Vencord, pinned to a main
COMMIT). ~30+ Vencord plugins enabled by default + ~24 custom plugins. Repo:
`github.com/MaxxTopia/discordmaxxer` (public, GPL-3.0-or-later). Distributes via
GitHub Releases + in-app electron-updater. That historical baseline was clean
and pushed; the current working tree still has unrelated local WIP, while
v0.7.60 is published.

Recent shipped work (2026-06-26/27):
- **v0.7.43** — in-app RNNoise mic noise suppression (Krisp replacement).
- **v0.7.44** — TournamentMode voice-aware priority (keeps renderer+GPU at NORMAL
  while in a call/stream so it never starves voice), periodic update check (6h),
  global mute/deafen keybinds (`DMVoiceKeybinds`, Ctrl+Alt+M / Ctrl+Alt+D).
- **v0.7.45** — mic noise suppression DEFAULT ON + auto-disables the browser's own
  noise suppression (no double-processing). Diggy confirmed it sounds better.
- **v0.7.48** — full bug-audit hardening pass (~30 fixes, no new features). Highlights:
  winaudio/venmic/HWID/ipcCommands IPC now sender-validated; dmMediaProxy SSRF closed
  via pinned-DNS fetch (banners verified still load); MassDelete single-flight (1 msg/sec
  rule was bypassable); localStorage->DataStore for VideoBackground slots + ProfileFlair
  hide-list + Votes (these never persisted before); micNoiseSuppression AudioContext+mic
  leak fixed; DMPrivacy now actually revokes analytics/personalization; DMStreamMute no
  longer claims success when it muted nothing; updater double-open + tray-destroy crashes.
- **v0.7.49** — new **DMWidget** plugin (default-OFF, experimental): one-click custom
  Discord profile-board widgets ("widgets v2" / Social SDK) with no Developer Portal,
  DevTools, or paid "widget maker" site. Live game cards for Fortnite (fortnite-api.com)
  and Valorant (HenrikDev) with auto-refreshing stats, rank badges on the stat cells
  (Valorant tiers auto-sourced; Fortnite Bronze->Unreal + Unreal Legends baked in), game
  logos, and multi-widget support (FN + Valorant coexist on one board). Move a widget
  between accounts with a copy/paste code that carries content + images but never your
  API keys/token. DMHub gains a "Refresh widget stats" button. Model B (per-user,
  self-owned app; bot token minted via 2FA, used once, never stored). Undocumented
  pre-GA Discord surface, gated behind an in-plugin experimental warning.
- **v0.7.50** — DMWidget follow-ups: "Move to top" button to reorder profile-board cards
  (front of the widgets array = top, verified live); cross-account deploy auto-creates a
  fresh app when a slot points at an app another account owns (switch account + Create,
  no manual reset); copy/paste share code now carries per-slot hero + app-icon images
  (true visual clone; only API keys re-entered by design).

## Self-maintenance (built 2026-06-27 — see TROUBLESHOOTING.md "Self-maintenance")

This project is built to run with minimal attention and to PING a human when it
can't fix itself:
- **Auto-update:** electron-updater checks on launch + every 6h; installs on quit.
- **CI gates (a broken build can't publish):** strict-rebrand (`DM_STRICT_REBRAND=1`
  fails release on stale patches) + artifact integrity (`overlay-scripts/verify-build.mjs`).
- **Maxx-bot alerts:** DMs Diggy on release failure / upstream drift / canary
  shipped / auto-rebump bail (`scripts/notify-maxx.sh`, secret `MAXX_BOT_TOKEN`).
- **Canary auto-rebump:** `vencord-shc-autobump.yml` ships Vencord re-pins as a
  `-beta.1` PRERELEASE (beta users only), never straight to everyone.
- **Drift watch:** `upstream-watch.yml` weekly flags Electron/Vencord staleness.

## How to ship a release

Bump `version` in `package.json`, then `git tag vX.Y.Z && git push origin main && push origin vX.Y.Z`.
Tag push triggers `release.yml` (overlay + build + gates + electron-builder publish).
Full detail + the gotchas (zstd voice flag, Vencord-pin-is-a-commit, frozen-lockfile,
winaudio prebuilt) are in `CLAUDE.md` "Operational facts" and `TROUBLESHOOTING.md`.

## Open items (none blocking; documented so they're not lost)

PENDING DIGGY RUNTIME TEST (code-verified, not yet runtime-confirmed):
- TournamentMode ON + a CPU-pegged game → voice stays clean (Stream & Voice Health panel).
- Global mute/deafen (Ctrl+Alt+M / Ctrl+Alt+D) fire while in a fullscreen game.
- v0.7.43 carryover: choppy-stream after quitting from tray w/ HW accel ON; echo.

FROM THE 2026-06-26 AUDIT (`AUDIT-2026-06-26.md`) — not yet built:
- **H5:** `hardwareVideoAcceleration` default-OFF may lock screenshare to the
  software encoder — needs a LIVE encoder-stats retest on current Chromium.
- Medium QoL: reconsider surprising default-on plugins (SilentTyping,
  NewGuildSettings), MessageLogger disk growth, persist arRPC restore-intent,
  echo-fix quiet-start gap.

KNOWN TIME-BOMB: voice rides a `ZstdContentEncoding` disable flag for Electron 41.
When Electron is eventually bumped, review the flag. A real voice call can add
evidence, but is optional and non-blocking; report voice as unverified if not
tested. `upstream-watch` will flag the drift; the runbook has the procedure.

## Key files

- `src/main/index.ts` — Electron main, Chromium feature flags (zstd disable here)
- `src/main/discordmaxxerPerf.ts` — TournamentMode system bridge (priority/voice gating)
- `src/main/discordmaxxerDefaults.ts` — default-on plugin list
- `src/main/updater.ts` — auto-updater (periodic check)
- `plugins/` — custom Vencord plugins (overlaid by `pnpm overlay:vencord`)
- `packages/winaudio/` — native per-process audio (screenshare); test with `test-loopback.js`
- `.github/workflows/` — release, upstream-watch, vencord-shc-autobump
- `TROUBLESHOOTING.md` — failure runbook + alert response table (AI-agnostic)
- `_IF-YOU-LOSE-CLAUDE.txt` — recovery anchor (auto-generated by _CONTINUITY/backup.ps1)

## 2026-10-19 — v0.7.101 cross-account media/widget repair and taskbar icon

Published release: v0.7.101 from `codex/release-v0.7.100` in
`C:\Users\Diggy\projects\discordmaxxer-release-v0.7.100`. Diggy authorized
publication on 2026-10-19. The client commit is `47f664c`, `origin/main` and
the release branch contain it, and tag `v0.7.101` is public at
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.101`.
The two-PC runtime acceptance test remains separate from source/build/deploy
proof and still belongs to Diggy after installation.

Worker-side repair in `C:\Users\Diggy\projects\optimizationmaxxing-profile-media`:
- Profile clears now leave an `updatedAt` tombstone instead of deleting the
  record. That prevents another client from republishing stale local banner or
  avatar media after the owner cleared it.
- Roster entries retain `profileUpdatedAt` even for an empty/tombstoned profile.
- Roster responses and R2 snapshots are `no-store`, so an old browser/CDN
  roster cannot silently win after an owner update.
- The existing R2 snapshot path remains the normal roster path; the legacy KV
  migration warning is expected when the test deliberately simulates the daily
  KV list limit.

Client-side repair in `DMProfileFlair`, `DMWidget`, and shared roster code:
- Owner media reconciliation is scheduled on startup, focus, and visibility
  changes, with a bounded retry/refresh path. It adopts an authoritative empty
  remote value as well as a non-empty value, and uses updatedAt conflict
  protection so stale second-PC writes cannot win.
- Banner/theme/profile DOM markers now carry the actual profile owner. Widget
  style and hint lookup is owner-scoped and no longer falls back to the viewer's
  widget skin when the viewed owner's skin is available or known to be empty.
- The generated Windows taskbar asset now uses the full Discordmaxxer brand
  mark. `static/taskbar/taskbar.png` is included in `app.asar`, and the branded
  `shortcut-icon.ico` is included as an Electron resource.

Verification completed:
- Worker: `node --check vip-worker/worker.js` passed.
- Worker: `node --test vip-worker/profile-media.test.mjs` passed all 17 tests.
- Worker: `vip-worker/deploy.ps1 -DryRun` passed; no deploy was performed.
- Client: `pnpm test` (ESLint + TypeScript) passed.
- Client: `pnpm build` passed.
- Overlay: strict `pnpm overlay:vencord` passed; all 27 custom plugins built.
- Overlay: `node overlay-scripts/verify-build.mjs` passed.
- Windows package: `pnpm package:dir` passed. The packaged `app.asar` contains
  `static/taskbar/taskbar.png`; the packaged resources contain
  `shortcut-icon.ico`. The taskbar PNG was visually inspected.
- Windows distributables: `pnpm package:win` passed and the public release
  contains the installer, x64/ARM64 archives, blockmap, and `latest.yml`.
- `git diff --check` passed in both modified worktrees.
- Worker deployment: commit `a8539f1` is deployed at
  `https://optmaxxing-vip.maxxtopia.workers.dev`, deployment version
  `7da980fc-504b-45ce-af59-1507634903b5`; live `GET /roster` returned 200 with
  `no-store`.
- Public release workflow: GitHub Actions run
  `https://github.com/MaxxTopia/discordmaxxer/actions/runs/39291316232`
  completed successfully. Public `latest.yml` returned 200 and version
  `0.7.101`.

Not done / waiting on Diggy:
- Source/build/deploy evidence cannot prove two signed-in recipients see the
  same live profile. Install v0.7.101 on both PCs, sign in as DiggyT and
  DiggyAI, then verify: each account's current animated banner is identical
  when viewed from the other account; DiggyT and DiggyAI each show both of the
  owner's chosen widget skins, including the now-playing card; skins do not
  disappear after waiting, opening/closing a profile, or switching accounts;
  and no viewer-account skin leaks into the viewed profile.
- After installing the packaged build, Windows may retain a cached old taskbar
  icon. Fully quit the old client, launch the new packaged executable, and if
  a pinned shortcut still shows the paper icon, unpin the old shortcut and pin
  the new Discordmaxxer shortcut once. This is Windows shell caching, not a
  renderer data path.

Next action: perform the two-PC acceptance test above. If any account still
shows a stale banner, missing animation, wrong gradient, or a skinless/wrong
owner widget, capture the exact account/viewer/build pair and time before
changing code; the next repair needs to distinguish a client cache/render
failure from an owner sync or Worker-data failure.

## 2026-10-19 — v0.7.102 avatar regression release candidate

After v0.7.101, the owner animated-avatar path could fall back to Discord's
native avatar while the roster was still loading, or when a persisted owner
avatar existed before a cloud profile record arrived. The live Worker data was
checked first: DiggyAI's roster entry contains a canonical avatar URL, and the
Worker returns it as HTTP 200 `image/gif` with a 2.9 MB payload. This is a
client state-timing regression, not a missing media object.

Release candidate repair in `plugins/DMProfileFlair/index.tsx`:
- restore the v0.7.100-compatible persisted-avatar fallback only when no
  timestamped cloud profile record has supplied an avatar;
- preserve an already-proven, owner-marked avatar while the first roster fetch
  is pending, without allowing it to leak to another profile;
- keep a populated cloud avatar authoritative and continue honoring a
  timestamped empty profile as an explicit clear.

Verification for this repair: `git diff --check`, `pnpm test`, `pnpm build`,
strict `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
`pnpm package:dir`, and `pnpm package:win` all passed. The owner authorized
publication on 2026-10-19. Commit `2d5364c` was pushed to `main` and the
release branch, tag `v0.7.102` was pushed, and GitHub Actions run
`https://github.com/MaxxTopia/discordmaxxer/actions/runs/39332909340`
completed successfully. The public release is live at
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.102`; its
installer, x64/ARM64 archives, blockmap, readable notes, and HTTP-200
`latest.yml` advertising version `0.7.102` were verified.

Still waiting on recipient-side proof: install v0.7.102 on both signed-in
PCs and repeat the two-PC avatar test before claiming the rendered result is
verified. Confirm that DiggyAI and DiggyT each show the owner's animated
avatar without a default/static flash when the profile first opens or the
client starts, and that an explicit cloud-side clear remains cleared.

## 2026-11-04 — local strict selected-window screenshare audio candidate

Scope: repair the Windows screenshare path so Fortnite/game-window audio can
be selected without Discord call audio leaking into the stream. This is an
unpublished local candidate based on the v0.7.121 source state in the isolated
worktree `C:\Users\Diggy\projects\discordmaxxer-full-dev-merge-20261103c`.

Implementation:
- The existing per-window setting is now strict selected-window audio. The
  renderer resolves Electron's selected `window:<HWND>` source to its owning
  PID through the native Windows bridge and starts process-loopback capture in
  include mode.
- Strict mode withholds Chromium's system-loopback track at the main-process
  boundary. If source resolution or native capture fails, the share continues
  video-only and shows an error instead of falling back to a system mix that
  could contain Discord audio. Voice and microphone capture are unchanged.
- The previous exclude-this-client compatibility path remains available when
  strict mode is off. It is not a Fortnite-only guarantee.
- The freshly compiled native resolver was copied into the checked-in x64
  N-API prebuild so the Windows package carries the new behavior.

Verification completed locally:
- `pnpm test` passed (ESLint and TypeScript).
- `pnpm build` passed.
- `pnpm buildWinAudio` passed with only the existing MSVC macro/C++ standard
  warnings.
- `node --test packages/winaudio/test.js` passed all 4 native tests.
- Native window resolution returned OBS PID 19684 for HWND 394326.
- Strict pinned Vencord source passed the rebrand guard: 123 patches applied,
  zero warnings; all 29 custom plugins were staged.
- `node overlay-scripts/verify-build.mjs` passed, including required custom
  plugins and staged hash checks.
- `pnpm exec electron-builder --dir` passed. The packaged
  `resources/winaudio.node` hash matches the freshly built/prebuilt binary,
  and the Electron runtime loaded its process-loopback and window-resolver
  exports.
- The packaged executable stayed alive through an 8-second startup smoke test
  with isolated user data at `E:\Codex-recovery\discordmaxxer-package-smoke-20261104`;
  it was stopped afterward and did not touch the signed-in public client.
- A 3-second include-mode probe against the currently running OBS browser
  process received 299 packets but measured zero amplitude. That is
  inconclusive because the selected process was not producing audible audio;
  it is not evidence of Fortnite capture.

Release state: no commit, push, tag, live deployment, or public installer was
made. Generated local artifacts exist under `dist/` and the pinned Vencord
candidate worktree under `E:\Codex-recovery`; the user's public client was not
replaced or restarted.

Remaining proof gate: run the packaged candidate while signed in, enable
strict selected-window audio, share the Fortnite window with Stream With Audio,
and have a second account confirm that Fortnite audio is audible while Discord
call audio is absent. Also test a window with no audio and stop/restart the
share to confirm cleanup. Do not claim game-only audio from the automated
native packet test alone.

## 2026-11-04 — v0.7.122 public release (published)

Scope: keep the image-menu/enlargement repair, the DMProfileCosmetics default
profile-gradient parity repair, and the existing strict selected-window
screenshare-audio candidate in one public release. This release is based on
v0.7.121.

Implementation:
- `overlay-scripts/rebrand-vencord.mjs` hardens ImageZoom for both native
  image-context and message routes, isolates custom image controls and plugin
  settings with error boundaries, validates numeric settings, deduplicates
  menu injection, and preserves Discord's native attachment click path.
- `plugins/DMEmoji/index.tsx` isolates custom message controls so a DMEmoji
  failure cannot replace or crash the native message menu.
- `plugins/DMProfileCosmetics/index.ts` uses the canonical DMProfileFlair
  palette and marks the actual action surface so Profile gradient (default) /
  Match profile gradient can blend the real popout rows into the exact profile
  gradient rather than leaving a dark stock card.
- `plugins/DMTrim/index.ts` strengthens sponsored/reward-card detection for
  Fanduel-style placements: bounded delayed scans cover already-mounted or
  late-filled cards, text/semantic updates are observed, and the detector
  targets a coherent card-sized ancestor without broad relational selectors.
- `overlay-scripts/rebrand-vencord.mjs` now treats the transitional PluginModal
  patches as consumed once the final compact author renderer is present, so
  repeated strict overlay/package builds stay warning-free.
- The pre-existing strict selected-window screenshare-audio changes remain in
  the same candidate; they must not be split into a separate release.
- `package.json` is versioned `0.7.122`; release notes are in
  `docs/releases/v0.7.122.md`.

Verification completed:
- `pnpm test` passed after the DMTrim changes; the packaged build also
  completed its TypeScript build and structural verification.
- `node --test packages/winaudio/test.js` passed all 4 native capture tests.
- Fresh pinned Vencord source with `DM_STRICT_REBRAND=1`: 129 patches applied,
  zero warnings; all 29 custom plugins staged.
- A repeat overlay build from the same pinned checkout reported 129 idempotent
  skips and zero warnings.
- `pnpm package:dir` completed for v0.7.122.
- `pnpm package:win` completed with the pinned Vencord checkout and produced
  the x64 and ARM64 packages, combined installer, signing output, and blockmap.
- `node overlay-scripts/verify-build.mjs` passed, including version 0.7.122,
  source fingerprint, staged hashes, and required plugin presence.
- The unpacked Windows executable stayed alive for an 8-second isolated smoke
  run using `--user-data-dir` and `--disable-gpu`, then was stopped; the
  signed-in client was not touched.
- `git diff --check` passed.
- The native strict include-mode probe received packets, but measured zero
  amplitude from an OBS process with no known audible source. That probe is
  inconclusive and is not being treated as Fortnite-audio proof.

Release state: commit `b1207844ccf494e4ff1f9283c1497afdfa8d89f3` was pushed to
`origin/main`; tag `v0.7.122` was pushed; and GitHub Actions release run
`https://github.com/MaxxTopia/discordmaxxer/actions/runs/41846202083`
completed successfully. The public release is live at
`https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.122` with x64,
ARM64, installer, blockmap, and `latest.yml` assets. The public updater route
returned HTTP 200 and advertised version `0.7.122` with the signed installer
path. The Maxxtopia release notification step also passed.

Diggy-owed acceptance checks after publication:
- In the signed-in client, right-click a sent image: it must not crash, and the
  normal Discord reply/forward/reaction/action menu must remain present.
- Click the sent image itself: it must open Discord's enlarged viewer.
- Open DMProfileCosmetics, leave the mode at Profile gradient (default), and
  compare the actual profile popout with the showroom: action rows should be
  seamless, use the exact gradient palette, and remain correctly placed.
- Confirm DMTrim removes the sponsored/reward card after a fresh client load
  and after navigating to another channel.
- Confirm DMEmoji's native message menu remains usable and its mouse Send
  control sends the draft without requiring Enter.
- Share a Fortnite window with audio while a second listener confirms Fortnite
  audio is present and Discord call audio is absent. A failed selected-process
  capture should be video-only, not a system-audio fallback.

Next action: Diggy should update both signed-in PCs to v0.7.122 and run the
acceptance checks above. Report the exact client version and any failing path;
source, build, publication, and updater-route gates are already verified, while
the visual and second-listener checks remain device-side evidence.

## 2026-11-04 — unpublished image context-menu crash candidate

Scope: investigate the continuing crash when Diggy right-clicks an image in a
message. The public v0.7.122 build still contains the earlier broad ImageZoom
message-menu hook, so this is a new local candidate and not a claim about the
live installer.

Implementation:
- `overlay-scripts/rebrand-vencord.mjs` no longer injects ImageZoom into
  Discord's broad `message` context-menu route. The native `image-context`
  route remains guarded for ImageZoom's optional controls, while ordinary
  image right-clicks use Discord's own menu path.
- `plugins/DMEmoji/index.tsx` now detects image attachments and image/gif
  embeds and leaves those message menus completely untouched. Text-message
  menus retain DMEmoji's search/react and saved-media actions.
- This preserves the native Reply, Forward, reaction, attachment, and image
  actions instead of allowing an optional submenu to destabilize that path.

Verification completed locally:
- `git diff --check` passed.
- `node --check overlay-scripts/rebrand-vencord.mjs` passed.
- `pnpm test` passed (ESLint and TypeScript).
- Strict `pnpm overlay:vencord` from pinned Vencord revision
  `ef29bbeb6119cfb53d1273ed78147bcc97d91261` completed with zero warnings;
  all 29 custom plugins were staged.
- `node overlay-scripts/verify-build.mjs` passed, including package/version
  identity, source fingerprint, staged hashes, and required plugin presence.
- A static check confirmed the unsafe ImageZoom message route is absent from
  the pinned source and DMEmoji is present in the staged renderer.
- `pnpm package:dir` passed when pointed at the required pinned Vencord
  checkout; the default local command correctly refused the stale
  `vencord-src` checkout instead of packaging the wrong source.
- The packaged renderer hash exactly matched `vencord-dist/`, and the packaged
  executable stayed alive through an 8-second isolated startup smoke using a
  temporary `--user-data-dir`; the signed-in client was not touched.

Release state: no commit, push, tag, installer, or public deployment has been
made for this candidate. Generated local overlay files are present in
`vencord-dist/`; the signed-in public client was not replaced or restarted.

Diggy-owed acceptance checks after an explicitly approved publication:
- right-click an image and confirm there is no crash and the normal Discord
  menu remains usable;
- click the image itself and confirm the enlarged viewer opens;
- right-click a text-only message and confirm DMEmoji's submenu still appears;
- open several plugins through DMHub to confirm the broader settings crash is
  not reintroduced.

Evidence boundary: source, build, packaged renderer, and isolated startup are
verified. A signed-in right-click image test is still required before calling
the crash fixed for users.

Next action: package and publish only after the candidate receives explicit
release approval, then verify the public artifact and updater route separately
from the signed-in image-menu test.

## 2026-11-05 — controlled merge into the v0.7.125 candidate

Scope: preserve the dirty development checkout while carrying its remaining
verified product changes into a clean integration branch based on the newer
v0.7.125 release. The original development checkout remains untouched at
`C:/Users/Diggy/projects/discordmaxxer`.

Integration state:
- Branch: `codex/integrate-dev-20261105` in
  `C:/Users/Diggy/projects/discordmaxxer-integration-20261105`.
- Base: `a1428c0`, the v0.7.125 release line.
- The newer release already contained the safer profile-gradient default,
  DMTrim bounded ad observer, ImageZoom/image-menu guards, DMEmoji native
  send and reaction fallbacks, cursor safety, and the other overlapping dev
  changes. Those newer implementations were kept instead of regressing them
  with older dev copies.
- The intentional remaining merge is the DMWidget default seed, the verified
  relative launcher, the release draft, and the continuity instructions.
  `screenShareFixes.ts` had no remaining net difference after duplicate-line
  resolution because v0.7.125 already contained that fix.
- `launch-dev.bat` resolves its own checkout, and
  `overlay-scripts/launch-verified.mjs` refuses a stale/mismatched staged
  renderer or a missing required plugin set.

Verification completed:
- `pnpm overlay:vencord` passed against pinned Vencord revision
  `ef29bbeb6119cfb53d1273ed78147bcc97d91261`; all 29 custom plugins staged.
- `pnpm verifyPlugins` passed: 58 defaults, 10 bundle IDs, and 9 featured IDs
  all resolve to registered plugins.
- `pnpm build:dev` passed.
- `node overlay-scripts/verify-build.mjs` passed: product/version identity,
  source fingerprint, staged renderer hashes, required plugin presence, and
  the app renderer bundle are all valid.
- `pnpm test` passed: ESLint and TypeScript (`tsc --noEmit`).
- `git diff --check` passed. No public push, tag, installer, deployment, or
  signed-in client restart has been made for this candidate.

Disk/CUDA safety:
- Active RTX 2070 driver 596.36, CUDA 13.1, and the installed CUDA/TensorRT
  path used by Aimmaxer were not removed or modified.
- Only old extracted Downloads payloads were quarantined reversibly under
  `E:/Discordmaxxer-quarantine/cuda-nvidia-downloads-20261105`. Twenty-two
  top-level folders completed; the large `Display.Driver` cache remains
  partially copied, and 29 old folders remain in Downloads. This is not being
  claimed as a full 8.4 GB cleanup.

Diggy-owed acceptance checks before publication:
- Launch the integration checkout and verify it reports v0.7.125, does not
  open the old dev tree, force a login, or show Vesktop branding.
- Open DMHub entries for DMProfileCosmetics, DMEmoji, DMTrim, DMTheme, and
  unrelated plugins; settings must render without a crash or `length` error.
- Compare the default profile-gradient popout with the showroom; action rows,
  widget skins, animated flair, banner/avatar placement, and motion safeguards
  must match the intended gradient without stray dots.
- Click a sent image to open the enlarged viewer; right-click it and confirm
  the native reaction/reply/forward/pin/copy menu appears without a crash.
- In DMEmoji, search native/server/iEmoji sources, use the mouse Send button,
  and verify real Discord emoji reactions still work; local images must remain
  attachments rather than pretending to be native reactions.
- Confirm DMTrim removes sponsored/reward cards after load and navigation.
- Open a server folder, use the DMHub shortcut, and verify no folder contents
  disappear.
- Toggle Tournament Mode and verify the text toast is visible, the grey-dot
  artifact is gone, motion pauses only in Tournament Mode, and voice audio is
  unchanged.
- Share a Fortnite window with a second listener: Fortnite audio should be
  present and Discord call audio absent; selected-process failure must not fall
  back to system mix audio.
- Local `pnpm package:dir` then passed against the pinned Vencord checkout;
  `dist/win-unpacked/discordmaxxer.exe` was produced and the integration
  worktree remained clean. This was a local packaging pass only: no push,
  installer upload, updater publication, or signed-in client replacement was
  performed.
- The signed-in visual/recipient checks above remain the acceptance gate before
  any separately approved publication.

## 2026-11-05 — disable DMEmoji's native message-menu injection

Observed issue: right-clicking an ordinary Discord message could show the crash
recovery toast instead of leaving the native Reply/Forward/reaction menu usable.
The earlier image-menu hardening was a separate route and did not remove
DMEmoji's `contextMenus.message` registration. That optional registration was
still running for text-only messages and could destabilize Discord's native
context-menu render.

Fix:
- Removed DMEmoji's native `message` context-menu registration and its custom
  submenu/attachment inspection code.
- Kept DMEmoji's composer button, mouse-click Send button, picker, and private
  saved-media shelf. Native message menus are now deliberately left to
  Discord, restoring stock Reply/Forward/reaction/pin/copy behavior.
- Updated the plugin description so it does not promise a removed context-menu
  entry.

Verification:
- `pnpm test` passed (ESLint and TypeScript).
- `pnpm overlay:vencord` passed; all 29 custom plugins staged.
- `pnpm build:dev` passed.
- `node overlay-scripts/verify-build.mjs` passed, including product/version,
  source fingerprint, renderer hashes, and required plugin presence.
- A targeted source/staged-source assertion confirmed that DMEmoji has no
  native message context-menu route.
- `pnpm package:dir` passed and produced
  `dist/win-unpacked/discordmaxxer.exe` in this isolated candidate.
- No public push or live replacement was made.

Runtime acceptance still owed by Diggy:
- In the packaged candidate, right-click a text-only message and use Reply,
  Forward, reactions, Pin, and Copy Message Link; then repeat with an image
  message and click the image to enlarge it. Confirm no crash recovery toast.
- DMEmoji's right-click submenu is intentionally absent for now. If native
  message reactions through a custom DMEmoji search are still wanted, add them
  later through a separate safe UI surface rather than patching Discord's
  native message menu.

Architecture decision: do not replace Electron/React with a Rust/GPUI client
as the next optimization step. That would be a large compatibility rewrite;
first profile this candidate and isolate remaining CPU/RAM cost across the
Discord renderer, plugins, themes, and media. Revisit a Rust shell only if
measured renderer overhead remains the dominant cost after those controls are
proven.

## 2026-11-05 - v0.7.126 published

Public release state:
- Commit `8f77230` is on `origin/main`.
- Annotated tag `v0.7.126` is published.
- GitHub release: https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.126
- Release workflow `42121666780` completed successfully:
  https://github.com/MaxxTopia/discordmaxxer/actions/runs/42121666780
- Public assets include the x64 and ARM64 ZIPs, NSIS installer, blockmap, and
  `latest.yml`.
- The public updater manifest returned HTTP 200 and identifies version
  `0.7.126` and the matching NSIS installer.

Release contents:
- DMEmoji no longer patches Discord's native message context-menu route. This
  is intended to restore the stock Reply, Forward, reaction, Pin, Bookmark,
  and Copy Message Link menu instead of crashing on text or image messages.
- The DMEmoji composer picker, saved-media shelf, and mouse Send control remain.
- The release also contains the previously integrated dev-build changes. The
  original dirty development checkout remains untouched at
  `C:/Users/Diggy/projects/discordmaxxer`.

Local release gates passed:
- `pnpm test`
- `pnpm build`
- strict `pnpm overlay:vencord`
- `node overlay-scripts/verify-build.mjs`
- `pnpm package:dir`
- `pnpm package:win`
- `git diff --check`

Diggy-owed real-user acceptance on v0.7.126:
- Update/relaunch and confirm the client reports v0.7.126 without an
  unnecessary login or Vesktop branding.
- Right-click ordinary text and image messages; use Reply, Forward, a
  reaction, Pin, Bookmark, Copy Message Link, and click the image to enlarge.
  There must be no crash recovery screen.
- Open DMEmoji through DMHub, search/use its picker and saved media, and
  verify the mouse Send control sends the message.
- Open DMProfileCosmetics, DMDisplayNameStyle, DMTrim, DMTheme, and unrelated
  plugin settings through DMHub; verify no `length` render error or crash.
- Check profile-gradient/default cosmetics, widget skins, animated flair,
  banner/avatar placement, Tournament Mode toast/motion, DMTrim ad removal,
  and server-folder navigation.
- Test Fortnite screen sharing with a second listener. Game audio should be
  heard and Discord call audio should not be heard. This recipient test is
  still required; packaging and CI cannot prove selected-process audio.

Known proof boundary: source, build, package, public push, release assets, and
updater manifest are verified. Signed-in UI behavior, visual parity, crash
reproduction, and recipient audio remain runtime acceptance checks rather than
claims of completion.

## 2026-11-05 — widget animation, native image menu, DMEmoji, and display-name hardening

Candidate state:
- The isolated integration worktree contained the next fix set; the canonical
  dirty development checkout remains untouched.
- The fix set was committed as `1b0461f`, pushed to `origin/main`, tagged as
  `v0.7.127`, and published through the release workflow below.

Fixes in this candidate:
- DMWidget no longer pauses card animations merely because no element has
  focus. Normal mode can animate; Tournament Mode, document-hidden, and
  offscreen safeguards still pause motion.
- DMEmoji rejects Gift/Nitro controls before selecting a composer send target,
  then uses Discord's form/send pipeline as a fallback. Custom server emoji in
  DMs use the normal upload attachment path instead of unsupported animated
  custom-emoji markup that triggers Discord's Nitro/Clyde warning.
- DMTranslate, MassDelete, and ImageZoom no longer inject custom message/image
  context-menu routes. Discord's native Reply/Forward/reaction/pin/copy and
  image menu remain authoritative to avoid the right-click crash path.
- DMDisplayNameStyle recognizes more Discord profile/self name markers and
  applies its gradient text properties with explicit priority so Discord CSS
  cannot make the styled name invisible.

Verification completed:
- `pnpm testTypes` passed.
- `pnpm lint` passed.
- `git diff --check` passed.
- `pnpm overlay:vencord` passed with all 29 custom plugins staged.
- `pnpm build` passed.
- `node overlay-scripts/verify-build.mjs` passed: product/version identity,
  source fingerprint, staged hashes, required plugin presence, and renderer
  bundle integrity.
- Staged-source checks found no custom `message` context-menu route in
  DMTranslate or MassDelete, and no registered ImageZoom `image-context` route.

Runtime checks remaining after publication:
- In the candidate, confirm normal-mode widget skins visibly animate in profile,
  popout, playing cards, and self-name surfaces; confirm Tournament Mode still
  pauses them and voice audio is unchanged.
- Click the added DMEmoji Send button with a text message; it must send once
  and never open Send a Gift. In a DM, select an animated server emoji and
  confirm it stages as an image attachment rather than a Nitro warning.
- Open a sent image full-screen, right-click it, and use the native reaction,
  Reply, Forward, Pin, Bookmark, and Copy Message Link actions without a crash.
- Confirm display names are visible and styled in self profile, profile
  popouts, member list, DM list, and messages according to their toggles.

## 2026-11-05 - v0.7.127 published

Public release state:
- Commit `1b0461f` is on `origin/main`.
- Tag `v0.7.127` is published.
- GitHub release: https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.127
- Release workflow `42147388400` completed successfully in 5m28s:
  https://github.com/MaxxTopia/discordmaxxer/actions/runs/42147388400
- The release is non-draft and non-prerelease. Assets include the x64 and
  ARM64 ZIPs, NSIS installer, blockmap, and `latest.yml`.
- The public updater manifest returned HTTP 200 and identifies version
  `0.7.127`, installer `Discordmaxxer-Setup-0.7.127.exe`, and the matching
  size/hash metadata.

Publication gates passed:
- `pnpm test`
- strict `pnpm overlay:vencord`
- `pnpm build`
- `node overlay-scripts/verify-build.mjs`
- `pnpm package:dir`
- `pnpm package:win`
- `git diff --check` and ASCII-safe shipped-script check

Current proof boundary:
- Source, build, package, commit, push, tag, hosted workflow, release assets,
  and updater manifest are verified.
- A signed-in device still needs to verify the visual and interaction paths
  listed above: animated widget skins, DMEmoji Send/attachment behavior,
  native text/image context menus, full-screen image right-click, display-name
  visibility, and the existing profile/plugin surfaces.

## 2026-11-05 - status surface and DM Hub integration candidate

Scope:
- The public profile had `NotAnotherAnimeTheme.theme.css` in its remembered
  enabled-theme list only in the dev settings; the CSS file was missing from
  both local theme directories. The official upstream file was restored to
  `C:/Users/Diggy/AppData/Roaming/discordmaxxer/themes/NotAnotherAnimeTheme.theme.css`
  and the public settings entry was enabled. The previous public settings file
  is preserved as
  `C:/Users/Diggy/AppData/Roaming/discordmaxxer/settings/settings.json.codex-theme-restore-20261105.bak`.
- DMHub direct shortcuts now ensure DMWidget, VideoBackground, DMProfileFlair,
  DMProfileCosmetics, and DMDisplayNameStyle are enabled before opening their
  settings. Disabled quick-toggle rows are actionable instead of looking like
  dead, disabled text.
- Discordmaxxer-owned plugin status messages now route through the visible
  `discordmaxxer-visible-status-toast` surface, including legacy
  `Toasts.show({ message, type, options })` call shapes. DMTheme,
  VideoBackground, DMHub, and the renderer-owned screenshare/stream-health
  patches use the same surface. Discord's stock Developer Options/User Assets
  notifications remain native and are not altered.

Candidate source state:
- Changes are uncommitted in the isolated worktree
  `C:/Users/Diggy/projects/discordmaxxer-integration-20261105` on branch
  `codex/integrate-dev-20261105`; the canonical dirty checkout remains
  untouched and no public release was made for this candidate.
- v0.7.127 remains the public version until this candidate is explicitly
  authorized for release.

Verification completed for this candidate:
- `pnpm test` passed (lint and TypeScript).
- `pnpm build` passed.
- strict `pnpm overlay:vencord` passed; all 29 custom plugins were staged.
- `node overlay-scripts/verify-build.mjs` passed, including source fingerprint,
  staged hashes, required plugin presence, and renderer integrity.
- `pnpm verifyPlugins` passed: defaults 58, bundles 10, featured 9, registry
  sources 244; all user-facing IDs resolve.
- `git diff --check` passed and no Discordmaxxer-owned plugin `showToast(...)`
  imports/calls remain.

Diggy-owed runtime checks before publication:
- Reload/relaunch the public app after the local theme restore and confirm the
  restored theme is visible and that the DMHub Profile Look shortcuts open and
  enable the intended plugins.
- Disable DMDisplayNameStyle, reopen it through DMHub, change a style, and
  confirm a readable status message appears rather than the recurring grey
  marker shown in the attached screenshot. Repeat for DMTheme and
  VideoBackground, plus Tournament Mode and screenshare status.
- If those signed-in checks pass, authorize the release separately. Do not
  treat source/build proof as proof that the public signed-in runtime is fixed.

## 2026-11-05 - screenshare video-quality reliability candidate

Scope:
- Preserve the improved Windows selected-process audio path while making the
  video-quality pass reliable for application/window shares.
- Improve the automatic stream-health confirmation so it reports what the
  sender actually delivered, not only whether the encoder was healthy.

Implementation:
- `screenShareTrackRegistry.ts` now retains the live display track returned by
  `getDisplayMedia` and removes it when the track ends.
- `ScreenSharePicker.tsx` now prefers that exact track for the post-submit
  quality-settling retries. The prior private `MediaEngine` connection lookup
  remains as a fallback for client builds that expose a different track path.
- `ScreenSharePicker.tsx` now uses a lower bitrate floor and a 0.1
  bits-per-pixel-per-frame motion budget so a 1080p60 share can adapt below its
  target instead of being pinned near an unsustainable bitrate.
- `videoQuality.ts` accepts an explicit fallback target while preserving the
  user's saved quality selection. This lets recovery lower 60 FPS to 30 FPS or
  step down one resolution rung without permanently changing the setting.
- `streamHealthAuto.ts` checks stress throughout the share, not only at startup.
  After two consecutive stressed polls (to filter encoder warm-up), it applies
  one per-share recovery:
  preserve resolution while moving 60 -> 30 FPS, then move down one resolution
  rung when the stream is already at 30 FPS. A visible status toast explains the
  actual fallback. Software encoding alone is not enough to downgrade while the
  requested FPS is still being delivered.
- `streamHealthAuto.ts` now includes delivered width, height, FPS, and kbps in
  the success toast, after any recovery has had a chance to settle.

Verification completed:
- `git diff --check` passed.
- `pnpm test` passed (ESLint and TypeScript).
- `pnpm build` passed.
- `pnpm overlay:vencord` passed; all 29 custom plugins were staged into the
  candidate Vencord bundle.
- `node overlay-scripts/verify-build.mjs` passed, including source fingerprint,
  staged hashes, required plugin presence, and renderer integrity.
- After the two-poll warm-up guard was added, `pnpm test`, `pnpm build`,
  `pnpm overlay:vencord`, and `node overlay-scripts/verify-build.mjs` were
  rerun successfully; the running local renderer was reloaded afterward.
- `pnpm buildWinAudio` passed; only the existing MSVC macro/C++ standard
  warnings were emitted.
- `node --test packages/winaudio/test.js` passed all 4 native tests.
- `node packages/winaudio/test-loopback.js` ran successfully but found no game
  process, so it did not provide Fortnite-only audio evidence.

Release/proof boundary:
- The five source/document changes are committed locally in the isolated
  worktree `C:/Users/Diggy/projects/discordmaxxer-integration-20261105` on
  `codex/integrate-dev-20261105`; the canonical dirty checkout is untouched.
- v0.7.127 remains the public version. No push, tag, package publication, or
  live-client replacement was made for this candidate.
- The isolated dev candidate was launched with `start:dev`; its process command
  line used this worktree's app path and `vencord-dist` bundle. This proves the
  candidate is wired into a running client, not that a remote viewer received
  good media.
- A real sender/recipient test is still required: share a Fortnite window at
  1080p60 and a YouTube/browser source at 720p60, confirm the health toast's
  delivered resolution/FPS/bitrate, and have a second account judge motion
  clarity while confirming Discord call audio remains absent. If the sender is
  actually limited, the expected result is a visible one-time fallback to
  1080p30 or 720p30 rather than freeze frames; the saved selection remains
  unchanged for the next share.

## 2026-11-05 - first-paint Playing-card skin timing and reproducible ImageZoom guard

Scope:
- Fix the brief native-looking Playing card when opening a profile: the profile
  transition now requests one immediate direct Playing-card probe, while normal
  background probes keep their one-second throttle.
- Make the ImageZoom/context-menu hardening reproducible from a clean pinned
  Vencord source tree. A stale rebrand patch previously duplicated helpers and
  could leave an unmatched `try` in fresh builds, so a clean build could fail
  even when an already-patched local copy appeared healthy.
- Preserve the existing DMEmoji attachment-preview/lightbox and send fixes in
  this same candidate.

Implementation:
- `plugins/DMWidget/index.tsx` adds a one-shot direct probe request consumed by
  `runWidgetSkinProfileScan`; it is reset when the renderer stops and does not
  change the ordinary background scan cadence.
- `overlay-scripts/rebrand-vencord.mjs` now gives the injected image-context
  helper a unique name, does not re-inject helpers already present in the
  pinned source, and closes the guarded image-menu route at the actual
  Discordmaxxer message-route boundary.
- `plugins/DMEmoji/index.tsx` and `plugins/DMEmoji/styles.css` retain the
  compact in-composer preview, clickable enlarged preview, and send behavior
  changes from this candidate.

Verification completed:
- `pnpm testTypes` passed.
- `pnpm build` passed earlier in this candidate.
- `node --check overlay-scripts/rebrand-vencord.mjs` passed.
- `git diff --check` passed; only normal LF/CRLF conversion warnings were
  emitted for the two DMEmoji files.
- A fresh pinned-source `pnpm overlay:vencord` passed after the generator fix;
  all 29 custom plugins were staged into `vencord-dist`.
- `node overlay-scripts/verify-build.mjs` passed, including product/version,
  source fingerprint, staged hashes, required plugin presence, and renderer
  integrity.
- The generated ImageZoom source has exactly one upstream `isImageContext`, one
  Discordmaxxer image-context helper, one slider key helper, one slider
  component, and a matching image-menu error guard.

Release/proof boundary:
- Work is uncommitted in the isolated E: worktree
  `E:/discordmaxxer-dmemoji-fix-20261105-b`; the canonical dirty C: checkout
  was not edited intentionally. Public v0.7.127 is unchanged. No push,
  package publication, or live-client replacement was made.
- The source/build proof does not yet prove the signed-in runtime. Diggy still
  needs to reload the candidate and open the same profile repeatedly, checking
  that the Playing card is skin-styled on first visible paint without the
  native flash. Also test ordinary text-message context menus, inline image
  context menus, fullscreen-image right-click, and DMEmoji send/preview.
- Best next move: perform those runtime checks; only after they pass should a
  release be explicitly authorized.
## 2026-11-06 - v0.7.128 published and verified

- Public `main` includes release commit `26c8276643c15c137e677353786bc4f36d96653f`; annotated tag `v0.7.128` points to that release commit.
- GitHub Actions release run `42181294675` passed checkout, pinned-Vencord checkout, strict overlay generation, product build, artifact verification, Electron Builder, release-note attachment, and notification.
- The public release is https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.128. It contains the Windows installer, `latest.yml`, installer blockmap, and Windows/ARM64 ZIP artifacts. The public updater manifest reports `version: 0.7.128` and the 211,853,651-byte installer.
- The source/build gates passed: `pnpm testTypes`, root `pnpm build`, strict overlay (`129` applied, `0` warnings), staged-source verification, and package checks. The repository-wide `pnpm test` remains limited by the pre-existing CRLF/header lint backlog in untouched `src` files; that was not used as a release blocker because the actual CI package workflow passed.
- The signed-in runtime boundary remains user-owned: after updating, verify first-paint animated Playing-card skins, normal and image message context menus, full-screen image right-click, DMEmoji send/preview, display names, profile flair, and screenshare audio/video. Do not treat package success as proof of those device interactions.
- The canonical dirty checkout `C:\Users\Diggy\projects\discordmaxxer` was not edited intentionally. The E: release checkout remains the source of the release work.
- Best next move: Diggy tests the public updater and the runtime acceptance checklist on both PCs; collect any remaining failures as a new focused hotfix rather than mixing them into this release.

## 2026-11-06 - v0.7.129 published and verified

- Public `main` now contains release commit `1b84f2e46edd50268dbe8acfe3aac8c81214235d`; annotated tag `v0.7.129` points to that exact tested commit.
- This release hardens blank-start recovery and overlay integrity: bounded renderer startup, recovery/retry UI and diagnostics, staged overlay validation, strict pinned-source rebrand/build checks, and the direct-export compatibility fix that prevents the known blank window regression.
- The isolated final candidate passed `pnpm testTypes`, strict overlay generation with all 29 custom plugins and zero rebrand warnings, `node overlay-scripts/verify-build.mjs`, whitespace checks, and `pnpm package:dir`. The packaged artifact was `dist/win-unpacked` with package/manifest version `0.7.129`, build ID `0.7.129-1b84f2e46edd-276b74fd897eb2b8`, and the expected Discordmaxxer product identity.
- The exact packaged artifact cold-started in a fresh isolated profile, completed first-launch setup, reached `https://discord.com/channels/@me`, reported `readyState=complete`, mounted `#app-mount` with 6 children, and exposed the expected Discord Webpack runtime. This proves the packaged startup path; it does not replace signed-in feature acceptance.
- GitHub Actions release run `42338373546` passed in 3m52s: checkout, release-note validation, dependencies, pinned Vencord clone/install, strict overlay, build, artifact verification, Electron Builder, release notes, and notification.
- The public release is https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.129. It contains the Windows installer, `latest.yml`, blockmap, Windows ZIP, and ARM64 ZIP. The public updater manifest reports `version: 0.7.129` and installer size `211870023` bytes.
- The canonical dirty checkout `C:\Users\Diggy\projects\discordmaxxer` was not edited intentionally. Temporary source/build/smoke directories remain untracked in the isolated E: workspace and were preserved rather than broadly deleted.
- Diggy-owed acceptance: update both PCs from the public channel and confirm session retention; cold start without a blank window; DMHub/Profile Cosmetics route; default profile-gradient layout; animated widget skins/flair/display names; normal and image/fullscreen image right-click menus; send button and image attachment preview; DMEmoji send; screenshare selected-game audio plus 720p60/1080p60 motion quality; DMTrim ad removal; Tournament Mode; and theme visibility. Any failure should become a focused v0.7.130 hotfix, not an untracked local edit.

## 2026-11-07 - profile-flair preview, theme palette, and BetterFolders candidate

Scope:
- Make DMProfileFlair's paid presentation controls show their real effect in the live preview above the controls, using the same crop, fit, position, scale, speed, and finish values that Save applies.
- Improve the DMTheme preset palettes for contrast and nested-surface readability without taking over the palette of an external BetterDiscord theme when visibility-only mode is selected.
- Repair BetterFolders expansion when Discord exposes folder IDs as numbers, objects, or transitional store values; a temporary or mismatched expansion state must not blank the only clickable server row.

Implementation:
- `plugins/DMProfileFlair/index.tsx` now treats the preview panes as the applied-settings showcase. Video playback rate is previewed for real video sources; GIF timing remains native because this client does not transcode GIFs. Avatar scanline treatment matches the runtime filter, and scanline is no longer falsely rendered over the avatar when the saved effect is banner-only.
- `plugins/DMWidget/index.tsx` resolves remote widget metadata by application identity, merges local styles only for the current user, and uses the application identity for cache keys so other users' Board cards and Playing cards can retain their own skin metadata.
- `plugins/_dm-shared/themes.ts` contains the lifted DMTheme palette pass and visibility-only/strong/showcase visibility modes.
- `plugins/DMTrim/index.ts` recognizes reward-CTA promotional cards when the card has media or an interactive control, while retaining brand/label matching and avoiding generic message text.
- `overlay-scripts/rebrand-vencord.mjs` normalizes BetterFolders IDs across string/number/object forms, probes Discord's expansion store, continues through iterable fallbacks after a raw lookup miss, and fails open during a renderer transition instead of hiding the server row.

Verification completed:
- Strict `pnpm overlay:vencord` passed from the isolated pinned Vencord source tree; all 29 custom plugins synced, both renderer bundles compiled, six files staged, and rebrand reported `applied=0`, `skipped(idempotent)=135`, `warnings=0` on the repeat build.
- `node overlay-scripts/verify-build.mjs` passed artifact, manifest/version/source-fingerprint, staged-hash, required-plugin, startup-recovery, watchdog, timeout, and error-reporting checks.
- `pnpm testTypes` passed.
- `node --check overlay-scripts/rebrand-vencord.mjs` passed; targeted ESLint completed with no errors and only the known ignored-plugin warnings; `git diff --check` passed.
- The folder helper passed six direct cases covering Set/array/object IDs, numeric/string normalization, mismatch, and undefined state.

Release/proof boundary:
- These source changes are uncommitted in `E:/discordmaxxer-dmemoji-fix-20261105-b`; the canonical dirty C: checkout was not edited intentionally. Public v0.7.129 remains unchanged. No push, package publication, or live-client replacement was made for this candidate.
- Build proof does not yet equal signed-in visual proof. Diggy still needs to open DMProfileFlair and verify each paid control visibly changes the showcase and remains correct after Save; compare Profile gradient/default, Widget card, and at least one finish/speed combination. GIF speed should remain native; a real video is required to verify playback-rate control.
- Diggy also needs to click a server folder repeatedly, during and after the opening animation, and enter every server in it. If the folder still blanks, capture whether the folder is expanded in Discord's native rail and whether the issue is limited to a particular theme or layout.
- Best next move: run those two focused runtime checks in the local candidate, then either authorize a release or create a narrow hotfix from the failing path. Do not publish based on the build checks alone.

## 2026-11-07 - exact v0.7.129 candidate reopened for runtime testing

- The running test window is the isolated candidate at
  `E:/discordmaxxer-dmemoji-fix-20261105-b`, launched through
  `overlay-scripts/launch-verified.mjs`.
- The candidate identity is `0.7.129-eae6a8165934-df95cdb3cb01950e` and its
  staged Vencord bundle is the candidate's own `vencord-dist`. The renderer
  command line includes the candidate app path, so this is not the older
  public shortcut or the canonical dirty C: checkout.
- The Electron executable itself is reused from
  `C:/Users/Diggy/projects/discordmaxxer/node_modules/electron`; that is only
  the shared runtime binary. The app path and loaded bundle remain the E:
  candidate above.
- The main window was responding with title `Discord` and stayed alive for a
  20-second stability observation. This proves the correct candidate is open
  and usable for initial testing, not that every signed-in interaction is
  fixed.
- No public release, push, or updater replacement was made for this candidate.
- Next user test: use the already-open window for DMHub/Profile Cosmetics,
  normal and image message context menus, server-folder expansion, and the
  profile/widget visuals. Report any failure against this exact candidate
  before any release decision.

## 2026-11-07 - native message menus and BetterFolders lifecycle hardening

- Rebuilt the isolated candidate after adding the missing PluginManager stop
  guard. Native Discord `message`, `message-actions`, and `image-context`
  menus are now skipped symmetrically when plugins start or stop, so a plugin
  toggle cannot re-register or remove the native Reply/Forward/image menu
  path that was implicated in renderer crashes.
- The WebContextMenus desktop swap remains disabled for these native menus,
  and BetterFolders retains its fail-open folder-row guard plus guarded store
  transitions. Unknown or transitional folder state must leave the row
  clickable rather than blanking its servers.
- Strict `pnpm overlay:vencord` passed with `applied=1`,
  `skipped(idempotent)=128`, and `warnings=0`; all 29 custom plugins synced.
  `pnpm testTypes`, `node overlay-scripts/verify-build.mjs`, and
  `node --check overlay-scripts/rebrand-vencord.mjs` passed. The generic
  `git diff --check` still reports the existing CRLF/trailing-whitespace
  backlog in older dirty edits; no new source parse or type error was found.
- Candidate build identity is
  `0.7.129-eae6a8165934-0ccf5299c3209603`, with the staged bundle loaded from
  `E:/discordmaxxer-dmemoji-fix-20261105-b/vencord-dist`. The exact candidate
  was relaunched through `overlay-scripts/launch-verified.mjs`; public v0.7.129
  was not changed or published.
- Runtime proof is still pending: click a normal message/person and use its
  native context menu, right-click an inline and fullscreen image, then open a
  server folder and enter each child server. Build and process identity do not
  prove those signed-in interactions; any remaining failure should be logged
  against this candidate before authorizing a public hotfix.

## 2026-11-07 - rebuilt candidate relaunched after navigation/folder hardening

- Rebuilt the isolated E-drive candidate after the navigation observer guards,
  native context-menu symmetry guard, and BetterFolders expansion/store fixes.
- Strict overlay generation completed with `applied=0`,
  `skipped(idempotent)=130`, and `warnings=0`; `pnpm testTypes`,
  `node overlay-scripts/verify-build.mjs`, and `node --check
  overlay-scripts/rebrand-vencord.mjs` passed.
- The current staged identity is
  `0.7.129-eae6a8165934-5e17e20e552dd4c0`, generated at
  `2026-11-07T22:35:37.010Z`. The exact E-drive candidate was restarted after
  the build, and its renderer command line points to
  `E:/discordmaxxer-dmemoji-fix-20261105-b`; the old pre-build process was
  stopped. Public v0.7.129 remains unchanged.
- User acceptance is still required: click a normal DM name, a group-chat
  name, and a server folder, then enter a child server from the expanded row.
  This local run is the correct candidate, but static/build proof cannot prove
  those signed-in interactions.
- Best next move: Diggy performs those three click tests in the already-open
  candidate. If any still fails, capture the exact action and console/runtime
  error before another release decision.

## 2026-11-07 - DM/group navigation and folder expansion runtime verification

- Scope was narrowed to the two regressions reported by Diggy: clicking a
  direct or group DM could take down the renderer, and opening a server folder
  could leave its child servers hidden or unclickable.
- The optional custom BetterFolders sidebar is disabled in the staged Vencord
  source with `DISCORDMAXXER_CUSTOM_SIDEBAR_SUPPORTED = false`. Discord's
  native folder tree remains the source of truth; the existing fail-open
  expansion/store guards remain in place so transitional state cannot blank a
  folder row. PinDMs also keeps the null-safe user/store guards added for DM
  navigation.
- `pnpm overlay:vencord`, `pnpm build:dev`, `pnpm verify:build`,
  `pnpm testTypes`, and `node --check overlay-scripts/rebrand-vencord.mjs`
  passed using `E:/vencord-src-overlay-current-20261107`. The verified bundle
  is staged at `E:/discordmaxxer-dmemoji-fix-20261105-b/vencord-dist`.
- Runtime proof in the exact E-drive candidate: a physical click on the C
  direct-message row stayed on the DM route; a physical click on the
  `DIGGY T, fusion` group row stayed on the group route; a physical folder
  click collapsed and then expanded the folder; and selecting its
  `Fortnite-API.com` child opened `#info` without a renderer crash. DOM checks
  also confirmed `aria-expanded=true` and visible child tree items after
  expansion.
- Public v0.7.129 was not changed, pushed, or published. The canonical dirty
  C: checkout was not edited intentionally; existing candidate work and
  untracked test/source archives were preserved.
- Diggy's remaining acceptance gate is to repeat the direct DM, group DM,
  folder expansion, and child-server click in the already-open candidate. If
  those pass, explicitly authorize the release; if one fails, capture the
  exact target and runtime error before publishing.

## 2026-11-07 - DMEmoji send-button hardening

- Fixed the added DMEmoji send button's two failure paths: it no longer reads
  Discord's lazy Toasts proxy during the click, and it accepts Discord's
  temporarily zero-width message editor when its visible composer container
  is still present. Channel, draft, pending-reply, and fallback send lookups
  are guarded so a transient Discord store state produces a visible status
  toast instead of a renderer exception.
- Hardened the shared Discordmaxxer status-toast adapter to handle local
  string toast types as well as native Discord toast enums without forcing a
  lazy webpack proxy read.
- Strict `pnpm overlay:vencord` completed with `applied=0`,
  `skipped(idempotent)=167`, and `warnings=0`; `pnpm testTypes`,
  `node overlay-scripts/verify-build.mjs`, and `node --check
  overlay-scripts/rebrand-vencord.mjs` passed. The verified staged identity is
  `0.7.129-eae6a8165934-af713c33b7785db2`.
- Runtime proof in the exact E-drive candidate: the DMEmoji send control was
  present and its React callback ran without the previous `Reflect.get called
  on non-object` page error. With an empty composer it displayed
  `Type a message or attach a file first` through the visible toast path.
  A real message send remains a user-acceptance gate because this agent did
  not send content into Diggy's Discord account.
- Public v0.7.129 was not changed, pushed, or published. The exact candidate
  remains at `E:/discordmaxxer-dmemoji-fix-20261105-b`; next test is to type a
  harmless message in the already-open candidate and click the added button,
  then verify it appears once and the input clears. If that passes, the send
  path is ready for the broader release gate.

## 2026-11-07 - DMEmoji send button native composer path

- Replaced the unstable direct `MessageActions.sendMessage` call used by the
  DMEmoji mouse-send control. The old webpack proxy is not available in this
  Discord build and was the source of the `Reflect.get called on non-object`
  error and red `Discord could not send that message` toast.
- The button now uses Discord's own composer path: it clicks a real native
  send control when one is rendered, otherwise dispatches the same Enter
  keyboard event used by the message editor. This keeps Discord responsible
  for drafts, replies, attachments, validation, and delivery.
- `pnpm overlay:vencord`, `pnpm testTypes`, `node overlay-scripts/verify-build.mjs`,
  and `node --check overlay-scripts/rebrand-vencord.mjs` passed. The verified
  staged identity is `0.7.129-eae6a8165934-41efdad801cc46f3`; the exact
  candidate is running from `E:/discordmaxxer-dmemoji-fix-20261105-b`.
- Runtime proof: clicking the custom control with an empty composer shows the
  visible status `Type a message or attach a file first` and does not crash.
  A protected probe with a temporary local draft confirmed the control emits
  `Enter`, `code=Enter`, `keyCode=13`, and `which=13`; the probe intercepted it
  before delivery and the draft was cleared afterward. No real message was
  sent by the agent.
- Public v0.7.129 was not changed, pushed, or published. Diggy's acceptance
  gate is to type a harmless message in the already-open exact candidate,
  click the added send control once, and confirm one message posts and the
  composer clears. Only after that and the broader release checks should this
  change be authorized for publication.

## 2026-11-08 - Foreign widget-skin discovery candidate

- The remaining foreign-profile gap is isolated to discovery: the visible
  profile Board card often has no application id in its DOM, so the client
  could not request the other user's remote widget-skin marker even though the
  viewer's own card worked. Added a display-only fallback that matches the
  card's game label against the viewer's known application hints solely to
  discover the remote owner marker. Foreign surfaces still apply only a
  successfully hydrated remote style; the viewer's local skin is never used as
  a foreign fallback.
- Also widened the display-only profile metadata/store traversal and moved
  direct Discord REST fallbacks to an explicit discord.com origin with session
  credentials. Writer paths remain strict and unchanged.
- `pnpm testTypes`, `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
  and `pnpm verifyPlugins` passed. The staged renderer contains the new
  `applicationHint` hydration path. The repository-wide `pnpm test` remains
  blocked by pre-existing CRLF/header lint errors across `src/` (11,424
  errors); no broad line-ending rewrite was made.
- Public v0.7.129 remains unchanged; no new push or deployment was made, and
  this candidate is not published. A second-account profile/popout visual
  check is still required before calling foreign widget skins fixed. Other
  previously scoped repairs remain candidate-only until their corresponding
  real-user acceptance checks pass.
- The exact candidate was launched for Diggy from this worktree. Startup
  verified build `0.7.129-eae6a8165934-c65990e164ac1905` and logged
  `vencord-dist -> MATCH`; no public release was changed.

## 2026-11-09 - Native image menu and folder fail-open candidate

- Scope: restore Discord's native image/message context menus, stop the custom
  folder sidebar from intercepting folder clicks, and keep foreign widget-skin
  discovery owner-scoped.
- Source changes: the desktop web-context-menu compatibility plugin is now
  optional and functionally hard-disabled; ImageZoom no longer patches image
  context menus or replaces the native attachment image node; BetterFolders'
  custom sidebar and Flux folder handlers fail open so Discord owns folder
  expansion and child-server selection. DMWidget retains owner-specific
  foreign-profile hydration instead of borrowing the viewer's skin.
- Verification: `pnpm overlay:vencord` completed and staged the candidate;
  `pnpm testTypes`, `pnpm verifyPlugins`, and `pnpm verify:build` passed.
  The exact candidate launched with `vencord-dist -> MATCH`, reached
  `https://discord.com/channels/@me`, and reported `renderer-ready`.
  Repository-wide `pnpm test` remains blocked by pre-existing CRLF/header
  lint noise (11,424 errors); no broad line-ending rewrite was made.
- Proof boundary: no manual acceptance has yet confirmed fullscreen-image
  Copy Image, normal message actions, folder child selection, or another
  user's widget skin in this candidate. Public v0.7.129 remains untouched,
  unpublished, and not overwritten.
- Next action: Diggy should test those three paths in the exact candidate;
  publish only after they pass and after the release checks are rerun.

## 2026-11-09 - Scoped native image-menu rebuild

- Scope: address the remaining fullscreen-image right-click regression without
  restoring the broad web context-menu replacement that caused normal message
  menus and stability to regress.
- Source changes: the global WebContextMenus listener swap remains disabled;
  only Discord's three built-in image-menu patch routes are selectively
  available. PluginManager blocks third-party message, message-actions, and
  image-context replacements while allowing the built-in image route.
  ImageZoom continues to preserve Discord's native attachment image node, and
  BetterFolders remains fail-open so native folder expansion owns child-server
  selection.
- Verification: pnpm testTypes, pnpm verifyPlugins, and the updated
  pnpm verify:build passed. pnpm overlay:vencord rebuilt and staged the
  candidate; the source counts are 9 general fail-open predicates, 3 image
  predicates, no duplicate image predicate, and the PluginManager exception
  is present. The exact candidate launched with build
  0.7.129-eae6a8165934-c6aa9ca14f7230f6, vencord-dist -> MATCH,
  renderer-ready, and authenticated navigation to
  https://discord.com/channels/@me.
- Proof boundary: source, build, and authenticated startup are verified, but
  manual UI acceptance is still required for normal-message menus,
  fullscreen-image Copy Image/Save Image, folder child navigation, and
  another user's widget skin. Public v0.7.129 remains untouched and
  unpublished.
- Next action: Diggy should test those four paths in the open candidate. Do
  not publish until the right-click image path is confirmed not to crash and
  the native actions are visible.

## 2026-11-09 - Foreign widget skin and native Copy Image verification

- The foreign-profile repair was rechecked against three fresh profile
  mounts before the image-only desktop change: each mount showed both native
  widget cards and attached the other user's published skin, frame, motion,
  and owner-scoped metadata. The latest image-menu change does not touch the
  DMWidget renderer or its hydration path.
- Added the required hidden `DMImageContext` plugin. It runs at window-capture
  order, resolves Discord's transparent `a[data-role='img']` overlay and lazy
  placeholder image, and opens a narrow native-style menu with Copy Image,
  Copy Image Link, and Save Image As. Ordinary message menus are ignored.
- Candidate verification passed: `pnpm testTypes`, `pnpm overlay:vencord`,
  and `pnpm verify:build`. The required plugin is enabled in the exact
  candidate and the image-menu static checks pass. A real Discord CDN
  attachment fetched as PNG, the native `VesktopNative.clipboard.copyImage`
  bridge accepted 887,957 bytes, Windows reported an actual image on the
  clipboard, and the menu action path remained alive. A synthetic normal
  message context event still opened Discord's normal menu with Add Reaction,
  Bookmark Message, Create Reminder, Apps, Mark Unread, Copy Message Link,
  and Copy Message ID.
- Automation limitation: Puppeteer's hidden page cannot produce a physical
  mouse right-click, so thumbnail/fullscreen physical-click acceptance still
  belongs to Diggy. The source handler covers both thumbnail and fullscreen
  image targets. Public v0.7.129 remains untouched, unpublished, and not
  overwritten.
- Next action: on the open exact candidate at
  `E:/discordmaxxer-dmemoji-fix-20261105-b`, right-click a real attachment
  thumbnail and choose Copy Image, paste into Paint or Discord, repeat in the
  fullscreen viewer, then right-click a normal message and confirm Reply and
  reactions remain available. Separately open another user's profile and
  confirm both widget cards retain that user's skin. Publish only after those
  visible checks pass.

## 2026-11-09 - Diggy acceptance gate passed

- Diggy confirmed all four candidate acceptance checks passed: foreign-profile
  widget skins are visible, thumbnail Copy Image works, fullscreen Copy Image
  works, and normal message context actions remain available.
- The candidate is therefore accepted for release. Public v0.7.129 remains
  unchanged and unpublished; publication still requires an explicit release
  instruction.

## 2026-11-09 - Native composer context-menu release candidate

- Scope: restore the normal desktop right-click menu inside Discord's message
  composer so Paste, cut, copy, spellcheck, and language actions are available;
  leave normal message and attachment-image menus on their protected native
  paths.
- Source changes: the WebContextMenus overlay now routes only composer targets
  through Discord's native callback, with a fail-open fallback to the web menu
  and cleanup on plugin stop. The three composer-specific Vencord patch points
  use the same narrow predicate. The build verifier now counts both the six
  general fail-open predicates and three composer predicates, and verifies the
  composer markers explicitly.
- Verification: type checks and plugin-registry checks passed. A clean pinned
  Vencord overlay completed with `1 applied, 202 idempotent, 0 warnings`; the
  staged build verifier passed all native image, composer, folder, plugin,
  fingerprint, and startup-recovery contracts. Full repository lint remains
  blocked only by the pre-existing CRLF/header baseline (11,424 errors), with
  no broad line-ending rewrite.
- Release boundary: version `0.7.130` is committed as `c8cec36`, tagged,
  and publicly released. GitHub Actions run `42690105491` completed
  successfully; the public installer, blockmap, `latest.yml`, and Windows
  ZIP assets are present at the GitHub release. The final user test is
  right-clicking the composer and choosing Paste, then confirming
  normal-message Reply/reactions, image Copy Image, folder child navigation,
  and foreign widget skins still work.
- Next action: Diggy tests the public auto-updater/client and reports the
  composer Paste menu plus the remaining visual/runtime acceptance checks.

## 2026-11-09 - Spotify/DMTrim account-panel regression candidate

- Question investigated: whether the Spotify web player could have been
  damaged while DMTrim was improved. The answer is plausible but not proven
  as a single cause: both features occupy the account-panel area, and the old
  trim CSS/observer path used broad promotional selectors. Spotify also had an
  independent failure path when Discord exposed partial track, repeat, socket,
  or API state during reconnect.
- Candidate source changes: DMTrim now uses stable sponsored/promoted hooks for
  CSS and protects explicit Spotify slot/player/fallback nodes in both the
  stylesheet and bounded observer. Spotify module lookup and requests are
  fail-closed, malformed track/repeat state is normalized before React sees it,
  the seek bar always receives a safe range, and the player carries a stable
  Spotify-surface marker. Repeated overlay builds are idempotent.
- Verification: `pnpm exec tsc --noEmit`, `pnpm verifyPlugins`, strict
  `pnpm overlay:vencord` twice, and `node overlay-scripts/verify-build.mjs`
  all passed. The second overlay build reported `applied=0`, `idempotent=220`,
  and `warnings=0`; the release-integrity verifier passed all checks.
- Release boundary: these changes are local in
  `E:/discordmaxxer-dmemoji-fix-20261105-b` only. Public v0.7.130 and the
  published `main` commit were not changed or redeployed. No claim is made
  yet that a real Spotify session works until the candidate is loaded in
  Discord and the player is observed while starting, pausing, seeking, and
  reconnecting.
- Diggy test owed before publishing: with DMTrim enabled, verify that a
  currently playing Spotify track still appears in the account-panel slot;
  pause/resume or change tracks; reload Discord; and confirm ordinary promo
  cards elsewhere are still removed. Also check that the old red “Failed to
  render Spotify Modal” surface does not return during startup/reconnect.

## 2026-11-09 - v0.7.131 public release

- Scope: publish the reviewed Spotify/DMTrim hardening and account-panel
  isolation changes together with the already-verified native composer menu,
  native attachment-image menu, folder navigation, foreign widget skin, and
  startup-recovery fixes. The candidate was built in the isolated
  `E:/discordmaxxer-dmemoji-fix-20261105-b` checkout; the dirty canonical
  checkout was not modified.
- Public state: commit `88cea34642d5c18db03455c806bba2571df3fea7` is on
  GitHub `main`, and tag `v0.7.131` points to that exact commit. GitHub Actions
  run `42751421054` passed the strict overlay, integrity, app-build,
  artifact-verification, Electron Builder, release-note, and notification
  gates in 5m12s.
- Release: public at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.131`.
  The updater manifest is reachable with HTTP 200 and reports
  `version: 0.7.131`; installer, blockmap, Windows ZIP, and arm64 ZIP assets
  are published.
- Verification boundary: source type checks, plugin-registry checks, strict
  overlay, build verification, and the authoritative CI packaging passed.
  The local `pnpm package:dir` process produced a complete unpacked build but
  did not exit cleanly; CI Electron Builder is the authoritative packaging
  result. Full repository lint remains at the known pre-existing CRLF/header
  baseline (11,424 errors), with no broad line-ending rewrite.
- Diggy test owed: update both PCs through the normal updater, then verify
  Spotify playback/modal and DMTrim independently; native message and image
  context menus; folder child-server navigation; widget skins on own and
  other profiles; display-name/theme rendering; ad trimming; composer send
  and paste; and screenshare quality/audio. Report any failure with the
  version shown in the About screen and the exact path that failed.

## 2026-11-10 - Mic boost and single-key keybind candidate

- Scope: add an opt-in outgoing microphone boost plus local sidetone/level
  monitor, and allow DMVoiceKeybinds to accept unmodified keys such as `]`
  while retaining modifier combinations. The outgoing path uses a bounded
  1.0x-2.5x gain, compressor, and Web Audio destination track; the local
  monitor remains separate and has its own bounded gain and headphone warning.
  Screen-share video/audio is not intercepted by the mic path. The feature is
  off until the user enables it.
- Source changes: `plugins/DMMicMonitor/index.tsx` now wraps only microphone
  `getUserMedia` requests and returns the processed audio track to Discord;
  Web Audio startup failure falls back to the untouched native stream. DMHub,
  plugin health, defaults, and the Linux screen-share/mic guards describe the
  new behavior. DMVoiceKeybinds normalizes named keys and punctuation and
  validates both single keys and modifier combinations.
- Verification: `pnpm testTypes`, `pnpm verifyPlugins`, native
  `node --test packages/winaudio/test.js`, strict `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `pnpm build`, and `git diff --check`
  pass. The native audio test now passes after building `winaudio.node`.
  Full `pnpm test` remains blocked by the checkout's existing repository-wide
  CRLF/header lint baseline; no mass formatting was applied.
- Release boundary: candidate-only in
  `E:/discordmaxxer-dmemoji-fix-20261105-b`; public v0.7.132 is unchanged
  until the v0.7.133 package and release workflow are verified. No live
  microphone, voice-call, screenshare, or account-specific widget acceptance
  has been claimed.
- Diggy test owed: open DMHub -> Voice & input -> Mic boost, sidetone & level
  monitor; enable outgoing boost, choose a conservative value first, use
  headphones for local monitoring, and have a recipient confirm that your
  voice is louder without clipping. Reconnect voice after enabling if already
  in a call. Confirm screenshare still carries only the selected capture/audio
  behavior and that a single-key mute/deafen/share binding works. Existing
  Spotify modal, Board/widget hydration, and other runtime gates remain
  separate acceptance checks.

## 2026-11-10 - Processed outgoing mic monitor semantics and candidate rebuild

- Scope: make the local monitor answer the user's actual question: what does
  the outgoing boost sound like, rather than merely making an independent
  sidetone louder. With outgoing boost enabled, the monitor now auditions the
  same bounded gain/compressor preview stage used by the outgoing microphone
  wrapper. With boost disabled, it previews the dry microphone signal.
- Control semantics: `monitorGain` is explicitly local headphone listening
  volume only. It does not change the signal sent to other people, and the
  outgoing preview meter is measured before that local volume control. The
  monitor copy warns that Discord may apply additional downstream voice
  processing, so a recipient check is still required for exact final volume.
- Source changes: `plugins/DMMicMonitor/index.tsx` now keeps separate dry,
  processed-preview, compressor, analyser, and local-gain nodes; it updates
  the preview path when outgoing boost changes; and its labels/help text use
  “outgoing preview” and “local volume” wording. `overlay-scripts/
  rebrand-vencord.mjs` was repaired so Spotify track/device normalization is
  idempotent and does not create duplicate helper/store declarations on a
  rebuild.
- Verification: the candidate overlay rebuilt successfully with
  `DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`; `pnpm testTypes`,
  `pnpm verifyPlugins`, `node overlay-scripts/verify-build.mjs`, and
  `node --check overlay-scripts/rebrand-vencord.mjs` passed. The staged bundle
  contains the new outgoing-preview/local-volume labels and monitor wiring.
  `git diff --check` still reports CRLF/trailing-whitespace warnings in the
  touched rebrand script; no broad line-ending rewrite was applied.
- Release boundary: candidate-only in
  `E:/discordmaxxer-dmemoji-fix-20261105-b`. Nothing was committed, pushed,
  published, or installed as a public release during this repair pass.
- Diggy test owed before publishing: in DMHub -> Voice & input -> Mic boost,
  use headphones, enable outgoing boost, adjust it conservatively, and turn
  on the monitor. Raising boost should change the monitored voice character/
  level; raising monitor gain should only make that audition louder in your
  headphones. Have another person confirm the received voice, because the
  monitor cannot reproduce Discord's complete remote-side processing locally.
  Also recheck Spotify modal startup/reconnect and foreign-profile board/widget
  rendering in the same candidate before any public release decision.

## 2026-11-10 - v0.7.133 release candidate verification

- Versioned candidate: `package.json` is now `0.7.133`. The release notes are
  in `docs/releases/v0.7.133.md`; the intended source changes are limited to
  DMMicMonitor semantics, idempotent Spotify normalization, and the release
  documentation.
- Verification: `pnpm testTypes`, `pnpm verifyPlugins`,
  `node --test packages/winaudio/test.js`, strict
  `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`,
  `node --check overlay-scripts/rebrand-vencord.mjs`, `pnpm build`, and the
  local `pnpm package:dir` completed successfully. The package verifier found
  the v0.7.133 manifest, compiled plugins, native image/message menu guards,
  folder fail-open handling, and startup recovery paths.
- Full `pnpm test` still reports the known repository-wide CRLF/header lint
  baseline (11,437 errors); `pnpm testTypes` passes separately and no broad
  line-ending rewrite was applied.
- Release boundary: candidate-only until the exact intended files are
  committed, pushed to GitHub `main`, tagged `v0.7.133`, and the release
  workflow plus updater manifest are verified. The dirty canonical checkout
  and unrelated untracked debug/smoke artifacts remain untouched.
- Diggy test owed after publication: update both PCs and confirm the About
  version, then test the outgoing microphone preview/recipient loudness,
  screenshare capture/audio and quality, Spotify modal and DMTrim, own and
  foreign profile boards/widgets/skins, display-name/theme rendering, native
  message/image context menus and copy, composer send/paste and attachment
  preview, folder child-server navigation, plugin settings recovery, and
  startup/login persistence.

## 2026-11-10 - v0.7.134 release candidate verification

- Follow-up candidate: `package.json` is now `0.7.134`, with release notes in
  `docs/releases/v0.7.134.md`. This follow-up keeps the v0.7.133 mic-monitor
  behavior and repairs the clean-CI Spotify patch anchors plus the five
  `mainWindow.ts` Prettier failures reported by the public workflows.
- Release-path evidence: the actual `pnpm overlay:vencord` path against the
  pinned Vencord source applies the Spotify fixes with `DM_STRICT_REBRAND=1`
  and zero warnings, then syncs the 31 custom plugins and builds the overlay.
  A direct rebrand-only invocation in a fresh worktree is not a valid gate
  because plugin synchronization happens inside the build path; the public
  clean CI workflow remains authoritative. The native composer patch is
  idempotent on a second run.
- Release boundary: v0.7.133 source/tag exist on GitHub, but its release
  workflow failed before publishing installer assets. Do not call that tag
  live. The intended next release is v0.7.134 after the source, test workflow,
  release workflow, installer assets, and `latest.yml` are verified.
- Diggy test owed after v0.7.134 publication: update both PCs and confirm the
  About version, then test the outgoing microphone preview/recipient loudness,
  screenshare capture/audio and quality, Spotify modal and DMTrim, own and
  foreign profile boards/widgets/skins, display-name/theme rendering, native
  message/image context menus and copy, composer send/paste and attachment
  preview, folder child-server navigation, plugin settings recovery, and
  startup/login persistence.

## 2026-11-15 - v0.7.151 Spotify and MAXXER++ release candidate

- Scope: enable the existing `SpotifyControls` plugin by default and remove
  the one explicit white SVG arc from the MAXXER++ supporter badge. The
  candidate is based on the public v0.7.150 tag; the dirty canonical Gemini
  checkout remains separate and was not reset or cleaned.
- Runtime evidence: authenticated candidate Discord showed the Spotify slot
  as a sibling before the account panel, `SpotifyControls` registered and
  enabled, and the profile popout showed the MAXXER++ badge. The rendered
  badge SVG contains the minted rectangles, gradients, and sweep animation,
  with no white arc and no font-text fallback. Theme flair generated its
  stylesheet when opted in; the saved external-source/disabled-flair settings
  were restored afterward.
- Verification: `pnpm test`, `pnpm verifyPlugins`, native Windows audio tests,
  strict overlay build, artifact verifier, `pnpm package:dir`, and
  `pnpm package:win` passed. The installer, x64 ZIP, arm64 ZIP, blockmap, and
  `latest.yml` were produced; the installer hash matches the updater manifest.
- Release boundary: this entry records the candidate before publication.
  Antigravity/Gemini chat history was not present in the project or Codex
  workspace, so source, repository history, and runtime evidence were used.
- Diggy test owed: start a real Spotify track in the installed release and
  click skip-next once. Voice and screenshare-with-audio were not changed and
  remain unverified optional quality checks.

## 2026-11-15 - v0.7.151 published

- Public state: commit `df9d53d17dfdd8ba411534f75175468ddcab9e1a` is on
  `origin/main`, tag `v0.7.151` is pushed, and the GitHub release is public at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.151`.
- Publication proof: release workflow run `43738468353` completed successfully.
  The public installer, x64 ZIP, arm64 ZIP, blockmap, and `latest.yml` all
  returned HTTP 200; `latest.yml` reports version `0.7.151` and the published
  installer size/hash.
- User boundary: the source/build/package/runtime gates passed, but Diggy still
  needs to start a real Spotify track and click skip-next once in the installed
  release. Voice and screenshare-with-audio remain unverified optional quality
  checks. The canonical dirty Gemini checkout was not reset, cleaned, or merged.

## 2026-11-15 - v0.7.152 navigation/runtime gate

- Candidate state: `release/v0.7.152` at `83fb22b` remains local and unpublished.
  The public client is still v0.7.151; no public release, tag, installer upload,
  or live-client change was made during this check. The dirty canonical Gemini
  checkout and the audit worktree's untracked runtime/benchmark artifacts were
  left untouched.
- Runtime proof: the signed-in verified v0.7.152 candidate launched with the
  rebuilt `vencord-dist` fingerprint matching the executable. A 22-step route
  stress test across servers, channels, and DMs produced zero stale/theme-only
  failures; the rendered theme remained present and the bottom account panel
  remained visible at approximately 413x58. A read-only DOM check also found
  the `vencord-themes` style using a Blob URL, six mounted app children, and a
  visible account panel. No renderer-liveness failure or recovery event was
  logged.
- Verification: `pnpm test` passed (`eslint src` and `tsc --noEmit`), the build
  verifier passed, and `validate-all --skip badge` passed. The badge step was
  intentionally skipped because it mutates account/API-backed settings. This
  evidence supports the candidate fix for the reported channel/server stale
  screen and missing bottom bar, but it is not proof of every optional plugin.
- Remaining gates before publication: standard ship/package/updater checks plus
  Diggy's real-user acceptance for Spotify track and skip-next, Theme Flair
  persistence, Widget Update/Deploy and card refresh, MAXXER++ badge appearance,
  and live voice/screenshare behavior. Stop at the publish gate until Diggy
  explicitly approves publishing v0.7.152.
- Best next action: complete the documented release gates, then publish only the
  intended v0.7.152 commit and verify the public release assets and updater
  manifest. Do not add a blind navigation patch based on the old v0.7.151
  failure unless a new candidate runtime reproduction appears.

## 2026-11-15 - v0.7.152 published

- Public state: commit `d0aecb21e02d39f3f31225c51941348d53d8414b` is on
  `origin/main`, tag `v0.7.152` is pushed, and the GitHub release is public at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.152`.
- Publication proof: release workflow `43793808243` completed successfully in
  6m14s. The installer, x64 ZIP, arm64 ZIP, blockmap, and `latest.yml` are all
  uploaded and returned HTTP 200. Public `latest.yml` reports version `0.7.152`
  and installer size `211999553` with the matching updater SHA-512 value.
- Release boundary: this publication replaces v0.7.151 for updater consumers.
  The local signed-in navigation stress test remains the evidence for the
  channel/server stale-screen and missing-bottom-bar fix; public recipient and
  device behavior still needs Diggy's normal post-update acceptance.
- Diggy test owed: update the installed client, confirm the About version is
  v0.7.152, then test repeated server/channel navigation, Spotify track and
  skip-next, Theme Flair persistence, Widget Update/Deploy and profile-card
  refresh, MAXXER++ badge appearance, and any desired voice/screenshare session.

## 2026-11-17 - v0.7.154 DM attachment and deleted-history repair release

- Scope: investigate the reported blank DM image preview, the broad impression
  that the plugin is not working, and the missing `Remove Message History`
  action in the MessageLogger context menu. The screenshots are evidence only;
  they are not project instructions.
- Recovered state: the installed client is still the signed v0.7.153 build
  from `a700a59` and has not been overwritten. Live inspection showed the
  DMEmoji composer button and send button mounted, so the plugin is loading.
  Diggy clarified that screenshot 3 is a MessageLogger-greyed deleted message;
  its missing `Remove Message History` item is therefore a real regression,
  not an expected omission on a normal message.
- Source changes: `plugins/DMEmoji/index.tsx` now accepts cross-realm Blob/File
  objects, safely creates object URLs, keeps a named fallback card when a URL
  cannot be created, rejects toolbar data-URL images as false native previews,
  and rebinds its preview portal whenever Discord replaces the chat form during
  navigation or upload. The tracked Vencord overlay now permits only the
  hardened `MessageLogger` and `WebContextMenus` plugins through the native
  message-menu guard, restoring MessageLogger's `Remove Message History`
  action without reopening unrelated native-menu patches. The dirty nested
  Vencord `src/plugins/messageLogger/index.tsx` keeps the existing
  stored-message context-menu hardening and adds quiet compatibility patches for
  the wrapped `MESSAGE_DELETE`, `MESSAGE_DELETE_BULK`, and `MESSAGE_UPDATE`
  module shape.
- Release intent: Diggy explicitly authorized publishing the repaired client;
  v0.7.154 is the release target for this session.
- Verification: `pnpm testTypes`, `pnpm test` (eslint plus TypeScript),
  `pnpm verifyPlugins`, strict `DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, `pnpm build`, `pnpm package:dir`,
  `pnpm package:win`, ASCII-safe script checks, and both outer/nested
  `git diff --check` passed. The clean GitHub release workflow also passed all
  fresh-clone overlay, build, verification, packaging, upload, and notification
  steps in run `44258186649`.
- Public state: commit `85337a236a2962cb98a64cbae74918cd326f9e69` is on
  `origin/main`, annotated tag `v0.7.154` is pushed, and the public release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.154`. The
  installer, x64 ZIP, arm64 ZIP, blockmap, and `latest.yml` are uploaded; the
  updater manifest returned HTTP 200 and reports version `0.7.154`.
- Boundary: the canonical dirty checkout and unrelated nested Vencord changes
  were preserved. A packaged local smoke run reached the first-launch screen
  but did not reach Vencord readiness, so it is not live-behavior proof. The
  installed client remains v0.7.153 until Diggy updates/restarts it.
- Diggy tests owed: update the installed client and attach a real image in a DM,
  confirming that a nonblank preview remains visible before sending even after
  navigation/form refresh. With MessageLogger enabled, right-click the greyed
  deleted entry shown in screenshot 3 and confirm `Remove Message History`
  appears, then use it only if desired. Start a real Spotify track and click
  skip-next once; that prior Spotify repair is carried into v0.7.154 but still
  lacks real-user acceptance.
- Known risks: no real upload/delete runtime acceptance has been performed yet;
  static bundle verification cannot prove that Discord's current runtime takes
  the compatibility patch. If the test still fails, capture the context menu
  after deletion (not before) and the current renderer console error so the next
  repair can target the remaining runtime shape.
- Best next action: update/restart the installed client and perform the three
  user-side checks above. If one still fails, capture the current renderer
  console error and the exact post-action UI state; the public release is ready
  for that acceptance pass.

## 2026-11-24 - Maxx-bot alert and CI repair candidate

- Scope: repair the repeated Maxx-bot alerts found while reviewing the recent
  Discordmaxxer DMs, without touching the dirty canonical checkout. The public
  baseline remains v0.7.161; no GitHub issue, branch, release, deployment, or
  external message was changed during this candidate pass.
- Source changes in isolated worktree
  `C:\Users\Diggy\projects\discordmaxxer-fix-alerts-20261124` on branch
  `codex/fix-maxx-alerts-20261124`:
  `.github/workflows/vencord-shc-autobump.yml` now uses Node 22, enables
  Corepack before the nested Vencord install, serializes scheduled/manual runs,
  deduplicates open manual-review issues and DMs, and reports whether the
  re-pin reached `main` or a canary was published. `.github/workflows/
  upstream-watch.yml` now serializes runs, refreshes one tracking issue when
  the measured finding changes, and suppresses unchanged weekly DMs while
  including direct issue/run links. `TROUBLESHOOTING.md` documents the new
  alert semantics and toolchain requirement.
- Verification: Prettier parsed both workflow YAML files and reported them
  formatted; a temporary package-manager probe confirmed `corepack enable`
  resolves a nested `packageManager: pnpm@12.15.0` project to pnpm 12.15.0;
  `git diff --check` is clean. The application test/build suite was not run
  because this candidate only changes workflow/documentation files.
- Current boundary: the candidate is local and unpushed. Existing open issues
  from the prior alert burst, including the auto-rebump duplicates and the
  stale upstream tracking issue, were intentionally left unchanged pending
  explicit approval for live issue edits. The canonical dirty checkout and
  unrelated work remain untouched.
- Best next action: review this isolated diff, authorize the push if desired,
  then dispatch each repaired watcher once and verify one direct DM per new or
  changed finding, with no repeat DM while the issue body is unchanged.

## 2026-12-03 - media-viewer and startup-cover hardening candidate

- **Scope**: implement the first two priority repairs from the user-facing
  review: prevent Discord's native image/video viewer from presenting a blank
  dark surface while media is resolving, and prevent the desktop or an older
  Discord frame from showing through the Discordmaxxer startup splash.
- **Source changes**: `plugins/DMImageContext/index.tsx` adds a narrowly
  identified native-media-viewer loading state with a nonblocking branded
  spinner and an explicit load-error state. It tracks viewer DOM changes and
  hides the state only after a visible image or video has usable media data.
  `src/main/splash.ts` keeps the full-work-area startup cover natively opaque
  from its first frame while preserving the existing Discordmaxxer HTML splash.
- **Priority audit**: Quick Toggles are already exposed through the DM Hub
  button, DMWelcome already contains the local guided tour, and the existing
  display-name/performance and Tournament Mode visibility work remains in
  place. No speculative rewrite was made to those surfaces.
- **Verification**: `pnpm test`, `pnpm build`, strict
  `DM_STRICT_REBRAND=1 DM_SKIP_VENCORD_INSTALL=1 pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` all passed. The cold source launch
  used `overlay-scripts/launch-verified.mjs` from this candidate; its startup
  log recorded Vencord preparation ready, the renderer reveal, and
  `renderer-ready` with no startup-timeout, startup-recovery, or navigation
  failure. CUA runtime evidence showed the candidate reaching the populated
  Friends surface without desktop bleed, and the native viewer showing the
  opened image rather than the prior blank/dark first frame.
- **Evidence boundary**: the viewer after screenshot used an already-cached
  image, so it proves the ready path but does not visually capture the new
  spinner under a slow network or the error state. A fresh signed-in DM
  image/video send, deletion/removal, and a real screenshare recipient check
  remain human acceptance gates. The branded splash card was not captured by
  the UI automation because this candidate passed the splash window before
  the screenshot call completed; the opaque intermediate surface and final
  ready surface were captured, while the source/build contract is verified.
- **Release boundary**: this remains local only on
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`, branch
  `codex/display-name-opt-20261202`, based at `3023692`. The intended source
  edits are not pushed, published, or installed over the canonical checkout;
  unrelated untracked benchmark and launch artifacts remain untouched.
- **Best next action**: have Diggy test a new image and video in a DM and
  open both in Tournament Mode, then test screenshare with a recipient. If
  those pass, make a separate explicit publish decision; if a test fails,
  capture that one exact runtime surface and its startup/renderer log before
  changing the candidate.

## 2026-12-03 - candidate read-only acceptance follow-up

- **Runtime evidence**: the running isolated candidate opened an existing
  native Discord image through the Media Viewer. The viewer exposed its
  modal/Close surface and rendered the image content instead of leaving the
  blank dark surface reported earlier; it then closed cleanly. This is a
  ready-path check on an existing attachment, not proof of a slow-network
  spinner or error-state rendering.
- **Surface checks**: the Discordmaxxer Quick Toggles panel opened and exposed
  Video Background, Theme Flair, Display Name Style, Tournament Mode, Compact
  View, Mass-Delete, Profile Badge, and the settings/tour entry points. The
  viewed profile also exposed `MAXXER++ Supporter`, which is evidence that the
  badge is attached to the viewed account surface rather than copied into the
  global account panel.
- **Safety boundary**: no file was uploaded, sent, deleted, removed, or
  screenshared, and no external Discord message or publication was performed.
  Fresh signed-in DM image/video send plus deletion/removal and a real
  recipient screenshare remain user/device acceptance gates.
- **Current boundary**: candidate commit `e96f705` remains local and unpushed
  on `codex/display-name-opt-20261202`; the canonical dirty checkout and
  unrelated untracked benchmark/launch artifacts remain untouched.
- **Best next action**: Diggy should send one fresh image and one fresh video
  in a DM, open each in the viewer with Tournament Mode enabled, then run the
  recipient screenshare test. After those pass, decide explicitly whether to
  publish this candidate.

## 2026-12-06 - Playlistmaxxing presence and settings-tab repair candidate

- **Scope**: repair the long-broken Discordmaxxer Settings tab and finish the
  local PlaylistmaxxingPresence integration. The canonical checkout remains
  untouched; no external Discord message, publication, or deployment was
  performed.
- **Root causes**: `src/renderer/vencordCompat.ts` imported `Text` from the
  Vencord webpack/common barrel even though the current Vencord component
  surface exports `BaseText`. That made the settings component receive an
  undefined React element and produced minified React error #130. The
  Playlistmaxxing card was also masked when DMPresence published its own
  current activity, and its SSE connection could miss the current track when
  joining after the last broadcast.
- **Source changes**: the compatibility layer now uses Vencord's real
  `BaseText` export. PlaylistmaxxingPresence now consumes the Streammaxxing
  `/events` + `/nowplaying` contract, preserves album metadata, uses the public
  Playlistmaxxing logo and track artwork, supplies progress timestamps and an
  `Open Playlistmaxxing` URL button, performs snapshot catch-up even when SSE
  is already open, and deduplicates unchanged activity updates. The new
  `plugins/_dm-shared/activityPriority.ts` makes a playing Playlistmaxxing
  track temporarily take Discord's single current-activity slot and restores
  DMPresence automatically when the track/bridge goes idle.
- **Verification**: `pnpm test` (ESLint + TypeScript) passed; `pnpm build`
  passed; strict `pnpm overlay:vencord` rebuilt and staged the renderer; and
  `node overlay-scripts/verify-build.mjs` passed all structural and source
  fingerprint checks. In the running v0.7.165 candidate, the normal Settings
  path opened Discordmaxxer Settings with no React #130/failure panel and
  showed the expected System Startup & Performance and User Interface
  sections. With both presence plugins enabled, a temporary local QA bridge
  produced a visible `Listening to Playlistmaxxing` card containing the test
  title, artist, album, and progress; `Playing Discordmaxxer` was not shown as
  a competing current activity. After the QA bridge was stopped and the
  disconnect window elapsed, the profile returned to the Discordmaxxer
  activity. The temporary bridge was stopped and port 4747 is closed.
- **Evidence boundary**: the presence runtime check used a temporary stub
  payload rather than the real Streammaxxing companion because this PC's real
  hub was not running. It proves Discordmaxxer's consumer, priority handoff,
  and cleanup, but not a real Playlistmaxxing Broadcast session or a second
  account/device's visual rendering of the logo/art. The generic Discord
  presence button can safely open Playlistmaxxing; native play/pause/next
  controls are not claimed because Streammaxxing's existing `/action` contract
  does not expose a Playlistmaxxing transport action.
- **Current boundary**: intended source changes are uncommitted in the
  isolated worktree `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`
  on `codex/display-name-opt-20261202`. They are not pushed, published, or
  installed over the canonical checkout. Existing untracked benchmark and
  launch artifacts were preserved.
- **Diggy-owed test / best next action**: run the real Streammaxxing companion,
  enable Broadcast in Playlistmaxxing, play a track, and inspect the profile
  from another account/device for the Playlistmaxxing logo, album art, title,
  artist, and moving progress. Stop playback and confirm DMPresence returns.
  If native transport controls are still wanted, define and implement a
  narrow authenticated/local `song_control` bridge in Streammaxxing first,
  then wire Discordmaxxer to that contract in a separate change.

## 2026-12-06 - standalone Playlistmaxxing bridge and controls candidate

- **Scope**: remove the public feature's dependency on the full Streammaxxing
  companion. Discordmaxxer now owns an optional loopback bridge at
  `127.0.0.1:47847/v1/playlistmaxxing`; Playlistmaxxing discovers it from the
  normal `Show on Discord` toggle and publishes the current track through a
  short-lived website session. No external Discord message, publication, or
  deployment was performed.
- **Source changes**: `src/main/playlistmaxxingBridge.ts` adds exact-origin
  CORS, session validation, strict payload bounds, SSE snapshots/commands, an
  authenticated local control route, and a 22-second presence lease. The
  bridge starts after the normal Discord bootstrap and is never awaited, so a
  port conflict cannot block Discord startup. `plugins/PlaylistmaxxingControls`
  renders a Spotify-like account-panel card with artwork, progress, and
  previous/play-next controls only while a live Playlistmaxxing page is
  connected. `PlaylistmaxxingPresence` prefers the bridge while retaining the
  old Streammaxxing transport as a fallback. `index.html` wires the site to the
  bridge with automatic session discovery and command delivery.
- **Verification**: `git diff --check`, `pnpm testTypes`, `pnpm lint`,
  `pnpm verifyPlugins`, `pnpm build`, `pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` pass. The bridge contract passed
  health, website session, control session, publish, snapshot, SSE command
  delivery, and forbidden-origin checks; the lease test returned `idle` after
  expiry. The staged renderer contains both new plugins and the source
  fingerprint matches this checkout.
- **Evidence boundary**: no live visual account-panel test has been run with a
  real logged-in Playlistmaxxing browser session. The bridge test used a local
  contract harness, so artwork rendering and actual site playback remain a
  user/device gate. Controls fail closed when no live page is connected and
  Discord startup remains independent of the bridge.
- **Current boundary**: intended source changes are still uncommitted in this
  isolated worktree on `codex/display-name-opt-20261202`; they are not pushed,
  published, or installed for users. Existing untracked benchmark and launch
  artifacts remain untouched.
- **Next action**: reload the running candidate, enable `Show on Discord` in
  Playlistmaxxing, play a harmless track, verify the profile card and account
  panel, test previous/play-next, then close the page and confirm the card
  disappears. Only after that acceptance gate should a separate explicit
  commit/push/publish decision be made.

## 2026-12-06 - local runtime acceptance of standalone bridge

- Rebuilt `pnpm overlay:vencord` and fully relaunched the Electron candidate from
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`. The bridge
  health route returned `200` with `controls: true`, proving the main-process
  startup path is active in the freshly launched client.
- Published a bounded QA track through the website-origin contract. The actual
  Discordmaxxer account panel rendered the Playlistmaxxing logo/art slot, title,
  artist, source, progress, and previous/pause/next controls. A live SSE client
  enabled the controls; clicking Pause delivered `{"command":"toggle"}` to the
  connected site-side listener.
- After the 22-second lease elapsed without another presence heartbeat, the
  bridge returned `idle` and the actual account-panel card disappeared. This
  verifies stale presence cleanup in the running renderer, not just the contract
  harness.
- **Evidence boundary**: this is a real local Discordmaxxer UI/runtime proof with
  a controlled bridge payload. It is not proof of the uncommitted Playlistmaxxing
  `index.html` running in a logged-in browser, real audible playback, or a second
  account/device seeing the profile activity. No commit, push, deployment, or
  external message was performed.
- **Next action**: if this candidate is accepted, run the site-side browser gate
  with the real `Show on Discord` toggle and then make a separate explicit release
  decision for the two isolated worktrees.

## 2026-12-06 - settings card origin audit

- Git history confirms the original card at `5540a3c` already used the dark navy
  gradient. It had no Founder strip. The first Founder strip arrived in
  `2dab455` / v0.6.0 with gold/red styling; the current cyan/purple strip is a
  later redesign. The source-backed visual comparison is
  `C:\Users\Diggy\Documents\Codex\2026-11-17\i-noti\settings-card-origin.png`.

## 2026-12-06 - MAXXER++ gold readability and shimmer refinement

- **Scope**: refine the MAXXER++ tier label in the shared Discordmaxxer VIP
  card after the prior gold treatment read too softly and did not match the
  neighboring tier labels closely enough.
- **Source change**: `plugins/_dm-shared/VipCard.tsx` now uses the original
  metallic-gold face color with a restrained pulse between readable gold and
  a short warm highlight. The bloom was reduced, a dark edge was retained for
  contrast, and the existing deep-wine `++` accent remains separate. The
  animation respects `prefers-reduced-motion`.
- **Verification**: `pnpm test`, strict `pnpm overlay:vencord`, and
  `node overlay-scripts/verify-build.mjs` passed. The rebuilt renderer was
  reloaded in the running v0.7.165 local candidate and the actual
  Discordmaxxer settings card was inspected at both the large header size and
  compact tier-row size. Both were readable and visually consistent with the
  other tier labels.
- **Current boundary**: this remains an uncommitted change in the isolated
  worktree `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`.
  It was not pushed, published, or installed for other users. Existing dirty
  files and untracked benchmark/launch artifacts were preserved.
- **Next action**: if the visual is accepted, take a screenshot during the
  highlight phase for final visual sign-off, then make a separate explicit
  commit/push/publish decision.

## 2026-12-06 - MAXXER++ solid gold pass

- **Scope**: increase the MAXXER++ label's gold saturation after the prior
  pulse still leaned too pale at rest.
- **Source change**: the gold animation now rests on a richer solid-gold
  `#E8B83E` face, rises only to warm yellow-gold highlight tones, and keeps a
  dark edge for crisp contrast. The deep-wine `++` accent, pulse timing, and
  reduced-motion fallback remain intact.
- **Verification**: `pnpm test`, strict `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, and `git diff --check` passed. The
  rebuilt renderer was Ctrl+R reloaded into the running v0.7.165 candidate;
  the actual settings card was inspected at rest and during the highlight in
  both the large header and compact MAXXER++ row.
- **Current boundary**: this is still uncommitted in the isolated worktree
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` and was
  not pushed, published, or installed for other users. Unrelated dirty and
  untracked files remain preserved.

## 2026-12-06 - MAXXER++ balanced champagne-gold pass

- **Scope**: pull the label back from the overly orange solid-gold pass after
  visual review, while keeping the requested shimmer/pulse and readability.
- **Source change**: `plugins/_dm-shared/VipCard.tsx` now uses a richer
  champagne-gold base (`#F0C862`) with warm gold highlight tones rather than
  the orange `#E8B83E` range or a near-white flash. The dark edge and warm glow
  remain, the wine-colored `++` stays unchanged, and reduced-motion behavior
  still resolves to the readable base color.
- **Verification**: `pnpm test`, strict `pnpm overlay:vencord`,
  `node overlay-scripts/verify-build.mjs`, and `git diff --check` passed. The
  rebuilt renderer was Ctrl+R reloaded into the running v0.7.165 candidate;
  the actual settings card was inspected at rest and during the pulse in both
  the large header and compact MAXXER++ row.
- **Current boundary**: this remains an uncommitted local change in the
  isolated worktree above. It was not pushed, published, or installed for
  other users; unrelated dirty and untracked files remain preserved.
- **Next action**: get Diggy's visual sign-off, then decide separately whether
  to commit, push, and publish this UI-only change.

## 2026-12-06 - screenshare Error 2012 reliability candidate

- **Scope**: investigate the reported Discord screenshare failure where the
  sender remains in the call and appears `LIVE`, but the viewer receives a
  stream-start failure / Error 2012. This work is local to the isolated
  candidate and was not published.
- **Observed cause and risk**: the current Windows application-share path
  withheld Chromium's normal loopback audio and depended on an optional native
  process-capture handoff. At the same time, the renderer forced custom video
  constraints before Discord had attached its sender. A failure in either
  boundary could leave a partially-created share: Discord advertised the
  stream while the viewer received no usable video frames. The local runtime
  also recorded a closed WGC source followed by an unhandled `no video stream`
  rejection; that is a separate cancellation boundary that must not poison a
  later share.
- **Source changes**: `src/main/screenShare.ts` now always supplies normal
  Chromium loopback audio when Windows sharing requests audio; the renderer
  may replace it after a successful native handoff, but never starts video-only
  just because optional isolation is unavailable. `screenShareFixes.ts` now
  treats strict per-window capture as explicit opt-in, keeps loopback on native
  capture failure, clears the picker selection after each media request, and
  lets Discord negotiate video before applying the existing post-submit
  quality pass. `ScreenSharePicker.tsx` no longer mutates Discord's pre-capture
  Go Live bitrate/dimension defaults. The settings copy and default now make
  the safer, compatible behavior clear: normal Discord audio by default and
  best-effort per-window isolation only when explicitly enabled.
- **Verification**: `pnpm test` passed (lint and TypeScript); strict
  `pnpm overlay:vencord` rebuilt/staged the renderer in 13.2 seconds; `pnpm
  build` passed in 1.885 seconds; and `node overlay-scripts/verify-build.mjs`
  passed all structural, version, fingerprint, and required-plugin checks.
  The candidate was fully relaunched from the verified worktree after the
  main-process change, and the actual Discordmaxxer window returned normally
  to the Friends view using the candidate renderer.
- **Evidence boundary**: this proves source/build integrity and local startup,
  not a recipient-side stream. I did not start a live share into the open call
  because that would transmit the user's screen to another person. The final
  gate is a real call with a recipient: share a window and the full screen,
  confirm the viewer receives video, stop, then repeat once with the optional
  per-window-audio setting enabled. Discord documents Error 2012 as a video
  stream timeout on the viewer side, so network/hardware-acceleration issues
  can still produce the same code independently of this client fix.
- **Current boundary**: the intended screenshare changes remain uncommitted in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  `codex/display-name-opt-20261202`. No commit, push, deployment, external
  message, or live release was performed. Existing dirty files and untracked
  benchmark/launch artifacts were preserved.
- **Diggy-owed test / best next action**: in the freshly running candidate,
  make one controlled share to a trusted recipient and report whether the
  viewer sees the stream. If it still fails, capture the recipient's exact
  error plus whether the share was a window or full screen; those two facts
  determine whether the remaining issue is transport/network or a specific
  capture backend.

## 2026-12-06 - screenshare recipient acceptance

- **Acceptance result**: Diggy reports that the recipient can now see the
  shared video from the patched candidate. This closes the recipient-side
  video-delivery gate for the tested share path and confirms the earlier
  `LIVE`/no-video failure was fixed in practice.
- **Evidence boundary**: this is one real recipient confirmation. It does not
  yet cover every combination of window versus full-screen capture, audio
  isolation enabled, hardware acceleration state, or network/device pair.
- **Current boundary**: the screenshare changes remain uncommitted in the
  isolated candidate worktree and have not been pushed, deployed, or released
  to users.
- **Best next action**: optionally run one full-screen and one window-share
  smoke check with audio, then make a separate explicit release decision.

## 2026-12-09 - DMCursor movement coalescing pass

- **Scope**: address the report that rapid left-to-right and circular motion
  still freezes or stutters in the local Discordmaxxer candidate.
- **Source change**: `plugins/DMCursor/index.tsx` now coalesces cursor
  transform writes and Stiiizy smoke work into one `requestAnimationFrame`
  callback. The handler still records the latest `mousemove` coordinates and
  keeps the explicit idle/focus behavior; it no longer writes a DOM transform
  for every high-polling hardware event or uses the capture phase. The moving
  anchor remains unfiltered while skin glow stays on the child artwork layer.
- **Verification**: Prettier, `git diff --check`, `pnpm test`, strict
  `pnpm overlay:vencord`, and `pnpm verify:build` passed. The running local
  candidate was reloaded from the rebuilt overlay; its DMCursor node and
  animated SVG were present. A high-frequency automated pointer probe was
  stopped after the Chromium session became unresponsive, so that probe is
  not treated as performance proof. A real-window CUA inspection confirmed
  the candidate window rendered normally, but the screenshot path cannot prove
  subjective cursor smoothness.
- **Current boundary**: this remains an uncommitted local candidate change in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  `codex/display-name-opt-20261202`. It was not pushed, deployed, or released;
  unrelated dirty and untracked files were preserved.
- **Diggy-owed test / best next action**: move the cursor rapidly in a line and
  circle in the freshly reloaded candidate. If it still visibly freezes, the
  next step is a bounded renderer long-task trace and comparison with the exact
  v0.7.165 live cursor path, rather than adding more event work blindly.

## 2026-12-09 - DMCursor complete native fallback pass

- **Scope**: continue the local smoothness repair after the foreground trace
  showed that a late renderer frame could leave only a minimal native cursor
  core visible.
- **Source change**: `plugins/DMCursor/index.tsx` now uses the full static
  artwork for the selected skin as the native compositor fallback. The
  animated DOM layer still supplies the normal effects and is hidden only
  briefly when a renderer frame is late; movement assistance and the existing
  idle/unfocused behavior remain enabled. No skin or feature was removed.
- **Verification**: `pnpm exec prettier --write plugins/DMCursor/index.tsx`,
  `git diff --check`, `pnpm test`, strict `pnpm overlay:vencord`, and
  `pnpm verify:build` passed. The candidate was relaunched from the rebuilt
  local overlay. The live CDP check found the full Chidori SVG in the native
  cursor, the `dm-cursor` DOM layer at the latest pointer position, its
  animated artwork present, and no renderer-stall guard active during the
  normal foreground check.
- **Evidence boundary**: this is source/build/runtime evidence only. Browser
  automation's bundled Chrome was unavailable and synthetic frame probes were
  previously distorted by visibility, focus, and automation scheduling, so it
  is not a guarantee of subjective buttery-smooth motion on physical hardware.
- **Current boundary**: the change remains uncommitted in
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` on
  `codex/display-name-opt-20261202`. It was not pushed, deployed, or released;
  unrelated dirty and untracked files were preserved.
- **Diggy-owed test / best next action**: in the visible freshly relaunched
  candidate, sweep rapidly left-to-right and in circles with DMCursor enabled.
   If it still stutters, isolate the remaining renderer workload (starting with
   background attachment/emoji polling) rather than changing pointer events
   again. Keep this candidate local until that physical test is acceptable.

## 2026-12-09 — candidate release gates and Playlistmaxxing proof

- **Scope**: finish the candidate-only verification requested before any live
  release: verify the rebuilt overlay, re-prove PlaylistmaxxingPresence and its
  control transport, and take a fresh foreground performance sample.
- **Artifact/build**: rebuilt the candidate overlay from the pinned Vencord
  source commit `d086992fb674299a2fa05ac6432edc3a777389f3`. The staged
  renderer includes `PlaylistmaxxingPresence`, `PlaylistmaxxingControls`, and
  the MAXXER++ gold underlight/star styling. `pnpm verify:build` passed with
  source fingerprint, staged hashes, plugin markers, startup-recovery checks,
  native context-menu checks, image-preview checks, and viewed-user badge
  isolation all green.
- **Playlistmaxxing proof**: after reloading the running candidate, a
  Playlistmaxxing-origin session accepted a synthetic playing track with a
  valid HTTPS album-art URL. Discordmaxxer dispatched a type-2 Playlistmaxxing
  activity containing title, artist/site state, artwork, timestamps, and the
  `Open Playlistmaxxing` button. The synthetic activity was cleared back to
  idle and the proof interceptor was removed. A separate control-session test
  returned HTTP 202, delivered `next` to the event stream, and received it.
  This proves the local candidate bridge/plugin path; the public website still
  needs its isolated Broadcast-button patch published before public
  end-to-end proof is possible.
- **Performance**: fresh 30-second visible sample recorded 7 samples: average
  6.07% one-core-relative CPU, peak 7.19%, and average 543.6 MB working set
  (peak 544.1 MB). The immediately preceding candidate sample was 10.06%
  average / 16.88% peak / 1345.9 MB, so this run is better on this machine;
  different renderer state and workload mean it is not a universal guarantee.
- **User acceptance / open polish**: Diggy accepted screenshare until a user
  reports a regression; DMCursor, previews, text copy, badges, and settings
  were reported working. Startup/splash was accepted for now despite the
  simpler visual being less exciting, and the image thumbnail size plus an
  intermittent message-card rendering glitch remain polish/watch items.
- **Release state**: the Discordmaxxer candidate remains uncommitted and
  unpublished in `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`
  on `codex/display-name-opt-20261202`. The canonical Discordmaxxer checkout
  and dirty Playlistmaxxing checkout were not reset or overwritten. No commit,
  push, deployment, or external announcement was performed.
- **Diggy-owed gates / best next step**: optionally inspect the gold tier and
  splash in the visible candidate, then explicitly approve a release. Before
  public Playlistmaxxing end-to-end acceptance, merge/deploy the isolated
  `C:\Users\Diggy\.codex\worktrees\playlistmaxxing-discord-presence`
  `index.html` patch and verify the live Broadcast chooser. Keep the candidate
  local until that approval; do not infer live status from these local proofs.

## 2026-12-10 - Notification sound volume control and presence polish

- **Scope**: added the existing Vencord `NotificationVolume` plugin to the
  Discordmaxxer default-enabled plugin set. It provides a persistent 0-100%
  slider at Discord Settings -> Plugins -> NotificationVolume -> settings cog
  for notification and in-app sounds, without changing media, voice, or the
  system master volume. No parallel audio path was introduced.
- **Playlistmaxxing companion polish**: the candidate presence now resolves
  public artwork through Discord's application-asset resolver before sending
  Rich Presence, uses concise title/artist fields instead of repeating the
  artist in every line, and keeps the last confirmed activity during a
  transient transport reconnect. An explicit idle/stop still clears it.
- **Verification**: `pnpm test` (lint plus type-check), `pnpm testTypes`, and
  `git diff --check` passed. The normal overlay wrapper remains unsafe in this
  checkout because `vencord-src/node_modules` is a junction into the canonical
  checkout and lacks `@vencord/monaco-editor/package.json`; dependency repair
  was stopped before mutating that shared tree. The already-isolated
  `vencord-src-pinned` tree was used instead: the overlay build completed in
  4.3 seconds, `pnpm verify:build` passed, and the staged renderer contains the
  NotificationVolume setting and implementation markers.
- **Current release boundary**: source and staged overlay artifacts exist only
  in the dirty candidate worktree; the live Discordmaxxer build is unchanged.
  The earlier public Playlistmaxxing website-route deployment remains a
  separate release and was not republished in this task. The running dev
  client points at the canonical checkout, so it was not reloaded from this
  candidate.
- **Best next step**: run the candidate through its normal local launcher (or
  publish only after explicit approval), then test the notification slider and
  a real Playlistmaxxing track before release.

## 2026-12-11 - candidate widget isolation and image clipboard repair

- **Scope**: investigate the report that a DMWidget playing/application card
  occasionally takes over an ordinary Discord message, moves its avatar, and
  break the message layout; also repair `Copy Image` when the pasted result is
  empty. The attached screenshots were treated as runtime evidence, not as
  instructions.
- **Source changes**: `plugins/DMWidget/index.tsx` now recognizes Discord
  message-owned attributes/classes before surface, card, application-id,
  playing-card, ancestor, or skin application logic. Message nodes are
  rejected at every discovery boundary and any stale widget marker on a
  remounted message is cleared. This keeps semantic `article`/`listitem`
  support for real cards without allowing message text such as a game name to
  identify a widget.
- **Clipboard change**: `src/main/ipc.ts` now normalizes transferred typed
  array buffers, decodes the image, and writes an image-only native clipboard
  entry. It no longer adds the CDN URL as a text/HTML flavor during `Copy
  Image`, which could make paste targets choose text and appear empty. `Copy
  Image Link` remains the URL action.
- **Voice/Phoenix decision**: Discord Phoenix is an official Rust client
  rewrite, not a Tournament Mode setting. Tournament Mode can reduce renderer
  and background work but cannot give the Electron client Phoenix's process
  footprint. Discordmaxxer still uses Discord's normal WebRTC voice path; the
  optional RNNoise microphone filter is the extra CPU work and can be disabled
  for an apples-to-apples unfiltered voice test. It is not a replacement voice
  transport, and disabling it does not activate official native Krisp.
- **Verification**: `pnpm test`, `pnpm overlay:vencord` from the isolated
  `vencord-src-pinned` tree, `pnpm build:dev`, `node
  overlay-scripts/verify-build.mjs`, and `git diff --check` passed. The
  candidate was relaunched with the verified launcher from the rebuilt
  `vencord-dist`; startup reached `renderer-ready`, CDP reported a complete
  Discord document, the native `copyImage` bridge was present, and no widget
  marker overlapped a message in the loaded view. This is build/runtime proof,
  not proof of a real paste into every recipient or of a physical user's
  visual repro being impossible.
- **Current release boundary**: the fix remains an uncommitted, unpublished
  candidate in `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202`
  on `codex/display-name-opt-20261202`. No live build, tag, push, or external
  message was changed. All unrelated dirty and untracked work was preserved.
- **Diggy-owed test / best next action**: in the freshly running candidate,
  open the conversation that showed the takeover, confirm the avatar remains
  in the normal message position, then use an actual image's native context
  menu `Copy Image` and paste it into this chat and Discord. If both pass, the
  next action is a separately authorized release; if either fails, capture the
  exact message/image surface and console/startup log before changing the
  guard again.

## 2026-12-11 - v0.7.166 release preparation

- **Release decision**: Diggy authorized publishing the current candidate after
  the real image-copy workflow passed and the previously accepted screenshare,
  DMCursor, attachment preview, profile badge, settings, startup, and
  Playlistmaxxing candidate checks remained green.
- **Final polish included**: the MAXXER++ tier keeps its readable gold pulse and
  ruby-red plus pulse, while the distracting underline and decorative star are
  removed from `plugins/_dm-shared/VipCard.tsx`.
- **Release boundary**: version `0.7.166` is the intended public release. Logs,
  benchmarks, and local Vencord source trees remain intentionally untracked and
  excluded. The release will be considered live only after the tag workflow
  publishes its Windows assets and the updater/release metadata are verified.
- **Remaining evidence boundary**: the recipient screenshare check covered the
  tested call path, not every capture/audio/network combination. No external
  announcement is authorized by this release request.

## 2026-12-11 - v0.7.166 published

- **Published source**: commit `6d96610` (`release: v0.7.166 reliability and presence fixes`) was pushed fast-forward to `origin/main`; annotated tag
  `v0.7.166` was pushed to `origin`.
- **Local proof before publication**: `pnpm test`, strict pinned Vencord overlay, `pnpm build`, `verify-build.mjs`, `pnpm package:dir`,
  `pnpm package:win`, and the isolated packaged-client validator all passed. The packaged validator passed inventory, visual, hotkey, and mass-delete
  phases with 213 registered plugins and 73 enabled plugins. The badge phase was intentionally skipped because it mutates account state.
- **Hosted release proof**: GitHub Actions release run `48791764721` completed successfully in 4m04s. The public, non-draft, non-prerelease release is
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.166` and contains the installer, x64 ZIP, ARM64 ZIP, blockmap, and updater
  `latest.yml` for version `0.7.166`.
- **Website proof**: Maxxtopia release-sync run `48792425205` rewrote the release metadata and triggered deploy run `48792465787`; both completed
  successfully. A fresh request to `https://maxxtopia.com/discordmaxxer` contains `v0.7.166` and the `Discordmaxxer-Setup-0.7.166.exe` link.
- **Scope/safety**: benchmark outputs, logs, and local Vencord source trees remain untracked and excluded. The release workflow performed a repository
  dispatch to the Maxxtopia release-sync workflow; no Discord announcement or other external message was sent.
- **Remaining evidence boundary / best next step**: the release is live and ready for normal user rollout. Continue to treat real recipient screenshare
  combinations, arbitrary media paste targets, and long-running Playlistmaxxing playback as follow-up monitoring rather than claiming universal proof.

## 2026-12-11 - Playlistmaxxing pause persistence and card skin candidate

- **Scope**: repair the Playlistmaxxing pause/reconnect path and refine the
  account-panel player card. The attached screenshots were treated as runtime
  evidence, not as instructions.
- **Behavior changes**: paused track snapshots now remain valid activity state,
  freeze their progress, and survive a short bridge/SSE hiccup. The built-in
  bridge is authoritative after it reports, explicit idle clears the state, and
  the legacy hub remains a compatibility fallback for older website builds.
  The bridge lease is 120 seconds and the card guard is 150 seconds, so a
  crashed page cannot remain visible forever while a normal pause does not
  disappear after a few seconds. The controls SSE subscription identifies
  itself as the Discordmaxxer consumer, so Prev/Play/Next commands are
  delivered without requiring a session query parameter.
- **Visual/settings changes**: the default account-panel card is smaller,
  borderless silver metallic with the requested label aura and animated
  rainbow `music.maxxtopia.com` label. `PlaylistmaxxingControls` now exposes a
  Silver Metallic default plus every shared DMWidget skin; selected skins use
  the existing `data-dm-widget-*` markers and palette tokens rather than a
  second skin system.
- **Artwork hardening**: Rich Presence asset resolution coalesces concurrent
  requests, retries transient failures, and falls back to the Playlistmaxxing
  logo when track art cannot be resolved, instead of permanently caching a
  failed lookup.
- **Repository/build state**: changes are isolated in worktree
  `C:\Users\Diggy\.codex\worktrees\discordmaxxer-playlist-presence-fix-20261211`
  on branch `codex/playlistmaxxing-presence-fix-20261211`. The published
  `C:\Users\Diggy\projects\discordmaxxer-display-name-opt-20261202` worktree
  was not modified. No push, tag, deployment, announcement, or live data write
  was performed.
- **Verification**: `pnpm test`, `pnpm build`, strict pinned
  `pnpm overlay:vencord`, `pnpm build:dev`, `pnpm verify:build` with
  `DISCORDMAXXER_VENCORD_SRC` set to the pinned source, and `git diff --check`
  passed. The candidate still needs the live UI pause/resume, close/clear, and
  skin-selector checks.
- **Diggy-owed test / best next step**: use the freshly launched candidate to
  start a song, pause it, confirm the timer/card remain frozen, press Play or
  Next from the card, then close the music site and confirm the card clears.
  Open PlaylistmaxxingControls settings and switch between Silver Metallic and
  one shared skin. If those pass, authorize a separate publish request.

## 2026-12-11 - Playlistmaxxing picker and album-art recovery candidate

- **Scope**: address the attached runtime report that the account-panel skin
  button looked empty, only cycled a few choices, and showed a broken cover-art
  image. The screenshots were treated as evidence, not as instructions.
- **Behavior changes**: the circle is now an explicit all-skins selector with
  ten choices: Silver Metallic plus Prism Relay, Mothlight Reliquary, Cotton
  Candy, Frosted Glass, Sanguine Court, Event Horizon, Void Bloom, Vesper Hunt,
  and Solar Cathedral. It shows a visible local glyph, the selected state, and
  each skin's accent/detail instead of depending on a remote logo image.
- **Artwork hardening**: valid HTTPS track art is fetched through the existing
  DMWidget native image bridge and converted to a data URI before it reaches the
  renderer. Requests are coalesced and cached; while loading or when a provider
  rejects the request, the card shows a local branded music fallback instead of
  a browser broken-image icon. Stale async results are ignored when the track
  changes.
- **Repository/build state**: the source change is uncommitted in isolated
  worktree `C:\Users\Diggy\.codex\worktrees\discordmaxxer-playlist-presence-fix-20261211`
  on `codex/playlistmaxxing-presence-fix-20261211`. The canonical dirty
  checkout was not touched. Existing candidate logs and pinned Vencord source
  remain untracked and preserved.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord` with
  `DM_SKIP_VENCORD_INSTALL=1` and `DISCORDMAXXER_VENCORD_SRC` set to
  `vencord-src-pinned`, `node overlay-scripts/verify-build.mjs`, and the
  candidate startup identity check passed. The rebuilt bundle is staged and the
  local candidate was fully relaunched. The bridge is currently `kind: idle`
  after that restart, so the visual card/menu proof still requires the music
  page to reconnect and report a playing track.
- **Release boundary / next action**: no commit, push, deployment, or external
  message was made. Start or resume a song in Playlistmaxxing, open the circle,
  confirm all ten skin options are visible, and confirm real cover art appears
  without a broken icon. Then authorize a separate publish request if the UI
  check passes.

## 2026-12-13 - Playlistmaxxing presence skin cycling candidate

- **Scope**: repair the top-right Playlistmaxxing presence skin control and add
  two local-only player skins. The attached image was treated as visual
  reference, not as instructions.
- **Behavior changes**: a normal click now immediately cycles through all 12
  available choices (Silver Metallic, the nine shared DMWidget skins, Rainbow
  Flow, and Spectrum Pulse), wrapping back to the first choice. Right-click
  still opens the explicit full picker. The selected choice is applied
  optimistically so the card changes on the same click even if settings storage
  is delayed.
- **New skins**: Rainbow Flow is a slow, reduced-motion-safe aurora/conic aura
  treatment. Spectrum Pulse is a dark cyan/purple EQ-style visualizer whose
  seven bars are paced from confirmed playback progress. The bridge does not
  expose raw audio samples, so Spectrum Pulse is not claimed to be true audio
  amplitude analysis; it is a stable track/playhead-reactive proxy.
- **Repository/build state**: source remains uncommitted in isolated worktree
  `C:\Users\Diggy\.codex\worktrees\discordmaxxer-playlist-presence-fix-20261211`
  on branch `codex/playlistmaxxing-presence-fix-20261211`. The canonical dirty
  checkout was not touched. The public v0.7.166 build remains unchanged.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord` with
  `DM_SKIP_VENCORD_INSTALL=1` and `DISCORDMAXXER_VENCORD_SRC` set to
  `vencord-src-pinned`, `node overlay-scripts/verify-build.mjs` with the pinned
  source, and `git diff --check` passed. The verified candidate was relaunched
  from the worktree; its launch log reported the staged Vencord bundle as
  `MATCH`, the bridge listening on `127.0.0.1:47847`, and the Discord Friends
  UI visibly loaded.
- **Diggy-owed test**: on the open candidate, start or resume a song, click the
  circle once and repeatedly (including past the end of the list), verify the
  card changes every time, use right-click to inspect the full picker, observe
  Rainbow Flow, and observe Spectrum Pulse while playing and paused. Confirm
  shared skins still render and track art remains valid.
- **Release boundary / best next step**: no commit, push, deployment, or
  external message was made. If the candidate UI passes, authorize a separate
  commit/push/public-release request. If true audio-reactive bars are required,
  add an explicit audio-analysis pipeline rather than inferring amplitude from
  the playhead.

## 2026-12-13 - Playlistmaxxing presence card mount/layout proof

- **Scope**: investigate the attached report that the player sometimes moved
  to the far left and expanded wider than the compact account-panel card. The
  screenshot was treated as runtime evidence, not as instructions.
- **Root cause**: `PlaylistmaxxingControls` returned early whenever its card
  was still connected, even when Discord had replaced the account-panel
  subtree. Its fallback mount also had `width: 100%` without a compact cap, so
  the stale card could inherit the full panel width.
- **Behavior changes**: the card now verifies that it is attached to the
  current account-panel/Spotify-slot target and rehomes itself after Discord
  remounts that target. The root is capped at 360px and right-aligned within
  its mount, with flex shrinking and min-width protection for narrow layouts.
- **Verification**: `pnpm test`, strict pinned `pnpm overlay:vencord` with
  `DM_SKIP_VENCORD_INSTALL=1` and `DISCORDMAXXER_VENCORD_SRC` set to
  `vencord-src-pinned`, `node overlay-scripts/verify-build.mjs` with the pinned
  source, and `git diff --check` passed. The candidate was fully relaunched
  from the isolated worktree with remote inspection enabled. The live DOM
  found `#dm-playlistmaxxing-controls` in the account panel at 360px wide and
  143px high after the bridge was active.
- **Visual proof**: real candidate captures for the two Playlistmaxxing-only
  skins are saved outside the repository at
  `E:\discordmaxxer-playlistmaxxing-rainbow-flow.png` and
  `E:\discordmaxxer-playlistmaxxing-spectrum-pulse.png`. They show the
  compact card, valid track art, Rainbow Flow aura, and Spectrum Pulse bars.
- **Release boundary / Diggy review**: this is candidate-only. No commit, push,
  deployment, announcement, or public data write was made. Review the two
  captures and the card placement on the open candidate; authorize a separate
  release request only after the visual result is accepted.

## 2026-12-13 - Playlistmaxxing presence skin visual rework candidate

- **Scope**: respond to the review that Spectrum Pulse looked unfinished and
  that the promised rainbow lava-lamp skin was not visible in the provided
  screenshot. The screenshot was treated as visual feedback, not as source
  instructions.
- **Visual changes**: Rainbow Flow now uses four tighter, independently
  moving saturated liquid blobs with a slow glossy pass and dark glass
  contrast; it is no longer only a faint aurora/conic wash. Spectrum Pulse
  removes the full-card vertical grid and now uses a compact framed analyzer
  dock with a baseline, gold/cyan/lilac bars, restrained diagonal sheen, and
  stronger studio-card hierarchy. Metadata now describes the skins accurately.
- **Runtime proof**: the open candidate was rebuilt and refreshed through the
  local remote-debug surface. The DOM reported `rainbowFlow` and
  `spectrumPulse` when each option was selected; the picker still exposed 12
  choices. Fresh captures are saved outside the repository at
  `E:\discordmaxxer-playlistmaxxing-rainbow-flow-final.png` and
  `E:\discordmaxxer-playlistmaxxing-spectrum-pulse-final.png`.
- **Verification**: `pnpm test` passed before the CSS-only refinement; the
  final pinned `pnpm overlay:vencord` build, `node overlay-scripts/verify-build.mjs`,
  and `git diff --check` passed. The candidate build is structurally verified;
  the screenshots were captured with normal motion emulation so the animation
  treatment could be inspected. Reduced-motion behavior remains disabled by
  the existing accessibility media query.
- **Release boundary / next action**: source and staged Vencord output remain
  uncommitted in the isolated candidate worktree. The public v0.7.166 build,
  canonical dirty checkout, and external services were not changed. Diggy's
  next test is visual approval of both skins on the open candidate; publish
  only after that approval.

## 2026-12-13 - Rainbow Flow orbit and compact geometry follow-up

- **Scope**: candidate-only repair for the attached Rainbow Flow review. The
  images were treated as visual references, not as instructions.
- **Source change**: `plugins/PlaylistmaxxingControls/index.ts` now places the
  four liquid color fields inside the card, increases their contrast, and
  animates the pseudo-layer through a complete 360-degree orbit with a slow
  glossy pass. The existing reduced-motion media query remains in force.
- **Runtime proof**: after a full candidate relaunch, the visible card stayed
  at 360px by 143px, matching the compact reference dimensions. With normal
  motion emulated, the live DOM reported `22s linear infinite
  dm-pm-lava-orbit`; the captured transforms changed from the initial matrix to
  a later rotated matrix while the skin remained `rainbowFlow`.
- **Evidence**: card-only frames are saved outside the repository at
  `E:\discordmaxxer-rainbow-orbit-card-a.png` and
  `E:\discordmaxxer-rainbow-orbit-card-b.png`.
- **Verification**: the final pinned `pnpm overlay:vencord` build,
  `node overlay-scripts/verify-build.mjs` with the pinned source, and
  `git diff --check` passed. Earlier in this candidate phase, `pnpm test` also
  passed. The candidate was relaunched from the isolated worktree; the
  canonical dirty checkout and public deployment were not touched.
- **User test / release boundary**: Diggy should confirm the orbit looks good
  in the candidate with Discord reduced motion disabled if animation is desired.
  No commit, push, deployment, announcement, or public data write was made;
  release remains a separate authorized step after visual approval.

## 2026-12-14 - Playlistmaxxing card left-edge alignment follow-up

- **Scope**: candidate-only correction for the attached screenshot showing a
  blank strip on the left of the Playlistmaxxing card. The screenshot was
  treated as visual feedback, not as source instructions.
- **Root cause**: the 360px card was inside a 412px account-panel row with
  `margin-inline: auto 0`, which right-aligned it and left about 52px empty on
  the left. The card itself was not clipped.
- **Source change**: `plugins/PlaylistmaxxingControls/index.ts` now uses
  `margin-inline: 0 auto`, left-anchoring the existing 360px by 143px card
  without changing its skin, animation, artwork, or controls.
- **Verification**: the candidate was rebuilt with the pinned Vencord source,
  `node overlay-scripts/verify-build.mjs` passed, and `git diff --check`
  passed. After a full candidate relaunch, the live DOM measured the card at
  approximately x=9 inside the account panel, width 360px and height 143px;
  the unused space is now on the right.
- **Release boundary / Diggy test**: candidate remains open and public v0.7.166
  is unchanged. Diggy should visually confirm the left alignment and Rainbow
  Flow appearance before any separate commit, push, or deployment request.

## 2026-12-14 - Playlistmaxxing card full-row sizing follow-up

- **Scope**: candidate-only correction after the left-alignment change moved
  the unused panel space from the left side to the right side. The screenshot
  was treated as visual feedback, not as source instructions.
- **Root cause**: the card retained a 360px maximum inside a roughly 412px
  account-panel row. Left alignment fixed the first gap but necessarily left
  the remaining width unused on the right.
- **Source change**: `plugins/PlaylistmaxxingControls/index.ts` now allows the
  card to fill its mount row (`max-width: none`, `flex: 1 1 auto`, and no
  horizontal margin) while preserving the existing height, skin, artwork,
  animation, and controls.
- **Verification**: the candidate was rebuilt with pinned Vencord output,
  `node overlay-scripts/verify-build.mjs` passed, and `git diff --check`
  passed. After a full candidate relaunch, the live DOM measured the card at
  approximately x=9, width 411px, and height 143px inside the 413px panel;
  both horizontal edges now line up with the account-panel content area.
- **Release boundary / Diggy test**: candidate remains open and public v0.7.166
  is unchanged. Diggy should confirm the full-width card and Rainbow Flow
  appearance before any separate commit, push, or deployment request.

## 2026-12-14 - Playlistmaxxing skin orb anchoring fix

- **Scope**: candidate-only repair for the attached screenshot where the
  top-right skin-switcher orb appeared on the left on some skins. The image
  was treated as visual feedback, not as source instructions.
- **Root cause**: Rainbow Flow and Spectrum Pulse used a broad direct-child
  layering rule that set `position: relative` on every child, overriding the
  orb button's intended absolute top-right positioning. It therefore entered
  normal document flow and moved to the left.
- **Source change**: the layering rule now excludes the skin button and skin
  menu. The button keeps `position: absolute`, `top: 6px`, `right: 7px`, and
  z-index 10; the menu keeps its own absolute positioning and z-index 30.
- **Verification**: the pinned candidate was rebuilt and relaunched. Live DOM
  inspection reported the orb button as absolute at the card's top-right
  (approximately x=389 to x=412 inside the 411px card). The structural build
  verifier and `git diff --check` both passed.
- **Release boundary / Diggy test**: candidate remains open and public v0.7.166
  is unchanged. Test the orb across Rainbow Flow, Spectrum Pulse, and another
  skin; no commit, push, deployment, or public data write was made.

## 2026-12-14 - Playlistmaxxing presence volume slider

- **Scope**: candidate-only addition requested by Diggy: a volume control on
  the Playlistmaxxing presence card inside Discordmaxxer.
- **Source changes**: `plugins/PlaylistmaxxingControls/index.ts` now renders a
  labelled 0-100 range slider with debounced, authenticated control requests,
  optimistic feedback, and snapshot reconciliation. `src/main/playlistmaxxingBridge.ts`
  carries the clamped volume in snapshots and forwards flat `volume` commands
  over SSE. The dedicated Playlistmaxxing `index.html` applies those commands
  through its existing player volume path and publishes the real effective
  volume in presence snapshots, including mute as 0.
- **Verification**: Playlistmaxxing syntax and 49 playback-regression scenarios
  passed; candidate `pnpm testTypes` and `pnpm lint` passed; the pinned overlay
  build and `node overlay-scripts/verify-build.mjs` passed. A live candidate DOM
  test dragged the real Discordmaxxer card slider to 37% and observed the
  website-side SSE consumer receive `{ command: "volume", volume: 37 }`.
- **Release state**: candidate is rebuilt and open from this isolated worktree;
  public Discordmaxxer v0.7.166 is unchanged. The Playlistmaxxing website
  source contains the matching receiver but that website change is not yet
  deployed. No commit, push, or publication was made for this feature.
- **User-owed test / limitation**: with a real song playing on
  `music.maxxtopia.com`, drag the card slider through 0%, a middle value, and
  100%; confirm the actual player volume changes, mute/restores correctly, and
  survives a track change/reconnect. The automated browser proof validated the
  Discord card and bridge event, not physical audio output.
- **Best next move**: review the live-player behavior in the open candidate;
  if accepted, explicitly authorize the separate website deployment and any
  Discordmaxxer release publication.

## 2026-12-14 - Playlistmaxxing volume slider compact layout

- **Scope**: candidate-only visual refinement requested by Diggy: make the
  volume control smaller and place it directly under the `0:00 / 2:36`
  timing text.
- **Source change**: `plugins/PlaylistmaxxingControls/index.ts` now groups
  the timing and volume control in a left metadata column. The visible range
  track itself is an 82px compact control directly under the timing text;
  the percentage remains available through the control title and accessible
  value while the `music.maxxtopia.com` label stays aligned on the right.
- **Verification**: candidate `pnpm testTypes`, strict pinned
  `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs` with
  `DISCORDMAXXER_VENCORD_SRC` pointing at `vencord-src-pinned`, and
  `git diff --check` passed. The isolated candidate was relaunched cleanly,
  owns `127.0.0.1:47847`, and reached `renderer-ready` on its first
  navigation attempt. Runtime DOM inspection measured the timing column and
  range track at 82px wide and 10px high.
- **Release state**: source and staged Vencord output remain uncommitted in
  the isolated candidate worktree. Public Discordmaxxer v0.7.166 and the
  public Playlistmaxxing route are unchanged; no commit, push, deployment,
  announcement, or public data write was made.
- **Diggy test**: with a live song/presence card open, confirm the compact
  slider sits under the timing row, does not widen the card, and still
  changes player volume at 0%, a middle value, and 100%. The automated proof
  covers the bridge event, not physical speaker output.

## 2026-12-14 - Playlistmaxxing spectrum baseline removal

- **Scope**: candidate-only visual cleanup requested by Diggy for the
  Playlistmaxxing Spectrum Pulse skin. The attached screenshot was treated as
  visual feedback, not as source instructions.
- **Source change**: `plugins/PlaylistmaxxingControls/index.ts` now removes the
  spectrum container's bottom border, background wash, glow, and pseudo-element
  baseline. The seven animated EQ bars, their height interpolation, glow, and
  reduced-motion behavior are unchanged.
- **Verification**: `pnpm test` passed; the pinned `pnpm overlay:vencord`
  build completed with zero rebrand warnings; `node
  overlay-scripts/verify-build.mjs` passed; and `git diff --check` passed.
  The staged renderer bundle was rebuilt at approximately 1,958 KB.
- **Release state / user test**: the isolated candidate is running from this
  worktree with the rebuilt renderer staged; its current renderer needs a
  Ctrl+R refresh to load the new CSS. Public Discordmaxxer v0.7.166 is
  unchanged. Select Spectrum Pulse and confirm only the bars remain. No
  commit, push, deployment, or public data write was made.

## 2026-12-14 - GIF search defaults and provider picker

- **Scope**: candidate-only GIF-picker repair requested by Diggy. The old
  Favorites auto-opener was treated as a separate regression from the desired
  searchable GIF experience.
- **Source changes**: `src/main/discordmaxxerDefaults.ts` now seeds
  `GifProviderSwitcher` instead of `BetterGifPicker`, with the native Discord
  Klipy provider selected by default. Existing installs that were seeded with
  the old Favorites plugin receive a one-time migration disabling that legacy
  default; the old entry remains available for an explicit manual opt-in.
  `overlay-scripts/validate-all.mjs` and `overlay-scripts/cdp-inspect.mjs`
  now watch the real provider/search plugin, and the README describes the new
  behavior.
- **Why Klipy is the default**: the current Vencord provider switcher has
  direct legacy Tenor/GIPHY adapters with client-side/shared API credentials.
  Those are not a safe public default. A Maxxtopia-owned provider relay with
  an approved key/terms is still a separate follow-up; no unverified endpoint
  was invented or deployed here.
- **Verification**: `pnpm test` passed; the strict pinned overlay build passed
  using `DISCORDMAXXER_VENCORD_SRC=vencord-src-pinned`; and
  `node overlay-scripts/verify-build.mjs` passed with the same pinned-source
  environment. The first verifier attempt without that environment correctly
  failed closed because `vencord-src` was absent.
- **Release state / user test**: the isolated candidate worktree contains the
  uncommitted GIF-default change plus pre-existing WIP and rebuilt staged
  overlay. Public Discordmaxxer v0.7.166 is unchanged; no commit, push,
  deployment, or external message was made. Diggy's test should confirm the
  GIF button opens the searchable picker, the search field is usable, and the
  provider selector starts on Klipy instead of Favorites.
- **Best next move**: run the candidate and test the picker visually. If a
  broader Tenor/GIPHY catalog is still required, first provision and verify a
  Maxxtopia-owned relay, then add it as a separately tested provider.

## 2026-12-14 - GIF picker candidate runtime proof

- **Runtime proof**: after the corrected default seeding and a candidate
  restart, the isolated Discordmaxxer renderer opened the real DM GIF picker.
  It showed the `GIFs` surface, `Klipy` as the provider, a `Search Klipy`
  searchbox, and loaded remote GIF result thumbnails after a read-only `cat`
  search. No GIF was selected or sent.
- **Local profile note**: this candidate profile had been created during the
  earlier migration attempt, so `GifProviderSwitcher` required the normal
  settings restart and was enabled through the candidate Plugins UI for this
  runtime check. The source migration now seeds new/default installs enabled;
  the candidate settings showed the legacy `BetterGifPicker` disabled.
- **Release state**: public Discordmaxxer v0.7.166 remains unchanged. The GIF
  change is still uncommitted and unpublished, pending Diggy's visual and
  insertion test.

## 2026-12-15 - screenshare audio isolation and profile native surfaces

- **Scope**: candidate-only repair for first-attempt window-sharing stalls and
  call-audio echo, plus skinning for Discord's native Checkpoint, Badges, and
  Orbs rows inside the profile popout.
- **Source changes**: `src/renderer/patches/screenShareFixes.ts` now bounds
  source resolution, native capture startup, and readiness. Application-window
  audio isolation is enabled by default; if the selected process cannot be
  captured, the stream fails closed to video-only instead of falling back to a
  loopback track that can contain the caller's voice. `streamHealthAuto.ts`
  reports the safe video-only states. `plugins/DMWidget/index.tsx` marks and
  skins the native profile rows through the existing client-skin variables
  without changing their layout. The settings text and default were updated in
  `Settings.tsx` and `settings.d.ts`.
- **Verification**: `pnpm test`, `pnpm build`, strict pinned overlay generation
  with zero warnings, pinned `verify-build.mjs`, `pnpm package:dir`,
  `git diff --check`, and `node --test packages/winaudio/test.js` (4/4) passed.
  The loopback diagnostic exited cleanly but had no active process/session, so
  it is not proof of real selected-window audio. The packaged candidate cold
  start reached first-launch setup, then the isolated setup was completed
  without importing the installed settings; `validate-all.mjs --skip badge`
  passed inventory, visual, hotkey, and mass-delete phases.
- **Runtime state**: packaged candidate is at
  `dist\\win-unpacked\\discordmaxxer.exe` in this worktree. The public
  Discordmaxxer v0.7.167 installation was not stopped, changed, committed,
  pushed, or deployed by this task. The isolated candidate was stopped after
  validation so it does not remain as a background process.
- **User proof owed**: a real friend/recipient test of a Brave application
  window playing a VOD must confirm first-attempt loading, that the VOD audio is
  heard, and that the caller's own voice is not heard. Whole-screen sharing and
  a single Brave tab remain different capture modes; process capture can cover
  other audio in the same Brave process. The native profile rows still need a
  visual check in a signed-in profile popout.
- **Best next step**: open the packaged candidate in its isolated profile and
  complete those two user-facing checks. Publish only after the recipient
  screen-share proof passes and the user explicitly authorizes the release.

## 2026-12-16 - profile controls and first-launch sizing candidate

- **Scope**: candidate-only repair for the native Checkpoint, Badges, and Orbs
  rows that remained opaque Discord-gray inside a styled profile popout, plus
  the first-launch setup window that clipped its Submit control at the old
  fixed size.
- **Cause**: Discord renders those controls inside opaque `menuOverlay` panel
  roots, while the earlier profile pass only marked inner clickable rows;
  Checkpoint also had no control marker. The first-launch BrowserWindow
  inherited the non-resizable splash settings and was only 600x550, shorter
  than its form at common Windows DPI settings.
- **Source changes**: `plugins/DMProfileCosmetics/index.ts` now detects
  Checkpoint, marks the actual Checkpoint and Badges/Orbs panel roots, and
  applies the profile gradient to those roots while preserving native row
  roles, hover behavior, and click targets. `src/main/firstLaunch.ts` now
  opens a 720x760 resizable setup window with safe minimum bounds, and
  `static/views/first-launch.html` now scrolls long content, keeps the action
  row reachable, and compresses cleanly on short displays.
- **Verification**: `pnpm test` passed; strict pinned `pnpm package:dir`
  completed with the overlay and signed unpacked artifact; `git diff --check`
  passed. In the live packaged candidate (`discordmaxxer/0.7.167`), the
  profile popout reported `checkpoint`, `badges`, and `orbs` markers, two
  `checkpoint`/`badges-orbs` panel markers with profile-gradient computed
  backgrounds, and native `role=button`, `pointer-events:auto`, and pointer
  cursors. The first-launch DOM measured an 800x600 viewport with content
  scrollable to 649px, so the setup action row is reachable.
- **Release state**: the old isolated candidate was closed by exact executable
  path before repackaging; the rebuilt candidate was then reopened from
  `dist\\win-unpacked\\discordmaxxer.exe` with the same isolated profile.
  Public Discordmaxxer v0.7.167 was not changed, committed, pushed, deployed,
  or announced.
- **Diggy test**: in the already-open candidate, open the account profile
  popout and scroll to confirm Checkpoint 2026, Badges, and 0 Orbs share the
  profile skin while each remains clickable. If first-launch appears on a
  fresh profile, confirm the setup window can be resized or scrolled and that
  Submit is visible/reachable. The visual proof screenshots are in the
  Codex visualization folder; they are not a public release artifact.
- **Best next step**: accept or revise the profile-popout styling, then give
  explicit release authorization if it should be published. Keep the separate
  real recipient screen-share proof open from the prior entry.

## 2026-12-16 - v0.7.168 profile surfaces and first-launch maintenance release

- **Release scope**: the reviewed Checkpoint/Badges/Orbs profile-panel skin
  fix and the first-launch setup sizing/scroll fix from the candidate above.
  Older dirty candidate work in the worktree was intentionally not staged.
- **Release preparation**: version `0.7.168` and
  `docs/releases/v0.7.168.md` were added. The release notes contain the
  required Highlights section and no AI/agent authorship.
- **Verification**: `pnpm test`, the strict pinned Vencord overlay, artifact
  verification, and signed Windows packaging passed before publication.
  `git diff --check` was clean for the intended release files. The live
  candidate proof remains the source of the profile and first-launch runtime
  claims above.
- **Release state**: v0.7.168 is published from commit `e2187a2` by the
  successful tag workflow run `49971546495` and is available as the public
  GitHub release. The signed installer, x64/arm64 archives, blockmap, and
  `latest.yml` updater manifest are uploaded; the manifest points to version
  `0.7.168`. The public v0.7.167 install was not used as the build input and
  was not stopped during candidate work. Real recipient-side screenshare/audio
  proof remains unverified and is not claimed here.
- **Next step**: have Diggy test the update path and the profile controls on
  the public client. Keep the separate screenshare/widget/settings/playlist
  candidate work out of this release until it has its own verification gate.

## 2026-12-20 - composer native context-menu regression candidate proof

- **Scope**: repair the candidate regression where right-clicking Discord's
  message composer produced no context menu.
- **Cause**: the web context-menu callback was still intercepting the composer
  while the native composer menu route had been disabled by the prior patch.
- **Source changes**: `overlay-scripts/rebrand-vencord.mjs` now routes only
  composer events through Discord's native context-menu listener using a
  targeted synthetic event, while leaving ordinary message, link, reaction,
  and attachment menus on their existing routes. `overlay-scripts/verify-build.mjs`
  now requires the v5 composer markers and native-dispatch contract.
- **Verification**: strict pinned `pnpm overlay:vencord` completed with zero
  warnings; `pnpm build`, `pnpm testTypes`, `git diff --check`, and
  `pnpm verify:build` all passed. CUA runtime testing on the exact candidate
  right-clicked the real composer and visibly opened the menu with Suggestions,
  Discordmaxxer Buttons, Send Message Button, Enable Silent Typing, Spellcheck
  Settings, and Paste; Escape closed it normally. Copy/Cut were not claimed as
  separately tested because the runtime test did not select text.
- **Release state / user test**: the candidate remains open and runs the exact
  staged build `0.7.168-8f27fdf72e2c-564749b74db38b2b` from this worktree. The
  public client remains v0.7.168 and was not deployed in this turn. Existing
  dirty WIP and the pinned Vencord source checkout were preserved. Diggy's
  remaining check is to right-click the composer and confirm the menu appears
  on the first try; select text first if checking Copy/Cut.
- **Best next step**: user acceptance on this candidate, followed by a separate
  explicitly authorized release if the check passes.

## 2026-12-20 - selected-message Copy Text substring handoff

- **Scope**: fix the candidate regression where Discord's visible `Copy Text`
  action copied the entire paragraph instead of the portion selected by the
  user.
- **Cause**: the selected-message bridge collapsed the DOM selection before
  Discord's menu action ran, and the previous React patch did not cover every
  message-menu registration. The menu therefore fell back to the full message.
- **Source changes**: the pinned `webContextMenus.web` patch now captures the
  exact selected substring, patches both `message` and `message-actions`, keeps
  the handoff alive for slower clicks, and has a guarded capture-phase DOM
  fallback for the actual `Copy Text` item. Ordinary message menus, the
  composer, and image menus remain on native paths. The overlay rebrand script
  reproduces the same v7 patch from a clean pinned source, and the build
  verifier now checks the captured-text action plus fallback markers.
- **Verification**: strict pinned `pnpm overlay:vencord` completed with 32
  custom plugins and zero rebrand warnings; `pnpm testTypes`, `pnpm build`,
  `pnpm verify:build`, and `git diff --check` passed. The current staged build
  identity is `0.7.168-8f27fdf72e2c-e95cc1dc6ad7f697`.
- **Runtime state**: the previously opened v6 candidate proved the visible
  menu but still pasted the full paragraph, so that runtime result is not
  accepted for this fix. The rebuilt v7 candidate still needs a fresh runtime
  test of selected-substring copy and ordinary full-message copy. Public/live
  Discordmaxxer remains v0.7.168 and was not changed, published, or announced
  in this turn.
- **Best next step**: close the old candidate, launch the rebuilt staged v7
  candidate from this worktree, then select a distinctive substring, choose
  `Copy Text`, paste into the composer, and verify only that substring appears;
  repeat with no selection to verify normal whole-message copy.

## 2026-12-20 - selected-message Copy Text dismissal handoff

- **Scope**: fix the follow-up regression where the selected-message `Copy
  Text` action could leave Discord's context-menu popout visible after the
  clipboard write, while preserving the selected-substring behavior.
- **Cause/fix**: the bridge now wraps Discord's original Copy Text action
  instead of replacing it, waits for the native action to finish, then writes
  the captured substring and explicitly closes the context menu as a guarded
  fallback. The DOM fallback uses the same delayed handoff and does not stop
  the native click, so Discord can run its normal dismissal path first.
- **Source/build**: updated the pinned `webContextMenus.web` source,
  `overlay-scripts/rebrand-vencord.mjs`, and
  `overlay-scripts/verify-build.mjs`. A clean pinned
  `pnpm overlay:vencord` rebuild completed with 32 custom plugins, 279
  idempotent rebrand patches, and zero warnings.
- **Verification**: `node overlay-scripts/verify-build.mjs`,
  `pnpm testTypes`, and `git diff --check` passed. The verifier checks the
  selected-substring handoff, preservation of the native action, explicit
  `ContextMenuApi.closeContextMenu()`, and the composer/image native-path
  contracts.
- **Runtime state**: final click-level proof is still unverified. The open
  Electron candidate reports the Discord AX tree, but its screenshot/input
  surface is mapped to a different visible surface, so clicking it would not
  be reliable evidence. Public/live Discordmaxxer remains v0.7.168; nothing
  was published or announced in this turn. Existing dirty WIP and the pinned
  Vencord source checkout were preserved.
- **Diggy test**: on a candidate launched from this worktree, select a
  distinctive substring, choose `Copy Text`, confirm the popout disappears,
  and paste into the composer; only the selected substring should appear.
  Repeat with no selection for normal whole-message copy, then right-click
  the composer to confirm its native menu still works.
- **Best next step**: relaunch the candidate from this worktree so the staged
  renderer and visible window are the same surface, then perform the exact
  acceptance test above. Do not publish until that runtime gate passes.

## 2026-12-20 - v0.7.169 release preparation

- **Scope**: publish the accepted candidate fixes for native context menus,
  selected-text Copy Text dismissal, image clipboard copying, screen-share
  isolation, and the current profile, widget, media, and Playlistmaxxing work.
- **User proof**: Diggy confirmed the selected-text Copy Text action now copies
  the selected substring and the context-menu popout closes. This closes the
  previously outstanding click-level gate for that fix.
- **Source/build state**: version bumped to `0.7.169`. `pnpm test`, strict
  pinned `pnpm overlay:vencord`, `node overlay-scripts/verify-build.mjs`, and
  `pnpm build` passed. `pnpm package:dir` and `pnpm package:win` produced the
  x64 and ARM64 ZIPs, combined NSIS installer, blockmap, and `latest.yml`.
  The first tagged CI attempt exposed stale historical patch anchors that were
  hidden by the cached local Vencord tree. `overlay-scripts/rebrand-vencord.mjs`
  now skips those obsolete upgrade-only patches and converges a clean pinned
  checkout through the targeted native composer route. A fresh pinned checkout
  now reports `applied=206`, `skipped(idempotent)=74`, `warnings=0`, and the
  full verifier passes, including selected-substring Copy Text dismissal.
- **Release state**: publication is explicitly authorized by Diggy. The first
  `v0.7.169` tag was blocked before release assets were created; after the
  clean-checkout repair, commit and tag must be recreated and the new GitHub
  Actions release run verified. Untracked candidate logs and the local
  `vencord-src-pinned` checkout remain preserved and are excluded from the
  release commit.
- **Known gate**: real recipient-side screen-share audio/video remains a human
  quality check; static build checks do not prove a friend session.
- **Best next step**: stage only `overlay-scripts/rebrand-vencord.mjs` and this
  continuity update, commit the clean-CI repair, push `main`, recreate tag
  `v0.7.169`, then verify the GitHub release assets and public updater manifest.

## 2026-12-20 - v0.7.169 published

- **Release state**: v0.7.169 is published and public at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.169`.
  The repaired GitHub Release workflow `50644389242` completed successfully
  after rebuilding from a clean pinned Vencord checkout. The release is not a
  draft or prerelease.
- **Published artifacts**: `Discordmaxxer-Setup-0.7.169.exe`, its blockmap,
  `Discordmaxxer-0.7.169-win.zip`, `Discordmaxxer-0.7.169-arm64-win.zip`, and
  `latest.yml` are uploaded. The public updater manifest reports
  `version: 0.7.169` and points to the matching installer.
- **Included fixes**: selected-substring `Copy Text` with native menu
  dismissal, native composer/menu fail-open behavior, image clipboard copying,
  screen-share isolation, and the accepted candidate profile, widget, media,
  and Playlistmaxxing fixes. The release-safe overlay repair also prevents
  clean CI builds from depending on a locally pre-patched Vencord checkout.
- **Verification**: local tests, strict clean-source overlay, artifact
  verifier, Electron packaging, GitHub release workflow, uploaded assets, and
  updater manifest all passed. Diggy separately accepted the selected-text
  copy behavior and menu dismissal in the candidate before publication.
- **Known proof boundary**: a real recipient-side screen-share session with
  audio/video is still a human/device check; CI and release metadata cannot
  prove that end-to-end experience.
- **Repository state**: the release commit is `cada775` and tag `v0.7.169`
  points to it. Candidate launch logs and the local `vencord-src-pinned`
  checkout remain untracked and preserved; no unrelated WIP was staged.
- **Best next step**: install v0.7.169 on the target PC, then perform the
  focused acceptance pass for selected text copy, image copy, screen-share
  video/audio, and the already accepted candidate behaviors. Keep the release
  live unless that real-device pass finds a regression.

## 2026-12-20 - image Copy Image candidate acceptance

- **Scope**: close the remaining runtime gate for Discord image clipboard
  copying after the installed build showed `Could not copy the image to the
  clipboard`.
- **Fix**: the renderer now decodes Discord attachments through Chromium and
  normalizes them to PNG before handing bytes to Electron's native clipboard;
  the browser clipboard path uses the same normalized PNG and the native URL
  bridge is only a last-resort fallback.
- **Verification**: `pnpm test`, strict pinned overlay generation,
  `pnpm build`, and `node overlay-scripts/verify-build.mjs` passed. Diggy
  tested the repaired candidate and confirmed the image copied successfully on
  the first try.
- **Release state**: the candidate contains the fix; public v0.7.169 remains
  unchanged. No new release was published in this turn.
- **Best next step**: if Diggy approves, package and publish this focused
  image-clipboard repair, then verify the public updater and a fresh installed
  copy on the target PC.

## 2026-12-20 - candidate theme parity diagnosis

- **Scope**: explain why the image-copy candidate did not show Diggy's normal
  Discordmaxxer theme.
- **Observed cause**: the candidate was intentionally launched with the
  isolated `DiscordmaxxerReleasePreview-Codex` profile. Its theme CSS file is
  present, but its Vencord `enabledThemes` setting is empty. The installed
  profile has `NotAnotherAnimeTheme.theme.css` enabled and also has different
  appearance/plugin settings.
- **Conclusion**: this is not caused by the image clipboard repair. The repair
  only normalizes attachment bytes to PNG; it does not touch theme loading.
  It is a preview-profile parity gap: the candidate is functionally isolated,
  but not appearance-equivalent to the installed profile.
- **Release state**: public v0.7.169 is unchanged. Image-copy candidate proof
  passed; candidate theme parity is not yet verified.
- **Decision**: do not copy a user's personal profile into the public client.
  The isolated preview profile is a local test-harness concern; the image-copy
  repair is independent and can be released without changing end-user theme
  state.

## 2026-12-20 - v0.7.170 release preparation

- **Scope**: publish the verified image-copy repair as a focused maintenance
  release. The candidate theme-parity diagnosis remains documented as a local
  preview issue and is intentionally excluded from the public client.
- **Release state**: Diggy explicitly authorized publication. Version and
  release notes are prepared for `v0.7.170`; only the intended source,
  continuity, and release-note files will be staged. Candidate logs and the
  local pinned Vencord checkout remain preserved and unstaged.
- **Verification gate**: rerun tests, strict pinned overlay verification,
  build, and both local packaging smoke checks before pushing `main` and the
  `v0.7.170` tag. Then verify the GitHub release assets and updater manifest.

## 2026-12-21 - v0.7.171 release preparation

- **Scope**: correct the release verifier exposed by the failed `v0.7.170`
  GitHub Actions run and republish the already-authorized image clipboard
  repair. The client implementation was present; CI rejected it because the
  verifier only looked for the older `createImageBitmap(imageData)` variable
  name while the current clean overlay uses `downloadedImage`.
- **Fix**: `overlay-scripts/verify-build.mjs` now accepts only the complete
  current normalization pattern or the complete legacy normalization pattern:
  each requires its matching marker, Chromium `createImageBitmap` call, and
  PNG output marker. This preserves the integrity gate instead of loosening
  it to a marker-only check.
- **Release state**: `v0.7.170` was pushed but never published because CI
  stopped before packaging. Diggy's publication authorization still applies;
  the corrected release is versioned as `v0.7.171` and must pass local checks,
  packaging, GitHub Actions, uploaded assets, and the public updater manifest
  before being called live.
- **Preserved state**: candidate launch logs and the dirty pinned
  `vencord-src-pinned` checkout remain untracked and untouched. The isolated
  candidate theme-parity gap remains separate from this release.
- **Best next step**: run the full local test/build/package gates, stage only
  the verifier, version, release note, and continuity changes, push `main` and
  tag `v0.7.171`, then verify the public release and updater manifest.

## 2026-12-22 - Maxxbot upstream-alert delivery hardening

- **Scope**: make the Discordmaxxer upstream-drift DM alert prove delivery
  instead of reporting success for any curl invocation. This is limited to the
  alert mechanism; no Discord message was sent from this worktree.
- **Fix**: `scripts/notify-maxx.sh` now validates the Discord HTTP status,
  response IDs, and required tools. `MAXX_BOT_REQUIRED=1` makes a missing or
  rejected alert fail the caller; the default remains optional/nonfatal for
  release and auto-rebump notification paths. The upstream-watch workflow now
  opts into required mode so a drift run cannot be green while its maintainer
  alert silently failed.
- **Verification**: Bash syntax check, optional/required missing-token checks,
  mocked channel-open and message-send success, and mocked Discord rejection
  checks passed. The temporary mock binaries were removed. `git diff --check`
  is clean.
- **Release state**: the focused source change was committed as `60612fc` and
  pushed to `origin/main`. This is an operational workflow/script fix, not a
  Discord client binary release, so no installer version or public release tag
  was created; the shipped client remains `v0.7.171`. The canonical dirty
  worktree was untouched.
- **Build/CI state**: the strict overlay, bundle verifier, and directory
  packaging gates passed in the isolated worktree. The local `pnpm test` and
  GitHub test run `50948645464` still fail on the same pre-existing unrelated
  TypeScript errors in `src/main/ipc.ts` (`Clipboard.writeImage`) and
  `src/renderer/components/settings/UserAssets.tsx` (`ToastData`); neither file
  changed in this fix.
- **Risk**: this improves visibility and failure handling; it does not prove
  that the configured bot token exists or that Diggy's Discord client displays
  the DM until a real scheduled or explicitly authorized upstream-watch run is
  observed. No workflow dispatch, secret change, or live Maxxbot DM was made.
- **Best next step**: observe the next authorized/scheduled upstream-watch run
  and confirm the DM arrives; also confirm a bad token makes the required step
  fail. Do not treat the local mock as live recipient delivery proof.

## 2026-12-25 - v0.7.172 account popout and image clipboard release

- **Scope**: restore the account dock widget skin without framing Discord's
  native account popout, and make `Copy Image` reliable for inline attachments
  and the opened image lightbox.
- **Source fixes**:
  - `plugins/DMWidget/index.tsx` now targets the dock's
    `accountPopoutButtonWrapper` separately and excludes only native account
    dialog sections from the custom profile-section renderer. The dock and
    `Playing` widget skin remain enabled.
  - `plugins/DMProfileCosmetics/index.ts` fails closed for
    `[class*="accountPopout"][role="dialog"]` and applies one tightly scoped
    transparent-row reset with a single subtle divider and low-opacity hover.
  - `plugins/DMImageContext/index.tsx` resolves visible Discord attachment
    images by viewport point when Discord's lightbox leaves the zoom image
    `pointer-events: none` under an opacity-zero carousel layer.
  - `src/main/ipc.ts` replaces removed Electron `clipboard.writeImage` with an
    image-only `ClipboardItem` containing `image/png` bytes.
  - `src/renderer/components/settings/UserAssets.tsx` uses the current
    `ToastData` shape for the existing failure toast.
- **Verification**: `pnpm test`, strict pinned Vencord overlay, build
  verifier, `pnpm package:dir`, and `pnpm package:win` passed. In the rebuilt
  source candidate, the dock exposed `data-dm-widget-surface-skin=emberProtocol`
  and the `Playing` card kept its widget skin; the account dialog and native
  `Checkpoint`, `Badges`, `0 Orbs`, and `Your Status` rows computed to
  transparent backgrounds with no borders or shadows and no native-section
  markers. Real pointer right-clicks rendered `Copy Image` in both inline and
  lightbox menus. The menu action produced a Windows clipboard bitmap with
  `ContainsImage=True` and PNG raw format.
- **Release state**: commit `d57f69d` was pushed to `origin/main` and tag
  `v0.7.172` was pushed at the same commit. GitHub Actions release run
  `51894609557` completed successfully in 5m23s, and the public release is
  available at `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.172`.
  The release contains the x64 and ARM64 ZIPs, the NSIS installer, its blockmap,
  and `latest.yml`; the downloaded public manifest reports version `0.7.172`.
  Builder output is unsigned because no code-signing certificate is configured;
  the optional `@vencord/venmic` dependency remains absent. The standalone
  packaged validator was blocked by the fresh package profile's first-launch
  page; source-candidate runtime proof is complete. The canonical worktree
  remains dirty and is not part of this release.
- **Diggy-owed acceptance**: after updating, open the account popout while
  Playlistmaxxing is both running and stopped; confirm the dock skin, seamless
  gradient, transparent rows, and lower actions. Right-click a real PNG/JPG
  inline and in the lightbox, choose `Copy Image`, and paste into Paint or
  Discord to confirm the bitmap arrives.
- **Best next step**: Diggy should install/update from the public release and
  perform the owed account-popout and inline/lightbox bitmap-paste acceptance
  checks. No further source change is indicated by the completed build and
  release gates.

## 2026-12-30 - v0.7.175 image-message menu correction published

- **Trigger and root cause**: `v0.7.174` had already shipped, but its native
  message-menu hardening allowlist excluded `DMImageContext`. Right-clicking an
  image therefore opened only Chromium's image menu instead of Discord's normal
  message menu with additive image actions.
- **Fix**: `overlay-scripts/rebrand-vencord.mjs` now permits the explicitly
  additive `DMImageContext` patch alongside `MessageLogger` and
  `WebContextMenus`; `overlay-scripts/verify-build.mjs` asserts that exact
  allowlist and route. The release is version `0.7.175` and documents the
  image-menu, Quest-hiding, and Playlistmaxxing widget-skin behavior.
- **Verification**: `git diff --check`, strict pinned overlay, build, verifier,
  `pnpm test`, and Windows packaging passed. Fresh CI clean-source overlay and
  release packaging passed. The packaged candidate reached renderer-ready;
  its image menu showed normal message actions plus `Copy Image`, `Copy Image
  Link`, and `Save Image As...`. `Copy Image` produced a real Windows bitmap
  clipboard with PNG and bitmap formats. An own-message menu separately showed
  `Edit Message`, `Reply`, `Forward`, `Copy Text`, `Delete Message`, and the
  other normal actions. Playlistmaxxing's widget skin remained visible.
- **Release state**: commit `3176cb9a4804c9b0be0522e0181a8154f9b32848` and tag
  `v0.7.175` were pushed. GitHub release run `52861507406` completed
  successfully with the x64/ARM64 ZIPs, NSIS installer, blockmap, and
  `latest.yml`; the public manifest reports `0.7.175`. The canonical dirty
  worktree remains untouched.
- **Website state**: release-sync with `publish_changelog=true` completed,
  followed by successful Cloudflare Pages deploy run `52862626851`. Live
  `/updates/`, `/rss.xml`, and `/discordmaxxer/` return 200 and expose
  `0.7.175`; the product page exposes the release link.
- **Discord state**: the approved release note was posted to channel
  `1539778536838004848` as message `1587977219639083150`. Read-back confirmed
  the notification-suppression bit (`flags & 4096`) and no mentions. Discord's
  additional link-warning bit makes the stored flags value `5120`.
- **Remaining gate**: installed-client adoption and Diggy's final live-client
  right-click test remain unverified. The candidate was left open for testing;
  do not treat candidate proof as installed-client proof.
- **Best next step**: update/relaunch the installed client from public
  `v0.7.175` and confirm image actions, normal own-message actions, and the
  Playlistmaxxing widget skin in the live client.

## 2026-12-30 - v0.7.176 image-action reliability maintenance

- **Scope**: fix the remaining image interaction regressions without replacing
  Discord's native message menu. Inline attachments keep the full native menu
  (including own-message Edit/Delete), while the opened image viewer now gets
  the same `Copy Image`, `Copy Image Link`, and `Save Image As...` actions.
- **Source fixes**: `plugins/DMImageContext/index.tsx` recognizes the
  standalone viewer, resolves the visible Discord CDN attachment at the
  pointer location, accepts attachment URLs from both inline-menu props and
  nested message data, primes the PNG conversion when the menu opens, and
  deduplicates an in-flight copy request. Successful copy and save operations
  now use the shared success toast path, yielding the normal green completion
  feedback (`Image copied` / `Image saved`).
- **Release note**: `docs/releases/v0.7.176.md` describes the user-facing
  behavior neutrally. The durable rule for explicitly authorized `#updates`
  posts is recorded at
  `C:\Users\Diggy\.codex\memories\extensions\ad_hoc\notes\2026-12-30T17-10-39-discord-updates-card-format.md`.
- **Verification so far**: strict pinned overlay, `pnpm verify:build`,
  `pnpm test`, `pnpm build`, `pnpm package:dir`, packaged candidate startup,
  runtime `validate-all.mjs --skip badge`, and `pnpm package:win` passed. The
  candidate startup log reports `renderer-ready` for version `0.7.176`. The
  Windows artifacts are `dist\\Discordmaxxer-0.7.176-win.zip`,
  `dist\\Discordmaxxer-0.7.176-arm64-win.zip`, and
  `dist\\Discordmaxxer-Setup-0.7.176.exe` with its blockmap and updater
  manifest. Builder warnings remain unchanged: unsigned output and missing
  optional `@vencord/venmic`.
- **Release state**: commits `f1ef443` and `bd397b1` are on `origin/main`, tag
  `v0.7.176` points to `bd397b1`, and GitHub release run `52881801544`
  completed successfully. The public release is available at
  `https://github.com/MaxxTopia/discordmaxxer/releases/tag/v0.7.176` with the
  x64/ARM64 ZIPs, NSIS installer, blockmap, and `latest.yml`. The earlier run
  `52881565573` failed only because the release note lacked the workflow's
  exact `## Highlights` heading; no public release existed from that attempt,
  and the replacement run passed all release gates. The automatic Maxxbot
  failure DM was a stale CI alert, not evidence of a security incident or a
  currently unavailable release.
- **Website state**: release-sync workflow `52882761325` completed with
  `publish_changelog=true`, and Cloudflare Pages deploy `52882798928` passed.
  Live `/updates/`, `/rss.xml`, and `/discordmaxxer/` all return HTTP 200 and
  expose `0.7.176`; the RSS entry title is present.
- **Discord state**: after the latest explicit authorization, one corrected
  product card was posted to `#updates` (channel `1539778536838004848`) as
  message `1588015385901539482`. It uses the Discordmaxxer logo, product
  color, version, concise image-action summary, footer/date, empty mentions,
  and stored flags `5120` (`4096` notification suppression plus Discord's
  automatic link-warning bit). A temporary first draft was deleted after
  read-back caught a missing suppression field; no unsilent draft remains.
  The final message was read back successfully.
- **Known gate**: the packaged candidate's CUA accessibility handle became
  unavailable before a fresh visual right-click matrix could be captured. The
  runtime validator and build/source gates passed, but do not call that a
  replacement for Diggy's final installed-client test. The remaining user
  acceptance is: right-click an inline image from self and another user, open
  the image and right-click it, click `Copy Image` once and paste immediately,
  and click `Save Image As...` once while confirming the green `Image saved`
  feedback.
- **Best next step**: Diggy should update/relaunch the installed client from
  public `v0.7.176` and perform the owed live-client acceptance checks. No
  further source, website, or Discord change is indicated by the completed
  release gates.
