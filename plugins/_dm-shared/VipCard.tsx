/*
 * Discordmaxxer — Hypixel-style VIP tier card
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Replaces Vencord's <SpecialCard> donation slot with a 4-tier ladder
 * styled after OG Hypixel 2016 ranks. The ladder shows all tiers, with
 * the user's current tier highlighted, owned tiers checkmarked, and a
 * CTA pointing at maxxtopia.com/discordmaxxer/vip for the next tier up.
 *
 * Color palette (verified against Minecraft chat colors §a/§b/§c/§6):
 *   FREE        gray   #9aa1ad  (placeholder; not a Hypixel color)
 *   MAXXER      green  #55FF55  (Hypixel [VIP])
 *   MAXXER+     aqua   #55FFFF  (Hypixel [MVP])
 *   MAXXER++    metallic gold #F3D27A (with ruby-red #D94A58 "+")
 *
 * Imported by the rebrand patch in overlay-scripts/rebrand-vencord.mjs,
 * which replaces the SpecialCard JSX in vencord-src's vencord settings tab.
 */

import { React } from "@webpack/common";

import { getMyTier, Tier, TIER_LABELS } from "./vip";

interface TierVisual {
    tier: Tier;
    bracketColor: string;
    plusColor: string | null;
    perks: string[];
    priceLabel: string;
}

const LADDER: TierVisual[] = [
    {
        tier: Tier.FREE,
        bracketColor: "#9aa1ad",
        plusColor: null,
        perks: [
            "57 curated plugins · 5 free themes",
            "Tournament Mode · Hub panel · Widget Mode",
            "1 playable video bg · 1 full-quality animated banner · 1 full-quality animated avatar · profile colors"
        ],
        priceLabel: "Free forever"
    },
    {
        tier: Tier.MAXXER,
        bracketColor: "#55FF55",
        plusColor: null,
        perks: [
            "Typing prefix · avatar ring",
            "5 animated cursor skins",
            "5 saved video bg slots · premium status cosmetics",
            "Cross-PC banner/avatar crop anchor (center · top · bottom)"
        ],
        priceLabel: "$4 / month"
    },
    {
        tier: Tier.MAXXER_PLUS,
        bracketColor: "#55FFFF",
        plusColor: null,
        perks: [
            "20 saved video bg slots · 3 exclusive themes",
            "Member list name glow · aqua name shimmer",
            "Show-whole-image fit · avatar scale (90% · 100% · 110%)"
        ],
        priceLabel: "$9 / month"
    },
    {
        tier: Tier.MAXXER_PLUS_PLUS,
        bracketColor: "#F3D27A",
        plusColor: "#D94A58",
        perks: [
            "Animated badge · selectable finish",
            "Voice channel name color · supporter credit",
            "Beta builds · unlimited video bg slots",
            "Cross-PC profile-media finishes (soft glow · scanline tint)"
        ],
        priceLabel: "$17 / month"
    }
];

const VIP_CARD_GOLD_CSS = `
@keyframes dm-vip-card-gold-pulse {
    0%, 100% {
          color: #F0C862;
          text-shadow: 0 1px 0 rgba(78, 46, 10, 0.95), 0 0 4px rgba(232, 177, 62, 0.30);
    }
    45% {
          color: #F6D078;
          text-shadow: 0 1px 0 rgba(78, 46, 10, 0.95), 0 0 6px rgba(238, 186, 72, 0.40);
    }
    55% {
          color: #FFDB8A;
          text-shadow: 0 1px 0 rgba(78, 46, 10, 0.95), 0 0 8px rgba(245, 199, 94, 0.48);
    }
}

.dm-vip-card-gold {
    animation: dm-vip-card-gold-pulse 2.8s ease-in-out infinite;
}

@keyframes dm-vip-card-plus-pulse {
    0%, 100% {
        color: #D94A58;
        text-shadow: 0 1px 0 rgba(52, 8, 14, 0.95), 0 0 4px rgba(217, 74, 88, 0.42);
    }
    50% {
        color: #F26B72;
        text-shadow: 0 1px 0 rgba(52, 8, 14, 0.95), 0 0 7px rgba(242, 107, 114, 0.62);
    }
}

.dm-vip-card-plus {
    color: #D94A58;
    animation: dm-vip-card-plus-pulse 2.8s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
    .dm-vip-card-gold {
        animation: none;
        color: #F0C862;
        text-shadow: 0 1px 0 rgba(78, 46, 10, 0.95), 0 0 4px rgba(232, 177, 62, 0.30);
    }
    .dm-vip-card-plus {
        animation: none;
        color: #D94A58;
        text-shadow: 0 1px 0 rgba(52, 8, 14, 0.95), 0 0 4px rgba(217, 74, 88, 0.42);
    }
}
`;

function rankPartClass(color: string): string | undefined {
    if (color === "#F3D27A") return "dm-vip-card-gold";
    if (color === "#D94A58") return "dm-vip-card-plus";
    return undefined;
}

function rankPartStyle(color: string, scale: number): React.CSSProperties {
    const isMaxxerPlusPlusGold = color === "#F3D27A";
    const isMaxxerPlusPlusRed = color === "#D94A58";
    if (isMaxxerPlusPlusGold || isMaxxerPlusPlusRed) {
        return {
            // The class supplies the animated tier color and glow. Keep the
            // inline style limited to weight so the pulse remains readable.
            fontWeight: 700
        };
    }
    return {
        color,
        textShadow: `0 0 ${10 * scale}px ${color}66, 0 1px 0 #000`
    };
}

function rankBracket(label: string, bracketColor: string, plusColor: string | null, scale = 1) {
    // Render "[NAME]" with optional differently-colored "+" runs (Hypixel-style).
    const text = `[${label}]`;
    if (!plusColor || !label.includes("+")) {
        return (
            <span
                className={rankPartClass(bracketColor)}
                style={{
                    fontFamily: '"Tungsten Bold", "Bebas Neue", "Oswald", "Arial Black", sans-serif',
                    fontSize: `${22 * scale}px`,
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                    whiteSpace: "nowrap",
                    ...rankPartStyle(bracketColor, scale)
                }}
            >
                {text}
            </span>
        );
    }
    // Split letters: bracket+letters in bracketColor, "+" runs in plusColor.
    const parts: React.ReactNode[] = [];
    let buf = "";
    let bufColor: string | null = null;
    let i = 0;
    for (const ch of text) {
        const targetColor = ch === "+" ? plusColor : bracketColor;
        if (bufColor !== null && bufColor !== targetColor) {
            parts.push(
                <span key={i++} className={rankPartClass(bufColor)} style={rankPartStyle(bufColor, scale)}>
                    {buf}
                </span>
            );
            buf = "";
        }
        buf += ch;
        bufColor = targetColor;
    }
    if (buf && bufColor) {
        parts.push(
            <span key={i++} className={rankPartClass(bufColor)} style={rankPartStyle(bufColor, scale)}>
                {buf}
            </span>
        );
    }
    return (
        <span
            style={{
                fontFamily: '"Tungsten Bold", "Bebas Neue", "Oswald", "Arial Black", sans-serif',
                fontSize: `${22 * scale}px`,
                fontWeight: 700,
                letterSpacing: "0.02em",
                whiteSpace: "nowrap"
            }}
        >
            {parts}
        </span>
    );
}

export function DiscordmaxxerVipCard() {
    const currentTier = getMyTier();
    const currentVisual = LADDER.find(l => l.tier === currentTier) ?? LADDER[0];
    const nextVisual = LADDER.find(l => l.tier === currentTier + 1) ?? null;

    const heading =
        currentTier === Tier.MAXXER_PLUS_PLUS
            ? "Thanks for going MAXXER++."
            : currentTier === Tier.FREE
              ? "Welcome to Discordmaxxer."
              : `You're ${TIER_LABELS[currentTier]}.`;

    const sub =
        currentTier === Tier.MAXXER_PLUS_PLUS
            ? "Every tier-locked feature is unlocked. Thanks for going MAXXER++."
            : nextVisual
              ? `Next: ${TIER_LABELS[nextVisual.tier]} — ${nextVisual.perks.slice(0, 2).join(", ")}.`
              : "";

    const ctaText = nextVisual ? `Upgrade to ${TIER_LABELS[nextVisual.tier]}` : "View VIP perks";
    const ctaUrl = "https://maxxtopia.com/discordmaxxer/vip";

    return (
        <div
            style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                padding: "20px 22px",
                marginBottom: "20px",
                borderRadius: "12px",
                // Hypixel-style dark navy gradient background, subtle depth
                background: "linear-gradient(135deg, #0e1330 0%, #1a1e3d 50%, #0e1330 100%)",
                border: `1px solid ${currentVisual.bracketColor}33`,
                boxShadow: `0 0 0 1px ${currentVisual.bracketColor}1a inset, 0 8px 28px ${currentVisual.bracketColor}15`,
                overflow: "hidden"
            }}
        >
            <style>{VIP_CARD_GOLD_CSS}</style>
            {/* Top accent bar in current tier color */}
            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "3px",
                    background: `linear-gradient(90deg, transparent, ${currentVisual.bracketColor}, transparent)`,
                    opacity: 0.7
                }}
            />

            <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                {rankBracket(TIER_LABELS[currentTier], currentVisual.bracketColor, currentVisual.plusColor, 1.4)}
                <div style={{ display: "flex", flexDirection: "column", gap: "3px", flex: 1, minWidth: "200px" }}>
                    <div
                        style={{
                            fontSize: "18px",
                            fontWeight: 600,
                            color: "#fff",
                            letterSpacing: "0.005em"
                        }}
                    >
                        {heading}
                    </div>
                    {sub && <div style={{ fontSize: "13px", color: "#bcc3d3", lineHeight: 1.4 }}>{sub}</div>}
                </div>
            </div>

            {/* Ladder rows */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                    background: "rgba(0, 0, 0, 0.18)",
                    border: "1px solid rgba(255, 255, 255, 0.04)",
                    borderRadius: "8px",
                    padding: "8px",
                    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
                    fontSize: "12.5px"
                }}
            >
                {LADDER.map(row => {
                    const owned = row.tier <= currentTier;
                    const isCurrent = row.tier === currentTier;
                    return (
                        <div
                            key={row.tier}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                padding: "8px 10px",
                                borderRadius: "5px",
                                background: isCurrent
                                    ? `${row.bracketColor}1a`
                                    : owned
                                      ? "rgba(255, 255, 255, 0.025)"
                                      : "transparent",
                                border: isCurrent ? `1px solid ${row.bracketColor}66` : "1px solid transparent",
                                opacity: owned || isCurrent ? 1 : 0.55,
                                transition: "all 0.15s ease"
                            }}
                        >
                            <div style={{ minWidth: "110px", flexShrink: 0 }}>
                                {rankBracket(TIER_LABELS[row.tier], row.bracketColor, row.plusColor, 0.85)}
                            </div>
                            <div
                                style={{
                                    flex: 1,
                                    color: owned ? "#dde2ee" : "#8a91a3",
                                    lineHeight: 1.35
                                }}
                            >
                                {row.perks.join(" · ")}
                            </div>
                            <div
                                style={{
                                    fontSize: "11px",
                                    color: isCurrent ? row.bracketColor : "#6c7180",
                                    fontWeight: isCurrent ? 600 : 400,
                                    whiteSpace: "nowrap"
                                }}
                            >
                                {owned ? (isCurrent ? "★ ACTIVE" : "✓ owned") : row.priceLabel}
                            </div>
                        </div>
                    );
                })}
            </div>

            {currentTier !== Tier.MAXXER_PLUS_PLUS && (
                <a
                    href={ctaUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{
                        alignSelf: "flex-start",
                        padding: "9px 18px",
                        borderRadius: "6px",
                        fontSize: "13.5px",
                        fontWeight: 600,
                        color: "#0e1330",
                        background: `linear-gradient(135deg, ${nextVisual?.bracketColor ?? "#fff"}, ${nextVisual?.bracketColor ?? "#fff"}cc)`,
                        textDecoration: "none",
                        boxShadow: `0 0 18px ${nextVisual?.bracketColor ?? "#fff"}55`,
                        cursor: "pointer",
                        letterSpacing: "0.02em",
                        textTransform: "uppercase"
                    }}
                >
                    {ctaText} →
                </a>
            )}

            {/* Founder strip — a clear one-time lifetime offer for the first 33 supporters. */}
            <div
                style={{
                    position: "relative",
                    marginTop: "4px",
                    padding: "14px 16px",
                    borderRadius: "10px",
                    background: "linear-gradient(135deg, rgba(226,91,255,0.14) 0%, rgba(0,212,255,0.08) 100%)",
                    border: "1px solid rgba(226,91,255,0.48)",
                    boxShadow: "0 0 0 1px rgba(0,212,255,0.12) inset, 0 6px 22px rgba(226,91,255,0.17)"
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                    <span
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "44px",
                            height: "44px",
                            borderRadius: "50%",
                            background: "radial-gradient(circle at 30% 30%, #f4d4ff, #e25bff 60%, #4a1671 100%)",
                            boxShadow:
                                "0 0 14px rgba(226,91,255,0.65), 0 0 24px rgba(0,212,255,0.22), inset 0 0 6px rgba(255,255,255,0.35)",
                            fontFamily: '"Tungsten Bold","Bebas Neue","Oswald","Arial Black",sans-serif',
                            fontSize: "18px",
                            fontWeight: 800,
                            color: "#190b2e",
                            letterSpacing: "0.02em",
                            flexShrink: 0
                        }}
                        title="Founder badge"
                    >
                        #
                    </span>
                    <div style={{ flex: 1, minWidth: "200px" }}>
                        <div style={{ fontSize: "14px", fontWeight: 700, color: "#f4d4ff", letterSpacing: "0.01em" }}>
                            Founder · first 33 slots only
                        </div>
                        <div style={{ fontSize: "12px", color: "#cbd0e0", marginTop: "3px", lineHeight: 1.4 }}>
                            $67 once → lifetime MAXXER+ on your account · numbered Founder badge #1–#33 ·
                            <strong style={{ color: "#8feaff" }}> no monthly charge</strong>.
                        </div>
                    </div>
                </div>
                <div
                    style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", flexWrap: "wrap" }}
                >
                    <a
                        href="https://maxxtopia.com/discordmaxxer/vip#founder"
                        target="_blank"
                        rel="noreferrer noopener"
                        style={{
                            padding: "8px 16px",
                            borderRadius: "6px",
                            fontSize: "12.5px",
                            fontWeight: 700,
                            color: "#190b2e",
                            background: "linear-gradient(135deg, #e25bff, #00d4ff)",
                            textDecoration: "none",
                            boxShadow: "0 0 16px rgba(226,91,255,0.45)",
                            letterSpacing: "0.04em",
                            textTransform: "uppercase"
                        }}
                    >
                        Claim a Founder slot →
                    </a>
                    <span
                        style={{
                            fontSize: "11px",
                            color: "#8a91a3",
                            fontFamily: "ui-monospace,Menlo,Consolas,monospace"
                        }}
                    >
                        One payment. No auto-renewal.
                    </span>
                </div>
            </div>
        </div>
    );
}
