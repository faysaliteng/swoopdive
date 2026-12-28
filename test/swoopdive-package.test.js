'use strict';
/** The npm package and the entry for the MCP Registry: they agree with each other, and nothing goes out that should not. */
const test = require('node:test'); const assert = require('node:assert'); const { spawnSync } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { builtinModules } = require('module');
const root = path.join(__dirname, '..'); const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); const pkg = json('package.json'); const server = json('server.json');
const { prepack, faults, HELPER, prepackLinux, linuxFaults, linuxHelper } = require('../scripts/prepack'); const { locateHelper, BIN_NAME } = require('../src/helper-client');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'package-')); const SHIPPED = path.relative(root, HELPER).split(path.sep).join('/');

/** What `npm pack` would take, asked of npm itself; its scripts do not run, so nothing is built here. */
let list = null;
function packed() {
  if (list) return list;
  const cache = temp(); const cli = process.env.npm_execpath && /npm-cli\.js$/.test(process.env.npm_execpath) ? [process.execPath, [process.env.npm_execpath]] : ['npm', []];
  const r = spawnSync(cli[0], [...cli[1], 'pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', shell: cli[0] === 'npm' && process.platform === 'win32', env: { ...process.env, npm_config_cache: cache, npm_config_update_notifier: 'false' } });
  fs.rmSync(cache, { recursive: true, force: true }); assert.strictEqual(r.status, 0, r.stderr || String(r.error));
  const out = JSON.parse(r.stdout.slice(r.stdout.search(/^[[{]/m))); const one = Array.isArray(out) ? out[0] : out.files ? out : Object.values(out)[0]; // npm 12 names the package first
  return (list = one.files);
}

test('package: package.json, its lock file and server.json name the same thing in the same version', () => {
  assert.ok(!('private' in pkg), 'npm refuses a private package'); const p = server.packages[0]; const lock = json('package-lock.json');
  assert.deepStrictEqual([lock.version, lock.packages[''].version, server.version, p.version], Array(4).fill(pkg.version)); assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.strictEqual(p.identifier, pkg.name); assert.strictEqual(pkg.mcpName, server.name, 'the registry compares the two');
  const owner = /github\.com\/([^/]+)\/([^/.]+)/.exec(pkg.repository.url); assert.strictEqual(server.name, `io.github.${owner[1]}/${owner[2]}`, 'with a GitHub sign-in only names below one’s own account are allowed'); assert.strictEqual(server.repository.url, `https://github.com/${owner[1]}/${owner[2]}`);
  assert.strictEqual(pkg.bin[pkg.name], 'bin/swoopdive.js', 'npx starts the command that is called like the package');
});

test('package: server.json starts `npx swoopdive mcp` over stdio and keeps to the rules of the registry', () => {
  assert.strictEqual(server.$schema, 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json'); assert.strictEqual(server.packages.length, 1);
  const { registryType, registryBaseUrl, runtimeHint, transport, packageArguments } = server.packages[0];
  assert.deepStrictEqual({ registryType, registryBaseUrl, runtimeHint, transport, packageArguments }, { registryType: 'npm', registryBaseUrl: 'https://registry.npmjs.org', runtimeHint: 'npx', transport: { type: 'stdio' }, packageArguments: [{ type: 'positional', value: 'mcp' }] });
  assert.ok(server.description.length >= 1 && server.description.length <= 100, `${server.description.length} characters`); assert.ok(server.title.length <= 100); assert.match(server.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
});

test('package: what a user needs is in it, and nothing else', () => {
  const files = packed().map((f) => f.path); const has = (f) => assert.ok(files.includes(f), `${f} is missing`);
  ['package.json', 'README.md', 'LICENSE.md', 'TRADEMARKS.md', 'index.js', 'bin/swoopdive.js', 'src/mcp.js', 'src/icon-model.bin', 'src/icon-model.NOTICES.md', 'src/helper-client.js', 'src/native-mac.js', 'src/win-helper.js', 'providers/index.js', 'native/computer-helper-win/AkronUiaHelper.ps1', 'native/computer-helper-win/AkronWinHelper.cs', 'native/computer-helper-mac/AkronComputerHelper.swift', 'native/computer-helper-mac/OneWindow.swift', 'native/computer-helper-mac/Record.swift'].forEach(has);
  const allowed = /^(?:package\.json|README\.md|LICENSE\.md|TRADEMARKS\.md|index\.js|bin\/[\w-]+\.js|src\/(?:own\/)?[\w-]+\.js|src\/icon-model\.(?:bin|NOTICES\.md)|providers\/[\w-]+\.js|guides\/[a-z0-9-]+\.md|native\/computer-helper-(?:mac\/(?:\w+\.swift|Info\.plist)|win\/\w+\.(?:ps1|cs)|linux\/\w+\.py)|build\/computer-helper\/akron-computer-helper|build\/computer-helper-linux\/(?:x64|arm64)\/akron-linux-helper)$/;
  assert.deepStrictEqual(files.filter((f) => !allowed.test(f)), [], 'no tests, films, pictures, build leftovers, workflows, notes or anything of the desktop app');
});

test('package: every file it loads is in it or is a dependency', () => {
  const files = new Set(packed().map((f) => f.path)); const missing = [];
  for (const f of files) {
    if (!f.endsWith('.js')) continue;
    for (const [, name] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\brequire(?:\.resolve)?\('([^']+)'\)/g)) {
      if (name === pkg.name) continue; if (name.startsWith(`${pkg.name}/`)) { if (![...files].some((x) => x === `${name.slice(pkg.name.length + 1)}/index.js`)) missing.push(`${f}: ${name}`); continue; } // as a comment tells it to users
      if (!name.startsWith('.')) { const n = name.replace(/^node:/, ''); if (!builtinModules.includes(n) && !(n in pkg.dependencies)) missing.push(`${f}: ${name}`); continue; }
      const at = path.posix.normalize(path.posix.join(path.posix.dirname(f), name)).replace(/\/$/, ''); const wanted = at === '.' || at === '..' ? 'index.js' : at;
      if (![wanted, `${wanted}.js`, `${wanted}.json`, `${wanted}/index.js`].some((x) => files.has(x))) missing.push(`${f}: ${name}`);
    }
  }
  assert.deepStrictEqual(missing, []);
});

test('package: the macOS helper is in it and may be started', (t) => {
  if (!fs.existsSync(HELPER)) return t.skip(`NOT CHECKED: no macOS helper is built here${process.platform === 'darwin' ? ' (npm run build:helper)' : ', it can only be built on a Mac'}. npm pack builds it, and stops when it cannot.`);
  const f = packed().find((x) => x.path === SHIPPED); assert.ok(f, `${SHIPPED} is missing`); if (process.platform !== 'win32') assert.strictEqual(f.mode & 0o111, 0o111);
});

test('package: without a good macOS helper there is no package', () => {
  const file = path.join(temp(), 'helper'); const built = () => fs.writeFileSync(file, 'new', { mode: 0o755 });
  for (const platform of ['win32', 'linux']) assert.throws(() => prepack({ platform, build: () => assert.fail('not tried'), file }), /made on a Mac/);
  fs.writeFileSync(file, 'old'); assert.throws(() => prepack({ platform: 'darwin', file, check: () => [], build: () => { throw new Error('swiftc'); } }), /did not build/); assert.ok(!fs.existsSync(file), 'the one from an earlier build does not slip in');
  assert.throws(() => prepack({ platform: 'darwin', file, build: built, check: () => ['no x86_64 in it'] }), /may not go out: no x86_64 in it/); assert.throws(() => prepack({ platform: 'darwin', file, build: () => {} }), /it is not there/);
  prepack({ platform: 'darwin', file, build: built, check: () => [] });
});

test('package: the Linux helpers are for both processors, need nothing of the system, and bear no path of this computer', () => {
  const dir = temp(); const fileOf = (a) => path.join(dir, a); const elf = (machine, { needs = 1, text = '' } = {}) => { const b = Buffer.alloc(200); b.write('\x7fELF', 0, 'latin1'); b.writeUInt16LE(machine, 18); b.writeBigUInt64LE(64n, 32); b.writeUInt16LE(56, 54); b.writeUInt16LE(1, 56); b.writeUInt32LE(needs, 64); b.write(text, 130); return b; };
  const put = (a, b) => fs.writeFileSync(fileOf(a), b, { mode: 0o755 }); const said = (a) => linuxFaults(fileOf(a), a, { home: '/home/of/sam', root: '/nowhere/else' });
  assert.deepStrictEqual(said('x64'), ['it is not there']); put('x64', elf(62)); put('arm64', elf(183)); assert.deepStrictEqual([said('x64'), said('arm64')], [[], []]);
  put('x64', elf(183)); assert.deepStrictEqual(said('x64'), ['it is not for x64']); put('x64', elf(62, { needs: 3 })); assert.match(said('x64').join(), /needs libraries/); put('x64', elf(62, { text: '/home/of/sam/go' })); assert.match(said('x64').join(), /a path of this computer/); put('x64', 'no program at all, only words, and enough of them to be longer than the head of one'); assert.deepStrictEqual(said('x64'), ['it is no Linux program']);
  put('x64', 'old'); assert.throws(() => prepackLinux({ fileOf, build: () => { throw new Error('go'); } }), /did not build/); assert.ok(!fs.existsSync(fileOf('x64')), 'the one from an earlier build does not slip in'); assert.throws(() => prepackLinux({ fileOf, build: () => {} }), /x64 may not go out: it is not there/); prepackLinux({ fileOf, build: () => { put('x64', elf(62)); put('arm64', elf(183)); } });
  fs.rmSync(dir, { recursive: true, force: true });
  for (const a of ['x64', 'arm64']) if (fs.existsSync(linuxHelper(a))) assert.deepStrictEqual(linuxFaults(linuxHelper(a), a), [], a);
});

test('package: a helper for one chip, for a newer macOS, without a signature or with a path of this computer is found out', (t) => {
  if (process.platform === 'win32') return t.skip('files have no mode on Windows');
  const file = path.join(temp(), 'helper'); fs.writeFileSync(file, 'code /home/of/sam/x', { mode: 0o755 });
  const said = (over = {}) => { const s = { lipo: 'x86_64 arm64\n', vtool: ' minos 11.0\n', codesign: '', ...over }; return faults(file, { home: over.home || '/home/of/kim', root: '/nowhere/else', run: (cmd) => { if (cmd === file) return '1.14.0\n'; if (s[cmd] instanceof Error) throw s[cmd]; return s[cmd]; } }); };
  assert.deepStrictEqual(said(), []); assert.deepStrictEqual(said({ lipo: 'arm64\n' }), ['no x86_64 in it']); assert.deepStrictEqual(said({ vtool: ' minos 14.0\n' }), ['arm64 needs macOS 14, not 11', 'x86_64 needs macOS 14, not 11']);
  assert.match(said({ codesign: new Error('code object is not signed at all') }).join(), /codesign: code object is not signed/); assert.deepStrictEqual(said({ home: '/home/of/sam' }), ['a path of this computer stands in it']);
  fs.chmodSync(file, 0o644); assert.deepStrictEqual(said(), ['it is not executable']);
});

test('package: installed by npm it takes its own helper, never one from a package that happens to be called "build"', () => {
  const at = (...p) => path.join(...p, 'build', 'computer-helper', BIN_NAME); const all = { env: {}, resourcesPath: '', exists: () => true };
  const modules = path.join(path.sep, 'x', 'node_modules'); assert.strictEqual(locateHelper({ ...all, here: path.join(modules, 'swoopdive') }), at(modules, 'swoopdive'));
  const akron = path.join(path.sep, 'x', 'akron-code'); assert.strictEqual(locateHelper({ ...all, here: path.join(akron, 'swoopdive') }), at(akron), 'inside Akron Code: the one of Akron Code');
  assert.strictEqual(locateHelper({ ...all, exists: (p) => p === at(akron, 'swoopdive'), here: path.join(akron, 'swoopdive') }), at(akron, 'swoopdive'), 'a clone: the one it built'); assert.strictEqual(locateHelper({ ...all, env: { AKRON_COMPUTER_HELPER: '/own' }, here: path.join(modules, 'swoopdive') }), '/own');
});

test('the Mac helper has a name of its own for macOS, so that no other app throws away what was prepared for it', { skip: process.platform !== 'darwin' && 'macOS only' }, () => {
  const plist = fs.readFileSync(path.join(root, 'native/computer-helper-mac/Info.plist'), 'utf8'); assert.match(plist, /<key>CFBundleIdentifier<\/key><string>com\.swoopdive\.helper<\/string>/);
  assert.match(fs.readFileSync(path.join(root, 'scripts/build-helper.sh'), 'utf8'), /__info_plist .*computer-helper-mac\/Info\.plist/);
  if (fs.existsSync(HELPER)) assert.match(fs.readFileSync(HELPER).toString('latin1'), /com\.swoopdive\.helper/, 'the built helper is older than its plist: bash scripts/build-helper.sh');
});

test('package: the guides are in it and in the app, and are found from where the app puts them', () => {
  const own = fs.readdirSync(path.join(root, 'guides')).filter((f) => f.endsWith('.md')).sort(); assert.ok(own.length > 100); assert.deepStrictEqual(packed().map((f) => f.path).filter((f) => f.startsWith('guides/')).sort(), own.map((f) => `guides/${f}`));
  const { PARTS } = require('../tiny/pack/parts'); assert.ok(PARTS.some((p) => p.from === 'guides' && !p.on), 'they are in every package of the app');
  const at = temp(); for (const d of ['src', 'guides']) fs.cpSync(path.join(root, d), path.join(at, 'core', d), { recursive: true }); const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(require("./core/src/guides").ours().list().length))'], { cwd: at, encoding: 'utf8' }); fs.rmSync(at, { recursive: true, force: true }); assert.strictEqual(r.stdout, String(own.length), r.stderr);
});

test('every part of the Mac helper is in its build', () => {
  const fs = require('fs'); const path = require('path'); const root = path.join(__dirname, '..'); const sh = fs.readFileSync(path.join(root, 'scripts', 'build-helper.sh'), 'utf8'); for (const f of fs.readdirSync(path.join(root, 'native', 'computer-helper-mac')).filter((x) => x.endsWith('.swift'))) assert.ok(sh.includes(f), `${f} is not in scripts/build-helper.sh`);
});
