#!/bin/bash
# What a user allows in System Settings, written straight into macOS's own list of permissions. Only for a machine of GitHub, which is thrown away after the job: there nobody can press the switches.
#   bash tiny/test/mac/rights.sh <bundle id or path of a program> …
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] && [ "${RUNNER_ENVIRONMENT:-}" = github-hosted ] || { echo "This writes into the permissions of macOS. It is only for the machines of GitHub." >&2; exit 2; }
ALL="/Library/Application Support/com.apple.TCC/TCC.db"; OWN="$HOME$ALL"
give() { # <list> <service> <who>
  local kind=0; case "$3" in /*) kind=1 ;; esac
  sudo sqlite3 "$1" "INSERT OR REPLACE INTO access (service, client, client_type, auth_value, auth_reason, auth_version, indirect_object_identifier, flags) VALUES ('$2', '$3', $kind, 2, 4, 1, 'UNUSED', 0);"
}
for who in "$@"; do
  for s in kTCCServiceAccessibility kTCCServicePostEvent kTCCServiceListenEvent kTCCServiceScreenCapture; do give "$ALL" $s "$who"; done; give "$OWN" kTCCServiceMicrophone "$who"
done
# since macOS 15 it asks once a month whether an app may go on looking at the screen; the answer lies in a list of its own
python3 -I - "$@" <<'P'
import datetime, os, plistlib, sys
f = os.path.expanduser('~/Library/Group Containers/group.com.apple.replayd/ScreenCaptureApprovals.plist'); os.makedirs(os.path.dirname(f), exist_ok=True); old = plistlib.load(open(f, 'rb')) if os.path.exists(f) else {}; far = datetime.datetime(2099, 1, 1)
for w in sys.argv[1:] + ['/Applications/SwoopDive.app/Contents/MacOS/SwoopDive']: old[w] = {'kScreenCaptureApprovalLastAlerted': far, 'kScreenCaptureApprovalLastUsed': far, 'kScreenCapturePrivacyHintDate': far, 'kScreenCaptureAlertableUsageCount': 1}
plistlib.dump(old, open(f, 'wb'))
P
sudo killall tccd replayd 2>/dev/null || true; sleep 2
sudo sqlite3 "$ALL" "SELECT service, client, auth_value FROM access WHERE client LIKE '%swoopdive%' OR client LIKE '%eyes%';"
