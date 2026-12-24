#!/bin/sh
# Turns the packaged app into what people unpack on Linux: Zero and zero_files.
# Usage: layout.sh <packaged app> <new folder>
set -e
mkdir -p "$2"
mv "$1" "$2/zero_files"
cp import-from-heroic_linux_macos.sh "$2/zero_files"
xz -9 "$2/zero_files/LICENSES.chromium.html"
install -m 755 meta/starter.sh "$2/Zero"
