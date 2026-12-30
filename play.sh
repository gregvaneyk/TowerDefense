#!/usr/bin/env sh
# Frostfall launcher for Linux Mint / macOS. Requires Node.js 22+.
cd "$(dirname "$0")" || exit 1
exec node scripts/launch.mjs "$@"
