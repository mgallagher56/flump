#!/usr/bin/env bash
# Prebuilds apps/mobile/android only when something native changed since the last prebuild here.
# Called by run-local.sh. `expo prebuild --clean` rebuilds the whole native project and cost 2 to 4
# minutes on every local run (4 December 2026), though most runs change JavaScript only.
#
#   bash apps/mobile/e2e/prebuild-android.sh <mobile-dir> [--rebuild]
#
# Expo's own fingerprint (@expo/fingerprint, what EAS uses to decide a new native build is needed)
# hashes the app config, config plugins, native modules and their versions. After a prebuild it is
# written to android/.flump-native-fingerprint; the next run prebuilds again only when the hash
# differs or there is no android/ folder. --rebuild prebuilds whatever the hash says.
set -euo pipefail

mobile="${1:?usage: prebuild-android.sh <mobile-dir> [--rebuild]}"
force="${2:-}"
case "$force" in "" | --rebuild) ;; *) echo "Unknown option ${force}" >&2; exit 2 ;; esac
cd "$mobile"
stamp=android/.flump-native-fingerprint

# @expo/fingerprint is a dependency of expo, not of the app, so it is resolved from expo.
fingerprint="$(node -e '
  const fp = require(require.resolve("@expo/fingerprint", { paths: [require.resolve("expo/package.json")] }));
  fp.createFingerprintAsync(".", { platforms: ["android"] }).then(
    (f) => console.log(f.hash),
    (error) => { console.error(error); process.exit(1); },
  );
')" || fingerprint=""
if [ -z "$fingerprint" ]; then
  echo "Could not work out the native fingerprint" >&2
  exit 1
fi

if [ "$force" != --rebuild ] && [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$fingerprint" ]; then
  echo "Nothing native changed since the last prebuild: keeping android/ (--rebuild prebuilds anyway)"
  exit 0
fi

echo "Prebuilding the Android project"
CI=1 bunx expo prebuild --platform android --no-install --clean
echo "$fingerprint" > "$stamp"
