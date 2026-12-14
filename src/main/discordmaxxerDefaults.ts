/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Discordmaxxer — defaults seeder
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Seeds the Vencord settings.json on first launch with all of the
 * Discordmaxxer-recommended plugins enabled. On subsequent launches, only
 * adds plugins the user has never seen (so we never override choices).
 */

import { existsSync, readFileSync, writeFileSync } from "fs";

import { VENCORD_SETTINGS_FILE } from "./constants";

const PLUGINS_DEFAULT_ON: string[] = [
    "FakeNitro",
    "MessageLogger",
    "ClearURLs",
    "AlwaysTrust",
    "ClientTheme",
    // FriendsSince removed 2026-07-08: deleted upstream in Vencord (Discord made
    // "friends since" a native profile field), so the plugin no longer exists.
    "ImageZoom",
    "TypingTweaks",
    "RelationshipNotifier",
    "SilentTyping",
    "GifPaste",
    "StickerPaste",
    "VolumeBooster",
    "FixCodeblockGap",
    "NoReplyMention",
    // CopyStickerLinks was removed upstream; StickerPaste is the maintained
    // sticker-copy path and remains enabled above.
    "ValidReply",
    "BetterFolders",
    "BetterSettings",
    "MentionAvatars",
    "MoreQuickReactions",
    "NewGuildSettings",
    "NoF1",
    "PinDMs",
    "ReadAllNotificationsButton",
    "TextReplace",
    "ThemeAttributes",
    "WebKeybinds",
    "WebScreenShareFixes",
    // Use Vencord's real provider/search picker. BetterGifPicker only forced
    // the Favorites tab and made GIF search feel broken for new installs.
    "GifProviderSwitcher",
    "NotificationVolume", // separate 0–100% control for Discord notification/in-app sounds
    // Privacy / telemetry kill
    "NoTrack", // disables /science + /tracking analytics endpoints
    "DisableCallIdle", // stops auto-voice-disconnect after 5 min (saves a heartbeat round-trip on idle)
    // Discordmaxxer custom plugins
    "TournamentMode",
    "CompactView",
    "MassDelete",
    "DMBadge",
    "DMProfileFlair", // user-set custom banner / animated avatar / theme colors
    "DMWidget", // profile-board widgets and cross-client widget skins
    "DMProfileCosmetics", // profile-popout control skin + native cosmetic-safe local effects
    "DMTheme",
    "VideoBackground",
    "DMHub",
    "DMWelcome", // first-launch plugin tour + bundles + identity consent
    "DMCursor", // disabled-effect by default — user picks skin
    "DMPrivacy", // one-shot consent prompt to disable Discord telemetry
    "DMTrim", // hides Family Center / Nitro promos / HypeSquad
    "DMPresence", // broadcasts "Playing Discordmaxxer" rich-presence activity
    "DMGrant", // right-click → Grant tier (admin-only UI); cross-references local grants on view
    "DMVipClaim", // settings panel: redeem HWID-locked VIP code → unlocks MAXXER++ tier
    "DMTierFlair", // cross-user status flex: avatar ring, name tint, popout banner, founder gem
    "DMTyping", // MAXXER perk: [VIP]/[VIP+]/[MVP++] prefix in typing indicator
    "DMStreamMute", // local mute toggle for incoming screenshare audio (Ctrl+Shift+M)
    "DMVoiceKeybinds", // GLOBAL mute/deafen hotkeys that work in a fullscreen game (Ctrl+Alt+M / Ctrl+Alt+D)
    "DMMicMonitor", // opt-in outgoing microphone boost plus local sidetone + level meter; screen-share audio is untouched
    "DMVoiceGuard", // safeguard: surfaces a banner when voice silently fails (e.g. Discord change the build can't handle)
    "DMTranslate", // right-click any message -> translate; no helper app or download
    "DMEmoji", // local animated emoji library & chat attachment button
    "DMBeta", // MAXXER++ perk: opt-in beta channel for prerelease GitHub tags
    "DMVotes", // MAXXER++ perk: panel for voting on candidate features (polls in #vip-chat)
    "SpotifyControls", // Spotify mini-player above the account panel with playback controls
    "PlaylistmaxxingPresence", // music.maxxtopia.com rich-presence listening card
    "PlaylistmaxxingControls" // Spotify-like account-panel controls via the optional local bridge
];

// Plugin settings are stored alongside `enabled` in Vencord's settings.json.
// Klipy is the native Discord-backed provider and does not require us to ship
// a third-party API key to every Discordmaxxer user. Users can still change
// providers from the plugin settings if they have an approved provider setup.
const PLUGIN_SETTINGS_DEFAULTS: Record<string, Record<string, unknown>> = {
    GifProviderSwitcher: { provider: "klipy" }
};

function seededPluginDefaults(name: string): Record<string, unknown> {
    return {
        enabled: true,
        ...(PLUGIN_SETTINGS_DEFAULTS[name] ?? {})
    };
}

const VENCORD_DEFAULTS = {
    // Vencord's own auto-updater is OFF by default in Discordmaxxer because
    // it pulls fresh upstream Vencord source which silently undoes our
    // rebrand patches (donate card returns, "Vencord" labels reappear,
    // settings tab unrebrands). Discordmaxxer ships its own update channel
    // via electron-updater + GitHub Releases — that's the only updater
    // path users should be on. If a user explicitly flips these on, that's
    // their call, but the default is OFF.
    notifyAboutUpdates: false,
    autoUpdate: false,
    autoUpdateNotification: false,
    useQuickCss: true,
    themeLinks: [],
    enabledThemes: [],
    frameless: false,
    transparent: false,
    winCtrlQ: false,
    macosVibrancyStyle: null,
    disableMinSize: false,
    winNativeTitleBar: false,
    plugins: Object.fromEntries(PLUGINS_DEFAULT_ON.map(name => [name, seededPluginDefaults(name)]))
};

// Tracks plugins WE force-disabled via the remote kill-switch, remembering each
// plugin's prior `enabled` state so we can restore it exactly when the incident
// is lifted (never clobber a user's own choice). Shape: { [name]: priorEnabled }.
const REMOTE_KILL_KEY = "discordmaxxerRemoteKill";

/**
 * Emergency remote kill-switch (client side of the failover system). Given the
 * list of plugins the resilience worker is currently disabling, force each OFF
 * in the Vencord settings BEFORE Vencord initialises this launch — so a single
 * bad plugin can be rolled off every install WITHOUT a new release. When a
 * plugin leaves the list, its prior enabled state is restored. Fail-open: any
 * error leaves settings untouched (the safety system must never be the outage).
 */
export function applyRemotelyDisabledPlugins(disabled: string[]): void {
    try {
        const list = Array.isArray(disabled) ? disabled.filter(n => typeof n === "string" && n) : [];
        const settings = readSettingsSafe();
        if (settings === null) return; // no settings yet (true first launch) — nothing to disable

        const plugins: Record<string, any> = settings.plugins ?? {};
        const killMap: Record<string, boolean> =
            settings[REMOTE_KILL_KEY] && typeof settings[REMOTE_KILL_KEY] === "object"
                ? { ...settings[REMOTE_KILL_KEY] }
                : {};
        let changed = false;

        // 1. Restore plugins we killed that are no longer on the remote list.
        for (const name of Object.keys(killMap)) {
            if (!list.includes(name)) {
                plugins[name] = { ...(plugins[name] ?? {}), enabled: killMap[name] };
                delete killMap[name];
                changed = true;
            }
        }
        // 2. Kill plugins on the remote list (remember prior state on first kill;
        //    re-assert OFF if the user flipped it back on while still killed).
        for (const name of list) {
            if (!(name in killMap)) {
                killMap[name] = plugins[name]?.enabled ?? false;
            }
            if (plugins[name]?.enabled !== false) {
                plugins[name] = { ...(plugins[name] ?? {}), enabled: false };
                changed = true;
            }
        }

        if (!changed) return;
        settings.plugins = plugins;
        settings[REMOTE_KILL_KEY] = killMap;
        writeFileSync(VENCORD_SETTINGS_FILE, JSON.stringify(settings, null, 4));
        console.log(`[Discordmaxxer] Remote kill-switch: ${list.length} plugin(s) disabled.`);
    } catch (e) {
        // fail-open — a bug here must never block launch
        console.warn("[Discordmaxxer] applyRemotelyDisabledPlugins failed (ignored):", e);
    }
}

function readSettingsSafe(): Record<string, any> | null {
    try {
        if (!existsSync(VENCORD_SETTINGS_FILE)) return null;
        const raw = readFileSync(VENCORD_SETTINGS_FILE, "utf-8");
        return JSON.parse(raw);
    } catch (e) {
        console.warn("[Discordmaxxer] Failed to read Vencord settings.json:", e);
        return null;
    }
}

// Tracks which plugins Discordmaxxer has explicitly set as default-on. The key
// distinguishes "Vencord auto-wrote enabled:false on init" from "user toggled
// off". Once a plugin is in this list, we never touch its enabled state again.
const SEEDED_KEY = "discordmaxxerSeededPlugins";

// Older Discordmaxxer releases seeded BetterGifPicker, whose only behavior
// was forcing Favorites open. Migrate that old Discordmaxxer default off once
// so existing installs get the new search-first experience too. The marker
// prevents us from touching a user's later choice on every launch.
const LEGACY_GIF_DEFAULT_MIGRATION_KEY = "discordmaxxerGifSearchDefaultsMigrated_v1";

export function seedDiscordmaxxerDefaults() {
    const existing = readSettingsSafe();

    // True first launch — no settings.json exists at all.
    if (existing === null) {
        const defaults = {
            ...VENCORD_DEFAULTS,
            [SEEDED_KEY]: [...PLUGINS_DEFAULT_ON]
        };
        try {
            writeFileSync(VENCORD_SETTINGS_FILE, JSON.stringify(defaults, null, 4));
            console.log(`[Discordmaxxer] First-launch seed: enabled ${PLUGINS_DEFAULT_ON.length} default plugins.`);
        } catch (e) {
            console.error("[Discordmaxxer] Failed to write default Vencord settings.json:", e);
        }
        return;
    }

    // Migration / new-default application path.
    const plugins = existing.plugins ?? {};
    const seeded: string[] = Array.isArray(existing[SEEDED_KEY]) ? [...existing[SEEDED_KEY]] : [];

    let added = 0;
    for (const name of PLUGINS_DEFAULT_ON) {
        if (seeded.includes(name)) continue; // user has had the chance — leave alone
        // This plugin has not been seeded yet, so it has not been presented
        // as a Discordmaxxer default. Enable it now, while preserving any
        // provider value already present in the settings file.
        plugins[name] = { ...seededPluginDefaults(name), ...(plugins[name] ?? {}), enabled: true };
        seeded.push(name);
        added++;
    }

    let legacyGifChanged = false;
    if (!existing[LEGACY_GIF_DEFAULT_MIGRATION_KEY]) {
        // BetterGifPicker was one of our own seeded defaults in the previous
        // release. Disable that legacy default once, while leaving the entry
        // intact so the user can still re-enable it manually if desired.
        if (seeded.includes("BetterGifPicker") && plugins.BetterGifPicker?.enabled !== false) {
            plugins.BetterGifPicker = { ...(plugins.BetterGifPicker ?? {}), enabled: false };
            legacyGifChanged = true;
        }
        existing[LEGACY_GIF_DEFAULT_MIGRATION_KEY] = true;
        legacyGifChanged = true;
    }

    // Forced overrides that ALWAYS reapply on launch (not respected as user
    // preferences). Vencord's auto-updater silently pulls upstream files
    // that undo our rebrand patches — keeping it OFF is structural to the
    // product, not a default the user gets to toggle. If a user wants
    // Vencord-style updates, they can install Vesktop directly.
    const FORCED_OFF_FLAG = "discordmaxxerForcedDefaultsApplied_v1";
    let forcedChanged = false;
    if (!existing[FORCED_OFF_FLAG]) {
        for (const key of ["notifyAboutUpdates", "autoUpdate", "autoUpdateNotification"] as const) {
            if (existing[key] !== false) {
                existing[key] = false;
                forcedChanged = true;
            }
        }
        existing[FORCED_OFF_FLAG] = true;
    }

    if (added === 0 && !forcedChanged && !legacyGifChanged) return;

    existing.plugins = plugins;
    existing[SEEDED_KEY] = seeded;
    try {
        writeFileSync(VENCORD_SETTINGS_FILE, JSON.stringify(existing, null, 4));
        console.log(
            `[Discordmaxxer] Applied ${added} new default(s)` +
                `${legacyGifChanged ? "; migrated GIF picker defaults" : ""}` +
                "; future user toggles will be respected."
        );
    } catch (e) {
        console.error("[Discordmaxxer] Failed to update Vencord settings.json:", e);
    }
}
