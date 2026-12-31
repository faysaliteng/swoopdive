'use strict';
/** The page Skills: how the user wants things done, in their own words. A skill from a file, or one with something in it that did not come from them, is shown whole before it can be added. All of it is only text here. */
const skills = (() => {
  let list = []; let draft = null; let at = 0; let edits = ''; const on = (t) => new Date(t).toLocaleDateString(); const auto = (n) => { n.dir = 'auto'; return n; };
  const FROM = { user: 'Written by you', job: 'Made of a job', file: 'From a file', online: 'Found on the internet by itself' }; const call = (action, more = {}) => api.call('skills', { action, ...more });
  const about = (s) => [FROM[s.from] + (s.where ? `: ${s.where}` : ''), s.files.length ? `${s.files.length} small ${s.files.length === 1 ? 'file' : 'files'}` : '', on(s.at), s.used ? `used ${s.used === 1 ? 'once' : `${s.used} times`}` : ''].filter(Boolean).join(' · ');
  /** The text of a skill with its marked lines, and why they are marked. Whatever stands in it is put there as text. */
  function whole(text, marks) {
    const pre = auto(el('pre', { tabIndex: 0, className: 'skill-text' })); const by = new Map(marks.map((m) => [m.line, m])); const lines = text.split('\n');
    lines.forEach((l, i) => { const m = by.get(i + 1); if (m) pre.append(el('mark', { title: m.why, textContent: l || ' ' }), i < lines.length - 1 || m ? '\n' : ''); else pre.append(l + (i < lines.length - 1 ? '\n' : '')); }); return pre;
  }
  const why = (marks) => el('ul', { className: 'marks' }, ...marks.slice(0, 40).map((m) => el('li', {}, m.line ? el('strong', { textContent: `${m.file ? `${m.file}, line` : 'Line'} ${m.line}` }) : '', auto(el('span', { textContent: `${m.line ? ': ' : ''}${m.why}` })))));
  /** Addresses in a skill from a file: SwoopDive types only those that are ticked here. */
  const ticks = (to, got = []) => (to.length ? [el('p', { className: 'soft', textContent: 'It names these addresses. SwoopDive types none of them for this skill unless you allow it:' }), el('div', { className: 'skill-to' }, ...to.map((a) => el('label', { className: 'tick' }, el('input', { type: 'checkbox', value: a, checked: got.includes(a) }), auto(el('span', { textContent: a })))))] : []);
  const ticked = (box) => [...box.querySelectorAll('.skill-to input:checked')].map((i) => i.value);

  function drawDraft() {
    const d = draft; const box = $('skill-draft'); box.hidden = !d; if (!d) { at = 0; return; } if (at === d.at) return; at = d.at; const file = d.from === 'file'; const name = auto(el('input', { value: d.name, maxLength: 60, autocomplete: 'off' })); const serious = d.marks.length;
    const add = button('Add this skill', async () => { const r = await call('accept', { name: name.value.trim(), mails: ticked(box), shown: d.at }); if (r.ok) note(`Added: ${r.name}.`); else note(r.error, true); await refresh(); }, 'main');
    box.replaceChildren(...[
      el('h2', { textContent: file ? 'Look at this skill before you add it' : 'A skill waits for your yes' }), auto(el('p', { textContent: file ? `It comes from ${d.where}. Somebody else may have written it, so read it first.` : 'The AI wrote it down for you, and there is something in it that you did not say yourself, or that is worth a look.' })),
      serious ? el('p', { className: 'warns', textContent: `${serious} ${serious === 1 ? 'place' : 'places'} worth a look. This is a help for your eyes, no proof that the rest is good.` }) : el('p', { className: 'soft', textContent: 'Nothing in it looked unusual. That is a help for your eyes, no proof that it is good.' }), serious ? why(d.marks) : '',
      d.cut ? el('p', { className: 'bad', textContent: 'It is longer than a skill can be. The end was cut off.' }) : '', d.taken ? el('p', { className: 'bad', textContent: 'You have a skill of this name already. Give this one another name.' }) : '',
      el('label', {}, 'Name', name), el('h3', { textContent: 'When to use it' }), auto(el('p', { textContent: d.when || 'It does not say. SwoopDive finds it by its name.' })), el('h3', { textContent: 'What to do' }), whole(d.how, d.marks.filter((m) => !m.file)), ...d.files.flatMap((f) => [el('h3', { textContent: f.name }), whole(f.text, d.marks.filter((m) => m.file === f.name))]),
      d.left.length ? el('p', { className: 'soft', textContent: `Not taken: ${d.left.slice(0, 12).map((f) => `${f.name} (${f.why})`).join(', ')}${d.left.length > 12 ? `, and ${d.left.length - 12} more` : ''}. Programs in a skill are never run.` }) : '', ...ticks(d.to),
      el('p', { className: 'soft', textContent: `A skill says how you want something done. It cannot allow anything: ${file ? 'a job with this one always asks before it sends, posts or pays, also in “Auto”.' : '“Ask first” and “Auto” stay as you chose them.'}` }), el('div', { className: 'row' }, add, button('Do not add it', async () => { await call('refuse'); refresh(); })),
    ].filter(Boolean));
  }
  const open = (li, s) => async () => {
    const was = li.querySelector('.skill-open'); if (was) { was.remove(); return; } const r = await call('get', { id: s.id }); if (!r.ok) { note(r.error, true); return; } const x = r.skill; const box = el('div', { className: 'skill-open' }, ...(x.when && x.when !== x.name ? [el('h3', { textContent: 'When' }), auto(el('p', { textContent: x.when }))] : []), el('h3', { textContent: 'What to do' }), whole(x.how, x.marks.filter((m) => !m.file)), ...x.files.flatMap((f) => [el('h3', { textContent: f.name }), whole(f.text, x.marks.filter((m) => m.file === f.name))]), ...(x.marks.length ? [why(x.marks)] : []), ...ticks(x.to, x.mails));
    for (const i of box.querySelectorAll('.skill-to input')) i.addEventListener('change', () => call('mails', { id: s.id, mails: ticked(box) })); li.append(box);
  };
  function row(s) {
    const li = el('li', { className: `skill${s.on ? '' : ' off'}` }); const flip = el('input', { type: 'checkbox', checked: s.on }); flip.setAttribute('aria-label', `Use the skill ${s.name}`); flip.addEventListener('change', async () => { const r = await call('turn', { id: s.id, on: flip.checked }); if (r && r.ok === false && r.error) note(r.error, true); await refresh(); drawList(true); });
    const gone = button('Delete', () => {}); gone.addEventListener('click', twice(gone, 'Delete it for good?', async () => { await call('drop', { id: s.id }); refresh(); }));
    li.append(el('label', { className: 'tick' }, flip), el('div', {}, auto(el('strong', { textContent: s.name })), s.when && s.when !== s.name ? auto(el('span', { className: 'skill-when', textContent: s.when })) : '', auto(el('small', { textContent: about(s) })), s.marks ? el('small', { className: 'bad', textContent: `${s.marks} ${s.marks === 1 ? 'line' : 'lines'} worth a look` }) : ''));
    const tools = el('div', { className: 'skill-tools' }, button('Read', () => {}), button('Change', () => edit(s)), button('Export', async () => { const r = await api.call('saveSkill', { id: s.id }); if (!r.no) note(r.ok ? `Saved as ${r.name}.` : r.error, !r.ok); }), gone); tools.firstChild.addEventListener('click', open(li, s)); li.append(tools); return li;
  }
  /** `anew`: the user asked for it (search, a change); otherwise what lies open here, or waits for its second click, is not shut by news from the side. */
  function drawList(anew = false) {
    const q = $('skill-find').value.trim().toLowerCase(); const hit = list.filter((s) => !q || `${s.name} ${s.when} ${s.how}`.toLowerCase().includes(q)); $('skill-find').hidden = list.length < 4 && !q; const busy1 = $('skill-list').querySelector('.skill-open, [data-sure]'); if (!anew && busy1 && list.length === $('skill-list').children.length) return;
    $('skill-list').replaceChildren(...hit.map(row)); $('skill-none').hidden = !!hit.length; $('skill-none').textContent = list.length ? 'No skill has these words.' : 'You have no skills yet.'; $('skill-clear').hidden = list.length < 2;
  }
  function form(show) { $('skill-form').hidden = !show; $('skill-new').hidden = show; if (!show) { edits = ''; $('skill-form').reset(); } }
  async function edit(s) { const r = await call('get', { id: s.id }); if (!r.ok) { note(r.error, true); return; } edits = s.id; $('skill-title').textContent = 'Change this skill'; $('skill-name').value = r.skill.name; $('skill-when').value = r.skill.when; $('skill-how').value = r.skill.how; form(true); $('skill-form').scrollIntoView({ block: 'start' }); $('skill-how').focus(); }
  async function read(paths) { if (!paths.length) return; if (paths.length > 1) note('One skill at a time: I read the first one.'); const r = await call('read', { path: paths[0] }); if (!r.ok) note(r.error, true); await refresh(); if (r.ok) $('skill-draft').scrollIntoView({ block: 'start' }); }

  /** Beginnings for a skill of one's own: a press puts one into the form, and nothing is saved before the user presses Save. */
  const BEGIN = [
    ['My invoices', 'When I want an invoice written or changed', 'Open my invoice template in the folder Invoices and save it under a new name.\nThe number is one higher than on the last invoice.\nFill in the customer, the date and the items I name.\nShow it to me at the end and do not send it.'],
    ['Answer my mails', 'When I ask you to answer mails', 'Read the whole conversation first.\nWrite short and friendly, in the language of the other person.\nSign with my first name.\nWhen something is unclear, ask me instead of guessing.'],
    ['Weekly report', 'When I ask for my weekly report', 'Look at my calendar and my sent mails of this week.\nWrite five points: what is done, what is open, what comes next week.\nSave it as a document in the folder Reports, with the date in its name.'],
    ['Sort my downloads', 'When I want my downloads tidied up', 'Put pictures, documents and music from Downloads into a folder each.\nLeave everything from today where it is.\nDelete nothing.\nTell me at the end how many files went where.'],
    ['Look for bugs', 'When I give you a project and want its bugs found', 'Read the README and how the project is tested.\nRun its tests first, then look through the code.\nWrite down each bug with the file, the line, and how to see it.\nTell me the worst one first, and change nothing before I say so.'],
  ];
  $('skill-examples').append(...BEGIN.map(([n, w, h]) => button(n, () => { edits = ''; $('skill-title').textContent = 'A new skill'; form(true); $('skill-name').value = n; $('skill-when').value = w; $('skill-how').value = h; $('skill-form').scrollIntoView({ block: 'start' }); $('skill-how').focus(); })));
  $('memory-examples').append(...['I sign my mails with Best, Sam', 'My invoices are in the folder Invoices on the desktop', 'I like window seats', 'Mum is Anna Berger in my contacts'].map((t) => button(t, () => { $('remember').value = t; $('remember').focus(); $('remember').select(); })));

  $('skill-seek').addEventListener('submit', async (e) => { e.preventDefault(); const q = $('skill-words').value.trim(); if (!q) return; const b = $('skill-seek').querySelector('button'); b.disabled = true; const r = await call('seek', { name: q }); b.disabled = false; if (!r.ok) { note(r.error, true); return; } $('skill-words').value = ''; await refresh(); $('skill-draft').scrollIntoView({ block: 'start' }); });
  $('skill-new').addEventListener('click', () => { edits = ''; $('skill-title').textContent = 'A new skill'; form(true); $('skill-name').focus(); }); $('skill-stop').addEventListener('click', () => form(false)); $('skill-find').addEventListener('input', () => drawList(true));
  $('skill-form').addEventListener('submit', async (e) => { e.preventDefault(); const r = await call('put', { ...(edits ? { id: edits } : {}), name: $('skill-name').value, when: $('skill-when').value, how: $('skill-how').value }); if (!r.ok) { note(r.error, true); return; } note(`Saved: ${r.name}.`); form(false); await refresh(); drawList(true); });
  $('skill-file').addEventListener('click', async () => { const r = await api.call('pickSkill'); if (r && r.error) note(r.error, true); await refresh(); if (r && r.ok && !r.none) $('skill-draft').scrollIntoView({ block: 'start' }); }); $('skill-clear').addEventListener('click', twice($('skill-clear'), 'Delete all of them for good?', async () => { await call('clear'); note('All skills are deleted.'); refresh(); }));
  // On this page a file that is dropped is a skill, on every other one it goes along with the next job.
  document.addEventListener('drop', (e) => { if ($('skills').hidden || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); e.stopImmediatePropagation(); document.body.classList.remove('drop'); read([...e.dataTransfer.files].map(api.pathOf).filter(Boolean)); }, true);
  return { draw(s) { ({ list, draft } = s.skills || { list: [], draft: null }); dot('skills', !!draft); $('skills-note').textContent = `${s.sealed ? 'They are kept encrypted on this computer.' : 'This copy cannot keep them encrypted, so they are gone when SwoopDive quits.'} The AI that does a job hears their names and when each is meant, and the text of the one that fits.`; drawDraft(); drawList(); } };
})();
