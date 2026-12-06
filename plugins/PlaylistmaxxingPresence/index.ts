/*
 * Discordmaxxer — Playlistmaxxing Rich Presence plugin
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Broadcasts "Listening to music.maxxtopia.com" on your Discord profile with
 * the live song title, artist, live progress bar, and album artwork when
 * broadcasting from Playlistmaxxing (music.maxxtopia.com) via Streammaxxing.
 */

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { FluxDispatcher } from "@webpack/common";

import { setPlaylistmaxxingPresenceActive } from "../_dm-shared/activityPriority";

const SOCKET_ID = "Playlistmaxxing";
const APP_ID = "1502451778426372116"; // Discordmaxxer asset resolver app
const NAME = "Playlistmaxxing";
const SOURCE_LABEL = "music.maxxtopia.com";
const URL = "https://music.maxxtopia.com";
const PLAYLISTMAXXING_LOGO_URL = "https://maxxtopia.com/logos/playlistmaxxing.webp";
const HUB_EVENTS = "http://127.0.0.1:4747/events";
const HUB_SNAPSHOT = "http://127.0.0.1:4747/nowplaying";
const POLL_INTERVAL_MS = 4_000;
const ACTIVITY_TYPE_LISTENING = 2;

type Song = {
    title?: string;
    artist?: string;
    album?: string;
    art?: string;
    source?: string;
    durationMs?: number;
    progressMs?: number;
    playing?: boolean;
};

let current: Song | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let es: EventSource | null = null;
let refreshGeneration = 0;
let lastHeartbeat = 0;
let hubOfflineFailures = 0;
let lastActivityJson = "";

const settings = definePluginSettings({
    liveSync: {
        type: OptionType.BOOLEAN,
        description: "Live-sync the song you're playing in Playlistmaxxing (Broadcast on in web app + streammaxxing running).",
        default: true,
        onChange: () => reconnect()
    },
    showButton: {
        type: OptionType.BOOLEAN,
        description: "Add an Open Playlistmaxxing button to the activity card.",
        default: true,
        onChange: () => refresh()
    },
    showWhenIdle: {
        type: OptionType.BOOLEAN,
        description: "Keep showing presence even when no song is playing (off by default so it only appears when actively listening).",
        default: false,
        onChange: () => refresh()
    }
});

function setActivity(activity: any | null) {
    const nextActivityJson = activity ? JSON.stringify(activity) : "null";
    if (nextActivityJson === lastActivityJson) return;
    lastActivityJson = nextActivityJson;
    FluxDispatcher.dispatch({ type: "LOCAL_ACTIVITY_UPDATE", activity, socketId: SOCKET_ID });
}

function syncActivityPriority() {
    const s = settings.store;
    setPlaylistmaxxingPresenceActive(Boolean(s.showWhenIdle || current?.playing));
}

function buildActivity(): any | null {
    const s = settings.store;
    const song = current;
    if (!song && !s.showWhenIdle) return null;
    if (song && !song.playing && !s.showWhenIdle) return null;

    // Discord accepts public HTTPS artwork URLs here and media-proxies them for
    // viewers. Resolving track URLs as application asset keys makes arbitrary
    // Playlistmaxxing artwork fall back to the Discordmaxxer app icon.
    const assets: Record<string, string> = {
        small_image: PLAYLISTMAXXING_LOGO_URL,
        small_text: "Playlistmaxxing • music.maxxtopia.com"
    };
    if (song?.art) {
        assets.large_image = song.art;
        assets.large_text = song.title
            ? `${song.title}${song.artist ? ` by ${song.artist}` : ""}${song.album ? ` • ${song.album}` : ""}`
            : NAME;
    }

    let timestamps: { start: number; end?: number } | undefined;
    if (song?.playing && song.durationMs && song.durationMs > 0) {
        const start = Date.now() - (song.progressMs || 0);
        timestamps = { start, end: start + song.durationMs };
    } else if (song?.playing) {
        timestamps = { start: Date.now() - (song.progressMs || 0) };
    }

    const details = song?.title || "Every platform. One playlist.";
    const state = song?.artist ? `${song.artist} • ${SOURCE_LABEL}` : SOURCE_LABEL;
    const showButton = s.showButton;

    return {
        application_id: APP_ID,
        name: NAME,
        type: ACTIVITY_TYPE_LISTENING,
        details,
        state,
        flags: 1, // INSTANCE — keeps the entry stable
        assets: Object.keys(assets).length ? assets : undefined,
        timestamps,
        buttons: showButton ? ["Open Playlistmaxxing"] : undefined,
        metadata: showButton ? { button_urls: [URL] } : undefined,
        details_url: URL,
        state_url: URL
    };
}

async function refresh() {
    const generation = ++refreshGeneration;
    try {
        syncActivityPriority();
        const activity = await buildActivity();
        if (generation === refreshGeneration) setActivity(activity);
    } catch { /* ignore */ }
}

function applyNowPlaying(d: any) {
    if (!d || d.t !== "nowplaying") return;
    if (d.kind === "idle" || d.is_playing === false) {
        current = null;
        lastHeartbeat = 0;
        void refresh();
        return;
    }
    if (d.kind !== "track") return;
    current = {
        title: d.title,
        artist: d.artist,
        album: d.album,
        art: d.art_url,
        source: d.source,
        durationMs: Number(d.duration_ms) || 0,
        progressMs: Number(d.progress_ms) || 0,
        playing: d.is_playing !== false
    };
    lastHeartbeat = Date.now();
    void refresh();
}

async function syncSnapshot() {
    if (!settings.store.liveSync) return;
    // SSE is the fast path, but it does not guarantee that a late subscriber
    // receives the current track. Keep the tiny snapshot request as catch-up.
    // If Discord is minimized or in background and nothing is playing, sleep
    if (document.hidden && !current?.playing) {
        return;
    }
    // If the local Streammaxxing hub is offline (127.0.0.1:4747), back off
    // polling to once every ~32 seconds to avoid constant rejected promise churn.
    if (hubOfflineFailures > 2 && (hubOfflineFailures % 8 !== 0)) {
        hubOfflineFailures++;
        return;
    }
    try {
        const response = await fetch(HUB_SNAPSHOT, { cache: "no-store" });
        if (!response.ok) {
            hubOfflineFailures++;
            handleHubDisconnect();
            return;
        }
        hubOfflineFailures = 0;
        applyNowPlaying(await response.json());
    } catch {
        hubOfflineFailures++;
        handleHubDisconnect();
    }
}

function handleHubDisconnect() {
    // If we were playing but haven't had a heartbeat in 15 seconds, clear the activity
    if (current && Date.now() - lastHeartbeat > 15_000 && !settings.store.showWhenIdle) {
        current = null;
        void refresh();
    }
}

function disconnect() {
    if (es) { try { es.close(); } catch { /* ignore */ } es = null; }
}

function connect() {
    disconnect();
    if (!settings.store.liveSync) return;
    try {
        es = new EventSource(HUB_EVENTS);
        es.onopen = () => {
            void syncSnapshot();
        };
        es.onmessage = (e: MessageEvent) => {
            let d: any;
            try { d = JSON.parse(e.data); } catch { return; }
            applyNowPlaying(d);
        };
        es.onerror = () => { /* EventSource auto-reconnects */ };
    } catch { /* EventSource unavailable */ }
}

function reconnect() {
    hubOfflineFailures = 0;
    connect();
    if (!settings.store.liveSync) {
        current = null;
        lastHeartbeat = 0;
    }
    void syncSnapshot().finally(() => refresh());
}

export default definePlugin({
    name: "PlaylistmaxxingPresence",
    description: "Shows \"Listening to music.maxxtopia.com\" on your Discord — live-syncs the current song, artist, and album art when you Broadcast from Playlistmaxxing.",
    authors: [{ name: "Diggy", id: 0n }],
    enabledByDefault: true,
    settings,

    start() {
        setPlaylistmaxxingPresenceActive(false);
        void syncSnapshot()
            .catch(error => console.warn("[PlaylistmaxxingPresence] initial sync ignored during navigation:", error))
            .finally(() => {
                try {
                    refresh();
                } catch (error) {
                    console.warn("[PlaylistmaxxingPresence] initial refresh ignored during navigation:", error);
                }
            });
        pollTimer = setInterval(() => {
            void syncSnapshot().catch(error => console.warn("[PlaylistmaxxingPresence] poll ignored during navigation:", error));
        }, POLL_INTERVAL_MS);
        connect();
    },

    stop() {
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = null;
        disconnect();
        current = null;
        setPlaylistmaxxingPresenceActive(false);
        setActivity(null);
    }
});
