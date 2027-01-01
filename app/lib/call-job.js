'use strict';
/**
 * What the user says and does while SwoopDive makes a call for them, before the AI of the job has begun or beside it: who was called already, what was added, whether it is to rest, and when the call is called off.
 * It asks no AI: in doubt nothing is dialled, and the AI of the job reads the words.
 */
const { turnsRound, flat } = require('./words'); const hang = require('./call-hang'); const { open } = require('../../src/call-clear');
const plain = (t) => flat(String(t || '').normalize('NFC')); const clean = (t) => String(t || '').replace(/[«»]/g, '"').replace(/\s+/g, ' ').trim().slice(0, 600);
/** One and the same person, as far as the names tell: "my gp" and "My G.P.", "Anna" and "Anna Berg"; "Anna" and "Anna's mother" are two. */
function same(a, b, spelled = (n) => [n]) {
  const all = (n) => [...new Set(spelled(String(n || '')).map(plain).filter(Boolean))]; const x = all(a); const y = all(b);
  return x.some((p) => y.some((q) => p === q || (q.startsWith(`${p} `) && !/^(?:s|and|or|und|oder|et|y|e)(?: |$)/.test(q.slice(p.length + 1))) || (p.startsWith(`${q} `) && !/^(?:s|and|or|und|oder|et|y|e)(?: |$)/.test(p.slice(q.length + 1)))));
}
const AGAIN = /(?<![\p{L}\p{N}])(?:again|once more|call back|nochmal|noch ?mal|noch einmal|encore|rappelle|de nuevo|otra vez|de novo|di nuovo|ancora|opnieuw)(?![\p{L}\p{N}])|আবার|फिर|दोबारा|مرة أخرى/iu;
/** Only something more to say, in words that can be said as they are: "also tell him that I come on Friday". Everything else may turn the order round. */
const MORE = /^\W*(?:(?:and|also|oh|ah|please|then|plus|und|auch|ach|bitte|dann|außerdem|noch)[\s,]+)*(?:tell|say|ask|wish|greet|remind|thank|congratulate|let|send (?:him|her|them) my|sag\p{L}*|frag\p{L}*|wünsch\p{L}*|grüß\p{L}*|richt\p{L}*|erinner\p{L}*|dank\p{L}*|gratulier\p{L}*|dis|demande|dile|pregúnta\p{L}*|dille|digli|chiedi\p{L}*|diz|diga|pergunta|zeg|vraag)(?!\p{L})(?! (?:me|us|mir|uns)(?!\p{L}))/iu;
const LEAD = /^\W*(?:(?:and|also|oh|ah|please|then|plus|und|auch|ach|bitte|dann|außerdem|noch)[\s,]+)*/iu;
const adds = (t) => MORE.test(t) && !turnsRound(t) && !/(?<!\p{L})(?:instead|stattdessen|lieber|rather|not|nicht|don['’]t|only|nur)(?!\p{L})/iu.test(t) && !open(String(t).replace(LEAD, ''));
/** `k`: { name, app }. `on`: it was dialled, or the hands had started it. `talks`: somebody is on the line. */
const begin = (k, on = false) => ({ name: k.name, app: k.dial || k.app || '', on, talks: false, added: [], off: '' });
/**
 * Words of the user to a call that is being made. → what is done with them: 'goes on': the call goes on, and the words belong to it; 'off': nothing more is dialled, and what rings is ended, for they may have meant somebody or something else.
 * `calm`: “wait a bit longer”, “wait until she answers”, “no hurry”: it goes on ringing, and there is nothing in it for anybody. `hangsUp`: do they want this call ended, now? (call-hang.js)
 */
const CALM = /^\W*(?:please )?(?:(?:wait|hold on) (?:a (?:bit|little|moment) )?longer|(?:just )?(?:(?:wait|hold on|keep ringing|let it ring) )(?:until|till) (?:she|he|they|somebody|someone) (?:answers?|picks? up|takes? it)|(?:just )?(?:keep ringing|let it ring)(?: (?:a (?:bit|little|moment) )?longer| on)?|(?:there(?:['’]?s| is) )?no hurry)(?!\p{L})(?:,? please(?!\p{L}))?[\s,.;!]*/iu; const rings = (call) => !!call && call.on && !call.talks && !call.off; const calm = (call, t) => rings(call) && CALM.test(clean(t)) && !clean(t).replace(CALM, '');
/** While it only rings: somebody else was meant. What begins as something to pass on is none of these ("tell her to come at five instead"). */
const OTHER = /(?<!\p{L})(?:instead|stattdessen|lieber|i mean(?:t)?|ich mein(?:t)?e|wrong (?:person|number|one|contact)|(?:that|this|it)(?:['’]?s| is) the wrong|falsche[rn]? (?:person|nummer))(?!\p{L})/iu;
const hangsUp = (t) => hang.hangs(t, (x) => MORE.test(x));
function hears(call, text, { fine = () => false } = {}) {
  const t = clean(text); if (!call || call.off || !t) return 'goes on'; if (calm(call, t)) return 'goes on'; const left = hang.rest(rings(call) ? t.replace(CALM, '') : t); /* without "don't hang up" */ if (!left) { call.added.push(t); return 'goes on'; } if (hangsUp(t)) { call.off = 'the user wanted the call ended'; return 'off'; }
  if (fine(t)) return 'goes on'; if (call.talks || (call.on && !turnsRound(left) && (MORE.test(left) || !OTHER.test(left))) || (!call.on && adds(left))) { call.added.push(t); return 'goes on'; }
  call.off = 'the user said something else meanwhile'; return 'off';
}
/** For the one that talks: what it is about, with what has come since. */
const about = (said, call) => (call && call.added.length ? `${said}\nAdded by the user since the call was ordered, the newest last: ${call.added.slice(-6).map((t) => `“${t}”`).join(' ')} What of it concerns this person or this call is said or asked before you say goodbye, unless it has been said already; the newer words count.` : said);
/** For the AI of the job, when it begins: what the user has said to it before it was there. */
const early = (words) => (words.length ? `Said by the user after the order, before you began, the newest last: ${words.slice(-8).map((t) => `“${clean(t)}”`).join(' ')} It belongs to the order, and where it says something else the newer words count.` : '');
/** Waits as long as the user wants it to rest, speaks to it, or writes to it. → true when it had to wait */
async function held(mine, gone, sleep = (ms) => new Promise((r) => { setTimeout(r, ms); })) { const rests = () => !!(mine.rests || mine.minds || mine.writes); if (!rests()) return false; while (rests() && !gone()) await sleep(40); return true; }
/** A wish about its own voice ("you should talk slower") is none for the person who was called a moment ago, unless somebody of the call stands in it ("speak slower to her"). */
const VOICE = /(?<!\p{L})(?:voices?|slow(?:er|ly)?|fast(?:er)?|quick(?:er|ly)|loud(?:er|ly)?|quiet(?:er|ly)?|soft(?:er|ly)?|warm(?:er|ly)?|deeper|higher|lower|friendlier|calmer|clearer|speed|volume|accent|tone|pitch|(?:fe)?male|stimme|langsam(?:er)?|schneller|laut(?:er)?|leiser?|wärmer|tiefer|höher|ruhiger|freundlicher|deutlicher|tempo|lautstärke|akzent|tonfall|voix|lentement|plus (?:vite|fort|bas|doucement)|voz|despacio|más (?:lento|rápido|alto|bajo|fuerte)|mais (?:devagar|rápido|alto|baixo)|voce|più (?:lento|piano|veloce|forte)|stem|langzamer|sneller|harder|zachter)(?!\p{L})/iu;
const THEY = /(?<!\p{L})(?:her|him|them|they|she|he|ihr|ihm|ihnen|sie|er|lui|leur|elle|ella|él|ele|ela|lei|hem|haar|call\p{L}*|phone|anruf\p{L}*|telefon\p{L}*|(?:tell|ask|sag|frag|dis à|demande à|dile a|di a) (?!me(?!\p{L}))\p{L}+)(?!\p{L})/iu;
const ownVoice = (t) => VOICE.test(String(t || '').normalize('NFC')) && !THEY.test(String(t || '').normalize('NFC'));
const NO_PAUSE = 'A call cannot be paused: the other side would hear nothing. Say “stop”, and it hangs up.';
module.exports = { ownVoice, same, AGAIN, adds, begin, hears, calm, hangsUp, about, early, held, NO_PAUSE };
