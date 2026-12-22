#!/usr/bin/env bash
# Discordmaxxer CI -> DM Diggy via the Maxxtopia "Maxx" bot.
# Reuses the suite alert path (see memory reference-suite-monitor-and-bot-alerts):
# the bot opens a DM channel with Diggy and posts a message. Used by the Release,
# upstream-watch, and auto-rebump workflows so a human is PINGED when something
# needs attention even if nobody is watching GitHub.
#
# Usage:  MAXX_BOT_TOKEN=<bot token> scripts/notify-maxx.sh "message text"
# Secret: GitHub repo secret MAXX_BOT_TOKEN (the Maxxtopia bot token).
#         Set once: gh secret set MAXX_BOT_TOKEN -R MaxxTopia/discordmaxxer
#
# By default, a broken/disabled alert path does not fail the caller. Set
# MAXX_BOT_REQUIRED=1 for a workflow where a missing DM must be visible as a
# failed step. If the token isn't set in optional mode, it no-ops with a log
# line. ASCII only (Discord curl mangles unicode in inline JSON; we build JSON
# with jq to be safe).
set -uo pipefail

MSG="${1:-${MSG:-}}"
TOKEN="${MAXX_BOT_TOKEN:-}"
USER_ID="${DIGGY_USER_ID:-426146621424664586}"
API="${MAXX_BOT_API:-https://discord.com/api/v10}"
REQUIRED="${MAXX_BOT_REQUIRED:-0}"

case "$REQUIRED" in
    0|1) ;;
    *)
        echo "[notify-maxx] MAXX_BOT_REQUIRED must be 0 or 1; got '$REQUIRED'." >&2
        exit 2
        ;;
esac

fail_alert() {
    local reason="$1"
    echo "[notify-maxx] $reason" >&2
    if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
        echo "::warning title=Maxxbot alert delivery::$reason"
    fi
    if [ "$REQUIRED" = "1" ]; then
        exit 1
    fi
    exit 0
}

if [ -z "$TOKEN" ]; then
    fail_alert "MAXX_BOT_TOKEN not set; skipping alert (set it: gh secret set MAXX_BOT_TOKEN -R MaxxTopia/discordmaxxer)."
fi
if [ -z "$MSG" ]; then
    fail_alert "no message provided; skipping."
fi
if ! command -v jq >/dev/null 2>&1; then
    fail_alert "jq not available; cannot safely encode the Discord request."
fi
if ! command -v curl >/dev/null 2>&1; then
    fail_alert "curl not available; cannot contact Discord."
fi
if ! command -v mktemp >/dev/null 2>&1; then
    fail_alert "mktemp not available; cannot safely capture the Discord response."
fi

# Keep API responses out of the log, but retain them long enough to validate
# both HTTP status and the IDs Discord returned. This makes a green workflow
# distinguish an actually delivered DM from a request that only looked clean.
DM_RESPONSE="$(mktemp)" || fail_alert "could not create a temporary response file."
SEND_RESPONSE="$(mktemp)" || fail_alert "could not create a temporary response file."
DM_ERROR="$(mktemp)" || fail_alert "could not create a temporary error file."
SEND_ERROR="$(mktemp)" || fail_alert "could not create a temporary error file."
cleanup() {
    rm -f "$DM_RESPONSE" "$SEND_RESPONSE" "$DM_ERROR" "$SEND_ERROR"
}
trap cleanup EXIT

curl_common=(--silent --show-error --retry 2 --retry-delay 1 --connect-timeout 10 --max-time 30)

# 1) Open (idempotent) the bot<->Diggy DM channel.
if ! DM_STATUS=$(curl "${curl_common[@]}" -X POST "$API/users/@me/channels" \
    -H "Authorization: Bot $TOKEN" -H "Content-Type: application/json" \
    -d "$(jq -n --arg r "$USER_ID" '{recipient_id:$r}')" \
    -o "$DM_RESPONSE" -w '%{http_code}' 2>"$DM_ERROR"); then
    fail_alert "could not reach Discord while opening the DM channel."
fi
if ! [[ "$DM_STATUS" =~ ^2[0-9][0-9]$ ]]; then
    DM_CODE=$(jq -r '.code // empty' "$DM_RESPONSE" 2>/dev/null || true)
    if [ -n "$DM_CODE" ]; then
        fail_alert "Discord rejected the DM-channel request (HTTP $DM_STATUS, code $DM_CODE)."
    fi
    fail_alert "Discord rejected the DM-channel request (HTTP $DM_STATUS)."
fi
if ! CH=$(jq -er '.id // empty' "$DM_RESPONSE" 2>/dev/null); then
    fail_alert "Discord returned success for the DM-channel request without a channel ID."
fi
if ! [[ "$CH" =~ ^[0-9]+$ ]]; then
    fail_alert "Discord returned an invalid DM channel ID."
fi

# 2) Send the message.
if ! SEND_STATUS=$(curl "${curl_common[@]}" -X POST "$API/channels/$CH/messages" \
    -H "Authorization: Bot $TOKEN" -H "Content-Type: application/json" \
    -d "$(jq -n --arg c "$MSG" '{content:$c}')" \
    -o "$SEND_RESPONSE" -w '%{http_code}' 2>"$SEND_ERROR"); then
    fail_alert "could not reach Discord while sending the DM."
fi
if ! [[ "$SEND_STATUS" =~ ^2[0-9][0-9]$ ]]; then
    SEND_CODE=$(jq -r '.code // empty' "$SEND_RESPONSE" 2>/dev/null || true)
    if [ -n "$SEND_CODE" ]; then
        fail_alert "Discord rejected the DM send request (HTTP $SEND_STATUS, code $SEND_CODE)."
    fi
    fail_alert "Discord rejected the DM send request (HTTP $SEND_STATUS)."
fi
if ! MESSAGE_ID=$(jq -er '.id // empty' "$SEND_RESPONSE" 2>/dev/null); then
    fail_alert "Discord returned success for the DM send request without a message ID."
fi
if ! [[ "$MESSAGE_ID" =~ ^[0-9]+$ ]]; then
    fail_alert "Discord returned an invalid message ID."
fi

echo "[notify-maxx] alert sent to Diggy (channel=$CH message=$MESSAGE_ID)."
if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
    echo "::notice title=Maxxbot alert delivered::Discord accepted the DM (channel=$CH, message=$MESSAGE_ID)."
fi
exit 0
