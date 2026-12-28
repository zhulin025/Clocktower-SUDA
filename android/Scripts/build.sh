#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export PATH="$JAVA_HOME/bin:$PATH"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}"
tools="$sdk/build-tools/${BUILD_TOOLS:-36.0.0}"
platform="$sdk/platforms/${ANDROID_PLATFORM:-android-37.0}/android.jar"
secure="${SUDA_SIGNING_DIR:-$HOME/.android/suda-clocktower}"
store="$secure/clocktower.p12"
secret="$secure/pass"
for f in "$platform" "$tools/aapt2" "$tools/d8" "$tools/zipalign" "$tools/apksigner" "$JAVA_HOME/bin/javac"; do
    test -f "$f" || { echo "Missing $f" >&2; exit 1; }
done
source Scripts/libraries.sh
classpath=$(IFS=:; printf '%s' "${libraries[*]}")
mkdir -p build Release
tmp=$(mktemp -d "$PWD/build/compile.XXXXXX")
mkdir -p "$tmp"/{r,classes,dex}
apk="$PWD/Release/钟楼行动-Android-1.1.0.apk"
node Scripts/pack.mjs
if test -d licenses; then
    mkdir -p app/src/main/assets/licenses
    cp licenses/*.txt app/src/main/assets/licenses/
    if test -f THIRD_PARTY.md; then cp THIRD_PARTY.md app/src/main/assets/licenses/; fi
fi
"$tools/aapt2" compile --dir app/src/main/res -o "$tmp/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest app/src/main/AndroidManifest.xml \
  -A app/src/main/assets --java "$tmp/r" -o "$tmp/res.apk" "$tmp/resources.zip"
find app/src/main/java "$tmp/r" -name '*.java' -print0 | xargs -0 javac \
  -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath "$platform:$classpath" -d "$tmp/classes"
jar cf "$tmp/app.jar" -C "$tmp/classes" .
"$tools/d8" --release --lib "$platform" --min-api 26 --output "$tmp/dex" "$tmp/app.jar" "${libraries[@]}"
unzip -q app/libs/okhttp-4.12.0.jar 'okhttp3/internal/publicsuffix/*' -x '*.class' -d "$tmp/dex"
(cd "$tmp/dex" && zip -q -0 "$tmp/res.apk" classes*.dex okhttp3/internal/publicsuffix/*)
"$tools/zipalign" -f 4 "$tmp/res.apk" "$tmp/aligned.apk"
if [[ ! -e "$store" && ! -e "$secret" ]]; then
  (
    umask 077
    mkdir -p "$secure"
    set -C
    openssl rand -hex 32 > "$secret"
    keytool -genkeypair -keystore "$store" -storetype PKCS12 -storepass:file "$secret" \
      -alias clocktower -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Clocktower Android" -noprompt
  )
fi
test -s "$store" && test -s "$secret" || { echo "Restore existing signing files in $secure"; exit 1; }
"$tools/apksigner" sign --ks "$store" --ks-key-alias clocktower --ks-pass "file:$secret" \
  --v4-signing-enabled false --out "$tmp/final.apk" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$tmp/final.apk"
"$tools/zipalign" -c 4 "$tmp/final.apk"
cp "$tmp/final.apk" "$apk"
(cd Release && shasum -a 256 "$(basename "$apk")" > SHA256SUMS)
du -h "$apk"
