/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@vencord/types/utils";
import { clearScreenShareSelection, currentSettings, currentSourceId } from "renderer/components/ScreenSharePicker";
import { Settings, State } from "renderer/settings";
import { isLinux } from "renderer/utils";
import { Toasts } from "renderer/vencordCompat";
import {
    resolveWinAudioSourceProcessId,
    startWinAudioExcludeSelfSession,
    startWinAudioProcessSession
} from "renderer/winaudioBridge";

import { registerScreenShareVideoTracks } from "./screenShareTrackRegistry";
import { showDiscordmaxxerStatusToast } from "./statusToast";

const logger = new Logger("VesktopStreamFixes");

const isWindows = !isLinux && navigator.platform.startsWith("Win");

if (isLinux) {
    const original = navigator.mediaDevices.getDisplayMedia;

    async function getVirtmic() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const audioDevice = devices.find(({ label }) => label === "vencord-screen-share");
            return audioDevice?.deviceId;
        } catch (error) {
            return null;
        }
    }

    navigator.mediaDevices.getDisplayMedia = async function (opts) {
        const stream = await original.call(this, opts);
        registerScreenShareVideoTracks(stream);
        const id = await getVirtmic();

        const frameRate = Number(State.store.screenshareQuality?.frameRate ?? 30);
        const height = Number(State.store.screenshareQuality?.resolution ?? 720);
        const width = Math.round(height * (16 / 9));
        const track = stream.getVideoTracks()[0];

        track.contentHint = String(currentSettings?.contentHint);

        const constraints = {
            ...track.getConstraints(),
            frameRate: { min: frameRate, ideal: frameRate },
            width: { min: 640, ideal: width, max: width },
            height: { min: 480, ideal: height, max: height },
            advanced: [{ width: width, height: height }],
            resizeMode: "none"
        };

        track
            .applyConstraints(constraints)
            .then(() => {
                logger.info("Applied constraints successfully. New constraints: ", track.getConstraints());
            })
            .catch(e => logger.error("Failed to apply constraints.", e));

        if (id) {
            const previousScreenShareCapture = (globalThis as any).__dmScreenShareAudioCapture === true;
            (globalThis as any).__dmScreenShareAudioCapture = true;
            let audio: MediaStream;
            try {
                audio = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        deviceId: {
                            exact: id
                        },
                        autoGainControl: false,
                        echoCancellation: false,
                        noiseSuppression: false,
                        channelCount: 2,
                        sampleRate: 48000,
                        sampleSize: 16
                    }
                });
            } finally {
                (globalThis as any).__dmScreenShareAudioCapture = previousScreenShareCapture;
            }

            stream.getAudioTracks().forEach(t => stream.removeTrack(t));
            stream.addTrack(audio.getAudioTracks()[0]);
        }

        return stream;
    };
}

// Windows screenshare audio — strict selected-window capture plus an
// exclude-self compatibility path (echo fix).
//
// THE ECHO: `getDisplayMedia({ audio: true })` on Windows hands back a
// system-loopback track (everything playing on the default output device).
// When a viewer is also on the voice call, that loopback contains the
// viewer's own voice playing back through the broadcaster's output → the
// viewer hears themself echoed.
//
// THE STRICT FIX: for selected-window audio, resolve the
// Windows source id to its owning process and swap the loopback audio track
// for a native winaudio process-loopback capture in INCLUDE mode. That means
// the selected game's process tree is the only captured program; Discord's
// call audio is not part of the stream. This is the default for application
// windows because preserving a self-echo is worse than starting video-only.
//
// COMPATIBILITY PATH: when strict selected-window audio is off, retain the
// existing EXCLUDE-SELF capture. It removes Discordmaxxer's process tree from
// the system mix but can still include other applications, so it is not a
// Fortnite-only guarantee.
//
// WHY HERE and not replaceTrack-on-sender: Discord's MediaEngine hides its
// RTCPeerConnection behind a native wrapper, so the prior approach (find the
// audio RTCRtpSender and replaceTrack) never located a sender and silently
// fell back to the echoing loopback every time. Injecting at getDisplayMedia
// time has zero dependency on Discord internals — the swapped track simply IS
// the screenshare's audio when Discord picks the stream up.
//
// STRICT FALLBACK: if strict winaudio is unavailable (load failed / source
// cannot resolve / non-float format / any error), remove the system loopback
// track and continue video-only. Keeping it would allow the viewer's voice to
// leak back into the share. The attempt is bounded so a broken capture helper
// cannot hold the initial share in an infinite loading state.
//
// Diagnostic breadcrumbs land in window.__dmEcho without spamming the console.
const ECHO_LOG: any[] = [];
(globalThis as any).__dmEcho = ECHO_LOG;

// Records how the most recent screenshare resolved its audio, so the
// auto-capture (patches/streamHealthAuto.ts) can report whether the echo fix
// actually engaged without re-deriving it.
//   "strict-winaudio"   → selected process capture injected (Fortnite-only)
//   "winaudio"          → clean exclude-self capture injected (no self-echo)
//   "strict-video-only" → strict isolation failed; video continued without audio
//   "video-only-fallback" → compatibility capture failed; video continued without audio
//   "video-only"        → audio not requested
//   "none"              → no share since launch
export type EchoInjectionResult =
    | "strict-winaudio"
    | "winaudio"
    | "strict-failed"
    | "loopback-fallback"
    | "strict-video-only"
    | "video-only-fallback"
    | "video-only"
    | "none";
let lastEchoInjection: EchoInjectionResult = "none";
export function getLastEchoInjection(): EchoInjectionResult {
    return lastEchoInjection;
}

function debug(...args: any[]) {
    logger.info("[echo]", ...args);
    ECHO_LOG.push(args.map(a => (typeof a === "object" ? JSON.parse(JSON.stringify(a)) : a)));
}

function toast(message: string, type: string) {
    showDiscordmaxxerStatusToast(message, type);
}

const SCREENSHARE_SOURCE_RESOLVE_TIMEOUT_MS = 1200;
const SCREENSHARE_NATIVE_START_TIMEOUT_MS = 1800;
const SCREENSHARE_AUDIO_READY_TIMEOUT_MS = 1800;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        let settled = false;
        const timer = window.setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
        promise.then(
            value => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timer);
                resolve(value);
            },
            error => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timer);
                reject(error);
            }
        );
    });
}

async function startWinAudioSessionBounded<T extends { stop: () => Promise<void> }>(
    start: () => Promise<T>,
    label: string
): Promise<T> {
    let timedOut = false;
    const pending = start();
    // A native session can finish creating just after the renderer timeout.
    // Stop that late session instead of leaving an AudioContext/loopback alive.
    void pending.then(
        session => {
            if (timedOut) void session.stop().catch(() => {});
        },
        () => {}
    );
    try {
        return await withTimeout(pending, SCREENSHARE_NATIVE_START_TIMEOUT_MS, label);
    } catch (error) {
        timedOut = true;
        throw error;
    }
}

if (isWindows) {
    debug("screenShareFixes patch loaded — getDisplayMedia wrapper installed (safe sender negotiation)");

    const original = navigator.mediaDevices.getDisplayMedia;

    navigator.mediaDevices.getDisplayMedia = async function (opts) {
        let stream: MediaStream;
        try {
            stream = await original.call(this, opts);
        } catch (error) {
            // Do not let a cancelled/failed picker leave its selection behind
            // for the next media request. A stale audio/source pair can make a
            // later video-only capture take the wrong branch.
            clearScreenShareSelection();
            throw error;
        }

        // The picker selection is only valid for this one getDisplayMedia
        // request. Snapshot it before clearing the shared hand-off state so a
        // later request cannot inherit the previous share's audio policy.
        const selectedSettings = currentSettings;
        const selectedSourceId = currentSourceId;
        clearScreenShareSelection();
        registerScreenShareVideoTracks(stream);

        // Treat the actual media request as an additional safety boundary. The
        // picker state normally mirrors opts.audio, but a stale picker value
        // must never make this wrapper add an audio track after the caller
        // explicitly requested video-only capture.
        const audioRequested = selectedSettings?.audio === true && opts?.audio !== false;
        debug("getDisplayMedia called", { audioRequested });

        // Do not apply custom video constraints before Discord has attached
        // the capture to its sender. That reconfiguration races WebRTC's
        // initial negotiation and can leave the broadcaster showing LIVE while
        // a viewer receives no frames (Discord Error 2012). The picker applies
        // the selected quality after submit(), when the sender exists.

        // Video-only share, or audio not requested → nothing to de-echo.
        if (!audioRequested) {
            lastEchoInjection = "video-only";
            return stream;
        }

        const loopbackTracks = stream.getAudioTracks();
        debug(`original (loopback) audio track count: ${loopbackTracks.length}`);

        // The main-process handler provides Chromium's loopback track first;
        // application-window capture replaces it only after the selected
        // process capture is fully ready. An explicit false remains an opt-out
        // for machines whose audio driver cannot use the native path.
        const isWindowSource = typeof selectedSourceId === "string" && selectedSourceId.startsWith("window:");
        const isolateWindowAudio = isWindowSource && Settings.store.screensharePerWindowAudio !== false;
        const dropLoopbackAudio = () => {
            loopbackTracks.forEach(t => {
                stream.removeTrack(t);
                t.stop();
            });
        };

        if (isolateWindowAudio) {
            let strictSession: Awaited<ReturnType<typeof startWinAudioProcessSession>> | null = null;
            try {
                if (!selectedSourceId) throw new Error("no selected Windows share source");

                const targetPid = await withTimeout(
                    resolveWinAudioSourceProcessId(selectedSourceId),
                    SCREENSHARE_SOURCE_RESOLVE_TIMEOUT_MS,
                    "selected window audio source resolution"
                );
                strictSession = await startWinAudioSessionBounded(
                    () => startWinAudioProcessSession(targetPid, "include"),
                    "selected window audio startup"
                );

                if (!strictSession.format.isFloat) {
                    throw new Error(`selected process mix is non-float (bits=${strictSession.format.bitsPerSample})`);
                }

                const cleanTrack = strictSession.track;
                if (!cleanTrack || cleanTrack.readyState === "ended") {
                    throw new Error("selected process capture produced no live track");
                }

                const ready = await withTimeout(
                    strictSession.waitUntilReady(SCREENSHARE_AUDIO_READY_TIMEOUT_MS),
                    SCREENSHARE_AUDIO_READY_TIMEOUT_MS + 150,
                    "selected window audio readiness"
                );
                if (!ready)
                    throw new Error("selected process AudioContext never reached running within the startup budget");

                debug("strict selected-window pipeline ready", { targetPid });

                dropLoopbackAudio();
                stream.addTrack(cleanTrack);

                lastEchoInjection = "strict-winaudio";
                debug("VERDICT: selected process audio injected — system/Discord audio excluded", { targetPid });
                toast(
                    "Stream audio: capturing only the selected window (Discord audio excluded).",
                    Toasts.Type.SUCCESS
                );
                return stream;
            } catch (e) {
                await strictSession?.stop().catch(() => {});
                dropLoopbackAudio();
                lastEchoInjection = "strict-video-only";
                debug("STRICT AUDIO FAILED — continuing video-only to prevent call-audio echo", String(e));
                toast(
                    "Window audio isolation was unavailable; the stream continued video-only to prevent echo.",
                    Toasts.Type.FAILURE
                );
                return stream;
            }
        }

        let compatibilitySession: Awaited<ReturnType<typeof startWinAudioExcludeSelfSession>> | null = null;
        try {
            // Capture the system mix minus our own process tree. The PID is
            // resolved in the main process from process.pid — the renderer
            // never supplies it, so it can't be tricked into excluding the
            // wrong tree.
            compatibilitySession = await startWinAudioSessionBounded(
                () => startWinAudioExcludeSelfSession(),
                "desktop audio startup"
            );
            const session = compatibilitySession;

            // Safety: the renderer PCM feeder only handles 32-bit float mix
            // formats (every modern Win10/11 shared-mode mix is float). On a
            // rare non-float rig the track would be SILENT — worse than echo —
            // so fail closed to video-only instead of keeping the echoing
            // system loopback track.
            if (!session.format.isFloat) {
                await session.stop().catch(() => {});
                throw new Error(
                    `winaudio mix is non-float (bits=${session.format.bitsPerSample}) — continuing video-only`
                );
            }

            const cleanTrack = session.track;
            if (!cleanTrack || cleanTrack.readyState === "ended") {
                await session.stop().catch(() => {});
                throw new Error("winaudio produced no live track");
            }

            // Gate on PIPELINE READINESS (AudioContext running), NOT loudness.
            // A running context outputs the exclude-self mix — game audio when
            // it plays, silence when the game is quiet — and never Discord's own
            // voice, so it's echo-free regardless of whether sound happens to be
            // playing at Go-Live. Requiring audible audio here would wrongly fall
            // back to the echoing loopback whenever you go live during a quiet/
            // loading moment (WASAPI emits no packets during true silence). The
            // real failure we DO guard against — a context that never resumes
            // (silent forever) — returns false and fails closed. The loopback
            // track is held until this resolves, then removed on either path
            // so a viewer's voice cannot leak into the share.
            const ready = await withTimeout(
                session.waitUntilReady(SCREENSHARE_AUDIO_READY_TIMEOUT_MS),
                SCREENSHARE_AUDIO_READY_TIMEOUT_MS + 150,
                "desktop audio readiness"
            );
            if (!ready) {
                await session.stop().catch(() => {});
                throw new Error("winaudio AudioContext never reached running within the startup budget");
            }
            debug("winaudio pipeline ready (ctx running)");

            // The pipeline is ready. NOW it is safe to drop the echoing loopback.
            dropLoopbackAudio();
            stream.addTrack(cleanTrack);

            lastEchoInjection = "winaudio";
            debug("VERDICT: winaudio exclude-self audio injected (pipeline flowing) — no Discord voice in the mix");
            toast("Stream audio: capturing game/desktop audio without your call (no echo).", Toasts.Type.MESSAGE);
        } catch (e) {
            // Never fall back to the system loopback after native capture has
            // failed: it can contain the caller's own voice. A video-only
            // share is predictable and safe, and the bounded attempt prevents
            // a broken helper from holding the initial share indefinitely.
            await compatibilitySession?.stop().catch(() => {});
            dropLoopbackAudio();
            lastEchoInjection = "video-only-fallback";
            debug("winaudio injection failed — continuing video-only to prevent call-audio echo", String(e));
            toast(
                "Desktop audio capture was unavailable; the stream continued video-only to prevent echo.",
                Toasts.Type.FAILURE
            );
        }

        return stream;
    };
}
