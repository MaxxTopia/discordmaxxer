/*
 * Coordinates the two Discordmaxxer-owned local activities.
 *
 * Discord renders one current activity in the profile popout. Playlistmaxxing
 * should take that slot only while it has a real track to show, then hand it
 * back to DMPresence when playback stops. Keep the coordinator vendor-neutral
 * and in-memory; it is only process-local UI state, never account data.
 */

type ActivityCoordinator = {
    playlistActive: boolean;
    suspendDMPresence?: () => void;
    restoreDMPresence?: () => void;
};

const coordinator = ((globalThis as any).__discordmaxxerActivityCoordinator ||= {
    playlistActive: false
}) as ActivityCoordinator;

export function isPlaylistmaxxingPresenceActive(): boolean {
    return coordinator.playlistActive;
}

export function setPlaylistmaxxingPresenceActive(active: boolean): void {
    if (coordinator.playlistActive === active) return;
    coordinator.playlistActive = active;
    if (active) coordinator.suspendDMPresence?.();
    else coordinator.restoreDMPresence?.();
}

export function registerDMPresenceCoordinator(suspend: () => void, restore: () => void): () => void {
    coordinator.suspendDMPresence = suspend;
    coordinator.restoreDMPresence = restore;

    if (coordinator.playlistActive) suspend();

    return () => {
        if (coordinator.suspendDMPresence === suspend) coordinator.suspendDMPresence = undefined;
        if (coordinator.restoreDMPresence === restore) coordinator.restoreDMPresence = undefined;
    };
}
