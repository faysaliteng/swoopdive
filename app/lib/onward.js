'use strict';
/**
 * What goes on until the user says so, and needs no AI: the page scrolls by itself, or everything that is said is written down. For who works
 * without hands: one word is enough while it runs ("stop", "faster", "up"), and a pause in the middle of a sentence ends nothing.
 */
const { flat } = require('./words');
const re = (s) => new RegExp(s.normalize('NFC'), 'u');
const TAIL = '(?: (?:the page|this page|the website|page|down|downwards?|up|upwards?|slowly|gently|fast|quickly|for me|by itself|by yourself|on its own|on your own|automatically|continuously|non ?stop|without stopping|until i say stop|until i say so|until i tell you to stop|please|now))*';
const ROLL = [
  `(?:(?:can|could|would|will) you )?(?:please )?(?:(?:start|begin|keep|keep on|continue|go on)(?: to)? (?:auto ?)?scroll(?:ing)?|auto ?scroll|scroll(?: (?:the page|this page|down|up|downwards?|upwards?|gently|slowly|fast))* (?:by itself|by yourself|on its own|on your own|automatically|continuously|non ?stop|slowly|gently|without stopping|until i say stop|until i say so|until i tell you to stop))${TAIL}`,
  '(?:bitte )?(?:fange? an (?:langsam )?(?:nach (?:unten|oben) )?zu scrollen|scroll(?:e|en)?(?: (?:langsam|schnell|bitte|nach|unten|oben|runter|hoch|die seite))* (?:von (?:selbst|allein|alleine)|automatisch|langsam|bis ich stopp? sage)(?: (?:langsam|schnell|bitte|nach|unten|oben|runter|hoch))*)',
  '(?:commence|continue) a (?:faire )?defiler(?: (?:la page|vers le (?:bas|haut)|lentement|vite|doucement))*|(?:fais )?defiler?(?: (?:la page|vers le (?:bas|haut)))* (?:automatiquement|toute? seule?|lentement|doucement)',
  '(?:empieza|comienza|sigue|continua) (?:a )?(?:desplazar(?:te)?|desplazando(?:te)?|bajando|subiendo|bajar|subir)(?: (?:la pagina|hacia (?:abajo|arriba)|despacio|lentamente))*',
  '(?:comece|comeca|continue|continua) (?:a )?(?:rolar|rolando|descer|descendo|subir|subindo)(?: (?:a pagina|para (?:baixo|cima)|devagar))*',
  "(?:inizia|comincia|continua) a (?:far )?scorrere(?: (?:la pagina|verso (?:il basso|l'alto)|in (?:basso|alto)|giu|su|lentamente|piano))*",
  '(?:(?:धीरे|नीचे|ऊपर|पेज|को|अपने|आप) )*(?:स्क्रॉल|स्क्रोल) (?:करते रहो|करते रहिए|करते जाओ|करना शुरू करो|करना शुरू कीजिए)',
  '(?:(?:আস্তে|ধীরে|নিচে|নীচে|উপরে|ওপরে|পেজ|পেজটা|নিজে) )*(?:স্ক্রল|স্ক্রোল) (?:করতে থাকো|করতে থাকুন|করা শুরু করো|করা শুরু করুন|করে যাও)',
].map((s) => re(`^(?:${s})$`));
const WRITE = [
  "(?:please )?(?:(?:start|begin|take|turn on|switch on|open|use)(?: a| the| my)? )?(?:dictation(?: mode)?|dictating)(?: please| now| on)?|(?:i want to|i would like to|i'd like to|let me|i will|i'm going to) dictate(?: something| (?:a|my|the) (?:tweet|text|message|post|mail|email|letter|note|reply))?|(?:write|type)(?: down)? (?:everything|whatever|what|all|all that|everything that) i say|keep (?:listening|writing|typing) while i(?:'m| am)? (?:dictate|dictating|talk|talking|speak|speaking)(?: (?:a|my|the) (?:tweet|text|message|post|mail|email|letter|note|reply))?",
  '(?:bitte )?(?:(?:starte|beginne|nimm)(?: ein| das| mein)? )?(?:diktat|diktieren|diktiermodus)(?: (?:starten|beginnen|an|auf))?|ich (?:will|mochte)(?: etwas)? diktieren|lass mich diktieren|schreibe? (?:alles |mit |auf )*was ich sage',
  '(?:commence|lance|demarre|prends|ouvre) la dictee|mode dictee|(?:je veux|laisse moi) dicter|ecris (?:tout )?ce que je dis',
  '(?:empieza|inicia|comienza|activa)(?: el)? dictado|modo (?:de )?dictado|(?:quiero|dejame) dictar|escribe (?:todo )?lo que (?:yo )?digo',
  '(?:comece|inicie|ative)(?: o)? ditado|modo (?:de )?ditado|quero ditar|escreva (?:tudo )?o que eu (?:digo|disser)',
  '(?:inizia|avvia|attiva)(?: la)? dettatura|modalita dettatura|voglio dettare|scrivi (?:tutto )?quello che dico',
  '(?:जो मैं|मैं जो) (?:बोलूं|बोलूँ|बोलता हूं|बोलता हूँ|बोलती हूं|बोलती हूँ)(?: वो| वह)? (?:लिखो|लिखते रहो|लिखते जाओ|टाइप करो)|डिक्टेशन (?:शुरू करो|मोड)',
  '(?:আমি )?যা (?:বলি|বলব|বলবো|বলছি)(?: তা| তাই| সেটা)? (?:লেখো|লিখো|লেখ|লিখতে থাকো|লিখে যাও|টাইপ করো)|ডিকটেশন (?:শুরু করো|মোড)',
].map((s) => re(`^(?:${s})$`));
const UP = re('(?:^| )(?:up|upwards?|oben|hoch|haut|arriba|subiendo|subir|subindo|cima|alto|su|ऊपर|উপরে|ওপরে)(?= |$)'); const SLOW = re('(?:^| )(?:slowly|gently|langsam|lentement|doucement|despacio|lentamente|devagar|piano|धीरे|আস্তে|ধীরে)(?= |$)'); const FAST = re('(?:^| )(?:fast|quickly|schnell|vite)(?= |$)');
/** Lines at a time, and how long one such step takes: from reading along to looking for something. */
const PACES = [[1, 1600], [1, 1000], [2, 1000], [3, 900], [5, 800], [10, 800]];
/** The order is one of these: { action: 'roll', dir, pace } or { action: 'write' }; null for everything else ("scroll until you find the price" is for the AI). */
function asked(text) {
  const t = flat(text); if (!t || t.length > 120) return null;
  if (ROLL.some((x) => x.test(t))) return { action: 'roll', dir: UP.test(t) ? -1 : 1, pace: SLOW.test(t) ? 1 : FAST.test(t) ? 4 : 2 };
  return WRITE.some((x) => x.test(t)) ? { action: 'write' } : null;
}
/** Said in the middle of a dictation, and meant for us: 'line', 'paragraph' or 'undo'; '' is a piece of the text. */
const PIECES = { line: ['new line', 'next line', 'neue zeile', 'nouvelle ligne', 'nueva linea', 'nova linha', 'nuova riga', 'नई लाइन', 'নতুন লাইন'], paragraph: ['new paragraph', 'neuer absatz', 'nouveau paragraphe', 'nuevo parrafo', 'novo paragrafo', 'nuovo paragrafo', 'नया पैराग्राफ', 'নতুন প্যারাগ্রাফ'], undo: ['scratch that', 'delete that', 'undo that', 'streich das', 'losch das', 'efface ca', 'borra eso', 'apaga isso', 'cancella questo', 'यह हटा दो', 'ওটা মুছে দাও'] };
const piece = (text) => { const t = flat(text); return Object.keys(PIECES).find((k) => PIECES[k].some((x) => flat(x) === t)) || ''; };
/** They ask to have something read to them: that is said aloud, also when the voice is off otherwise. */
const NOT = re("(?:^| )(?:don't|do not|never|stop|without|nicht|nie|ne|pas|no|nao|non)(?= |$)");
const READS = [re('(?:^| )(?:read|say)(?= ).*(?: (?:aloud|out loud))(?= |$)'), re('(?:^| )read (?:me|(?:it|this|that|them|these|those|what|the|my|your|his|her|their)(?:(?! (?:and|then) ).)* (?:to|for) me)(?= |$)'), re('(?:^| )(?:tell me|answer)(?= ).*(?: (?:aloud|out loud))(?= |$)'), re('(?:^| )(?:vorlesen|lies(?: .*)? vor|a voix haute|lis moi|en voz alta|leeme|em voz alta|ad alta voce|leggimi)(?= |$)'), re('पढ़ ?(?:कर|के) सुना|পড়ে শোনা|পড়ে শুনা')];
const aloud = (text) => { const t = flat(text).replace(/-/g, ' ').replace(/(?:^| )read ?me (?:file|txt|md)(?= |$)/g, ' '); return !!t && !NOT.test(t) && READS.some((x) => x.test(t)); };
module.exports = { asked, piece, aloud, PACES };
