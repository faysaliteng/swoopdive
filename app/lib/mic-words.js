'use strict';
/**
 * What people say about the microphone of SwoopDive, about how long it waits when they pause, and about what it may put right by itself. Part of own-settings.js: each entry is [what is said, what it changes (the
 * settings now, the words found)], as written by `flat` in words.js: small letters, no accents, no dots. Three things stand beside the settings there: `asked`, a question mark ends it, `working`, a job runs, and `deaf`, something is wrong with
 * the microphone, and it has just said so. “Unmute my microphone” mostly means a meeting, and is a job: its own listening is turned on only by what says that it is its own, or while it says that it is deaf. While a job
 * runs, only what can mean nobody else is taken, and the rest goes to the job.
 */
const { flat } = require('./words');
const MIC = '(?:microphone|mic|mike)'; const THE = '(?:the|your|my|this)'; const FIX = '(?:repair|fix|mend|check|test|restart|reset|reopen|heal)';
const MIKRO = 'mikro(?:fon|phon)?'; const MAIK = 'মাইক(?:্রোফোন)?(?:টা|টি|টাকে)?'; const MAIKH = 'माइक(?:्रो(?:फ|फ़)ोन)?'; const BN = '(?:(?:তোমার|আপনার|আমার) )?'; const HI = '(?:(?:अपना|तुम्हारा|आपका|मेरा) )?'; const DO = '(?:করো|কর|করুন|করে দাও|করে দিন|করে দে)'; const DOH = '(?:करो|कर|करें|कीजिए|कर दो|कर दीजिए)';
/** Whose microphone it is, is said: SwoopDive's. */
const OURS = /(?:^| )(?:your|yourself|swoop ?dive'?s?|dein\p{L}*|ton|votre|tu|tuo|teu|seu|свой|твой|তোমার|আপনার|अपना|तुम्हारा|आपका)(?= |$)|hear me|for your name|listen (?:with|through|to|on) /u;
const own = (now, said, x) => (now.working && !now.deaf && !OURS.test(said) ? null : x); const mine = (x) => (now, m) => own(now, m[0], x);

const ON = [
  `(?:turn|switch) on ${MIC}|${MIC} on|${MIKRO} an`, `(?:turn|switch|put) on ${THE} ${MIC}(?: back)?(?: on)?`, `(?:turn|switch|put) ${THE} ${MIC} (?:back )?on`, `(?:unmute|activate|enable|open|start|wake) ${THE} ${MIC}`, 'start listening(?: to me)?(?: for (?:your|the) name)?(?: all the time)?', 'listen (?:to me |for (?:your|the) name )(?:again|all the time)', 'listen for your name',
  `(?:schalte?|mach|stell) (?:dein|das|mein) ${MIKRO} (?:wieder )?(?:an|ein)`, `(?:aktiviere?|entstumme?) (?:dein|das|mein) ${MIKRO}`, '(?:allume|rallume|active|reactive|ouvre) (?:ton|le|mon) micro(?:phone)?', '(?:enciende|activa|prende|abre) (?:tu|el|mi) (?:microfono|micro)', '(?:accendi|attiva|riattiva) (?:il tuo |il mio |il )(?:microfono)', '(?:liga|ligue|ativa|ative) (?:o teu |o seu |o meu |o )microfone', '(?:включи|включите) (?:(?:свой|твой|мой) )?микрофон',
  `${BN}${MAIK} (?:আবার )?(?:চালু|অন|আনমিউট) ${DO}`, `${HI}${MAIKH} (?:फिर से )?(?:चालू|ऑन|अनम्यूट) ${DOH}`,
];
const OFF = [
  `(?:turn|switch|shut) off your ${MIC}`, `(?:turn|switch|shut) your ${MIC} off`, `(?:mute|deactivate|disable|close) your ${MIC}`, 'stop listening(?: to me)?(?: for (?:your|the) name)?(?: all the time)?', '(?:don\'t|do not|never) listen (?:to me )?(?:all the time|for (?:your|the) name|any ?more)',
  `(?:schalte?|mach|stell) dein ${MIKRO} (?:aus|ab)`, 'hor(?:e)? auf (?:mir )?zuzuhoren', 'hor(?:e)? (?:mir )?nicht mehr zu', '(?:eteins|coupe|desactive|ferme) ton micro(?:phone)?', '(?:apaga|desactiva|cierra) tu (?:microfono|micro)', '(?:spegni|disattiva) il tuo microfono', '(?:desliga|desligue|desativa) o (?:teu|seu) microfone', '(?:выключи|выключите) (?:свой|твой) микрофон',
  `(?:তোমার|আপনার) ${MAIK} (?:বন্ধ|অফ|মিউট) ${DO}`, `(?:अपना|तुम्हारा|आपका) ${MAIKH} (?:बंद|बन्द|ऑफ|म्यूट) ${DOH}`,
];
const BROKEN = [
  `${FIX}(?: ${THE})?(?: own)? ${MIC}(?: yourself| by yourself| please)?`, '(?:why )?(?:can\'?t|don\'t|do not|can not|cannot|dont) you hear me', 'you (?:can\'?t|don\'t|do not|cannot|dont) hear me', `your ${MIC} (?:does not|doesn't|is not|isn't) (?:work|working|on)|your ${MIC} is (?:broken|dead|off|muted)`, `i think your ${MIC} is (?:broken|dead|off|muted|not working)`,
  `(?:dein|das|mein) ${MIKRO} reparieren|repariere? (?:dein|das|mein) ${MIKRO}`, `${BN}${MAIK} ঠিক ${DO}`, `${HI}${MAIKH} ठीक ${DOH}`,
];
/** A question is no order: it is looked at and answered, and nothing is touched, also while a job runs. */
const IS = '(?:(?:still|even|really|actually|currently|now) )?'; const NOW = '(?: (?:or not|now|right now|at the moment|currently|still))?';
const HOW = '(?:(?:turned |switched )?(?:on|off)|working|ok|okay|alright|all right|fine|broken|dead|muted|unmuted|open|active|blocked|enabled|disabled)(?: or (?:on|off|muted|broken))?';
const ASK = [
  `(?:why )?is your ${MIC} ${IS}${HOW}${NOW}`, `does your ${MIC} ${IS}work${NOW}`, `(?:tell me|check|see|say|look|find out) (?:if|whether) your ${MIC} (?:is ${IS}${HOW}|${IS}works)${NOW}`, `(?:which|what) ${MIC} (?:do you ${IS}(?:use|have|hear me (?:with|through)|listen (?:to|with|through))|are you ${IS}(?:using|on|listening (?:to|with|through)))${NOW}`,
  `ist dein ${MIKRO} (?:noch |gerade |wirklich )?(?:an|aus|ein|ok|okay|stumm|kaputt|offen|eingeschaltet|angeschaltet|ausgeschaltet|abgeschaltet|stummgeschaltet)|(?:geht|funktioniert) dein ${MIKRO}(?: noch)?|welches ${MIKRO} (?:benutzt|nutzt|nimmst) du`, 'est ce que ton micro(?:phone)? (?:marche|fonctionne|est (?:allume|eteint|coupe|active|desactive|ouvert))', '(?:esta (?:encendido|apagado|activado|silenciado) tu (?:microfono|micro)|funciona tu (?:microfono|micro))',
  `(?:তোমার|আপনার) ${MAIK} কি (?:চালু|বন্ধ|অন|অফ|মিউট|ঠিক)(?: করা)?(?: আছে)?`, `क्या (?:तुम्हारा|आपका) ${MAIKH} (?:चालू|बंद|बन्द|ऑन|ऑफ|म्यूट|ठीक) है`,
];
const QUIET = { set: { voiceWake: false }, why: 'I do not listen for my name any more. I hear you only while you press the button or the key. “Turn on your microphone” changes that again.' };

/* By itself, or only when they are asked. */
const ALONE = '(?:by yourself|yourself|on your own|automatically|by itself|without asking(?: me)?(?: first)?|without my (?:ok|okay|permission))'; const TURNS = `(?:(?:unmute|repair|fix|touch|change) ${THE} ${MIC}|(?:turn|switch) (?:on|up) ${THE} ${MIC}|(?:turn|switch) ${THE} ${MIC} (?:on|up))`; const TURNING = `(?:(?:unmuting|repairing|fixing|touching|changing) ${THE} ${MIC}|(?:turning|switching) (?:on|up) ${THE} ${MIC}|(?:turning|switching) ${THE} ${MIC} (?:on|up))`;
const WHEN = '(?: (?:when|if|whenever) (?:it is|it\'s|i have|i\'ve|i) (?:muted|mute|off|switched off|turned off|turned down)(?: it)?(?: myself)?)?';
const CARE = [
  [`(?:don't|do not|never|please don't) ${TURNS}(?: ${ALONE})?${WHEN}|stop ${TURNING}(?: ${ALONE})?${WHEN}|(?:always )?ask me(?: first)? before you ${TURNS}|(?:leave|keep) ${THE} ${MIC} (?:muted|off|alone)${WHEN}|(?:schalte?|mach|stell) (?:dein|das|mein) ${MIKRO} (?:nicht|nie) (?:von )?(?:selbst|allein|alleine|automatisch) (?:an|ein)|frage? mich(?: erst| zuerst)? bevor du (?:dein|das|mein) ${MIKRO} (?:an|ein)(?:schaltest|machst)`, { set: { micCare: 'ask' }, why: 'I do not switch the microphone on by myself any more. When it is muted or switched off I say so, and you decide.' }],
  [`(?:you (?:may|can|should) |always )?${TURNS} (?:always )?${ALONE}${WHEN}|(?:don't|do not|no need to) ask me(?: first)? before you ${TURNS}|(?:schalte?|mach|stell) (?:dein|das|mein) ${MIKRO} (?:immer )?(?:von selbst|selbst|allein|alleine|automatisch) (?:wieder )?(?:an|ein)`, { set: { micCare: 'self' }, why: 'A microphone that I find muted or switched off I switch on by myself now, and I say so. What you switch off while I listen stays off.' }],
];

/* How long it waits when they pause. */
const COUNT = { 1: 'a|an|one|ein|eine|einen|une|un|uno|una|এক|एक', 2: 'two|zwei|deux|dos|দুই|দু|दो', 3: 'three|drei|trois|tres|তিন|तीन', 4: 'four|vier|quatre|cuatro|চার|चार', 5: 'five|funf|cinq|cinco|পাঁচ|पांच|पाँच', 6: 'six|sechs|seis|ছয়|छह', 7: 'seven|sieben|sept|siete|সাত|सात', 8: 'eight|acht|huit|ocho|আট|आठ', 10: 'ten|zehn|dix|diez|দশ|दस' };
const N = `(\\d{1,2}|${Object.values(COUNT).join('|')}) ?(?:seconds?|secs?|sekunden?|secondes?|segundos?|সেকেন্ড|सेकंड|सेकेंड|सेकण्ड)`; const nf = (s) => s.normalize('NFKC').normalize('NFC'); const many = (w) => (/^\d+$/.test(w) ? Number(w) : Number((Object.entries(COUNT).find(([, l]) => nf(l).split('|').includes(nf(w))) || [2])[0])); const CAN = [1, 2, 3, 5];
const STOP = '(?:pause|paused|make a pause|stop|stopped|stop (?:talking|speaking)|stopped (?:talking|speaking)|finish(?:ed)?(?: (?:talking|speaking|my sentence))?|am done(?: (?:talking|speaking))?|am (?:silent|quiet|thinking)|\'m (?:silent|quiet|thinking|done)|go quiet|go silent|think|say nothing)'; const WHENEVER = '(?:when|whenever|after|if|once|as soon as|every time|while)'; const AFTER = `${WHENEVER} i ${STOP}`;
const BEGIN = '(?:start(?:ing)?|begin(?:ning)?|answer(?:ing)?|reply(?:ing)?|react(?:ing)?|act(?:ing)?)'; const BEFORE = `before (?:you )?${BEGIN}`; const BIT = '(?:(?:a (?:little )?bit|a little|much|even|some|etwas|ein bisschen|noch) )?';
const WAIT = 'your (?:pause|(?:waiting|wait) time)'; const waits = (n) => { const to = CAN.reduce((a, b) => (Math.abs(b - n) <= Math.abs(a - n) ? b : a)); const sec = `${to} second${to === 1 ? '' : 's'}`; return { set: { voicePause: to }, why: to === n ? `I wait ${sec} now after you pause.` : `I can wait 1, 2, 3 or 5 seconds: after you pause it is ${sec} now.` }; };
const more = (now) => { const i = CAN.indexOf(now.voicePause || 2); const to = CAN[Math.min(CAN.length - 1, i + 1)]; return to === CAN[i] ? { set: { voicePause: to }, why: 'I wait 5 seconds after you pause already, that is the longest. Hold the key or the button down while you talk, and I wait until you let go.' } : waits(to); };
const less = (now) => { const i = CAN.indexOf(now.voicePause || 2); return i <= 0 ? { set: { voicePause: 1 }, why: 'I wait only 1 second after you pause already, that is the shortest.' } : waits(CAN[i - 1]); };
const num = (m) => many(m.slice(1).find((x) => x !== undefined));
/* Words that can only be about the talk with SwoopDive come first; the others, while a job runs, are for the job. “The pause” is none of them: in a sound or a film there are pauses, too. */
const PAUSE = [
  [[`(?:wait|hold on|pause|give me|leave me)(?: for| at least| about| up to)* ${N}(?: of silence| of time)? ${AFTER}(?: ${BEFORE})?`, `${AFTER} (?:wait|hold on|give me)(?: for| at least| about| up to)* ${N}(?: ${BEFORE})?`,
    `warte?(?: mindestens| etwa)? ${N} (?:wenn ich (?:eine pause mache|pausiere|nachdenke|nichts sage|still bin|aufhore|nicht (?:mehr )?(?:rede|spreche))|nach (?:meiner|einer) pause)`, `attends ${N} (?:quand|lorsque|apres que) je (?:fais une pause|m'arrete|me tais|reflechis)`, `espera ${N} (?:cuando|si|despues de que) (?:hago una pausa|haga una pausa|me callo|me calle|paro|pare|pienso)`,
    `আমি (?:থামলে|থামার পর|থেমে গেলে|চুপ করলে|চুপ থাকলে) ${N} (?:অপেক্ষা|ওয়েট) ${DO}`, `(?:जब मैं (?:रुकूं|रुकूँ|चुप रहूं|चुप रहूँ|सोचूं|सोचूँ)|मेरे रुकने|मेरे चुप होने)(?: तो| पर| के बाद)? ${N} (?:रुको|रुकना|इंतजार करो|प्रतीक्षा करो|रुकें)`], (_now, m) => waits(num(m))],
  [[`wait ${BIT}longer ${AFTER}(?: ${BEFORE})?`, `(?:give|leave|allow) me ${BIT}(?:more )?time ${AFTER}`, '(?:give|leave|allow) me (?:more|a (?:little )?bit more|some) time to (?:think|talk|speak|finish my sentence|finish talking|finish speaking)', `(?:(?:don't|do not|never|stop|quit) (?:cut|cutting|interrupt|interrupting)|you (?:keep |always |are always |constantly )*(?:cut|cutting|interrupt|interrupting)) me(?: off| short)?(?: (?:so|too) (?:early|soon|quickly|fast))?(?: all the time| mid sentence| in the middle(?: of (?:a|my) sentence)?)?(?: (?:when|while) i (?:am |'m )?(?:still )?(?:pause|think|talk|speak|talking|speaking|thinking))?`, 'let me finish (?:talking|speaking|my sentences?|what i (?:say|am saying|want to say))',
    'lass mich (?:bitte )?(?:ausreden|zu ende reden|zu ende sprechen)', 'unterbrich mich nicht(?: (?:immer|standig|so fruh|so schnell))?', 'fall mir nicht ins wort', 'ne me coupe(?:z)? pas(?: la parole)?', 'ne m\'interromps pas', 'laisse moi finir(?: ma phrase| de parler)?', 'no me (?:interrumpas|cortes)', 'dejame terminar(?: de hablar)?'], more],
  [[`wait ${BIT}(?:less|shorter) ${AFTER}(?: ${BEFORE})?`, `(?:you (?:always )?wait|(?:don't|do not) wait|stop waiting) (?:so|too|that) long ${AFTER}(?: ${BEFORE})?`, `(?:start|begin|answer|react) ${BIT}(?:sooner|earlier|faster|quicker) ${AFTER}`], less],
  ...[[[`(?:wait)(?: for| at least| about| up to)* ${N}(?: of silence)? ${BEFORE}`, `(?:set|change|make|put|turn) (?:your (?:pause|silence|wait)|(?:the|your|my) (?:waiting|wait) time)(?: time| length)?(?: to| at)? ${N}(?: long)?`, `warte?(?: mindestens)? ${N} bevor du (?:anfangst|loslegst|beginnst|antwortest|startest)`, `(?:stell|stelle|setz|setze) deine pause auf ${N}`], (_now, m) => waits(num(m))],
    [[`wait ${BIT}longer ${BEFORE}`, `(?:make|set) ${WAIT} (?:a (?:little |bit )?)?longer|(?:increase|extend|lengthen) ${WAIT}|${WAIT} is (?:much |a bit |a little )?(?:too|so) short`, `warte? ${BIT}langer bevor du (?:anfangst|loslegst|beginnst|antwortest|startest)`, '(?:আমাকে )?(?:মাঝপথে |মাঝখানে )?(?:থামিয়ে দিও না|থামাবে না|থামিও না)', '(?:(?:আমাকে|আমার) )?কথা শেষ করতে দাও', '(?:मुझे )?बीच में मत (?:टोको|रोको|काटो)', '(?:मुझे )?(?:अपनी )?बात पूरी करने दो'], more], [[`wait ${BIT}(?:less|shorter) ${BEFORE}`, `(?:make|set) ${WAIT} (?:a (?:little |bit )?)?shorter|(?:decrease|reduce|shorten) ${WAIT}|${WAIT} is (?:much |a bit |a little )?(?:too|so) long`, `(?:(?:don't|do not) wait|stop waiting|you (?:always )?wait) (?:so|too|that) long ${BEFORE}`, 'warte? nicht so lange? bevor du (?:anfangst|loslegst|beginnst|antwortest|startest)'], less]].map(([l, f]) => [l, (now, m) => (now.working ? null : f(now, m))]),
].map(([l, f]) => [l.join('|'), f]);

const REST = [
  ...CARE.map(([s, x]) => [s, (now, m) => (now.working && !/your/.test(m[0]) ? null : x)]), ...PAUSE,
  [OFF.join('|'), (now, m) => (now.working && !OURS.test(m[0]) ? null : QUIET)], [ON.join('|'), (now, m) => (now.deaf || OURS.test(m[0]) || (!now.working && /listen/.test(m[0])) ? { mic: 'on' } : null)], [ASK.join('|'), () => ({ mic: 'state' })], [BROKEN.join('|'), (now, m) => own(now, m[0], { mic: now.asked && /^(?:i think )?your /.test(m[0]) ? 'state' : 'fix' })],
  [`(?:use|take|try|switch to|change to|listen (?:with|through|to|on)) (?:the |my |your )?(?:usual|default|normal|standard|automatic|computer\'?s?)(?: own)? ${MIC}|(?:choose|pick|select|find) (?:the |your |a )?${MIC} (?:by )?yourself`, mine({ mic: 'use', name: '' })],
  [`(?:use|take|try|switch to|change to|listen (?:with|through|to|on)) (?:the |my |your |an)?(?:other) ${MIC}|(?:change|switch) (?:the |my |your )?${MIC}`, mine({ mic: 'next' })],
  [`(?:use|take|try|switch to|change to|set|listen (?:with|through|to|on)) (?:the |my |your )?(.{2,60}?)(?: as)?(?: (?:the|my|your))? ${MIC}`, (now, m) => own(now, m[0], { mic: 'use', name: m[1] })], [`(?:use|take|switch to|change to|set|change|listen (?:with|through|to|on)) (?:the |my |your )?${MIC} (?:to |on |of )?(?:the |my )?(.{2,60})`, (now, m) => own(now, m[0], { mic: 'use', name: m[1] })],
];
/* Words that are about the pause or the microphone of SwoopDive, said in another way: then the small AI is asked which setting is meant. */
const ABOUT = new RegExp(nf(`(?:^| )(?:${[
  `i (?:pause|stop talking|stop speaking|think|am thinking)(?= |$).{0,50} (?:wait|count|seconds?|patient|patience|longer|early|soon)`, '(?:wait|count|seconds?|patient|patience|longer|early|soon|interrupt(?:ing)?|cut(?:ting)?) .{0,50}(?<= )i (?:pause|stop talking|stop speaking|think|am thinking)', 'you (?:\\p{L}+ ){0,2}(?:start|begin|answer|react) (?:too|so) (?:early|soon|late|quickly)', 'you (?:\\p{L}+ ){0,2}(?:interrupt|cut) me',
  `your (?:own )?${MIC}`, `swoop ?dive'?s ${MIC}`, `${MIC} .{0,60}(?:by yourself|on your own)`, `dein\\p{L}* ${MIKRO}`, 'তোমার মাইক', 'अपना माइक',
].join('|')})`), 'u');
/** What is to be written or said to somebody else may have the same words in it. */
const TEXT = /(?:^| )(?:write|type|tell|send|text|message|mail|e mail|email|reply|post|call|ask|say|translate|search|google|buy|schreib\p{L}*|sag|sage|sende|ecris|escribe|লেখো|লিখো|লিখে|বলো|लिखो|भेजो)(?= |$)/u;
const about = (t) => ABOUT.test(t) && !TEXT.test(t);
/** Does this ask how the microphone is, in whatever words? Who asks “why is it off?” may have muted it themselves: then nothing is repaired. “Can you turn it on?” is an order all the same. */
const QUESTION = /^(?:(?:and|so|but|why|how|since when|how long|tell me|warum|wieso|seit wann|pourquoi|por que) )*(?:is|are|was|were|has|does|did|do (?:you|they|i|we)|have (?:you|they|i|we)|had|which|what|who|ist|hat|hast|est ce|क्या)(?= )/u; const ORDER = new RegExp(nf(`(?:^|(?:^| )(?:then|please|and|so|otherwise|just|now|bitte|dann|und) )(?:(?:you )?(?:can|could|should|must) )?(?:${FIX}|unmute|(?:turn|switch|put) (?:it|them|${THE} ${MIC}|on|up)|activate|enable|open|heal)(?= |$)|^(?:can|could|will|would|won't|can't|couldn't|kannst|konntest|wurdest|peux|pourrais|puedes|podrias|puoi|podes|pode) |(?:^| )why (?:don't|do not|not) |পারবে|পারো|পারেন|सकते|सकती`), 'u');
const asks = (text) => {
  const all = String(text); const l = all.split(/[.,;:!?？؟।]+/).map((x) => flat(x).replace(/^(?:(?:can|could|will|would) you )?(?:please )?(?:tell me|say|see|check|look|find out) (?:if|whether) /, 'is ')).filter(Boolean); const bare = (x) => x.replace(/^(?:(?:hey|ok|okay) )?\S+ (?=(?:is|are|has|do you|does|did|have you|why|which|what) )/u, ''); // “hey …, is your” without the comma
  return (/[?？؟]\s*$/.test(all) || l.some((x) => QUESTION.test(x) || QUESTION.test(bare(x)))) && !l.some((x) => ORDER.test(x) || ORDER.test(bare(x)));
};
module.exports = { REST, about, asks };
