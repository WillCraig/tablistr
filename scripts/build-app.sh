#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

usage() {
  echo "Usage: $0 [--install]" >&2
}

INSTALL=false
case "${1:-}" in
  "") ;;
  --install) INSTALL=true ;;
  -h|--help) usage; exit 0 ;;
  *) usage; exit 2 ;;
esac

TEAM_ID="${DEVELOPMENT_TEAM:-R956U7L6NL}"
BUILD_DIR="$PWD/build"
DERIVED_DATA="$BUILD_DIR/DerivedData"
CONFIGURATION="${CONFIGURATION:-Release}"
LOG_FILE="$BUILD_DIR/xcodebuild.log"

mkdir -p "$BUILD_DIR"

echo "Building TabListr ($CONFIGURATION)…"
if ! xcodebuild \
  -project TabListr.xcodeproj \
  -scheme TabListr \
  -configuration "$CONFIGURATION" \
  -destination "platform=macOS" \
  -derivedDataPath "$DERIVED_DATA" \
  CODE_SIGN_STYLE=Automatic \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  build > "$LOG_FILE" 2>&1; then
  echo "Build failed. Last lines of $LOG_FILE:" >&2
  tail -n 30 "$LOG_FILE" >&2
  echo >&2
  echo "If code signing failed, open TabListr.xcodeproj, pick the TabListr target," >&2
  echo "and choose your own team under Signing & Capabilities (or set DEVELOPMENT_TEAM)." >&2
  exit 1
fi

APP_SOURCE="$DERIVED_DATA/Build/Products/$CONFIGURATION/TabListr.app"
APP_DEST="$BUILD_DIR/TabListr.app"
rm -rf "$APP_DEST"
ditto "$APP_SOURCE" "$APP_DEST"
rm -rf "$DERIVED_DATA" "$LOG_FILE"

echo "Built $APP_DEST"

if [[ "$INSTALL" == true ]]; then
  if pgrep -x TabListr >/dev/null 2>&1; then
    pkill -x TabListr || true
    sleep 0.5
  fi
  rm -rf /Applications/TabListr.app
  ditto "$APP_DEST" /Applications/TabListr.app
  rm -rf "$APP_DEST"
  rmdir "$BUILD_DIR" 2>/dev/null || true
  echo "Installed /Applications/TabListr.app"
  open /Applications/TabListr.app
  echo "TabListr is open. Use its button to open Safari Settings and turn on the extension."
else
  echo "Run “$0 --install” to copy it to /Applications and open it."
fi
