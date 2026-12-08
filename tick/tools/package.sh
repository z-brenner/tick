#!/usr/bin/env bash
# Builds the Chrome Web Store upload: dist/tick-<version>.zip with manifest.json at the zip root.
# Validates the manifest and fails on files the store would reject or that shouldn't ship.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXT="$ROOT/extension"
OUT="${1:-$ROOT/../dist}"

VERSION="$(node -p "require('$EXT/manifest.json').version")"
node - "$EXT" <<'JS'
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const fail = (msg) => { console.error('✖ ' + msg); process.exit(1); };
if (m.manifest_version !== 3) fail('manifest_version must be 3');
if (!/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/.test(m.version) || m.version.split('.').some((n) => +n > 65535)) fail('bad version ' + m.version + ' (1-4 integers 0-65535, no leading zeros)');
const msgs = JSON.parse(fs.readFileSync(path.join(dir, '_locales/en/messages.json'), 'utf8'));
const msg = (v) => (v || '').replace(/^__MSG_(\w+)__$/, (_, k) => (msgs[k] || {}).message || '');
if (msg(m.name).length > 75) fail('name over 75 chars');
if (msg(m.description).length > 132) fail('description over 132 chars (' + msg(m.description).length + ')');
const files = [];
for (const v of Object.values(m.icons || {})) files.push(v);
for (const cs of m.content_scripts || []) files.push(...(cs.js || []), ...(cs.css || []));
if (m.background && m.background.service_worker) files.push(m.background.service_worker);
if (m.action && m.action.default_popup) files.push(m.action.default_popup);
for (const f of files) if (!fs.existsSync(path.join(dir, f))) fail('manifest references missing file ' + f);
console.log(`✔ manifest ok: "${msg(m.name)}" v${m.version}`);
JS

mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
ZIP="$OUT/tick-$VERSION.zip"
rm -f "$ZIP"

# Deterministic-ish: sorted file list, no extra attributes, no dotfiles or editor junk.
( cd "$EXT" && find . -type f ! -name '.*' ! -name '*~' ! -name '*.map' | LC_ALL=C sort | sed 's|^\./||' | zip -X -q "$ZIP" -@ )

echo "✔ $ZIP ($(du -k "$ZIP" | cut -f1) KiB, $(unzip -Z1 "$ZIP" | wc -l | tr -d ' ') files)"
[ -n "${GITHUB_OUTPUT:-}" ] && { echo "zip=$ZIP"; echo "version=$VERSION"; } >> "$GITHUB_OUTPUT"
exit 0
