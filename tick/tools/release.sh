#!/usr/bin/env bash
# Bump the extension version, commit, tag, and push. The tag push triggers the
# "Publish to Chrome Web Store" workflow.
#
#   tick/tools/release.sh 0.2.0          # bump, commit, tag v0.2.0, push
#   tick/tools/release.sh 0.2.0 --no-push
set -euo pipefail

NEW="${1:-}"
[ -n "$NEW" ] || { echo "Usage: $0 <version, e.g. 0.2.0> [--no-push]"; exit 1; }
# Chrome's rules: 1-4 dot-separated integers, each 0-65535, no leading zeros.
# Checked before anything is written so a bad version can't leave a commit or tag behind.
node -e '
  const v = process.argv[1], parts = v.split(".");
  const ok = parts.length >= 1 && parts.length <= 4 && parts.every((p) => /^(0|[1-9]\d{0,4})$/.test(p) && +p <= 65535);
  if (!ok) { console.error(`✖ "${v}" is not a valid Chrome version: 1-4 integers 0-65535, no leading zeros`); process.exit(1); }
' "$NEW"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MANIFEST="$ROOT/extension/manifest.json"
OLD="$(node -p "require('$MANIFEST').version")"

node -e '
  const [a, b] = process.argv.slice(1).map((v) => v.split(".").map(Number));
  for (let i = 0; i < 4; i++) { const d = (b[i] || 0) - (a[i] || 0); if (d > 0) process.exit(0); if (d < 0) break; }
  console.error(`✖ new version must be higher than ${process.argv[1]}`); process.exit(1);
' "$OLD" "$NEW"

[ -z "$(git status --porcelain)" ] || { echo "✖ working tree not clean"; exit 1; }
git rev-parse "v$NEW" >/dev/null 2>&1 && { echo "✖ tag v$NEW already exists"; exit 1; }

node "$ROOT/test/unit.js"

# Rewrite only the version line so the file's formatting is untouched.
sed -i.bak -E "s/(\"version\": *\")[^\"]+\"/\1$NEW\"/" "$MANIFEST" && rm -f "$MANIFEST.bak"
git add "$MANIFEST"
git commit -m "Release v$NEW"
git tag -a "v$NEW" -m "v$NEW"

if [ "${2:-}" != "--no-push" ]; then
  git push origin HEAD "v$NEW"
  echo "✔ Pushed v$NEW. Watch it in the Actions tab."
else
  echo "✔ Tagged v$NEW locally. Push with: git push origin HEAD v$NEW"
fi
