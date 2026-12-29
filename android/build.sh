#!/usr/bin/env bash
set -euo pipefail
source_dir=$(cd "$(dirname "$0")/.." && pwd)
android_sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}
android_tools="$android_sdk/build-tools/36.0.0"
android_jar="$android_sdk/platforms/android-34/android.jar"
java_dir=${JAVA_HOME:-$(/usr/libexec/java_home -v 17)}
export JAVA_HOME="$java_dir"
export PATH="$java_dir/bin:$PATH"
build_dir=${MAISON_ANDROID_BUILD:-"$source_dir/.android-build"}
mkdir -p "$build_dir/classes" "$build_dir/dex" "$build_dir/apk" "$build_dir/assets/web"
rm -f "$build_dir/assets/web/mark.svg"
cp "$source_dir"/web/{index.html,app.js,style.css,engine.js,maison-logo.jpg,manifest.webmanifest} "$build_dir/assets/web/"
"$android_tools/aapt2" compile --dir "$source_dir/android/res" -o "$build_dir/resources.zip"
"$android_tools/aapt2" link -I "$android_jar" --manifest "$source_dir/android/AndroidManifest.xml" -A "$build_dir/assets" --version-code 5 --version-name 0.1.4 -o "$build_dir/apk/base.apk" "$build_dir/resources.zip"
find "$source_dir/android/src" -name '*.java' -print0 | xargs -0 javac --release 11 -cp "$android_jar" -d "$build_dir/classes"
jar cf "$build_dir/classes.jar" -C "$build_dir/classes" .
"$android_tools/d8" --min-api 26 --lib "$android_jar" --output "$build_dir/dex" "$build_dir/classes.jar"
cp "$build_dir/apk/base.apk" "$build_dir/apk/unsigned.apk"
(cd "$build_dir/dex" && zip -q -j "$build_dir/apk/unsigned.apk" classes.dex)
"$android_tools/zipalign" -f 4 "$build_dir/apk/unsigned.apk" "$build_dir/apk/aligned.apk"
key_file=${MAISON_ANDROID_KEYSTORE:-"$build_dir/maison-pilot.p12"}
if [[ ! -f "$key_file" ]]; then
  keytool -genkeypair -keystore "$key_file" -storetype PKCS12 -storepass changeit -keypass changeit -alias maison-pilot -dname 'CN=Maison Pilot Build' -keyalg RSA -keysize 2048 -validity 3650 -noprompt
fi
output_apk=${1:-"$build_dir/Maison-POS.apk"}
"$android_tools/apksigner" sign --v4-signing-enabled false --ks "$key_file" --ks-key-alias maison-pilot --ks-pass pass:changeit --out "$output_apk" "$build_dir/apk/aligned.apk"
"$android_tools/apksigner" verify "$output_apk"
