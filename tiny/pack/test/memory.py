"""python3 -I memory.py <pid>: all processes of a Mac app and what each of them holds, as JSON: {"own": [...], "stray": [...]}.
The pages of a web view run in processes that macOS starts (com.apple.WebKit.WebContent, GPU, Networking), not the app, and they do not hang below it. macOS knows for which app each of them works: the
"responsible process". That is only the app itself when the app was started with `open`; started by a script it is the script, so then this answers with an error instead of a number that is much too low.
"stray": processes of WebKit that began after the app and that no program is responsible for but themselves. There must be none, or something is missing in "own".
The number is the "footprint", the one that Activity Monitor calls Memory."""
import ctypes, json, os, subprocess, sys
C = ctypes.CDLL(None); C.responsibility_get_pid_responsible_for_pid.argtypes = [ctypes.c_int]; C.responsibility_get_pid_responsible_for_pid.restype = ctypes.c_int
class Usage(ctypes.Structure): _fields_ = [('uuid', ctypes.c_uint8 * 16)] + [(n, ctypes.c_uint64) for n in ('user', 'system', 'idle', 'interrupt', 'pageins', 'wired', 'resident', 'footprint', 'start', 'exit')]
def holds(pid): u = Usage(); return u.footprint if C.proc_pid_rusage(pid, 0, ctypes.byref(u)) == 0 else None
def file(pid): b = ctypes.create_string_buffer(4096); return b.value.decode('utf8', 'replace') if C.proc_pidpath(pid, b, 4096) > 0 else ''
who = C.responsibility_get_pid_responsible_for_pid
def began(pid): u = Usage(); return u.start if C.proc_pid_rusage(pid, 0, ctypes.byref(u)) == 0 else 0
app = int(sys.argv[1])
if who(app) != app: sys.exit(f'process {who(app)} answers for the app, not the app itself, so the processes of its pages cannot be told from others: start it with open')
rows = [tuple(map(int, l.split())) for l in subprocess.run(['/bin/ps', '-axo', 'pid=,ppid='], capture_output=True, text=True).stdout.splitlines()]
own = {app}
while True:
    more = {p for p, parent in rows if p not in own and p != os.getpid() and (parent in own or C.responsibility_get_pid_responsible_for_pid(p) in own)}
    if not more: break
    own |= more
one = lambda p: {'pid': p, 'name': os.path.basename(file(p)) or '?', 'file': file(p), 'bytes': holds(p)}
stray = [p for p, _ in rows if p not in own and 'com.apple.WebKit.' in file(p) and who(p) == p and began(p) >= began(app)]
print(json.dumps({'own': [one(p) for p in sorted(own) if file(p)], 'stray': [one(p) for p in stray]}))
