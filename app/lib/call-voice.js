'use strict';
/**
 * SwoopDive in a call. Its voice goes into "SwoopDive Voice", the microphone of the computer while the call goes on (call-line.js). Where that is not installed it speaks
 * through the speakers, and the microphone of the calling program takes it up: that works in calls in a browser, but programs that use the system's own echo cancelling
 * (WhatsApp, FaceTime) take the voice away again. It hears the other side from the sound that the computer itself plays, never from a microphone, and writes it down here.
 */
const { langOf, hangs } = require('./words'); const { pieces } = require('./mouth'); const { endCall } = require('./call-end');
const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
const HELLO = {
  en: 'Hello, this is the AI assistant of {name}. {name} is not here at the moment. How can I help?', de: 'Hallo, hier ist der KI-Assistent von {name}. {name} ist gerade nicht da. Wie kann ich helfen?', fr: 'Bonjour, ici l\'assistant IA de {name}. {name} n\'est pas là en ce moment. Comment puis-je aider ?', es: 'Hola, soy el asistente de IA de {name}. {name} no está en este momento. ¿En qué puedo ayudar?', it: 'Buongiorno, sono l\'assistente IA di {name}. {name} al momento non c\'è. Come posso aiutare?', pt: 'Olá, aqui é o assistente de IA de {name}. {name} não está no momento. Como posso ajudar?', nl: 'Hallo, u spreekt met de AI-assistent van {name}. {name} is er op dit moment niet. Hoe kan ik helpen?', pl: 'Dzień dobry, mówi asystent AI osoby {name}. {name} jest teraz niedostępny. W czym mogę pomóc?', ru: 'Здравствуйте, это ИИ-помощник {name}. {name} сейчас не может ответить. Чем я могу помочь?', uk: 'Вітаю, це ШІ-помічник {name}. {name} зараз не може відповісти. Чим я можу допомогти?', tr: 'Merhaba, ben {name} adına konuşan yapay zekâ asistanıyım. {name} şu anda burada değil. Nasıl yardımcı olabilirim?',
  ar: 'مرحبًا، أنا مساعد الذكاء الاصطناعي الخاص بـ {name}. {name} غير موجود الآن. كيف يمكنني المساعدة؟', hi: 'नमस्ते, मैं {name} का एआई सहायक बोल रहा हूँ। {name} अभी यहाँ नहीं हैं। मैं क्या मदद कर सकता हूँ?', bn: 'নমস্কার, আমি {name}-এর এআই সহকারী বলছি। {name} এখন নেই। আমি কীভাবে সাহায্য করতে পারি?', zh: '您好，我是{name}的人工智能助手。{name}现在不在。有什么可以帮您？', ja: 'もしもし、{name}のAIアシスタントです。{name}は今、電話に出られません。ご用件をどうぞ。', ko: '안녕하세요, {name} 님의 인공지능 비서입니다. {name} 님은 지금 자리에 없습니다. 무엇을 도와드릴까요?', sv: 'Hej, det här är AI-assistenten åt {name}. {name} är inte här just nu. Hur kan jag hjälpa till?', da: 'Hej, det er AI-assistenten for {name}. {name} er her ikke lige nu. Hvordan kan jeg hjælpe?', cs: 'Dobrý den, tady asistent s umělou inteligencí. Volali jste: {name}. Teď tu není. Jak mohu pomoci?', id: 'Halo, saya asisten AI {name}. {name} sedang tidak ada. Ada yang bisa saya bantu?', vi: 'Xin chào, tôi là trợ lý trí tuệ nhân tạo của {name}. {name} hiện không có ở đây. Tôi có thể giúp gì?',
};
/** Said when the AI has no answer: nobody is left without a word. */
const PASS = {
  en: 'I will pass that on to {name}. Goodbye.', de: 'Ich gebe das an {name} weiter. Auf Wiederhören.', fr: 'Je transmets cela à {name}. Au revoir.', es: 'Se lo haré saber a {name}. Adiós.', it: 'Lo riferirò a {name}. Arrivederci.', pt: 'Vou avisar {name}. Até logo.', nl: 'Ik geef het door aan {name}. Tot ziens.', pl: 'Przekażę to osobie {name}. Do widzenia.', ru: 'Я передам это {name}. До свидания.', uk: 'Я передам це {name}. До побачення.', tr: 'Bunu {name} için not ediyorum. Hoşça kalın.', ar: 'سأنقل ذلك إلى {name}. مع السلامة.', hi: 'मैं यह {name} तक पहुँचा दूँगा। नमस्ते।', bn: 'আমি এটা {name}-কে জানিয়ে দেব। নমস্কার।', zh: '我会转告{name}。再见。', ja: '{name}に伝えておきます。失礼いたします。', ko: '{name} 님께 전해 드리겠습니다. 안녕히 계세요.', sv: 'Jag för det vidare till {name}. Hej då.', da: 'Jeg giver det videre til {name}. Farvel.', cs: 'Vyřídím to. Na shledanou.', id: 'Akan saya sampaikan kepada {name}. Sampai jumpa.', vi: 'Tôi sẽ chuyển lời đến {name}. Xin chào tạm biệt.',
};
const hello = (lang, name) => (HELLO[lang] || HELLO.en).replace(/\{name\}/g, name || (lang === 'en' ? 'the owner of this phone' : ''));

/** Says things in a call or into the room, and knows when they are over. The next sentence is made while the one before is heard. */
/** `aloud`: the user hears our voice too, in their headphones or from the loudspeaker. `plain`: the computer's own voice as sound (plain-voice.js), for a call when no natural voice can say it. */
function createSpeaker({ make: natural, plain = null, emit, sleep = wait, line = null, heard = null, aloud = null }) {
  let turn = 0; let kept = null; const make = async (x) => { const s = await natural(x); return s || !plain || !line || !line.on() ? s : plain(x).catch(() => null); }; const long = (s) => (s.samples.length / s.rate) * 1000;
  const play = async (s, mine) => { if (heard) heard(s); if (line && line.on()) { const r = await line.say(s); if (turn !== mine) { line.hush(); return false; } if (r.ok) { if (aloud) aloud.play(s); emit({ kind: 'talks', on: true }); await sleep(long(s)); return turn === mine; } } emit({ kind: 'sound', samples: s.samples, rate: s.rate, last: true, call: true }); await sleep(long(s)); return turn === mine; };
  return {
    /** The first piece of what is said next is made already, while it still rings. */
    ahead({ text, lang }) { const t = pieces(String(text || ''), true)[0]; if (t && !(kept && kept.text === t && kept.lang === lang)) kept = { text: t, lang, sound: make({ text: t, lang }).catch(() => null) }; },
    /** Resolves when it is said: true, or false when it was cut off. */
    async say({ text, lang, sound = null, more = null }) {
      const mine = ++turn; if (sound) return play(sound, mine); const list = pieces(text, true); const made = []; const fresh = (t) => make({ text: t, lang }).catch(() => null); const at = (i) => { if (i < list.length && !made[i]) { const k = kept && kept.text === list[i] && kept.lang === lang ? kept : null; if (k) kept = null; made[i] = k ? k.sound.then((s) => s || fresh(list[i])) : fresh(list[i]); } return made[i]; }; let on = 0; let open = !!more; at(0);
      const rest = more ? Promise.resolve(more).then((t) => { if (t) list.push(...pieces(t)); }, () => {}).then(() => { open = false; if (turn === mine) at(on + 1); }) : null; // `more`: what is still being written while the beginning is heard
      for (let i = 0; i < list.length || open; i++) {
        if (i >= list.length) { await rest; if (turn !== mine) return false; if (i >= list.length) break; } on = i; const s = await at(i); if (turn !== mine) return false; if (!s) { if (open) await rest; const left = list.slice(i).join(' '); if (!left) return true; if (line && line.on()) await line.close(); /* the loudspeaker is heard by the user's own microphone, never by ours */ emit({ kind: 'speak', text: left, lang, call: true }); await sleep(1200 + left.length * 80); return turn === mine; } at(i + 1); if (!(await play(s, mine))) return false;
      }
      return true;
    },
    hush() { turn++; if (line) line.hush(); if (aloud) aloud.stop(); emit({ kind: 'hush' }); },
  };
}

/**
 * A whole call: says who it is, listens, answers sentence by sentence, and ends with the call, a goodbye or the time.
 * @param {object} ear    the line of a call out of hear.js: { able(), start({ language, onPiece, onSpeech, onLost }), own(on), close() }
 * @param {function} ask  ({ heard, last, config, person, bye }) → { say, waits, bye }: what the AI answers
 */
function createCallTalk({ speaker, ear, hands, ask, now = Date.now, sleep = wait, most = 10 * 60000, still = 20000 }) {
  let cut = false;
  return {
    stop() { cut = true; speaker.hush(); ear.close(); },
    async run({ place, person, config, said = () => {} }) {
      cut = false; const heard = []; const waits = []; let lang = person.lang || ''; let queue = []; let quiet = now(); let mute = ''; let speaks = 0; const theirs = () => speaks > 0 && now() - speaks < 60000; // since when the other side has been speaking; music does not hold it up for ever
      const t0 = now(); lang = lang || (config.how && langOf(config.how, 'en')) || 'en';
      const pass = () => (PASS[lang] || PASS.en).replace(/\{name\}/g, config.me || (lang === 'en' ? 'them' : ''));
      const say = async (text, l = lang) => { while (theirs() && !cut) await sleep(200); if (cut) return; speaks = 0; heard.push({ me: true, text }); said({ me: true, text }); ear.own(true); await speaker.say({ text, lang: l }); ear.own(false); quiet = now(); };
      const deaf = (why) => { mute = `the other side could not be heard (${String(why || 'no sound').replace(/\.$/, '')})`; }; if (!ear.able()) mute = 'the other side cannot be heard, because the speech model is not on this computer'; else ear.start({ language: lang, onPiece: (p) => { queue.push(p.text); quiet = now(); }, onSpeech: (on) => { if (!on) speaks = 0; else if (!speaks) speaks = now(); quiet = now(); }, onLost: deaf }).then((r) => { if (!r.ok && !cut) deaf(r.error); }, (e) => deaf(e && e.message));
      try {
        await sleep(800); await say(hello(lang, config.me)); let end = false; let looked = now(); let greeted = 1;
        while (!cut && !end) {
          await sleep(250); if (now() - looked > 2000) { looked = now(); const s = await hands.state(place, [person]); if (s.ok && !s.state) { end = true; break; } }
          if (now() - t0 > most) { waits.push('was still speaking when the time for a call was over'); await say((await ask({ heard, last: '', config, person, bye: true })).say || '…'); break; }
          if (mute) { waits.push(`called, and ${mute}`); await say(pass()); break; } if (theirs()) continue;
          if (!queue.length) { const spoken = heard.some((h) => !h.me); if (now() - quiet > (spoken ? 2 * still : still)) { if (spoken || greeted > 1) break; greeted++; await say(hello(lang, config.me)); } continue; }
          if (now() - quiet < 800) continue; const last = queue.join(' '); queue = []; heard.push({ me: false, text: last }); said({ me: false, text: last }); const l = langOf(last, lang); if (l !== lang && last.split(' ').length > 3) lang = l;
          const r = await ask({ heard, last, config, person, bye: false }); if (cut) break; waits.push(...(r.waits || [])); if (r.say || r.lost) await say(r.say || pass()); end = !!r.bye && !queue.length;
        }
      } finally { ear.close(); if (!cut) await hands.hangUp(place, [person]).catch(() => {}); }
      return { heard: heard.map(({ me, text }) => ({ me, text })), waits };
    },
  };
}

const HOLD = { en: 'One moment, please, I will check that.', de: 'Einen Moment bitte, ich kläre das kurz.', fr: 'Un instant, s\'il vous plaît, je vérifie.', es: 'Un momento, por favor, lo compruebo.', it: 'Un momento, per favore, verifico.', pt: 'Um momento, por favor, vou verificar.', pl: 'Chwileczkę, już to sprawdzam.', hi: 'एक क्षण, मैं पता करता हूँ।', bn: 'এক মুহূর্ত, আমি জেনে নিচ্ছি।' };
/** Said when the AI has no first words ready in time. */
const OUT = { en: 'Hello, this is {who}. One moment, please.', de: 'Hallo, hier ist {who}. Einen Moment bitte.', fr: 'Bonjour, ici {who}. Un instant, s\'il vous plaît.', es: 'Hola, soy {who}. Un momento, por favor.', it: 'Buongiorno, sono {who}. Un momento, per favore.', pt: 'Olá, aqui é {who}. Um momento, por favor.', hi: 'नमस्ते, मैं {who} बोल रहा हूँ। एक क्षण।', bn: 'হ্যালো, আমি {who} বলছি। এক মুহূর্ত।' };
const WHO = { en: 'the digital assistant of {name}', de: 'der digitale Assistent von {name}', fr: 'l\'assistant numérique de {name}', es: 'el asistente digital de {name}', it: 'l\'assistente digitale di {name}', pt: 'o assistente digital de {name}', hi: '{name} का डिजिटल सहायक', bn: '{name}-এর ডিজিটাল সহকারী' };
const AN = { en: 'a digital assistant', de: 'ein digitaler Assistent', fr: 'un assistant numérique', es: 'un asistente digital', it: 'un assistente digitale', pt: 'um assistente digital', hi: 'एक डिजिटल सहायक', bn: 'একজন ডিজিটাল সহকারী' };

/**
 * A call that the user asked for and in which SwoopDive speaks. The call has been started; here it is waited for the other side, and then talked until it is settled.
 * The answer is thought of as soon as a piece of what they say is written down, and is dropped again when they go on speaking: so the pause before it is the shortest there is.
 * @param {function} ask ({ heard, open, bye }) → the next words, with GOODBYE at the end when it is over
 */
function createOutCall({ speaker, ear, hands, clear = () => false, now = Date.now, sleep = wait, most = 15 * 60000, rings = 70000, still = 15000, pause = 700, greet = 3000 }) {
  let halt = () => {}; let halted = null; let fate = ''; let ending = null; // the call that is being ended, also when its job is over
  /** How long it stays quiet before it is our turn: after a whole sentence hardly at all, as between people; longer when what they said hangs in the air ("and then", "for"). */
  const gap = (text) => pause * (hangs(text) ? 1.6 : /[.!?。？！।]["”»]?$/.test(String(text || '').trim()) ? 0.35 : 1);
  /** What stands on the screen of a call, and how it is ended. `out`: we call, so somebody who rings is not the one of this call. */
  const eyeOn = (place, folk, out) => {
    const y = { seen: false, other: false, shut: false };
    y.look = async () => { const s = await hands.state(place, folk).catch(() => null); y.other = !!(s && s.ok && s.state === 'rings' && !s.end); if (s && s.ok && s.state && !(out && y.other)) y.seen = true; y.shut = !!(s && s.ok === false && !s.pass && / is not open$/.test(s.why || '')); return s && s.ok ? s.state : y.shut ? '' : null; };
    y.end = async (at, sure) => { const e = await endCall({ look: y.look, hangUp: async () => { const r = await hands.hangUp(place, folk); if (r && r.ok) y.seen = true; return r; }, other: () => y.other, at, seen: y.seen, sleep, now }); return e === 'gone' && sure && !y.seen && !y.shut ? 'unsure' : e; }; /* a button with a name that we do not know: it may still ring */
    return y;
  };
  const isEnding = (p) => { const mine = p.catch(() => 'unsure').finally(() => { if (ending === mine) ending = null; }); ending = mine; return mine; };
  return {
    stop() { halt(); speaker.hush(); ear.close(); }, ended: () => ending || Promise.resolve('gone'),
    /** Ends a call that other hands have started: those of the AI of the job (call-rung.js). `at`: when they pressed the button. → 'gone', 'open' or 'unsure' */
    hangUp({ place, at }) { const before = ending; return isEnding((async () => { if (before) await before; return eyeOn(place, [], true).end(at, true); })()); },
    /** As `talks`; what became of the call itself stands there as well. `still`: it is open, `unsure`: or that could not be told, `ends`: it is being ended while this is over already, since the user wants it stopped at once. */
    async run(x) {
      halted = new Promise((y) => { halt = y; }); if (ending) await Promise.race([ending, halted]); fate = ''; const r = await this.talks(x); return { ...r, ...(fate === 'open' ? { still: true } : fate === 'unsure' ? { still: true, unsure: true } : fate === 'ends' ? { ends: ending } : {}) };
    },
    /** `dial`: nobody has called yet; it starts the call, while the first words are thought of → { ok, why }; `pressed` in it: a button for a call was pressed. `gone`: the user had stopped it before this began. */
    async talks({ place, person, me = '', name = '', lang = 'en', ask, said = () => {}, ready = null, dial = null, user = null, patience = 120000, soothe = 22000, gone = () => false }) {
      let cut = gone(); const off = halted; off.then(() => { cut = true; }); if (cut) halt(); let at = 0; const eye = eyeOn(place, [person], !!dial); let dialling = null; const heard = []; let queue = []; let quiet = now(); let speaks = 0; let deaf = ''; let tongue = lang; let t0 = now(); const theirs = () => speaks > 0 && now() - speaks < 60000;
      const able = ear.able();
      let soon = ''; // what they have said so far, written down while the piece is not finished
      const begun = cut || !able ? Promise.resolve() : ear.start({ language: '', quick: true, onPartial: (p) => { soon = String((p && p.pause && p.text) || '').trim(); }, onPiece: (p) => { soon = ''; const text = String((p && p.text) || '').trim(); if (text) queue.push(text); quiet = now(); }, onSpeech: (on) => { if (!on) speaks = 0; else if (!speaks) speaks = now(); quiet = now(); }, onLost: (e) => { deaf = String(e || 'no sound'); } }).then((r) => { if (!r.ok) deaf = r.error; }, (e) => { deaf = (e && e.message) || 'no sound'; });
      let left = 0; let waits = false; // have we said goodbye, and have they asked us to wait?
      const pass = () => (me || tongue === 'en' || !PASS[tongue] ? (PASS[tongue] || PASS.en).replace(/\{name\}/g, me || 'them') : ''); // without a name the sentence is right in English only
      /** What the AI wants to say. `first` of the promise: its first piece, as soon as that is written, or null when there is only the whole. */
      const words = (x) => { let tell; const first = new Promise((y) => { tell = y; }); const onText = (far) => { const p = pieces(String(far).replace(/[\s*_(\[]*\b(?:ASK|GOODBYE|WAIT)\b[\s\S]*$/, '').replace(/^\s*["“]/, '').replace(/\s+/g, ' ').trim(), true); if (p.length > 1 && p[0].length >= 14) tell(p[0]); else if (p.length > 2) tell(`${p[0]} ${p[1]}`); }; const all = whole({ ...x, onText }); all.then(() => tell(null)); all.first = first; return all; };
      /** The voice says the first piece to itself while they may still go on: when it is our turn, the sound is there. */
      let next = null; const voiced = (p) => { const make = (s) => { if (s && p === next && !cut && speaker.ahead) speaker.ahead({ text: s, lang: langOf(s, tongue) || tongue }); }; p.first.then((f) => (f ? make(f) : p.then((w) => make(w.text)))).catch(() => {}); };
      const whole = async (x) => { try { let r = String((await ask({ ...x, holds: !!user, left: left > 0 })) || ''); const w8 = /\bWAIT\b[\s*_.)\]]*$/.test(r); if (w8) r = r.replace(/[\s*_(\[]*\bWAIT\b[\s*_.)\]]*$/, ''); const q = /[\s*_(\[]*\bASK\b[*_]*\s*:\s*([\s\S]+)$/.exec(r); if (q) r = r.slice(0, q.index); const bye = /\bGOODBYE\b/.test(r); return { wait: w8, text: r.replace(/[\s*_"(\[]*\bGOODBYE\b[\s*_".)\]]*/g, ' ').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim(), bye, q: q && user ? q[1].replace(/\bGOODBYE\b/g, ' ').replace(/[*_\])]+\s*$/, '').replace(/\s+/g, ' ').trim() : '' }; } catch (_) { return { text: '', bye: false, lost: true }; } };
      /** `clear`: our voice goes straight into the call and is not in the sound of the computer, so they are heard while it speaks: what they say is not lost, and when they cut in for longer than a word it is quiet at once. */
      const say = async (text, more = null) => {
        for (const t = now(); clear() === true && theirs() && !cut && now() - t < 8000;) await sleep(50); if (cut) return; // nobody is talked over
        const item = { me: true, text }; heard.push(item); said({ me: true, text }); const rest = more && more.then((t1) => { if (!t1 || item.cut || cut) return ''; item.text = `${text} ${t1}`; said({ me: true, text: t1 }); return t1; }); const free = clear() === true; if (!free) { speaks = 0; ear.own(true); } let over = false; const t = now(); const all = Promise.resolve(speaker.say({ text, lang: langOf(text, tongue) || tongue, ...(rest ? { more: rest } : {}) })).then(() => { over = true; }, () => { over = true; });
        if (!free) { await all; ear.own(false); quiet = now(); return; } while (!over && !cut) { await sleep(50); if (speaks && now() - speaks > 900 && now() - t > 900) { item.cut = true; speaker.hush(); break; } } if (!theirs()) quiet = now();
      }; // what was still being written down of them meanwhile stays in the row
      const { look } = eye; const state = () => Promise.race([look(), off.then(() => null)]); let end = 'over'; let kept = false; let talked = false;
      /** They hold the line, and the user is asked. What they say meanwhile is answered, and nobody waits in silence. → false: the call is gone */
      const hold = async (q) => {
        let got = null; user.ask(q).then((a) => { got = { text: String(a || '').trim() }; }, () => { got = { text: '' }; }); const t = now(); let told = now(); let looked = now(); let gone = 0;
        while (!cut && !got && now() - t < patience) {
          await sleep(80); if (now() - looked > 2000) { looked = now(); if ((await state()) === '') { if (++gone > 1) { user.drop(); return false; } } else gone = 0; } if (theirs()) continue;
          const spoke = queue.length && now() - quiet >= gap(queue[queue.length - 1]); if (!spoke && now() - told < soothe) continue; if (spoke) { const text = queue.splice(0).join(' '); heard.push({ me: false, text }); said({ me: false, text }); } const w = await words({ heard, holding: q }); if (got || cut) break; if (w.text) await say(w.text); told = now(); if (w.bye) { user.drop(); return false; }
        }
        if (!got) user.drop(); heard.push({ user: true, q, text: got ? got.text : '' }); return true;
      }; // the call stays, although the talk has not begun
      /** Says what the AI wrote and does what belongs to it. → true: the call is over */
      const follow = async (p, n = 0) => {
        const f = await p.first; if (cut) return true; if (f) await say(f, p.then((x) => { const k = x.text.indexOf(f); return k < 0 ? '' : x.text.slice(k + f.length).trim(); })); const w = await p; if (cut) return true; const text = f || w.text || (w.q ? HOLD[tongue] || HOLD.en : w.bye ? '' : pass()); if (!f && text) await say(text); if (cut) return true;
        if (w.q && n < 5) { if (!(await hold(w.q))) return true; soon = ''; return follow(words({ heard }), n + 1); } waits = !!w.wait;
        if (w.lost || !(w.bye || left)) return !!w.lost; if (!w.bye) { left = 0; return false; } // they still wanted something
        if (left++ || !text) return true; const t = now(); while (!cut && now() - t < 2200 && !theirs() && !queue.length) await sleep(60); return cut || !(theirs() || queue.length); // their goodbye is waited for, and ours is not said a second time
      };
      const went = async () => {
        if (cut) return { answered: false, heard, why: 'the user stopped it' }; if (!able) return { answered: false, heard, why: 'the other side cannot be heard, because no speech model is on this computer: it comes with the page Look and voice' }; const first = words({ heard, open: true }); if (speaker.ahead) first.then((w) => { if (w && w.text && !cut) speaker.ahead({ text: w.text, lang: langOf(w.text, tongue) || tongue }); });
        if (dial) { dialling = Promise.resolve().then(dial).catch((e) => ({ ok: false, why: String((e && e.message) || e).slice(0, 120) })).then((d1) => { at = now(); return d1; }); const d = await Promise.race([dialling, off]); if (cut) return { answered: false, heard, why: 'the user stopped it' }; if (!d || !d.ok) { kept = true; return { answered: false, undialled: true, ...(d && d.pressed ? { pressed: true } : {}), ...(d && d.busy ? { busy: true } : {}), heard, why: (d && d.why) || 'the call could not be started' }; } queue = []; soon = ''; t0 = now(); }
        let wrong = 0; let checked = !ready; /* does the program of the call listen to our voice? Asked while it rings, and once more when somebody has answered */ const way = async () => { const r = await ready(); if (r === true) checked = true; wrong = typeof r === 'string' ? wrong + 1 : 0; return r; }; let seen = false; let none = 0; let answered = false; let looked = 0;
        while (!cut && !answered) { // it rings until somebody speaks, or the clock of the call runs
          await sleep(150); if (queue.length) { answered = true; break; } /* words, not sounds: the ringing is none */ if (now() - t0 > rings) return { answered: false, heard, why: 'nobody answered' };
          if (now() - looked > 900) { looked = now(); if (!checked) { const r = await way(); if (typeof r === 'string' && wrong > 3) { kept = true; return { answered: false, open: true, heard, uses: r, why: 'the program of the call listens to another microphone' }; } } const s = await state(); if (s === 'on') { answered = true; seen = true; } else if (s) { seen = true; none = 0; } else if (s === '' && seen && ++none > 2) return { answered: false, heard, why: 'the call ended before anybody answered' }; }
        }
        if (cut) return { answered: false, heard, why: 'the user stopped it' }; talked = true; if (!checked) await way(); await begun; for (const t = now(); !cut && now() - t < 9000 && (theirs() || (queue.length ? now() - quiet < Math.min(500, gap(queue[queue.length - 1])) : now() - t < greet));) await sleep(60); // who is called speaks first, as everywhere on the phone; only when nothing comes do we begin
        if (queue.length) { const text = queue.splice(0).join(' '); heard.push({ me: false, text }); said({ me: false, text }); tongue = langOf(text, tongue) || tongue; } const w0 = await Promise.race([first, sleep(6000).then(() => null)]); const l0 = OUT[tongue] ? tongue : 'en'; const who = `${name ? `${name}, ` : ''}${me ? WHO[l0].replace('{name}', me) : AN[l0]}`; await say((w0 && w0.text) || OUT[l0].replace('{who}', who));
        let asked = 0; let about = ''; const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); let on = now(); let poked = 0; none = 0; /* a window that tells nothing of its call ends none */
        while (!cut) {
          await sleep(60); if (now() - on > 2000) { on = now(); const s = await state(); if (s === '' && seen) { if (++none > 1) break; } else { none = 0; if (s) seen = true; } }
          if (deaf) { const w = await words({ heard, bye: true }); { const x = w.text || pass(); if (x) await say(x); } end = `the other side could not be heard any more (${deaf})`; break; }
          if (now() - t0 > most) { const w = await words({ heard, bye: true }); if (w.text) await say(w.text); end = 'the longest time for a call was over'; break; }
          { const all = [...queue, ...(soon ? [soon] : [])].join(' '); if (all && (soon || queue.length > asked)) { if (plain(all) !== about) { about = plain(all); next = words({ heard: [...heard, { me: false, text: all }] }); voiced(next); } if (!soon) asked = queue.length; } } // thought of as soon as they pause; said only when they are through
          if (theirs()) continue;
          if (!queue.length) { if (now() - quiet > (waits ? 4 * still : still)) { if (poked++ > 1) { end = 'the other side said nothing any more'; break; } const w = await words({ heard: [...heard, { me: false, text: '(silence)' }] }); waits = false; if (!queue.length && !theirs() && w.text) { await say(w.text); if (w.bye) break; } else quiet = now(); } continue; }
          if (now() - quiet < gap(queue[queue.length - 1])) continue; const n = asked; const going = next; await going.first; if (cut) break; if (theirs() || queue.length > n) continue; const text = queue.splice(0, n).join(' '); heard.push({ me: false, text }); said({ me: false, text }); tongue = langOf(text, tongue) || tongue; poked = 0; asked = 0; next = null; about = '';
          if (await follow(going)) break;
        }
      }; let out = null;
      try { const p = went(); p.catch(() => {}); out = await Promise.race([p, off.then(() => ({ answered: talked, heard, ms: now() - t0, why: 'the user stopped it' }))]); } finally { // a stop waits for nobody, neither for an AI that thinks nor for a window that is read
        ear.close(); /* a call never stays open behind us, also when the user has stopped it: it is looked whether it is gone, and ended again when not (call-end.js). What was never begun, or belongs to somebody else, is left alone. */
        const was = cut; const ends = (async () => { const d = dialling && await dialling; if (kept || (dial && !(d && (d.ok || (was && d.pressed))))) return 'gone'; return eye.end(at, !!dial || talked); })(); isEnding(ends);
        fate = await Promise.race([ending, off.then(() => sleep(400)).then(() => 'ends')]); // a stop is over at once, and the call is ended behind it
      }
      return out || { answered: true, heard, ms: now() - t0, why: cut ? 'the user stopped it' : end };
    },
  };
}
module.exports = { createSpeaker, createCallTalk, createOutCall, hello, HELLO, PASS };
