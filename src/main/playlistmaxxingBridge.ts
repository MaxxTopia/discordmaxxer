/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Discordmaxxer — Playlistmaxxing local bridge
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * This is deliberately a small, optional loopback transport. It lets the
 * public Playlistmaxxing web player publish its current track to
 * Discordmaxxer without requiring Streammaxxing or a separately installed
 * helper. Nothing here is on the startup critical path: a busy port, a bad
 * request, or a stopped player must never prevent Discord from opening.
 */

import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const HOST = "127.0.0.1";
const PORT = 47847;
const BASE_PATH = "/v1/playlistmaxxing";
const MAX_BODY_BYTES = 16 * 1024;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const CONTROL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TRACK_DURATION_MS = 8 * 60 * 60 * 1000;
const MAX_ART_URL_LENGTH = 2048;
// The site sends a fresh snapshot every few seconds. Keep a last-known-good
// lease as a crash/force-close guard, but do not let that short fallback cut a
// normal song off before its advertised end. A connected Playlistmaxxing SSE
// session is the stronger liveness signal and keeps the snapshot alive until
// the site sends its explicit idle state.
const PRESENCE_LEASE_MS = 120_000;
const PRESENCE_END_GRACE_MS = 60_000;
const PAUSED_PRESENCE_LEASE_MS = 30 * 60_000;

const SITE_ORIGINS = new Set(["https://music.maxxtopia.com", "https://www.music.maxxtopia.com"]);

const READ_ORIGINS = new Set([
    ...SITE_ORIGINS,
    "https://discord.com",
    "https://canary.discord.com",
    "https://ptb.discord.com"
]);

type IdleSnapshot = {
    t: "nowplaying";
    kind: "idle";
};

type TrackSnapshot = {
    t: "nowplaying";
    kind: "track";
    source: string;
    title: string;
    artist: string;
    album: string;
    art_url: string;
    duration_ms: number;
    progress_ms: number;
    is_playing: boolean;
    volume: number;
};

type Snapshot = IdleSnapshot | TrackSnapshot;
type TransportMetadata = {
    revision: number;
    published_at: number;
    instance_id: string;
};
type PublishedSnapshot = Snapshot & TransportMetadata;
type SseClient = {
    response: ServerResponse;
    session?: string;
    consumer?: "discordmaxxer";
};

const IDLE: IdleSnapshot = { t: "nowplaying", kind: "idle" };
let snapshot: Snapshot = IDLE;
let server: ReturnType<typeof createServer> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let presenceLeaseExpiresAt = 0;
const bridgeInstanceId = randomBytes(12).toString("hex");
let snapshotRevision = 0;
let snapshotPublishedAt = Date.now();
const clients = new Set<SseClient>();
const sessions = new Map<string, number>();
const controlTokens = new Map<string, number>();

function originOf(request: IncomingMessage): string | undefined {
    const { origin } = request.headers;
    return typeof origin === "string" && origin.length > 0 ? origin : undefined;
}

function canRead(origin: string | undefined): boolean {
    // Electron's renderer can omit Origin for a loopback request. A browser
    // page must still be on an explicitly allowed product/Discord origin.
    return !origin || origin === "null" || READ_ORIGINS.has(origin);
}

function canWritePresence(origin: string | undefined): boolean {
    return Boolean(origin && SITE_ORIGINS.has(origin));
}

function applyCors(response: ServerResponse, origin: string | undefined): void {
    if (origin && canRead(origin)) {
        response.setHeader("Access-Control-Allow-Origin", origin);
        response.setHeader("Vary", "Origin");
    }
    response.setHeader("Access-Control-Allow-Private-Network", "true");
}

function sendJson(response: ServerResponse, origin: string | undefined, status: number, value: unknown): void {
    applyCors(response, origin);
    response.statusCode = status;
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.end(JSON.stringify(value));
}

function sendError(response: ServerResponse, origin: string | undefined, status: number, message: string): void {
    sendJson(response, origin, status, { ok: false, error: message });
}

function sendOptions(response: ServerResponse, origin: string | undefined, mutation: boolean): void {
    if (!canRead(origin) || (mutation && !canWritePresence(origin) && !READ_ORIGINS.has(origin ?? ""))) {
        response.statusCode = 403;
        response.end();
        return;
    }
    applyCors(response, origin);
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, X-Playlistmaxxing-Session, X-Playlistmaxxing-Control-Token"
    );
    response.setHeader("Access-Control-Max-Age", "600");
    response.statusCode = 204;
    response.end();
}

function boundedString(value: unknown, maxLength: number): string {
    return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function safeArtUrl(value: unknown): string {
    const raw = boundedString(value, MAX_ART_URL_LENGTH);
    if (!raw) return "";
    try {
        const url = new URL(raw);
        return url.protocol === "https:" ? url.toString() : "";
    } catch {
        return "";
    }
}

function boundedNumber(value: unknown, max: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(max, Math.round(value)));
}

function boundedVolume(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return 100;
    return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeSnapshot(value: unknown): Snapshot | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const raw = value as Record<string, unknown>;
    if (raw.t !== "nowplaying") return null;
    if (raw.kind === "idle") return IDLE;
    if (raw.kind !== "track" || typeof raw.is_playing !== "boolean") return null;

    const title = boundedString(raw.title, 240);
    if (!title) return null;

    const durationMs = boundedNumber(raw.duration_ms, MAX_TRACK_DURATION_MS);
    const progressMs = boundedNumber(raw.progress_ms, durationMs || MAX_TRACK_DURATION_MS);
    return {
        t: "nowplaying",
        kind: "track",
        source: boundedString(raw.source, 40) || "playlistmaxxing",
        title,
        artist: boundedString(raw.artist, 180),
        album: boundedString(raw.album, 180),
        art_url: safeArtUrl(raw.art_url),
        duration_ms: durationMs,
        progress_ms: progressMs,
        is_playing: raw.is_playing,
        volume: boundedVolume(raw.volume)
    };
}

function pruneExpiringTokens(): void {
    const now = Date.now();
    for (const [token, expiresAt] of sessions) {
        if (expiresAt <= now) sessions.delete(token);
    }
    for (const [token, expiresAt] of controlTokens) {
        if (expiresAt <= now) controlTokens.delete(token);
    }
}

function issueToken(store: Map<string, number>, ttlMs: number): { token: string; expiresAt: number } {
    pruneExpiringTokens();
    const token = randomBytes(24).toString("hex");
    const expiresAt = Date.now() + ttlMs;
    store.set(token, expiresAt);
    return { token, expiresAt };
}

function validToken(store: Map<string, number>, value: string | undefined): boolean {
    if (!value || !/^[a-f0-9]{48}$/.test(value)) return false;
    const expiresAt = store.get(value);
    if (!expiresAt || expiresAt <= Date.now()) {
        store.delete(value);
        return false;
    }
    return true;
}

function requestHeader(request: IncomingMessage, name: string): string | undefined {
    const value = request.headers[name.toLowerCase()];
    return typeof value === "string" ? value : undefined;
}

function readBody(request: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let body = "";
        let tooLarge = false;
        request.setEncoding("utf8");
        request.on("data", chunk => {
            const next = body.length + String(chunk).length;
            if (next > MAX_BODY_BYTES) {
                tooLarge = true;
                return;
            }
            body += String(chunk);
        });
        request.on("end", () => (tooLarge ? reject(new Error("body too large")) : resolve(body)));
        request.on("error", reject);
    });
}

function writeSse(response: ServerResponse, value: unknown): void {
    if (!response.writableEnded) response.write(`data: ${JSON.stringify(value)}\n\n`);
}

function broadcast(value: unknown): void {
    for (const client of clients) writeSse(client.response, value);
}

function hasConnectedPresenceSession(): boolean {
    for (const client of clients) {
        if (client.session && !client.response.writableEnded && validToken(sessions, client.session)) return true;
    }
    return false;
}

function leaseExpiresAtFor(value: Snapshot): number {
    if (value.kind !== "track") return 0;
    if (value.is_playing && value.duration_ms > 0) {
        const remainingMs = Math.max(0, value.duration_ms - value.progress_ms);
        return Date.now() + Math.max(PRESENCE_LEASE_MS, remainingMs + PRESENCE_END_GRACE_MS);
    }
    // Paused tracks should remain visible while the site is still connected.
    // This longer fallback is only for a force-closed page that never got to
    // send its explicit idle snapshot.
    return Date.now() + PAUSED_PRESENCE_LEASE_MS;
}

function withTransportMetadata(value: Snapshot): PublishedSnapshot {
    return {
        ...value,
        revision: snapshotRevision,
        published_at: snapshotPublishedAt,
        instance_id: bridgeInstanceId
    };
}

function publish(value: Snapshot): void {
    snapshot = value;
    snapshotRevision += 1;
    snapshotPublishedAt = Date.now();
    presenceLeaseExpiresAt = leaseExpiresAtFor(value);
    broadcast(withTransportMetadata(value));
}

function expireStalePresence(): void {
    if (
        snapshot.kind === "track" &&
        !hasConnectedPresenceSession() &&
        presenceLeaseExpiresAt > 0 &&
        presenceLeaseExpiresAt <= Date.now()
    ) {
        publish(IDLE);
    }
}

type ControlCommand = { command: "toggle" | "next" | "previous" } | { command: "volume"; volume: number };

function controlCommand(value: Record<string, unknown>): ControlCommand | null {
    if (value.command === "toggle" || value.command === "next" || value.command === "previous") {
        return { command: value.command };
    }
    if (value.command === "volume" && typeof value.volume === "number" && Number.isFinite(value.volume)) {
        return { command: "volume", volume: boundedVolume(value.volume) };
    }
    return null;
}

function pathnameFor(request: IncomingMessage): { path: string; query: URLSearchParams } | null {
    try {
        const url = new URL(request.url ?? "/", `http://${HOST}:${PORT}`);
        return { path: url.pathname, query: url.searchParams };
    } catch {
        return null;
    }
}

async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const origin = originOf(request);
    const parsed = pathnameFor(request);
    if (!parsed || !parsed.path.startsWith(BASE_PATH)) {
        sendError(response, origin, 404, "not found");
        return;
    }

    if (request.method === "OPTIONS") {
        sendOptions(response, origin, parsed.path.endsWith("/presence"));
        return;
    }

    const route = parsed.path.slice(BASE_PATH.length) || "/";
    if (request.method === "GET" && route === "/health") {
        if (!canRead(origin)) {
            sendError(response, origin, 403, "origin not allowed");
            return;
        }
        sendJson(response, origin, 200, {
            ok: true,
            version: 1,
            feature: "playlistmaxxing-presence",
            controls: true
        });
        return;
    }

    if (request.method === "GET" && route === "/session") {
        if (!canWritePresence(origin)) {
            sendError(response, origin, 403, "Playlistmaxxing origin required");
            return;
        }
        const issued = issueToken(sessions, SESSION_TTL_MS);
        sendJson(response, origin, 200, {
            ok: true,
            version: 1,
            session: issued.token,
            expires_at: issued.expiresAt,
            features: ["presence", "commands"]
        });
        return;
    }

    if (request.method === "GET" && route === "/control-session") {
        if (!canRead(origin)) {
            sendError(response, origin, 403, "origin not allowed");
            return;
        }
        const issued = issueToken(controlTokens, CONTROL_TOKEN_TTL_MS);
        sendJson(response, origin, 200, {
            ok: true,
            version: 1,
            token: issued.token,
            expires_at: issued.expiresAt
        });
        return;
    }

    if (request.method === "GET" && route === "/now-playing") {
        if (!canRead(origin)) {
            sendError(response, origin, 403, "origin not allowed");
            return;
        }
        expireStalePresence();
        sendJson(response, origin, 200, withTransportMetadata(snapshot));
        return;
    }

    if (request.method === "GET" && route === "/events") {
        if (!canRead(origin)) {
            sendError(response, origin, 403, "origin not allowed");
            return;
        }
        const session = parsed.query.get("session") ?? undefined;
        if (session && !validToken(sessions, session)) {
            sendError(response, origin, 401, "session expired");
            return;
        }
        const consumer = parsed.query.get("consumer") === "discordmaxxer" ? "discordmaxxer" : undefined;
        response.statusCode = 200;
        response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        response.setHeader("Cache-Control", "no-cache, no-store");
        response.setHeader("Connection", "keep-alive");
        applyCors(response, origin);
        response.flushHeaders();
        const client: SseClient = { response, session, consumer };
        clients.add(client);
        writeSse(response, withTransportMetadata(snapshot));
        request.on("close", () => clients.delete(client));
        return;
    }

    if (request.method !== "POST") {
        sendError(response, origin, 405, "method not allowed");
        return;
    }

    if (route === "/presence") {
        if (!canWritePresence(origin)) {
            sendError(response, origin, 403, "Playlistmaxxing origin required");
            return;
        }
        const session = requestHeader(request, "X-Playlistmaxxing-Session");
        if (!validToken(sessions, session)) {
            sendError(response, origin, 401, "session required");
            return;
        }
        try {
            const raw = JSON.parse(await readBody(request));
            const next = normalizeSnapshot(raw);
            if (!next) {
                sendError(response, origin, 400, "invalid now-playing payload");
                return;
            }
            publish(next);
            sendJson(response, origin, 202, { ok: true });
        } catch {
            sendError(response, origin, 400, "invalid request body");
        }
        return;
    }

    if (route === "/control") {
        if (!canRead(origin)) {
            sendError(response, origin, 403, "origin not allowed");
            return;
        }
        const token = requestHeader(request, "X-Playlistmaxxing-Control-Token");
        if (!validToken(controlTokens, token)) {
            sendError(response, origin, 401, "control session required");
            return;
        }
        try {
            const raw = JSON.parse(await readBody(request)) as Record<string, unknown>;
            const command = controlCommand(raw);
            if (!command) {
                sendError(response, origin, 400, "unsupported command");
                return;
            }
            let delivered = 0;
            for (const client of clients) {
                if (client.consumer === "discordmaxxer" || (client.session && validToken(sessions, client.session))) {
                    writeSse(client.response, { t: "command", ...command });
                    delivered++;
                }
            }
            sendJson(response, origin, 202, { ok: true, delivered });
        } catch {
            sendError(response, origin, 400, "invalid request body");
        }
        return;
    }

    sendError(response, origin, 404, "not found");
}

export function startPlaylistmaxxingBridge(): void {
    if (server) return;

    try {
        server = createServer((request, response) => {
            void handleRequest(request, response).catch(() => {
                if (!response.headersSent) sendError(response, originOf(request), 500, "bridge error");
                else response.end();
            });
        });
        server.on("error", error => {
            // A port collision or a user security tool blocking loopback is a
            // feature-level failure only. Discordmaxxer remains usable and the
            // presence plugin can still use the legacy Streammaxxing hub.
            console.warn("[PlaylistmaxxingBridge] unavailable:", error instanceof Error ? error.message : error);
        });
        server.listen(PORT, HOST, () => {
            console.log(`[PlaylistmaxxingBridge] listening on ${HOST}:${PORT}`);
        });
        server.unref();
        heartbeatTimer = setInterval(() => {
            expireStalePresence();
            for (const client of clients) {
                if (!client.response.writableEnded) client.response.write(": heartbeat\n\n");
                else clients.delete(client);
            }
            pruneExpiringTokens();
        }, 15_000);
        heartbeatTimer.unref?.();
    } catch (error) {
        server = null;
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = null;
        console.warn("[PlaylistmaxxingBridge] startup ignored:", error instanceof Error ? error.message : error);
    }
}
