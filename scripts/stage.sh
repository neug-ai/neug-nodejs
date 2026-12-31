#!/usr/bin/env bash
# Copyright 2026 Alibaba Group Holding Limited.
# SPDX-License-Identifier: Apache-2.0

# Stage only artifacts selected by the configured core build. Incremental
# builds can leave libraries from several extension ABIs in the same directory.
set -euo pipefail
build=$1
stage=$2
runtime=$3
extensions=$(sed -n 's/^BUILD_EXTENSIONS:STRING=//p' "$build/CMakeCache.txt" | tr -d '\r')
files=("tools/nodejs_bind/neug_node_bind.node" "src/$runtime")
if [[ -n "$extensions" ]]; then
    header="$build/include/neug/version.h"
    suffix=$(sed -n 's/^#define NEUG_EXTENSION_SUFFIX "\([^"]*\)".*/\1/p' "$header")
    if [[ -z "$suffix" && ! -e "$build/../NEUG_EXTENSION_ABI" ]] &&
       grep -q '^#define NEUG_VERSION_STRING ' "$header" &&
       ! grep -q NEUG_EXTENSION_SUFFIX "$header"; then
        # Older core builds predate ABI tagging.
        suffix=.neug_extension
    elif [[ ! "$suffix" =~ ^-abi[1-9][0-9]*\.neug_extension$ ]]; then
        echo "Invalid or missing NEUG_EXTENSION_SUFFIX in $header. Rebuild NeuG." >&2
        exit 1
    fi
    IFS=';' read -r -a names <<< "$extensions"
    for name in "${names[@]}"; do
        [[ -n "$name" ]] || continue
        if [[ "$name" == */* || "$name" == *\\* || "$name" == .. ]]; then
            echo "Invalid extension name in CMakeCache.txt: $name" >&2
            exit 1
        fi
        files+=("extension/$name/lib$name$suffix")
    done
fi

# A missing tagged library must fail before replacing a working stage.
for file in "${files[@]}"; do
    if [[ ! -f "$build/$file" ]]; then
        echo "Missing $build/$file. Rebuild NeuG and its selected extensions." >&2
        exit 1
    fi
done

rm -rf -- "${stage:?}"
mkdir -p "$stage"
for file in "${files[@]}"; do
    dest="$stage"
    if [[ "$file" == extension/* ]]; then
        dest="$stage/${file%/*}"
        mkdir -p "$dest"
    fi
    cp "$build/$file" "$dest/"
done
