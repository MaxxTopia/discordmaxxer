/*
 * Discordmaxxer — Playlistmaxxing Rich Presence plugin
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Broadcasts "Listening to music.maxxtopia.com" on your Discord profile with
 * the live song title, artist, live progress bar, and album artwork when
 * broadcasting from Playlistmaxxing (music.maxxtopia.com). The preferred
 * transport is Discordmaxxer's built-in loopback bridge; the Streammaxxing
 * hub remains a backwards-compatible fallback for older installs.
 */

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { ApplicationAssetUtils, FluxDispatcher } from "@webpack/common";

import { setPlaylistmaxxingPresenceActive } from "../_dm-shared/activityPriority";

const SOCKET_ID = "Playlistmaxxing";
const APP_ID = "1502451778426372116"; // Discordmaxxer asset resolver app
const NAME = "Playlistmaxxing";
const SOURCE_LABEL = "music.maxxtopia.com";
const URL = "https://music.maxxtopia.com";
const PLAYLISTMAXXING_LOGO_URL = "https://maxxtopia.com/logos/playlistmaxxing.webp";
const BRIDGE_BASE = "http://127.0.0.1:47847/v1/playlistmaxxing";
const LEGACY_BASE = "http://127.0.0.1:4747";
const TRANSPORTS = [
    { key: "bridge", snapshotUrl: `${BRIDGE_BASE}/now-playing`, eventsUrl: `${BRIDGE_BASE}/events` },
    { key: "legacy", snapshotUrl: `${LEGACY_BASE}/nowplaying`, eventsUrl: `${LEGACY_BASE}/events` }
] as const;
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
const eventSources = new Map<string, EventSource>();
const transportSongs = new Map<string, Song | null>();
const transportRevisions = new Map<string, number>();
const transportInstances = new Map<string, string>();
let bridgeHasReportedTrack = false;
let refreshGeneration = 0;
let transportOfflineFailures = 0;
let lastActivityJson = "";
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const assetIdCache = new Map<string, string>();
const assetIdPending = new Map<string, Promise<string | undefined>>();

const settings = definePluginSettings({
    liveSync: {
        type: OptionType.BOOLEAN,
        description: "Live-sync the song you're playing in Playlistmaxxing. Use the web app's Show on Discord toggle; Streammaxxing is optional.",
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

function setActivity(activity: any | null, force = false) {
    if (activity) {
        // Keep Discordmaxxer's generic activity out of the primary slot before
        // publishing the track. This is intentionally repeated on the poll
        // heartbeat so a Discord store replay cannot leave the two cards in a
        // misleading order while the account-panel player is visible.
        setPlaylistmaxxingPresenceActive(true);
    }
    const nextActivityJson = activity ? JSON.stringify(activity) : "null";
    if (!force && nextActivityJson === lastActivityJson) return;
    lastActivityJson = nextActivityJson;
    FluxDispatcher.dispatch({ type: "LOCAL_ACTIVITY_UPDATE", activity, socketId: SOCKET_ID });
}

function syncActivityPriority() {
    const s = settings.store;
    // A paused track is still an active, user-owned presence. The player card
    // and the Rich Presence should remain visible until the site sends idle.
    setPlaylistmaxxingPresenceActive(Boolean(s.showWhenIdle || current));
}

function cleanText(value: unknown): string | undefined {
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    return text || undefined;
}

function revisionOf(value: any): number | undefined {
    const revision = typeof value?.revision === "number" ? value.revision : Number(value?.revision);
    return Number.isSafeInteger(revision) && revision >= 0 ? revision : undefined;
}

function acceptTransportSnapshot(value: any, transportKey: string): boolean {
    const instance = cleanText(value?.instance_id);
    const revision = revisionOf(value);
    if (!instance && transportRevisions.has(transportKey)) return false;
    if (instance) {
        const previousInstance = transportInstances.get(transportKey);
        if (previousInstance && previousInstance !== instance) transportRevisions.delete(transportKey);
        transportInstances.set(transportKey, instance);
    }
    if (revision === undefined) return true;
    const previousRevision = transportRevisions.get(transportKey);
    if (previousRevision !== undefined && revision < previousRevision) return false;
    transportRevisions.set(transportKey, revision);
    return true;
}

async function resolveAssetId(url: string): Promise<string | undefined> {
    const cached = assetIdCache.get(url);
    if (cached) return cached;
    const pending = assetIdPending.get(url);
    if (pending) return pending;

    const request = (async () => {
        try {
            // Discord's activity payload needs the app-scoped external-asset id
            // returned by this resolver. Sending the public URL itself renders as
            // a question-mark placeholder in the Rich Presence card.
            const ids = await ApplicationAssetUtils.fetchAssetIds(APP_ID, [url]);
            const id = ids?.[0] || undefined;
            // Do not permanently cache a transient resolver failure. A later
            // track update or reconnect should get another chance to show art.
            if (id) assetIdCache.set(url, id);
            return id;
        } catch {
            // Keep the activity usable if an image host is temporarily unavailable.
            return undefined;
        } finally {
            assetIdPending.delete(url);
        }
    })();
    assetIdPending.set(url, request);
    return request;
}

async function buildActivity(): Promise<any | null> {
    const s = settings.store;
    const song = current;
    if (!song && !s.showWhenIdle) return null;

    const title = cleanText(song?.title);
    const artist = cleanText(song?.artist);
    const [smallImage, largeImage] = await Promise.all([
        resolveAssetId(PLAYLISTMAXXING_LOGO_URL),
        song?.art ? resolveAssetId(song.art) : Promise.resolve(undefined)
    ]);
    const resolvedLargeImage = largeImage || smallImage;
    const assets: Record<string, string> = {};
    if (smallImage) {
        assets.small_image = smallImage;
        assets.small_text = "Playlistmaxxing • music.maxxtopia.com";
    }
    if (resolvedLargeImage) {
        assets.large_image = resolvedLargeImage;
        // Discord renders large_text as the lower source line in the activity
        // card. Keep it stable and branded instead of repeating the artist.
        assets.large_text = SOURCE_LABEL;
    }

    let timestamps: { start: number; end?: number } | undefined;
    if (song?.playing && song.durationMs && song.durationMs > 0) {
        const start = Date.now() - (song.progressMs || 0);
        timestamps = { start, end: start + song.durationMs };
    } else if (song?.playing) {
        timestamps = { start: Date.now() - (song.progressMs || 0) };
    }

    const details = title || "Every platform. One playlist.";
    const state = artist || SOURCE_LABEL;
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

async function refresh(force = false) {
    const generation = ++refreshGeneration;
    try {
        syncActivityPriority();
        const activity = await buildActivity();
        if (generation === refreshGeneration) setActivity(activity, force);
    } catch { /* ignore */ }
}

function selectCurrentSong(): Song | null {
    const bridge = transportSongs.get("bridge");
    const legacy = transportSongs.get("legacy");

    // The built-in bridge is authoritative whenever it has reported anything,
    // including a paused track. This prevents a stale legacy snapshot from
    // resurrecting an old song after the site explicitly pauses or idles.
    if (bridge) return bridge;
    if (bridge === null && bridgeHasReportedTrack) {
        return null;
    }
    if (bridge === null) {
        // Older website builds may still be connected to the legacy hub. Keep
        // that compatibility path only while it is genuinely playing (or the
        // user explicitly enabled an idle presence).
        return legacy?.playing || settings.store.showWhenIdle ? legacy ?? null : null;
    }

    // Before the built-in bridge has answered, retain the legacy source for
    // older installs. A paused snapshot is still intentional state and should
    // freeze rather than disappear until the site sends an explicit idle.
    return legacy ?? null;
}

function refreshSelectedSong() {
    const next = selectCurrentSong();
    const changed = JSON.stringify(next) !== JSON.stringify(current);
    current = next;
    if (changed) void refresh();
}

function applyNowPlaying(d: any, transportKey: string) {
    if (!d || d.t !== "nowplaying") return;
    if (!acceptTransportSnapshot(d, transportKey)) return;
    if (d.kind === "idle") {
        transportSongs.set(transportKey, null);
        refreshSelectedSong();
        return;
    }
    if (d.kind !== "track") return;
    if (transportKey === "bridge") bridgeHasReportedTrack = true;
    transportSongs.set(transportKey, {
        title: d.title,
        artist: d.artist,
        album: d.album,
        art: d.art_url,
        source: d.source,
        durationMs: Number(d.duration_ms) || 0,
        progressMs: Number(d.progress_ms) || 0,
        playing: d.is_playing !== false
    });
    refreshSelectedSong();
}

async function syncSnapshot() {
    if (!settings.store.liveSync) return;
    // SSE is the fast path, but it does not guarantee that a late subscriber
    // receives the current track. Keep the tiny snapshot request as catch-up.
    // If Discord is minimized or in background and nothing is playing, sleep
    if (document.hidden && !current?.playing) {
        return;
    }
    // If neither local transport is running, back off to once every ~32
    // seconds. A live bridge or legacy hub resets the counter immediately.
    if (transportOfflineFailures > 2 && (transportOfflineFailures % 8 !== 0)) {
        transportOfflineFailures++;
        return;
    }
    const results = await Promise.all(TRANSPORTS.map(async transport => {
        try {
            const response = await fetch(transport.snapshotUrl, { cache: "no-store" });
            if (!response.ok) return false;
            applyNowPlaying(await response.json(), transport.key);
            return true;
        } catch {
            return false;
        }
    }));
    if (results.some(Boolean)) {
        transportOfflineFailures = 0;
        // Reassert the current activity on the same cadence as the bridge
        // snapshot. This repairs a Discord-local activity replay without
        // waiting for the next song or settings change.
        if (current) void refresh(true);
        return;
    }
    transportOfflineFailures++;
    handleTransportDisconnect();
}

function handleTransportDisconnect() {
    // A failed snapshot/SSE reconnect is not proof that playback stopped. Keep
    // the last confirmed activity until the transport explicitly sends `idle`;
    // this prevents a short local hiccup from making the card disappear while
    // the song is still playing.
}

function disconnect() {
    for (const source of eventSources.values()) {
        try { source.close(); } catch { /* ignore */ }
    }
    eventSources.clear();
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
}

function connect() {
    disconnect();
    if (!settings.store.liveSync) return;
    for (const transport of TRANSPORTS) {
        try {
            const source = new EventSource(transport.eventsUrl);
            eventSources.set(transport.key, source);
            source.onopen = () => void syncSnapshot();
            source.onmessage = (e: MessageEvent) => {
                let d: any;
                try { d = JSON.parse(e.data); } catch { return; }
                applyNowPlaying(d, transport.key);
            };
            source.onerror = () => {
                // EventSource performs its own reconnect. Keep the snapshot
                // poll as the bounded fallback and do not churn new sockets.
            };
        } catch { /* EventSource unavailable */ }
    }
    if (!eventSources.size) {
        reconnectTimer = setTimeout(connect, 5_000);
    }
}

function reconnect() {
    transportOfflineFailures = 0;
    connect();
    if (!settings.store.liveSync) {
        transportSongs.clear();
        current = null;
    }
    void syncSnapshot().finally(() => refresh());
}

export default definePlugin({
    name: "PlaylistmaxxingPresence",
    description: "Shows \"Listening to music.maxxtopia.com\" on your Discord — live-syncs the current song, artist, album art, and progress from Playlistmaxxing without requiring Streammaxxing.",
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
        transportSongs.clear();
        transportRevisions.clear();
        transportInstances.clear();
        bridgeHasReportedTrack = false;
        current = null;
        setPlaylistmaxxingPresenceActive(false);
        setActivity(null);
    }
});
