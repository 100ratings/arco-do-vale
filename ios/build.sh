#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/Payload/ArcoDoVale.app"
mkdir -p "$app/Web"
cp ios/Info.plist "$app/"
sips -z 180 180 ios/AppIcon.png --out "$app/AppIcon@3x.png" >/dev/null
sips -z 120 120 ios/AppIcon.png --out "$app/AppIcon@2x.png" >/dev/null
cp index.html style.css game.js sw.js site.webmanifest version.json icon-192.png icon-512.png "$app/Web/"
sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
xcrun --sdk iphoneos swiftc -parse-as-library -O -target arm64-apple-ios15.0 -sdk "$sdk" ios/App.swift -o "$app/ArcoDoVale"
codesign --force --sign - --timestamp=none "$app"
xcrun lipo "$app/ArcoDoVale" -verify_arch arm64
codesign --verify --strict "$app"
(cd build && zip -q -r Arco-do-Vale-1.0.0.ipa Payload)
unzip -t build/Arco-do-Vale-1.0.0.ipa
