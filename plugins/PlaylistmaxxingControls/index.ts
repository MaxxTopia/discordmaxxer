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
import definePlugin, { OptionType, PluginNative } from "@utils/types";

import { WIDGET_STYLE_PRESETS, type WidgetStylePreset } from "../_dm-shared/widgetStylePresets";

const BRIDGE_BASE = "http://127.0.0.1:47847/v1/playlistmaxxing";
const NOW_PLAYING_URL = `${BRIDGE_BASE}/now-playing`;
const EVENTS_URL = `${BRIDGE_BASE}/events`;
const CONTROL_SESSION_URL = `${BRIDGE_BASE}/control-session`;
const CONTROL_URL = `${BRIDGE_BASE}/control`;
const ACCOUNT_PANEL_SELECTOR = '[class*="panels_"]';
const SPOTIFY_SLOT_SELECTOR = '[data-dm-spotify-slot="true"]';
const CARD_ID = "dm-playlistmaxxing-controls";
const POLL_INTERVAL_MS = 4_000;
const PROGRESS_INTERVAL_MS = 250;
const METALLIC_SKIN = "metallic";
const SPECTRUM_BEAT_MS = 260;
const SPECTRUM_SHAPE = [0.34, 0.58, 0.82, 0.48, 0.72, 0.42, 0.9, 0.56, 0.38, 0.68];
// The site sends snapshots frequently and publishes an explicit idle state on
// close. This longer guard covers a brief renderer/network hiccup without
// making a crashed page appear to play forever.
const STALE_AFTER_MS = 150_000;

const Native = VencordNative.pluginHelpers.DMWidget as PluginNative<typeof import("../DMWidget/native")>;

type Track = {
    title: string;
    artist: string;
    album: string;
    artUrl: string;
    durationMs: number;
    progressMs: number;
    isPlaying: boolean;
    volume: number;
};

type Command = "toggle" | "next" | "previous";
type ControlPayload = { command: Command } | { command: "volume"; volume: number };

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
let latestSnapshotRevision = -1;
let latestSnapshotInstance = "";
let hasVersionedSnapshotStream = false;
let controlToken = "";
let controlTokenExpiresAt = 0;
let commandBusy = false;
let volumeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingVolume: number | null = null;
let inFlightVolume: number | null = null;
let volumeRequest: Promise<void> | null = null;
let volumeInputActive = false;
let statusTimer: ReturnType<typeof setTimeout> | null = null;
let skinMenuDocumentHandler: ((event: MouseEvent) => void) | null = null;
let skinMenuKeyHandler: ((event: KeyboardEvent) => void) | null = null;
let artLoadGeneration = 0;
let localSkinSelection: string | null = null;

// These two styles are intentionally local to the Playlistmaxxing player. The
// shared DMWidget renderer does not know their IDs, so publishing them there
// would make the generic widget scanner strip or reinterpret their markers.
const PLAYLIST_CUSTOM_SKINS: WidgetStylePreset[] = [
    {
        id: "rainbowFlow",
        name: "Rainbow Flow",
        mood: "Chill / liquid",
        glyph: "◌",
        family: "cosmic",
        blurb: "orbiting rainbow liquid blobs",
        accent: "#ff7bd9",
        secondary: "#71eaff",
        surface: "#0b1120",
        topLayout: "contained",
        bottomLayout: "progress",
        motion: "aurora",
        frame: "glass",
        ornament: "orbit"
    },
    {
        id: "spectrumPulse",
        name: "Phantom Veil",
        mood: "Blackout / spectral",
        glyph: "◒",
        family: "retro",
        blurb: "black glass with a cold ghost glow",
        accent: "#d8f4ff",
        secondary: "#7ea8c7",
        surface: "#05070d",
        topLayout: "contained",
        bottomLayout: "progress",
        motion: "pursuit",
        frame: "horizon",
        ornament: "prism"
    }
];

const ALL_SKIN_PRESETS = [...WIDGET_STYLE_PRESETS, ...PLAYLIST_CUSTOM_SKINS];
const SKIN_OPTIONS = [METALLIC_SKIN, ...ALL_SKIN_PRESETS.map(preset => preset.id)];

const artDataCache = new Map<string, string>();
const artDataPending = new Map<string, Promise<string | null>>();

const settings = definePluginSettings({
    skin: {
        type: OptionType.SELECT,
        description: "Account-panel appearance. Silver Metallic is the borderless default; the list also includes two Playlistmaxxing-only animated skins.",
        default: METALLIC_SKIN,
        options: [
            { label: "Silver Metallic (default)", value: METALLIC_SKIN, default: true },
            ...ALL_SKIN_PRESETS.map(preset => ({ label: preset.name, value: preset.id }))
        ],
        onChange: () => scheduleRender()
    }
});

function playlistSkinPreset(value: string): WidgetStylePreset | undefined {
    return ALL_SKIN_PRESETS.find(preset => preset.id === value);
}

function sharedSkinPreset(value: string): WidgetStylePreset | undefined {
    return WIDGET_STYLE_PRESETS.find(preset => preset.id === value);
}

function skinLabel(value: string): string {
    if (value === METALLIC_SKIN) return "Silver Metallic";
    return playlistSkinPreset(value)?.name ?? "Silver Metallic";
}

function selectedSkinId(): string {
    if (localSkinSelection && SKIN_OPTIONS.includes(localSkinSelection)) return localSkinSelection;
    const selected = String(settings.store.skin ?? METALLIC_SKIN);
    return SKIN_OPTIONS.includes(selected) ? selected : METALLIC_SKIN;
}

function skinGlyph(value: string): string {
    if (value === METALLIC_SKIN) return "✦";
    return playlistSkinPreset(value)?.glyph ?? "✦";
}

function skinAccent(value: string): string {
    if (value === METALLIC_SKIN) return "#d8e2f2";
    return playlistSkinPreset(value)?.accent ?? "#c89bff";
}

function selectSkin(value: string): void {
    if (!SKIN_OPTIONS.includes(value)) return;
    // Keep a local optimistic selection so the button changes immediately even
    // if Vencord persists the setting on a later tick.
    localSkinSelection = value;
    settings.store.skin = value;
}

function setSkinMenuOpen(open: boolean): void {
    const menu = card?.querySelector<HTMLElement>("[data-dm-pm-skin-menu]");
    const button = card?.querySelector<HTMLButtonElement>("[data-skin-cycle]");
    if (!menu || !button) return;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
}

function cycleSkin(): void {
    const selected = selectedSkinId();
    const index = SKIN_OPTIONS.indexOf(selected);
    const next = SKIN_OPTIONS[(index + 1) % SKIN_OPTIONS.length] ?? METALLIC_SKIN;
    selectSkin(next);
    setSkinMenuOpen(false);
    showStatus(`Skin: ${skinLabel(next)}`);
    scheduleRender();
}

function renderSkinMenu(root: HTMLDivElement): void {
    const menu = root.querySelector<HTMLElement>("[data-dm-pm-skin-menu]");
    if (!menu) return;
    const open = menu.hidden !== true;
    const selected = selectedSkinId();
    menu.replaceChildren();
    for (const id of SKIN_OPTIONS) {
        const preset = playlistSkinPreset(id);
        const option = document.createElement("button");
        option.type = "button";
        option.className = "dm-pm-skin-option";
        option.dataset.skinId = id;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", String(id === selected));

        const swatch = document.createElement("span");
        swatch.className = "dm-pm-skin-swatch";
        swatch.textContent = skinGlyph(id);
        swatch.style.setProperty("--dm-pm-option-accent", skinAccent(id));

        const copy = document.createElement("span");
        copy.className = "dm-pm-skin-option-copy";
        const name = document.createElement("span");
        name.className = "dm-pm-skin-option-name";
        name.textContent = skinLabel(id);
        const detail = document.createElement("span");
        detail.className = "dm-pm-skin-option-detail";
        detail.textContent = id === METALLIC_SKIN ? "Borderless metallic" : (preset?.mood ?? "Playlistmaxxing skin");
        copy.append(name, detail);

        const check = document.createElement("span");
        check.className = "dm-pm-skin-check";
        check.textContent = id === selected ? "✓" : "";
        option.append(swatch, copy, check);
        option.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            selectSkin(id);
            setSkinMenuOpen(false);
            showStatus(`Skin: ${skinLabel(id)}`);
            scheduleRender();
        });
        menu.append(option);
    }
    menu.hidden = !open;
}

function trimArtCache(): void {
    while (artDataCache.size > 24) {
        const oldest = artDataCache.keys().next().value;
        if (typeof oldest !== "string") break;
        artDataCache.delete(oldest);
    }
}

async function resolveArtSource(url: string): Promise<string | null> {
    if (!isSafeHttpsUrl(url)) return null;
    const cached = artDataCache.get(url);
    if (cached) return cached;
    const pending = artDataPending.get(url);
    if (pending) return pending;

    const request = (async () => {
        try {
            const result = await Native.fetchImageData(url);
            if (!("error" in result) && result.dataBase64 && /^image\//i.test(result.contentType || "")) {
                const resolved = `data:${result.contentType};base64,${result.dataBase64}`;
                artDataCache.set(url, resolved);
                trimArtCache();
                return resolved;
            }
        } catch {
            /* The direct image path below is still a valid fallback. */
        }
        return url;
    })().finally(() => {
        artDataPending.delete(url);
    });
    artDataPending.set(url, request);
    return request;
}

function showArtworkFallback(root: HTMLDivElement): void {
    const image = root.querySelector<HTMLImageElement>("[data-dm-pm-art]");
    const fallback = root.querySelector<HTMLElement>("[data-dm-pm-art-fallback]");
    if (image) {
        image.hidden = true;
        image.removeAttribute("src");
    }
    if (fallback) fallback.hidden = false;
}

function updateArtwork(root: HTMLDivElement, track: Track): void {
    const image = root.querySelector<HTMLImageElement>("[data-dm-pm-art]");
    const fallback = root.querySelector<HTMLElement>("[data-dm-pm-art-fallback]");
    if (!image || !fallback) return;

    const url = track.artUrl;
    if (image.dataset.dmPmArtUrl === url) return;
    image.dataset.dmPmArtUrl = url;
    artLoadGeneration += 1;
    const generation = artLoadGeneration;
    showArtworkFallback(root);
    if (!url) return;

    void resolveArtSource(url).then(source => {
        if (
            !source ||
            generation !== artLoadGeneration ||
            !root.isConnected ||
            currentTrack?.artUrl !== url ||
            image.dataset.dmPmArtUrl !== url
        )
            return;
        image.src = source;
    }).catch(() => {
        if (generation === artLoadGeneration && image.dataset.dmPmArtUrl === url) showArtworkFallback(root);
    });
}

const PLAYER_CSS = `
    #${CARD_ID} {
        box-sizing: border-box;
        position: relative;
        width: 100%;
        max-width: none;
        flex: 1 1 auto;
        margin-inline: 0;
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
        contain: layout;
        isolation: isolate;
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
        width: 23px;
        height: 23px;
        padding: 0;
        color: #fff;
        background: rgba(11, 16, 29, .56);
        border: 1px solid rgba(255, 255, 255, .2);
        border-radius: 50%;
        cursor: pointer;
        pointer-events: auto;
        z-index: 10;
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
    #${CARD_ID} .dm-pm-skin-mark {
        display: grid;
        place-items: center;
        width: 17px;
        height: 17px;
        color: #f7fbff;
        background: radial-gradient(circle at 35% 28%, #fff 0 8%, #c8d7eb 22%, #71809a 58%, #222b3c 100%);
        border: 1px solid rgba(255, 255, 255, .66);
        border-radius: 50%;
        box-shadow: 0 0 7px rgba(211, 225, 255, .62), inset 0 0 4px rgba(11, 16, 29, .76);
        font-size: 11px;
        font-weight: 900;
        line-height: 17px;
        text-shadow: 0 1px 2px rgba(0, 0, 0, .72);
    }
    #${CARD_ID} .dm-pm-skin-menu {
        position: absolute;
        z-index: 30;
        top: 32px;
        right: 6px;
        display: grid;
        width: 230px;
        max-height: 250px;
        gap: 2px;
        overflow-y: auto;
        padding: 5px;
        background: linear-gradient(145deg, rgba(24, 29, 43, .98), rgba(10, 14, 25, .98));
        border: 1px solid rgba(214, 226, 247, .34);
        border-radius: 10px;
        box-shadow: 0 12px 28px rgba(0, 0, 0, .58), 0 0 18px rgba(175, 126, 255, .24);
        backdrop-filter: blur(12px);
    }
    #${CARD_ID} .dm-pm-skin-menu[hidden] {
        display: none;
    }
    #${CARD_ID} .dm-pm-skin-option {
        display: grid;
        grid-template-columns: 24px minmax(0, 1fr) auto;
        align-items: center;
        gap: 7px;
        width: 100%;
        min-height: 34px;
        padding: 4px 6px;
        color: var(--text-normal, #f2f3f5);
        background: transparent;
        border: 1px solid transparent;
        border-radius: 7px;
        cursor: pointer;
        text-align: left;
    }
    #${CARD_ID} .dm-pm-skin-option:hover,
    #${CARD_ID} .dm-pm-skin-option[aria-selected="true"] {
        background: color-mix(in srgb, var(--dm-pm-option-accent, #c89bff) 17%, rgba(255, 255, 255, .06));
        border-color: color-mix(in srgb, var(--dm-pm-option-accent, #c89bff) 54%, transparent);
    }
    #${CARD_ID} .dm-pm-skin-swatch {
        display: grid;
        place-items: center;
        width: 22px;
        height: 22px;
        color: var(--dm-pm-option-accent, #c89bff);
        background: radial-gradient(circle, #fff 0 10%, var(--dm-pm-option-accent, #c89bff) 11% 42%, rgba(255, 255, 255, .08) 43% 100%);
        border: 1px solid color-mix(in srgb, var(--dm-pm-option-accent, #c89bff) 72%, transparent);
        border-radius: 50%;
        box-shadow: 0 0 8px color-mix(in srgb, var(--dm-pm-option-accent, #c89bff) 45%, transparent);
        font-size: 12px;
        font-weight: 900;
    }
    #${CARD_ID} .dm-pm-skin-option-copy {
        display: grid;
        min-width: 0;
        gap: 1px;
    }
    #${CARD_ID} .dm-pm-skin-option-name,
    #${CARD_ID} .dm-pm-skin-option-detail {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    #${CARD_ID} .dm-pm-skin-option-name {
        color: #fff;
        font-size: 10px;
        font-weight: 700;
    }
    #${CARD_ID} .dm-pm-skin-option-detail {
        color: var(--text-muted, #b5bac1);
        font-size: 8px;
    }
    #${CARD_ID} .dm-pm-skin-check {
        width: 14px;
        color: #9fffd0;
        font-size: 13px;
        font-weight: 900;
        text-align: center;
    }
    #${CARD_ID}[data-dm-widget-skin] {
        overflow: visible !important;
    }
    #${CARD_ID} .dm-pm-art-frame {
        position: relative;
        width: 34px;
        height: 34px;
        flex: 0 0 34px;
        overflow: hidden;
        background: radial-gradient(circle at 30% 24%, #fff 0 6%, #ad8cff 7% 18%, #2b194b 52%, #090c16 100%);
        border-radius: 5px;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, .1), 0 0 10px rgba(169, 112, 255, .24);
    }
    #${CARD_ID} .dm-pm-art[hidden] {
        display: none;
    }
    #${CARD_ID} .dm-pm-art-fallback {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        color: #fff;
        background: radial-gradient(circle at 35% 25%, rgba(255, 255, 255, .9) 0 6%, #b19cff 7% 18%, #3e236d 45%, #101526 100%);
        font-size: 17px;
        font-weight: 900;
        text-shadow: 0 1px 3px rgba(0, 0, 0, .8), 0 0 7px rgba(220, 185, 255, .95);
    }
    #${CARD_ID} .dm-pm-art-fallback[hidden] {
        display: none;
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
        align-items: flex-start;
        justify-content: space-between;
        color: var(--text-muted, #949ba4);
        font-size: 9px;
        line-height: 11px;
    }
    #${CARD_ID} .dm-pm-meta-left {
        display: flex;
        flex: 0 0 auto;
        min-width: 0;
        flex-direction: column;
        align-items: flex-start;
    }
    #${CARD_ID} .dm-pm-volume {
        display: flex;
        align-items: center;
        width: 82px;
        min-width: 82px;
        margin-top: 2px;
        line-height: 10px;
    }
    #${CARD_ID} .dm-pm-volume-label {
        display: none;
    }
    #${CARD_ID} .dm-pm-volume input[type="range"] {
        appearance: none;
        -webkit-appearance: none;
        display: block;
        width: 82px;
        min-width: 82px;
        max-width: 82px;
        flex: 0 0 82px;
        height: 10px;
        margin: 0;
        padding: 0;
        background: transparent;
        accent-color: var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff));
        cursor: pointer;
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 999px;
        background: linear-gradient(90deg,
            var(--dm-pm-skin-secondary, var(--dmw-skin-secondary, #7c7dff)) 0 var(--dm-pm-volume-progress, 100%),
            rgba(255, 255, 255, .16) var(--dm-pm-volume-progress, 100%) 100%);
        box-shadow: inset 0 1px rgba(255, 255, 255, .14),
            0 0 7px color-mix(in srgb, var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 35%, transparent);
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 10px;
        height: 10px;
        margin-top: -3px;
        border: 1px solid rgba(255, 255, 255, .76);
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fff 0 12%,
            var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 36%,
            var(--dm-pm-skin-secondary, var(--dmw-skin-secondary, #7c7dff)) 100%);
        box-shadow: 0 0 7px color-mix(in srgb,
            var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 65%, transparent);
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]::-moz-range-track {
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, .16);
        box-shadow: inset 0 1px rgba(255, 255, 255, .14),
            0 0 7px color-mix(in srgb, var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 35%, transparent);
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]::-moz-range-progress {
        height: 4px;
        border-radius: 999px;
        background: var(--dm-pm-skin-secondary, var(--dmw-skin-secondary, #7c7dff));
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]::-moz-range-thumb {
        width: 10px;
        height: 10px;
        border: 1px solid rgba(255, 255, 255, .76);
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fff 0 12%,
            var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 36%,
            var(--dm-pm-skin-secondary, var(--dmw-skin-secondary, #7c7dff)) 100%);
        box-shadow: 0 0 7px color-mix(in srgb,
            var(--dm-pm-skin-accent, var(--dmw-skin-accent, #c56cff)) 65%, transparent);
    }
    #${CARD_ID} .dm-pm-volume input[type="range"]:disabled {
        cursor: default;
        opacity: .55;
    }
    #${CARD_ID} .dm-pm-volume-value {
        display: none;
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
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"] {
        isolation: isolate;
        overflow: hidden;
        background:
            radial-gradient(ellipse at 15% 0%, rgba(255, 118, 201, .22), transparent 45%),
            radial-gradient(ellipse at 100% 100%, rgba(91, 221, 255, .16), transparent 48%),
            linear-gradient(145deg, #171126 0%, #11152a 52%, #20142c 100%);
        border: 1px solid rgba(245, 213, 255, .4);
        box-shadow: 0 7px 22px rgba(0, 0, 0, .42), 0 0 24px rgba(228, 104, 255, .22);
    }
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::before,
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::after,
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::before,
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::after {
        content: "";
        position: absolute;
        pointer-events: none;
        border-radius: inherit;
    }
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::before {
        inset: -26% -18%;
        z-index: 0;
        background:
            radial-gradient(ellipse 29% 70% at 13% 82%, rgba(255, 75, 171, .98) 0 18%, rgba(255, 75, 171, .72) 34%, rgba(255, 75, 171, .18) 58%, transparent 76%),
            radial-gradient(ellipse 28% 72% at 42% 12%, rgba(255, 210, 103, .98) 0 18%, rgba(255, 210, 103, .72) 34%, rgba(255, 210, 103, .18) 58%, transparent 76%),
            radial-gradient(ellipse 30% 74% at 77% 78%, rgba(75, 239, 213, .98) 0 18%, rgba(75, 239, 213, .72) 34%, rgba(75, 239, 213, .18) 58%, transparent 76%),
            radial-gradient(ellipse 28% 70% at 101% 20%, rgba(137, 124, 255, .98) 0 18%, rgba(137, 124, 255, .72) 34%, rgba(137, 124, 255, .18) 58%, transparent 76%);
        background-size: 100% 100%;
        background-position: 0 0;
        filter: blur(10px) saturate(1.28);
        opacity: .94;
        mix-blend-mode: screen;
        transform-origin: 50% 50%;
        will-change: transform;
        animation: dm-pm-lava-orbit 22s linear infinite;
    }
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::after {
        inset: 0;
        z-index: 0;
        background:
            linear-gradient(112deg, transparent 14%, rgba(255, 255, 255, .12) 40%, transparent 57%),
            radial-gradient(ellipse at 58% -38%, rgba(255, 255, 255, .2), transparent 46%),
            linear-gradient(180deg, rgba(255, 255, 255, .06), transparent 42%, rgba(6, 8, 22, .28));
        background-size: 220% 100%, 100% 100%, 100% 100%;
        opacity: .62;
        animation: dm-pm-lava-gloss 7.5s ease-in-out infinite;
    }
    #${CARD_ID}[data-dm-pm-skin="rainbowFlow"] > :not(.dm-pm-skin-button):not(.dm-pm-skin-menu):not(.dm-pm-spectrum),
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] > :not(.dm-pm-skin-button):not(.dm-pm-skin-menu):not(.dm-pm-spectrum) {
        position: relative;
        z-index: 1;
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] {
        isolation: isolate;
        overflow: hidden;
        background:
            radial-gradient(ellipse at 96% 0%, rgba(174, 228, 255, .08), transparent 30%),
            radial-gradient(ellipse at 0% 100%, rgba(72, 133, 177, .1), transparent 38%),
            linear-gradient(135deg, #010204 0%, #080b11 48%, #020306 100%);
        border: 1px solid rgba(206, 234, 248, .24);
        box-shadow:
            inset 0 1px rgba(255, 255, 255, .08),
            0 8px 24px rgba(0, 0, 0, .62),
            0 0 20px rgba(109, 202, 238, .1);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::before {
        inset: 0;
        z-index: 0;
        background:
            linear-gradient(112deg, transparent 18%, rgba(232, 250, 255, .1) 46%, transparent 64%),
            radial-gradient(ellipse at 78% -35%, rgba(211, 242, 255, .12), transparent 47%),
            linear-gradient(180deg, rgba(255, 255, 255, .035), transparent 42%, rgba(0, 0, 0, .26));
        background-size: 230% 100%, 100% 100%, 100% 100%;
        opacity: .7;
        animation: dm-pm-phantom-sheen 8.5s ease-in-out infinite;
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::after {
        inset: -24% -12%;
        z-index: 0;
        background:
            radial-gradient(ellipse 18% 76% at 13% 72%, rgba(150, 224, 255, .2), transparent 63%),
            radial-gradient(ellipse 20% 82% at 88% 28%, rgba(116, 155, 198, .16), transparent 65%),
            linear-gradient(90deg, transparent 0 44%, rgba(230, 250, 255, .07) 50%, transparent 57%);
        filter: blur(10px);
        opacity: .72;
        mix-blend-mode: screen;
        transform-origin: 50% 50%;
        animation: dm-pm-phantom-ghost 12s ease-in-out infinite;
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-skin-button {
        background: radial-gradient(circle at 35% 28%, #f4fbff 0 7%, #9aafbd 8% 20%, #18222b 39% 69%, #010204 70% 100%);
        border-color: rgba(224, 247, 255, .58);
        box-shadow: 0 0 9px rgba(179, 232, 255, .42), inset 0 0 5px rgba(0, 0, 0, .76);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-skin-mark {
        color: #e9fbff;
        background: radial-gradient(circle at 34% 25%, #fff 0 8%, #bdd5e2 20%, #384956 53%, #05070b 100%);
        border-color: rgba(235, 252, 255, .78);
        box-shadow: 0 0 8px rgba(185, 237, 255, .66), inset 0 0 4px rgba(0, 0, 0, .86);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-label {
        color: #e9f8ff;
        text-shadow: 0 0 4px rgba(220, 247, 255, .82), 0 0 12px rgba(106, 201, 237, .5);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-progress {
        background: rgba(255, 255, 255, .1);
        box-shadow: inset 0 1px rgba(255, 255, 255, .08);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-progress-bar {
        background: linear-gradient(90deg, #6ba9c6, #eafaff 52%, #7ac6eb);
        box-shadow: 0 0 7px rgba(170, 232, 255, .5);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-action {
        color: #dceefa;
        background: linear-gradient(180deg, rgba(43, 55, 65, .8), rgba(8, 11, 15, .92));
        border-color: rgba(209, 238, 250, .2);
        box-shadow: inset 0 1px rgba(255, 255, 255, .08);
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-action[data-command="toggle"] {
        color: #020405;
        background: linear-gradient(180deg, #effcff, #9bc5d6 54%, #5f7e8e);
        border-color: rgba(242, 253, 255, .86);
        box-shadow: 0 0 10px rgba(185, 234, 255, .26), inset 0 1px rgba(255, 255, 255, .7);
    }
    #${CARD_ID} .dm-pm-spectrum {
        position: absolute;
        right: 9px;
        bottom: 30px;
        z-index: 2;
        display: flex;
        align-items: end;
        justify-content: end;
        gap: 2px;
        width: 52px;
        height: 22px;
        padding: 2px 4px 3px;
        pointer-events: none;
        opacity: .78;
        visibility: hidden;
        border: 0;
        background: transparent;
        box-shadow: none;
    }
    #${CARD_ID}[data-dm-pm-skin="spectrumPulse"] .dm-pm-spectrum {
        visibility: visible;
    }
    #${CARD_ID} .dm-pm-spectrum span {
        position: relative;
        z-index: 1;
        width: 4px;
        height: var(--dm-pm-eq-height, 42%);
        min-height: 3px;
        background: linear-gradient(180deg, #fff, #dff8ff 38%, #81c4e2 78%, #38566a);
        border-radius: 2px 2px 0 0;
        box-shadow: 0 0 6px rgba(175, 232, 255, .58);
        transform-origin: bottom;
        transition: height 220ms ease-out, filter 220ms ease-out;
        animation: dm-pm-eq-pulse 780ms ease-in-out infinite alternate;
        animation-delay: var(--dm-pm-eq-delay, 0ms);
    }
    #${CARD_ID}[data-state="paused"] .dm-pm-spectrum span {
        animation-play-state: paused;
        opacity: .45;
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
    @keyframes dm-pm-lava-orbit {
        from { transform: rotate(0deg) scale(1.12); }
        25% { transform: rotate(90deg) scale(1.18); }
        50% { transform: rotate(180deg) scale(1.12); }
        75% { transform: rotate(270deg) scale(1.18); }
        to { transform: rotate(360deg) scale(1.12); }
    }
    @keyframes dm-pm-lava-gloss {
        from { background-position: 0% 50%, 0 0, 0 0; opacity: .42; }
        50% { background-position: 100% 50%, 0 0, 0 0; opacity: .72; }
        to { background-position: 0% 50%, 0 0, 0 0; opacity: .42; }
    }
    @keyframes dm-pm-phantom-sheen {
        from { background-position: 0% 50%, 0 0, 0 0; opacity: .38; }
        50% { background-position: 100% 50%, 0 0, 0 0; opacity: .72; }
        to { background-position: 0% 50%, 0 0, 0 0; opacity: .38; }
    }
    @keyframes dm-pm-phantom-ghost {
        0%, 100% { transform: translate3d(-2%, 1%, 0) rotate(-1deg) scale(1); opacity: .42; }
        50% { transform: translate3d(2%, -2%, 0) rotate(1deg) scale(1.04); opacity: .78; }
    }
    @keyframes dm-pm-eq-pulse {
        from { transform: scaleY(.58); filter: brightness(.88); }
        to { transform: scaleY(1); filter: brightness(1.22); }
    }
    @media (prefers-reduced-motion: reduce) {
        #${CARD_ID} .dm-pm-label,
        #${CARD_ID} .dm-pm-site,
        #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::before,
        #${CARD_ID}[data-dm-pm-skin="rainbowFlow"]::after,
        #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::before,
        #${CARD_ID}[data-dm-pm-skin="spectrumPulse"]::after,
        #${CARD_ID} .dm-pm-spectrum span {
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
        artUrl: isSafeHttpsUrl(value.art_url) ? value.art_url : "",
        durationMs,
        progressMs,
        isPlaying: value.is_playing === true,
        volume: Number.isFinite(value.volume) ? Math.max(0, Math.min(100, Math.round(value.volume))) : 100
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

function clampVolume(value: unknown): number {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) return 100;
    return Math.max(0, Math.min(100, Math.round(number)));
}

function reflectVolume(value: number): void {
    const input = card?.querySelector<HTMLInputElement>("[data-volume]");
    const label = card?.querySelector<HTMLElement>("[data-volume-value]");
    const volume = clampVolume(value);
    if (input && !volumeInputActive && document.activeElement !== input) input.value = String(volume);
    if (input) {
        input.style.setProperty("--dm-pm-volume-progress", `${volume}%`);
        input.setAttribute("aria-valuetext", `${volume}%`);
        input.title = `Playlistmaxxing volume: ${volume}%`;
    }
    if (label) label.textContent = `${volume}%`;
}

function queueVolume(value: number): void {
    if (!currentTrack) return;
    pendingVolume = clampVolume(value);
    reflectVolume(pendingVolume);
    if (volumeDebounceTimer) clearTimeout(volumeDebounceTimer);
    volumeDebounceTimer = setTimeout(() => {
        volumeDebounceTimer = null;
        void flushVolume();
    }, 120);
}

async function flushVolume(): Promise<void> {
    if (volumeDebounceTimer) {
        clearTimeout(volumeDebounceTimer);
        volumeDebounceTimer = null;
    }
    if (volumeRequest || pendingVolume === null || !currentTrack) return;
    const volume = pendingVolume;
    pendingVolume = null;
    inFlightVolume = volume;
    const request = postControl({ command: "volume", volume }).catch(() => {
        if (inFlightVolume === volume) inFlightVolume = null;
        showStatus("Volume control unavailable");
    });
    volumeRequest = request;
    try {
        await request;
    } finally {
        if (volumeRequest === request) volumeRequest = null;
    }
    if (pendingVolume !== null) void flushVolume();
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

    // The bridge intentionally exposes playback state, not raw audio samples.
    // Keep the Spectrum Pulse skin deterministic and lightweight by advancing
    // a small visualizer shape from the confirmed playhead instead of faking
    // microphone/audio capture or creating another media pipeline.
    const spectrum = card.querySelectorAll<HTMLElement>("[data-dm-pm-spectrum] > span");
    const beat = Math.floor(progress / SPECTRUM_BEAT_MS);
    const phase = (progress % SPECTRUM_BEAT_MS) / SPECTRUM_BEAT_MS;
    spectrum.forEach((bar, index) => {
        const currentLevel = SPECTRUM_SHAPE[(beat + index * 2) % SPECTRUM_SHAPE.length] ?? 0.5;
        const nextLevel = SPECTRUM_SHAPE[(beat + index * 2 + 1) % SPECTRUM_SHAPE.length] ?? currentLevel;
        const level = currentLevel + (nextLevel - currentLevel) * phase;
        bar.style.setProperty("--dm-pm-eq-height", `${Math.round(level * 100)}%`);
        bar.style.setProperty("--dm-pm-eq-delay", `${-((beat + index) % 5) * 90}ms`);
    });
}

function cardMountTarget(): { parent: HTMLElement; insertionPoint: Element | null } | null {
    const anchor = document.querySelector<HTMLElement>(SPOTIFY_SLOT_SELECTOR);
    const accountPanel =
        (anchor?.closest(ACCOUNT_PANEL_SELECTOR) as HTMLElement | null) ??
        document.querySelector<HTMLElement>(ACCOUNT_PANEL_SELECTOR);
    const parent = anchor?.parentElement ?? accountPanel;
    if (!parent) return null;
    return {
        parent,
        insertionPoint: anchor && anchor.parentElement === parent ? anchor : parent.firstElementChild
    };
}

function cardIsAtMountTarget(): boolean {
    const target = cardMountTarget();
    if (!target || !card?.isConnected || card.parentElement !== target.parent) return false;
    if (target.insertionPoint === card) return true;
    if (target.insertionPoint) return card.nextElementSibling === target.insertionPoint;
    return target.parent.lastElementChild === card;
}

function ensureCard(): HTMLDivElement | null {
    const target = cardMountTarget();
    if (!target) return null;

    card ??= document.createElement("div");
    if (!card.isConnected) {
        card.id = CARD_ID;
        card.setAttribute("data-dm-account-surface", "true");
        card.setAttribute("role", "region");
        card.setAttribute("aria-label", "Playlistmaxxing player");
        card.innerHTML = `
        <button class="dm-pm-skin-button" data-skin-cycle type="button" aria-label="Switch Playlistmaxxing player skin" title="Switch player skin" aria-haspopup="listbox" aria-expanded="false">
            <span class="dm-pm-skin-mark" data-dm-pm-skin-mark aria-hidden="true">✦</span>
        </button>
        <div class="dm-pm-skin-menu" data-dm-pm-skin-menu role="listbox" aria-label="Playlistmaxxing player skins" hidden></div>
        <div class="dm-pm-head">
            <div class="dm-pm-art-frame">
                <img class="dm-pm-art" data-dm-pm-art alt="Playlistmaxxing album art" hidden>
                <span class="dm-pm-art-fallback" data-dm-pm-art-fallback aria-hidden="true">♫</span>
            </div>
            <div class="dm-pm-copy">
                <div class="dm-pm-label">Listening to Playlistmaxxing</div>
                <div class="dm-pm-title" data-dm-pm-title></div>
                <div class="dm-pm-artist" data-dm-pm-artist></div>
            </div>
        </div>
        <div class="dm-pm-progress"><div class="dm-pm-progress-bar" data-dm-pm-progress-bar></div></div>
        <div class="dm-pm-meta">
            <div class="dm-pm-meta-left">
                <span data-dm-pm-times>0:00 / 0:00</span>
                <div class="dm-pm-volume" data-dm-pm-volume>
                    <span class="dm-pm-volume-label">Vol</span>
                    <input type="range" data-volume min="0" max="100" step="1" value="100" aria-label="Playlistmaxxing volume" />
                    <span class="dm-pm-volume-value" data-volume-value>100%</span>
                </div>
            </div>
            <span class="dm-pm-site">music.maxxtopia.com</span>
        </div>
        <div class="dm-pm-spectrum" data-dm-pm-spectrum aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
        </div>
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
        const volume = card.querySelector<HTMLInputElement>("[data-volume]");
        volume?.addEventListener("pointerdown", event => {
            event.stopPropagation();
            volumeInputActive = true;
        });
        volume?.addEventListener("pointerup", event => {
            event.stopPropagation();
            volumeInputActive = false;
            void flushVolume();
        });
        volume?.addEventListener("pointercancel", () => {
            volumeInputActive = false;
            void flushVolume();
        });
        volume?.addEventListener("blur", () => {
            volumeInputActive = false;
            reflectVolume(pendingVolume ?? inFlightVolume ?? currentTrack?.volume ?? 100);
        });
        volume?.addEventListener("input", event => {
            event.stopPropagation();
            queueVolume(clampVolume(volume.value));
        });
        volume?.addEventListener("change", event => {
            event.stopPropagation();
            volumeInputActive = false;
            void flushVolume();
        });
        // A normal click is the fast path: cycle immediately through every
        // available skin and wrap back to the default. Keep the explicit menu on
        // context-click so the full list remains available without making the
        // small circle button ambiguous.
        card.addEventListener("click", event => {
            const eventTarget = event.target;
            const button = eventTarget instanceof Element ? eventTarget.closest<HTMLElement>("[data-skin-cycle]") : null;
            if (!button || !card?.contains(button)) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            cycleSkin();
        }, true);
        card.querySelector<HTMLButtonElement>("[data-skin-cycle]")?.addEventListener("contextmenu", event => {
            event.preventDefault();
            event.stopPropagation();
            const menu = card?.querySelector<HTMLElement>("[data-dm-pm-skin-menu]");
            setSkinMenuOpen(menu?.hidden === true);
        }, true);
        const art = card.querySelector<HTMLImageElement>("[data-dm-pm-art]");
        art?.addEventListener("load", () => {
            if (art.dataset.dmPmArtUrl === currentTrack?.artUrl && art.src) {
                art.hidden = false;
                const fallback = card?.querySelector<HTMLElement>("[data-dm-pm-art-fallback]");
                if (fallback) fallback.hidden = true;
            }
        });
        art?.addEventListener("error", () => {
            if (art.dataset.dmPmArtUrl === currentTrack?.artUrl) showArtworkFallback(card!);
        });
        if (!skinMenuDocumentHandler) {
            skinMenuDocumentHandler = event => {
                if (card?.isConnected && !card.contains(event.target as Node)) setSkinMenuOpen(false);
            };
            document.addEventListener("mousedown", skinMenuDocumentHandler, true);
        }
        if (!skinMenuKeyHandler) {
            skinMenuKeyHandler = event => {
                if (event.key === "Escape") setSkinMenuOpen(false);
            };
            document.addEventListener("keydown", skinMenuKeyHandler, true);
        }
    }

    if (!cardIsAtMountTarget()) {
        if (target.insertionPoint && target.insertionPoint !== card) target.parent.insertBefore(card, target.insertionPoint);
        else if (!target.insertionPoint && target.parent.lastElementChild !== card) target.parent.append(card);
    }
    return card;
}

function applySkin(root: HTMLDivElement): void {
    const selected = selectedSkinId();
    const sharedPreset = sharedSkinPreset(selected);
    const localPreset = playlistSkinPreset(selected);

    root.dataset.dmPmSkin = selected;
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
    root.style.removeProperty("--dm-pm-skin-accent");
    root.style.removeProperty("--dm-pm-skin-secondary");
    root.style.removeProperty("--dm-pm-skin-surface");

    if (!sharedPreset) {
        // Silver Metallic is local to this card, so give it the same palette
        // contract as the shared widget skins. That keeps the compact volume
        // control themed even when no DMWidget data attributes are present.
        root.style.setProperty("--dm-pm-skin-accent", localPreset?.accent ?? "#d8e2f2");
        root.style.setProperty("--dm-pm-skin-secondary", localPreset?.secondary ?? "#8ea8bd");
        root.style.setProperty("--dm-pm-skin-surface", localPreset?.surface ?? "#101522");
        return;
    }

    // These are the same markers DMWidget uses for its own card roots. The
    // shared renderer can therefore style this account-panel card without a
    // second copy of every skin's gradients, ornaments, and motion effects.
    root.dataset.dmWidgetCardRoot = "true";
    root.dataset.dmWidgetSkin = sharedPreset.id;
    root.dataset.dmWidgetFrame = sharedPreset.frame;
    root.dataset.dmWidgetOrnament = sharedPreset.ornament;
    root.dataset.dmWidgetMotion = sharedPreset.motion;
    root.dataset.dmWidgetTopLayout = sharedPreset.topLayout;
    root.dataset.dmWidgetBottomLayout = sharedPreset.bottomLayout;
    root.style.setProperty("--dmw-skin-accent", sharedPreset.accent);
    root.style.setProperty("--dmw-skin-secondary", sharedPreset.secondary);
    root.style.setProperty("--dmw-skin-surface", sharedPreset.surface);
    // The range input is rendered by this plugin's compact card CSS rather
    // than the shared widget stylesheet, so mirror the palette locally too.
    root.style.setProperty("--dm-pm-skin-accent", sharedPreset.accent);
    root.style.setProperty("--dm-pm-skin-secondary", sharedPreset.secondary);
    root.style.setProperty("--dm-pm-skin-surface", sharedPreset.surface);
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
    const toggle = root.querySelector<HTMLButtonElement>('[data-command="toggle"]');
    const skinButton = root.querySelector<HTMLButtonElement>("[data-skin-cycle]");
    if (title) title.textContent = track.title;
    if (artist) artist.textContent = track.artist || track.album || "Playlistmaxxing";
    updateArtwork(root, track);
    if (pendingVolume !== null && pendingVolume === track.volume) pendingVolume = null;
    const volumeInput = root.querySelector<HTMLInputElement>("[data-volume]");
    if (volumeInput) volumeInput.disabled = false;
    reflectVolume(pendingVolume ?? inFlightVolume ?? track.volume);
    if (toggle) {
        toggle.textContent = track.isPlaying ? "Pause" : "Play";
        toggle.setAttribute("aria-label", track.isPlaying ? "Pause Playlistmaxxing" : "Play Playlistmaxxing");
    }
    renderSkinMenu(root);
    if (skinButton) {
        const selected = selectedSkinId();
        const mark = root.querySelector<HTMLElement>("[data-dm-pm-skin-mark]");
        const menu = root.querySelector<HTMLElement>("[data-dm-pm-skin-menu]");
        if (mark) mark.textContent = skinGlyph(selected);
        skinButton.title = `Switch player skin (${SKIN_OPTIONS.length} available)`;
        skinButton.setAttribute("aria-label", `Switch player skin (${SKIN_OPTIONS.length} available)`);
        skinButton.setAttribute("aria-expanded", String(menu?.hidden !== true));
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

function revisionOf(value: any): number | undefined {
    const revision = typeof value?.revision === "number" ? value.revision : Number(value?.revision);
    return Number.isSafeInteger(revision) && revision >= 0 ? revision : undefined;
}

function instanceOf(value: any): string {
    return typeof value?.instance_id === "string" ? value.instance_id.trim() : "";
}

function applySnapshot(value: any): void {
    if (!value || value.t !== "nowplaying") return;
    const instance = instanceOf(value);
    const revision = revisionOf(value);
    if (instance && instance !== latestSnapshotInstance) {
        // The bridge revision counter starts over when Discordmaxxer restarts.
        // Reset the gate for the new bridge instance or the old card can remain
        // frozen forever while every fresh snapshot is rejected as "stale".
        latestSnapshotInstance = instance;
        latestSnapshotRevision = -1;
        hasVersionedSnapshotStream = false;
    } else if (!instance && latestSnapshotInstance) {
        // Do not let a legacy/unversioned response overwrite a snapshot from
        // the versioned bridge after a restart or reconnect.
        return;
    }
    if (revision === undefined) {
        // Once the built-in bridge has started sending ordered snapshots, a
        // late unversioned response must not overwrite the current track.
        if (hasVersionedSnapshotStream) return;
    } else {
        if (revision < latestSnapshotRevision) return;
        hasVersionedSnapshotStream = true;
        latestSnapshotRevision = revision;
    }
    const receivedAt = Date.now();
    const nextTrack = value.kind === "idle" ? null : normalizeTrack(value);
    if (nextTrack && pendingVolume !== null && pendingVolume === nextTrack.volume) pendingVolume = null;
    if (nextTrack && inFlightVolume !== null && inFlightVolume === nextTrack.volume) inFlightVolume = null;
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

async function postControl(payload: ControlPayload): Promise<void> {
    let token = await getControlToken();
    const send = (value: string) => fetch(CONTROL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Playlistmaxxing-Control-Token": value },
        body: JSON.stringify(payload),
        cache: "no-store"
    });
    let response = await send(token);
    if (response.status === 401) {
        token = await getControlToken(true);
        response = await send(token);
    }
    if (!response.ok) throw new Error(`control ${response.status}`);
    const result = await response.json();
    if (result?.delivered === 0) showStatus("Open Playlistmaxxing to control playback");
}

async function sendCommand(command: Command): Promise<void> {
    if (!currentTrack || commandBusy) return;
    commandBusy = true;
    setControlsDisabled(true);
    try {
        await postControl({ command });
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
        eventSource.onopen = () => void syncSnapshot();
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
        if (currentTrack && (!card?.isConnected || !cardIsAtMountTarget())) scheduleRender();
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
        progressTimer = setInterval(updateProgress, PROGRESS_INTERVAL_MS);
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
        if (volumeDebounceTimer) clearTimeout(volumeDebounceTimer);
        volumeDebounceTimer = null;
        pendingVolume = null;
        inFlightVolume = null;
        volumeRequest = null;
        volumeInputActive = false;
        if (skinMenuDocumentHandler) document.removeEventListener("mousedown", skinMenuDocumentHandler, true);
        if (skinMenuKeyHandler) document.removeEventListener("keydown", skinMenuKeyHandler, true);
        skinMenuDocumentHandler = null;
        skinMenuKeyHandler = null;
        artLoadGeneration += 1;
        artDataPending.clear();
        artDataCache.clear();
        controlToken = "";
        controlTokenExpiresAt = 0;
        currentTrack = null;
        localSkinSelection = null;
        lastSnapshotAt = 0;
        trackDisplayExpiresAt = 0;
        latestSnapshotRevision = -1;
        latestSnapshotInstance = "";
        hasVersionedSnapshotStream = false;
        card?.remove();
        card = null;
        style?.remove();
        style = null;
    }
});
