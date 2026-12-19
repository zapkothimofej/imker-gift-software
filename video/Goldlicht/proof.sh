#!/bin/sh
set -eu
cd "$(dirname "$0")"
ffmpeg -v error -y -i "$1" -vf "select='eq(n,27)+eq(n,66)+eq(n,124)+eq(n,164)+eq(n,222)+eq(n,255)+eq(n,296)+eq(n,350)+eq(n,404)+eq(n,454)+eq(n,495)+eq(n,532)',scale=216:384,tile=4x3" -frames:v 1 /tmp/goldlicht-sheet.png
