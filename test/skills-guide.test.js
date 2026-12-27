'use strict';
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const os = require('os');
const { asked, parse, LIMITS } = require('../src/skills'); const { readSkillFile } = require('../app/lib/skill-files');
const guide = fs.readFileSync(path.join(__dirname, '..', 'docs', 'skills.md'), 'utf8');

test('the guide for skills: what it tells people to say is understood as it says', () => {
  const said = [...guide.matchAll(/^> (.+)$/gm)].map((m) => m[1]); const news = said.filter((s) => s.startsWith('Skill:')).map(asked);
  assert.deepStrictEqual(news.map((s) => s && s.name), ['my invoices', 'tidy my downloads', 'answer customers', 'post a photo']); for (const s of news) assert.ok(s.op === 'new' && s.how.length > 60);
  assert.deepStrictEqual(asked('Make a skill of what you just did.'), { op: 'last', name: '' }); assert.deepStrictEqual(asked('Make a skill of what you just did, call it weekly report.'), { op: 'last', name: 'weekly report' });
  for (const [s, op] of [['Change the skill weekly report: save it on the desktop instead', 'change'], ['Turn off the skill weekly report', 'off'], ['Show my skills', 'show']]) { assert.ok(guide.includes(s), s); assert.strictEqual(asked(s).op, op); }
});

test('the guide for skills: its file can be added as it stands there, and its limits are the real ones', async () => {
  const file = /```markdown\n([\s\S]*?)```/.exec(guide)[1]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-guide-')); const at = path.join(dir, 'SKILL.md'); fs.writeFileSync(at, file);
  const r = await readSkillFile(at, { parse, limits: LIMITS }); assert.ok(r.ok, r.error); const s = r.skill; assert.ok(/weekly/i.test(s.name), s.name); assert.match(s.when, /weekly report or the numbers/); assert.match(s.how, /Do not send it/);
  assert.ok(guide.includes(`${LIMITS.MOST} skills of your own; ${LIMITS.HOW.toLocaleString('en-US')} characters each`)); assert.strictEqual(LIMITS.FILES, 6);
});
