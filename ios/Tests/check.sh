#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
swiftc -swift-version 6 ios/App/Core/*.swift ios/Tests/JournalChecks.swift -o "$work/check"
node --experimental-strip-types ios/Tests/web-compat.mjs "$work/check"
