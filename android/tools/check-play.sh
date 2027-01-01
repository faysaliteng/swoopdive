#!/usr/bin/env bash
# Reads a FINISHED build for Google Play and says no when something is in it that must not be there. Not the source: what a library or a wrong folder brings in counts too.
#   tools/check-play.sh app/build/outputs/bundle/playRelease/app-play-release.aab [more .aab or .apk files]
# 0: nothing forbidden is in it. 1: something is, and every line says what and where. 2: this is no build that can be read, so nothing was proven.
# tools/check-play-proof.sh puts every forbidden thing into a build on purpose and looks whether this says no.
cd "$(dirname "$0")/.." || exit 2
exec python3 -I /dev/fd/3 "$@" 3<<'PY'
import glob, html, io, re, struct, sys, zipfile

NAME = 'com.swoopdive.app'
# What this version may ask Android for. Whoever adds one also adds what it is for to the page of permissions in the app and to the forms in Play Console.
ALLOWED = {'android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS', 'android.permission.RECORD_AUDIO'}
def read(p): return open(p, encoding='utf-8').read()
PAGES = [re.sub(r'^https://', '', u) for u in re.findall(r'"\w+" to "(https://[^"]+)"', read('app/src/full/kotlin/com/swoopdive/app/Way.kt'))]

def own(way):
    """What a version has of its own in its folder: its sentences (from the texts and from the code) and the names of its classes."""
    say = set(); names = set()
    for p in glob.glob(f'app/src/{way}/**/*', recursive=True):
        if p.endswith('.xml') and '/values' in p: say |= {re.sub(r"\\(['\"@?])", r'\1', html.unescape(x)) for x in re.findall(r'<string [^>]*>(.*?)</string>', read(p), re.S)}
        elif p.endswith('.txt'): say |= {x.strip() for x in read(p).splitlines()}
        elif p.endswith('.kt'):
            s = re.sub(r'(?m)(?:^|\s)//.*$', ' ', re.sub(r'(?s)/\*.*?\*/', ' ', read(p))); k = re.search(r'^package ([\w.]+)', s, re.M).group(1).replace('.', '/')
            names |= {f'L{k}/{n}' for n in re.findall(r'(?m)^(?:abstract |open |data |private |internal )*(?:class|object|interface) (\w+)', s)}
            for x in re.findall(r'"((?:[^"\\]|\\.)*)"', s): say |= {y.replace('\\\\', '\\').replace('\\"', '"') for y in re.split(r'\$\{[^}]*\}|\$\w+|\\n', x)}
    return say, names
full, mine, both = own('full'), own('play'), own('main')
SAYS = sorted(x for x in full[0] - mine[0] - both[0] if len(x) >= 20 and ' ' in x); NAMES = sorted(full[1] - mine[1] - both[1])
if len(PAGES) < 10 or len(SAYS) < 60 or 'Lcom/swoopdive/app/phone/HandsService' not in NAMES: sys.exit(f'What only the full version has was not found in src/full: {len(PAGES)} pages, {len(SAYS)} sentences, {len(NAMES)} classes.')
FORBIDDEN = [
    ('an accessibility service', r'BIND_ACCESSIBILITY_SERVICE|android[./]accessibilityservice[./]|accessibility-service'),
    ('drawing over other apps', r'permission\.SYSTEM_ALERT_WINDOW\b'),
    ('the list of all apps', r'permission\.QUERY_ALL_PACKAGES\b'),
    ('messages or the list of calls', r'permission\.(?:SEND_SMS|READ_SMS|RECEIVE_SMS|RECEIVE_MMS|RECEIVE_WAP_PUSH|SEND_RESPOND_VIA_MESSAGE|READ_CALL_LOG|WRITE_CALL_LOG|PROCESS_OUTGOING_CALLS)\b'),
    ('installing apps', r'permission\.(?:REQUEST_INSTALL_PACKAGES|INSTALL_PACKAGES|REQUEST_DELETE_PACKAGES|DELETE_PACKAGES)\b'),
    ('a bridge from web pages into the app', r'addJavascriptInterface|android/webkit/JavascriptInterface'),
    ('a page where AI keys are sold', '|'.join(re.escape(p) for p in PAGES) + r'|https?://(?:console|platform|aistudio|modelstudio)\.|https?://[^\s"\']*(?:api[-_]?keys?|/keys|/billing|/credits|/pricing)\b'),
    ('the test build', r'com/swoopdive/app/test/'),
    ('words of the full version', r'(?i)accessibility[ -]?(?:service|settings|page)|ACTION_ACCESSIBILITY|ACCESSIBILITY_SETTINGS|permission questions|phone(?: itself)? asks|three seconds|\b(?:pay|paid|costs money|buy)\b.{0,60}\bseconds\b|\bseconds\b.{0,60}\b(?:pay|paid|costs money|buy)\b'),
]

def dex(b):
    """The table of all words in Android's program code: names of classes, of functions, and texts."""
    n, at = struct.unpack_from('<II', b, 56)
    for i in range(n):
        p = struct.unpack_from('<I', b, at + 4 * i)[0]
        while b[p] & 0x80: p += 1
        p += 1; yield b[p:b.index(b'\0', p)].decode('utf-8', 'replace')
def pool(b, p):
    """One table of words in a packed XML or in the resources."""
    _, head, _, n, _, flags, start, _ = struct.unpack_from('<HHIIIIII', b, p)
    for i in range(n):
        q = p + start + struct.unpack_from('<I', b, p + head + 4 * i)[0]
        if flags & 0x100:
            q += 2 if b[q] & 0x80 else 1; m = b[q]; q += 1
            if m & 0x80: m = (m & 0x7f) << 8 | b[q]; q += 1
            yield b[q:q + m].decode('utf-8', 'replace')
        else:
            m = struct.unpack_from('<H', b, q)[0]; q += 2
            if m & 0x8000: m = (m & 0x7fff) << 16 | struct.unpack_from('<H', b, q)[0]; q += 2
            yield b[q:q + 2 * m].decode('utf-16-le', 'replace')
def proto(b, deep=0):
    """All words of a protobuf, as a bundle keeps its manifest and its resources. None: it is none."""
    out = []; p = 0
    def number():
        nonlocal p; v = s = 0
        while True:
            c = b[p]; p += 1; v |= (c & 0x7f) << s; s += 7
            if not c & 0x80: return v
            if s > 63: raise ValueError
    try:
        while p < len(b):
            k = number(); w = k & 7
            if k >> 3 == 0: return None
            if w == 0: number()
            elif w == 1: p += 8
            elif w == 5: p += 4
            elif w == 2:
                n = number(); part = b[p:p + n]; p += n
                if len(part) < n: return None
                try: t = part.decode('utf-8'); out += [t] if t.isprintable() and t else []
                except UnicodeDecodeError: pass
                if deep < 40: out += proto(part, deep + 1) or []
            else: return None
            if p > len(b): return None
    except (IndexError, ValueError): return None
    return out
def runs(b):
    """Whatever it is: everything in it that looks like words, in both ways Android writes them."""
    for m in re.finditer(rb'[\x20-\x7e]{4,}', b): yield m.group().decode()
    for m in re.finditer(rb'(?:[\x20-\x7e]\0){4,}', b): yield m.group().decode('utf-16-le')
def words(b):
    if b[:4] == b'dex\n': yield from dex(b); return
    if b[:4] == b'\x03\0\x08\0': yield from pool(b, 8); return
    yield from proto(b) or []; yield from runs(b)
def called(b):
    """The name of the app: what stands in the first part of the manifest as `package`."""
    if b[:4] != b'\x03\0\x08\0': w = proto(b) or []; return next((y for x, y in zip(w, w[1:]) if x == 'package'), None)
    w = list(pool(b, 8)); p = 8
    while p < len(b):
        kind, head, size = struct.unpack_from('<HHI', b, p)
        if kind == 0x0102:
            at, each, n = struct.unpack_from('<HHH', b, p + head + 8)
            for i in range(n):
                name, text = struct.unpack_from('<II', b, p + head + at + each * i + 4)
                if w[name] == 'package' and text < len(w): return w[text]
            return None
        p += size
def files(b, where=''):
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        for i in z.infolist():
            d = z.read(i); yield where + i.filename, d
            if d[:4] == b'PK\3\4': yield from files(d, where + i.filename + '!/')

def check(path):
    no = []; codes = 0; asks = set(); name = None; seen = 0
    for f, d in files(open(path, 'rb').read()):
        w = list(words(d)); seen += len(w); codes += d[:4] == b'dex\n'
        if re.search(r'(?:^|/)hands\.xml$', f): no.append(('an accessibility service', 'its description', f))
        # What a programmer notes between the lines of a script is shown to nobody. Only whole notes that begin a line, and only for what is said: everything else counts there too.
        said = list(words(re.sub(rb'(?ms)^[ \t]*/\*.*?\*/', b'', d))) if f.endswith('.js') else w
        for what, r in FORBIDDEN:
            hit = next((x for x in (said if what == 'words of the full version' else w) if re.search(r, x)), None)
            if hit: no.append((what, hit if len(hit) < 120 else re.search(r, hit).group(), f))
        text = '\n'.join(w) if d[:4] == b'dex\n' or not f.endswith('.txt') else '\n'.join(d.decode('utf-8', 'replace').splitlines())
        for x in [x for x in SAYS if x in text][:3]: no.append(('words of the full version', x[:120], f))
        for x in [x for x in NAMES if re.search(re.escape(x) + r'\b', text)][:3]: no.append(('code of the full version', x, f))
        if f.endswith('AndroidManifest.xml'):
            # These are whole words of the manifest here, not pieces.
            whole = list(pool(d, 8)) if d[:4] == b'\x03\0\x08\0' else proto(d) or []
            asks |= {x for x in whole if re.fullmatch(r'[\w.]+\.permission\.[A-Z0-9_]+', x)}
            name = name or called(d)
    if not codes or not asks or not name: print(f'{path}: no manifest or no program code was found in it, so nothing is proven'); return 2
    if name != NAME: no.append(('another app', f'it is called {name}, not {NAME}', 'AndroidManifest.xml'))
    for p in sorted(asks - ALLOWED):
        if not any(p == x for _, x, _ in no): no.append(('a permission that is not on the list', p, 'AndroidManifest.xml'))
    for what, x, f in no: print(f'FORBIDDEN {what}: {x} ({f})')
    print(f'{path}: {"NOT FOR GOOGLE PLAY" if no else "nothing forbidden"}; {codes} files of code and {seen} words read, {len(asks)} permissions: {", ".join(sorted(p.rsplit(".", 1)[1] for p in asks))}')
    return 1 if no else 0

if len(sys.argv) < 2: sys.exit('Which build? tools/check-play.sh <file.aab or file.apk>')
r = 0
for p in sys.argv[1:]:
    try: r = max(r, check(p))
    except (OSError, zipfile.BadZipFile, struct.error, IndexError) as e: print(f'{p}: cannot be read: {e}'); r = 2
sys.exit(r)
PY
