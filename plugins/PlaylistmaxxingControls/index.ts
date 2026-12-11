/*
 * Discordmaxxer - Playlistmaxxing account-panel controls
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Renders a small, Spotify-like player above the Discord account panel when
 * Playlistmaxxing is actively broadcasting. The loopback bridge is optional:
 * if it is unavailable this plugin removes its card and does nothing else.
 * Playback commands are only sent through a short-lived, in-memory token and
 * are never faked locally; the web player remains the source of truth.
 */

import { managedStyleRootNode } from "@api/Styles";
import { definePluginSettings } from "@api/Settings";
import { createAndAppendStyle } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";

import { WIDGET_STYLE_PRESETS } from "../_dm-shared/widgetStylePresets";

const BRIDGE_BASE = "http://127.0.0.1:47847/v1/playlistmaxxing";
const NOW_PLAYING_URL = `${BRIDGE_BASE}/now-playing`;
const EVENTS_URL = `${BRIDGE_BASE}/events`;
const CONTROL_SESSION_URL = `${BRIDGE_BASE}/control-session`;
const CONTROL_URL = `${BRIDGE_BASE}/control`;
const ACCOUNT_PANEL_SELECTOR = '[class*="panels_"]';
const SPOTIFY_SLOT_SELECTOR = '[data-dm-spotify-slot="true"]';
const CARD_ID = "dm-playlistmaxxing-controls";
const LOGO_URL = "https://maxxtopia.com/logos/playlistmaxxing.webp";
const DISCORDMAXXER_LOGO_URL = "https://maxxtopia.com/logos/discordmaxxer.png";
const POLL_INTERVAL_MS = 8_000;
const METALLIC_SKIN = "metallic";
// The site sends snapshots frequently and publishes an explicit idle state on
// close. This longer guard covers a brief renderer/network hiccup without
// making a crashed page appear to play forever.
const STALE_AFTER_MS = 150_000;

type Track = {
    title: string;
    artist: string;
    album: string;
    artUrl: string;
    durationMs: number;
    progressMs: number;
    isPlaying: boolean;
};

type Command = "toggle" | "next" | "previous";

let style: HTMLStyleElement | null = null;
let card: HTMLDivElement | null = null;
let observer: MutationObserver | null = null;
let eventSource: EventSource | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let progressTimer: ReturnType<typeof setInterval> | null = null;
let renderRaf = 0;
let renderScheduled = false;
let currentTrack: Track | null = null;
let lastSnapshotAt = 0;
let trackDisplayExpiresAt = 0;
let controlToken = "";
let controlTokenExpiresAt = 0;
let commandBusy = false;
let statusTimer: ReturnType<typeof setTimeout> | null = null;

const settings = definePluginSettings({
    skin: {
        type: OptionType.SELECT,
        description: "Account-panel appearance. Silver Metallic is the borderless default; the other choices reuse the shared DMWidget skins and effects.",
        default: METALLIC_SKIN,
        options: [
            { label: "Silver Metallic (default)", value: METALLIC_SKIN, default: true },
            ...WIDGET_STYLE_PRESETS.map(preset => ({ label: preset.name, value: preset.id }))
        ],
        onChange: () => scheduleRender()
    }
});

const SKIN_OPTIONS = [METALLIC_SKIN, ...WIDGET_STYLE_PRESETS.map(preset => preset.id)];

function skinLabel(value: string): string {
    if (value === METALLIC_SKIN) return "Silver Metallic";
    return WIDGET_STYLE_PRESETS.find(preset => preset.id === value)?.name ?? "Silver Metallic";
}

function nextSkinId(): string {
    const current = String(settings.store.skin ?? METALLIC_SKIN);
    const index = SKIN_OPTIONS.indexOf(current);
    return SKIN_OPTIONS[(index + 1 + SKIN_OPTIONS.length) % SKIN_OPTIONS.length];
}

const PLAYER_CSS = `
    #${CARD_ID} {
        box-sizing: border-box;
        position: relative;
        width: 100%;
        min-width: 0;
        padding: 6px 8px 7px;
        color: var(--text-normal, #f2f3f5);
        background:
            linear-gradient(122deg, rgba(255, 255, 255, .18), transparent 22%, transparent 68%, rgba(255, 255, 255, .1)),
            repeating-linear-gradient(118deg, rgba(255, 255, 255, .035) 0 1px, transparent 1px 7px),
            linear-gradient(135deg, #6d7481 0%, #3a414f 27%, #171d2a 57%, #59616e 100%);
        border: none;
        outline: none;
        border-radius: 8px;
        box-shadow: 0 5px 16px rgba(0, 0, 0, .34), 0 0 14px rgba(167, 185, 219, .16);
        font-family: var(--font-primary, "gg sans", "Noto Sans", sans-serif);
        contain: layout paint;
    }
    #${CARD_ID} .dm-pm-head {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        padding-right: 25px;
    }
    #${CARD_ID} .dm-pm-skin-button {
        position: absolute;
        top: 6px;
        right: 7px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        padding: 0;
        color: #fff;
        background: rgba(11, 16, 29, .56);
        border: 1px solid rgba(255, 255, 255, .2);
        border-radius: 50%;
        cursor: pointer;
        box-shadow: 0 0 8px rgba(196, 118, 255, .28);
        transition: transform .16s ease, filter .16s ease, background .16s ease;
    }
    #${CARD_ID} .dm-pm-skin-button:hover {
        background: rgba(35, 22, 58, .82);
        filter: brightness(1.18);
        transform: scale(1.08);
    }
    #${CARD_ID} .dm-pm-skin-button:focus-visible {
        outline: 2px solid #fff;
        outline-offset: 2px;
    }
    #${CARD_ID} .dm-pm-skin-button img {
        width: 14px;
        height: 14px;
        object-fit: contain;
        border-radius: 50%;
    }
    #${CARD_ID} .dm-pm-skin-button:active {
        transform: scale(.94);
    }
    #${CARD_ID} .dm-pm-art {
        width: 34px;
        height: 34px;
        flex: 0 0 34px;
        object-fit: cover;
        border-radius: 5px;
        background: rgba(0, 0, 0, .28);
        box-shadow: 0 0 0 1px rgba(255, 255, 255, .08);
    }
    #${CARD_ID} .dm-pm-copy {
        min-width: 0;
        flex: 1;
    }
    #${CARD_ID} .dm-pm-label {
        color: #f5d9ff;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: .035em;
        line-height: 12px;
        text-transform: uppercase;
        text-shadow: 0 0 4px rgba(224, 128, 255, .98), 0 0 11px rgba(178, 86, 255, .78);
        animation: dm-pm-label-aura 2.4s ease-in-out infinite;
    }
    #${CARD_ID} .dm-pm-title,
    #${CARD_ID} .dm-pm-artist {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    #${CARD_ID} .dm-pm-title {
        color: var(--header-primary, #fff);
        font-size: 11px;
        font-weight: 700;
        line-height: 15px;
    }
    #${CARD_ID} .dm-pm-artist {
        color: var(--text-muted, #b5bac1);
        font-size: 10px;
        line-height: 13px;
    }
    #${CARD_ID} .dm-pm-progress {
        height: 3px;
        margin: 6px 0 3px;
        overflow: hidden;
        background: rgba(255, 255, 255, .14);
        border-radius: 3px;
    }
    #${CARD_ID} .dm-pm-progress-bar {
        width: 0;
        height: 100%;
        background: linear-gradient(90deg, #e25bff, #7c7dff);
        border-radius: inherit;
        transition: width .25s linear;
    }
    #${CARD_ID} .dm-pm-meta {
        display: flex;
        justify-content: space-between;
        color: var(--text-muted, #949ba4);
        font-size: 9px;
        line-height: 11px;
    }
    #${CARD_ID} .dm-pm-actions {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        margin-top: 5px;
    }
    #${CARD_ID} .dm-pm-action {
        min-width: 42px;
        height: 22px;
        padding: 0 7px;
        color: var(--interactive-normal, #dbdee1);
        background: rgba(255, 255, 255, .09);
        border: 1px solid rgba(255, 255, 255, .12);
        border-radius: 5px;
        cursor: pointer;
        font-size: 10px;
        font-weight: 700;
        line-height: 20px;
    }
    #${CARD_ID} .dm-pm-action[data-command="toggle"] {
        min-width: 58px;
        color: #fff;
        background: linear-gradient(135deg, #8e45ff, #d33bdc);
        border-color: rgba(255, 255, 255, .22);
    }
    #${CARD_ID} .dm-pm-action:hover:not(:disabled) {
        filter: brightness(1.14);
    }
    #${CARD_ID} .dm-pm-action:disabled {
        cursor: default;
        opacity: .52;
    }
    #${CARD_ID} .dm-pm-status {
        min-height: 12px;
        margin-top: 3px;
        color: var(--text-muted, #949ba4);
        font-size: 9px;
        text-align: center;
    }
    #${CARD_ID} .dm-pm-site {
        color: #fff;
        font-weight: 700;
        background: linear-gradient(90deg, #ff7590, #ffd166, #73e6bb, #68cfff, #c89bff, #ff7590);
        background-size: 260% 100%;
        -webkit-background-clip: text;
        background-clip: text;
        -webkit-text-fill-color: transparent;
        animation: dm-pm-site-rainbow 4.8s linear infinite;
    }
    /* When a shared widget skin is selected, DMWidget supplies the full
     * animated skin rules. These low-specificity tokens keep the card
     * recognizable even if DMWidget is disabled independently. */
    #${CARD_ID}[data-dm-widget-skin] {
        background-color: var(--dmw-skin-surface, #101522);
        border: 1px solid color-mix(in srgb, var(--dmw-skin-accent, #7c7dff) 62%, transparent);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--dmw-skin-accent, #7c7dff) 16%, transparent), 0 7px 20px color-mix(in srgb, var(--dmw-skin-accent, #7c7dff) 18%, transparent);
    }
    @keyframes dm-pm-label-aura {
        0%, 100% {
            text-shadow: 0 0 4px rgba(224, 128, 255, .92), 0 0 10px rgba(178, 86, 255, .68);
        }
        50% {
            text-shadow: 0 0 5px rgba(255, 180, 255, 1), 0 0 15px rgba(198, 105, 255, .95), 0 0 22px rgba(116, 140, 255, .46);
        }
    }
    @keyframes dm-pm-site-rainbow {
        from { background-position: 0% 50%; }
        to { background-position: 260% 50%; }
    }
    @media (prefers-reduced-motion: reduce) {
        #${CARD_ID} .dm-pm-label,
        #${CARD_ID} .dm-pm-site {
            animation: none;
        }
    }
`;

function isSafeHttpsUrl(value: unknown): value is string {
    if (typeof value !== "string" || value.length > 2048) return false;
    try {
        return new URL(value).protocol === "https:";
    } catch {
        return false;
    }
}

function normalizeTrack(value: any): Track | null {
    if (!value || typeof value !== "object" || value.t !== "nowplaying" || value.kind !== "track") return null;
    const title = typeof value.title === "string" ? value.title.trim().slice(0, 240) : "";
    if (!title) return null;
    const durationMs = Number.isFinite(value.duration_ms)
        ? Math.max(0, Math.min(28_800_000, Math.round(value.duration_ms)))
        : 0;
    const progressMs = Number.isFinite(value.progress_ms)
        ? Math.max(0, Math.min(durationMs || 28_800_000, Math.round(value.progress_ms)))
        : 0;
    return {
        title,
        artist: typeof value.artist === "string" ? value.artist.trim().slice(0, 180) : "",
        album: typeof value.album === "string" ? value.album.trim().slice(0, 180) : "",
        artUrl: isSafeHttpsUrl(value.art_url) ? value.art_url : LOGO_URL,
        durationMs,
        progressMs,
        isPlaying: value.is_playing === true
    };
}

function formatTime(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
}

function getProgressMs(track: Track): number {
    if (!track.isPlaying) return track.progressMs;
    const elapsed = track.progressMs + Math.max(0, Date.now() - lastSnapshotAt);
    return track.durationMs > 0 ? Math.min(track.durationMs, elapsed) : elapsed;
}

function showStatus(message: string): void {
    if (statusTimer) clearTimeout(statusTimer);
    const status = card?.querySelector<HTMLElement>("[data-dm-pm-status]");
    if (status) status.textContent = message;
    if (message) {
        statusTimer = setTimeout(() => {
            const currentStatus = card?.querySelector<HTMLElement>("[data-dm-pm-status]");
            if (currentStatus) currentStatus.textContent = "";
        }, 2200);
    }
}

function setControlsDisabled(disabled: boolean): void {
    card?.querySelectorAll<HTMLButtonElement>("[data-command]").forEach(button => {
        button.disabled = disabled;
    });
}

function updateProgress(): void {
    if (!card || !currentTrack) return;
    if (Number.isFinite(trackDisplayExpiresAt) && trackDisplayExpiresAt > 0 && Date.now() >= trackDisplayExpiresAt) {
        currentTrack = null;
        trackDisplayExpiresAt = 0;
        card.remove();
        return;
    }
    const progress = getProgressMs(currentTrack);
    const fraction = currentTrack.durationMs > 0 ? Math.min(1, progress / currentTrack.durationMs) : 0;
    const bar = card.querySelector<HTMLElement>("[data-dm-pm-progress-bar]");
    const times = card.querySelector<HTMLElement>("[data-dm-pm-times]");
    if (bar) bar.style.width = `${fraction * 100}%`;
    if (times) times.textContent = `${formatTime(progress)} / ${formatTime(currentTrack.durationMs)}`;
}

function ensureCard(): HTMLDivElement | null {
    if (card?.isConnected) return card;
    const anchor = document.querySelector<HTMLElement>(SPOTIFY_SLOT_SELECTOR);
    const accountPanel =
        (anchor?.closest(ACCOUNT_PANEL_SELECTOR) as HTMLElement | null) ??
        document.querySelector<HTMLElement>(ACCOUNT_PANEL_SELECTOR);
    const parent = anchor?.parentElement ?? accountPanel;
    if (!parent) return null;

    card ??= document.createElement("div");
    card.id = CARD_ID;
    card.setAttribute("data-dm-account-surface", "true");
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", "Playlistmaxxing player");
    card.innerHTML = `
        <button class="dm-pm-skin-button" data-skin-cycle type="button" aria-label="Switch Playlistmaxxing player skin" title="Switch player skin">
            <img src="${DISCORDMAXXER_LOGO_URL}" alt="">
        </button>
        <div class="dm-pm-head">
            <img class="dm-pm-art" data-dm-pm-art alt="Playlistmaxxing album art">
            <div class="dm-pm-copy">
                <div class="dm-pm-label">Listening to Playlistmaxxing</div>
                <div class="dm-pm-title" data-dm-pm-title></div>
                <div class="dm-pm-artist" data-dm-pm-artist></div>
            </div>
        </div>
        <div class="dm-pm-progress"><div class="dm-pm-progress-bar" data-dm-pm-progress-bar></div></div>
        <div class="dm-pm-meta"><span data-dm-pm-times>0:00 / 0:00</span><span class="dm-pm-site">music.maxxtopia.com</span></div>
        <div class="dm-pm-actions">
            <button class="dm-pm-action" data-command="previous" type="button" aria-label="Previous track">Prev</button>
            <button class="dm-pm-action" data-command="toggle" type="button" aria-label="Pause Playlistmaxxing">Pause</button>
            <button class="dm-pm-action" data-command="next" type="button" aria-label="Next track">Next</button>
        </div>
        <div class="dm-pm-status" data-dm-pm-status aria-live="polite"></div>
    `;
    card.querySelectorAll<HTMLButtonElement>("[data-command]").forEach(button => {
        button.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            void sendCommand(button.dataset.command as Command);
        });
    });
    card.querySelector<HTMLButtonElement>("[data-skin-cycle]")?.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const next = nextSkinId();
        settings.store.skin = next;
        showStatus(`Skin: ${skinLabel(next)}`);
        scheduleRender();
    });
    card.querySelector<HTMLImageElement>("[data-dm-pm-art]")?.addEventListener("error", event => {
        const image = event.currentTarget as HTMLImageElement;
        if (image.src !== LOGO_URL) image.src = LOGO_URL;
    });

    const insertionPoint = anchor && anchor.parentElement === parent ? anchor : parent.firstElementChild;
    if (insertionPoint) parent.insertBefore(card, insertionPoint);
    else parent.append(card);
    return card;
}

function applySkin(root: HTMLDivElement): void {
    const selected = String(settings.store.skin ?? METALLIC_SKIN);
    const preset = WIDGET_STYLE_PRESETS.find(item => item.id === selected);
    if (!preset) {
        root.removeAttribute("data-dm-widget-card-root");
        root.removeAttribute("data-dm-widget-skin");
        root.removeAttribute("data-dm-widget-frame");
        root.removeAttribute("data-dm-widget-ornament");
        root.removeAttribute("data-dm-widget-motion");
        root.removeAttribute("data-dm-widget-top-layout");
        root.removeAttribute("data-dm-widget-bottom-layout");
        root.style.removeProperty("--dmw-skin-accent");
        root.style.removeProperty("--dmw-skin-secondary");
        root.style.removeProperty("--dmw-skin-surface");
        return;
    }

    // These are the same markers DMWidget uses for its own card roots. The
    // shared renderer can therefore style this account-panel card without a
    // second copy of every skin's gradients, ornaments, and motion effects.
    root.dataset.dmWidgetCardRoot = "true";
    root.dataset.dmWidgetSkin = preset.id;
    root.dataset.dmWidgetFrame = preset.frame;
    root.dataset.dmWidgetOrnament = preset.ornament;
    root.dataset.dmWidgetMotion = preset.motion;
    root.dataset.dmWidgetTopLayout = preset.topLayout;
    root.dataset.dmWidgetBottomLayout = preset.bottomLayout;
    root.style.setProperty("--dmw-skin-accent", preset.accent);
    root.style.setProperty("--dmw-skin-secondary", preset.secondary);
    root.style.setProperty("--dmw-skin-surface", preset.surface);
}

function render(): void {
    const track = currentTrack;
    if (
        !track ||
        (Number.isFinite(trackDisplayExpiresAt) && trackDisplayExpiresAt > 0 && Date.now() >= trackDisplayExpiresAt)
    ) {
        if (track) currentTrack = null;
        trackDisplayExpiresAt = 0;
        card?.remove();
        return;
    }
    const root = ensureCard();
    if (!root) return;
    applySkin(root);
    const title = root.querySelector<HTMLElement>("[data-dm-pm-title]");
    const artist = root.querySelector<HTMLElement>("[data-dm-pm-artist]");
    const art = root.querySelector<HTMLImageElement>("[data-dm-pm-art]");
    const toggle = root.querySelector<HTMLButtonElement>('[data-command="toggle"]');
    const skinButton = root.querySelector<HTMLButtonElement>("[data-skin-cycle]");
    if (title) title.textContent = track.title;
    if (artist) artist.textContent = track.artist || track.album || "Playlistmaxxing";
    if (art && art.src !== track.artUrl) art.src = track.artUrl;
    if (toggle) {
        toggle.textContent = track.isPlaying ? "Pause" : "Play";
        toggle.setAttribute("aria-label", track.isPlaying ? "Pause Playlistmaxxing" : "Play Playlistmaxxing");
    }
    if (skinButton) {
        const selected = String(settings.store.skin ?? METALLIC_SKIN);
        const next = SKIN_OPTIONS[(SKIN_OPTIONS.indexOf(selected) + 1 + SKIN_OPTIONS.length) % SKIN_OPTIONS.length];
        skinButton.title = `Switch player skin (next: ${skinLabel(next)})`;
        skinButton.setAttribute("aria-label", `Switch player skin (next: ${skinLabel(next)})`);
    }
    root.dataset.state = track.isPlaying ? "playing" : "paused";
    setControlsDisabled(commandBusy);
    updateProgress();
}

function scheduleRender(): void {
    if (renderScheduled) return;
    renderScheduled = true;
    renderRaf = requestAnimationFrame(() => {
        renderScheduled = false;
        renderRaf = 0;
        render();
    });
}

function applySnapshot(value: any): void {
    if (!value || value.t !== "nowplaying") return;
    const receivedAt = Date.now();
    const nextTrack = value.kind === "idle" ? null : normalizeTrack(value);
    currentTrack = nextTrack;
    lastSnapshotAt = receivedAt;
    if (!nextTrack) {
        trackDisplayExpiresAt = 0;
    } else if (!nextTrack.isPlaying) {
        // An explicit paused snapshot stays visible until the site sends idle.
        trackDisplayExpiresAt = Number.POSITIVE_INFINITY;
    } else if (nextTrack.durationMs > 0) {
        // If a transient fetch/SSE gap occurs, keep the card through the
        // advertised end of the song instead of dropping it mid-track.
        const remainingMs = Math.max(0, nextTrack.durationMs - nextTrack.progressMs);
        trackDisplayExpiresAt = receivedAt + Math.max(STALE_AFTER_MS, remainingMs + STALE_AFTER_MS);
    } else {
        trackDisplayExpiresAt = receivedAt + STALE_AFTER_MS;
    }
    scheduleRender();
}

async function syncSnapshot(): Promise<void> {
    try {
        const response = await fetch(NOW_PLAYING_URL, { cache: "no-store" });
        if (!response.ok) throw new Error(`snapshot ${response.status}`);
        applySnapshot(await response.json());
    } catch {
        // A temporary bridge/network failure must not blank a song that is
        // still inside its known playback window. The progress timer clears
        // only after the end-aware display deadline above.
    }
}

async function getControlToken(force = false): Promise<string> {
    if (!force && controlToken && controlTokenExpiresAt > Date.now() + 30_000) return controlToken;
    const response = await fetch(CONTROL_SESSION_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) throw new Error(`control session ${response.status}`);
    const value = await response.json();
    if (typeof value?.token !== "string" || !/^[a-f0-9]{48}$/.test(value.token))
        throw new Error("invalid control session");
    controlToken = value.token;
    controlTokenExpiresAt = typeof value.expires_at === "number" ? value.expires_at : Date.now() + 60 * 60 * 1000;
    return controlToken;
}

async function sendCommand(command: Command): Promise<void> {
    if (!currentTrack || commandBusy) return;
    commandBusy = true;
    setControlsDisabled(true);
    try {
        let token = await getControlToken();
        let response = await fetch(CONTROL_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Playlistmaxxing-Control-Token": token },
            body: JSON.stringify({ command }),
            cache: "no-store"
        });
        if (response.status === 401) {
            token = await getControlToken(true);
            response = await fetch(CONTROL_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Playlistmaxxing-Control-Token": token },
                body: JSON.stringify({ command }),
                cache: "no-store"
            });
        }
        if (!response.ok) throw new Error(`control ${response.status}`);
        const result = await response.json();
        if (result?.delivered === 0) showStatus("Open Playlistmaxxing to control playback");
    } catch {
        showStatus("Playback controls unavailable");
    } finally {
        commandBusy = false;
        render();
    }
}

function connectEvents(): void {
    eventSource?.close();
    try {
        eventSource = new EventSource(`${EVENTS_URL}?consumer=discordmaxxer`);
        eventSource.onmessage = event => {
            try {
                applySnapshot(JSON.parse(event.data));
            } catch {
                /* Ignore malformed bridge events. */
            }
        };
    } catch {
        eventSource = null;
    }
}

function startObserver(): void {
    if (!document.body || observer) return;
    observer = new MutationObserver(() => {
        if (currentTrack && !card?.isConnected) scheduleRender();
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

function stopObserver(): void {
    observer?.disconnect();
    observer = null;
    if (renderRaf) cancelAnimationFrame(renderRaf);
    renderRaf = 0;
    renderScheduled = false;
}

export default definePlugin({
    name: "PlaylistmaxxingControls",
    description:
        "Adds a Spotify-like Playlistmaxxing player and fail-closed playback controls above the Discord account panel.",
    authors: [{ name: "Diggy", id: 0n }],
    enabledByDefault: true,
    settings,

    start() {
        style = createAndAppendStyle("dm-playlistmaxxing-controls", managedStyleRootNode);
        style.textContent = PLAYER_CSS;
        startObserver();
        connectEvents();
        void syncSnapshot();
        pollTimer = setInterval(() => void syncSnapshot(), POLL_INTERVAL_MS);
        progressTimer = setInterval(updateProgress, 1_000);
    },

    stop() {
        if (pollTimer) clearInterval(pollTimer);
        if (progressTimer) clearInterval(progressTimer);
        pollTimer = null;
        progressTimer = null;
        eventSource?.close();
        eventSource = null;
        stopObserver();
        if (statusTimer) clearTimeout(statusTimer);
        statusTimer = null;
        controlToken = "";
        controlTokenExpiresAt = 0;
        currentTrack = null;
        lastSnapshotAt = 0;
        trackDisplayExpiresAt = 0;
        card?.remove();
        card = null;
        style?.remove();
        style = null;
    }
});
