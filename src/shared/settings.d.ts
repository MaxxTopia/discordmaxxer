/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Rectangle } from "electron";

export interface Settings {
    discordBranch?: "stable" | "canary" | "ptb";
    transparencyOption?: "none" | "mica" | "tabbed" | "acrylic";
    tray?: boolean;
    minimizeToTray?: boolean;
    autoStartMinimized?: boolean;
    openLinksWithElectron?: boolean;
    staticTitle?: boolean;
    enableMenu?: boolean;
    disableSmoothScroll?: boolean;
    hardwareAcceleration?: boolean;
    hardwareVideoAcceleration?: boolean;
    /** Retained for migration from the removed experimental smart-visuals setting. */
    cosmeticAnimationBudget?: "full";
    arRPC?: boolean;
    appBadge?: boolean;
    enableTaskbarFlashing?: boolean;
    disableMinSize?: boolean;
    clickTrayToShowHide?: boolean;
    customTitleBar?: boolean;

    enableSplashScreen?: boolean;
    splashTheming?: boolean;
    splashColor?: string;
    splashBackground?: string;
    splashPixelated?: boolean;

    // When true, use Chromium's Windows Graphics Capture path for WebRTC
    // screenshare. This is the recommended default because it can capture
    // exclusive-fullscreen games that the legacy capturer may present as blank.
    // It may capture a restored window while another app is on top, but
    // minimized windows cannot be captured. Set explicitly to false to opt out
    // to the legacy capturer if a driver or older Electron build needs it.
    // Requires a full app restart. An omitted value uses the WGC default.
    screenshareForceWgc?: boolean;

    // When ON, screenshare audio tries to capture only the selected Windows
    // window's owning process tree. If native capture is unavailable, the
    // share continues video-only instead of retaining system loopback that
    // could contain call audio. Omitted values use the enabled default; an
    // explicit false opts out. Takes effect on the next share.
    screensharePerWindowAudio?: boolean;

    // When ON, run the microphone through an in-app RNNoise (WebAssembly)
    // noise-suppression filter before Discord receives it. Discord's own Krisp
    // is a native module that can't load in a Vesktop-based client, so this is
    // the standalone-client replacement for background-noise removal. On by
    // default; takes effect the next time the mic is acquired (reconnect voice).
    micNoiseSuppression?: boolean;

    spellCheckLanguages?: string[];

    audio?: {
        workaround?: boolean;

        deviceSelect?: boolean;
        granularSelect?: boolean;

        ignoreVirtual?: boolean;
        ignoreDevices?: boolean;
        ignoreInputMedia?: boolean;

        onlySpeakers?: boolean;
        onlyDefaultSpeakers?: boolean;
    };
}

export interface State {
    maximized?: boolean;
    minimized?: boolean;
    windowBounds?: Rectangle;

    firstLaunch?: boolean;
    discordmaxxerSkipTips?: boolean;

    steamOSLayoutVersion?: number;
    linuxAutoStartEnabled?: boolean;

    vencordDir?: string;

    updater?: {
        ignoredVersion?: string;
        snoozeUntil?: number;
        snoozedVersion?: string;
    };

    /** Discordmaxxer — MAXXER++ "beta builds" perk. When true,
     *  electron-updater accepts prerelease GitHub releases (vX.Y.Z-beta.N) */
    allowPrerelease?: boolean;

    /** True only while the Chrome window-occlusion policy was created by Discordmaxxer. */
    chromeWindowOcclusionPolicyManaged?: boolean;

    /**
     * Set only after the startup compositor watchdog has proved that the
     * software renderer is the reliable path on this machine. This is an
     * internal recovery hint, not the user's hardware-acceleration setting.
     */
    automaticHardwareAccelerationFallback?: boolean;
}
