#!/bin/bash
# Signs an installer for Windows with our own certificate (assets/SwoopDive-certificate.cer). The key stays in the Keychain of the Mac it was made on and is never written to a file.
#   bash scripts/win-sign.sh SwoopDive-0.13.1-win-x64.exe [--out <folder>]
# It is a certificate of our own, not one that Windows knows by itself: until somebody puts it in, Windows says "unknown publisher". The Microsoft Store needs none of this.
set -euo pipefail
f="${1:?which installer?}"; out="$(dirname "$f")/signed"; [ "${2:-}" = "--out" ] && out="$3"; mkdir -p "$out"; to="$out/$(basename "$f")"; here="$(cd "$(dirname "$0")/.." && pwd)"; cer="$here/assets/SwoopDive-certificate.cer"
command -v osslsigncode > /dev/null || { echo "osslsigncode is missing: brew install osslsigncode"; exit 1; }
key() { echo "-----BEGIN PRIVATE KEY-----"; security find-generic-password -s swoopdive-windows-signing -a key -w | tr -d '\n' | fold -w 64; echo; echo "-----END PRIVATE KEY-----"; }
[ -e "$to" ] && { echo "$to is there already"; exit 1; }
sign() { osslsigncode sign -h sha256 -certs "$cer" -key <(key) -n "SwoopDive" -i "https://swoopdive.com" "$@" -in "$f" -out "$to" > /dev/null; }
sign -ts http://timestamp.digicert.com || { rm -f "$to"; echo "no time stamp from the first place, trying the second"; sign -ts http://timestamp.sectigo.com; }
pem="$(openssl x509 -inform DER -in "$cer")"; osslsigncode verify -CAfile <(echo "$pem") -in "$to" 2>&1 | grep -E "Signature verification|Message digest|Subject: .*AkronLogic|Timestamp time" | sort -u | sed 's/^[[:space:]]*/  /'
(cd "$out" && shasum -a 256 "$(basename "$to")")
