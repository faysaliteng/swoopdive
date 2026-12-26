# For the tests on Linux, read with ".": where the controls of the window stand on a screen of 1440 × 900, for a desktop on which their names cannot be read (Ubuntu 22.04: there the helper sees the window, but nothing in it).
# Used only then, and it is said each time; what stands in the window is then in the picture, and somebody has to look at it.
spot() { case "$1" in *'"Job"'*) echo 363,297;; *'"General"'*) echo 363,612;; *'"History"'*) echo 648,223;; *'"Look and voice"'*) echo 363,423;; *'"Voice"'*) echo 690,223;; *'"Turn on voice'*) echo 1056,463;; esac; }
blind() { ! see | grep -q '^\[e'; }
unread() { echo "NOT READ, look at the picture: $*"; }
by_spot() { local s; s=$(spot "$1"); [ -n "$s" ] && blind || return 1; echo "the names in the window cannot be read here, clicked by its place: $1"; person "click:$s"; sleep 1; }
