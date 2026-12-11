/*
 * Discordmaxxer — DiscordmaxxerCursor plugin
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Custom anime cursors ported from the maxxer suite (clipmaxxing's
 * AnimeCursor.tsx, originally from fortnite-dropmap). Six skins:
 * sharingan, rinnegan, rasengan, chidori, dragonsword, stiiizy.
 *
 * Behavior:
 *   - Hides the OS cursor while active (via .anime-cursor-active class
 *     on the document root)
 *   - Tracks mousemove, renders the cursor SVG at pointer position
 *   - Stiiizy emits smoke particles on movement into an isolated container
 *
 * Off by default — opt-in via plugin toggle. Skin chosen via setting.
 */

import { definePluginSettings } from "@api/Settings";
import { managedStyleRootNode } from "@api/Styles";
import { createAndAppendStyle } from "@utils/css";
import { React } from "@webpack/common";
import definePlugin, { OptionType, StartAt } from "@utils/types";

import { hasTier, Tier, TIER_LABELS } from "../_dm-shared/vip";
import { Toasts } from "../_dm-shared/compat";

type CursorSkin = "sharingan" | "rinnegan" | "rasengan" | "chidori" | "dragonsword" | "stiiizy";

// Free teaser: Dragon Sword (simplest, no animation loops). All five
// flashy/animated skins gate behind MAXXER — matches the tier-ladder
// promise of "5 cursor skins" in the marquee perk.
const SKIN_TIER: Record<CursorSkin, Tier> = {
    dragonsword: Tier.FREE,
    sharingan: Tier.MAXXER,
    rinnegan: Tier.MAXXER,
    rasengan: Tier.MAXXER,
    chidori: Tier.MAXXER,
    stiiizy: Tier.MAXXER
};

const FREE_FALLBACK: CursorSkin | "off" = "off";

function lockedLabel(label: string, tier: Tier): string {
    return tier === Tier.FREE ? label : `🔒 ${label} (${TIER_LABELS[tier]})`;
}

const CURSOR_SVGS: Record<CursorSkin, string> = {
    sharingan: `<svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="none" stroke="#cc0000" stroke-width="2.5" class="sharingan-outer-ring"/>
        <circle cx="20" cy="20" r="15" fill="#8B0000" opacity="0.85" class="sharingan-pupil-bg"/>
        <circle cx="20" cy="20" r="10" fill="none" stroke="#000" stroke-width="1.5"/>
        <circle cx="20" cy="20" r="3.5" fill="#000"/>
        <g class="sharingan-tomoe">
            <circle cx="20" cy="9" r="2.5" fill="#000"/>
            <path d="M20 9 Q24 12 20 14" fill="#000" opacity="0.85"/>
            <circle cx="29.5" cy="25.5" r="2.5" fill="#000"/>
            <path d="M29.5 25.5 Q25 27 24 23" fill="#000" opacity="0.85"/>
            <circle cx="10.5" cy="25.5" r="2.5" fill="#000"/>
            <path d="M10.5 25.5 Q15 27 16 23" fill="#000" opacity="0.85"/>
        </g>
    </svg>`,
    rinnegan: `<svg width="42" height="42" viewBox="0 0 42 42">
        <circle cx="21" cy="21" r="18" fill="#2d0a4e" stroke="#7b2d8e" stroke-width="2"/>
        <circle cx="21" cy="21" r="15" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-1"/>
        <circle cx="21" cy="21" r="12" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-2"/>
        <circle cx="21" cy="21" r="9" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-3"/>
        <circle cx="21" cy="21" r="6" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-4"/>
        <circle cx="21" cy="21" r="3" fill="#1a0030"/>
        <circle cx="21" cy="21" r="1.5" fill="#000"/>
        <g class="rinnegan-dots">
            <circle cx="21" cy="6" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="33" cy="15" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="33" cy="27" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="21" cy="36" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="9" cy="27" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="9" cy="15" r="1.8" fill="#000" class="rinnegan-dot"/>
        </g>
    </svg>`,
    rasengan: `<svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="6" fill="rgba(140,200,255,0.95)" class="rasengan-core-svg"/>
        <circle cx="20" cy="20" r="6" fill="none" stroke="rgba(220,240,255,0.9)" stroke-width="1.2"/>
        <g class="rasengan-spin-1">
            <circle cx="20" cy="20" r="10" fill="none" stroke="rgba(120,185,255,0.7)" stroke-width="1.5" stroke-dasharray="14 6" class="rasengan-ring-1"/>
        </g>
        <g class="rasengan-spin-2">
            <circle cx="20" cy="20" r="14" fill="none" stroke="rgba(90,160,255,0.6)" stroke-width="1.3" stroke-dasharray="8 4 16 4" class="rasengan-ring-2"/>
        </g>
        <g class="rasengan-spin-3">
            <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(60,130,255,0.45)" stroke-width="1" stroke-dasharray="16 8" class="rasengan-ring-3"/>
        </g>
    </svg>`,
    chidori: `<svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="8" fill="rgba(100,180,255,0.3)" class="chidori-glow"/>
        <circle cx="22" cy="22" r="4.5" fill="rgba(220,245,255,0.95)" class="chidori-core"/>
        <path d="M22 14 L24 8 L20 12 L22 4" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-1"/>
        <path d="M30 22 L36 20 L32 24 L40 22" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-2"/>
        <path d="M22 30 L20 36 L24 32 L22 40" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-3"/>
        <path d="M14 22 L8 24 L12 20 L4 22" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-4"/>
        <path d="M28 14 L34 8" fill="none" stroke="#81d4fa" stroke-width="1.3" class="chidori-bolt chidori-bolt-5"/>
        <path d="M14 28 L8 34" fill="none" stroke="#81d4fa" stroke-width="1.3" class="chidori-bolt chidori-bolt-6"/>
    </svg>`,
    stiiizy: `<svg width="14" height="44" viewBox="0 0 14 44">
        <rect x="2" y="8" width="10" height="32" rx="3" fill="#1a1a1a" stroke="#333" stroke-width="0.5"/>
        <rect x="2" y="8" width="10" height="3" rx="1.5" fill="#888"/>
        <rect x="3" y="9" width="8" height="1" rx="0.5" fill="#ccc" opacity="0.5"/>
        <rect x="3" y="2" width="8" height="7" rx="2.5" fill="#222" stroke="#444" stroke-width="0.5"/>
        <circle cx="7" cy="37" r="1.5" fill="#4ade80" class="stiiizy-led"/>
        <text x="7" y="26" text-anchor="middle" fill="#555" font-size="3" font-weight="700" font-family="sans-serif">STZY</text>
    </svg>`,
    dragonsword: `<svg width="40" height="40" viewBox="0 0 50 50" style="transform: rotate(-45deg)">
        <path d="M25 2 L28 20 L25 22 L22 20 Z" fill="#c0c0c0" stroke="#888" stroke-width="0.5"/>
        <path d="M25 4 L26.5 18 L25 20 L23.5 18 Z" fill="#e0e0e0" opacity="0.6"/>
        <path d="M16 22 Q20 18 25 22 Q30 18 34 22 L30 24 L25 23 L20 24 Z" fill="#4a2800" stroke="#8B6914" stroke-width="0.5"/>
        <rect x="23" y="24" width="4" height="14" rx="1" fill="#3a1f00"/>
        <rect x="23.5" y="26" width="3" height="2" rx="0.5" fill="#8B6914" opacity="0.6"/>
        <rect x="23.5" y="30" width="3" height="2" rx="0.5" fill="#8B6914" opacity="0.6"/>
        <rect x="23.5" y="34" width="3" height="2" rx="0.5" fill="#8B6914" opacity="0.6"/>
        <circle cx="25" cy="40" r="3.5" fill="#4a2800" stroke="#8B6914" stroke-width="0.5"/>
        <circle cx="24" cy="39" r="1" fill="#ff4444" opacity="0.7"/>
        <circle cx="26" cy="39" r="1" fill="#ff4444" opacity="0.7"/>
        <circle cx="25" cy="12" r="2" fill="none" stroke="#ff4444" stroke-width="0.8" opacity="0.5"/>
    </svg>`
};

/*
 * The browser-rendered cursor is beautiful, but it is still tied to Discord's
 * renderer thread. If Discord spends a frame doing layout or React work, a
 * DOM cursor can visibly stop with it. The native OS cursor uses the complete
 * static artwork for the selected skin, so it remains recognizable if the
 * animated layer is temporarily hidden while the renderer is busy. SVG class
 * names are intentionally harmless here: the native data URI is self-contained
 * and does not depend on Discord's stylesheet.
 */
const CURSOR_NATIVE_BASE_SVGS: Record<CursorSkin, string> = {
    sharingan: CURSOR_SVGS.sharingan,
    rinnegan: CURSOR_SVGS.rinnegan,
    rasengan: CURSOR_SVGS.rasengan,
    chidori: CURSOR_SVGS.chidori,
    stiiizy: CURSOR_SVGS.stiiizy,
    dragonsword: CURSOR_SVGS.dragonsword
};

const CURSOR_EFFECT_SVGS: Record<CursorSkin, string> = {
    sharingan: `<svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="none" stroke="#cc0000" stroke-width="2.5" class="sharingan-outer-ring"/>
        <circle cx="20" cy="20" r="15" fill="#8B0000" opacity="0.85" class="sharingan-pupil-bg"/>
        <g class="sharingan-tomoe">
            <circle cx="20" cy="9" r="2.5" fill="#000"/>
            <path d="M20 9 Q24 12 20 14" fill="#000" opacity="0.85"/>
            <circle cx="29.5" cy="25.5" r="2.5" fill="#000"/>
            <path d="M29.5 25.5 Q25 27 24 23" fill="#000" opacity="0.85"/>
            <circle cx="10.5" cy="25.5" r="2.5" fill="#000"/>
            <path d="M10.5 25.5 Q15 27 16 23" fill="#000" opacity="0.85"/>
        </g>
    </svg>`,
    rinnegan: `<svg width="42" height="42" viewBox="0 0 42 42">
        <circle cx="21" cy="21" r="15" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-1"/>
        <circle cx="21" cy="21" r="12" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-2"/>
        <circle cx="21" cy="21" r="9" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-3"/>
        <circle cx="21" cy="21" r="6" fill="none" stroke="#9b4dca" stroke-width="1.3" class="rinnegan-ring rinnegan-ring-4"/>
        <g class="rinnegan-dots">
            <circle cx="21" cy="6" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="33" cy="15" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="33" cy="27" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="21" cy="36" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="9" cy="27" r="1.8" fill="#000" class="rinnegan-dot"/>
            <circle cx="9" cy="15" r="1.8" fill="#000" class="rinnegan-dot"/>
        </g>
    </svg>`,
    rasengan: `<svg width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="6" fill="rgba(140,200,255,0.95)" class="rasengan-core-svg"/>
        <g class="rasengan-spin-1">
            <circle cx="20" cy="20" r="10" fill="none" stroke="rgba(120,185,255,0.7)" stroke-width="1.5" stroke-dasharray="14 6" class="rasengan-ring-1"/>
        </g>
        <g class="rasengan-spin-2">
            <circle cx="20" cy="20" r="14" fill="none" stroke="rgba(90,160,255,0.6)" stroke-width="1.3" stroke-dasharray="8 4 16 4" class="rasengan-ring-2"/>
        </g>
        <g class="rasengan-spin-3">
            <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(60,130,255,0.45)" stroke-width="1" stroke-dasharray="16 8" class="rasengan-ring-3"/>
        </g>
    </svg>`,
    chidori: `<svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="8" fill="rgba(100,180,255,0.3)" class="chidori-glow"/>
        <circle cx="22" cy="22" r="4.5" fill="rgba(220,245,255,0.95)" class="chidori-core"/>
        <path d="M22 14 L24 8 L20 12 L22 4" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-1"/>
        <path d="M30 22 L36 20 L32 24 L40 22" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-2"/>
        <path d="M22 30 L20 36 L24 32 L22 40" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-3"/>
        <path d="M14 22 L8 24 L12 20 L4 22" fill="none" stroke="#4fc3f7" stroke-width="1.6" class="chidori-bolt chidori-bolt-4"/>
        <path d="M28 14 L34 8" fill="none" stroke="#81d4fa" stroke-width="1.3" class="chidori-bolt chidori-bolt-5"/>
        <path d="M14 28 L8 34" fill="none" stroke="#81d4fa" stroke-width="1.3" class="chidori-bolt chidori-bolt-6"/>
    </svg>`,
    stiiizy: `<svg width="14" height="44" viewBox="0 0 14 44">
        <circle cx="7" cy="37" r="1.5" fill="#4ade80" class="stiiizy-led"/>
    </svg>`,
    dragonsword: ""
};

function nativeCursorDataUri(skin: CursorSkin): string {
    const source = CURSOR_NATIVE_BASE_SVGS[skin];
    const match = source.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/);
    if (!match) return `data:image/svg+xml,${encodeURIComponent(source)}`;

    const attributes = match[1];
    const body = match[2];
    const width = Number(attributes.match(/\bwidth="([\d.]+)/)?.[1] ?? 44);
    const height = Number(attributes.match(/\bheight="([\d.]+)/)?.[1] ?? 44);
    const viewBox = attributes.match(/\bviewBox="([^"]+)"/)?.[1] ?? `0 0 ${width} ${height}`;
    const x = (44 - width) / 2;
    const y = (44 - height) / 2;
    const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${viewBox}">${body}</svg></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wrapped)}`;
}

const CURSOR_CSS = `
    html.anime-cursor-active,
    html.anime-cursor-active body,
    html.anime-cursor-active a,
    html.anime-cursor-active button,
    html.anime-cursor-active input,
    html.anime-cursor-active textarea,
    html.anime-cursor-active select,
    html.anime-cursor-active [role="button"],
    html.anime-cursor-active [role="tab"],
    html.anime-cursor-active [role="link"],
    html.anime-cursor-active [role="menuitem"],
    html.anime-cursor-active [role="treeitem"],
    html.anime-cursor-active [class*="clickable" i],
    html.anime-cursor-active [class*="button" i],
    html.anime-cursor-active [class*="interactive" i],
    html.anime-cursor-active [class*="item" i],
    html.anime-cursor-active [class*="link" i] {
        cursor: none !important;
    }
    /*
     * The native cursor is the movement baseline. It is painted by the OS /
     * compositor and therefore remains responsive if Discord's renderer is
     * busy; the animated DOM layer still supplies the skin effects.
     */
    html.anime-cursor-active.anime-cursor-native,
    html.anime-cursor-active.anime-cursor-native * {
        cursor: var(--dm-native-cursor, default) !important;
    }
    .anime-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translate3d(-100px, -100px, 0);
        pointer-events: none;
        z-index: 2147483647;
        will-change: transform;
        contain: strict;
        backface-visibility: hidden;
    }
    /*
     * Keep the moving anchor free of filters. The artwork can retain its
     * glow in a child layer while the pointer only updates this compositor
     * transform, avoiding a filtered SVG repaint on every hardware poll.
     */
    .anime-cursor-visual {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none !important;
        contain: paint;
    }
    .anime-cursor-visual svg {
        pointer-events: none !important;
        backface-visibility: hidden;
    }
    .dm-cursor-smoke-container {
        position: fixed;
        top: 0;
        left: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 2147483646;
        overflow: hidden;
        contain: strict;
    }
    .anime-cursor,
    .anime-cursor * {
        pointer-events: none !important;
    }
    /*
     * Do not use :root:not(:focus-within) here. Discord normally leaves BODY
     * as the active element even while the app window is focused, so that
     * selector pauses the effects during ordinary pointer movement. The
     * plugin's explicit idle/blur state is the reliable pause boundary.
     */
    .anime-cursor--idle *,
    .anime-cursor--idle svg *,
    html.dm-cursor-unfocused .anime-cursor * {
        animation-play-state: paused !important;
    }
    .anime-cursor--renderer-stalled .anime-cursor-visual {
        visibility: hidden !important;
    }

    .anime-cursor--sharingan .anime-cursor-visual { filter: drop-shadow(0 0 6px rgba(220, 0, 0, 0.75)); }
    .sharingan-pupil-bg { animation: dmCursorPulseRed 2s ease-in-out infinite alternate; }
    .sharingan-outer-ring { animation: dmCursorPulseRing 2s ease-in-out infinite alternate; }
    .sharingan-tomoe {
        transform-box: view-box;
        transform-origin: 20px 20px;
        animation: dmCursorSpin 6s linear infinite;
    }

    .anime-cursor--rinnegan .anime-cursor-visual { filter: drop-shadow(0 0 6px rgba(155, 77, 202, 0.75)); }
    .rinnegan-ring-1 { animation: dmCursorRinneganRing 2s ease-in-out infinite; }
    .rinnegan-ring-2 { animation: dmCursorRinneganRing 2s ease-in-out infinite 0.35s; }
    .rinnegan-ring-3 { animation: dmCursorRinneganRing 2s ease-in-out infinite 0.7s; }
    .rinnegan-ring-4 { animation: dmCursorRinneganRing 2s ease-in-out infinite 1.05s; }
    .rinnegan-dots {
        transform-box: view-box;
        transform-origin: 21px 21px;
        animation: dmCursorSpin 20s linear infinite;
    }
    .rinnegan-dot { animation: dmCursorRinneganDot 1.8s ease-in-out infinite alternate; }

    .anime-cursor--rasengan .anime-cursor-visual { filter: drop-shadow(0 0 8px rgba(100, 160, 255, 0.8)); }
    .rasengan-core-svg { animation: dmCursorPulseBlue 1s ease-in-out infinite alternate; }
    .rasengan-spin-1 {
        transform-box: view-box;
        transform-origin: 20px 20px;
        animation: dmCursorSpin 1.2s linear infinite;
    }
    .rasengan-spin-2 {
        transform-box: view-box;
        transform-origin: 20px 20px;
        animation: dmCursorSpinReverse 0.8s linear infinite;
    }
    .rasengan-spin-3 {
        transform-box: view-box;
        transform-origin: 20px 20px;
        animation: dmCursorSpin 2s linear infinite;
    }

    .anime-cursor--chidori .anime-cursor-visual { filter: drop-shadow(0 0 6px rgba(79, 195, 247, 0.8)); }
    .chidori-core { transform-origin: 22px 22px; animation: dmCursorChidoriCore 0.4s ease-in-out infinite alternate; }
    .chidori-glow { transform-origin: 22px 22px; animation: dmCursorChidoriGlow 0.3s ease-in-out infinite alternate; }
    .chidori-bolt-1 { animation: dmCursorLightning 0.28s steps(2) infinite; }
    .chidori-bolt-2 { animation: dmCursorLightning 0.32s steps(2) infinite 0.08s; }
    .chidori-bolt-3 { animation: dmCursorLightning 0.26s steps(2) infinite 0.16s; }
    .chidori-bolt-4 { animation: dmCursorLightning 0.30s steps(2) infinite 0.10s; }
    .chidori-bolt-5 { animation: dmCursorLightning 0.24s steps(2) infinite 0.04s; }
    .chidori-bolt-6 { animation: dmCursorLightning 0.34s steps(2) infinite 0.20s; }

    .anime-cursor--stiiizy .anime-cursor-visual { filter: drop-shadow(0 0 4px rgba(74, 222, 128, 0.45)); }
    .stiiizy-led { animation: dmCursorStiiizyLed 1.8s ease-in-out infinite; }

    .anime-cursor--dragonsword .anime-cursor-visual { filter: drop-shadow(0 0 4px rgba(200, 150, 50, 0.55)); }

    .stiiizy-smoke {
        position: fixed;
        width: var(--smoke-size, 12px);
        height: var(--smoke-size, 12px);
        border-radius: 50%;
        background: radial-gradient(circle, rgba(255,255,255,0.6), rgba(245,245,245,0.35), rgba(230,230,230,0.1), transparent);
        pointer-events: none;
        will-change: transform, opacity;
        animation: dmCursorSmokeDrift 1s ease-out forwards;
    }

    @keyframes dmCursorSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes dmCursorSpinReverse { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
    @keyframes dmCursorRotateSlow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes dmCursorPulseRed { 0% { fill: #6b0000; } 100% { fill: #c00000; } }
    @keyframes dmCursorPulseRing { 0% { stroke: #990000; opacity: 0.7; } 100% { stroke: #ff1a1a; opacity: 1; } }
    @keyframes dmCursorPulseBlue { 0% { fill: rgba(100,160,255,0.7); opacity: 0.8; } 100% { fill: rgba(180,225,255,1); opacity: 1; } }
    @keyframes dmCursorRinneganRing { 0%, 100% { opacity: 0.45; } 50% { opacity: 1; stroke-width: 1.5; } }
    @keyframes dmCursorRinneganDot { 0% { fill: #000; opacity: 0.7; } 100% { fill: #9b4dca; opacity: 1; } }
    /*
     * Keep the Chidori flash, but animate opacity only. Changing SVG stroke
     * color invalidates the painted vector on every animation frame; opacity
     * can stay on the compositor layer and leaves pointer movement more
     * responsive under Discord's busy renderer.
     */
    @keyframes dmCursorLightning {
        0%, 100% { opacity: 1; }
        20% { opacity: 0.15; }
        40% { opacity: 1; }
        60% { opacity: 0.3; }
        80% { opacity: 0.95; }
    }
    @keyframes dmCursorChidoriCore { 0% { transform: scale(0.9); opacity: 0.85; } 100% { transform: scale(1.15); opacity: 1; } }
    @keyframes dmCursorChidoriGlow { 0% { opacity: 0.2; } 100% { opacity: 0.5; } }
    @keyframes dmCursorStiiizyLed { 0%, 100% { fill: #4ade80; opacity: 1; } 50% { fill: #22c55e; opacity: 0.4; } }
    @keyframes dmCursorSmokeDrift {
        0%   { transform: translate(0, 0) scale(0.3); opacity: 0.7; }
        40%  { transform: translate(calc(var(--smoke-dx, 0px) * 0.4), calc(var(--smoke-dy, -20px) * 0.4)) scale(0.9); opacity: 0.5; }
        100% { transform: translate(var(--smoke-dx, 0px), var(--smoke-dy, -30px)) scale(2.2); opacity: 0; }
    }
`;

const CURSOR_ID = "dm-cursor";
let activeSkin: CursorSkin | "off" = "off";
let cursorEl: HTMLDivElement | null = null;
let smokeContainer: HTMLDivElement | null = null;
let style: HTMLStyleElement;
let mousemoveHandler: ((e: MouseEvent) => void) | null = null;
let mouseRafId: number | null = null;
let rendererStallRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
let fullscreenHandler: (() => void) | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let blurHandler: (() => void) | null = null;
let focusHandler: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;
let mouseLeaveHandler: (() => void) | null = null;
let mouseEnterHandler: (() => void) | null = null;
let tournamentModeHandler: (() => void) | null = null;
let lastX = -100;
let lastY = -100;
let lastSmokeTime = 0;
let lastSmokeX = -100;
let lastSmokeY = -100;

function paintCursorPosition() {
    if (!cursorEl) return;
    cursorEl.style.transform = `translate3d(${lastX - 22}px, ${lastY - 22}px, 0)`;
}

function scheduleCursorPaint() {
    // Coalesce high-polling mouse input into one compositor update per frame.
    // Writing the transform from every mousemove can make the renderer spend
    // more time servicing input than painting the Discord surface.
    if (mouseRafId !== null) return;
    const queuedAt = performance.now();
    mouseRafId = requestAnimationFrame(() => {
        mouseRafId = null;
        if (!cursorEl) return;
        const frameDelay = performance.now() - queuedAt;
        paintCursorPosition();
        if (document.documentElement.classList.contains("anime-cursor-native")) {
            if (frameDelay > 72) {
                // The native cursor keeps moving even when this renderer frame
                // was late. Do not leave a stale animated layer over it.
                cursorEl.classList.add("anime-cursor--renderer-stalled");
                if (rendererStallRecoveryTimer) clearTimeout(rendererStallRecoveryTimer);
                rendererStallRecoveryTimer = setTimeout(() => {
                    rendererStallRecoveryTimer = null;
                    cursorEl?.classList.remove("anime-cursor--renderer-stalled");
                }, 160);
            } else {
                cursorEl.classList.remove("anime-cursor--renderer-stalled");
                if (rendererStallRecoveryTimer) {
                    clearTimeout(rendererStallRecoveryTimer);
                    rendererStallRecoveryTimer = null;
                }
            }
        }
        if (activeSkin === "stiiizy") emitSmokeIfNeeded(lastX, lastY);
    });
}

function emitSmokeIfNeeded(x: number, y: number) {
    if (!smokeContainer) return;
    if (Boolean((globalThis as any).__dmTournamentModeActive)) return;
    const now = performance.now();
    const dx = x - lastSmokeX;
    const dy = y - lastSmokeY;
    if (now - lastSmokeTime > 45 && dx * dx + dy * dy > 80) {
        lastSmokeTime = now;
        lastSmokeX = x;
        lastSmokeY = y;

        // Cap smoke particles to 16 to prevent DOM layer proliferation
        while (smokeContainer.childElementCount >= 16) {
            smokeContainer.firstElementChild?.remove();
        }

        const smoke = document.createElement("div");
        smoke.className = "stiiizy-smoke";
        smoke.style.left = x + (Math.random() * 6 - 3) + "px";
        smoke.style.top = y - 20 + "px";
        smoke.style.setProperty("--smoke-dx", Math.random() * 24 - 12 + "px");
        smoke.style.setProperty("--smoke-dy", -20 - Math.random() * 30 + "px");
        smoke.style.setProperty("--smoke-size", 10 + Math.random() * 14 + "px");
        smokeContainer.appendChild(smoke);
        setTimeout(() => smoke.remove(), 1000);
    }
}

function tournamentModeActive(): boolean {
    const mirrored = (globalThis as any).Vencord?.PlainSettings?.plugins?.TournamentMode?.manuallyActive;
    if (typeof mirrored === "boolean") return mirrored;
    return (globalThis as Record<string, unknown>).__dmTournamentModeActive === true;
}

const settings = definePluginSettings({
    skin: {
        type: OptionType.SELECT,
        description:
            "Cursor skin — ported from the maxxer-suite anime cursors. Dragon Sword is free; the five animated skins require MAXXER (we'll fall back to Off if you don't qualify).",
        default: "off",
        options: [
            { label: "Off (Discord default)", value: "off", default: true },
            { label: lockedLabel("Sharingan — red eye, spinning tomoe", Tier.MAXXER), value: "sharingan" },
            { label: lockedLabel("Rinnegan — purple ringed eye", Tier.MAXXER), value: "rinnegan" },
            { label: lockedLabel("Rasengan — spinning blue ball", Tier.MAXXER), value: "rasengan" },
            { label: lockedLabel("Chidori — lightning bolts", Tier.MAXXER), value: "chidori" },
            { label: "Dragon Sword — silver blade", value: "dragonsword" },
            { label: lockedLabel("Stiiizy — smoke trail (most chaotic)", Tier.MAXXER), value: "stiiizy" }
        ],
        onChange: (value: string) => applySkin(value as CursorSkin | "off")
    },
    nativeMovementAssist: {
        type: OptionType.BOOLEAN,
        description:
            "Use the native compositor cursor as a movement baseline while the animated skin remains visible. Recommended for smoother motion during busy Discord frames.",
        default: true,
        onChange: () => applySkin(settings.store.skin as CursorSkin | "off")
    }
});

function deactivate() {
    document.documentElement.classList.remove("anime-cursor-active");
    document.documentElement.classList.remove("anime-cursor-native");
    document.documentElement.classList.remove("dm-cursor-unfocused");
    document.documentElement.style.removeProperty("cursor");
    document.documentElement.style.removeProperty("--dm-native-cursor");
    document.body?.style.removeProperty("cursor");
}

function applySkin(skin: CursorSkin | "off") {
    teardownTracking();

    if (tournamentModeActive()) {
        deactivate();
        return;
    }

    if (skin === "off") {
        deactivate();
        return;
    }

    // Tier gate — match DiscordmaxxerTheme: fall back to Off + toast.
    const required = SKIN_TIER[skin];
    if (required !== Tier.FREE && !hasTier(required)) {
        const tierStr = TIER_LABELS[required];
        console.warn(`[DiscordmaxxerCursor] skin="${skin}" requires ${tierStr} — falling back to ${FREE_FALLBACK}`);
        try {
            Toasts.show({
                message: `🔒 "${skin}" cursor requires ${tierStr} — using Discord default instead`,
                id: Toasts.genId(),
                type: Toasts.Type.MESSAGE,
                options: { duration: 4000 }
            });
        } catch {
            /* toast may not be ready during start() */
        }
        deactivate();
        return;
    }

    // Never hide the OS cursor before we know we can append a replacement —
    // if document.body is somehow absent, bail rather than leave the user with
    // no visible cursor at all.
    if (!document.body) {
        deactivate();
        return;
    }

    activeSkin = skin;
    document.documentElement.classList.add("anime-cursor-active");
    const useNativeMovementAssist = settings.store.nativeMovementAssist !== false;
    const nativeCursorValue = `url("${nativeCursorDataUri(skin)}") 22 22, auto`;
    if (useNativeMovementAssist) {
        document.documentElement.classList.add("anime-cursor-native");
        document.documentElement.style.setProperty("--dm-native-cursor", nativeCursorValue);
        document.documentElement.style.setProperty("cursor", nativeCursorValue, "important");
        document.body.style.setProperty("cursor", nativeCursorValue, "important");
    } else {
        document.documentElement.classList.remove("anime-cursor-native");
        document.documentElement.style.removeProperty("--dm-native-cursor");
        // Belt-and-suspenders: set inline cursor:none with !important on root
        // and body when the legacy DOM-only path is selected.
        document.documentElement.style.setProperty("cursor", "none", "important");
        document.body.style.setProperty("cursor", "none", "important");
    }

    if (skin === "stiiizy") {
        smokeContainer = document.createElement("div");
        smokeContainer.id = "dm-cursor-smoke-container";
        smokeContainer.className = "dm-cursor-smoke-container";
        document.body.appendChild(smokeContainer);
    }

    cursorEl = document.createElement("div");
    cursorEl.id = CURSOR_ID;
    cursorEl.className = `anime-cursor anime-cursor--${skin}`;
    // Never paint at the last pointer coordinate during startup, renderer
    // reload, or a call/fullscreen transition. Wait for a real mousemove so
    // the cursor cannot appear as a detached ring on a newly mounted page.
    cursorEl.style.opacity = "0";
    if (lastX >= 0 && lastY >= 0) {
        cursorEl.style.transform = `translate3d(${lastX - 22}px, ${lastY - 22}px, 0)`;
    }
    const cursorVisual = useNativeMovementAssist ? CURSOR_EFFECT_SVGS[skin] : CURSOR_SVGS[skin];
    cursorEl.innerHTML = cursorVisual ? `<div class="anime-cursor-visual">${cursorVisual}</div>` : "";
    document.body.appendChild(cursorEl);

    let isCurrentlyIdle = false;
    let lastActivityTime = 0;
    let cursorVisible = false;

    const setIdle = (idle: boolean) => {
        if (!cursorEl || isCurrentlyIdle === idle) return;
        isCurrentlyIdle = idle;
        if (idle) {
            cursorEl.classList.add("anime-cursor--idle");
        } else {
            cursorEl.classList.remove("anime-cursor--idle");
        }
    };

    const kickActivity = (now: number) => {
        if (isCurrentlyIdle) {
            setIdle(false);
        }
        if (now - lastActivityTime > 400) {
            lastActivityTime = now;
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(() => setIdle(true), 2500);
        }
    };

    const hideCursorUntilPointerMoves = () => {
        cursorVisible = false;
        if (cursorEl) cursorEl.style.opacity = "0";
        if (smokeContainer) smokeContainer.style.visibility = "hidden";
    };

    const showCursorForPointer = () => {
        if (!cursorVisible) {
            cursorVisible = true;
            if (cursorEl) cursorEl.style.opacity = "1";
            if (smokeContainer) smokeContainer.style.visibility = "visible";
        }
    };

    blurHandler = () => {
        setIdle(true);
        document.documentElement.classList.add("dm-cursor-unfocused");
        hideCursorUntilPointerMoves();
    };
    focusHandler = () => {
        document.documentElement.classList.remove("dm-cursor-unfocused");
        // Do not resurrect a cursor at its stale pre-call position. The next
        // real mousemove will make it visible at the current pointer location.
        hideCursorUntilPointerMoves();
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = null;
    };
    mouseLeaveHandler = () => {
        setIdle(true);
        hideCursorUntilPointerMoves();
    };
    mouseEnterHandler = () => {
        setIdle(true);
        hideCursorUntilPointerMoves();
    };
    visibilityHandler = () => {
        document.documentElement.classList.toggle("dm-cursor-unfocused", document.visibilityState === "hidden");
        hideCursorUntilPointerMoves();
    };

    window.addEventListener("blur", blurHandler);
    window.addEventListener("focus", focusHandler);
    document.addEventListener("mouseleave", mouseLeaveHandler);
    document.addEventListener("mouseenter", mouseEnterHandler);
    document.addEventListener("visibilitychange", visibilityHandler);
    kickActivity(performance.now());

    mousemoveHandler = (e: MouseEvent) => {
        // Keep the proven mousemove path, but let requestAnimationFrame
        // coalesce the visual update instead of touching DOM styles for every
        // hardware event.
        lastX = e.clientX;
        lastY = e.clientY;
        showCursorForPointer();
        const now = performance.now();
        kickActivity(now);
        scheduleCursorPaint();
    };
    window.addEventListener("mousemove", mousemoveHandler, { passive: true });

    // Fullscreen API moves the fullscreen element into the browser's top
    // layer. Reparent the cursor div and smoke container to the fullscreen element while active.
    fullscreenHandler = () => {
        if (!cursorEl) return;
        const target = document.fullscreenElement ?? document.body;
        if (cursorEl.parentElement !== target) target.appendChild(cursorEl);
        if (smokeContainer && smokeContainer.parentElement !== target) target.appendChild(smokeContainer);
        paintCursorPosition();
    };
    document.addEventListener("fullscreenchange", fullscreenHandler);
}

function teardownTracking() {
    activeSkin = "off";
    if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
    }
    if (blurHandler) {
        window.removeEventListener("blur", blurHandler);
        blurHandler = null;
    }
    if (focusHandler) {
        window.removeEventListener("focus", focusHandler);
        focusHandler = null;
    }
    if (mouseLeaveHandler) {
        document.removeEventListener("mouseleave", mouseLeaveHandler);
        mouseLeaveHandler = null;
    }
    if (mouseEnterHandler) {
        document.removeEventListener("mouseenter", mouseEnterHandler);
        mouseEnterHandler = null;
    }
    if (visibilityHandler) {
        document.removeEventListener("visibilitychange", visibilityHandler);
        visibilityHandler = null;
    }
    document.documentElement.classList.remove("dm-cursor-unfocused");
    if (mouseRafId !== null) {
        cancelAnimationFrame(mouseRafId);
        mouseRafId = null;
    }
    if (rendererStallRecoveryTimer) {
        clearTimeout(rendererStallRecoveryTimer);
        rendererStallRecoveryTimer = null;
    }
    if (mousemoveHandler) {
        window.removeEventListener("mousemove", mousemoveHandler);
        mousemoveHandler = null;
    }
    if (fullscreenHandler) {
        document.removeEventListener("fullscreenchange", fullscreenHandler);
        fullscreenHandler = null;
    }
    cursorEl?.remove();
    cursorEl = null;
    smokeContainer?.remove();
    smokeContainer = null;
}

function CursorSettingsAbout() {
    const currentSkin = (settings.store.skin || "off") as CursorSkin | "off";
    const [selected, setSelected] = React.useState<CursorSkin | "off">(currentSkin);

    const skins: { id: CursorSkin | "off"; name: string; tier: string }[] = [
        { id: "off", name: "Off (Default)", tier: "Default" },
        { id: "dragonsword", name: "Dragon Sword", tier: "FREE" },
        { id: "sharingan", name: "Sharingan", tier: "MAXXER" },
        { id: "rinnegan", name: "Rinnegan", tier: "MAXXER" },
        { id: "rasengan", name: "Rasengan", tier: "MAXXER" },
        { id: "chidori", name: "Chidori", tier: "MAXXER" },
        { id: "stiiizy", name: "Stiiizy", tier: "MAXXER" }
    ];

    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10, color: "var(--header-primary)" }}>
                Click Any Skin to Equip:
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 10 }}>
                {skins.map(s => {
                    const isEquipped = selected === s.id;
                    return (
                        <div
                            key={s.id}
                            onClick={() => {
                                setSelected(s.id);
                                settings.store.skin = s.id;
                                applySkin(s.id);
                            }}
                            style={{
                                padding: "10px 12px",
                                borderRadius: 8,
                                border: isEquipped ? "2px solid #5865F2" : "1px solid var(--border-subtle)",
                                background: isEquipped ? "rgba(88, 101, 242, 0.18)" : "var(--background-secondary)",
                                cursor: "pointer",
                                textAlign: "center",
                                transition: "all 0.15s ease",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 6,
                                position: "relative"
                            }}
                        >
                            <div
                                style={{ height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}
                            >
                                {s.id === "off" ? (
                                    <span style={{ fontSize: 26 }}>🖱️</span>
                                ) : (
                                    <div dangerouslySetInnerHTML={{ __html: CURSOR_SVGS[s.id as CursorSkin] }} />
                                )}
                            </div>
                            <div
                                style={{
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: isEquipped ? "#5865F2" : "var(--text-normal)"
                                }}
                            >
                                {s.name}
                            </div>
                            <span
                                style={{
                                    fontSize: 10,
                                    fontWeight: 600,
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    background: isEquipped
                                        ? "#5865F2"
                                        : s.tier === "FREE"
                                          ? "rgba(74, 222, 128, 0.2)"
                                          : s.tier === "MAXXER"
                                            ? "rgba(168, 85, 247, 0.2)"
                                            : "rgba(255,255,255,0.1)",
                                    color: isEquipped
                                        ? "#ffffff"
                                        : s.tier === "FREE"
                                          ? "#4ade80"
                                          : s.tier === "MAXXER"
                                            ? "#c084fc"
                                            : "var(--text-muted)"
                                }}
                            >
                                {isEquipped ? "✓ EQUIPPED" : s.tier}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default definePlugin({
    name: "DMCursor",
    description:
        "Custom anime cursors ported from the maxxer suite (clipmaxxing/dropmap origin). Six skins — Sharingan, Rinnegan, Rasengan, Chidori, Dragon Sword, Stiiizy (smoke trail). Pick via settings; toggling the plugin off restores Discord's default cursor.",
    authors: [{ name: "Diggy", id: 0n }],
    settings,
    settingsAboutComponent: CursorSettingsAbout,
    startAt: StartAt.DOMContentLoaded,

    start() {
        style = createAndAppendStyle("dm-cursor-style", managedStyleRootNode);
        style.textContent = CURSOR_CSS;
        tournamentModeHandler = () => {
            if (tournamentModeActive()) {
                teardownTracking();
                deactivate();
            } else {
                applySkin(settings.store.skin as CursorSkin | "off");
            }
        };
        window.addEventListener("discordmaxxer:tournament-mode-changed", tournamentModeHandler);
        applySkin(settings.store.skin as CursorSkin | "off");
    },

    stop() {
        if (tournamentModeHandler) {
            window.removeEventListener("discordmaxxer:tournament-mode-changed", tournamentModeHandler);
            tournamentModeHandler = null;
        }
        teardownTracking();
        deactivate();
        style?.remove();
    }
});
