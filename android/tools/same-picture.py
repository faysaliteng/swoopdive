"""For probe-web.sh: how much of picture.raw (the app's picture of the page) is the same as that part of screen.raw (the phone's own picture of its screen)."""
import re, struct, sys
d = sys.argv[1]; s = open(d + "/screen.raw", "rb").read(); w, h = struct.unpack("<II", s[:8]); s = s[len(s) - w * h * 4:]; p = open(d + "/picture.raw", "rb").read()
x, y, pw, ph = map(int, re.search(r"the page stands at (\d+) (\d+) (\d+) (\d+)", open(d + "/probe.txt").read()).groups()); same = 0; many = set()
for r in range(ph):
    a = p[r * pw * 4:(r + 1) * pw * 4]; b = s[((y + r) * w + x) * 4:((y + r) * w + x + pw) * 4]; many.add(a)
    same += pw if a == b else sum(1 for i in range(0, pw * 4, 4) if all(abs(a[i + k] - b[i + k]) < 24 for k in range(3)))
part = 100 * same / (pw * ph); print("picture | like the screen | %s | %.2f %% of %d points, %d different lines" % ("yes" if part > 99.5 and len(many) > 50 else "no", part, pw * ph, len(many)))
