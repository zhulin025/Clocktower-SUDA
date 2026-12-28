#!/usr/bin/env bash
# Can be run alone to cache dependencies, or sourced by build.sh.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
mkdir -p app/libs
libraries=()
clocktower_library() {
  local path="$1" checksum="$2" name="${1##*/}" file="app/libs/${1##*/}" cached
  if [[ ! -f "$file" ]]; then
    cached=$(mktemp "$file.partial.XXXXXX")
    if [[ -n "${SUDA_ANDROID_LIBS:-}" ]]; then
      cp "$SUDA_ANDROID_LIBS/$name" "$cached"
    else
      curl --fail --show-error --location --retry 2 --proto '=https' --proto-redir '=https' \
        "https://repo.maven.apache.org/maven2/$path" --output "$cached"
    fi
    printf '%s  %s\n' "$checksum" "$cached" | shasum -a 256 -c -
    mv "$cached" "$file"
  fi
  printf '%s  %s\n' "$checksum" "$file" | shasum -a 256 -c -
  libraries+=("$file")
}
clocktower_library com/google/zxing/core/3.5.3/core-3.5.3.jar 8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82
clocktower_library com/squareup/okhttp3/okhttp/4.12.0/okhttp-4.12.0.jar b1050081b14bb7a3a7e55a4d3ef01b5dcfabc453b4573a4fc019767191d5f4e0
clocktower_library com/squareup/okio/okio-jvm/3.6.0/okio-jvm-3.6.0.jar 67543f0736fc422ae927ed0e504b98bc5e269fda0d3500579337cb713da28412
clocktower_library org/jetbrains/kotlin/kotlin-stdlib/1.9.25/kotlin-stdlib-1.9.25.jar f9cdcdbff1f5de85380ae526977e683726c2aa42db1ed6e6e50ae89e496e95fd
