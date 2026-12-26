// A model of SwoopDive's bar to play with: four orders, the switch "Ask first" / "Auto", a yes in any of these languages, and your own words while it works. Nothing of it leaves the page.
(() => {
  const stage = document.getElementById('stage'); if (!stage) return; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // What it understands besides the orders: a day, an hour or a number (in English or in the language of the order), "warmer", and wait, go on, stop, yes. What it does not know it says.
  const DAYS = { en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], de: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], hi: ['सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार', 'रविवार'] };
  const NUMBERS = [['one', 'एक', 'এক'], ['two', 'दो', 'দুই'], ['three', 'तीन', 'তিন'], ['four', 'चार', 'চার'], ['five', 'पाँच', 'পাঁচ'], ['six', 'छह', 'ছয়'], ['seven', 'सात', 'সাত'], ['eight', 'आठ', 'আট'], ['nine', 'नौ', 'নয়'], ['ten', 'दस', 'দশ'], ['eleven', 'ग्यारह', 'এগারো'], ['twelve', 'बारह', 'বারো']];
  const bengali = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]); const total = (o) => 180 * o.n + 40;
  const ORDERS = [
    { lang: 'en', say: 'Write Lena that we come on Friday', name: 'English', kind: 'mail', app: 'Post', title: 'Weekend by the sea', old: 'Lena: Will you come on Friday or on Saturday?', to: 'To: lena@brandt.example', first: 'Reply', last: 'Send', day: 4, knows: '“on Saturday” or “warmer”',
      text: (o) => (o.warm ? `Dear Lena,\n\nwe are looking forward to it so much! We come on ${DAYS.en[o.day]}. What can we bring?\n\nBest, Sam` : `Hi Lena,\n\nwe come on ${DAYS.en[o.day]}. See you then!\n\nBest, Sam`),
      ask: 'The mail to Lena is ready. Shall I send it?', yes: 'Yes, send it', change: 'Make it warmer', again: (o) => (o.turn === 'warm' ? 'It is warmer now, and not sent yet. Shall I send it?' : `It says ${DAYS.en[o.day]} now, and is not sent yet. Shall I send it?`), done: 'The mail to Lena is sent.', sent: 'Your mail to lena@brandt.example is sent.' },
    { lang: 'hi', say: 'प्रिया को लिखो कि मैं रविवार को पाँच बजे आऊँगी', name: 'Hindi: write Priya that I come on Sunday at five', kind: 'chat', app: 'Talkie', title: 'Priya', old: 'Priya: When will you come?', to: 'Message', last: 'Send', day: 6, n: 5, knows: '“at six”, “on Saturday” or “warmer”',
      text: (o) => { const when = `मैं ${DAYS.hi[o.day]} को ${NUMBERS[o.n - 1][1]} बजे आऊँगी।`; return o.warm ? `प्यारी प्रिया, ${when} तुमसे मिलने का इंतज़ार है!` : when; },
      ask: 'प्रिया के लिए संदेश लिख दिया है, अभी भेजा नहीं है। क्या भेज दूँ?', yes: 'हाँ, भेज दो', change: 'थोड़ा और प्यार से लिखो', again: () => 'बदल दिया है, अभी भेजा नहीं है। क्या भेज दूँ?', done: 'प्रिया को संदेश भेज दिया है।', sent: 'Sent to Priya' },
    { lang: 'bn', say: 'আমার আসাম চা লাগবে, দুই প্যাকেট', name: 'Bengali: I need Assam tea, two packets', kind: 'shop', app: 'Haat Bazaar', title: 'Your order', last: 'Place order', n: 2, knows: '“three packets”',
      ask: 'আসাম চা, ২ প্যাকেট, ডেলিভারি সহ মোট ₹৪০০। কিনব?', yes: 'হ্যাঁ, কিনে ফেলো', change: 'তিন প্যাকেট করো', again: (o) => `এখন ${bengali(o.n)} প্যাকেট, ডেলিভারি সহ মোট ₹${bengali(total(o))}। কিনব?`, done: 'কেনা হয়ে গেছে।', sent: 'Thank you, your order is placed.' },
    { lang: 'de', say: 'Schreib Lena, dass wir am Freitag kommen', name: 'German: write Lena that we come on Friday', kind: 'mail', app: 'Post', title: 'Wochenende am Meer', old: 'Lena: Kommt ihr am Freitag oder am Samstag?', to: 'An: lena@brandt.example', first: 'Antworten', last: 'Senden', day: 4, knows: '“am Samstag” or “herzlicher”',
      text: (o) => (o.warm ? `Liebe Lena,\n\nwir freuen uns so sehr! Wir kommen am ${DAYS.de[o.day]}. Was können wir mitbringen?\n\nViele Grüße, Sam` : `Hallo Lena,\n\nwir kommen am ${DAYS.de[o.day]}. Bis dann!\n\nViele Grüße, Sam`),
      ask: 'Die Mail an Lena ist fertig. Soll ich sie abschicken?', yes: 'Ja, schick es ab', change: 'Schreib es herzlicher', again: (o) => (o.turn === 'warm' ? 'Sie ist jetzt herzlicher. Soll ich sie abschicken?' : `Jetzt steht ${DAYS.de[o.day]} darin. Soll ich sie abschicken?`), done: 'Die Mail an Lena ist abgeschickt.', sent: 'Deine Mail an lena@brandt.example ist gesendet.' },
  ];
  const all = (list) => new RegExp(`^[\\s\\p{P}]*(?:${list})[\\s\\p{P}]*$`, 'iu');
  const YES = /^\W*(?:(?:yes|yeah|yep|ok|okay|sure|do it|send it|buy it|go ahead|ja|jawohl|oui|s[ií]|sì|sim|да|так|tak|evet|haa?n|ji)(?![\p{L}\p{M}])|schick|kauf|हाँ|हां|जी|ठीक|भेज|खरीद|হ্যাঁ|জি|ঠিক|পাঠি|কিনে|نعم|بله|はい|네|예|是|好)/iu;
  const STOP = all('(?:please )?(?:stop|cancel|abort|quit)(?: it| that| now| please)*|no|never mind|do(?:n[’\']t| not) (?:send|buy|do)(?: it| that)?|stopp|halt|nein|abbrechen|brich ab|hör auf|nicht (?:ab)?schicken|नहीं|बंद करो|बस करो|मत भेजो|না|থামো|বন্ধ করো|কিনো না');
  const WAIT = all('(?:please )?(?:wait|hold on|hang on|pause)(?: a| one| for)*(?: moment| minute| second| sec| bit)?(?: please)?|(?:one|just a|a) (?:moment|minute|second|sec)(?: please)?|wart(?:e|en)?(?: mal| bitte| kurz)*|(?:einen )?moment(?: mal| bitte)*|रुको|रुकिए|ज़रा रुको|एक मिनट|দাঁড়াও|একটু দাঁড়াও|অপেক্ষা করো');
  const GO = all('(?:please )?(?:go on|go ahead|carry on|continue|resume|proceed)(?: please)?|(?:mach )?weiter|fahr fort|जारी रखो|आगे बढ़ो|চালিয়ে যাও');
  /** What of this order changes with these words; null: nothing. */
  const wish = (o, t) => {
    const words = t.normalize('NFC').toLowerCase().replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/[০-৯]/g, (d) => d.charCodeAt(0) - 0x9e6).split(/[^\p{L}\p{M}\p{N}]+/u).map((w) => w.replace(/(?:টা|টি)$/, '')); const to = {};
    const day = Math.max(...Object.values(DAYS).map((l) => l.findIndex((d) => words.includes(d.normalize('NFC').toLowerCase())))); if ('day' in o && day >= 0 && day !== o.day) to.day = day;
    const n = words.map((w) => (/^\d+$/.test(w) ? Number(w) : 1 + NUMBERS.findIndex((l) => l.some((x) => x.normalize('NFC') === w)))).find((x) => x > 0 && x <= 12); if (o.n && n && n !== o.n) to.n = n;
    if (o.text && !o.warm && /warm|friendl|kinder|nicer|herzlich|lieb(?!e lena)|freundlich|netter|प्यार/iu.test(t)) to.warm = true; return Object.keys(to).length ? to : null;
  };
  const means = (o, to) => [to.day === undefined ? '' : `on ${DAYS.en[to.day]}`, to.n === undefined ? '' : o.kind === 'shop' ? `${to.n} packet${to.n === 1 ? '' : 's'}` : `at ${NUMBERS[to.n - 1][0]}`, to.warm ? 'warmer' : ''].filter(Boolean).join(', ');
  const make = (tag, cls, ...inner) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inner); return e; }; const button = (cls, text) => { const b = make('button', cls, text); b.type = 'button'; return b; };
  let made = 0; const pointer = () => { const t = document.createElement('div'); const n = ++made; t.innerHTML = '<svg viewBox="-3 -3 30 38" width="30" height="38" aria-hidden="true"><defs><linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1accb8"/><stop offset="1" stop-color="#082e6b"/></linearGradient><clipPath id="cut"><path d="M0 0v28.7l6.7-6.3 4.5 10.9 5-2.1-4.4-10.5h9z"/></clipPath></defs><path d="M0 0v28.7l6.7-6.3 4.5 10.9 5-2.1-4.4-10.5h9z" fill="url(#deep)" stroke="#fff" stroke-width="3.6" stroke-linejoin="round" paint-order="stroke"/><path clip-path="url(#cut)" d="M-2 16c2.600-3 5.200-3 7.800 0s5.200 3 7.800 0 5.200-3 7.800 0" fill="none" stroke="#fff" stroke-width="1.900" opacity=".9"/></svg>'; t.innerHTML = t.innerHTML.replace(/(id="|url\(#)(deep|cut)/g, `$1$2${n}`); return t.firstChild; };
  window.swoopPointer = pointer;

  // The desk: an app, the pointer, the bar
  const app = make('div', 'app'); app.setAttribute('aria-hidden', 'true'); const hand = make('div', 'hand', pointer(), make('span', 'tag', 'Your mouse is yours. I go on with my own.')); hand.setAttribute('aria-hidden', 'true');
  const orb = make('span', 'orb'); const logo = make('img'); logo.src = document.querySelector('.brand img').src; logo.alt = ''; orb.append(logo);
  const state = make('strong', 'state', 'Working'); const rest = button('rest', 'Pause'); const stop = button('stop', 'Stop'); const field = make('input'); field.type = 'text'; field.autocomplete = 'off'; field.maxLength = 120; field.placeholder = 'What next?'; field.setAttribute('aria-label', 'Answer in the model of the bar');
  const sends = button('sends', 'Ask first'); sends.setAttribute('aria-pressed', 'false'); sends.title = 'Ask first or Auto';
  const row = make('form', 'row', orb, state, rest, stop, field, sends); const heard = make('p', 'heard'); heard.setAttribute('role', 'status'); const told = make('p', 'told'); const then = make('p', 'then'); const yes = button('yes', ''); const change = button('', ''); const answer = make('p', 'answer', yes, change); const done = make('ol');
  const box = make('div', 'box', row, heard, told, then, answer, done); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'A model of SwoopDive’s bar');
  const desk = make('div', 'desk', app, hand, box); const orders = make('ul', 'orders'); const picks = ORDERS.map((o, i) => { const s = make('span', '', o.say); s.lang = o.lang; const b = button('', ''); b.append(s, make('span', '', o.name)); b.onclick = () => start(i, true); orders.append(make('li', '', b)); return b; });
  const fine = make('p', 'fine', 'A model that knows these four orders and a few changes. Write “wait”, “on Saturday” or “stop” into the bar while it works, or move your mouse: on a Mac it has a pointer of its own. Nothing you do here leaves your browser, and the apps in it are made up.'); fine.style.marginTop = '16px';
  stage.append(desk, orders, fine); stage.hidden = false;

  let auto = false; let run = 0; let now = null; let paused = false; let mine = false; let asked = 0;
  const show = (e, on) => { e.hidden = !on; };
  const tell = (text, lang, cls = '') => { told.textContent = text; told.lang = lang; told.className = `told ${cls}`; show(told, !!text); };
  /** What you wrote stands there with the answer to it, until the next one or the end. */
  const reply = (you, text) => { const q = make('q', '', you); heard.replaceChildren(...(you ? [q, ' '] : []), text); show(heard, !!text); };
  // The box changes its place: it glides there from where it was.
  const look = (name) => { const a = box.getBoundingClientRect(); box.className = `box ${name}`; if (calm || innerWidth < 900) return; const b = box.getBoundingClientRect(); const x = a.left + a.width / 2 - b.left - b.width / 2; const y = a.top - b.top; if (Math.abs(x) + Math.abs(y) > 4) box.animate([{ transform: `translate(${x}px,${y}px)`, opacity: 0.75 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' }); };
  const wait = async (ms, id) => { for (let left = calm ? 0 : ms; left > 0 || paused; left -= 40) { await new Promise((r) => setTimeout(r, 40)); if (paused) left += 40; if (id !== run) throw new Error('over'); } if (id !== run) throw new Error('over'); };
  const go = async (sel, id, at) => { const t = app.querySelector(sel); if (!t) return; const d = desk.getBoundingClientRect(); const r = t.getBoundingClientRect(); hand.style.transform = `translate(${r.left - d.left + (sel === '.write' ? r.width * 0.72 : Math.min(r.width / 2, 60))}px,${r.top - d.top + (sel === '.write' ? r.height * 0.62 : Math.min(r.height / 2, 24))}px)`; await wait(680, id); hand.classList.remove('click'); void hand.offsetWidth; hand.classList.add('click'); t.classList.add('hit'); if (at) at(); await wait(260, id); t.classList.remove('hit'); };
  const line = (text) => { done.append(make('li', '', text)); while (done.children.length > 5) done.firstChild.remove(); show(done, true); };
  const step = (nowDoing, nextUp) => { tell(nowDoing, 'en'); then.textContent = nextUp ? `Next: ${nextUp}` : ''; show(then, !!nextUp); };

  const el = (cls, text) => make('div', cls, text || ''); const part = (tag, cls, text, lang) => { const e = make(tag, cls, text); if (lang) e.lang = lang; return e; };
  const paint = (o) => {
    const dots = [make('i'), make('i'), make('i')]; const inside = make('div', 'in', part('h5', '', o.title, o.kind === 'mail' ? o.lang : 'en'));
    if (o.kind === 'shop') { const r = make('dl', 'rows'); inside.append(r); count(0, r); inside.append(part('span', 'b last', o.last)); } else { inside.append(part('p', 'old', o.old, o.kind === 'mail' ? o.lang : 'en')); if (o.first) inside.append(part('span', 'b first', o.first, o.lang)); else page(o, inside); }
    app.replaceChildren(make('div', 'bar', ...dots, o.app), inside);
  };
  const page = (o, inside) => inside.append(part('p', 'to', o.to, o.lang), part('div', 'write', '', o.lang), part('span', 'b last', o.last, o.kind === 'mail' ? o.lang : 'en'));
  const count = (n, r = app.querySelector('.rows')) => { const L = n ? [[`Assam tea, 250 g, ${n} packets`, `₹${180 * n}`], ['Delivery', '₹40'], ['Total', `₹${180 * n + 40}`]] : [['The cart is empty', '₹0']]; r.replaceChildren(...L.map(([a, b], i) => make('div', i === 2 ? 'sum' : '', make('dt', '', a), make('dd', '', b)))); };
  // What is right already stays; the rest is written anew from there.
  const letters = (text) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
  const type = async (text, id) => { const w = app.querySelector('.write'); if (calm) { w.textContent = text; return; } const parts = letters(text); const was = letters(w.textContent); let i = 0; while (i < was.length && was[i] === parts[i]) i++; w.textContent = parts.slice(0, i).join(''); for (; i < parts.length; i += 3) { w.textContent += parts.slice(i, i + 3).join(''); await wait(40, id); } };

  const question = (o) => { look('asks'); tell(o.turn ? o.again(o) : o.ask, o.lang); show(then, false); yes.textContent = o.yes; yes.lang = o.lang; change.textContent = o.change; change.lang = o.lang; show(change, !!wish(o, o.change)); show(answer, true); show(done, false); field.placeholder = 'Say yes, or what to change'; if (mine && innerWidth >= 900 && document.activeElement !== field) yes.focus({ preventScroll: true }); }; // whoever writes just now keeps the keyboard
  const finish = async (o, id) => {
    show(answer, false); field.placeholder = 'Correct it here'; look('works'); state.textContent = 'Working'; show(done, done.children.length > 0);
    if (auto && o.kind === 'shop') for (let s = 3; s > 0; s--) { step(`It pays in ${s} s. Stop or Escape twice ends it.`, ''); await wait(1000, id); }
    step(`Clicks “${o.last}”`, 'Looks whether it worked'); await wait(420, id); await go('.last', id, () => { o.gone = true; }); app.querySelector('.in').prepend(part('p', 'sent', o.sent, o.kind === 'mail' ? o.lang : 'en')); line(`Clicked “${o.last}”`); await wait(700, id); over(o.done, o.lang, 'done');
  };
  const rests = (on) => { paused = on; rest.textContent = on ? 'Go on' : 'Pause'; state.textContent = on ? 'It waits' : 'Working'; box.classList.toggle('paused', on); };
  const mute = (on) => { if (on || field.readOnly) field.value = ''; field.readOnly = on; }; // while the model writes its order into the field, you cannot; what you wrote yourself stays
  const over = (text, lang, cls = '') => { now = null; rests(false); reply('', ''); look(cls); tell(text, lang); show(then, false); show(answer, false); show(done, false); field.placeholder = 'What next?'; mute(false); for (const b of picks) b.setAttribute('aria-pressed', 'false'); };
  /** Goes on from what stands there: at the start, after a correction in the middle of it, and after one at the question. */
  const work = async (o, id) => {
    try {
      show(answer, false); look('works'); field.placeholder = 'Correct it here'; show(done, done.children.length > 0);
      if (o.kind === 'shop') {
        const had = o.put; if (!had) { step(`Puts ${o.n} packets into the cart`, 'Fills in the address and the card'); await wait(900, id); line('Found Assam tea, 250 g'); } else if (had !== o.n) { step(`Changes it to ${o.n} packets`, 'Reads the order once more'); await wait(300, id); await go('.rows', id); }
        if (had !== o.n) { count(o.n); o.put = o.n; line(had ? `Changed it to ${o.n} packets` : `Put ${o.n} packets into the cart`); } step('Reads the order once more', auto ? 'Pays' : 'Asks you'); await wait(1000, id); line('Read the order again');
      } else {
        if (app.querySelector('.first')) { step(`Clicks “${o.first}”`, 'Writes the answer'); await wait(500, id); await go('.first', id); app.querySelector('.first').remove(); page(o, app.querySelector('.in')); line(`Clicked “${o.first}”`); } else if (!o.first && !o.in) { step('Clicks into the message', 'Writes it'); await wait(500, id); await go('.write', id); o.in = true; line('Clicked into the message'); }
        const text = o.text(o); if (app.querySelector('.write').textContent !== text) { const anew = !!app.querySelector('.write').textContent; step(anew ? 'Changes what it wrote' : o.kind === 'mail' ? 'Writes the answer' : 'Writes the message', auto ? `Clicks “${o.last}”` : 'Asks you'); if (anew) await go('.write', id); await type(text, id); line(anew ? 'Changed it' : 'Wrote it'); } await wait(500, id);
      }
      if (auto) await finish(o, id); else question(o);
    } catch (e) { if (e.message !== 'over') throw e; /* another order or a correction came, or a stop */ }
  };
  const start = async (i, byHand) => {
    const o = { ...ORDERS[i] }; const id = ++run; now = o; rests(false); reply('', ''); mine = byHand; told.setAttribute('role', byHand ? 'status' : 'none'); picks.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    try {
      done.replaceChildren(); show(done, false); show(answer, false); show(then, false); tell('', 'en'); paint(o); look(''); field.lang = o.lang; mute(true);
      if (!calm) { const s = letters(o.say); for (let k = 0; k < s.length; k += 2) { field.value += s.slice(k, k + 2).join(''); await wait(40, id); } await wait(420, id); }
      mute(false);
    } catch { return; /* another order came, or a stop */ }
    await work(o, id);
  };
  const byYou = () => { mine = true; told.setAttribute('role', 'status'); };
  const alter = (to, you) => { const o = now; Object.assign(o, to); o.turn = to.warm && to.day === undefined ? 'warm' : 'other'; byYou(); rests(false); reply(you, `Understood: ${means(o, to)}.`); return work(o, ++run); };
  const agree = () => { const o = now; if (!o) return; byYou(); reply('', ''); const id = ++run; finish(o, id).catch(() => {}); };
  const end = () => { const o = now; if (!o) return; if (o.gone) { reply('', o.kind === 'shop' ? 'Too late, it is ordered.' : 'Too late, it is sent.'); return; } run++; over(o.kind === 'shop' ? 'Stopped. Nothing was bought.' : 'Stopped. Nothing was sent.', 'en'); };
  /** Your words while an order is running: a stop, a wait, a change, a yes. Each one gets an answer that you see. */
  const listen = (t) => {
    const o = now; const asks = !answer.hidden; if (STOP.test(t) || o.gone) return end();
    if (WAIT.test(t)) { if (!asks) rests(true); return reply(t, asks ? 'It waits for your yes anyway.' : 'It waits. Write “go on”, or what to change.'); }
    const to = wish(o, t); if (to) return alter(to, t);
    if (paused && (GO.test(t) || YES.test(t))) { rests(false); return reply(t, 'It goes on.'); }
    if (YES.test(t)) return asks ? agree() : reply(t, auto ? 'It is on it.' : 'It asks you when it is ready.');
    return reply(t, `This model knows only ${o.knows} here. The real one understands your own words.`);
  };

  yes.onclick = agree; change.onclick = () => { const to = now && wish(now, now.change); if (to) alter(to, now.change); }; stop.onclick = end; rest.onclick = () => rests(!paused);
  sends.onclick = () => { auto = !auto; sends.textContent = auto ? 'Auto' : 'Ask first'; sends.setAttribute('aria-pressed', String(auto)); if (!now) tell(auto ? 'Auto: one order does it all, sending included.' : 'Ask first: it waits for your yes before it sends or buys.', 'en'); else if (auto && !answer.hidden) agree(); };
  row.onsubmit = (e) => {
    e.preventDefault(); const t = field.value.trim(); if (!t) return; field.value = ''; told.setAttribute('role', 'status');
    if (now) return listen(t); const i = ORDERS.findIndex((o) => o.say === t); if (i >= 0) return start(i, true); return tell('This model knows only the four orders below. The real one understands your own words.', 'en');
  };
  stage.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (Date.now() - asked < 900) end(); asked = Date.now(); });

  // Two pointers: yours moves where you like, and SwoopDive's goes on with its work beside it.
  let still = 0; addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !now || paused || !box.classList.contains('works')) return; desk.classList.add('both'); clearTimeout(still); still = setTimeout(() => desk.classList.remove('both'), 1600); }, { passive: true });

  paint(ORDERS[0]); show(heard, false); show(then, false); show(answer, false); show(done, false); tell('Choose an order below, or change the switch first.', 'en');
  // It starts by itself once, when it is seen, so that nobody looks at a picture that stands still.
  if (!calm && 'IntersectionObserver' in window) { const w = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; w.disconnect(); if (!run && document.activeElement !== field) start(0, false); }, { threshold: 0.6 }); w.observe(desk); }
})();
