#!/usr/bin/env bash
# Copyright 2026 Alibaba Group Holding Limited.
# SPDX-License-Identifier: Apache-2.0

# Exercise make stage without rebuilding the database or touching a local addon.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/scripts"
cp Makefile "$tmp/"
cp scripts/stage.sh "$tmp/scripts/"
cd "$tmp"
core="$tmp/core source"
build="$core/build"
mkdir -p "$build"/{tools/nodejs_bind,src,include/neug,extension/{fts,parquet}}
touch "$build/tools/nodejs_bind/neug_node_bind.node"
printf 'BUILD_EXTENSIONS:STRING=fts;parquet\r\n' > "$build/CMakeCache.txt"
header="$build/include/neug/version.h"
echo 7 > "$core/NEUG_EXTENSION_ABI"
printf '#define NEUG_EXTENSION_SUFFIX "-abi7.neug_extension"\r\n' > "$header"
for name in fts parquet; do
    base="$build/extension/$name/lib$name"
    touch "$base.neug_extension" "$base-abi2.neug_extension" \
          "$base-cxx11abi-abi7.neug_extension" "$base-abi7.neug_extension"
done

check_stage() {
    local os=$1 arch=$2 runtime=$3 stage="build/Release/$4"
    touch "$build/src/$runtime"
    make -s stage NEUG_CORE_DIR="$core" UNAME_S="$os" UNAME_M="$arch" >/dev/null
    test -f "$stage/neug_node_bind.node"
    test -f "$stage/$runtime"
    for name in fts parquet; do
        test -f "$stage/extension/$name/lib$name-abi7.neug_extension"
    done
    test "$(find "$stage/extension" -type f | wc -l)" -eq 2
}
check_stage Linux x86_64 libneug.so linux_x86_64
check_stage Linux aarch64 libneug.so linux_arm64
check_stage Darwin arm64 libneug.dylib osx_arm64
check_stage MINGW64_NT-10.0 x86_64 neug.dll windows_x86_64
check_stage MSYS_NT-10.0 arm64 neug.dll windows_arm64

stage_linux() {
    make -s stage NEUG_CORE_DIR="$core" UNAME_S=Linux UNAME_M=x86_64 >stage.log 2>&1
}
fts=build/Release/linux_x86_64/extension/fts
rm "$build/extension/fts/libfts-abi7.neug_extension"
if stage_linux; then exit 1; fi
grep -q 'Missing .*libfts-abi7.neug_extension' stage.log
test -f "$fts/libfts-abi7.neug_extension"

echo '#define NEUG_VERSION_STRING "0.4.1"' > "$header"
if stage_linux; then exit 1; fi
grep -q NEUG_EXTENSION_SUFFIX stage.log
rm "$core/NEUG_EXTENSION_ABI"
stage_linux
test -f "$fts/libfts.neug_extension"
test ! -e "$fts/libfts-abi7.neug_extension"

echo 'BUILD_EXTENSIONS:STRING=' > "$build/CMakeCache.txt"
stage_linux
test ! -e build/Release/linux_x86_64/extension
