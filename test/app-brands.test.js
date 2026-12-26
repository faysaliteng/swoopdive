'use strict';
/** The small marks beside the names of the AIs: each AI has one or its letter, the same everywhere, from files that are packed with the app. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const brands = require('../app/ui/brands.js'); const { SERVICES } = require('../src/services'); const { NAMES: AGENTS } = require('../src/cli-lines'); const ui = path.join(__dirname, '..', 'app', 'ui'); const read = (f) => fs.readFileSync(path.join(ui, f), 'utf8');
const files = fs.readdirSync(path.join(ui, 'brands')).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));

test('marks: every service and every program is decided: a mark of its own, or its first letter and nothing invented', () => {
  const LETTER = ['Vercel AI Gateway', 'TrustedRouter', 'Groq', 'Together AI', 'Fireworks', 'Cerebras', 'DeepInfra', 'SambaNova', 'Novita AI', 'SiliconFlow', 'Nebius', 'Requesty', 'Jan', 'llama.cpp', 'vLLM', 'OpenCode'];
  const all = [...SERVICES.map((s) => s.name), 'Claude Code', ...Object.values(AGENTS)]; for (const n of all) assert.strictEqual(!brands.of(n), LETTER.includes(n), n); assert.strictEqual(brands.letter('vLLM'), 'V'); assert.strictEqual(brands.letter('some/unknown-model-1'), 'U'); assert.strictEqual(brands.letter(''), '?'); assert.strictEqual(brands.of('localhost:9000'), '');
});

test('marks: a model carries the mark of its maker, whatever service it comes from', () => {
  for (const [id, is] of Object.entries({ 'anthropic/claude-sonnet-5.6': 'claude', 'claude-opus-5-6': 'claude', 'openai/gpt-5.6-mini': 'openai', 'gpt-5.6': 'openai', 'o4-mini': 'openai', 'google/gemini-3.5-pro': 'gemini', 'gemma3:4b': 'gemini', 'deepseek/deepseek-v4': 'deepseek', 'deepseek-r1-distill-llama-70b': 'deepseek', 'x-ai/grok-5': 'grok', 'qwen/qwen3-max': 'qwen', 'mistralai/devstral-2': 'mistral', 'llama3.2:3b': 'meta', 'nvidia/llama-3.3-nemotron-super': 'nvidia', 'moonshotai/kimi-k3': 'kimi', 'z-ai/glm-5': 'glm', 'minimax/minimax-m3': 'minimax', 'cohere/command-a': 'cohere', 'perplexity/sonar-pro': 'perplexity', 'microsoft/phi-4': 'microsoft', 'some/notes-writer-1': '', '': '' })) assert.strictEqual(brands.model(id), is, id);
  assert.strictEqual(brands.mixed('OpenRouter', ['openai/gpt-5.6', 'x/y']), true); assert.strictEqual(brands.mixed('DeepSeek', ['deepseek-chat']), false, 'its own mark again would say nothing'); assert.strictEqual(brands.mixed('Codex', ['gpt-5.6']), false); assert.strictEqual(brands.mixed('GitHub Copilot', ['claude-sonnet-5.6', 'gpt-5.6']), true);
});

test('marks: the files are there, small, without anything that runs or loads, with their licence, and go into every build', () => {
  assert.deepStrictEqual([...brands.ONE, ...brands.MANY].sort(), files.sort(), 'none is missing and none lies there unused'); const css = read('brands.css'); for (const b of brands.ONE) assert.ok(css.includes(`.b-${b} { --mark-of: url(brands/${b}.svg); }`), b); let size = 0;
  for (const f of files) { const t = read(`brands/${f}.svg`); size += Buffer.byteLength(t); assert.match(t, /^<svg[^>]* viewBox="0 0 24 24"/, f); assert.doesNotMatch(t.replace(/xmlns(?::xlink)?="[^"]+"/g, ''), /<script|\son\w+=|https?:|<image|<foreignObject|<style/i, f); if (brands.ONE.includes(f) && f !== 'kimi') assert.doesNotMatch(t, /#[0-9a-f]{3,8}"/i, `${f} has one colour, that of the words`); if (brands.MANY.includes(f)) assert.doesNotMatch(t, /currentColor/, `${f} as a picture would be black`); }
  assert.ok(size < 60000, `${size} bytes`); const l = read('brands/LICENSE.md'); assert.match(l, /Drawn by us, not the makers' logos: claude, codex, copilot, cursor, gemini, grok, kimi, openai\./); assert.match(l, /MIT License — Copyright \(c\) 2023 LobeHub/); assert.match(l, /not\s+connected with these companies or endorsed by them/); assert.doesNotMatch(l, /Akron/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8'), /names and marks of AI services and programs shown in SwoopDive belong to their makers\. SwoopDive is not connected with them or endorsed by them/);
  const { build } = JSON.parse(fs.readFileSync(path.join(ui, '..', 'package.json'), 'utf8')); assert.ok(build.files.includes('ui/**')); assert.ok(!build.files.some((f) => typeof f === 'string' && /^!.*(?:ui|brands|\.svg|\.md)/.test(f)), 'nothing takes them out again'); for (const os of ['mac', 'win', 'linux', 'appx']) assert.ok(!build[os] || !build[os].files, `${os} packs the same files`); assert.doesNotMatch(fs.readFileSync(path.join(ui, '..', 'slim.js'), 'utf8'), /brands|\.svg/);
});

test('marks: they stand beside the name, never instead of it, and the pages only load files of the app', () => {
  const js = read('brands.js'); assert.match(js, /i\.alt = ''/); assert.match(js, /aria-hidden', 'true'/); assert.doesNotMatch(js, /innerHTML|https?:/); assert.doesNotMatch(read('brands.css'), /https?:|url\((?!brands\/)/); for (const f of ['index.html', 'box.html']) { const t = read(f); assert.match(t, /img-src 'self' data:/); assert.ok(t.includes('<script src="brands.js"></script>') && t.includes('<link rel="stylesheet" href="brands.css">'), f); }
  for (const f of ['ai-menu.js', 'ai-menu.css', 'brands.js']) assert.doesNotMatch(read(f), /require\(['"]|ipcRenderer|electron/i, `${f} speaks with the app only through window.swoopdive`);
});
