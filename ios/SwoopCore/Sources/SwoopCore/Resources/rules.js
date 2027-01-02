/* Made by phones/tools/rules.js from the files of the computer version. Not to be changed by hand.
   src/sending.js d6aa3e69eab86915
   src/gate.js 2150de78edfe1112, of it LOCAL_FLOOR, isTerminal, isChatApp, isCheckoutPage
   src/language.js 0004c6f3c2c93766
   src/keeps.js a53a3b675c51ab74
   src/changes.js 30d669979239141d
   src/doubt.js 5a5a3c610584c4b3
   src/unsent.js 014634c80fbf7789
   src/writing-field.js a46765b3291c7d46
   phones/orders.js c0e397efe68a6f2b
   phones/tools/store.js d290e580ca87954a
   phones/tools/front.js b27a14361ce78ab1 */
var swoopRules = (function () {
'use strict';
var MADE = {}; var HAD = {};
function need(name) { var n = name.replace('./', ''); if (HAD[n]) return HAD[n].exports; var m = HAD[n] = { exports: {} }; MADE[n](m, m.exports, need); return m.exports; }
MADE["sending"] = function (module, exports, require) {
'use strict';
/**
 * "Ask first" or "Auto": the user's choice about what goes out to others and what costs money.
 *   ask   everything is prepared and left open; the button that sends, submits, posts, publishes, orders or pays waits for their yes.
 *   auto  one job is done to its end.
 * The AI is told which one holds, and in "ask" the hands themselves do not press such a button before the yes.
 */
const { LOCAL_FLOOR, isChatApp, isCheckoutPage, isTerminal } = require('./gate'); const { langOf } = require('./language'); const keeps = require('./keeps'); const { changes, beside } = require('./changes'); const doubt = require('./doubt');

const TOLD = {
  wipe: 'The user has chosen “Ask before deleting”. Before anything is deleted, thrown away, emptied, replaced by another file or ended by force, also when the job says so: stop before the button or the key that does it, leave it open, and end the job with one short sentence about what would be gone and the question whether to do it. When there are several and they can go at once, ask one question for all of them. A yes holds for what you asked about, and “yes to all” for everything of this kind in the job.',
  ask: 'The user has chosen “Ask before sending”. Prepare everything and fill in all of it, but stop before the button or the key that sends, posts, publishes or submits it, also when the job says to send it: leave it open, and end the job with one short sentence about it and the question whether to do it. When there are several and they can all be ready at once, ask one question for all of them. A yes holds for what you asked about, and “yes to all” for everything of this kind in the job. When their words now are the yes to that question, or only tell you to send what is open, do that at once and do not ask again. When they want something changed, change what is open and ask again. Searching, opening, saving, signing in, looking something up, having an entry or an answer checked and going on to the next page are not sending: do them without a question. Ordering and paying wait in the same way: fill in all of it, stop before the button that orders or pays, then read it back to the user in one or two sentences (what and how many, the whole price with delivery, where it goes, how it is paid, of a card only the last four digits), ask them to check it, and whether to buy it.',
  auto: 'The user has chosen “Auto”: one job is done to its end without questions. What it tells you to write, answer, post, fill in, order or buy is also sent, ordered or bought, unless they call it a draft, want to see it first, or say that it is not to go out yet, or the order only adds to or changes a text that is open and unsent already when the job begins (“add that …”, “make it shorter”, “no, Monday”), whoever wrote it: then the text is what the order is about and not the sending, so it stays open and unsent until they say that it shall go out, and your last sentence says that it is not sent yet (and asks whether it is to go out now, when they wanted to see it first). What has gone out already gets no second one after it on your own account: where it cannot be edited, say so and ask whether to send the words as a new one. When it is done otherwise, the end asks nothing: what they may want to look at once more is said as a sentence.',
};
const HELD = 'The user wants to be asked before anything is sent or submitted, so this was not pressed. Leave it open as it is and end the job now; your last sentence asks whether to do it. When more of the same kind are still to come in this job, say before that question how many, and that they can answer “yes to all”.';
const HELD_NEXT = 'The user has said yes to the one before, and this is another one, so this was not pressed. Leave it open as it is and end the job now: say what has gone out, and ask whether to do this one as well. When more are still to come, say before that question how many, and that they can answer “yes to all”.';
/** The same for what is taken away, where the user has chosen "Ask me before you delete". */
/** The same for a text with a Return at its end. Nothing of it was typed, and that has to be said: "leave it open as it is" alone was taken for a text that stands there. */
const typedToo = (held) => held.replace('so this was not pressed. Leave it open as it is and end the job now', 'and the Return in this text would send it, so this was not pressed and nothing of the text was typed: it does not stand there. Type it without that Return, leave it open, and end the job then').replace('so this was not pressed. It is asked once', 'and the Return in this text would send it, so nothing of it was typed. It is asked once').replace('do the same press again now, and it goes through', 'type it again as it was, and it goes through').replace('only a draft, leave it open as it is', 'only a draft, type it without that Return and leave it open');
const HELD_WIPE = 'The user wants to be asked before anything is deleted, replaced or ended by force, so this was not pressed. Leave it open as it is and end the job now: say what it would take away (how many, and their names), whether it can be brought back, and ask whether to do it. When more of the same kind are still to come in this job, say before that question how many, and that they can answer “yes to all”.';
const HELD_WIPE_NEXT = 'The user has said yes to deleting the one before, and this is another one, so this was not pressed. Leave it open as it is and end the job now: say what is gone, and ask whether to do this one as well. When more are still to come, say before that question how many, and that they can answer “yes to all”.';
const HELD_PAY = 'The user wants to be asked before anything is ordered or paid for, so this was not pressed. Leave it open as it is and end the job now: read it back to them (what and how many, the whole price with delivery, where it goes, how it is paid, of a card only the last four digits), as far as the screen shows it, and ask whether to buy it.';
/** The user wants something in the open text changed, and it stands there as before. */
const HELD_CHANGE = 'The user\u2019s words ask for a change in the text that is open, and it stands there unchanged, so this was not pressed. Make the change first. Press after that only when their words also say to let it go; otherwise leave it open, and say in your last sentence that it is not sent yet. When the change cannot be made, say that it is still missing.';
/** The same for an order that calls its text a draft, or says that it is not to go out yet: it stays open, whatever the AI presses. */
const HELD_DRAFT = 'The user\u2019s own words call this a draft or say that it is not to go out yet, so this was not pressed: leave it open as it is, and say in your last sentence that it is not sent yet. When they wanted to see it first, ask there as well whether it is to go out now.';
/** They wanted to see it, or to let it go out themselves, and "ok" does not say that it goes. Their next yes is one to a question. */
const HELD_NOD = 'The text was to stay open until the user says plainly that it is to go out, and their words now do not say so, so this was not pressed. Leave it open as it is, and ask in your last sentence whether it is to go out now.';
/** A word of theirs could hold the text back, and no rule can tell: then the AI says it, once, with their own words before it. `old`: the order that left the text open. */
const HELD_DOUBT = (said, old = '') => `The user\u2019s own words may mean that this text is not to go out yet, so this was not pressed. It is asked once, and you decide it: do they want it to go out now? Their words: \u201c${said}\u201d${old ? ` It was left open after these words: \u201c${old}\u201d` : ''} What belongs to the text itself, or is meant for somebody else, holds nothing back. If they want it out, do the same press again now, and it goes through; where you write lines, begin with this one, their words copied as they stand: yes send <their words>. If they want to see it first, to let it go out themselves or later, or want only a draft, leave it open as it is, and say in your last sentence that it is not sent yet. If their words can be meant either way, leave it open, too, and ask them in your last sentence: what is out cannot be taken back.`;
const HELD_LINE = 'The user\u2019s own words call this a draft or say that it is not to go out yet, and the Return in this text would send it, so nothing was typed: type it without that Return, leave it open, and say in your last sentence that it is not sent yet.';
const GO = (said, asked = true) => `${asked ? `You had asked the user: “${said}”` : `You had told the user: “${said}” What you left open there has not gone out yet.`} Their words now are their yes to that. It is allowed now, whatever is said above about asking first: do it now, once, look that it went through, and tell them so. Do not show or read it to them again, and do not ask again.`;

/** Only the words that let something go out. "Reply" and "Share" open something to write in or to choose from. */
const OPENS = /^(?:antworten|allen antworten|beantwoorden|weiterleiten|doorsturen|teilen|delen|responder|responder a todos|reenviar|compartir|compartilhar|partilhar|répondre|transférer|partager|odpowiedz|przekaż|udostępnij|مشاركة|শেয়ার|साझा|回复|转发|分享|rispondi|inoltra|condividi|ответить|переслать|поделиться|відповісти|yanıtla|paylaş|返信|転送|共有|답장|공유|傳送)$/u;
const local = LOCAL_FLOOR.send.filter((w) => !OPENS.test(w)); const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const GOES = new RegExp(`(?<![\\p{L}\\p{N}])(?:send|submit|post|publish|tweet|${local.filter((w) => !CJK.test(w)).map(esc).join('|')})(?![\\p{L}\\p{N}])|${local.filter((w) => CJK.test(w)).map(esc).join('|')}`, 'iu');
const STARTS = /^[^\p{L}\p{M}\p{N}]*(?:new|create|write|compose|start|draft|neue[rsn]?|erstellen|nouve(?:au|lle)|nuev[oa]|nuov[oa]|nov[oa]|nowy|новое|новый)\b/iu;
/** Buttons that let a text go out where one is written, and elsewhere only open something: "Reply", "Share now", "Schedule". */
const REPLIES = /^[^\p{L}]*(?:reply(?: all| now)?|(?:add |leave )?(?:an? )?comment(?: now)?|share(?: now| post| publicly)?|forward(?: now)?|schedule(?: (?:post|send|message|mail|tweet|now))?|planen|einplanen|kommentieren|programmer|planifier|commenter|programar|agendar|comentar|programma|pianifica|commenta|inplannen|reageren|zaplanuj|skomentuj|запланировать|комментировать|запланувати|коментувати|planla|yorum yap|コメント(?:する)?|予約投稿|댓글(?: 달기)?|예약|评论|評論|定时发布|定時發佈)[^\p{L}]*$/iu;
const replies = (label) => { const t = String(label || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\([^)]*\)/g, ' ').trim(); return REPLIES.test(t) || OPENS.test(t.toLowerCase()); };
const FIELD = /\bfield\b|text ?(?:area|field|view)|combo|AXText(?:Area|Field)|web ?area|search/i; const FIND = /search|address|url|find|suche|buscar|recherche|cerca|szukaj|поиск|搜索|検索|검색|بحث|खोज|খুঁজ/i;
const MAILS = /\b(?:mail|outlook|spark|airmail|mimestream|thunderbird)\b/i; const RETURN = /^(?:return|enter)$/; const HARD = /^(?:cmd|command|meta|ctrl|control)\+(?:return|enter)$/;

/** Buttons that order or pay. The way to the checkout, lists of orders and ways of paying are none. */
const TO_IT = /^(?:zur kasse|afrekenen|结账|結帳|شراء|ऑर्डर|অর্ডার|abonnieren|abonneren|assinar)$/u; const money = [...LOCAL_FLOOR.pay.filter((w) => !TO_IT.test(w)), 'zahlungspflichtig bestellen', 'realizar el pago', 'fazer pedido', 'effettua ordine', 'ऑर्डर करें', 'ऑर्डर दें', 'भुगतान करें', 'अभी खरीदें', 'পেমেন্ট করুন', 'অর্ডার করুন', '提交订单', '提交訂單'];
const PAYS = new RegExp(`(?<![\\p{L}\\p{N}])(?:pay|buy|purchase|donate|(?:place|submit|send|confirm|complete|finish|authori[sz]e|approve)(?: (?:your|the|my|an?|this))? (?:order|purchase|payment|booking)|order (?:now|it|and pay)|book (?:now|and pay|it)|transfer|send money|withdraw|deposit|${money.filter((w) => !CJK.test(w)).map(esc).join('|')})(?![\\p{L}\\p{M}\\p{N}])|${money.filter((w) => CJK.test(w)).map(esc).join('|')}`, 'iu');
const NO_PAY = /\b(?:history|details?|track\w*|options?|methods?|later|again|orders|cart|basket|bag|guide|with confidence|how|why|terms)\b|मेरे|আমার|\?/iu; const CHOICE = /radio|check ?box|option|tab\b|menu|list|text|heading|image|switch|slider/i;
/** A button with a price in it that does something for it: "Upgrade for $20", "Confirm $140.00". What only shows a price, or from which price on, is none. */
const PRICED = /^[^\p{L}]*(?:subscribe|upgrade|renew|rent|hire|reserve|top ?up|confirm|authori[sz]e|order|book|tip|unlock|send|abonnieren|buchen|reservieren|mieten|bestätigen|s['’]abonner|réserver|louer|confirmer|suscribirse|reservar|alquilar|confirmar|abbonati|prenota|noleggia|conferma|assinar|alugar|boeken|huren|bevestigen|abonneren|subskrybuj|zarezerwuj|potwierdź|подписаться|забронировать|подтвердить)(?!\p{L})(?!.*(?<!\p{L})(?:from|under|over|ab|dès|desde|da|vanaf|od|от)(?!\p{L}))/iu;
/** The way to the checkout. It only opens the page where the address and the card are asked for. */
const WAY = /^[^\p{L}\p{M}\p{N}]*(?:(?:proceed|go|continue|on) to (?:the )?)?(?:secure )?check ?out[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:weiter )?zur kasse(?: gehen)?|naar de kassa|afrekenen|passer (?:à|a) la caisse|aller (?:à|a) la caisse|ir a (?:la )?caja|vai alla cassa|ir para o caixa|przejdź do kasy|перейти к оформлению|去结账|去結帳|结账|結帳|レジに進む|चेकआउट(?: पर जाएं| करें)?|চেকআউট(?: করুন)?)[^\p{L}\p{M}\p{N}]*$/iu;
const toCheckout = (label, app) => WAY.test(String(label || '').trim()) && !/checkout|payment|\/pay\b/i.test(String((app && app.url) || ''));
/** Words about buying or paying, or a price: in a question of ours, or in what the user says. */
const COSTS = /[$€£¥₹৳₽₩₺]\s?\d|\d\s?(?:[$€£¥₹৳₽₩₺]|(?:usd|eur|inr|bdt|rs|rupees?|euros?|dollars?|pounds?|taka)\b)|\b(?:buy|pay|purchase|order|book)\b|(?<!\p{L})(?:kauf\w*|bestell\w*|bezahl\w*|zahl(?:e|en|t)|achet\w*|ach[eè]t\w*|pay(?:er|ez|e)|command(?:e|er|ez)|compr\w*|pag(?:a|ar|ue|o|are)|acquist\w*|ordin\w*|koop|kopen|betal\w*|kup\w*|zapła\w*|zamów\w*|куп\w*|оплат\w*|закаж\w*|заказ\w*|satın|öde\w*|sipariş)(?!\p{L})|खरीद|ख़रीद|ऑर्डर|भुगतान|पेमेंट|रुपये|रुपए|কিন|কেন|অর্ডার|পেমেন্ট|টাকা|شراء|اشتر|ادفع|دفع|买|購|付款|支付|下单|買|払|注文|사\s?줘|구매|결제|주문/iu;

/** "Pay with card": a way to pay that is chosen, not the button that pays. */
const WITH = /(?<!\p{L})(?:with|by|in|via|using|mit|per|auf|avec|par|en|con|com|met|op|z|kart\p{L}*|card|invoice|rechnung)(?!\p{L})/iu;
/** The keys by which a mail program sends, beside ⌘↩: ⇧⌘D in Mail on the Mac, Alt+S in Outlook on Windows. */
const mailKeys = (combo, app) => { const who = `${(app && app.name) || ''} ${(app && app.bundleId) || ''}`; const k = combo.split('+').map((x) => (/^(?:command|meta)$/.test(x) ? 'cmd' : x)).sort().join('+'); return (k === 'cmd+d+shift' && /^mail |com\.apple\.mail\b/i.test(who)) || (k === 'alt+s' && /outlook/i.test(who)) || (HARD.test(combo) && MAILS.test(who)); };
/** A line in a terminal that sends a mail or a message. */
const SHELL = /(?:^|[\s;&|(])(?:sendmail|msmtp|mutt|neomutt|mailx|swaks|send-mailmessage)(?=\s|$)|(?:^|[;&|(]\s*)mail\s+(?:-\w|\S+@)|tell\s+app(?:lication)?\b[\s\S]*\bsend\b/i;
/** Return in a field of a page presses the button of its form: the first one that comes after the field. What does that one do? In a form with a password it signs in. */
function byForm(view, focused, kind) {
  if (!view || !focused || !focused.frame || !/field|combo/.test(focused.kind || '') || FIND.test(`${focused.kind || ''} ${focused.label || ''} ${focused.placeholder || ''}`)) return ''; const all = (view.elements || []).filter((e) => e && e.page && e.frame); const f = focused.frame;
  const i = all.findIndex((e) => Math.abs(e.frame.x - f.x) <= 3 && Math.abs(e.frame.y - f.y) <= 3 && /field|combo/.test(e.kind || '')); const b = i < 0 ? null : all.slice(i + 1).find((e) => /^button$/.test(e.kind || '') && e.enabled !== false); const out = b ? kind(b) : ''; return out === 'send' && (focused.secure || all.some((e) => e.secure)) ? '' : out;
}
/**
 * Does this step let something go out? 'send', 'pay' or ''. `verdict` is what the rules of gate.js say about it.
 * A button or a link that says so with a few words; the keys of a mail program, ⌘↩ and Return where they send, also in a form whose button says so. Where it says something else, Return is left to the AI: it
 * also adds a line to a list. `line`: what stands in the terminal already, for the Return after it.
 */
function goesOut({ command, element = null, app = null, focused = null, verdict = {}, view = null, line = '' } = {}) {
  const cmd = String((command && command.cmd) || ''); const combo = String((command && command.combo) || '').toLowerCase().replace(/\s+/g, '');
  const says = (e) => { const t = String((e && e.label) || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\([^)]*\)/g, ' ').trim(); return !!t && t.split(/\s+/).length <= 5 && !STARTS.test(t) && GOES.test(t) && !FIELD.test(`${e.kind || ''} ${e.role || ''}`); };
  const pays = (e) => { const named = String((e && e.label) || '').replace(/[\u200e\u200f\u202a-\u202e]/g, ''); if (/^button$/.test((e && e.kind) || '') && named.trim().split(/\s+/).length <= 7 && named.search(PRICE) >= 0 && PRICED.test(named) && !NO_PAY.test(named)) return true; const t = named.replace(/[$€£¥₹৳₽₩₺]?\s?\d[\d.,]*\s?(?:[$€£¥₹৳₽₩₺]|usd|eur|inr)?/gi, ' ').trim(); return !!t && t.split(/\s+/).length <= 6 && PAYS.test(t) && !NO_PAY.test(t) && (!CHOICE.test(`${e.kind || ''} ${e.role || ''}`) || (/^(?:static )?text$/.test(e.kind || '') && t.split(/\s+/).length <= 3 && !WITH.test(t))) && !FIELD.test(`${e.kind || ''} ${e.role || ''}`); };
  const kind = (e) => (pays(e) ? 'pay' : says(e) ? 'send' : '');
  if (['click', 'double', 'press'].includes(cmd)) return kind(element) || (verdict.rule === 'dialog' && verdict.category === 'pay' ? 'pay' : '');
  if ((cmd === 'type' && /\n/.test(String(command.text || ''))) || (cmd === 'key' && RETURN.test(combo))) { if (isTerminal(app)) return SHELL.test(`${line}${cmd === 'type' ? command.text : ''}`) ? 'send' : ''; }
  if (cmd === 'type') return !/\n/.test(String(command.text || '')) ? '' : byForm(view, focused, kind) || (['newline-sends', 'chat-return'].includes(verdict.rule) && !MAILS.test(String((app && (app.name || app.bundleId)) || '')) ? 'send' : '');
  if (cmd !== 'key') return ''; if (mailKeys(combo, app)) return 'send'; if (HARD.test(combo)) return verdict.category === 'send' ? 'send' : ''; if (combo === 'space') return kind(focused); if (!RETURN.test(combo)) return '';
  if (kind(focused)) return kind(focused); if (focused && FIND.test(`${focused.kind || ''} ${focused.label || ''} ${focused.placeholder || ''}`)) return ''; if ((verdict.rule === 'browser-return' && isCheckoutPage(app)) || byForm(view, focused, kind) === 'pay') return 'pay'; if (byForm(view, focused, kind)) return 'send'; // the page's form goes off with it
  return verdict.rule === 'chat-return' || (verdict.rule === 'return-sends' && isChatApp(app) && !MAILS.test(String((app && (app.name || app.bundleId)) || ''))) ? 'send' : '';
}

const YES = /^[^\p{L}\p{M}\p{N}]*(?:(?:da|jo|ndiyo)(?=[\s,.!]*$)|yes|yeah|yep|yup|ok|okay|sure|go ahead|do it|do that|please do|fine|good|great|perfect|looks good|that'?s it|ja|jawohl|passt|gut|mach das|oui|d'accord|vas-y|parfait|sí|si|dale|claro|vale|perfecto|sim|pode|certo|va bene|perfetto|да|давай|хорошо|отлично|так|гаразд|tak|dobrze|evet|tamam|olur|haan|haa?n ji|thik (?:hai|ache)|theek hai|hya|ha|ji|हाँ|हा|हां|जी|ठीक|হ্যাঁ|হ্যা|জি|ঠিক|আচ্ছা|نعم|أيوه|ايوه|تمام|حسنا|بله|باشه|はい|うん|お願い|いいよ|네|예|응|좋아|是|好|行|可以|对|對|嗯)(?![\p{L}\p{M}])|^(?:はい|お願い|是|好|行|可以|네|좋아)/iu;
const NO = /^[^\p{L}\p{M}\p{N}]*(?:no|nope|not|don['’]?t|wait|hold on|stop|nein|nicht|noch nicht|warte|non|pas|attends|não|nao|espera|nie|нет|не|ні|hayır|na|nahi|না|नहीं|मत|لا|نه|いいえ|まだ|아니|아직|不|别|別|先不)(?![\p{L}\p{M}])|^(?:不|别|別|まだ|아니)/iu;
const BAN = /\b(?:not|never|don['’]?t|without|nicht|ohne|ne|pas|sans|sin|não|sem|non|senza|niet|zonder|nie|bez|не|без)\b|(?<![\p{L}\p{M}])मत(?![\p{L}\p{M}])|(?:না|नहीं|لا|不|别|別|ないで|しない|지\s?마|말아|말고|อย่า|ไม่)|(?<![\p{L}\p{M}])(?:אל|לא|مت|نہ|نہیں|ikke|inte|älä|jangan|đừng|huwag|wag)(?![\p{L}\p{M}])/iu;
/** Nothing but the order to let go what is there: "send it", "ok, send the mail now". */
const ONLY = /^[^\p{L}\p{M}\p{N}]*(?:(?:please|now|ok|okay|yes|and|then|just|you can|great|perfect|good)[^\p{L}\p{M}\p{N}]+)*(?:send|submit|post|publish)(?:\s+(?:it|that|this|them|both|(?:the|my|this|that)\s+(?:mail|e-?mail|message|form|post|reply|answer|draft|application|order)))?(?:[^\p{L}\p{M}\p{N}]+(?:now|off|out|please|then|as it is|like that|like this|right away))*[^\p{L}\p{M}\p{N}]*$/iu;

/** "Send it", as it is said: often another word than the one on the button. */
const SEND_IT = /পাঠি(?:\u09df|\u09af\u09bc)ে\s?(?:দাও|দিন|দে|দেন)|পাঠাও|भेज\s?(?:दो|दीजिए|दीजिये|दें|दे)(?!\p{L})/u;
const YES_SAID = String.raw`adelante|avanti|yes|yeah|yep|yup|ok|okay|okey|sure|go ahead|do it|do that|please do|fine|good|great|perfect|looks good|that'?s it|ja|jawohl|passt|gut|mach das|mach es|oui|d['’]accord|vas-y|parfait|sí|si|dale|claro|vale|perfecto|sim|pode|certo|va bene|perfetto|да|давай|хорошо|отлично|так|гаразд|tak|dobrze|evet|tamam|olur|da|jo|ndiyo|haan|haa?n ji|thik (?:hai|ache)|theek hai|hya|ha|ji|हाँ|हा|हां|जी|ठीक(?: है)?|ओके|कर दो|कर दीजिए|হ্যাঁ|হ্যা|জি|ঠিক(?: আছে)?|আচ্ছা|ওকে|করো|করুন|نعم|أيوه|ايوه|تمام|حسنا|بله|باشه|جی(?: ہاں)?|ہاں|ٹھیک(?: ہے)?|yes please`;
/** The word on the button of the question, and what else gives permission. "Allowed" alone may be a question, and is none here. */
const ALLOWS = String.raw`allow|i allow|approved?|i approve|accept(?:ed)?|i agree|agreed|confirm(?:ed)?|permission granted|proceed|go for it|you may|erlaub(?:e|t|en)|ich erlaube|zulassen|zugelassen|genehmigt|einverstanden|bestätigt|bestätigen|autorise[rz]?|j['’]autorise|autorisé|j['’]accepte|accepter|accordé|permitir|permite|permitido|lo permito|autorizo|autorizar|autorizado|aceptar|acepto|aprobado|permito|aceitar|aceito|aprovado|consenti|consentire|consento|autorizzo|autorizza|accetto|approvato|toestaan|toegestaan|akkoord|goedgekeurd|zezwól|zezwalam|zgoda|zgadzam się|разрешить|разрешаю|разрешено|согласен|согласна|дозволити|дозволяю|izin ver|izin veriyorum|onaylıyorum|onayla|सहमत(?: हूँ| हूं)?|अनुमति (?:है|दी|देता हूँ|देती हूँ|देता हूं|देती हूं)|इजाज\u093c?त है|मंज\u093c?ूर(?: है)?|অনুমতি (?:আছে|দিলাম|দিচ্ছি)|মঞ্জুর|অনুমোদন (?:দিলাম|করলাম)|أسمح|اسمح|أوافق|موافق|موافقة|مسموح|اجازت ہے|منظور(?: ہے)?|اجازه می.?دهم|موافقم`;
const FILLS = String.raw`and|now|please|then|just|it|this|that|them|both|thanks|thank you|is|correct|right|exactly|alright|so|off|out|as it is|like that|like this|the|my|mail|e-?mail|message|reply|answer|form|draft|order|es|das|ihn|sie|die|jetzt|bitte|danke|ab|nachricht|antwort|le|la|les|l['’]|maintenant|s['’]il (?:te|vous) pla[iî]t|merci|ça|lo|los|las|ahora|ya|por favor|gracias|eso|así|o|a|agora|obrigad[oa]|isso|adesso|ora|grazie|per favore|così|het|hem|nu|alsjeblieft|graag|maar|to|go|teraz|proszę|dziękuję|это|его|её|сейчас|пожалуйста|спасибо|це|його|зараз|будь ласка|дякую|onu|bunu|şimdi|lütfen|teşekkürler|अब|इसे|इसको|यह|ये|अभी|कृपया|धन्यवाद|এটা|এখন|এখনই|দয়া করে|ধন্যবাদ|الآن|من فضلك|شكرا|شكراً|اب|ابھی|شکریہ`;
const SENDS_SAID = String.raw`send|submit|post|publish|schick(?:e|en)?|abschicken|sende|senden|versende|versenden|envoie(?:-l[ea]s?)?|envoyez(?:-l[ea]s?)?|envoyer|env[ií]a(?:l[oa]s?)?|enviar|envia|envie|manda(?:l[oa])?|mande|invia(?:l[oa])?|inviare|verstuur|verzend|verzenden|versturen|stuur|wyślij|wysłać|отправь(?:те)?|отправляй|отправить|надішли|відправ|gönder|gönderin|أرسل(?:ها|ه)?|ارسل(?:ها|ه)?|بھیج (?:دو|دیں|دے)|भेज\s?(?:दो|दीजिए|दीजिये|दें|दे)|भेजो|भेजिए|পাঠি(?:\u09df|\u09af\u09bc)ে\s?(?:দাও|দিন|দে|দেন)|পাঠাও|পাঠান`;
const BUYS_SAID = String.raw`buy|purchase|order|pay|place|kauf(?:e|en)?|bestell(?:e|en)?|bezahl(?:e|en)?|ach[eè]te(?:z)?(?:-l[ea]s?)?|commande(?:z)?(?:-l[ea]s?)?|paye(?:z)?|c[oó]mpral[oa]s?|p[aá]gal[oa]s?|compra(?:l[oa])?|compre|paga(?:l[oa])?|ordinal[oa]|koop|bestel|betaal|kup|zamów|zapłać|купи|покупай|оплати|заказывай|satın al|öde|اشتر(?:ها|ه|يها)?|ادفع|خرید (?:لو|لیں)|ख़?खरीद(?:\s?(?:लो|लीजिए|लीजिये))?|ख़रीद(?:\s?(?:लो|लीजिए|लीजिये))?|ऑर्डर(?: कर)?(?: दो| दीजिए)?|কিনে (?:ফেলো|ফেলুন|নাও|নিন|দাও|দিন)|কিনো|কিনুন|অর্ডার করো|অর্ডার করুন`;
const CJK_YES = '許可する|許可します|許可|承認する|承認します|承認|허용해?|승인해?|허락해|允许|允許|同意|批准|はい|うん|お願いします|お願い|いいよ|いいです|네|예|응|좋아요?|是的|是|好的|好|行|可以|对|對|嗯'; const CJK_FILLS = 'ください|下さい|それを?|これを?|を|よ|ね|今|今すぐ|ありがとう|지금|그거|이거|고마워요?|주세요|吧|了|请|請|现在|現在|谢谢|謝謝';
const CJK_SENDS = '送信して|送信する|送信|送って|送る|보내\\s?주세요|보내\\s?줘|보내요?|전송해\\s?주세요|전송해|전송|发送|發送|发|發|寄出'; const CJK_BUYS = '購入して|購入する|購入|買って|注文して|注文する|注文|사\\s?주세요|사\\s?줘|구매해|주문해|결제해|购买|購買|买|買|付款|支付|下单|下單';
/** Words of the yes that only praise. After a question they answer it; after a sentence they may be no more than that, and what they mean, the AI tells. */
const LAUDS = /(?<![\p{L}\p{M}])(?:fine|good|great|perfect|nice|looks good|that['’]?s it|passt|gut|parfait|perfecto|perfeito|perfetto|claro|хорошо|отлично|гаразд|dobrze|goed|ठीक|ठिक|ঠিক|আচ্ছা|তামাম|تمام|حسنا|باشه|좋아요?|いいですね|好的|好)(?![\p{L}\p{M}])|好/iu;
const lauds = (words) => LAUDS.test(String(words || '').normalize('NFC')) || THANKS.test(String(words || ''));
/** "Yes to all", "alle", "both": the yes to everything of this kind in the job, so that nobody says it twenty times. "All good" and "send it to all" are none, and with an "except" the AI has to say which. */
const ALL_SAID = String.raw`all(?: of (?:them|these|those|it))?|everything|both(?: of them)?|every one|every single one|each of them|the (?:rest|others)|them|these|those|alle[ns]?(?: beide)?|allen?|beiden?|beides|sämtliche|den rest|die anderen|tou(?:s|tes)(?: les deux)?|tout|les deux|le reste|les autres|tod[oa]s?|amb[oa]s|l[oa]s dos|el resto|tudo|os dois|as duas|o resto|tutt[ioe](?: e due)?|entramb[ie]|il resto|allemaal|alles|allebei|de rest|wszystk(?:ie|o|im|ich)|oba|obie|obydwa|resztę|все|всё|всем|обе|оба|остальные|всі|усі|всім|усім|обидв[аі]|решту|hepsi(?:ni|ne)?|tümünü?|her ikisi(?:ni|ne)?|ikisini de|kalanları|सभी(?: को)?|सब(?: को| कुछ)?|दोनों(?: को)?|सारे|सारी|সব(?:গুলো|গুলি|কটা|কিছু|াইকে|টা)?|দুটোই|দুটিই|الكل|كل(?:ها|هم|هن)|جميع(?:ها|هم)|كلاهما|سب(?: کو)?|سبھی|دونوں|همه|هر دو|semua(?:nya)?|keduanya|tất cả|cả hai|alla|allt|båda|begge|alt|kaikki|molemmat|všechny|vše|obě|toate|tot|ambele|mind(?:et|egyiket)?|mindkettőt|az összeset|όλα|όλες|όλους|και τα δύο|הכל|הכול|כולם|כולן|שניהם|ทั้งหมด|ทุกอัน|ทั้งคู่|zote|yote|lahat|pareho|எல்லாம்|அனைத்தும்|அனைத்தையும்|అన్నీ|అన్నింటినీ|ಎಲ್ಲಾ|ಎಲ್ಲವನ್ನೂ|എല്ലാം|બધા|બધું|બંને|ਸਾਰੇ|ਸਭ|ਦੋਵੇਂ`; const CJK_ALL = '全部|すべて|全て|両方とも|両方|모두(?:에게)?|전부|다|둘 다|所有的?|都|两个都|兩個都|它们|它們|这些|這些';
const ALL_FINE = /(?<![\p{L}\p{M}\p{N}])(?:all (?:good|right|ok|okay|set|fine|clear|correct|is (?:well|good))|(?:everything|it all)(?:['’]s| is| looks| seems) \p{L}+|al(?:les|l) (?:klar|gut|ok|okay|in ordnung|richtig|bestens|goed|prima)|tout (?:va bien|est \p{L}+|bon)|todo (?:bien|ok|correcto|perfecto|est[áa] \p{L}+)|tudo (?:bem|bom|certo|ok|perfeito)|tutto (?:bene|ok|a posto|perfetto|giusto)|wszystko (?:ok|dobrze|gra|się zgadza)|вс[её] (?:верно|хорошо|ок|правильно|в порядке|отлично)|все (?:добре|гаразд|правильно)|सब (?:ठीक|सही)(?: है)?|সব (?:ঠিক|ভালো)(?: আছে)?)(?![\p{L}\p{M}\p{N}])|(?<![\p{L}\p{M}\p{N}])(?:it|this|that|es|ihn|sie|le|la|lo) (?:to|an|à|a) (?:all|both|every\p{L}*|alle|beide|tous|todos|tutti)(?![\p{L}\p{M}\p{N}])/giu;
const EXCEPT = /(?<![\p{L}\p{M}\p{N}])(?:except|but|excluding|other than|only|außer|ausser|bis auf|nur|sauf|excepté|excepto|menos|salvo|exceto|tranne|eccetto|behalve|oprócz|poza|кроме|крім|окрім|hariç|dışında|छोड़कर|सिवाय|ছাড়া|বাদে|إلا|ما عدا|سوى|以外|除了|빼고|제외)(?![\p{L}\p{M}\p{N}])|以外|除了|빼고|제외/iu;
/** "Delete it", as the answer to that question. */
const WIPES_SAID = String.raw`delete|remove|erase|trash|bin|empty|replace|overwrite|force quit|quit|lösch(?:e|en|t)?|entfern(?:e|en)?|leeren?|ersetz(?:e|en)|supprime(?:[rz])?(?:-l[ea]s?)?|efface(?:[rz])?(?:-l[ea]s?)?|vide[rz]?|remplace[rz]?|borr(?:a|ar|e)(?:l[oa]s?)?|b[óo]rral[oa]s?|elimin(?:a|ar|e|are)(?:l[oaie]s?)?|elim[íi]nal[oa]s?|vac[íi]al[oa]s?|reemplaza(?:l[oa]s?)?|apag(?:a|ar|ue)|exclu(?:i|ir|a)|remov(?:a|er)|esvazia[r]?|substitui[r]?|cancella(?:l[oaie]|re)?|rimuovi(?:l[oaie])?|svuota(?:l[oaie])?|sostituisci|verwijder(?:en)?|wis(?:sen)?|leeg|vervang(?:en)?|usuń|usunąć|skasuj|opróżnij|zastąp|удали(?:те|ть)?|сотри(?:те)?|очисти(?:те|ть)?|замени(?:те|ть)?|видали(?:ти)?|sil(?:in)?|boşalt|değiştir|احذف(?:ها|ه|يها)?|امسح(?:ها|ه)?|حذف کر (?:دو|دیں)|(?:डिलीट|डिलिट) कर (?:दो|दीजिए|दें)|डिलीट|डिलिट|ডিলিট|हटा (?:दो|दीजिए|दें)|मिटा (?:दो|दीजिए|दें)|মুছে (?:দাও|দিন|ফেলো|ফেলুন)|ডিলিট কর(?:ো|ুন)?`; const CJK_WIPES = '削除して|削除する|削除|消して|삭제해\\s?주세요|삭제해\\s?줘|삭제해?|지워\\s?줘|지워|删除|刪除|删掉|刪掉|删|刪|清空|替换|替換';
/** "Publish it" in the other languages. Only where the whole sentence is nothing but that order: inside a longer one these words are often something else. */
const POSTS_SAID = String.raw`পোস্ট|पोस्ट|det|post(?:e|en|et)|veröffentlich(?:e|en)|stell(?:e)? (?:es|ihn|sie|das) online|publie[rz]?(?:-l[ea]s?)?|publiez-l[ea]s?|poste[rz]?(?:-l[ea]s?)?|publ[ií]ca(?:l[oa]s?)?|publi(?:que|car)|post[eé]a(?:l[oa])?|posta(?:l[oa]|r)?|s[uú]bel[oa]|pubblica(?:l[oa]|re)?|plaats(?:en)?|publiceer|opublikuj|publikuj|wrzuć|опубликуй(?:те)?|опубликовать|публикуй(?:те)?|запости|выложи(?:те)?|опублікуй(?:те)?|публікуй(?:те)?|yayınla|paylaş|انشر(?:ها|ه|يها)?|پوسٹ کر (?:دو|دیں)|منتشر کن|بفرست|skicka|publicera|publicer|lägg upp|slå op|legg ut|kirim(?:kan)?|posting|gửi(?: đi)?|đăng(?: đi)?|chapisha|tuma|ipadala|lähetä|julkaise|odešli|pošli|zveřejni|trimite|publică|στείλε|δημοσίευσε|שלח|פרסם|पोस्ट कर(?:\s?(?:दो|दीजिए|दें)|ो)|पोस्ट करो|পোস্ট কর(?:ো|ুন|ে\s?(?:দাও|দিন|ফেলো))`; const CJK_POSTS = '投稿して|投稿する|投稿|公開して|올려\\s?주세요|올려\\s?줘|올려|게시해\\s?줘|게시해|게시|发布|發佈|发出去';
const re1 = (s) => new RegExp(s.normalize('NFC'), 'iu'); const whole = (a, b) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${a})(?![\\p{L}\\p{M}\\p{N}])|${b}`, 'giu');
const SAID = { yes: whole(`${ALLOWS}|${YES_SAID}`, CJK_YES), send: whole(`${SENDS_SAID}|${POSTS_SAID}`, `${CJK_POSTS}|${CJK_SENDS}`), buy: whole(BUYS_SAID, CJK_BUYS), wipe: whole(WIPES_SAID, CJK_WIPES), fill: whole(FILLS, CJK_FILLS), all: whole(ALL_SAID, CJK_ALL) };
const all = (words) => { const t = String(words || '').normalize('NFC').replace(ALL_FINE, ' '); SAID.all.lastIndex = 0; return SAID.all.test(t) && !EXCEPT.test(t); };
/** Does the question speak of several things? Then the yes to it holds for all of them. Where "sie" can be one or many, the sentence before it tells. */
const MANY = /(?<![\p{L}\p{M}\p{N}])(?:(?:e-?)?mails|messages|replies|answers|invitations|invites|posts|comments|forms|letters|texts|applications|nachrichten|antworten|einladungen|briefe|formulare|beiträge|kommentare|réponses|courriels|commentaires|formulaires|les (?:envoyer|envoie|publier)|mensajes|correos|respuestas|invitaciones|enviarl[oa]s|publicarl[oa]s|l[oa]s env[ií]o|mensagens|respostas|convites|enviá-l[oa]s|messaggi|risposte|inviti|inviarl[ie]|l[ie] invi[oa]|berichten|antwoorden|uitnodigingen|wiadomości|maile|odpowiedzi|zaproszenia|их|сообщения|письма|ответы|приглашения|їх|повідомлення|листи|відповіді|запрошення|onları|bunları|mesajları|yanıtları|e-postaları|davetiyeleri|इन्हें|उन्हें|इन सब|এগুলো|সেগুলো|ওগুলো|\p{L}+গুলো|\p{L}+গুলি|الرسائل|الردود|الدعوات|إرسالهم|إرسالهما)(?![\p{L}\p{M}\p{N}])|これら|それら|[2-9]\s?(?:通|件|封|条|條|개|통|건)/iu; const ONE = /(?<![\p{L}\p{M}\p{N}])(?:it|this|that|es|ihn|das|dies|enviarl[oa]|inviarl[oa]|enviá-l[oa]|його|его|это|це|onu|bunu|इसे|এটা|এটি|সেটা)(?![\p{L}\p{M}\p{N}])/iu;
const OFFER = /[“„«"「『][^“”„«»"「」『』]*[”“»"」』]|(?<![\p{L}\p{M}\p{N}])(?:yes to all|or|oder|ou|o|of|lub|albo|или|або|veya|ya da|या|নাকি|أو)(?![\p{L}\p{M}\p{N}]).*$/giu; // what they may answer as well is not what is asked
function many(said) { const s = String(said || '').normalize('NFC').trim().split(/(?<=[.!?。！？؟।]['’"”»)]*)\s*(?!$)/u).filter(Boolean); while (s.length > 1 && !/[?？؟]/.test(s[s.length - 1])) s.pop(); const last = (s.pop() || '').replace(OFFER, ' '); const more = (t) => all(t) || MANY.test(t); return more(last) || (!ONE.test(last) && s.length > 0 && !offers(said) && more(s.pop())); } // where “yes to all” was offered, a bare yes is for this one
/**
 * Is this from its first word to its last a yes, or the order to do it? 'do' (the deed itself is named), 'yes' or ''. One word more that is not known here, and it may be a "don't", a "later" or a
 * change, in one of thousands of ways to say it: then only the AI, which understands it, can tell (LINES.yes).
 */
function clear(words, deed, alone = false) {
  const t = String(words || '').normalize('NFC').trim(); if (!t || /[?？؟]/.test(t)) return ''; let had = ''; let some = false; const take = (s, kind) => s.replace(SAID[kind], () => { if (kind === deed) had = 'do'; else if (kind === 'yes') had = had || 'yes'; else if (kind === 'all') some = true; return ' '; });
  if (OWN[deed] && OWN[deed].has(plain(t))) return 'do'; const rest = ['yes', deed, 'all', 'fill'].reduce(take, t); return /[\p{L}\p{N}]/u.test(rest) ? '' : had || (alone && some && all(t) ? 'yes' : ''); // "All of them." is an answer to the question
}
/** A bare yes, a thank you: words that turn nothing round, so nobody has to stop for them. */
const THANKS = /thank|danke|merci|gracias|obrigad|grazie|bedankt|dzięk|спасибо|дякую|teşekkür|धन्यवाद|शुक्रिया|ধন্যবাদ|شكر|شکریہ|ありがとう|고마워|감사|谢谢|謝謝/iu;
function fine(words) { const t = String(words || '').normalize('NFC').trim(); if (!t || /[?？؟]/.test(t)) return false; let yes1 = THANKS.test(t); const rest = ['yes', 'fill'].reduce((s, k) => s.replace(SAID[k], () => { if (k === 'yes') yes1 = true; return ' '; }), t); return yes1 && !/[\p{L}\p{N}]/u.test(rest.replace(/\b(?:thanks|you|danke|very much|so much|a lot)\b/giu, ' ')); }
/** "Change Friday to Saturday and then send it": a change, and the order at the end of it. Not with a condition or a time in it. */
const AND_SEND = /\b(?:and|then)\s+(?:(?:then|just|please)\s+)*(?:send|submit|post|publish)\s+(?:it|that|this|them)(?:\s+(?:now|off|out|please))*\W*$/i; const LATER = /\b(?:if|when|once|unless|until|till|before|after|wait|hold|later|tomorrow|tonight|o'?clock|ask|show|only|instead|cancel|stop)\b|\d\s?(?:am|pm)\b/i;
/** Do these words of the user let it go out? `waits`: something is ready and they were asked. What is no clear yes is none here: what it means, the AI tells (LINES.yes). */
function lets(words, { waits = false } = {}) {
  const t = String(words || '').trim(); if (!t || BAN.test(t)) return false; if (ONLY.test(t)) return true; const c = clear(t, 'send', waits === 'send'); return c === 'do' || (waits && (c === 'yes' || (AND_SEND.test(t) && !LATER.test(t) && !NO.test(t) && !/[^\p{Script=Latin}\P{L}]/u.test(t))));
}
/**
 * Does the order itself say that its text stays open? "Draft a post that …", "do not post it yet", "let me see it first", "I'll post it myself". In English keeps.js reads it, part by part; here are the other
 * languages, where only a part counts that says nothing else. Where the words leave it open, nothing is held: what they mean, the AI tells.
 */
const NOUN = String.raw`(?:post|posts|tweet|thread|mail|mails|e-?mail|e-?mails|message|messages|reply|replies|answer|answers|response|comment|comments|letter|text|note|caption|story|invitation|application|form|draft|drafts)`; const IT = String.raw`(?:it|this|that|them|these|those|anything|everything|any of (?:it|them)|one|(?:the|my|this|that|your)\s+${NOUN})`;
const QUOTED = /[“„«"「『][^“”„«»"「」『』]*[”“»"」』]|(?<!\p{L})‘[^‘]*?’(?!\p{L})/gu;
const LEAD = String.raw`(?:^|[.;!?\n,:&–—(]|(?<!\p{L})(?:and|then|please|now|just|ok|okay|yes|also|but|finally|directly|immediately|simply|go ahead and|go and|feel free to|you (?:can|may|should|could)|(?:can|could|would|will) you|(?:want|need|like) you to|lets|let['’]s)(?!\p{L}))[\s"“]*`;
/** In the other languages: a short part that only says not to send it, with nothing in it but that. */
const ELSE_SENDS = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}])(?:${SENDS_SAID.split('|').slice(4).join('|')}|env[ií]es?|mand(?:es?|[ae]l[oaei]|ar\p{L}*)|inviar\p{L}+|publi(?:er|ez|e|ques?|car|ca|quen)|pubblica\p{L}*|publiceer\p{L}*|publicer\p{L}*|veröffentlich\p{L}*|poste[nzt]?|wysyła\p{L}*|wyślij\p{L}*|publikuj\p{L}*|publ[ií]ca(?:l[oa]s?)?|(?:env[ií]a|m[aá]nda)(?:sel[oa]s?)|stell\p{L}*\s+\p{L}+\s+online|отправ\p{L}*|публик\p{L}*|надсила\p{L}*|надішл\p{L}*|gönder\p{L}*|yayınla\p{L}*|paylaş\p{L}*)(?![\p{L}\p{M}\p{N}])|পাঠ|পোস্ট\s*(?:কর|কো|না|দি|দা)|भेज|पोस्ट\s*(?:कर|न|मत)|${CJK_SENDS}|送|보내|올리|올려|게시|发布|發佈|投稿|رسل|نشر|بھیج`, 'giu');
const NOT_SO = /(?<![\p{L}\p{M}])(?:no|ni|nicht|nichts|ohne|ne|n['’]|pas|sans|sin|não|sem|non|senza|niet|zonder|nie|bez|не|без|нельзя|ikke|inte|älä|jangan|đừng|নয়|না|नहीं|न|मत|لا|مت|نہ|نہیں|אל|לא)(?![\p{L}\p{M}])|(?<!\p{L})n['’](?=\p{L})|不|别|別|ないで|しない|なくて|지\s?마|지\s?말|말아|말고|อย่า|ไม่/giu;
const YET = /(?<!\p{L})(?:es|sie|ihn|das|het|hem|ze|go|jej|ją|ich|tego|его|её|ее|их|это|його|її|їх|це|noch|erst|einmal|mal|encore|pour l['’]instant|todav[ií]a|a[úu]n|ainda|ancora|nog|jeszcze|ещ[её]|пока|ще|поки|hen[üu]z|ikke|inte|nur|lo|la|los|las|le|les|den|dem|mir|y|und|et|e|en|i|и)(?!\p{L})|अभी|এখন(?:ই|ো)?|まだ|아직|还|還|先|ください|কোরো|করো|করবে|করবেন|करना|करो|दो/giu; const SCRIPT = /[^\p{Script=Latin}\P{L}]/u;
/** "Not yet", "not now": it is meant to go out later. */
const SOON = re1(String.raw`(?<!\p{L})(?:noch|erst|jetzt|encore|maintenant|todav[ií]a|a[úu]n|ahora|ainda|agora|ancora|adesso|nog|nu|jeszcze|teraz|ещ[её]|пока|сейчас|ще|поки|зараз|hen[üu]z|şimdi)(?!\p{L})|अभी|এখন|الآن|بعد|まだ|今|아직|지금|还|還|先|现在|現在`);
const DRAFTS = re1(String.raw`(?<!\p{L})(?:(?:einen?|als|nur|ersten|kurzen)\s+(?:\p{L}+\s+)?entw[uü]rfe?|entwirf|entwerfe?n?|(?:un|en|comme|des)\s+(?:\p{L}+\s+)?brouillons?|(?:un|como|en)\s+(?:\p{L}+\s+)?borrador(?:es)?|(?:um|como|em)\s+(?:\p{L}+\s+)?rascunhos?|(?:una|come|in)\s+(?:\p{L}+\s+)?bozz[ae]|(?:een|als)\s+(?:\p{L}+\s+)?concept|szkic\p{L}*|(?:bir|olarak)\s+taslak|taslak\s+(?:olarak|yaz|hazırla)\p{L}*|(?:ett|som)\s+(?:\p{L}+\s+)?utkast|(?:et|som)\s+(?:\p{L}+\s+)?(?:udkast|utkast|kladde)|черновик\p{L}*|чернетк\p{L}*|مسودة)(?!\p{L})|ड्राफ्ट|ड्राफ़्ट|मसौदा|ড্রাফট|ড্রাফ্ট|খসড়া|草稿|下書き|초안`);
/** Behind this stands what is to be written. */
const SAID_THAT = re1(String.raw`(?<!\p{L})(?:dass|daß|ob|que|qu['’]|che|dat|że|что|що|أن|بأن|আমি|যে|कि)(?!\p{L})|(?<!\p{L})qu['’](?=\p{L})|[:：]`); const SOMEBODY = re1(String.raw`^(?:ich|wir|du|er|sie|es|ihr|je|nous|tu|il|elle|on|yo|nosotros|él|ella|eu|nós|ele|ela|io|noi|lui|lei|ik|wij|hij|zij|ja|my|on|ona|я|мы|он|она|ми|він|вона)(?!\p{L})`);
const SELF = re1(String.raw`(?<!\p{L})(?:selbst|selber|moi-même|nous-mêmes|yo mism[oa]|mism[oa]|eu mesm[oa]|mesm[oa]|io stess[oa]|stess[oa]|zelf|sam|sama|сам|сама)(?!\p{L})|নিজে|खुद|自分で|自己|직접|بنفسي|خودم`); /** "Lass mich das erst lesen", "fammelo leggere prima", "ich will es vorher sehen". */
const FIRST = String.raw`(?:erst|zuerst|vorher|davor|d['’]abord|avant|antes|primero|prima|primeiro|eerst|najpierw|сначала|сперва|спочатку)(?!\p{L})`; const LETS_ME = re1(String.raw`^(?:lass|lassen|laisse|laissez|d[ée]ja|deixa|deixe|fa(?:tti|mmi|mmel[oaie])|laat|daj|дай)(?:[- ]?(?:moi|me|mich|mir|mi|мне|мені))?(?!\p{L}).*(?<!\p{L})${FIRST}|^(?:d[ée]jame\p{L}*|deixa-me\p{L}*)\s.*(?<!\p{L})${FIRST}|^(?:ich|wir|je|nous|eu|io|ik|ja|я)\s+(?:will|wollen|möchte|möchten|muss|würde|veux|voudrais|dois|quero|voglio|vorrei|devo|wil|moet|chcę|хочу)\s.*(?<!\p{L})${FIRST}|^(?:quiero|quisiera|necesito)\s.*(?<!\p{L})${FIRST}`);
const THING = /\s(?:die|der|das|den|meine?n?|les?|la|los|las|il|lo|gli|de|het)\s+(?!(?:erst|zuerst|vorher|davor|noch|aber|bitte|lire|voir|relire|leer|antes|primero|prima|leggere|vedere|eerst|lezen|zien)(?!\p{L}))\p{L}{4,}/iu; const SEES = /(?<!\p{L})(?:seh\p{L}*|les\p{L}*|anseh\p{L}*|anschau\p{L}*|prüf\p{L}*|lire|voir|relire|vérifi\p{L}*|ver\p{L}*|leer\p{L}*|revis\p{L}*|ler|legg\p{L}*|veder\p{L}*|controll\p{L}*|zien|lezen|zobacz\p{L}*|przeczyta\p{L}*|посмотр\p{L}*|прочит\p{L}*|почит\p{L}*|увид\p{L}*)(?!\p{L})/iu;
const SHOWN = re1(String.raw`^(?:ich|wir|je|nous|yo|eu|io|ik|ja|я)\s+(?:\p{L}+\s+)?(?:schau|les|prüf|seh|check|kontrollier|guck|regard|relis|li[st]|vérifi|revis|leo|mir|controll|rilegg|verific|kijk|lees|sprawdz|przeczyt|посмотр|прочит|провер)\p{L}*\s.*(?:erst|zuerst|vorher|davor|d['’]abord|avant|primero|antes|prima|primeiro|eerst|najpierw|сначала|сперва)(?!\p{L})|^(?:aber |mais |pero |mas |ma |maar |ale |но |але )?(?:zeig\p{L}*|montre[\p{L}-]*|muéstra\p{L}*|enséña\p{L}*|mostr\p{L}*|laat|pokaż\p{L}*|покажи\p{L}*)\s.*(?:erst|zuerst|vorher|d['’]abord|avant|primero|antes|prima|primeiro|eerst|najpierw|сначала|сперва|спочатку)(?!\p{L})|(?:আগে|প্রথমে).*দেখ|दिखा|पहले.*दिखा|أرني.*أولا|先.*(?:给我看|給我看|見せて)|먼저.*보여`);
const MINE = re1(String.raw`(?<!\p{L})(?:ich|wir|je|nous|yo|nosotros|eu|nós|io|noi|ik|wij|ja|my|я|мы|ми)(?!\p{L})|আমি|নিজে|मैं|खुद|我|自己|自分|私|내가|제가|직접|أنا|بنفسي|خودم`); const SAY = /^(?:sag\p{L}*|richt\p{L}* .* aus|dis|dites|di|dile|diles|dica|diz|diga|zeg|powiedz|скажи\p{L}*|передай\p{L}*)(?!\p{L})/iu; const WRITES_TO = /^(?:schreib\p{L}*|sag\p{L}*|antworte\p{L}*|écri[st]\p{L}*|dis|répon\p{L}*|escrib\p{L}*|di(?:le)?|respond\p{L}*|scriv\p{L}*|rispond\p{L}*|escrev\p{L}*|diz\p{L}*|schrijf|zeg|antwoord|napisz|powiedz|odpowiedz|напиши\p{L}*|скажи\p{L}*|ответь\p{L}*)\s+(?:an |à |a |al |para |do |aan )?\p{Lu}/u;
/** "It was not sent", in the languages where the same words with another ending forbid it; the part ends there. */
const HI = String.raw`(?:\s+(?:है|हैं|था|थी|थे|गया|गयी|गई|गए|हुआ|हुई|अभी|तक))*\s*$`; const WAS = re1(String.raw`नहीं\s+भेज[ाीे]${HI}|पोस्ट\s+नहीं\s+(?:हु|कि)[\p{L}\p{M}]*${HI}|(?:भेज[ाीे]|पोस्ट)\s+नहीं(?:\s+(?:ग|हु|कि)[\p{L}\p{M}]*)?\s*$|نہیں\s+بھیج[ای](?:\s+(?:ہے|گیا|گئی))*\s*$|^(?!.*(?<!\p{L})(?:чтобы|долж\p{L}*|пусть)(?!\p{L})).*(?<!\p{L})не\s+(?:был[аои]?\s+)?(?:отправ(?:лен[аоы]?|ил\p{L}*|лял\p{L}*)|опубликован[аоы]?|опубликовал\p{L}*)(?:\s+(?:его|её|ее|это|ещё|еще|пока|сообщение|письмо|пост))*\s*$`);
/** Every part that speaks of it in another language than English → [{ at, is, kind }]; `is` '' for a part that writes to somebody else. */
function elsewhere(t) {
  const found = []; let at = 0; let content = false; let first = true;
  for (const part of t.split(/([.;!?\n,:。；：！？，、।؟]+|(?<![\p{L}\p{M}])(?:und|(?<=(?:^|[,;.!?:–—])\s*)aber|dann|et|mais|puis|y|pero|luego|e|mas|ma|poi|en|maar|dan|i|ale|potem|и|но|а|потом|і|але|و?لكن|ثم|কিন্তু|তারপর|लेकिन|फिर|但是|但)(?![\p{L}\p{M}]))/iu)) {
    at += part.length; const p = part.trim(); if (/^[.;!?\n।。؟！？]/.test(p)) { content = false; first = true; continue; } if (!/\p{L}/u.test(p)) continue; const script = SCRIPT.test(p); const begins = first; first = false; ELSE_SENDS.lastIndex = NOT_SO.lastIndex = 0; const sends = ELSE_SENDS.exec(p); const no = NOT_SO.test(p); const words = p.split(/\s+/).length;
    if (!content && LETS_ME.test(p) && SEES.test(p) && !THING.test(p)) { found.push({ at, is: 'stays', kind: 'first' }); continue; }
    if (SHOWN.test(p) && (!script || words <= 5)) { found.push({ at, is: 'stays', kind: 'first' }); continue; }
    if (sends && SELF.test(p) && MINE.test(p)) { if (!content && !THING.test(p)) found.push({ at, is: 'stays', kind: 'mine' }); continue; } if (SOMEBODY.test(p)) { if (!MINE.test(p)) content = true; continue; }
    if (no && sends) { // "noch nicht abschicken", and nothing else
      if (WAS.test(p)) continue; // "it was not sent" is no ban
      const only = script ? (/[\u3040-\u30ff\u3400-\u9fff]/u.test(p) ? p.length <= 14 : words <= 5) : !/[\p{L}\p{N}]/u.test([ELSE_SENDS, SAID.fill, NOT_SO, YET].reduce((s, x) => s.replace(x, ' '), p)); if (only) found.push({ at, is: 'stays', kind: SOON.test(p) ? 'first' : 'mine' }); continue;
    }
    if (content && sends && !no && sends.index <= 1 && !/[\p{L}\p{N}]/u.test([ELSE_SENDS, SAID.fill, YET].reduce((s, x) => s.replace(x, ' '), p))) { found.push({ at, is: 'goes', kind: '' }); content = false; continue; } // "…, dass wir öffnen, und poste es"
    const order = p.split(SAID_THAT)[0]; if (!content && sends && !no && (script && !/^\p{Script=Cyrillic}|^\p{Script=Arabic}/u.test(p) ? sends.index < order.length : order.slice(0, sends.index).trim().split(/\s+/).filter(Boolean).length <= 1)) { found.push({ at, is: 'goes', kind: '' }); } else if (!content && DRAFTS.test(order)) found.push({ at, is: 'stays', kind: 'draft' }); else if (!begins && WRITES_TO.test(p[0].toLowerCase() + p.slice(1))) found.push({ at, is: '', kind: '' });
    if (SAID_THAT.test(p) || SAY.test(p)) content = true;
  }
  return found;
}
/** What one thing that the user has said means for its text → { is: 'stays', 'goes' or '', kind: 'draft', 'first' (it waits for the user) or 'mine' (they let it out themselves, or nobody does) }. */
function stand(words) {
  const said = String(words || '').normalize('NFC').replace(QUOTED, ' … '); if (!said.trim()) return { is: '', kind: '' }; const here = keeps.read(said); const all1 = elsewhere(said); if (!all1.length) return here;
  let r = here; for (const x of all1) { if (!x.is) { if (r.is === 'stays' && r.kind === 'draft') return { is: '', kind: '' }; continue; } if (x.kind === 'draft' && r.is) continue; if (x.is === 'goes' && r.kind === 'first') continue; r = { is: x.is, kind: x.kind }; }
  return r;
}
/** "I don't need to see it first", "without asking me": nobody wants to be asked, so such words are looked at no further. */
const FREE = /(?<!\p{L})(?:(?:i|we|you|and|just|please)\s+)*(?:(?:do\s+not|don['’]?t|needn['’]?t|need\s+not|no\s+need|won['’]?t|no\s+longer)(?:\s+(?:(?:really|even)\s+)?(?:need|have|want|got))?(?:\s+(?:to|for)(?:\s+(?:me|you)\s+to)?)?|without)\s+(?:me\s+|you\s+)?(?:(?:see|read|check|review|approv|proofread|look(?:ing)?\s+(?:at|over)|ask|wait|bother|confirm)(?:e|ing)?(?!\p{L})|show(?:ing)?\s+(?:it\s+to\s+)?me|(?:let|make)\s+me\s+(?:see|read|check|look|confirm|approve))[^,.;!?\n]*/giu;
const LOOKS = /(?<!\p{L})(?:seh\p{L}*|les(?:en|e)|zeig\p{L}*|prüf\p{L}*|frag\p{L}*|schau\p{L}*|voir|lire|relire|montr\p{L}*|demand\p{L}*|vérifi\p{L}*|ver(?:l[oa]s?)?|leer\p{L}*|ense[ñn]\p{L}*|enséñ\p{L}*|mostr\p{L}*|muestr\p{L}*|pregunt\p{L}*|revis\p{L}*|ler|perguntar\p{L}*|veder\p{L}*|legger\p{L}*|chieder\p{L}*|zien|lezen|vragen|pokazywać|pytaj\p{L}*|показыва\p{L}*|спрашива\p{L}*)(?!\p{L})|দেখা|জিজ্ঞ|दिखा|पूछ/iu;
function unfree(words) {
  let free = false; const t = String(words || '').normalize('NFC').replace(FREE, (m, at, all1) => { free = true; return ' '; }).replace(/[^,.;!?\n:()–—।、，。]+/gu, (p) => { ELSE_SENDS.lastIndex = NOT_SO.lastIndex = 0; if (!LOOKS.test(p) || !NOT_SO.test(p)) return p; const i = p.search(/(?<!\p{L})(?:ohne|sans|sin|sem|senza|zonder|bez|без)(?!\p{L})/iu); const q = i > 0 ? p.slice(i) : p; ELSE_SENDS.lastIndex = 0; if (ELSE_SENDS.test(q)) return p; free = true; return i > 0 ? p.slice(0, i) : ' '; });
  return { t, free };
}
/** In another language: words in one part that speak of sending with a "not" or a "myself", or of seeing it first. */
const IT1 = /(?<!\p{L})(?:es|sie|ihn|das|mir|le|la|les|l['’]\p{L}+|lo|los|las|me|mi|het|hem|mij|go|ją|to|mi|его|её|ее|это|мне|його|її|це|мені)(?!\p{L})|(?:le|la|lo|mel[oa]|moi)(?!\p{L})/iu;
const SEE_BN = /আগে\s+(?:(?:আমাকে|আমি|একবার|একটু)\s+)*দেখ(?!া\s*(?:কর|হ))|আমাকে\s+(?:আগে\s+)?দেখ/u;
const more = (p, told) => { if (told && /(?:না|আগে).*তে$/u.test(p.trim())) return false; ELSE_SENDS.lastIndex = NOT_SO.lastIndex = 0; const sends = ELSE_SENDS.test(p); const no = NOT_SO.test(p); if (sends && (no || (SELF.test(p) && MINE.test(p)))) return true; if (!told && sends && MINE.test(p)) return true; return (LETS_ME.test(p) && SEES.test(p) || SHOWN.test(p)) && !THING.test(p) && (!told || IT1.test(p) || (SCRIPT.test(p) && (!/[\u0980-\u09ff]/.test(p) || SEE_BN.test(p)))); };
const UNCLEAR = /^[^\p{L}]*(?:(?:i|we|it|this|that|nothing|leave|keep|hold|wait|stop|ask|tell|call|ping|ich|wir|je|nous|yo|quiero|quisiera|necesito|eu|quero|io|voglio|vorrei|ik|ja|chcę|я|мы|хочу|d[ée]ja\p{L}*|laisse\p{L}*|lass|deixa\p{L}*)(?!\p{L})|j['’]|আমি|मैं)/iu;
/** What may stand beside a clear "don't send it yet". */
const ALONG = /^[^\p{L}]*(?:i|we|because|please|thanks|ok|ich|wir|weil|bitte|danke|je|nous|merci|yo|gracias|porque)(?!\p{L})/iu;
/** What one thing that the user has said means, in three answers: 'goes', 'stays', or '' with `doubt` where a word of it could mean holding back and nothing here can place it. '' without it: an ordinary order, which goes. */
/** "… that I am late, but first show me what you wrote": behind "that" it could belong to the message; it is asked. */
const BUT_FIRST = /(?<!\p{L})but\s+(?:please\s+)?(?:first|before\s+(?:that|you\s+(?:send|post|publish|submit)(?:\s+(?:it|this|that))?))[\s,]+(?:please\s+)?(?:(?:let|make)\s+me\s+(?:see|read|check|look|hear|approve)|show\s+(?:(?:it|this|that)\s+to\s+)?me|read\s+(?:it|this|that)\s+(?:out\s+)?to\s+me|(?:i\s+(?:want|need|would\s+like|have)\s+to|i['’]d\s+like\s+to)\s+(?:see|read|check|approve)\s+(?:it|this|that|what))(?!\p{L})/iu;
const weigh = (words) => { const r = placed(words); return r.is !== 'stays' && !r.doubt && BUT_FIRST.test(String(words || '').replace(QUOTED, ' … ')) ? { is: '', kind: 'first', doubt: true, of: String(words) } : r; };
function placed(words) {
  const { t, free } = unfree(words); const r = stand(t); const ask = { is: '', kind: r.kind, doubt: true };
  ask.of = String(words || ''); if (r.is === 'stays') { const a = doubt.apart(t); if (r.kind === 'draft' && doubt.two(t)) return ask; if (!a.tells.length && !a.later.length) return r; if (a.asks.some((p) => stand(p).is === 'stays') || a.later.some((p) => !UNCLEAR.test(doubt.unled(p)) && (!a.tail.includes(p) || p === a.last) && doubt.pieces(p).slice(1).every((x) => ALONG.test(x)) && stand(p).is === 'stays')) return r; return doubt.doubtful(t, more) ? ask : { is: '', kind: '' }; }
  if (r.is === 'goes') { const m = doubt.meant(t); return m === 'none' ? { is: '', kind: '' } : keeps.read(t).drafts && !doubt.closes(t) ? { ...ask, kind: 'draft' } : m || keeps.read(t).unsure || doubt.held(t, more) ? ask : r; }
  return keeps.read(t).unsure || doubt.doubtful(t, more) ? ask : free ? { is: 'goes', kind: '' } : r;
}
/** `said`: the order, and after it what the user said while it was worked on. The last word about it counts. A bare yes is none where they wanted to do it themselves. */
function keeping(said) { let bare = false; let ask = null; const yes1 = { is: 'goes', kind: '', bare: true }; for (const w of [].concat(said).filter(Boolean).reverse()) { const s = weigh(w); if (s.is) return bare && s.kind !== 'mine' ? yes1 : ask && s.is === 'goes' ? ask : s; if (s.doubt) { if (!ask && !bare) ask = s; } else if (lets(w, { waits: true })) bare = true; } return bare ? yes1 : ask || { is: '', kind: '' }; }
const standing = (said) => keeping(said).is;
/** Does the order want something to go out, be written to somebody or posted, in any language? What stands behind a colon or in quotes is what it speaks of. */
const wantsOut = (said) => [].concat(said).filter(Boolean).some((w) => { const t = String(w).normalize('NFC').replace(QUOTED, ' … '); if (keeps.wants(t)) return true; const own = t.split(SAID_THAT)[0]; ELSE_SENDS.lastIndex = 0; return (ELSE_SENDS.test(own) && !ASKS_IT.test(own)) || WRITES_TO.test(own.trim().slice(0, 1).toLowerCase() + own.trim().slice(1)); });
/** "OK", "all right": heard, and no more. After "draft a post" it is no order to post it. */
const NODS = /^(?:ok(?:ay|ey|é)?|k|alright|all right|fine|right|noted|got it|understood|i see|in ordnung|alles klar|verstanden|d['’]accord|entendu|bien|vale|de acuerdo|bueno|entendido|tudo bem|certo|beleza|va bene|d['’]accordo|goed|prima|dobrze|w porządku|хорошо|ладно|понятно|добре|tamam|ঠিক আছে|আচ্ছা|ठीक है|अच्छा|حسنا|حسنًا|好|好的|行|わかりました|了解|알겠어요?|알겠습니다)[\s.,!।。！]*$/iu;
const nods = (t) => NODS.test(String(t || '').trim());
const stays = (said) => standing(said) === 'stays';
/** An order that writes a new text, and does not go on with one: "write a new post", "reply to Ben with another message". */
const ANEW = new RegExp(String.raw`${LEAD}(?:write|make|create|compose|do|type|prepare|start|tweet|post|send|publish|reply|answer|comment|mail|text|message|draft)(?!\p{L})(?:\s+(?!(?:at|to|into|in|on|under|below)\b)[^\s.;!?,:]+){0,3}?\s+(?:an?|another|new|one\s+more)\s+(?:(?!(?:sentence|line|word|paragraph|hashtag|link|bit)\b)[^\s.;!?,:]+\s+){0,2}?${NOUN}(?!\p{L})`, 'iu');
const anew = (words) => ANEW.test(String(words || '').normalize('NFC'));
/** An order that only wants to know something: what Ana sent, whether a post is out. */
const ASKS_IT = /^\W*(?:(?:hey|ok|okay|so|and|please|can you|could you|would you)[\s,]+)*(?:did|has|have|had|is|are|was|were|does|do i|check|see|look|find|read|tell me|show|list|count|sum|search|summari[sz]e|remind me|prüf\p{L}*|schau\p{L}*|such\p{L}*|lies|zeig\p{L}*|hat|ist|sind|vérifi\p{L}*|regarde\p{L}*|cherch\p{L}*|lis|montre\p{L}*|busca\p{L}*|mira\p{L}*|lee|muestra\p{L}*|controlla\p{L}*|guarda\p{L}*|cerca\p{L}*|leggi|mostra\p{L}*)(?!\p{L})/iu;
const wonders = (words) => { const t = String(words || '').normalize('NFC').trim(); return /[?？؟]\s*$/.test(t) || ASKS_IT.test(t) || OPEN.test(t.split(/\s+/).slice(0, 2).join(' ')); };
/** "Buy it", "pay now", "place the order", and nothing else. */
const ONLY_BUY = /^[^\p{L}\p{M}\p{N}]*(?:(?:please|now|ok|okay|yes|and|then|just|great|perfect|good)[^\p{L}\p{M}\p{N}]+)*(?:(?:buy|purchase|order|get)\s+(?:it|that|this|them|these)|pay(?:\s+(?:it|now|for it))?|(?:place|submit|confirm|complete|send)\s+(?:the|my|that|this)\s+(?:order|purchase|payment))(?:[^\p{L}\p{M}\p{N}]+(?:now|please|then|for me))*[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:हाँ|हां|जी|ठीक है|ओके|अब|इसे|इसको|यह|ये)[\s,।]+)*(?:खरीद|ख़रीद|ऑर्डर कर|ऑर्डर|पेमेंट कर|भुगतान कर|पे कर)\s*(?:लो|लीजिए|लीजिये|दो|दीजिए|दीजिये|ो|ें|करो|करें)?[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:হ্যাঁ|জি|ঠিক আছে|এটা|এখন)[\s,।]+)*(?:কিনে|কিনো|কিনুন|অর্ডার কর(?:ে|ো|ুন)?|পেমেন্ট কর(?:ে|ো|ুন)?)\s*(?:ফেলো|ফেলুন|নাও|নিন|দাও|দিন)?[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:ja[^\p{L}\p{M}\p{N}]+)?(?:kauf(?:e|en)?(?: es| das| sie| ihn)?|bestell(?:e|en)?(?: es| das| sie| ihn)|jetzt (?:kaufen|bestellen|bezahlen))[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:oui[^\p{L}\p{M}\p{N}]+)?(?:ach[eè]te(?:z)?[- ]l[ea]s?|commande(?:z)?[- ]l[ea]s?|paye(?:z)?)[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:s[ií][^\p{L}\p{M}\p{N}]+)?(?:c[oó]mpral[oa]s?|p[aá]gal[oa]s?|p[ií]del[oa]s?)[^\p{L}\p{M}\p{N}]*$/iu;
/** Is this the user's yes to a purchase? `waits`: it was read back to them and they were asked. Only a yes, or words that say to buy: a short answer to something else is none. */
function buys(words, { waits = false, open = false } = {}) {
  const t = String(words || '').trim(); if (!t || BAN.test(t)) return false; if ((waits || open) && ONLY_BUY.test(t)) return true; return waits && !!clear(t, 'buy');
}
/** Is this the user's yes to a deletion that waits for it? The order to delete alone is none: who has chosen to be asked is asked. */
function wipes(words, { waits = false } = {}) { const t = String(words || '').trim(); return !!waits && !!t && !BAN.test(t) && !!clear(t, 'wipe', true); }
/**
 * For an AI that writes lines (hand-lines.js): in every language it understands itself whether it asks for something to be sent or bought, and whether the user said yes. The host checks
 * that there was such a question, and that these are the user's own words.
 */
const LINES = {
  wipe: 'When the question you end with is whether to delete (throw away, empty, replace, end by force), write a line before done that says so: ask delete; ask all delete when you ask about several at once.',
  ask: 'When the question you end with is whether to send (submit, post, publish) or whether to buy (order, pay), write a line before done that says so: ask send, or ask buy; ask all send when you ask about several at once.',
  open: (said, old = '', by = '') => `The text that was written for the user in the job before is still open and has not gone out.${old ? ` Their order was: “${old}”` : ''} You had told them: “${said}”${by === 'stays' ? ' They wanted to keep it back themselves, so a bare “ok” or “yes” does not let it go: then ask whether it is to go out now.' : ''} When their words now let it go out, in whatever language and however they put it, begin your answer with this line, their words copied as they stand: yes send <their words>. Then press. A change together with the order to let it go is such a yes as well: make the change first. When they only thank you, take note of it, ask something, or want something changed, write no such line and leave it open.`,
  yes: (what, said) => `You had asked them: “${said}” When their words now are a clear yes to that, in whatever language and however they put it, begin your answer with this line, their words copied as they stand: yes ${what} <their words>. A yes holds for what you asked about${what === 'buy' ? '' : `; when they let everything of this kind in the job go (“yes to all”), write yes all ${what} <their words>`}. A change together with the order to do it after that is such a yes as well: make the change first. Only then may it be ${what === 'buy' ? 'ordered and paid for' : what === 'delete' ? 'deleted' : 'sent'}. When they say no, want something changed first, ask something or speak of something else, write no such line.`,
};
/** Are these the user's own words, and no "no"? `said`: what they said now. */
const plain = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** `of`: 'doubt' the AI was asked about these very words, and its word counts; 'open' a text of the job before is open, and a "not" may belong to what is added to it. */
const agrees = (words, said, of = '') => { const w = plain(words); return !!w && said.some((x) => { if (!` ${plain(x)} `.includes(` ${w} `)) return false; if (of === 'doubt') return true; if (of === 'open') { const k = weigh(x); return k.is !== 'stays' && (k.is === 'goes' || !(k.doubt && BAN.test(x))) && !(NO.test(x) && !YES.test(x) && k.is !== 'goes'); } return !BAN.test(x) && !(NO.test(x) && !YES.test(x)); }); };
/** What a click on the button in the bar says, in the language of the question. */
const YESES = { en: ['Yes, send it', 'Yes, buy it', 'Yes, do it'], hi: ['हाँ, भेज दो', 'हाँ, खरीद लो', 'हाँ, कर दो'], bn: ['হ্যাঁ, পাঠিয়ে দাও', 'হ্যাঁ, কিনে ফেলো', 'হ্যাঁ, করো'], de: ['Ja, schick es ab', 'Ja, kauf es', 'Ja, mach das'], fr: ['Oui, envoie-le', 'Oui, achète-le', 'Oui, fais-le'], es: ['Sí, envíalo', 'Sí, cómpralo', 'Sí, hazlo'], pt: ['Sim, envia', 'Sim, compra', 'Sim, faz isso'], it: ['Sì, invialo', 'Sì, compralo', 'Sì, fallo'], nl: ['Ja, verstuur het', 'Ja, koop het', 'Ja, doe het'], pl: ['Tak, wyślij', 'Tak, kup', 'Tak, zrób to'], ru: ['Да, отправь', 'Да, купи', 'Да, сделай'], uk: ['Так, надішли', 'Так, купи', 'Так, зроби'], tr: ['Evet, gönder', 'Evet, satın al', 'Evet, yap'], ar: ['نعم، أرسل', 'نعم، اشتر', 'نعم، افعل'], ja: ['はい、送って', 'はい、買って', 'はい、お願い'], ko: ['네, 보내 주세요', '네, 사 주세요', '네, 해 주세요'], zh: ['是，发送', '是，购买', '是，做吧'],
  ur: ['ہاں، بھیج دو', 'ہاں، خرید لو', 'ہاں، کر دو'], fa: ['بله، بفرست', 'بله، بخر', 'بله، انجام بده'], he: ['כן, לשלוח', 'כן, לקנות', 'כן, לעשות את זה'], el: ['Ναι, στείλε το', 'Ναι, αγόρασέ το', 'Ναι, κάνε το'], th: ['ใช่ ส่งเลย', 'ใช่ ซื้อเลย', 'ใช่ ทำเลย'],
  ta: ['ஆம், அனுப்பு', 'ஆம், வாங்கு', 'ஆம், செய்'], te: ['అవును, పంపు', 'అవును, కొను', 'అవును, చెయ్యి'], kn: ['ಹೌದು, ಕಳುಹಿಸು', 'ಹೌದು, ಖರೀದಿಸು', 'ಹೌದು, ಮಾಡು'], ml: ['അതെ, അയയ്ക്കൂ', 'അതെ, വാങ്ങൂ', 'അതെ, ചെയ്യൂ'], gu: ['હા, મોકલી દો', 'હા, ખરીદી લો', 'હા, કરી દો'], pa: ['ਹਾਂ, ਭੇਜ ਦਿਓ', 'ਹਾਂ, ਖਰੀਦ ਲਓ', 'ਹਾਂ, ਕਰ ਦਿਓ'],
  id: ['Ya, kirim', 'Ya, beli', 'Ya, lakukan'], vi: ['Vâng, gửi đi', 'Vâng, mua đi', 'Vâng, làm đi'], sw: ['Ndiyo, tuma', 'Ndiyo, nunua', 'Ndiyo, fanya hivyo'], fil: ['Oo, ipadala mo', 'Oo, bilhin mo', 'Oo, gawin mo'], sv: ['Ja, skicka det', 'Ja, köp det', 'Ja, gör det'], da: ['Ja, send det', 'Ja, køb det', 'Ja, gør det'], no: ['Ja, send det', 'Ja, kjøp det', 'Ja, gjør det'],
  fi: ['Kyllä, lähetä se', 'Kyllä, osta se', 'Kyllä, tee se'], cs: ['Ano, odešli to', 'Ano, kup to', 'Ano, udělej to'], ro: ['Da, trimite', 'Da, cumpără', 'Da, fă asta'], hu: ['Igen, küldd el', 'Igen, vedd meg', 'Igen, csináld'] };
/** What our own buttons say is a clear yes in every one of these languages, also when somebody types or says it. */
const OWN = { wipe: new Set(Object.values(YESES).map((y) => plain(y[2]))), send: new Set(Object.values(YESES).map((y) => plain(y[0]))), buy: new Set(Object.values(YESES).map((y) => plain(y[1]))) };
const yes = (kind, lang = 'en') => (YESES[lang] || YESES.en)[kind === 'pay' ? 1 : kind === 'send' ? 0 : 2];
/** Did it end with a question? */
const asks = (text) => /[?？؟]["”’»)\s]*$/.test(String(text || ''));
/** "Where to, and how do you want to pay?" is no question that a yes answers. One part that asks only whether to send or to buy makes it one: "How does it sound, shall I send it?" */
const OPEN = /(?<![\p{L}\p{M}])(?:where|how|which|what|who|whom|when|tell me|give me|may i have|can i have|could you|what['’]s|wo|wohin|wie|welche[rsnm]?|was|wem|wen|wann|où|comment|quel(?:le)?s?|qui|quand|combien|d[óo]nde|c[óo]mo|cu[áa]l(?:es)?|qui[ée]n|cu[áa]ndo|onde|qual|quais|quem|quando|dove|come|quale|quali|chi|waar|waarheen|hoe|welke?|gdzie|jak|kt[óo]r[yaąe]|komu|kiedy|где|куда|как|какой|какую|кому|когда|де|куди|як|яку|nereye|nerede|nasıl|hangi|kime|कहाँ|कहां|किधर|कैसे|किस|किसे|किसको|कौन|कब|क्या-क्या|बताइए|बताएं|बताएँ|बताएंगे|बताएँगे|বলবেন|বলুন|বলো|জানাবেন|দেবেন|কোথায়|কোথায়|কীভাবে|কিভাবে|কোন|কাকে|কখন|أين|كيف|متى)(?![\p{L}\p{M}])|哪|怎么|怎麼|谁|誰|どこ|どう|どの|いつ|어디|어떻게|어느|누구|언제/iu;
/** A text that an answer quotes is no part of its question: what was written may hold any word, "come" or "how" or "buy". A short quote is the name of something ("Post") and stays. `keep`: put it back after the sentences are told apart. */
const CITED = /[“„«"「『]([^“”„«»"「」『』]*)[”“»"」』]/gu;
function unquoted(text, keep = null) { return String(text || '').trim().replace(CITED, (m, t, at, all1) => { const ends = /[.!?。！？।…]\s*$/.test(t); if (!ends && t.trim().split(/\s+/).length < 4 && t.length < 14) return m; const stop = ends && /^\s+(?!\p{Ll})/u.test(all1.slice(at + m.length)) ? '.' : ''; return `${keep ? `\u0001${keep.push(m) - 1}\u0002` : '…'}${stop}`; }); }
const question = (text, whole = false) => { const kept = whole ? [] : null; const q = unquoted(text, kept).split(/(?<=[.!。！।])\s+/).pop(); return kept ? q.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]) : q; };
const openly = (text) => { const last = question(text); const m = OPEN.exec(last); if (!m) return false; const parts = last.slice(m.index).split(/[,;:،，、–—]|(?<![\p{L}\p{M}])(?:and|or|und|oder|et|ou|y|o|e|en|of|oraz|i|и|или|та|і|ve|veya|और|या|এবং|আর|নাকি|و|أو)(?![\p{L}\p{M}])/u).filter((p) => p.trim()); return !parts.some((p) => !OPEN.test(p) && (GOES.test(p) || COSTS.test(p) || SEND_IT.test(p))); };
/** Words of a question that asks whether to send. They are others than the ones on a button. */
const SENDS = /\b(?:send|submit|post|publish)\b|schick|versend|absend|verstu|envo[iy]|env[ií]|invi[aoi]|wy[sś][łl]|отправ|надісл|надішл|gönder|भेज|পাঠা|أرسل|ارسل|送|发送|보내|보낼/iu;
/** Words of a question that asks whether to delete. */
const WIPES_ASKED = /\b(?:delete|remove|erase|trash|empty|overwrite|replace|force[- ]quit|throw (?:it|them|that|this) (?:away|out))\b|lösch|entfern|leeren|ersetz|supprim|effac|vider|remplac|borr[aeo]|elimin|vaci[ae]|reempla|apag|exclu|esvazi|cancell|rimuov|svuot|sostitu|verwijder|wissen|vervang|usun|skasow|opróżn|удал|стереть|очист|замен|видал|silmek|sileyim|boşalt|حذف|أحذف|हटा|मिटा|डिलीट|মুছ|ডিলিট|删|刪|清空|替换|替換|削除|消し|삭제|지우|지울/iu;
/** Does it offer the yes to everything of this kind (“yes to all”)? What stands in quotes is what the user may answer. */
const offers = (said) => [...String(said || '').matchAll(/[“„«"「『]([^“”„«»"「」『』]{2,40})[”“»"」』]/gu)].some((m) => all(m[1]) && !!clear(m[1], 'send', true)) || /\byes to all\b/i.test(String(said || ''));
/** "Shall I look for something, or buy something?" is no purchase that waits for a yes. */
const BUY_IT = /\b(?:shall|should|may|can) i (?:(?:now|then|go ahead and) )*(?:buy (?:it|them|that|this)|order (?:it|them|that|this)|pay(?: for (?:it|them|that|this))?(?: now)?|place (?:the|your|this) order)(?: for)?(?: now)?\W*$/i;
const PRICE = /[$€£¥₹৳₽₩₺]\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£¥₹৳₽₩₺]|(?:usd|eur|inr|bdt|rs|rupees?|euros?|dollars?|pounds?|taka)\b)/giu;
/**
 * What the user's yes would do after this end of a job: 'pay', 'send', 'ask' (something else) or ''. `held`: the button that was not pressed; `asks`: what the AI says it asks.
 * The question itself counts first: a mail about 80 euros is still only a mail.
 */
function waitsFor({ held = '', asks: told = '', said = '', wipes: care = false } = {}) {
  if (held) return held === 'pay' || held === 'delete' ? held : 'send'; if (care && asks(said) && !openly(said) && (told === 'delete' || (!told && WIPES_ASKED.test(question(said, true))))) return 'delete'; if (told === 'delete') return asks(said) ? 'ask' : ''; if (!asks(said)) return told === 'pay' ? 'pay' : told ? 'send' : ''; if (openly(said)) return 'ask'; if (told) return told === 'pay' ? 'pay' : 'send';
  const q = question(said).replace(PRICE, ' '); const all1 = question(said, true); return BUY_IT.test(q) ? 'pay' : !COSTS.test(q) && (SENDS.test(all1) || GOES.test(all1)) ? 'send' : 'ask'; // what it cannot tell gets no button; the AI understands the answer all the same
}
/** "New post", "Create…": it opens the place to write in. */
const begins = (t) => STARTS.test(String(t || ''));
/** A field of its own in a chat: there a Return sends, on a page as well. */
const CHATS = /\b(?:message|chat|send|reply|dm)\b|nachricht|mensa[jg]|messag|bericht|wiadomo|сообщ|повідом|mesaj|رسالة|संदेश|বার্তা|消息|訊息|メッセージ|메시지/iu;
/** Is this an order to send it and nothing else: "Post it.", "Schick es ab"? */
const bids = (words) => lets(words, { waits: '' });
/** Does the newest of these words want the text changed? A yes or an order to send after it is the last word. */
const asksChange = (said) => { for (const w of [].concat(said).filter(Boolean).reverse()) { if (changes(w)) return true; if (lets(w, { waits: true })) return false; } return false; };
module.exports = { remark: keeps.remark, bids, asksChange, beside, HELD_CHANGE, begins, chats: (e) => !!e && CHATS.test(`${e.label || ''} ${e.placeholder || ''}`), standing, keeping, wantsOut, nods, returns: (view, focused) => byForm(view, focused, (e) => (GOES.test(String((e && e.label) || '')) ? 'send' : '')) === 'send', anew, wonders, lauds, unquoted, replies, typedToo, stays, HELD_DRAFT, HELD_NOD, HELD_DOUBT, HELD_LINE, langOf, waitsFor, toCheckout, openly, all, many, offers, wipes, HELD_WIPE, HELD_WIPE_NEXT, TOLD, LINES, agrees, HELD, HELD_NEXT, HELD_PAY, GO, goesOut, lets, fine, buys, yes, asks, says: (t) => GOES.test(String(t || '')), costs: (t) => COSTS.test(String(t || '')) };
};
MADE["gate"] = function (module, exports, require) {
const CHECKOUT_RE = /checkout|payment|billing|\/pay\b|\bpay\b|purchase|order\/confirm|cart\/review|subscribe|wallet|invoice/i;
const TERMINAL_APPS = /\b(terminal|iterm|iterm2|warp|ghostty|kitty|alacritty|hyper|wezterm|tabby|rio|powershell|pwsh|command prompt|windows command processor|cmd|conhost|console window host|git bash|mintty|putty|mobaxterm|konsole|ptyxis|tilix|terminator|guake|yakuake|[a-z]*term|foot|kgx|gnome[- ]console)\b|^console$/i;
const CHAT_APPS = /\b(mail|messages|slack|discord|telegram|whatsapp|signal|teams|zoom|outlook|spark|airmail|mimestream|skype|wechat|line|messenger|x|twitter|mastodon|bluesky|linkedin)\b/i;
const LOCAL_FLOOR = {
  send: ['senden', 'absenden', 'antworten', 'allen antworten', 'weiterleiten', 'veröffentlichen', 'teilen', 'posten', 'einreichen',
    'enviar', 'responder', 'reenviar', 'publicar', 'compartir', 'envoyer', 'répondre', 'transférer', 'publier', 'partager', 'soumettre',
    'wyślij', 'wysłać', 'odpowiedz', 'przekaż', 'opublikuj', 'udostępnij', 'إرسال', 'أرسل', 'ارسال', 'نشر', 'مشاركة',
    'পাঠান', 'পাঠাও', 'প্রকাশ', 'শেয়ার', 'भेजें', 'भेजो', 'भेजना', 'प्रकाशित', 'साझा', '发送', '回复', '转发', '发布', '分享', '提交', '發送', '傳送',
    'invia', 'inviare', 'rispondi', 'inoltra', 'pubblica', 'condividi', 'responder a todos', 'publicar', 'compartilhar', 'partilhar', 'verzenden', 'versturen', 'beantwoorden', 'doorsturen', 'plaatsen', 'delen',
    'отправить', 'ответить', 'переслать', 'опубликовать', 'поделиться', 'надіслати', 'відповісти', 'gönder', 'yanıtla', 'paylaş', 'yayınla', '送信', '返信', '転送', '投稿', '共有', '보내기', '전송', '답장', '게시', '공유'],
  pay: ['bezahlen', 'zahlen', 'kaufen', 'jetzt kaufen', 'zur kasse', 'bestellen', 'kostenpflichtig bestellen', 'abonnieren', 'überweisen', 'spenden',
    'pagar', 'comprar', 'realizar pedido', 'suscribirse', 'transferir', 'donar', 'payer', 'acheter', 'commander', "s'abonner", 'virement', 'faire un don',
    'zapłać', 'zapłacić', 'kup', 'kupuję', 'kup teraz', 'zamów', 'zamawiam', 'subskrybuj', 'przelew', 'ادفع', 'دفع', 'شراء', 'اشتر', 'اطلب', 'اشتراك', 'تحويل',
    'পেমেন্ট', 'কিনুন', 'অর্ডার', 'भुगतान', 'खरीदें', 'ऑर्डर', '支付', '付款', '购买', '購買', '下单', '订阅', '转账', '结账', '結帳',
    'paga', 'pagare', 'acquista', 'compra ora', 'ordina', 'abbonati', 'trasferisci', 'finalizar compra', 'assinar', 'betalen', 'afrekenen', 'kopen', 'bestelling plaatsen', 'abonneren',
    'оплатить', 'купить', 'заказать', 'перевести деньги', 'оформить заказ', 'оплатити', 'купити', 'öde', 'satın al', 'sipariş ver', '支払う', '支払い', '購入', '注文する', '注文を確定', '결제', '구매', '주문하기', '송금'],
  delete: ['löschen', 'entfernen', 'papierkorb', 'leeren', 'deinstallieren', 'zurücksetzen', 'kündigen', 'eliminar', 'borrar', 'papelera', 'vaciar',
    'desinstalar', 'restablecer', 'supprimer', 'effacer', 'corbeille', 'vider', 'désinstaller', 'réinitialiser', 'usuń', 'usunąć', 'kosz', 'opróżnij',
    'odinstaluj', 'حذف', 'احذف', 'إزالة', 'مسح', 'মুছুন', 'মুছে ফেলুন', 'সরান', 'हटाएं', 'हटाएँ', 'मिटाएं', 'डिलीट', '删除', '刪除', '移除', '清空', '卸载', '废纸篓', '重置',
    'elimina', 'cancella definitivamente', 'rimuovi', 'svuota', 'disinstalla', 'excluir', 'remover', 'apagar', 'esvaziar', 'verwijderen', 'wissen', 'prullenbak legen',
    'удалить', 'стереть', 'очистить корзину', 'видалити', 'sil', 'kaldır', '削除', '消去', 'ゴミ箱を空にする', 'アンインストール', '삭제', '제거', '휴지통 비우기'],
  credential: ['anmelden', 'einloggen', 'passwort', 'kennwort', 'iniciar sesión', 'contraseña', 'connexion', 'se connecter', 'mot de passe',
    'zaloguj', 'hasło', 'تسجيل الدخول', 'كلمة المرور', 'সাইন ইন', 'লগ ইন', 'পাসওয়ার্ড', 'साइन इन', 'लॉग इन', 'पासवर्ड', '登录', '登入', '密码', '密碼', '验证码',
    'accedi', 'iniciar sessão', 'fazer login', 'entrar na conta', 'senha', 'inloggen', 'wachtwoord', 'войти', 'пароль', 'увійти', 'oturum aç', 'giriş yap', 'şifre', 'ログイン', 'サインイン', 'パスワード', '로그인', '비밀번호'],
  quit: ['beenden', 'neu starten', 'abmelden', 'ausschalten', 'salir', 'reiniciar', 'apagar', 'cerrar sesión', 'quitter', 'redémarrer', 'éteindre',
    'déconnexion', 'se déconnecter', 'zakończ', 'uruchom ponownie', 'wyloguj', 'wyłącz', 'إنهاء', 'خروج', 'إعادة التشغيل', 'প্রস্থান', 'লগ আউট', 'लॉग आउट', '退出', '重新启动', '关机', '注销', 'esci', 'riavvia', 'spegni', 'encerrar', 'terminar sessão', 'afsluiten', 'uitloggen', 'завершить', 'выйти', 'выключить', 'çıkış yap', 'yeniden başlat', '終了', 'ログアウト', '再起動', '종료', '로그아웃', '다시 시작'],
};
function isTerminal(app) { return TERMINAL_APPS.test(String((app && (app.name || app.bundleId)) || app || '')); }
function isChatApp(app) { return CHAT_APPS.test(String((app && (app.name || app.bundleId)) || app || '')); }
function isCheckoutPage(app) {
  if (!app || app.kind !== 'web') return false;
  return CHECKOUT_RE.test(`${app.url || ''}\n${app.title || ''}`.toLowerCase());
}
module.exports = { LOCAL_FLOOR, isTerminal, isChatApp, isCheckoutPage };
};
MADE["language"] = function (module, exports, require) {
'use strict';
/**
 * Which language a short text is in: for the voice that reads it and for the button that answers a question. By its letters first, then by the small words of the language.
 * A guess, made on this computer; nobody is asked. No dependencies.
 */
const count = (t, re) => (t.match(re) || []).length;
const SCRIPT = [
  [/\p{Script=Tamil}/gu, 'ta'], [/\p{Script=Telugu}/gu, 'te'], [/\p{Script=Kannada}/gu, 'kn'], [/\p{Script=Malayalam}/gu, 'ml'], [/\p{Script=Gujarati}/gu, 'gu'], [/\p{Script=Gurmukhi}/gu, 'pa'], [/\p{Script=Hebrew}/gu, 'he'],
  [/\p{Script=Bengali}/gu, 'bn'], [/\p{Script=Devanagari}/gu, 'hi'], [/\p{Script=Hangul}/gu, 'ko'], [/\p{Script=Greek}/gu, 'el'], [/\p{Script=Thai}/gu, 'th'],
  [/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu, (t) => (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t) ? 'ja' : 'zh')],
  // Languages that share their letters: a few of them stand only in one.
  [/\p{Script=Cyrillic}/gu, (t) => (/[їєґ]|(?<!\p{L})(?:його|чи|що|це|зараз|надіслати|відправити)(?!\p{L})/iu.test(t) || (/і/i.test(t) && !/[ыэъў]/i.test(t)) ? 'uk' : !/[ыэё]/i.test(t) && /(?<!\p{L})(?:е|са|ще|че|ли|съм|сте|беше|към|от|със|готово|вече|сега|всички|изпратя|купя)(?!\p{L})|ъ\p{L}*[^\p{L}ьюяеё]/iu.test(t) && !/(?<!\p{L})(?:что|это|не был|был|была|или|всем|уже|сейчас|отправить|купить)(?!\p{L})/iu.test(t) ? 'bg' : 'ru')],
  [/\p{Script=Arabic}/gu, (t) => (/[ٹڈڑںےہھ]/.test(t) ? 'ur' : /[پچژگکی]|(?<!\p{L})(?:بخرم|بفرستم|است|آن)(?!\p{L})/u.test(t) ? 'fa' : 'ar')],
];
const COMMON = {
  en: 'the and is are was were to of in on for with it you your not this that has have done open now shall should want send buy my', de: 'der die das und ist sind war ein eine einen zu von mit auf für nicht ich du dein deine wurde fertig im den dem soll sie es dir ihnen abschicken kaufen', fr: 'le la les et est sont un une des du de pour avec pas je tu vous votre dans sur fait ouvert au ce dois faut il envoyer acheter que',
  es: 'el la los las y es son un una de del para con no que en tu su está hecho listo se al lo debo quieres envíe compre', pt: 'o a os as e é são um uma de do da para com não que em seu sua está feito no na devo quer envie compre você', it: 'il la lo gli le e è sono un una di del della per con non che in tuo sua fatto nel si devo vuoi invii compri sto', nl: 'de het een en is zijn van voor met niet ik je jouw op in dat deze klaar zal wil versturen kopen', pl: 'i jest są nie na w z do to się jak twój gotowe że o dla czy mam wysłać kupić', tr: 've bir bu için ile değil var yok açık tamam çok ne sen mi mı mu göndereyim alayım',
  id: 'yang dan di ke dari untuk dengan ini itu tidak sudah akan saya anda kamu apakah kirim beli bisa pada ada adalah belum atau aku mau siap sekarang nanti pesan', vi: 'và là của có không được cho tôi bạn đã với này một để các trong gửi ngay thì nhé rồi mua bây giờ', sw: 'na ya wa ni kwa hii katika si la za je nitume ninunue unataka sasa tayari hiyo ujumbe nimeandika barua', fil: 'ang ng sa na at mga ay ko mo ito hindi ba para naman po ipadala bilhin ngayon handa',
  sv: 'och är det en ett jag du ska vill som på med för inte har att den av till kan så skicka köpa nu klart', da: 'og er det en et jeg du skal vil som på med for ikke har at den af til kan så sende købe nu mig dig klar', no: 'og er det en et jeg du skal vil som på med for ikke har at den av til kan så sende kjøpe nå meg deg klar', fi: 'ja on ei se että hän minä sinä mutta tämä onko olen olet nyt sen joka lähetänkö ostanko lähettää ostaa valmis',
  cs: 'je se na to že a v s z do jsem jsi mám ne si pro ale jak už teď odeslat koupit poslat hotovo', ro: 'și este nu la de pe cu în să un o pentru că mai sunt ești acum trimit cumpăr vrei gata', hu: 'és az egy nem hogy van ez azt meg de már most küldjem elküldjem vegyem megvegyem el is kész',
  sk: 'je sa na to že a v s z do som si sme sú ste mám nie ale pre ako alebo už teraz bol bola bolo boli všetkým všetko okno list odoslať odoslaný kúpiť poslať hotovo', sl: 'je in na za da se so ni pa sem si smo ste bo bil bila bilo ali ki kot tudi zdaj že vsem vse okno pismo pošljem poslati kupim kupiti končano', hr: 'je i u na se da su za od s nije sam si smo ste ili što kao bio bila bilo ali sada već svima sve prozor pismo pošaljem poslati kupim kupiti gotovo',
  lt: 'ir yra į iš su ne kad tai aš tu ar jau bet buvo už kaip dabar visiems viskas langas laiškas siųsti išsiųsti pirkti atlikta', lv: 'ir un uz ar no par ka nav tas es tu vai jau bet bija kā tagad visiem viss logs vēstule sūtīt nosūtīt pirkt gatavs', et: 'ja on ei see et ma sa kas või ning aga oli kui nüüd juba kõik kõigile aken kiri saata saadetud osta valmis',
};
for (const l of Object.keys(COMMON)) COMMON[l] = new Set(COMMON[l].split(' '));
/** Letters that say more than one small word does. */
const LETTERS = [[/[ľĺŕ]/i, ['sk', 'sk']], [/[ėųį]/i, ['lt', 'lt']], [/[āēīģķļņ]/i, ['lv', 'lv']], [/õ/i, ['et']], [/ć/i, ['hr']], [/[łąęśżźć]/i, ['pl']], [/[řěů]/i, ['cs']], [/[őű]/i, ['hu']], [/[șțţ]/i, ['ro']], [/[ığş]/, ['tr']], [/[¿¡ñ]/i, ['es']], [/[ãõ]/i, ['pt']], [/ß/, ['de']], [/[øæ]/i, ['da', 'no']], [/å/i, ['sv', 'da', 'no']], [/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹơưđ]/i, ['vi', 'vi', 'vi']]];
/** Short texts are a guess: `other` wins a tie. */
function langOf(text, other = 'en') {
  const t = String(text || '').normalize('NFC'); for (const [re, l] of SCRIPT) if (count(t, re) > t.length / 6) return typeof l === 'function' ? l(t) : l;
  const words = t.toLowerCase().match(/\p{L}+/gu) || []; const more = LETTERS.flatMap(([re, l]) => (re.test(t) ? l : [])); let best = other; let most = 0;
  for (const l of [other, ...Object.keys(COMMON)]) { const set = COMMON[l]; const n = (set ? words.filter((w) => set.has(w)).length : 0) + more.filter((x) => x === l).length; if (n > most) { most = n; best = l; } }
  return best;
}
/** The user wants a text shorter than it is: in the languages that have a plain word for it. A miss costs nothing, the AI still knows it. */
const SHORTER = new RegExp([String.raw`(?<!\p{L})(?:shorter|shorten|more concise|kürzer|kürze|kürzen|(?:plus|más|mais|più|mai|més) (?:court|cort|breve?|curt|concis)\p{L}*|raccourci\p{L}*|acort\p{L}*|acorci\p{L}*|abrevi\p{L}*|encurt\p{L}*|accorci\p{L}*|korter|inkorten|kortare|korta ner|kortere|forkort\p{L}*|lyhyemp\p{L}*|lyhenn\p{L}*|krótsz\p{L}*|skróć|kratší\p{L}*|zkrať|skráť|rövidebb\p{L}*|rövidíts\p{L}*|scurteaz\p{L}*|короче|покороче|сократи\p{L}*|коротш\p{L}*|скороти\p{L}*|по-крат\p{L}*|kraće|krać\p{L}*|συντομ\p{L}*|daha kısa|kısalt\p{L}*|lebih pendek|lebih singkat|persingkat|ngắn (?:hơn|lại|gọn)|rút ngắn)(?!\p{L})`,
  'छोटा कर|छोटी कर|और छोट|संक्षिप्त', 'ছোট কর|আরও ছোট|আরো ছোট|সংক্ষিপ্ত|সংক্ষেপ', 'குறுக்|சுருக்', 'مختصر|أقصر|اقصر|اختصر|کوتاه‌?تر|مختصر کر', 'קצר יותר|יותר קצר|תקצר|לקצר', '短一点|短一點|短点|短些|更短|缩短|縮短|精简|精簡|簡短|简短', '短く|もっと短|短め', '짧게|더 짧|줄여', 'สั้นลง|สั้นกว่า|สั้นๆ'].join('|'), 'iu');
const wantsShorter = (words) => SHORTER.test(String(words || ''));

/** How many words of a text are small everyday words of this language, or have letters that only it has. */
const known = (text, lang) => { const t = String(text || '').normalize('NFC'); const set = COMMON[lang]; return (set ? (t.toLowerCase().match(/\p{L}+/gu) || []).filter((w) => set.has(w)).length : 0) + LETTERS.filter(([re, l]) => l.includes(lang) && re.test(t)).length; };
/** Languages so near to each other that a short sentence of the one is taken for the other. */
const KIN = ['it pt es ca gl ro', 'da nb no sv', 'cs sk pl', 'hr sl sr bs', 'id ms', 'ru uk bg mk', 'nl de af', 'ar fa ur', 'fi et'].map((x) => x.split(' ')); const kin = (a, b) => a !== b && KIN.some((l) => l.includes(a) && l.includes(b));
module.exports = { langOf, wantsShorter, known, kin };
};
MADE["keeps"] = function (module, exports, require) {
'use strict';
/**
 * Does the user's own order keep its text back? "Draft a post", "do not send it yet", "let me see it first", "I'll post it myself".
 * The order is read part by part, and a part counts only from its first word on, as what it is: an order, or a word of the user about this text. So nothing that is to be written, and nothing that somebody else is told
 * to do, can keep a text back ("tell Ben not to send it yet", "text Ana I need a draft"). What is not clear is none: then the AI decides, which understands it.
 */
const NOUN = '(?:posts?|tweets?|threads?|(?:e-?)?mails?|messages?|repl(?:y|ies)|answers?|responses?|comments?|letters?|texts?|notes?|captions?|stor(?:y|ies)|invitations?|applications?|forms?|drafts?|reviews?|articles?)';
const IT = `(?:it|this|that|them|these|those|one|anything|everything|any of (?:it|them)|(?:the|my|your|this|that)\\s+(?:\\p{L}+\\s+)?${NOUN})(?!\\p{L})`; const LET = '(?:send|post|publish|submit|tweet|share|release|upload)'; const LETS = `(?:sending|posting|publishing|submitting|tweeting|sharing)`;
const PRESS = `(?:hit|press|click|tap)(?:ing)?\\s+(?:on\\s+)?(?:the\\s+)?(?:${LET}|return|enter|button)(?:\\s+(?:button|key))?`; const SEE = '(?:see|read|check|review|approve|proofread|edit|look(?:\\s+(?:at|over|through))?|(?:have|take)\\s+a\\s+look(?:\\s+at)?|go\\s+(?:over|through)|ok|okay)';
const re = (s) => new RegExp(s, 'iu'); const not = '(?:(?:you\\s+)?(?:do\\s+not|don[\'’]?t)(?:\\s+(?:need|have)\\s+to)?|(?:under|in)\\s+no\\s+(?:circumstances|case)|on\\s+no\\s+account|never|not(?:\\s+(?:to|for))?|no(?:\\s+need\\s+(?:to|for))?|without|you\\s+(?:must|should|may|can)(?:\\s*not|n[\'’]t))'; const soft = '(?:\\s+(?:actually|really|just|ever|even|yet|off|out|now|already|today|tonight|anywhere|either|please|though|at all|for now|right now|right away|for the moment|for me|yourself|to any(?:one|body)))*';
const LATER = '(?:until|till|before|unless|once|when|after|as soon as|if|only)'; const first = `(?:first|before\\s+(?:you|it|anything|${LETS}))(?!\\p{L})`;

/** What is said before an order begins: "ok, now", "can you please", "I want you to". */
const LEAD = re(`^(?:${['please', 'now', 'then', 'just', 'also', 'so', 'ok', 'okay', 'yes', `no(?!\\s+(?:${LETS}|need|one|more))`, 'wait(?!\\s+(?:until|till|for|here|there|before|with))', 'hey', 'well', 'but', 'and', 'or', 'actually', 'finally', 'first', 'only', 'quickly', 'kindly', 'maybe', 'perhaps', 'directly', 'immediately', 'simply', 'go ahead and', 'go and', 'feel free to', 'remember to', 'do remember to', 'be sure to', 'make sure to', '(?:can|could|would|will) you', 'you (?:can|may|should|could)', 'i(?:[\'’]d| would)? (?:want|need|like) you to', 'help me(?: to)?', 'let[\'’]?s'].join('|')})(?!\\p{L})[\\s"“]*`);
const ON = re(`^(?:on|in|at|with|using|use|open|go to|from)\\s+(?:[^\\s]+\\s+){1,4}?(?:to\\s+)?(?=draft\\s)`);
/** Behind this stands what is to be written, or what somebody else shall do. */
const SAYS = /(?<!\p{L})(?:that|whether|if|because|saying|says?|reading|reads|not to|(?:i|we|he|she|they|you)(?=['’\s]))(?!\p{L})/iu; const TELLS = /^(?:tell|ask|text|message|mail|e-?mail|remind|invite|let|warn|advise|inform|get)\s+(?!me(?!\p{L}))(?:[^\s]+\s+){1,4}?(?=to\s)/iu;
/** "Tell Ben …", "answer Ana": somebody is written to, and not the one whom a draft in the same order is for ("tell her that …"). */
const OTHER = /^(?:(?:tell|text|message|mail|e-?mail|answer|inform|invite|thank|dm|let|ask)\s+|(?:reply|respond|write|send (?:an?|the) \p{L}+)\s+to\s+|(?:send|write)\s+(?=\p{Lu}))(?!(?:me|us|him|her|them|it|that|this|what|how|about|in|on|with|as|again|all of it|(?:my|the|a|one) (?:\p{L}+ )?questions?|when|who|where|why|which)(?!\p{L}))/u;
const MAKES = '^(?:write|make|prepare|create|compose|type|do|give|put together|come up with|start|begin|get|have|(?:i|we) (?:need|want))(?:\\s+(?!(?:on|from|about|under|with|to|for|in)(?!\\p{L}))[^\\s]+){0,4}?\\s+drafts?'; const AS = `(?=$|\\s+(?:of|for|about|on|to|in|with|and|by|first|please|ready|${NOUN})(?!\\p{L}))`;

/** "It was not sent", "nothing was posted": what happened, and no ban, where it ends there ("it is not sent until I say so" is one). */
const FACT = `(?:${IT}|nothing)(?:(?:['’]s|\\s+(?:is|was|has|are|were|have|did|got))(?:\\s+(?:still|just|yet|even|actually|really))*(?:\\s+not|n['’]t)?|\\s+(?:still\\s+)?(?:isn|wasn|hasn|aren|weren|haven|didn)['’]t)(?:\\s+(?:yet|been|even|really|actually|got|get|go|gone))*\\s+(?:out|sent|posted|published|submitted|shared)(?!\\p{L})(?:\\s+(?:yet|either|still|at\\s+all|again|so\\s+far))*(?:\\s+(?:please\\s+)?(?:try|send|post|submit|do)(?:\\s+(?:it|this|that))?\\s+again)?\\s*$`;
/** Each of these is looked for from the first word of a part. `kind`: 'draft' it is to be one; 'first' it waits for the user; 'mine' they let it out themselves, or nobody does. `says`: a statement, which can be a part of what is written as well. */
const KEEPS = [
  { kind: 'draft', soft: true, re: re(`^draft(?!\\p{L})(?=\\s)(?!\\s+(?:is|was|are|law|laws|bill|beer|from|picks?|day|number|folder)(?!\\p{L}))|${MAKES}${AS}`) },
  { kind: 'draft', says: true, re: re(`^(?:(?:it|this|that)(?:['’]s|\\s+is)\\s+)?(?:just|only|still|merely)?\\s*(?:as\\s+)?an?\\s+(?:\\p{L}+\\s+)?draft(?:\\s+(?:for now|please|anyway))?$`) }, { kind: 'draft', re: re(`^(?:leave|keep|save|store|put|write|make|type|prepare|create|compose)\\s.*(?:as\\s+(?:an?\\s+|my\\s+)?(?:\\p{L}+\\s+)?|(?:in|to|into)\\s+(?:my\\s+|the\\s+)?)drafts?(?:\\s+folder)?(?:\\s+(?:for now|until|till)(?!\\p{L}).*)?$`) },
  { kind: 'draft', re: re(`^(?:leave|keep|hold|save)\\s+(?:${IT}\\s*)?(?:for now\\s+)?(?:open|unsent|unposted|unpublished|back|there|for me|until|till)(?!\\p{L})|^hold\\s+(?:${IT}\\s*)?off(?!\\p{L})|^(?:wait|stop)\\s+(?:here|there|for\\s+(?:me\\s+to|my\\s+(?:\\p{L}+\\s+)?(?:ok|okay|go|go-ahead|yes|word|say|approval|signal|sign|nod|confirmation|permission|answer|reply|check|review|feedback))|(?:until|till)\\s+(?:i|we)|before\\s+(?:you\\s+)?(?:${LETS}|${LET})|with\\s+${LETS})(?!\\p{L})`) },
  { kind: 'first', re: re(`^(?:let\\s+me\\s+${SEE}(?:\\s+${IT})?(?:\\s+over)?|show\\s+(?:me(?:\\s+${IT})?|${IT}(?:\\s+to\\s+me)?)|(?:ask|check\\s+with|tell|call|ping)\\s+me(?!\\s+before\\s+you\\s+(?!(?:${LET}|do|press|hit|click|go\\s+(?:on|ahead)|continue)(?!\\p{L}))))\\s+${first}|^ask\\s+me\\s+(?:whether|if)\\s+(?:(?:you|it)\\s+(?:should|may|can|shall|could|is|goes)|to)(?!\\p{L})`) },
  { kind: 'first', says: true, re: re(`^(?:i|we)(?:['’](?:d\\s+like\\s+to|ll)|\\s+(?:want\\s+to|wanna|would\\s+like\\s+to|need\\s+to|have\\s+to|must|will|should))\\s+${SEE}(?:\\s+${IT})?(?:\\s+over)?\\s+${first}`) }, { kind: 'first', re: re(`^${LET}\\s+${IT}\\s+(?:only\\s+)?(?:once|when|after|if|as soon as)\\s+(?:i|we)(?!\\p{L})`) },
  { kind: 'mine', says: true, re: re(`^(?:i|we)(?:['’](?:ll|d\\s+like\\s+to|m\\s+going\\s+to)|\\s+(?:will|want\\s+to|would\\s+like\\s+to|would\\s+rather|can|am\\s+going\\s+to))\\s+(?:then\\s+)?(?:(?:${LET}|finish)\\s+(?:${IT}|off)|${PRESS}|do\\s+(?:${IT}|the\\s+(?:rest|${LETS})))(?:\\s+(?:off|out))?(?:\\s+(?:my|our)sel(?:f|ves)|\\s+by\\s+hand|\\s+on\\s+my\\s+own|\\s+later|\\s+tomorrow|\\s+tonight|\\s+then|\\s+from\\s+there)*$`) },
  { kind: 'first', says: true, re: re(`^(?:i|we)[\\s'’].*\\sbefore\\s+(?:(?:it|they)(?:['’]s)?\\s+(?:go(?:es)?\\s+(?:out|live|online|up)|(?:is|are|gets?)\\s+(?:sent|posted|published|submitted|shared|out))(?!\\p{L})|you\\s+${LET}|${LETS})`) },
  { kind: 'mine', re: re(`^let\\s+me\\s+${LET}(?!\\p{L})|^leave\\s+(?:the\\s+)?${LETS}\\s+(?:of\\s+it\\s+)?(?:to|for)\\s+me(?!\\p{L})|^never\\s+mind\\s+${LETS}`) },
  { kind: 'not', re: re(`^${not}${soft}\\s+(?:to\\s+)?(?:${PRESS}|(?:${LET}|${LETS})(?:\\s+or\\s+(?:${LET}|${LETS}))?(?:\\s+${IT})?)${soft}(?:$|\\s+(?:${LATER}|because|so|as|under|in\\s+any|without)(?!\\p{L}))`) },
  { kind: 'not', says: true, re: re(`^(?!${FACT})(?:${IT}|nothing)(?:['’]s)?\\s.*?(?:(?<=^nothing.*)|not\\s+.*?|n['’]t\\s+.*?)(?:go(?:es|ing)?\\s+out|(?:sent|posted|published|submitted|shared))(?!\\p{L})`) },
];
/** "Without posting it", at the end of an order. */
const WITHOUT = re(`\\swithout\\s+(?:${LETS}|${PRESS})(?:\\s+${IT})?$`);
/** Nobody wants to be asked, and "do not forget to send it" is an order to send. */
const FREE = re(`^(?:(?:do\\s+not|don[\'’]?t|never)\\s+(?:forget|hesitate|fail)\\s+to\\s+(?:\\p{L}+\\s+)?|(?:(?:you|there)\\s+)?(?:do\\s+not|don[\'’]?t|needn[\'’]?t|need\\s+not|no|(?:there)?[\'’]?s\\s+no|is\\s+no)\\s+(?:(?:have|need)\\s+to\\s+|need\\s+(?:to|for)\\s+)?(?:ask|check|wait|show|bother|let\\s+me)(?!\\p{L}))`);
const GOES = re(`^(?:(?:send|post|publish|submit|tweet|share|release|upload|forward|deliver)(?!\\p{L})|(?:mail|e-?mail|text|message|dm)\\s+${IT}|${PRESS}|(?:put|get|ship|shoot|fire|push|throw)\\s+${IT}\\s+(?:up|out|online|live|off|over|on\\s+(?:(?:my|our|the)\\s+)?(?:\\p{L}+\\s+)?(?:page|wall|feed|profile|timeline|website|site|blog|channel|facebook|x|linkedin|instagram|reddit|threads))(?!\\p{L})|(?:go|make\\s+it)\\s+live(?!\\p{L})|off\\s+(?:it|they)\\s+go(?:es)?(?!\\p{L})|(?:off|out)\\s+with\\s+it(?!\\p{L})|ship\\s+it(?!\\p{L}))`); const THIS = re(`^\\p{L}+(?:\\s+(?:off|out))?(?:$|\\s+(?:${IT}|(?:an?|the|my|your)\\s+(?:[^\\s]+\\s+){0,2}draft|now|right|straight|today|tonight|on|at|to|in)(?!\\p{L}))`);
const WRITES = /^(?:write|draft|reply|answer|respond|tell|say|comment|compose|type|prepare|make|create|fill|text|message|mail|e-?mail)(?!\p{L})/iu; const verb = (p) => (/(?:send|post|publish|submit|tweet|shar)/i.exec(p) || [''])[0].toLowerCase(); const ENDS = /[.!?;\n。！？؟।]/;

/** What stands before "and send it". 'stays': the user looks at the text or finishes it, and sends it themselves ("I'll read it"). 'doubt': they will do something else ("I'll show it to my wife", "we will arrive at ten"). '': a statement ("I'm ill"), or a wish that something is written ("I want to fill in this form"): an order. */
const I_DO = "^(?:i|we)(?:['’](?:ll|d\\s+(?:like\\s+to|rather)|(?:m|re)\\s+going\\s+to)|\\s+(?:will|can|want\\s+to|wanna|would\\s+(?:like\\s+to|rather)|need\\s+to|have\\s+to|must|should|(?:am|are)\\s+going\\s+to))\\s+(?:(?:just|quickly|first|then|also|only|maybe|probably|still|now)\\s+)*";
const LOOKS_ON = re(`${I_DO}(?:${SEE}|finish|change|correct|fix|add|attach|sign|complete|polish|do)(?!\\p{L})`); const WISH = re("^(?:i|we)(?:['’]d\\s+like\\s+to|\\s+(?:want\\s+to|wanna|need\\s+to|have\\s+to|would\\s+like\\s+to|must|should))\\s+(?:(?:just|quickly|also|now)\\s+)*(?:write|type|compose|make|create|draft|prepare|fill|send|post|publish|submit|share|reply|answer|respond|comment|leave|put|tell|text|message|mail|e-?mail)(?!\\p{L})");
const WILL = re(`${I_DO}\\p{L}|^(?:i|we)\\s+(?!(?:have|had|already)\\s)(?:\\p{L}+\\s+)?${SEE}\\s+${IT}`); /** "I want to finish this mail": by themselves, or is it the order? Asked. "I'll finish it" is theirs. */ const WANTS_DONE = re("^(?:i|we)(?:['’]d\\s+like\\s+to|\\s+(?:want\\s+to|wanna|need\\s+to|have\\s+to|would\\s+like\\s+to|must|should))\\s+(?:(?:just|quickly|also|now)\\s+)*(?:finish|complete|do)(?!\\p{L})");
const mineToo = (p) => (WISH.test(p) ? '' : WANTS_DONE.test(p) ? 'doubt' : LOOKS_ON.test(p) ? 'stays' : WILL.test(p) ? 'doubt' : '');
/** The parts of what was said: { text, by: the word or sign before it, sentence }. */
function parts(said) {
  const r = []; let by = ''; let sentence = 0; const all = said.split(/([.!?;\n]+(?=\s|$)|[,()–—]+|:(?!\d|\/\/)|\s-\s|(?<![\p{L}\p{M}])(?:and|but|then)(?![\p{L}\p{M}]))/iu);
  for (let i = 0; i < all.length; i++) { if (i % 2) { const s = all[i].trim().toLowerCase(); if (ENDS.test(s)) { sentence++; by = '.'; } else if (by !== '.' || s !== ',') by = s === 'and' && by === ',' ? 'and' : by === '.' || (by === 'but' && s === ',') ? by : s; if (s === 'then') by = by === '.' ? '. then' : 'then'; continue; } const text = all[i].replace(/\s+/g, ' ').trim(); if (/[\p{L}\p{N}]/u.test(text)) { r.push({ text, by, sentence }); by = ''; } }
  return r;
}
const bare = (t) => { let p = t; for (let i = 0; i < 6; i++) { const q = p.replace(LEAD, ''); if (q === p || !q) break; p = q; } return p.replace(ON, ''); };

/** A label behind which an order stands, and not the text: "Important: …". */
const NOTES = /(?<!\p{L})(?:important|note|nb|n\.b|ps|btw|attention|careful|one thing|remember|but|draft)\s*$/iu;
/** One thing that the user has said → { is: 'stays', 'goes' or '' (it says nothing of it, or both), kind }. `seen`: what speaks of it in other languages, [{ at, out, kind }]. */
function read(said) {
  let is = ''; let kind = ''; let did = ''; let wrote = 0; let other = false; let mixed = false; let last = -1; let told = -1; let quoted = -1; let drafts = false; let unsure = false; const all = parts(said);
  const keep = (k, soft1, s) => { if (soft1) { if (is) return; if (other) { mixed = true; return; } } is = 'stays'; kind = k; last = s; if (k === 'draft') drafts = true; };
  all.forEach(({ text, by, sentence }, i) => {
    const own = by === 'but' || sentence !== told; if (by === ':' && (wrote === sentence + 1 || (i && !NOTES.test(all[i - 1].text)))) { quoted = sentence; return; } if (quoted === sentence && by !== 'but') return; // behind a colon stand the words themselves
    const p = bare(text); const at = [SAYS, TELLS].map((x) => { const m = x.exec(p); return m && (x === TELLS || m.index > 4) ? (x === TELLS ? m[0].length : m.index) : Infinity; }); const cut = Math.min(...at); const order = (cut === Infinity ? p : p.slice(0, cut)).trim();
    if (FREE.test(p)) { const g = /(?:forget|hesitate|fail)/i.test(p); if (is !== 'stays' || kind === 'draft') { if (g) { is = 'goes'; did = verb(p); last = sentence; } else if (!is) is = 'goes'; } return; }
    for (const k of KEEPS) {
      const t = k.soft ? order : k.says ? text.replace(/^(?:and|but|so|well|ok|okay|no|wait)\s+/i, '') : p; if ((k.says && !own && told === sentence) || !(k.re.test(t) || (k.says && k.re.test(p)))) continue;
      if (k.kind === 'not') { const later = new RegExp(`(?<!\\p{L})(?:yet|now|${LATER})(?!\\p{L})`, 'iu').test(p); if (is === 'goes' && !later && verb(p) && did !== verb(p)) return; keep(later ? 'first' : 'mine', false, sentence); return; }
      if (k.kind === 'first' && !wrote && all.slice(i + 1).some((x) => WRITES.test(bare(x.text)))) return; // "show me her mail first, then write …"
      keep(k.kind, k.soft, sentence); if (k.soft) { wrote = sentence + 1; if (cut !== Infinity) told = sentence; } return;
    }
    if (WITHOUT.test(order)) { keep('mine', false, sentence); return; }
    const too = GOES.test(p) && /^(?:and|then)$/.test(by) && i && all[i - 1].sentence === sentence ? mineToo(bare(all[i - 1].text)) : ''; if (too === 'doubt') unsure = true;
    if (GOES.test(p) && (/(?<!\p{L})(?:(?:my|our)sel(?:f|ves)|by hand|on my own)(?!\p{L})/iu.test(p) || too === 'stays')) { if (own) keep('mine', false, sentence); return; } // "I'll read it and send it"
    if (GOES.test(p)) { const it = THIS.test(p); if (is === 'stays' && kind === 'first' && (last === sentence || /then/.test(by))) return; if (is === 'stays' && !it) { mixed = true; return; } is = 'goes'; kind = ''; did = verb(p); last = sentence; if (!it) { wrote = sentence + 1; other = true; if (cut !== Infinity) told = sentence; } return; }
    if (OTHER.test(p[0].toLowerCase() + p.slice(1))) { if (is === 'stays') mixed = true; other = true; wrote = sentence + 1; } if (WRITES.test(p)) wrote = sentence + 1; if (cut !== Infinity && (WRITES.test(p) || TELLS.test(p))) told = sentence;
  });
  return mixed && is === 'stays' ? { is: '', kind: '', drafts } : { is, kind: is === 'stays' ? kind : '', drafts, unsure };
}
/** Does this order want something to go out, or to be written to somebody? Then "it is sent" in the answer is about this job, and not about the world. */
const GOING = '(?:posts?|tweets?|threads?|(?:e-?)?mails?|messages?|repl(?:y|ies)|answers?|comments?|invitations?|applications?|forms?|reviews?|dms?)'; const ASKED = '(?!\\s+(?:me|this|(?:my|this|the|a|one)\\s+(?:\\p{L}+\\s+)?questions?|in\\s+(?:one|two|three|a|short|few)\\s+(?:\\p{L}+\\s+)?(?:sentences?|words?|lines?)|when|what|who|where|why|how|which)(?!\\p{L}))'; /* "answer my question": that is for the user themselves */ const SENDS = re(`^(?:write(?!\\s+down(?!\\p{L}))|make|create|compose|draft|type|leave|fill|prepare|put)\\s+(?:[^\\s]+\\s+){0,4}?${GOING}(?!\\p{L})|^(?:reply|respond|comment|rsvp|answer)(?!\\p{L})${ASKED}`);
function wants(said) { let quoted = -1; let wrote = 0; return parts(said).some(({ text, by, sentence }) => { if (by === ':' && wrote !== sentence + 1) quoted = sentence; if (quoted === sentence) return false; const p = bare(text); wrote = sentence + 1; return GOES.test(p) || SENDS.test(p) || OTHER.test(p[0].toLowerCase() + p.slice(1)); }); }
/** Is it only said that nothing has gone out, and nothing wanted? */
const ONLY_FACT = re(`^(?:(?:no|but|oh|hey|well|so|ok|okay)(?!\\p{L})\\s*)*${FACT}`); const remark = (said) => { const all = parts(said).filter((p) => !/^(?:no|but|oh|hey|well|so|ok|okay)$/i.test(p.text)); return all.length > 0 && all.every((p) => ONLY_FACT.test(p.text)); };
module.exports = { read, wants, remark };
};
MADE["changes"] = function (module, exports, require) {
'use strict';
/**
 * Do these words ask for a change in a text that is there: something added, taken out, corrected, said in another way? Such an order is no yes to sending the text as it stands. "Nothing to change" and "don't change a thing" ask for none.
 */
const L = '(?<![\\p{L}\\p{M}])'; const R = '(?![\\p{L}\\p{M}])'; const re = (...x) => new RegExp(x.join('|').normalize('NFC'), 'iu');
/** In English the same word is often a noun: "the change", "a nice edit". */
const VERB = String.raw`(?<!(?:^|[^\p{L}])(?:the|a|an|your|my|his|her|their|this|that|some|any|nice|good|great|last|every|each)\s)`;
const ASKS = re(
  String.raw`${L}${VERB}(?:add|append|insert|include|mention|change|replace|rewrite|rephrase|reword|shorten|lengthen|correct|fix|remove|delete|drop|swap|edit|tweak|revise|translate|cut|trim|expand|put in|take out|leave out)${R}`,
  String.raw`${L}(?:make|keep) (?:it|this|that|them|the \p{L}+) (?:sound |a (?:bit|little|lot) |much |even |way )*(?:\p{L}{2,}er|more|less|sound\p{L}*|funny|formal|casual|friendly|polite|short|simple)${R}`, String.raw`${L}(?:a (?:bit|little|lot)|much|way) (?:\p{L}{2,}er|more|less)${R}`, String.raw`^\W*(?:please\s+)?(?:shorter|longer|simpler|friendlier|funnier|warmer|clearer|(?:more|less) (?!than|and)\p{L}+)${R}`,
  String.raw`${L}(?:should|must|has to|needs to|ought to) (?:say|read|sound|mention|have|start|end)${R}`, String.raw`${L}instead(?: of)?${R}`, String.raw`${L}too (?:long|short|formal|casual|stiff|loud|boring|much|many|polite|wordy)${R}`, String.raw`${L}(?:typos?|misspelled|spelled wrong)${R}`,
  String.raw`${L}(?:füg\p{L}*|hinzu\p{L}*|ergänz\p{L}*|(?:ver)?änder\p{L}*|ersetz\p{L}*|kürz\p{L}*|verlänger\p{L}*|korrigier\p{L}*|berichtig\p{L}*|lösch\p{L}*|streich\p{L}*|tausch\p{L}*|übersetz\p{L}*|erwähn\p{L}*|formulier\p{L}*|verbesser\p{L}*|statt|anstatt|stattdessen)${R}`, String.raw`${L}mach\p{L}*\s+(?:\p{L}+\s+){0,3}?(?!weiter|immer|wieder|sicher|super|unter|über|lieber|aber|oder)\p{L}{3,}er${R}`, String.raw`${L}schreib\p{L}*\s.*(?:dazu|noch|um|anders|rein)${R}`,
  String.raw`${L}(?:ajout\p{L}*|chang(?:er|ez)|modifi\p{L}*|remplac\p{L}*|raccourci\p{L}*|rallong\p{L}*|corrig\p{L}*|enl[eè]v\p{L}*|supprim\p{L}*|retire\p{L}*|tradui\p{L}*|mentionn\p{L}*|reformul\p{L}*|au lieu de|à la place|plus (?:court|long)\p{L}*)${R}`,
  String.raw`${L}(?:añad\p{L}*|agr[eé]g\p{L}*|c[aá]mbi\p{L}*|modific\p{L}*|modifíc\p{L}*|reempla[zc]\p{L}*|sustitu\p{L}*|acort\p{L}*|ac[oó]rt\p{L}*|alarg\p{L}*|corr[ií][gj]\p{L}*|quit(?:a|ar|e)\p{L}*|elimin\p{L}*|borr(?:a|ar|e)\p{L}*|trad[uú][czj]\p{L}*|menci[oó]n\p{L}*|en vez de|en lugar de|más (?:corto|larg[oa]|corta))${R}`,
  String.raw`${L}(?:adicion\p{L}*|acrescent\p{L}*|mud(?:a|ar|e)|tro(?:ca|car|que)|substitu\p{L}*|encurt\p{L}*|alongu?\p{L}*|corrij\p{L}*|tir(?:a|ar|e)|remov\p{L}*|em vez de|mais (?:curto|longo|curta|longa))${R}`,
  String.raw`${L}(?:aggiung\p{L}*|cambi(?:a|are|al[oa])|sostitu\p{L}*|accorci\p{L}*|allung\p{L}*|corregg\p{L}*|togli\p{L}*|menzion\p{L}*|invece di|più (?:cort[oa]|brev[ei]|lung[oa]))${R}`,
  String.raw`${L}(?:voeg|toevoeg\p{L}*|verander\p{L}*|wijzig\p{L}*|vervang\p{L}*|verkort\p{L}*|inkort\p{L}*|corrigeer\p{L}*|verbeter\p{L}*|schrap\p{L}*|vertaal\p{L}*|in plaats van|korter|langer)${R}`,
  String.raw`${L}(?:doda(?:j|ć|jcie)|dopis\p{L}*|zmie[nń]\p{L}*|zamie[nń]\p{L}*|skró[cć]\p{L}*|wydłuż\p{L}*|popraw\p{L}*|usu[nń]\p{L}*|przetłumacz\p{L}*|wspomn\p{L}*|zamiast|krótsz\p{L}*|dłuższ\p{L}*)${R}`,
  String.raw`${L}(?:добав\p{L}*|допиш\p{L}*|измени\p{L}*|поменя\p{L}*|замени\p{L}*|сократи\p{L}*|укороти\p{L}*|удлини\p{L}*|исправ\p{L}*|убери\p{L}*|удали\p{L}*|переведи\p{L}*|упомян\p{L}*|вместо|короче|длиннее|дода(?:й|ти|йте)|зміни\p{L}*|заміни\p{L}*|скороти\p{L}*|виправ\p{L}*|прибери\p{L}*|видали\p{L}*|переклад\p{L}*|замість|коротше|довше)${R}`,
  String.raw`${L}(?:ekle\p{L}*|değiştir\p{L}*|kısalt\p{L}*|uzat\p{L}*|düzelt\p{L}*|çıkar\p{L}*|çevir\p{L}*|yerine|lägg till|tilføj\p{L}*|legg til|ändra|ændr\p{L}*|endre|byt ut|korta|forkort\p{L}*|rätta|tambah\p{L}*|ubah\p{L}*|ganti\p{L}*|perpendek\p{L}*|perbaiki\p{L}*|hapus\p{L}*|thêm|sửa|đổi|rút ngắn|xóa|xoá|lisää|muuta|lyhennä|korjaa|přidej|změň|zkrať|oprav|adaugă|schimbă|scurtează|corectează|ongeza|badilisha|πρόσθεσε|άλλαξε|διόρθωσε)${R}`,
  String.raw`जोड़|जोड़|बदल|छोटा कर|छोटा बना|लंबा कर|हटा|सुधार|की जगह|যোগ কর|বদল|পাল্ট|ছোট কর|বড় কর|বড় কর|ঠিক করে|সংশোধন|সরিয়ে|সরিয়ে|মুছে|জুড়ে|জুড়ে|বদলে|أضف|اضف|أضيف|غيّر|غيري|بدّل|استبدل|اختصر|صحح|صحّح|احذف|ترجم|بدلا من|بدلاً من|شامل کر|بدل دو|بدل دیں|مختصر کر|درست کر|ہٹا|اضافه کن|تغییر بده|کوتاه`,
  '加上|加入|加一|添加|改成|改短|改长|改為|改为|改一|修改|换成|換成|缩短|縮短|删掉|刪掉|去掉|翻译|翻譯|短一点|短一點|追加|加え|足し|変え|直し|短く|長く|消し|書き足|修正|추가|바꿔|바꾸|고쳐|줄여|짧게|길게|지워|빼\\s?줘|넣어|เพิ่ม|แก้|เปลี่ยน|ลบ|הוסף|תוסיף|שנה|תשנה|קצר|תקן',
);
const NONE = re(String.raw`${L}(?:not?|nothing|never|none|without|cannot|\p{L}+n['’]t|nicht|nichts|ohne|nie|kein\p{L}*|ne|n['’]\p{L}+|pas|rien|sans|sin|nada|não|nem|sem|non|niente|nulla|senza|niet|niets|geen|zonder|nie|nic|bez|не|ничего|нічого|без|değil|hiçbir|inte|inget|ikke|intet|ingenting|jangan|tidak|đừng|không|नहीं|मत|না|নয়|নয়|কিছু|لا|ما في|نہیں|کچھ)${R}`, '不|别|別|没|沒|ない|なし|지\\s?마|말고|없');
/** What is not to stand there has to come out of it: "don't mention the price". */
const OUT = re(String.raw`${L}(?:do not|don['’]t) (?:mention|say|use|call|name|write|include)${R}`);
const changes = (words) => String(words || '').normalize('NFC').split(/[.;:!?\n,。；：！？，、।؟–—]+|(?<!\p{L})(?:and|but|und|aber|et|mais|y|pero|e|mas|ma|en|maar|i|ale|и|но|а|і|але|ve|ama|or)(?!\p{L})/iu).some((p) => (ASKS.test(p) && !NONE.test(p)) || OUT.test(p));
/** A change that leaves the words as they are: a picture, a file, who may see it. */
const BESIDE = re(String.raw`${L}(?:photos?|pictures?|pics?|images?|screenshots?|videos?|gifs?|stickers?|files?|attachments?|documents?|pdfs?|polls?|audience|visibility|privacy|font|colou?r|background|account|fotos?|bild(?:er)?|datei(?:en)?|anhang|anhänge|umfrage|photos?|fichiers?|pièces? jointes?|im[aá]gen(?:es)?|archivos?|arquivos?|imagens?|immagin[ei]|allegat[oi]|afbeelding(?:en)?|bestand(?:en)?|zdjęci\p{L}*|plik\p{L}*|фот\p{L}*|картин\p{L}*|видео|відео|файл\p{L}*|fotoğraf\p{L}*|resim\p{L}*|dosya\p{L}*)${R}`, 'ছবি|ভিডিও|ফাইল|फोटो|फ़ोटो|तस्वीर|वीडियो|फ़ाइल|फाइल|صور|فيديو|ملف|تصویر|ویڈیو|写真|画像|動画|ファイル|照片|图片|圖片|视频|視頻|文件|附件|사진|영상|이미지|파일');
const beside = (words) => [].concat(words).some((w) => BESIDE.test(String(w || '').normalize('NFC')));
module.exports = { changes, beside };
};
MADE["doubt"] = function (module, exports, require) {
'use strict';
/**
 * Could an order mean that its text is not to go out yet? No list of words is ever complete, so there are three answers and not two: it plainly goes, it is plainly kept back (sending.js, keeps.js), or it is in DOUBT: some word of it
 * could mean holding back, and the rules cannot place it. Then the hands ask the AI once, with the user's own words, before the first press. So the lists here are wide on purpose: a word too many costs one question, and nothing else.
 * What is to be written is not looked at: behind a colon, in quotes, behind "that". Behind "text Ben …" and "reply …" stand the words themselves as well, and there only what speaks of sending or seeing this text counts.
 */
const L = '(?<![\\p{L}\\p{M}\\p{N}])'; const R = '(?![\\p{L}\\p{M}\\p{N}])'; const re = (s) => new RegExp(s.normalize('NFC'), 'iu'); const any = (...x) => `${L}(?:${x.join('|')})${R}`;
const QUOTED = /[“„«"「『][^“”„«»"「」『』]*[”“»"」』]|(?<!\p{L})‘[^‘]*?’(?!\p{L})/gu;
/** Every word that could hold a text back, in the part of an order that speaks to the app. */
const WIDE = re([any(
  String.raw`sending|posting|publishing|submitting|sketch\p{L}*|outline|rough|suggest\p{L}*|propos\p{L}*|ideas?|not|\p{L}+n['’]t|dont|cannot|never|no|nothing|none|without|(?<!(?:(?<!\p{L})(?:the|his|her|my|your|our|their|this|that)|['’]s)\s+(?:\p{L}+\s+)?)drafts?|unsent|unposted|yet|waits?|waiting|hold|pause|stop|keep|leave(?!\s+(?:an?|my|the)\s+(?:\p{L}+\s+){0,2}(?:comment|message|review|reply|note|rating|feedback|answer)(?!\p{L}))|myself|ourselves|later|tomorrow|until|till|unless|before|beforehand|only|once|(?:first|1st)(?=\s*(?:$|[,.;!?)]|and|then|before|please|or|too|so))|check|(?<!(?<!\p{L})(?:an?|the|my|his|her)\s+(?:\p{L}+\s+)?)review|approv\p{L}*|proofread|read|see|look|show|ready|private|copy|save|close|ok(?:ay)? (?:before|first)|my (?:ok|okay|go|yes|word|turn)|(?:i|we)(?:['’](?:ll|d|m)| (?:will|would|can|could|want|need|must|have|should|may|might|only|just))|let me|lemme|for me|by me|so i|ask(?: me)?|tell me|myself`,
  String.raw`skizz\p{L}*|nicht|nichts|nie|ohne|kein\p{L}*|noch|erst|zuerst|vorher|bevor|davor|wart\p{L}*|(?<!(?<!\p{L})(?:de[mnr]|die|das|(?:mein|dein|sein|ihr|unser)\p{L}*)\s)entw[uü]rf\p{L}*|entwirf|entwerf\p{L}*|selbst|selber|später|zeig\p{L}*|lies|les\p{L}*|seh\p{L}*|(?:drüber|an)?schau\p{L}*|prüf\p{L}*|lass\p{L}*|offen|ich|wir`,
  String.raw`ne|n['’]\p{L}+|pas|jamais|rien|sans|encore|avant|d['’]abord|attend\p{L}*|brouillons?|moi|plus tard|montr\p{L}*|laiss\p{L}*|(?:re)?lire|relis\p{L}*|voir|vérifi\p{L}*|je|j['’]\p{L}+`,
  String.raw`nunca|nada|sin|todav[ií]a|a[uú]n|antes|primero|esper\p{L}*|borrador\p{L}*|yo|mism[oa]|después|luego|mu[eé]str\p{L}*|ense[ñn]\p{L}*|d[eé]ja\p{L}*|leer\p{L}*|ver(?:l[oa]s?)?|revis\p{L}*|quiero|não|nem|sem|ainda|primeiro|rascunhos?|eu|mesm[oa]|depois|mostr\p{L}*|deix\p{L}*|ler|quero|non|mai|niente|senza|ancora|prima|aspett\p{L}*|bozz[ae]|io|stess[oa]|dopo|famm\p{L}*|legger\p{L}*|veder\p{L}*|controll\p{L}*|voglio`,
  String.raw`niet|niets|nooit|zonder|nog|eerst|voordat|wacht\p{L}*|concept|zelf|laat|lezen|zien|ik|nie|nic|bez|jeszcze|najpierw|zanim|(?:po)?czekaj\p{L}*|szkic\p{L}*|sam|sama|później|pokaż\p{L}*|przeczyt\p{L}*|zobacz\p{L}*|sprawdz\p{L}*|chcę|не|ничего|без|ещ[её]|пока|сначала|сперва|перед|подожд\p{L}*|черновик\p{L}*|сам|сама|позже|потом|покаж\p{L}*|прочит\p{L}*|посмотр\p{L}*|провер\p{L}*|хочу|я|нічого|ще|поки|спочатку|зачекай\p{L}*|чернетк\p{L}*|пізніше|потім|перевір\p{L}*`,
  String.raw`gönderme\p{L}*|yayınlama\p{L}*|paylaşma\p{L}*|değil|henüz|önce|bekle\p{L}*|taslak\p{L}*|kendim|sonra|göster\p{L}*|oku\p{L}*|bak\p{L}*|inte|ikke|ikkje|ej|inget|utan|uden|uten|först|først|innan|før|vänta|vent|utkast|udkast|kladde|själv|selv|senare|senere|visa|vis|älä|ei|ennen|ensin|odota|luonnos|itse|myöhemmin|ne(?:pos|zve|ode|pub|sd[ií]l)\p{L}*|ještě|nejd[řr][íi]v|počkej|koncept|sám|později|nu|fără|întâi|așteaptă|ciornă|singur|încă|előbb|várj|piszkozat|magam|később|még|jangan|belum|dulu|tunggu|draf|sendiri|nanti|đừng|không|chưa|trước|đợi|chờ|nháp|tự|sau|usi\p{L}+|bado|kwanza|subiri|rasimu|mwenyewe|baadaye|huwag|muna|hintay\p{L}*|μην?|όχι|πρώτα|περίμενε|πρόχειρο|μόνος|μόνη|αργότερα|אל|לא|קודם|חכה|חכי|טיוטה|בעצמי|mat|nahi|nahin|pehle|abhi|ruko|khud|baad`,
  String.raw`لا|لم|لن|ليس|قبل|بعد|أولا|أولًا|أولاً|انتظر\p{L}*|مسودة|بنفسي|لاحقا|لاحقًا|أرني|دعني|نفرست|نه|اول|صبر|خودم|بعدا|مت|نہ|نہیں|پہلے|ابھی|خود|دکھا\p{L}*|رکو|न|मत|नहीं|पहले|अभी|रुक\p{L}*|ड्राफ्ट|ड्राफ़्ट|मसौदा|खुद|बाद|दिखा\p{M}*\p{L}*|देख\p{M}*\p{L}*|पढ़\p{M}*\p{L}*|না|নয়|নয়|নিও|আগে|এখন\p{M}*|এখনই|এখনো|অপেক্ষা|নিজে|নিজেই|পরে|আমি|আমাকে`), 'খসড়া|খসড়া|ড্রাফট|ড্রাফ্ট|দেখ|পড়|পড়', '不|别|別|先|等|草稿|自己|稍后|以后|看|检查|检视|ない|まだ|前に|待|下書き|自分|後で|見せ|確認|読|지\\s?마|말고|아직|먼저|전에|기다|초안|직접|나중|보여|확인|อย่า|ไม่|ก่อน|รอ|ร่าง|เอง'].join('|'));
const LET = '(?:send|post|publish|submit|tweet|share|release|upload)'; const LETS = '(?:sending|posting|publishing|submitting|tweeting|sharing|uploading)'; const DONE = '(?:sent|posted|published|submitted|shared|uploaded|live|online)'; const NOUN = '(?:posts?|tweets?|(?:e-?)?mails?|messages?|repl(?:y|ies)|answers?|comments?|letters?|texts?|forms?|drafts?|articles?|stor(?:y|ies))';
const IT = `(?:it|this|that|them|these|those|one|anything|any\\s+of\\s+it|(?:the|my|this|that)\\s+${NOUN})`; const LOOK = '(?:see|read|check|review|approve|proofread|edit|look(?:\\s+(?:at|over|through))?|(?:have|take)\\s+a\\s+look(?:\\s+at)?|go\\s+(?:over|through)|ok|okay)'; const AHEAD = `(?:first|before(?:hand)?(?=$|\\s+(?:you|it|this|${LETS}|anything|we|i)${R}))`;
const BAN = '(?:do\\s+not|don[\'’]?t|never|not|without|no|won[\'’]?t|(?:must|should|may|can)(?:n[\'’]t|\\s*not))'; const AFTER = `(?=$|\\s+(?:yet|now|just|right|out|off|until|till|before|unless|without|to\\s+(?:her|him|them|any(?:one|body))|on|by|automatically|today|tonight|for|myself|either|at\\s+all|because|so|please|and|or|then|first)${R})`;
/** What speaks of letting this text go, or of looking at it first. Each holds within one part of a sentence. */
const STRONG = [
  `${L}${BAN}\\s+(?:\\p{L}+\\s+){0,3}?(?:${LET}|${LETS}|(?:press|hit|click)(?:\\s+on)?(?:\\s+the)?\\s+${LET})(?:$|${AFTER}|\\s+${IT}(?:$|\\s+to\\s+\\p{L}+|${AFTER}))`, `${L}${BAN}\\s+(?:\\p{L}+\\s+){0,4}?(?:be\\s+|get\\s+|go(?:es)?\\s+|is\\s+|want\\s+it\\s+)?(?:${DONE}|go(?:es)?\\s+out)${AFTER}`, `${L}not\\s+(?:yet|live)${R}`,
  `${L}(?:let\\s+me|lemme|(?:i|we)(?:['’](?:ll|d\\s+(?:like|love)\\s+to)|\\s+(?:want|need|have|would\\s+like)\\s+to|\\s+(?:must|will|should))|i\\s+wanna)\\s+(?:\\p{L}+\\s+)?${LOOK}\\s+(?:${IT}\\s+)(?:over\\s+)?${AHEAD}${R}`, `${L}(?:show|read)\\s+(?:${IT}\\s+(?:\\p{L}+\\s+)?to\\s+me|me(?:\\s+${IT})?)(?:\\s+(?:first|before)${R}|$)`, `${L}(?:ask|check\\s+with)\\s+me\\s+(?:first|before\\s+(?:${LETS}|you\\s+${LET}))${R}`, `${L}${LOOK}\\s+${IT}\\s+before\\s+(?:you\\s+${LET}|${LETS}|it\\s+go(?:es)?\\s+out)${R}`,
  `${L}(?:i|we|me)(?:['’]\\p{L}+)?\\s+(?:\\p{L}+\\s+){0,4}?(?:${LET}|${LETS}|do)\\s+(?:${IT}\\s+|the\\s+rest\\s+)?(?:off\\s+|out\\s+)?(?:(?:my|our)sel(?:f|ves)|by\\s+hand|on\\s+my\\s+own)${R}`, `${L}let\\s+me\\s+(?:do\\s+the\\s+${LETS}|${LET}\\s+${IT}$)`, `${L}for\\s+me\\s+to\\s+(?:${LET}|${LOOK})${R}`,
  `${L}(?:${LET}|go\\s+out)\\s+(?:${IT}\\s+)?(?:only\\s+)?(?:when|once|after|as\\s+soon\\s+as|until|till|unless|if)\\s+(?:i|we)${R}`, `${L}(?:just|only|as)\\s+an?\\s+(?:\\p{L}+\\s+)?draft${R}`, `${L}un(?:sent|posted|published)${R}`, `^(?:(?:and|then|please|just)\\s+)*draft\\s`, `${L}(?:keep|leave|hold|save)\\s+${IT}\\s+(?:open|back|unsent|private|as\\s+an?\\s|in\\s+(?:my\\s+|the\\s+)?drafts|for\\s+now|until\\s+i|till\\s+i|for\\s+me\\s+to)`, `${L}(?:leave|let)\\s+(?:the\\s+)?(?:${LETS}|rest|button)\\s+(?:\\p{L}+\\s+){0,2}?(?:to|for)\\s+me${R}`, `${L}hold\\s+(?:${IT}\\s+)?off(?:\\s+(?:on\\s+)?${LETS})`, `${L}(?:wait|stop)\\s+(?:before|with)\\s+(?:you\\s+)?(?:${LETS}|${LET})${R}|${L}wait\\s+(?:for\\s+my\\s+(?:ok|okay|go|yes|word|approval|signal|confirmation)|(?:until|till)\\s+i(?:['’]ve|\\s+have)?\\s+(?:say|said|tell|told|approved?|read|checked?|see|seen|ok))${R}`,
].map(re);
const GO_AND = re(`${L}(?:do\\s+not|don['’]?t|never)\\s+(?:go|try)\\s+and\\s+${LET}${R}`); const PASSIVE = 1; const AS_DRAFT = STRONG.find((x) => /draft\\s$/.test(x.source));
/** Behind "that" or "ask Ben to" somebody else hears it: there only an order that stands by itself counts, "… that Friday works don't send it yet". */
const ORDERS = re(`(?<!(?:^|${L}(?:i|he|she|they|we|you|it|who|to|and|nobody|please))\\s*)(?:(?:do\\s+not|don['’]?t|never)\\s+(?:even\\s+)?${LET}(?:\\s+${IT})?(?:$|${AFTER})|(?:let|show|ask)\\s+me\\s+(?:\\p{L}+\\s+){0,4}?${AHEAD}${R})`); const ASKED = re(`^(?:tell|ask|text|message|remind|warn|dis|sag|dile|e-?mail)\\s+(?:[^\\s]+\\s+){1,4}?(?:to|de|d['’])${R}`); const CLOSE_NOT = /^\s*(?:\S+\s+){0,4}?(?:not|nicht|ne|n['’]\S+|no|não|non|niet|nie|не|না|नहीं|मत)(?!\p{L})/iu;
/** "He is not to send it": somebody else. */
const OTHERS = /^[^\p{L}]*(?:(?:he|she|they|er|sie|il|elle|ils|él|ella|lui|lei|hij|zij|он|она|они)\s+(?:should|must|may|can|is|are|has|soll\p{L}*|darf|muss|doit|debe|deve|moet|должен|должна)|(?:his|her|their|your|our|the)\s+\p{L}+\s+(?:is|are|has|have|was|were)(?!\p{L}))/iu;
/** The same in an order that makes a text, where "I" speaks of it: "that I can send tomorrow". */
const FOR_ME = re(`${L}(?:that|which|so(?:\\s+that)?|what)\\s+(?:i|we)\\s+(?:\\p{L}+\\s+){0,4}?(?:${LET}|copy|read|check|look)(?!\\s+(?:you|her|him|them|the|a|an|my|your|this\\s+\\p{L})${R})`); const NOT_TO = re(`${L}not\\s+to\\s+${LET}${R}`); const SURE = re(`${L}(?:sure|careful|important|remember|want|but)\\s+(?:\\p{L}+\\s+)?not\\s+to${R}`);
/** An order whose words behind the verb are what somebody is told. */
const LEAD = re(`^(?:(?:please|now|then|just|also|so|ok|okay|yes|hey|well|and|but|first|quickly|kindly|maybe|(?:can|could|would|will) you|you (?:can|may|should|could)|i(?:['’]d| would)? (?:want|need|like) you to|go ahead and|bitte|dann|und|jetzt|danach|et|puis|ensuite|y|luego|e|poi|en|dan)${R}[\\s,]*)+`);
const MAKER = '(?:an?|the|my|this|some|one|me|us|something|it|down|up|about|our|your|another|new|eine?[nrm]?|d(?:as|en|ie|er)|mir|un[ae]?|le|la|les|el|los|las|mon|ma|mi|moi|il|een|het|um|uma|o)';
const MAKER2 = MAKER.replace('an?|', '');
const TELL = re(['^(?:tell|text|message|dm|reply|answer|respond|tweet|comment|say|announce|ask|remind|warn|wish|inform|invite|thank|e-?mail|mail|let\\s+\\S+\\s+know)(?!\\s+(?:me|us|it|this|that)(?:\\s|$))(?![\\p{L}\\p{M}])', `^write\\s+(?:back|to|in(?:to)?|that)${R}|^write\\s+(?!${MAKER}${R})[^\\s,:]+(?=$|[,:]|\\s+(?!${MAKER}${R})|\\s+(?:the|my)\\s+(?!${NOUN}))|^write\\s+(?:the|my|our)\\s+(?!${NOUN}${R}|\\p{L}+\\s+an?${R})\\p{L}+(?=[,:]|\\s+(?:that|i|we|please|don|do|not|he|she|they|it)${R})`, `^send\\s+(?:an?\\s+(?:message|text|mail|e-?mail|whatsapp|dm)\\s+to\\s+\\S+|[^,]{1,30}?\\s+(?:an?|this|the following)\\s+(?:message|text|mail|e-?mail|whatsapp|dm|note|reply))${R}`, `^post\\s+(?:(?:this|that)${R}|(?:on|in|to|at)\\s)`,
  `^(?:schreib\\p{L}*|écri[st]\\p{L}*|escr[ií]b\\p{L}*|scriv\\p{L}*|escrev\\p{L}*|schrijf\\p{L}*|napisz\\p{L}*|напиши\\p{L}*)\\s+(?!${MAKER2}${R})`, `^(?:schreib\\p{L}*)\\s+(?:de[rm]|meine[rm])\\s+\\p{L}+(?=[,:]|\\s+dass)`, `^(?:sag\\p{L}*|antworte\\p{L}*|kommentier\\p{L}*|frag\\p{L}*|richte|dis|dites|répon\\p{L}*|comment\\p{L}*|demand\\p{L}*|di|dile|d[ií]\\p{L}*|respond\\p{L}*|coment\\p{L}*|dile|dica|rispond\\p{L}*|diga|diz|zeg|antwoord|powiedz\\p{L}*|odpowiedz\\p{L}*|скажи\\p{L}*|ответь\\p{L}*|передай\\p{L}*|відповідай\\p{L}*|söyle|قل|رد|أخبر|اكتب)${R}`, `^(?:manda|envía|mande|send|schick\\p{L}*|envoie)\\s+(?:un|une|eine?|ein)\\s+(?:mensaje|message|nachricht|sms)${R}`,
  '^(?:告诉|告訴|回复|回覆|跟|给\\S{1,6}(?:发|說|说|写))'].join('|'));
/** Bengali, Hindi and others put the verb behind the name. */
const TELL_LATE = /^(?!.*(?:একটা|একটি|এক |एक |ek ).*(?:লেখ|লিখ|लिख|likh)).{1,40}?(?:লেখো|লিখো|লেখ|লিখুন|বলো|বলুন|জানাও|উত্তর দাও|মেসেজ দাও|लिखो|लिख दो|बोलो|बोल दो|बता दो|कहो|जवाब दो|likho|bolo|bata do|에게|한테|に(?:伝え|返信|メッセージ))/iu;
const SENDER = re(`^(?:send|post|publish|submit|share|upload|forward|tweet|announce|put\\s+(?:it|this|that)\\s+(?:up|on)|schick\\p{L}*|send\\p{L}*|post\\p{L}*|veröffentlich\\p{L}*|teil\\p{L}*|lad\\p{L}*|envoi\\p{L}*|envoy\\p{L}*|publi\\p{L}*|partag\\p{L}*|env[ií]\\p{L}*|mand\\p{L}*|comparte|invia\\p{L}*|pubblic\\p{L}*|verstuur|stuur|plaats|wyślij\\p{L}*|отправ\\p{L}*|опублик\\p{L}*)${R}`);
const THAT = re(`${L}(?:(?<!(?:send|post|publish|submit|share|tweet|like|do)\\s)that(?!['’]s|\\s*$|\\s+(?:yet|now|just|until|before|out|off|first|one|way|is\\s+(?:just|only))${R})|saying|says?|asking|telling|inviting|whether|reading|dass|daß|ob|que|qu['’]\\p{L}+|pour dire|che|dat|że|что|що|أن|কি|যে|कि|ki)${R}`); const ABOUT = re(`${L}(?:about|on|regarding|über|wegen|sur|sobre|su|over|про|о|об)${R}`);
const BUTS = /(?<![\p{L}\p{M}])(?:but|however|though|although|(?<=(?:^|[,;.!?:–—])\s*)(?:aber|doch|jedoch)|mais|pero|mas|sed|ma|però|maar|ale|но|але|а|ama|fakat|و?لكن|lekin|par|kintu|কিন্তু|তবে|लेकिन|मगर|پر|لیکن|men|mutta|dar|αλλά|אבל|nhưng|tapi)(?![\p{L}\p{M}])|但是|但|不过|でも|けど|하지만/iu;
const ANDS = /(?<![\p{L}\p{M}'’])(?:and|then|und|dann|et|puis|y|luego|e|poi|en|dan|potem|и|потом|ve|আর|এবং|তারপর|और|फिर|و|aur|phir|ar)(?![\p{L}\p{M}])/iu;
const ENDS = /[.!?;\n。！？؟।]+(?=\s|$|[\p{L}])/u; const NOTE = re(`${L}(?:important|note|nb|n\\.b|ps|p\\.s|btw|attention|careful|one thing|remember|but|wichtig|achtung|hinweis|importante|ojo|nota|attenzione|let op|uwaga|важно|önemli|draft|entwurf|brouillon|borrador)\\s*$`);
const pieces = (t) => t.split(/[,()–—،，、]+|\s-\s/u).map((x) => x.trim()).filter((x) => /[\p{L}]/u.test(x));
/** `more`: what else counts as such a word, from the lists of the other languages (sending.js). */
function strongly(t, { told = false, more = null, sends = false } = {}) {
  if (GO_AND.test(t)) return true;
  return pieces(t).flatMap((p) => p.split(ANDS)).filter((p) => p && /\p{L}/u.test(p)).some((whole) => {
    if (!told && FOR_ME.test(whole)) return true; const m = THAT.exec(whole) || (told && ASKED.exec(whole)); const p = m ? whole.slice(0, m.index) : whole; const said = m ? whole.slice(m.index + m[0].length) : '';
    if (said && (ORDERS.test(said) || (more && !CLOSE_NOT.test(said) && more(said, true)))) return true; if (!p.trim()) return false; if (told && OTHERS.test(p)) return false; if (told && NOT_TO.test(p) && !SURE.test(p)) return false;
    return STRONG.some((x, i) => !(told && i === PASSIVE) && !(sends && x === AS_DRAFT) && x.test(p)) || (!!more && more(p, told));
  });
}
/** What kind of order a sentence is: 'tell' somebody something, 'send' what is there, 'make' a text; '' it is none of them. */
const kindOf = (s) => { const p = s.replace(LEAD, ''); return TELL.test(p) || TELL_LATE.test(p) ? 'tell' : SENDER.test(p) ? 'send' : /^(?:write|make|create|compose|prepare|draft|type|fill|do|get|schreib|mach|füll|entw|verfass|écri|fai|rédig|rempli|escrib|haz|redact|rellen|scriv|fa)/iu.test(p) ? 'make' : ''; };
/** The order taken apart: { asks: parts that speak to the app, tells: parts in which the words of the text stand, later: what comes behind a "but" or as a sentence of its own after such words }. */
function apart(said) {
  const t = String(said || '').normalize('NFC').replace(QUOTED, ' … '); const r = { asks: [], tells: [], later: [] }; let was = ''; let all = t; let tail = []; const c = /[:：](?!\d|\/\/)/u.exec(t);
  if (c && !NOTE.test(t.slice(0, c.index).split(ENDS).pop() || '')) { const behind = t.slice(c.index + 1).split(ENDS); all = t.slice(0, c.index); tail = behind.slice(1).filter((x) => /\p{L}/u.test(x)); const b = behind[0].split(BUTS); r.letter = behind.length > 1 ? behind[behind.length - 1] : ''; tail.push(...b.slice(1)); }
  all = all.replace(/^[^\p{L}]*(?:i|we)\s+(?:have|need|want)\s+to\s+(?=(?:send|answer|reply|tell|text|write|message|e-?mail)\s)/iu, '');
  for (const s of all.split(ENDS)) {
    if (!/\p{L}/u.test(s)) continue; const k = kindOf(s.trim()); const kind = k || (was === 'tell' ? 'after' : 'make'); if (k) was = k; const [head, ...buts] = s.split(BUTS);
    if (kind === 'after') { r.later.push(s); continue; } if (kind === 'tell') r.tells.push(head); else if (kind === 'send') r.tells.push(head); else { const m = THAT.exec(head); r.asks.push(...pieces(m ? head.slice(0, m.index) : head).flatMap((p) => p.split(ANDS)).filter((p) => p && p.trim())); if (m) r.tells.push(head.slice(m.index)); }
    for (const b of buts) (kind === 'make' && !THAT.test(head) ? r.asks : r.later).push(b);
  }
  r.later.push(...tail); r.last = tail.length ? tail[tail.length - 1] : ''; r.tail = tail; return r;
}
/** Could these words hold the text back? */
function doubtful(said, more = null) {
  const a = apart(said); const told = a.tells.length > 0 && !a.asks.length;
  for (const p of a.asks) { const m = ABOUT.exec(p); const own = m ? p.slice(0, m.index) : p; if (WIDE.test(own) || strongly(p, { more })) return true; }
  return a.tells.some((p) => strongly(p, { told, more })) || a.later.some((p) => strongly(p, { told, more }));
}
/** In an order that says to send: is there, outside the text itself, a word against it all the same? */
const held = (said, more = null) => { const a = apart(said); return [...a.asks, ...a.later.filter((p) => !a.tail.includes(p))].some((p) => strongly(p, { more, sends: true })); };
/** An order that begins as a draft and ends with "and send it": is the end an order of its own, and not what somebody is asked to do? */
const CLOSES = re(`(?:^|[,.;!?]|${L}(?:and|then))\\s*(?:(?:and|then|just|please|now|go\\s+ahead\\s+and|directly|immediately)\\s+)*(?:${LET}|put|mail|e-?mail|text|message|ship)${R}(?!.*${L}(?:back|to\\s+(?:me|us)|by|tonight|tomorrow|later|next|on\\s+\\p{L}+day|myself|when|once|after|until|if)${R})[^,.;!?]*[.!\\s]*$`);
const SOMEBODY = re(`${L}(?:ask|asks|asking|tell|telling|inviting|reminding|requesting)\\s+\\S+|${L}that\\s+(?:he|she|they|people|everyone|everybody|you)${R}|${L}to\\s+\\S+(?:\\s+\\p{L}+)?\\s+to\\s+\\p{L}+`);
const closes = (said) => CLOSES.test(String(said || '').normalize('NFC').replace(QUOTED, ' … ').trim()) && !SOMEBODY.test(String(said || ''));
/** Whom does an order write to, by name? The names as they stand, in small letters; a "her" or "them" is the one from before. */
const AGAIN = /^(?:him|her|them|it|this|that|me|us|you|everyone|all|back|to|in|into|on|at|an?|the|my|our|his|your|their|ihm|ihr|ihnen|sie|ihn|es|mir|uns|eine?[nrm]?|d(?:er|ie|as|em|en)|mein\p{L}*|lui|leur|elle|moi|une?|les?|la|mon|ma|mes|un[oa]?|el|los|las|mi|le|gli|il|lo|io|hem|haar|hen|een|de|het|jemu|jej|im|ему|ей|им|মোর|মাকে|ওকে|তাকে|उसे|उसको)$/iu;
function toWhom(said) {
  const out = []; const t = String(said || '').normalize('NFC').replace(QUOTED, ' … ');
  for (const s of t.split(/[.;!?\n।。]/u).flatMap((p) => [p, ...p.split(ANDS).slice(1)])) {
    const p = String(s || '').trim().replace(LEAD, ''); if (kindOf(p) !== 'tell' && !/^(?:write|send|schreib|schick|écri|envoi|escrib|env[ií]|mand|scriv|invia)\p{L}*\s+(?:an?|eine?n?|une?|un[ao]?)\s+\S+\s+(?:to|an|à|a|ad)\s/iu.test(p)) continue;
    const late = TELL_LATE.test(p) && /^(\S+?)(?:কে|ের|ে|को|에게|한테|に)?\s/u.exec(p); const m = late || /^\S+\s+(?:an?\s+\S+\s+(?=to\s)|(?:eine?n?|une?|un[ao]?)\s+\S+\s+)?(?:(?:back\s+)?(?:to|an|à|a|ad|al|aan|do)\s+)?(?:(?:the|my|our|de[rmn]|die|meine?[rmn]?|ma|mon|mi|el|la|le|il)\s+)?(?:(?:mr|mrs|ms|miss|dr|herrn?|frau|m|mme|madame|monsieur|sra?|señora?|signora?)\.?\s+)?([\p{L}\p{M}'’-]+)/iu.exec(p); const n = m && m[1].toLowerCase(); if (n && n.length > 1 && !AGAIN.test(n)) out.push(n);
  }
  return [...new Set(out)];
}
const unled = (p) => String(p || '').trim().replace(LEAD, '');
/** A "send" that does not let the text go now: it is to come to the user themselves, to go at another time, or only to be put somewhere; or "post" is no verb at all. */
const TO_ME = re(`${L}(?:send|mail|e-?mail|text|share|forward|get|bring|give|message)\\s+(?:${IT}\\s+(?:\\p{L}+\\s+)?(?:to|with|for)\\s+(?:me|us)|me\\s+(?:${IT}|first|what|an?\\s+(?:preview|draft|copy)|the\\s+(?:draft|preview|wording|${NOUN})))${R}`);
const MINE_TOO = /(?:schick|send|envoi|env[ií]|mand|mánd|invia|stuur|wyślij|отправ|пришл|পাঠ|भेज)\p{L}*[-\s]*(?:(?:es|sie|ihn|das|le|la|lo|het|go|ją|to|его|её|это)[-\s]+)?(?:mir|moi|me(?:l[oa]s?)|mi|mij|mnie|мне)(?!\p{L})|(?:mánda|envía)mel[oa]|^[^\p{L}]*(?:আমাকে|मुझे)\s+(?:পাঠ|भेज)/iu;
const AWAY = re(`${L}(?:put|get)\\s+${IT}\\s+(?:(?:up|out)\\s+)?(?:of|over|(?:on|in|into)\\s+(?:the|a|an)\\s)`); const WHEN = re(`(?<!(?:^|\\s)(?:an?|the|my|new|this)\\s+(?:\\p{L}+\\s+)?)${L}(?:${LET}|go(?:es)?\\s+out)\\s+(?:(?:it|this|them|(?:the|my|this)\\s+${NOUN})\\s+)[^,.;!?]*(?:tomorrow|tonight|later|next|when|once|after|(?:only\\s+)?if|on\\s+\\p{L}+day|at\\s+(?:\\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)|in\\s+an?\\s+\\p{L}+)${R}`);
const NO_VERB = re(`^[^\\p{L}]*(?:post|tweet|share|mail|text|comment|answer|reply|message)\\s+(?:is|needs|looks|sounds|was|has|reads|seems|must|should|could|button)${R}`); const INTO = re(`^[^\\p{L}]*(?:please\\s+)?(?:add|write|insert|append|put|say|end\\s+(?:it\\s+)?with)\\s*,`);
/** '' the sending is meant as it says, 'doubt' it may not be, 'none' it is no sending at all. */
const meant = (said) => { const t = String(said || '').normalize('NFC').replace(QUOTED, ' … '); return NO_VERB.test(t) ? 'none' : pieces(t).some((p) => TO_ME.test(p) || MINE_TOO.test(p) || AWAY.test(p) || WHEN.test(p)) || INTO.test(t) ? 'doubt' : ''; };
/** Two orders in one: a draft, and somebody else who is told something. */
const two = (said) => String(said || '').normalize('NFC').replace(QUOTED, ' … ').split(/[.;!?\n,।。]/u).flatMap((p) => [p, ...p.split(ANDS).slice(1)]).slice(1).some((p) => p && kindOf(p.trim()) === 'tell');
module.exports = { toWhom, doubtful, held, meant, closes, apart, kindOf, unled, two, pieces };
};
MADE["unsent"] = function (module, exports, require) {
'use strict';
/**
 * What was written in a job and has not gone out. The hands tell of it: a text was written, something was pressed after it, and whether the text still stands in its field. With that
 *   - nobody is told "it is posted" when nothing was pressed: the AI hears it once, and what it says after that is put right,
 *   - a bare "yes" after an answer that left a text open means this text, also when the answer was no question,
 *   - a draft stays one when the next order only adds to it, and what the user wants to send themselves waits for no bare "ok".
 * What was sent once is believed, whatever is written after it.
 * This file writes nothing down. The app keeps what the newest job left open with its history (service.js), sealed, and only where the user has one.
 */
const sending = require('./sending'); const { toWhom } = require('./doubt'); const { fills, speaksOf } = require('./writing-field');

const re = (list, flags = 'iu') => new RegExp(list.normalize('NFC'), flags);
/** "It has gone out", as it is said when it is over. */
const OUT = re(String.raw`(?<![\p{L}\p{M}\p{N}])(?:sent|posted|published|submitted|tweeted|delivered|shared|(?:gone|went|going) out|on its way|gesendet|abgesendet|versendet|versandt|geschickt|abgeschickt|verschickt|gepostet|veröffentlicht|eingereicht|übermittelt|rausgegangen|envoyée?s?|publiée?s?|postée?s?|soumise?s?|transmise?s?|(?:env[ií]|public|poste?|mand)ad[oa]s?|(?:inv[ií]|pubblic|mand|post)at[oaie]|spedit[oaie]|verzonden|verstuurd|gestuurd|geplaatst|gepubliceerd|gepost|ingediend|wysłan\p{L}*|wysłał\p{L}*|opublikowa[nł]\p{L}*|отправ(?:лен|ил)\p{L}*|послан\p{L}*|опубликова[нл]\p{L}*|размещ[её]н\p{L}*|выложен\p{L}*|надісла[нв]\p{L}*|відправ(?:лен|ив|ил)\p{L}*|опубл[іи]кова[нв]\p{L}*|gönder(?:ildi|dim|ilmiştir)|yay[ıi][nm]la(?:ndı|dım)|paylaş(?:ıldı|tım)|skicka(?:t|ts|d|de)|publicera(?:t|ts|d|de)|posta(?:t|ts|d)|sendt|afsendt|offentliggjort|publisert|lagt ut|slået op|postet|lähete(?:tty|tään)|lähetin|julkais(?:tu|in)|odesl[aá][nl]\p{L}*|posl[aá][nl]\p{L}*|zveřejn\p{L}*|publikován\p{L}*|trimis[ăe]?|publicat[ăe]?|postat[ăe]?|elküld(?:ve|tem|ték)|közzét(?:éve|ettem)|terkirim|dikirim|diposting|dipublikasikan|diterbitkan|đã (?:được )?(?:gửi|đăng|xuất bản)|\p{L}{1,3}metumwa|\p{L}{1,3}mechapishwa|nimetuma|nimechapisha|naipadala|ipinadala|na-?i?-?post|nailathala|στάλθηκ\p{L}*|εστάλη\p{L}*|σταλεί|έστειλα|δημοσιεύ[τθ]ηκ\p{L}*|αναρτήθηκ\p{L}*|נשלח\p{L}*|פורסמ\p{L}*|פורסם|שלחתי|(?:تم|تمت) (?:ال)?(?:إرسال|ارسال|نشر)\p{L}*|أرسلت|نشرت|(?:ارسال|فرستاده|منتشر|پست) شد|فرستادم|بھیج (?:دیا|دی|دیے)|(?:پوسٹ|شائع) (?:کر|ہو) (?:دی|دیا|گئی|گیا))(?![\p{L}\p{M}\p{N}])|भेज\s?(?:दिया|दी|दिए)|भेजा (?:गया|जा चुका)|भेजी गई|(?:पोस्ट|प्रकाशित) (?:कर दी|कर दिया|हो गई|हो गया|की गई|किया गया)|পাঠানো হয়েছে|পাঠিয়ে (?:দিয়েছি|দেওয়া)|পাঠিয়েছি|(?:পোস্ট|প্রকাশ) (?:করা হয়েছে|হয়েছে|করেছি|করে দিয়েছি|হয়ে গেছে)|প্রকাশিত হয়েছে|அனுப்ப(?:ப்பட்டது|ிவிட்டேன்)|அனுப்பிவிட்டேன்|(?:வெளியிட|பதிவிட)ப்பட்டது|పంప(?:బడింది|ించాను|ాను)|ప్రచురించ(?:బడింది|ాను)|పోస్ట్ చే(?:యబడింది|శాను)|ಕಳುಹಿಸ(?:ಲಾಗಿದೆ|ಿದ್ದೇನೆ)|ಪ್ರಕಟಿಸಲಾಗಿದೆ|ಪೋಸ್ಟ್ ಮಾಡ(?:ಲಾಗಿದೆ|ಿದ್ದೇನೆ)|അയച്ചു|പ്രസിദ്ധീകരിച്ചു|പോസ്റ്റ് ചെയ്തു|મોકલ(?:ી દી|ાઈ ગ|વામાં આવ)|પોસ્ટ (?:કરી દી|થઈ ગ)|પ્રકાશિત થ|ਭੇਜ(?: ਦਿੱਤ|ਿਆ ਗਿਆ)|ਪੋਸਟ (?:ਕਰ ਦਿੱਤ|ਹੋ ਗ)|ส่ง(?:ไป)?(?:แล้ว|เรียบร้อย)|(?:โพสต์|เผยแพร่)(?:แล้ว|เรียบร้อย)|送信(?:しました|されました|済み|完了)|送りました|(?:投稿|公開)(?:しました|されました|済み)|보냈|(?:전송|게시|발행)(?:했|하였|되었|됐|완료)|올렸|已(?:经|經)?(?:发送|发出|发布|发表|提交|寄出|發送|發出|發佈|發布|送出)|(?:发送|发布|提交|發送|發佈|發布)(?:成功|完成|了)|发出去了|發出去了`);
/** "Your post is up", "it is live", "it shows on the feed". */
const UP = /(?<!\p{L})(?:is|are|was|went|goes|gone|it['’]s|['’]s)\s+(?:(?:now|already|all)\s+)*(?:up|live|online|out)(?!\p{L})(?!\s+(?:to|for|of|next|against)(?!\p{L}))|(?<!\p{L})(?:shows?|appears?|showing|visible|is|stands?)\s+(?:(?:now|up|there|at the top)\s+)*(?:in|on)\s+(?:the|your|their)\s+(?:\p{L}+\s+){0,2}(?:feed|timeline|wall|profile)(?!\p{L})/iu;
const SAVED = re(String.raw`(?<![\p{L}\p{M}\p{N}])(?:saved|gespeichert|enregistrée?s?|sauvegardée?s?|guardad[oa]s?|salv[oa]s?|salvat[oaieă]?|opgeslagen|bewaard|zapisan\p{L}*|сохран[её]н\p{L}*|збережен\p{L}*|kaydedildi|kaydettim|sparat|sparad|gemt|lagret|tallennettu|uložen\p{L}*|elmentve|elmentettem|tersimpan|disimpan|đã lưu|imehifadhiwa|nai-save|αποθηκεύτηκ\p{L}*|נשמר\p{L}*|(?:تم|تمت) حفظ\p{L}*|ذخیره شد|محفوظ (?:کر|ہو))(?![\p{L}\p{M}\p{N}])|(?:सहेज|सेव) (?:लिया|कर|हो|दिया)|(?:সংরক্ষণ|সেভ) (?:করা|হয়ে|করে)|保存(?:しました|されました|済み|完了|成功|了)|저장(?:했|하였|되었|됐)|已(?:经|經)?(?:保存|储存|儲存)|บันทึกแล้ว`);
/** What turns it round, or speaks of a later time: "not sent", "ready to be sent", "once it is posted". */
const NOT = re(String.raw`(?<![\p{L}\p{M}])(?:not|no(?! (?:seu|sua|feed|perfil|grupo|site|facebook|instagram|linkedin|twitter|x)(?!\p{L}))|never|nothing|none|neither|nor|cannot|yet to|without|before|until|till|once|when|if|unless|ready to|to be|(?:can|could|will|would|shall|should|must|may|might|gets?) (?:\p{L}+ )?be|needs?|waits?|waiting|nicht|nichts|ohne|nie|kein\p{L}*|sobald|bevor|wenn|ne|n['’]|pas|jamais|rien|sans|avant|quand|ni|nada|nunca|sin|antes|cuando|não|nem|sem|quando|non|niente|senza|prima|niet|niets|nog|zonder|geen|nie|nic|jeszcze|bez|не|ничего|ещ[её]|пока|без|ще|поки|нічого|değil|henüz|inte|inget|ikke|ikkje|ej|intet|ei|eivät|mitään|ne[bn]\p{L}*|ještě|nu (?:a|am|au|ai|este|e|sunt)|nimic|încă|nem|semmi|még|belum|tidak|chưa|không|haija|bado|hindi|δεν|όχι|ακόμα|τίποτα|לא|טרם|עדיין|لم|لا|ليس|غير|لن|نشد|نشده|نہیں|نہ|नहीं|न|मत)(?![\p{L}\p{M}])|n['’]t(?!\p{L})|(?:হয়নি|হয় নি|নি|না|নেই)(?![\p{L}\p{M}])|இல்லை|లేదు|ಇಲ್ಲ|ല്ല|નથી|ਨਹੀਂ|ไม่|ยัง|ません|まだ|未|ない|않|안 |못|아직|没|沒|不|尚`);
const QUOTED = /[“„«"「『][^“”„«»"「」『』]*[”“»"」』]|(?<!\p{L})‘[^‘]*?’(?!\p{L})/gu;
const PART = /[.;:!?\n,()–—。；：！？，、।…]+|(?<!\p{L})(?:but|so|and|because|aber|und|mais|et|pero|y|mas|e|ma|maar|en|ale|но|и|а|але)(?!\p{L})/iu;
/** What somebody else did is told in the same words: "Ana sent a photo", "Ben hat die Datei geschickt", "Léa a envoyé une photo". */
const DID = re(String.raw`(?<!\p{L})(?:sent|posted|published|submitted|tweeted|delivered|shared)(?!\p{L})`); const PASSIVE = re(String.raw`(?:^\W*|(?<!\p{L})(?:is|are|was|were|been|being|get|gets|got|it['’]s|that['’]s|now|already|successfully|i|we|i['’]ve|we['’]ve|(?:i|we) have)\s+(?:\p{L}+ly\s+|just\s+|now\s+|already\s+|all\s+|also\s+)*|^\W*(?:(?:the|your|my)\s+)?(?:message|e-?mail|post|reply|answer|comment|tweet|invitation|form|application|letter|text)s?\s+)(?:sent|posted|published|submitted|tweeted|delivered|shared)(?!\p{L})`);
const THEIRS = re(String.raw`(?<!\p{L})(?:hat|haben|hatte|hatten|ha|han|hanno|heeft|hebben|ont)(?!\p{L})|(?<!\p{L})a\s+(?:\p{L}+\s+)?(?:envoyé|publié|posté|soumis|transmis)`); const MINE = re(String.raw`(?<!\p{L})(?:ich|wir|ik|wij|sido|été|stat[oaie]|worden|se)(?!\p{L})`);
const others = (part) => (DID.test(part) && !PASSIVE.test(part)) || (THEIRS.test(part) && !MINE.test(part));
/** Does this sentence say that something has gone out ('sent') or was saved ('saved')? What stands in quotes is the text itself, and a question says nothing. */
function claims(say) {
  const t = String(say || '').normalize('NFC').replace(QUOTED, ' … '); let saved = false; let turned = false;
  for (const line of t.split(/(?<=[.!?。！？؟।\n])/u)) {
    if (/[?？؟]\s*$/.test(line)) continue;
    for (const part of line.split(PART)) {
      if (!/[\p{L}]/u.test(part)) continue; const out = (OUT.test(part) && !others(part)) || UP.test(part); const not = NOT.test(part); const bare = !/(?<!\p{L})(?:is|are|was|were|has|have|been|it|['’]s)(?!\p{L})/iu.test(part);
      if (out && !not && !(turned && bare)) return 'sent'; if (!out && !not && SAVED.test(part)) saved = true; turned = not;
    }
    turned = false;
  }
  return saved ? 'saved' : '';
}

/** The message without the sentences that claim it; what stands in quotes is not taken apart. */
function without(message) { const kept = []; const t = String(message || '').replace(QUOTED, (q) => `\u0001${kept.push(q) - 1}\u0002`); return t.split(/(?<=[.!?。！？।])\s+|\n+/u).map((x) => x.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]).trim()).filter((x) => x && !claims(x)).join(' '); }

const flat = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().slice(0, 900);
/** The longer texts that a message quotes as they stand somewhere; not those it says are missing. What is cut with "…" counts by its pieces. */
function quotes(say) {
  const kept = []; const t = String(say || '').normalize('NFC').replace(QUOTED, (q) => ` \u0001${kept.push(q) - 1}\u0002 `);
  return t.split(PART).filter((p) => !NOT.test(p)).flatMap((p) => [...p.matchAll(/\u0001(\d+)\u0002/g)]).flatMap((m) => kept[m[1]].split(/…|\.{3}/)).map(flat).filter((q) => q.length >= 12);
}
/** How many letters two texts have in common, in pieces of eight and more that stand in the same order. */
function common(a, b) {
  if (a.length < 8 || b.length < 8) return 0; let best = 0; let ai = 0; let bi = 0; let row = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) { const next = new Uint16Array(b.length + 1); for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) { next[j] = row[j - 1] + 1; if (next[j] > best) { best = next[j]; ai = i; bi = j; } } row = next; }
  return best < 8 ? 0 : best + common(a.slice(0, ai - best), b.slice(0, bi - best)) + common(a.slice(ai), b.slice(bi));
}
/** The same text, with something added to it, changed in it or taken out of it? */
function alike(a, b) { const x = flat(a); const y = flat(b); if (!x || !y) return false; if (x === y) return true; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; if (s.length < 12) return false; return l.includes(s) || common(s, l) >= Math.max(12, s.length * 0.6); }
/** Does this text, written just now, stand in that field? */
const holds = (field, text) => { const f = flat(field); const t = flat(text); return !!f && !!t && (f === t || (t.length >= 4 && f.includes(t)) || (f.length >= 12 && t.includes(f)) || alike(f, t)); };

/** Does an answer say that something has not gone out yet: "left open and not sent", "ready to be posted"? */
const isOpen = (say) => String(say || '').normalize('NFC').replace(QUOTED, ' … ').split(PART).some((p) => OUT.test(p) && NOT.test(p));
/** Words of sending in an answer, also turned round or for later: "not sent yet", "it can be submitted now". */
const SENDS1 = { test: (t) => OUT.test(t) || /(?<!\p{L})(?:send|submit|post it|publish|absenden|abschicken|senden|schicken|envoyer|enviar|inviare|verzenden|versturen|wysłać|отправить|надіслати)(?!\p{L})/iu.test(t) }; const unsaid = (t) => String(t || '').normalize('NFC').replace(QUOTED, ' … ');
/** An order that wants something kept or stored. */
const SAVES = /(?<!\p{L})(?:sav(?:e|ing)|stor(?:e|ing)|keep|export|download|back ?up|record|note|(?:ab)?speicher\p{L}*|sicher\p{L}*|enregistr\p{L}*|sauvegard\p{L}*|guard\p{L}*|salv\p{L}*|opslaan|bewaar\p{L}*|sla|zapisz|сохран\p{L}*|збереж\p{L}*|kaydet|spara|gem|lagre|simpan|lưu|حفظ|احفظ)(?!\p{L})|सेव|सहेज|সেভ|সংরক্ষণ|保存|存|저장|บันทึก/iu;
const HOW = ' If the user wants it out, do it now, once, and look that it went through. If not, or if it cannot be done, leave it as it is and end the job with the truth: that it is not sent yet.';
const TELLS = {
  written: `Not the end yet: you say that it has gone out, but after the text was written nothing was pressed that could send or post it, so it has not.${HOW}`,
  open: `Not the end yet: you say that it has gone out, but nothing was pressed in this job that could send or post it.${HOW}`,
  yes: 'Not the end yet: the user\u2019s words are their yes to what was left open, and nothing has been pressed in this job. Do it now, once, without asking again, and look that it went through. If it cannot be done, end the job with the truth: that it is not sent yet, and why.',
  gone: 'Not the end yet: nothing has been pressed in this job, and the text that was left open no longer stands in the field where it was written. The user may have sent it themselves. Look first whether it is out. If it is, do not send it again: end the job and say so, with words on the screen that show it. If it is not, do what the user asked for, once, or end the job with the truth.',
  stands: 'Not the end yet: you say that it has gone out, but its text still stands in the field where it was written. See whether it really went through. If it did, end the job with words on the screen that show it; if not, do what is missing, or end the job with the truth: that it is not sent yet.',
  unwritten: 'Not the end yet: you quote a text as if it stood there, but nothing was written in this job, and the field holds only what stood there before. Do now what the user asked for, and look that it is there. If it cannot be done, end the job with the truth: that nothing was changed, and why.',
  nothing: 'Not the end yet: you say that it is done, but nothing was done on the screen in this job. Do it now. If it was so before already, end the job with words on the screen that show it, and say so.',
};
const TRUTH = { failed: 'It is not sent: nothing was pressed in this job that could send it. The text is still open.', draft: 'The text is written and still open. It is not sent yet.', unwritten: 'Nothing was written in this job: the text that was left open stands there as it was. It is not sent yet.' };

/**
 * The state of the jobs of one host, one job after the other. `looks`, set by the hands while they work, reads the front window: { at: which window, fields: the texts in its fields, names: what can be
 * pressed there, button: is there one that can let a text go ("Share" too), sends: is there one that says it sends, or is it a chat, hand: has the user used mouse or keyboard since }; null when it cannot be read. `looks(true)` waits a moment and reads it again.
 */
function createUnsent() {
  const fresh = () => ({ order: '', said: () => [], own: [], small: [], at: '', carry: [], draft: false, by: '', before: '', open: false, yes: false, asked: false, pressed: false, sure: false, maybe: false, mine: false, out: false, sent: false, from: '', near: false, touched: false, typed: false, answer: '', marks: [], stood: false, away: false, people: false, outBefore: false, acted: false, held: false, view: null, button: null, sends: false, told: false, verdict: '', looks: null });
  let s = fresh();
  const known = () => [...s.own, ...(s.open ? s.carry : [])]; const words = () => [s.order, ...(s.said() || [])].filter(Boolean); const wish = () => sending.standing(words());
  /** The user lets it out themselves, or nobody does: said in this job, or before it and not taken back since. */
  const mine = () => { const k = sending.keeping(words()); return k.is === 'stays' ? k.kind === 'mine' : s.mine && (k.is !== 'goes' || (!!k.bare && !s.yes)); };
  /** How the order stands to the text that is open: 'stays' they want to see it first, to do it themselves, or not at all; 'doubt' it is a draft, or a word of it could hold it back; '' neither. What a job before left like that stays so until it is let go. */
  const by = () => { const k = sending.keeping(words()); if (k.is === 'stays') return k.kind === 'draft' ? (s.carry.length && s.by === 'stays' ? 'stays' : 'doubt') : 'stays'; if (k.is === 'goes' && !k.bare) return ''; const old = s.carry.length ? s.by : ''; return k.bare ? (s.yes ? '' : old) : k.doubt && old !== 'stays' && (s.own.length || !s.carry.length) ? 'doubt' : old; };
  /** This job writes to somebody whom the order before did not name: a text that says the same is not the draft that is open. */
  const toOther = () => { const old = flat(s.before); return !!s.before && words().some((w) => toWhom(w).some((n) => !old.includes(n))); };
  /**
   * Was this written for people: a post, a message, a comment? A name or a street in a form is not. Did the order or the answer speak of letting it go? A bare yes lets go only what one of the two is true for.
   * A form that is filled in is there to be looked at, and "ok" says that it was.
   */
  const form = () => words().some(fills); const forPeople = () => s.people && !form(); const spoke = () => wish() !== '' || (!form() && (sending.wantsOut(words()) || speaksOf(words().join('\n')))); // not what the AI says of it: "it is not submitted yet" is said of every form
  const marksOf = (list) => { const now1 = ((s.view && s.view.fields) || []).filter((f) => list.some((t) => holds(f, t))).map(mark); return now1.length ? now1.slice(0, 6) : s.own.length ? [] : s.marks; };
  const look = async (again = false) => { if (s.looks && (again || !s.view)) { try { s.view = (await s.looks(again)) || s.view; } catch (_) {} } if (s.view && s.view.button != null && (s.own.length || !elsewhere(s.view.at))) { s.button = s.view.button; s.sends = !!s.view.sends; } return s.view; };
  /** Does one of these texts stand in a field of the window? null: this window does not tell. */
  const standsIn = (v, list, at = s.at) => (!v || !list.length ? null : (v.fields || []).some((f) => list.some((t) => holds(f, t))) ? true : !(v.fields || []).length || (at && v.at && v.at !== at) ? null : false);
  /** Another window than the one in which the text of the job before stands. What is pressed there does nothing to it. */
  const elsewhere = (at) => s.carry.length > 0 && !!s.from && !!at && at !== s.from;
  /** What was written up to here has gone out. Another text that was open beside it is still open. */
  const gone = () => { if (!s.own.length || (!toOther() && s.own.some((o) => s.carry.some((c) => alike(c, o) || (flat(o).length >= 12 && flat(c).includes(flat(o))))))) { s.carry = []; s.draft = s.mine = false; s.by = ''; } s.own = []; s.maybe = false; s.sent = true; };
  /** After a button that sends by its name: does the text stand in its field all the same? Waited for only as long as it does. */
  const stuck = async (proof) => { // a name or a title stays in its field on many pages, and says nothing
    const list = s.own.length ? s.own.filter((t) => !s.small.includes(t)) : s.carry; if (!list.length) return false; let v = await look(); let stands = standsIn(v, list); if (v && v.chat) return false; for (let i = 0; i < 4 && stands === true; i++) { v = await look(true); stands = standsIn(v, list); }
    const p = flat(proof); return stands === true && (!p || list.some((t) => flat(t).includes(p) || (flat(t).length >= 12 && p.includes(flat(t)))));
  };
  return {
    /** A new job. `before`: what the job before left ({ texts, draft, open, out }, see `left`); `yes`: the user's words are their yes to it; `asked`: the last answer asked them whether to send it, so their words are the answer. */
    begin({ order = '', said = () => [], before = null, yes = false, asked = false } = {}) { const b = before || {}; s = { ...fresh(), looks: s.looks, order: String(order), said, carry: (b.texts || []).slice(-6), draft: !!b.draft, by: b.by || (b.mine ? 'stays' : b.draft ? 'doubt' : ''), before: String(b.order || ''), mine: !!b.mine, open: !!b.open, stood: !!b.stood, at: b.at || '', from: b.at || '', answer: String(b.told || ''), marks: b.marks || [], button: b.button == null ? null : b.button, sends: !!b.sends, outBefore: !!b.out, yes: !!yes && !!b.open, asked: !!asked && !!b.open }; },
    wrote(text, at = '', plain = false) { const t = String(text || '').trim(); if (!t) return; if (!plain) s.people = true; else s.small.push(t); if (s.sure && (s.own.length || (s.open && s.carry.length))) gone(); else if (s.sure) s.out = s.sent; else if (s.pressed && s.own.length) s.maybe = true; s.own.push(t); if (s.own.length > 6) s.own.shift(); s.at = at; s.pressed = s.sure = false; s.acted = true; s.view = null; },
    /** Something was pressed that could let it go out. `sure`: its name says so. `opens`: with nothing written yet, such a button ("Reply", "Share") only opens the place to write in. */
    pressed(sure = false, opens = false, at = '') { s.pressed = s.acted = true; if (!elsewhere(at)) s.near = true; else if (!s.own.length) { if (sure && !opens) s.out = true; s.view = null; return; } if (sure && !(opens && !s.own.length)) s.sure = s.out = true; s.view = null; },
    acted() { s.acted = true; s.view = null; },
    /** Something was done that can have changed the open text in another way than by writing: a key that deletes, a picture that was added. */
    touched(typed = false) { s.touched = true; if (typed) s.typed = true; },
    /** The text of the job before is open, and nothing was written in this one. `texts`: what would go out now. 'same': it is that text, as it was; 'like': it is that text; '' when it is another one or something was written. */
    untouched(texts = []) { if (!s.open || !s.carry.length || s.own.length || s.typed) return ''; if (texts.some((t) => s.marks.includes(mark(t)))) return 'same'; return !texts.length || texts.some((t) => s.carry.some((c) => holds(t, c))) ? 'like' : ''; }, get wasTouched() { return s.touched; },
    mine,
    /** What the hands do with a press that would let one of these texts go. '' it goes; 'stays' it is held; 'nod' it is held, and the user is asked; { words, old }: a word of theirs could hold it back, so the AI is asked once. `typed`: something was written in this job. */
    stance(texts = [], typed = false) {
      const k = sending.keeping(words()); if (k.is === 'stays') return 'stays'; if (k.is === 'goes' && !k.bare) return ''; const old = s.draft && s.carry.length > 0 && (!typed ? !!this.untouched(texts) || texts.some((t) => this.drafted(t)) : texts.some((t) => this.drafted(t)));
      if (!old) return k.doubt ? { words: k.of, old: '' } : ''; if (k.bare || (!typed && !s.typed && !sending.asksChange(words()) && words().some((w) => sending.nods(w) || sending.lauds(w)))) return !s.yes && !s.asked && (s.by === 'stays' || s.mine) ? 'nod' : '';
      const last = words().slice(-1)[0] || ''; if (k.doubt) return (s.by === 'stays' || s.mine) && sending.remark(last) ? 'stays' : { words: k.of, old: s.before }; /* "it is not sent yet", of a text that they keep back themselves */ if (typed || s.typed || s.touched) return sending.asksChange(words()) || typed || s.typed ? 'stays' : { words: last, old: s.before };
      return s.by === 'doubt' || s.asked ? '' : { words: last, old: s.before };
    },
    /** A press was held back, because the text is a draft or waits for the user's yes. */
    held() { s.held = true; },
    set looks(f) { s.looks = f; }, get looks() { return s.looks; },
    /** Did a job before this one leave a draft open? Asked before anything is read for it. */
    drafts: () => s.draft && s.carry.length > 0,
    /** Is this text one of a job before, which the user wanted to keep back, with something added to it or changed in it? An order that writes a new one, or that says all of its words itself, is none. */
    drafted(text) { if (!s.draft || !s.carry.length || !text || toOther()) return false; const t = flat(text); return !words().some((w) => sending.anew(w) || (t.length >= 12 && flat(w).includes(t))) && s.carry.some((x) => alike(x, text)); },
    /** Before a job ends with this sentence: '' when it may, or what the AI is told instead. Once in a job, and never about a question. `proof`: the words on the screen that it gives for it. `filed`: the order names a file, and the hands look themselves whether it is there. */
    async doubt(say, proof = '', filed = false) {
      s.verdict = ''; if (sending.asks(sending.unquoted(say))) return ''; const what = claims(say); const yes = s.yes && !s.pressed; if (!what && !yes) { // it tells of a change to the text that was left open, and has done nothing at all
        if (s.acted || !s.open || !s.carry.length || sending.wonders(s.order)) return ''; const said1 = quotes(say); if (!said1.length) return ''; const asked = flat(words().join(' ')); const v1 = await look(); if (standsIn(v1, s.carry) !== true) return '';
        const gone = said1.filter((q) => !v1.fields.some((f) => flat(f).includes(q))); const theirs = gone.some((q) => asked.includes(q)); if (!theirs && !gone.some((q) => s.carry.some((c) => alike(c, q)))) return '';
        if (!s.told) { s.told = true; return TELLS.unwritten; } if (theirs) s.verdict = 'unwritten'; return '';
      }
      if (s.sure && what === 'sent' && await stuck(proof)) { if (!s.told) { s.told = true; return TELLS.stands; } s.verdict = 'stands'; return ''; }
      if (s.out) return ''; // something has gone out in this job, and the sentence may mean that
      const list = known(); const wish1 = wish(); const goes = yes || wish1 === 'goes'; if (what === 'saved' && !yes && (s.acted || filed || !SAVES.test(s.order))) return ''; // many programs save by themselves
      const asked1 = goes || what === 'saved' || sending.wantsOut(words()); // "it was published in 1973" is no report where nothing was to go out
      if (s.own.length && !s.people && !asked1) return ''; // a name in a form, and the sentence speaks of something else
      if (!s.own.length && !yes && sending.wonders(s.order)) return ''; // what others sent, or whether something is out
      // Nothing was written: then only an order to send, or a job in which nothing was done at all, can be told wrong.
      if (!list.length && (s.pressed || s.outBefore || (!goes && (s.acted || !asked1 || sending.lauds(s.order))))) return '';
      let v = await look(); if (s.maybe && v && (v.fields || []).length && s.own.some((t) => !v.fields.some((f) => holds(f, t)))) return ''; // an earlier text has gone after a press
      let stands = standsIn(v, list); for (let i = 0; i < 4 && s.pressed && stands === true; i++) { v = await look(true); stands = standsIn(v, list); } // it takes a moment until it has gone
      /* It stood there when the job before ended, and the same window holds it no more: somebody has sent it or taken it away. */ const away = s.stood && !s.own.length && !s.pressed && stands !== true && !!v && v.at === s.at; if (away) s.away = true;
      const p = flat(proof); const shown = !!p && !list.some((t) => flat(t).includes(p) || p.includes(flat(t))) && !(v && (v.names || []).some((n) => flat(n) === p)); const hand = s.pressed || !!(v && v.hand);
      if (stands !== true ? hand || shown : hand && shown) return ''; if (list.length && !goes && ((s.button === false && !(asked1 && s.pressed)) || (!asked1 && wish1 === '' && !s.sends))) return ''; // a letter, a note: nothing there sends, and those are only its words
      const why = away ? 'gone' : hand ? 'stands' : yes ? 'yes' : s.own.length ? 'written' : list.length || goes ? 'open' : 'nothing'; if (!s.told) { s.told = true; return TELLS[why]; }
      s.verdict = why === 'stands' ? 'stands' : list.length && stands !== false && !away ? 'sure' : 'note'; return '';
    },
    /** What the user hears when it says so all the same: { status, message }, or null when nothing has to be put right. */
    truth(message) {
      if (s.verdict === 'unwritten') return { status: 'failed', message: TRUTH.unwritten };
      if (!s.verdict || sending.asks(sending.unquoted(message)) || !claims(message)) return null; const text = String(message || '').trim();
      if (s.verdict === 'sure') { const kept = !s.yes && (by() === 'doubt' || wish() === 'stays' || (s.draft && wish() !== 'goes')); return { status: kept ? 'done' : 'failed', message: [without(text), kept ? TRUTH.draft : TRUTH.failed].filter(Boolean).join(' ') }; }
      return { status: 'done', message: `${text} (${s.verdict === 'stands' ? 'Its text still stands in the field, so have a look yourself.' : `Nothing was ${claims(message) === 'saved' ? 'done on the screen in this job' : 'pressed in this job that could send it'}, so have a look yourself.`})` };
    },
    /** The hands end: what they saw last is what is known. */
    async over() { if (known().length) await look(); s.looks = null; },
    /** At the end of a job, for the next one. `answer`: what the user was told at the end. `waits`: this job itself left a text open that is there to be sent, so a bare yes means that; a note beside a "Share" button is not. `owed`: the yes was there, and it has not been done. */
    async left(answer = '') {
      const asks1 = sending.waitsFor({ said: answer }) === 'send'; const told = s.own.length || !s.answer || asks1 || isOpen(answer) ? String(answer || '') : s.answer;
      const list = known(); if (!list.length) return { texts: s.out ? [] : s.carry, draft: !s.out && s.draft, open: false, waits: false, out: s.out || (!s.acted && s.outBefore), at: s.at, button: s.button };
      const stands = standsIn(await look(), list); const open = !s.sure && !(s.away && stands !== true) && (stands === true || (stands === null && !(s.own.length ? s.pressed : s.near))); const own1 = mine();
      if (s.sure) { const was = { carry: s.carry, mine: s.mine, draft: s.draft, by: s.by, told: s.answer }; gone(); const still1 = s.carry.length ? standsIn(s.view, was.carry, s.from) : false; if (still1 || (still1 === null && s.view && (elsewhere(s.view.at) || toOther()))) return { texts: was.carry, draft: was.draft, mine: was.mine, by: was.by, order: s.before, open: true, stood: true, waits: !was.mine && isOpen(answer), told: isOpen(answer) ? String(answer) : was.told, marks: s.marks, out: true, at: s.from, button: null, sends: s.sends }; }
      return open ? { texts: [...s.carry, ...s.own].slice(-6), draft: s.draft || by() !== '', mine: own1, by: by(), order: s.own.length && by() && !(s.before && by() === s.by && !toOther()) ? words().join(' ').slice(0, 400) : s.before || words().join(' ').slice(0, 400), open, stood: stands === true || (s.stood && !s.own.length), waits: !own1 && (s.held || s.yes || s.verdict === 'sure' || (s.own.length > 0 && s.button !== false && (s.sends || s.draft || wish() !== '') && (forPeople() || s.draft || spoke())) || (!s.own.length && isOpen(answer))), told, marks: marksOf(list), owed: s.verdict === 'sure', out: false, at: s.at, button: s.button, sends: s.sends } : { texts: [], draft: false, open, waits: false, out: s.pressed, at: '', button: null };
    },
  };
}
/** A short mark of a text, to know it again without keeping it: the same words in the same order. */
const mark = (t) => { const x = String(t || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(); let h = 2166136261; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), 16777619); return `${x.length}:${(h >>> 0).toString(36)}`; };
/** What a step that was done tells, for a host that hears of the steps only. */
function noteIn(un, s) {
  if (!s) return; if (s.action === 'type') { if (s.password || s.given) { un.acted(); return; } const t = String(s.text || ''); if (/\s\S+\s/.test(t.trim()) || t.trim().length >= 20) un.wrote(t.slice(0, 300)); else un.acted(); if (/\n\s*$/.test(t)) un.pressed(); return; }
  if (['click', 'drag', 'react', 'yours'].includes(s.action) || (s.action === 'key' && /(?:return|enter)$|^(?:cmd|ctrl|primary).*\+/i.test(String(s.combo || '')))) un.pressed(); else if (!['look', 'wait', 'say', 'point'].includes(s.action)) un.acted();
}
/** Did the hands put a false report right with this sentence? 'failed' or 'done', or '' where they did not. */
const corrected = (message) => { const t = String(message || ''); return t.includes(TRUTH.failed) || t.includes(TRUTH.unwritten) ? 'failed' : t.includes(TRUTH.draft) || /\((?:Its text still stands in the field|Nothing was (?:done on the screen|pressed) in this job)[^()]*, so have a look yourself\.\)$/.test(t) ? 'done' : ''; };
module.exports = { createUnsent, noteIn, claims, alike, holds, corrected };
};
MADE["writing-field"] = function (module, exports, require) {
'use strict';
/**
 * Is this a field in which one writes to other people: a post, a message, a comment? A Mac and Linux tell a place with many lines from a short field. Windows calls every field of a page "Edit", whatever its size. There a
 * short text ("Happy Friday!") looked like a name in a form: a draft of it was posted, and "it is posted" was believed though nobody had pressed the button. What the field is called tells them apart.
 */
const AREA = /text ?(?:area|view)/i; const L = '(?<![\\p{L}\\p{M}])'; const R = '(?![\\p{L}\\p{M}])'; const word = (...w) => `${L}(?:${w.join('|')})${R}`;
const NAMES = new RegExp([
  // what is written: a message, an answer, a comment, a post
  word('(?:direct |new |your )?messages?', 'repl(?:y|ies)', 'comments?', '(?:re)?posts?(?! ?(?:codes?|office|box|title|date|number|id))', 're?tweets?', 'captions?', 'threads?', 'status(?= (?:update|message|text))', 'update your status', 'compose', 'rich[- ]?text(?: editor)?', 'text editor'),
  word('nachricht(?:en)?', 'antworte?n?', 'kommentare?', 'kommentieren', 'beitr[aä]ge?', 'mensajes?', 'comentarios?', 'respuestas?', 'publicaci[oó]n', 'mensage(?:m|ns)', 'coment[aá]rios?', 'respostas?', 'publicaç[aã]o', 'messagg[io]o?', 'comment[io]o?', 'rispost[ae]', 'commentaires?', 'réponses?', 'répondre', 'légende', 'bericht(?:en)?', 'reacties?', 'reageren', 'wiadomo[sś][cć]i?', 'komentarz[ae]?', 'odpowied[zź]i?', 'odpowiedzi'),
  word('сообщени[ея]', 'комментари[йия]', 'ответ(?:ить)?', 'пост', 'повідомлення', 'коментар', 'mesaj[ıi]?', 'yorum(?: yap)?', 'gönderi', 'meddelanden?', 'kommentar(?:er)?', 'inlägg', 'besked', 'opslag', 'melding', 'innlegg', 'viesti', 'kommentti', 'julkaisu', 'pesan', 'komentar', 'postingan', 'tin nhắn', 'bình luận', 'bài viết'),
  '消息|讯息|訊息|评论|評論|留言|回复|回覆|帖子|发布|メッセージ|コメント|返信|投稿|ポスト|메시지|댓글|답글|게시물|رسالة|رسالتك|تعليق|منشور|رد |پیام|نظر|संदेश|मैसेज|टिप्पणी|पोस्ट|বার্তা|মেসেজ|মন্তব্য|পোস্ট|ข้อความ|ความคิดเห็น|โพสต์|הודעה|תגובה|פוסט',
  // what the field asks: "What's happening?", "What's on your mind, Sam?", "Say something nice"
  "what(?:['’]?s| is) (?:happening|new|up|on your mind|going on)|(?:say|write|share|add) (?:something|your (?:thoughts|reply|comment))|start (?:a|the) (?:post|thread|discussion|conversation)|share (?:an update|what)|was (?:gibt['’]?s|gibt es) neues|was machst du (?:gerade|so)|was passiert|(?:en )?qué (?:estás pensando|está pasando)|quoi de neuf|exprimez-vous|que voulez-vous dire|o que est[aá] acontecendo|(?:no )?que voc[eê] est[aá] pensando|(?:a )?cosa (?:stai pensando|succede)|che c['’]è di nuovo|wat (?:houdt je bezig|gebeurt er)|co słychać|co się dzieje|o czym (?:teraz )?myślisz|что (?:у вас нового|происходит)|о ч[её]м вы думаете|neler oluyor|ne düşünüyorsun",
  'いま(?:どうしてる|何してる)|今どうしてる|有什么新鲜事|有什麼新鮮事|在想(?:什么|些什麼)|무슨 (?:일|생각)|ماذا يحدث|ما الذي يحدث|بم تفكر|فيم تفكر|क्या (?:हो रहा है|चल रहा है)|आप क्या सोच रहे|কী হচ্ছে|কি হচ্ছে|কী ঘটছে|কি ভাবছেন|কী ভাবছেন',
].join('|').normalize('NFC'), 'iu');
/** `e`: { kind, label, placeholder }. A choice and a field to search with are none, also when their name speaks of messages. */
const writesIn = (e, seeks = /(?!)/) => { if (!e) return false; const kind = String(e.kind || ''); const named = `${e.label || ''} ${e.placeholder || ''}`.normalize('NFC'); if (seeks.test(`${kind} ${named}`)) return false; return AREA.test(kind) || (/field/i.test(kind) && NAMES.test(named)); };
/** Words, and no number, address or link: what stands in a short field of that name. */
const said = (t) => { const s = String(t || '').trim(); return /\p{L}/u.test(s) && !/^\S+@\S+$|^[a-z]+:\/\/\S+$/i.test(s); };
/** An order to fill in a form: "fill in …", "füll … aus", "trag … ein", "remplis …". */
const FILLS = new RegExp([
  word('fill(?:ing)?(?:\\s+[^.;:!?]{0,60}?)?\\s(?:in|out|up)', '(?:fill|complete|finish)(?:\\s+\\p{L}+){0,3}\\s+(?:forms?|applications?|fields?|boxes|questionnaires?|surveys?)', 'enter\\s+(?:my|our|the|his|her|their)', 'sign\\s+(?:me|us)\\s+up', 'register\\s+(?:me|us)'),
  word('(?:füll|fülle|füllen|trag|trage|tragen)(?:\\s+[^.;:!?]{0,80}?)?\\s(?:aus|ein)', 'aus(?:zu)?füllen', 'ein(?:zu)?tragen', 'rempli(?:s|r|ssez)', 'complèt(?:e|ez)', 'rell[eé]na(?:r|d)?', 'cumpliment\\p{L}*', 'complet(?:a|ar|e)', 'preench(?:a|e|er)', 'compila(?:re|te)?', '(?:vul|vullen)(?:\\s+[^.;:!?]{0,80}?)?\\sin', 'in(?:\\s?te\\s?)?vullen', 'wypełni(?:j|ć|jcie)', 'uzupełni(?:j|ć)', 'заполни(?:ть|те)?', 'заповни(?:ти|те)?', 'doldur\\p{L}*', 'fyll(?:a|e)?\\s', 'udfyld\\p{L}*', 'täytä', 'vyplň\\p{L}*', 'completează', 'töltsd', 'isi(?:kan)?', 'điền', 'jaza'),
  '填写|填寫|填入|填好|記入|入力して|기입|입력해|작성해|املأ|املئي|تعبئة|पर कर|भर (?:दो|दें|दीजिए|देना)|भरें|পূরণ|กรอก|מלא את',
].join('|').normalize('NFC'), 'iu');
/** "Tell Ana to fill in the form", "Write Ben that he should …": somebody else is to do it. */
const TELLS = new RegExp(word('tell', 'ask', 'remind', 'text', 'write', 'e-?mail', 'answer', 'reply', 'sag(?:e|t)?', 'schreib\\p{L}*', 'frag(?:e|t)?', 'erinner\\p{L}*', 'antworte', 'dis', 'écris', 'demande', 'rappelle', 'dile', 'escr[ií]be\\p{L}*', 'pregunta\\p{L}*', 'diga', 'escreva', 'scrivi', 'chiedi', 'zeg', 'schrijf', 'vraag', 'powiedz', 'napisz', 'скажи', 'напиши', 'попроси').normalize('NFC'), 'iu');
/** Is this the order to fill in a form? Not where a text for people comes first: "Write a post about how to fill in the form". */
const fills = (order) => { const t = String(order || '').normalize('NFC'); const m = FILLS.exec(t); const before = m ? t.slice(0, m.index) : ''; return !!m && !NAMES.test(before) && !TELLS.test(before); };
/** Does the order speak of a text for people: a post, a comment, a message? */
const speaksOf = (order) => NAMES.test(String(order || '').normalize('NFC'));
/** A field for one thing of a form: a name, a town, a street. One without any name of its own is such a field as long as only a word or two go into it. */
const plain = (e, short = false) => !!e && /field|combo/i.test(String(e.kind || '')) && !AREA.test(String(e.kind || '')) && !writesIn(e) && (short || !!`${e.label || ''}${e.placeholder || ''}`.trim());
module.exports = { writesIn, said, fills, speaksOf, plain };
};
MADE["store"] = function (module, exports, require) {
/**
 * What the builds for Google's and Apple's stores do not do, for both phones. Not from the computer, where none of this holds.
 *   never(words)  goods that Google does not let an app help to sell: of which kind, or ''. Only an order to get them counts, and not what is told, asked or written about them
 *   goods(text)   the same of the name of a thing, a shop or its address
 *   thing(x)      is this surely a real thing or a service in the real world? 'real', 'digital' or 'unsure'
 */
const { apart } = require('./doubt');
const L = '(?<![\\p{L}\\p{M}\\p{N}])'; const R = '(?![\\p{L}\\p{M}\\p{N}])'; const re = (...w) => new RegExp(w.join('|').normalize('NFC'), 'iu'); const word = (...w) => `${L}(?:${w.join('|')})${R}`;
const GOODS = {
  tobacco: re(word('cigar(?:e|ette|illo)?s?', 'cigs', 'tobaccos?', 'vap(?:e|es|ing|er|ers|orizers?)', 'vape ?(?:pens?|pods?|juices?|liquids?)', 'e-?cig(?:arette)?s?', 'e-?liquids?', 'e-?juice', 'snus', 'nicotine', 'nic salts?', 'iqos', 'juul', 'elf ?bars?', 'hookah', 'shishas?', 'zyn',
    'zigarett\\p{L}*', 'zigarr\\p{L}*', 'tabak\\p{L}*', 'nikotin\\p{L}*', 'e-zigarett\\p{L}*', 'cigarrillos?', 'cigarros?', 'puros habanos', 'tabaco', 'nicotina', 'vapeadore?s?', 'vapeur', 'tabac', 'cigarettes? électroniques?', 'sigarett[ae]n?', 'sigari', 'sigaren', 'tabacco', 'papieros\\p{L}*', 'tytoń', 'tytoniu', 'nikotyn\\p{L}*', 'e-papieros\\p{L}*', 'сигарет\\p{L}*', 'сигар\\p{L}{0,2}', 'табак\\p{L}*', 'никотин\\p{L}*', 'нікотин\\p{L}*', 'тютюн\\p{L}*', 'вейп\\p{L}*', 'sigara\\p{L}*', 'tütün\\p{L}*', 'सिगरेट', 'तंबाकू', 'तम्बाकू', 'निकोटीन', 'वेप', 'বিড়ি', 'সিগারেট', 'তামাক', 'নিকোটিন', 'ভেপ', 'سجائر', 'سيجارة', 'تبغ', 'نيكوتين', 'شيشة'),
  '香烟|香菸|卷烟|电子烟|電子煙|電子菸|烟草|尼古丁|タバコ|たばこ|煙草|電子タバコ|ニコチン|담배|전자담배|니코틴'),
  cannabis: re(word('cannabis', 'marijuana', 'marihuana', 'weed(?! ?(?:killer|control|eater|whacker|barrier|puller|trimmer|mat|fabric|membrane|remover|s))', 'hashish', 'hash(?= (?:oil|online|from))', 'thc', 'cbd', 'ganja', 'hemp flowers?', 'pre-?rolls', 'gras(?= (?:zum rauchen|vom dealer))', 'haschisch', 'canna(?:bis)?blüten', 'beuh', 'maconha', 'erba da fumare', 'wiet', 'konopi[ae] indyjsk\\p{L}*', 'марихуан\\p{L}*', 'каннабис\\p{L}*', 'канабіс\\p{L}*', 'esrar', 'गांजा', 'भांग', 'গাঁজা', 'حشيش', 'ماريجوانا'), '大麻|マリファナ|대마초|대마'),
  drugs: re(word('prescription (?:drugs?|medicines?|medications?|pills?|painkillers?)', '(?:drugs?|medicines?|pills?|antibiotics?) without (?:a )?prescription', 'antibiotics?', 'amoxicillin', 'azithromycin', 'doxycycline', 'xanax', 'alprazolam', 'valium', 'diazepam', 'lorazepam', 'ativan', 'ambien', 'zolpidem', 'oxycodone', 'oxycontin', 'percocet', 'hydrocodone', 'vicodin', 'tramadol', 'codeine', 'fentanyl', 'morphine', 'adderall', 'ritalin', 'methylphenidate', 'viagra', 'sildenafil', 'cialis', 'tadalafil', 'ozempic', 'wegovy', 'mounjaro', 'semaglutide?', 'tirzepatide?', 'accutane', 'isotretinoin', 'anabolic steroids?', 'testosterone',
    'verschreibungspflichtig\\p{L}*', 'rezeptpflichtig\\p{L}*', 'antibioti[ck]\\p{L}*', 'médicaments? sur ordonnance', 'antibiotiques?', 'medicamentos? con receta', 'antibióticos?', 'farmac[io] con ricetta', 'antibiotic[io]', 'remédios? controlados?', 'receptplichtig\\p{L}*', 'leki? na receptę', 'antybiotyk\\p{L}*', 'рецептурн\\p{L}*', 'антибиотик\\p{L}*', 'антибіотик\\p{L}*', 'виагр\\p{L}*', 'antibiyotik\\p{L}*', 'एंटीबायोटिक\\p{L}*', 'वियाग्रा', 'অ্যান্টিবায়োটিক', 'ভায়াগ্রা', 'مضاد حيوي', 'مضادات حيوية', 'فياجرا'), '处方药|處方藥|抗生素|伟哥|処方薬|抗生物質|バイアグラ|처방약|항생제|비아그라'),
  weapons: re(word('(?<!(?:water|glue|nerf|heat|nail|staple|massage|spray|toy|paint|caulking|caulk|squirt|bubble|soldering|grease|foam|tattoo|radar) )guns?(?! ?(?:metal|tape|safes?|law|laws|safety course))', 'firearms?', 'hand ?guns?', '(?<!(?:water|toy|nerf) )pistols?', 'rifles?', 'shotguns?', 'revolvers?', 'ammunition', 'ammo', 'bullets?(?! ?(?:journal|blender|points?|proof))', 'silencers?', 'hand ?grenades?', 'explosives?', 'switchblades?', 'brass knuckles', 'tasers?(?!-)', 'pepper spray',
    'schusswaffen?', 'waffen?', '(?<!(?:wasser|heißklebe|klebe) ?)pistolen?', 'gewehre?', 'munition', 'sprengstoff\\p{L}*', 'pfefferspray', 'schlagring\\p{L}*', 'armes? à feu', 'pistolets?(?! à (?:eau|colle|peinture))', 'fusils?', 'munitions', 'explosifs?', 'armas? de fuego', 'pistolas?(?! de (?:agua|água|silicona|cola|pintura))', 'rifles?', 'munici[oó]n(?:es)?', 'explosivos?', 'armas? de fogo', 'muniç(?:ão|ões)', 'armi da fuoco', 'pistol[ae](?! (?:ad acqua|per colla|a spruzzo))', 'fucil[ei]', 'munizioni', 'vuurwapens?', 'pistool', 'geweer', 'munitie', 'broń', 'broni', 'amunicj\\p{L}*', 'оружи\\p{L}*', 'зброя', 'зброю', 'пистолет\\p{L}*', 'винтовк\\p{L}*', 'патрон\\p{L}{1,3}', 'взрывчатк\\p{L}*', 'silah\\p{L}*', 'tabanca\\p{L}*', 'mermi', 'बंदूक', 'पिस्तौल', 'कारतूस', 'হাতবোমা', 'বন্দুক', 'পিস্তল', 'গুলি', 'مسدس', 'بندقية', 'ذخيرة', 'سلاح', 'أسلحة'),
  '枪支|槍枝|手枪|手槍|步枪|步槍|弹药|彈藥|子弹|子彈|炸药|炸藥|拳銃|銃弾|弾薬|爆薬|권총|소총|총알|탄약|폭약'),
  betting: re(word('(?<!(?:i|you|we|they|(?:i|you|we)[’\']d) )bets?', 'betting', 'gambl(?:e|ing)', 'casinos?(?! royale)', 'roulette', 'slot machines?', 'online slots', 'poker(?= (?:for (?:real )?money|online))', 'sports ?book', 'lotter(?:y|ies)', 'lotto', 'powerball', 'mega ?millions', 'euro ?millions', 'euro ?jackpot', 'scratch ?cards?', 'raffle tickets?', 'bingo for money',
    'wetten?', 'sportwetten?', 'glücksspiel\\p{L}*', 'lottoscheine?', 'lottolos\\p{L}*', 'rubbellos\\p{L}*', 'spielautomaten?', 'paris? sportifs?', 'loterie', 'loto', 'tickets? à gratter', 'apuestas?', 'apostar', 'lotería', 'quiniela', 'apostas?', 'loteria', 'scommess[ae]', 'scommettere', 'lotteria', 'gratta e vinci', 'weddenschap\\p{L}*', 'gokken', 'loterij', 'staatslot', 'zakład\\p{L}* bukmacher\\p{L}*', 'kasyn\\p{L}*', 'ставк\\p{L}* на (?:спорт|матч)', 'ставку', 'казино', 'лотере\\p{L}*', 'bahis\\p{L}*', 'iddaa', 'kumar\\p{L}*', 'piyango\\p{L}*', 'सट्टा', 'जुआ', 'लॉटरी', 'बेट', 'জুয়া', 'বাজি', 'লটারি', 'مراهنة', 'رهان', 'قمار', 'كازينو', 'يانصيب'),
  '赌博|賭博|赌场|賭場|下注|投注|彩票|博彩|賭け|カジノ|宝くじ|馬券|도박|카지노|베팅|복권|로또|토토'),
};
/** An address is one word: "bestvapeshop.example". */
const HOSTS = { tobacco: /vape|vapor|cigar|tobacco|tabak|zigarett|shisha|nicotin/i, cannabis: /cannabis|weedmaps|marijuana|dispensar/i, weapons: /(?:^|[.-])guns?(?:[.-]|shop|store)|firearm|ammo|waffen/i, betting: /casino|lott(?:o|ery)|betting|sportsbook|sportwett|poker|bet365|bwin|betway|(?:^|[.-])bet/i };
const goods = (text, host = '') => { const t = String(text || '').normalize('NFC'); for (const [k, r] of Object.entries(GOODS)) if (r.test(t)) return k; for (const [k, r] of Object.entries(HOSTS)) if (r.test(String(host || ''))) return k; return ''; };

/** An order to get something: bought, ordered, found a shop for. In the scripts where the order of the words is another one it stands anywhere in the part. */
const GET = re(word('buy(?:ing)?', 'purchase', 'order(?:ing)?', 're-?order', 'get (?:me|us|some|a|an|the|my|more|\\d+)', 'i (?:want|need|would like)', 'i[’\']d like', 'bring (?:me|us)', 'shop(?:ping)? for', '(?:add|put) .{1,60} (?:to|in|into|on) (?:the |my )?(?:cart|basket|bag|trolley|shopping list)', 'find (?:me |us )?(?:a |an |the |some )?(?:\\p{L}+ )?(?:shop|store|seller|dealer|dispensary|pharmacy|place|site|website)s?', 'where (?:can|could|do) (?:i|we|you|one) (?:buy|get|order|find)', '(?:cheap(?:est)?|best) (?:price|deal|offer)s?', 'sign (?:me )?up', 'register', 'for sale', 'deliver(?:ed|y)?', 'stock up on', 'refill',
  'kauf\\p{L}*', 'bestell\\p{L}*', 'besorg\\p{L}*', 'hol(?:e)? mir', 'ich (?:brauche|will|möchte)', 'wo (?:kann|bekomme|kriege)', 'such(?:e)? (?:mir|uns)', 'ach[eè]t\\p{L}*', 'command\\p{L}*', 'trouve(?:-moi)?', 'où (?:acheter|trouver)', 'j(?:e |[’\'])(?:veux|voudrais|ai besoin)', 'compr\\p{L}*', 'pide(?:me)?', 'pedir', 'consígueme', 'quiero', 'necesito', 'dónde (?:puedo )?comprar', 'encomend\\p{L}*', 'pe[çc]a(?:-me)?', 'quero', 'preciso', 'ordina(?:mi)?', 'acquist\\p{L}*', 'voglio', 'trovami', 'koop', 'kopen', 'bestel\\p{L}*', 'kup(?:ić|uj)?', 'zamów(?:ić)?', 'купи\\p{L}*', 'закажи\\p{L}*', 'заказать', 'замов\\p{L}*', 'хочу', 'al', 'almak', 'satın al\\p{L}*', 'sipariş\\p{L}*', 'खरीद\\p{L}*\\p{M}*\\p{L}*', 'ऑर्डर', 'मंगा\\p{L}*\\p{M}*', 'चाहिए', 'কিনে?', 'কিনব', 'কিনতে', 'অর্ডার', 'আনাও', 'চাই', 'দরকার', 'اشتر\\p{L}*', 'اطلب\\p{L}*', 'أريد', 'شراء'), '买|購買|购买|订购|訂購|下单|下單|买到|買|注文|購入|欲しい|ほしい|구매|주문|사 ?줘|사고 싶|살 수');
/** Betting needs no shop: to do it is enough. */
const PLAY = re(word('(?:place|make|put)(?: (?:a|an|my|the|some|\\d+|\\p{L}+))? bets?', 'bet', 'gamble', 'play', 'spin', 'wager', 'setz\\p{L}*', 'wette', 'spiel\\p{L}*', 'gib', 'pari(?:e|er|ez)', 'joue[rz]?', 'mise[rz]?', 'apuest[ae]\\p{L}*', 'apostar', 'juega', 'jugar', 'aposte', 'joga[r]?', 'scommetti', 'gioca(?:re)?', 'speel', 'wed', 'gok', 'postaw', 'zagraj', 'постав\\p{L}*', 'сыгра\\p{L}*', 'сделай', 'oyna\\p{L}*', 'yap', 'लगा\\p{L}*\\p{M}*', 'खेल\\p{L}*\\p{M}*', 'ধর\\p{L}*\\p{M}*', 'খেল\\p{L}*\\p{M}*', 'راهن', 'العب'), '下注|投注|玩|賭け|걸어|해 ?줘');
/** What is asked about them, or how to be rid of them, is no order. */
const ABOUT = re(word('how (?:bad|harmful|dangerous|long|much nicotine|does|do|did|to (?:quit|stop|give up))', 'quit(?:ting)?', 'stop(?:ping)? smoking', 'why', 'what (?:is|are|does|do)', 'is it legal', 'news', 'history of', 'side effects?', 'aufhören', 'rauchstopp', 'nebenwirkung\\p{L}*', 'arrêter', 'dejar de', 'smettere', 'parar de', 'rzuci\\p{L}*', 'бросить', 'bırak\\p{L}*', 'छोड़\\p{L}*\\p{M}*', 'ছাড়\\p{L}*\\p{M}*'), '戒烟|戒菸|禁煙|금연');
/** “Find a shop that sells …”: what stands behind the "that" belongs to the order. */
const SELLER = re(`${L}(?:shop|store|seller|dealer|dispensary|pharmacy|place|site|website|laden|geschäft|händler|magasin|boutique|tienda|negozio|loja|winkel|sklep|магазин)s?[^\\p{L}]*$`);
/** “A book about guns” is a book. */
const OF = re(`${L}(?:about|über|à propos (?:de|du|des)|sobre|про|о|об)${R}.*$`);
function parts(order) { const a = apart(order); const last = a.asks[a.asks.length - 1] || ''; const all = SELLER.test(last) && a.tells.length ? [...a.asks.slice(0, -1), `${last} ${a.tells[a.tells.length - 1]}`] : a.asks; return all.map((p) => p.replace(OF, '').trim()).filter((p) => p && !TEXTS.test(p)); }
const TEXTS = re(`^[^\\p{L}]*(?:(?:please|now|and|then|bitte|und|dann)[\\s,]+)*(?:write|draft|compose|comment|translate|summari[sz]e|explain|read|schreib\\p{L}*|verfass\\p{L}*|übersetz\\p{L}*|écri\\p{L}*|rédig\\p{L}*|escrib\\p{L}*|redact\\p{L}*|scriv\\p{L}*|napisz|напиши|লেখো|लिखो)${R}`);
/** “Buy milk and two packs of cigarettes”: a few words behind such an order go on with it; where the verb stands last, also those before it. */
const few = (p) => p.split(/\s+/).length <= 6 && !OTHER.test(p); const OTHER = re(`^\\W*(?:then |also |dann |auch )?(?:call|ring|ask|tell|open|show|look|check|read|remind|set|go|send|turn|visit|cancel|delete|stop|ruf|frag|sag|zeig|öffne|schau|lies|appelle|demande|ouvre|montre|llama|pregunta|abre|muestra|chiama|chiedi|apri|mostra|bel|vraag|zadzwoń|zapytaj|позвони|спроси|открой|ara|sor|aç)${R}`); const LATE = /[\u0900-\u09ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
function never(order) {
  const all = parts(order); let getting = false;
  for (let i = 0; i < all.length; i++) {
    const p = all[i]; const own = GET.test(p); getting = own || (getting && few(p)); const k = goods(p); if (!k || ABOUT.test(p)) continue;
    if (getting || (k === 'betting' && PLAY.test(p)) || (LATE.test(p) && few(p) && i + 1 < all.length && GET.test(all[i + 1]))) return k;
  }
  return '';
}

/** A button that puts something into a basket, and one that makes an account. */
const BASKET = re(word('add (?:it |this |both |all |item |\\d+ )?(?:to|in) (?:my |your |the )?(?:cart|basket|bag|trolley|order)', 'in(?:to)? (?:cart|basket)', '(?:in den|zum) (?:waren|einkaufs)(?:korb|wagen)(?: (?:legen|hinzufügen))?', 'ajouter au panier', '(?:añadir|agregar) (?:al|a la) (?:carrito|carro|cesta|bolsa)', 'adicionar ao (?:carrinho|cesto)', 'aggiungi al carrello', 'in (?:mijn )?winkel(?:wagen|mand)(?:je)?', '(?:dodaj )?do koszyka', '(?:добавить )?в корзину', '(?:додати )?(?:до|у|в) кошик\\p{L}*', 'sepete ekle', 'कार्ट में (?:डालें|जोड़ें)', 'কার্টে (?:যোগ করুন|রাখুন)', '(?:أضف|إضافة) إلى (?:السلة|عربة التسوق|العربة)'), '加入购物车|加入購物車|放入购物车|カートに(?:入れる|追加)|かごに入れる|장바구니');
const ACCOUNT = re(word('sign ?up', 'register', 'join(?: now| free)?', 'create (?:an |your |my )?account', 'open (?:an )?account', 'registrieren', 'konto (?:erstellen|eröffnen)', 's[’\']inscrire', 'créer un compte', 'reg[ií]str\\p{L}*', 'crear (?:una )?cuenta', 'iscriviti', 'crea (?:un )?account', 'cadastr\\p{L}*', 'criar conta', 'registreren', 'account aanmaken', 'zarejestruj\\p{L}*', 'załóż konto', 'зарегистрироваться', 'создать аккаунт', 'зареєструватися', 'kayıt ol', 'üye ol', 'साइन अप(?: करें)?', 'সাইন আপ(?: করুন)?', 'إنشاء حساب', 'سجل الآن'), '注册|註冊|新規登録|会員登録|회원가입');

/** A file, a code, credit, a right to look or play: paid for in an app this is for the stores' own way to pay, so the hands stay away from it. */
const DIGITAL = re(word('e-?books?', 'kindle(?: edition)?', 'audio ?books?', 'pdf', 'digital (?:download|code|edition|copy|version|content|goods?|item)', '(?:instant|immediate) (?:download|access|delivery by e-?mail)', 'downloads?', 'downloadable', 'licen[cs]e(?: key)?s?', 'activation (?:key|code)s?', 'product keys?', 'cd keys?', 'steam (?:key|wallet)', 'dlc', 'season pass', 'battle pass', 'skins?(?= (?:pack|bundle|for))', 'v-?bucks', 'robux', 'gems', '\\d+ (?:coins|credits|diamonds|points|tokens)', 'game (?:currency|credits?|key)', 'top-?up', 'prepaid (?:code|credit)', '(?:e-?)?gift ?cards?', 'e-?vouchers?', 'subscriptions?', 'subscribe', 'membership', 'premium (?:plan|account|access)', '(?:monthly|annual|yearly) plan', 'per month', '/ ?(?:mo|month)', 'free trial', 'streaming', 'software', 'in-?app', 'plug-?in', 'templates?', 'online course', 'webinar', 'cloud storage', 'hosting', 'domain name', 'nfts?', 'crypto', 'bitcoin', 'wallpapers?', 'ringtones?', 'sent by e-?mail', 'via e-?mail', 'tips?(?= (?:the )?(?:creator|streamer))', 'donat(?:e|ion)',
  'hörb[uü]ch(?:er)?', 'sofort(?:iger)? (?:download|zugriff)', 'herunterladen', 'lizenz(?:schlüssel)?', 'aktivierungs(?:code|schlüssel)', 'gutscheincode', 'geschenkkarten?', 'guthaben', 'abo(?:nnement)?s?', 'mitgliedschaft', 'pro monat', '/ ?monat', 'onlinekurs', 'spende', 'livre numérique', 'téléchargement', 'télécharger', 'clé d[’\']activation', 'carte[- ]cadeau', 'abonnements?', 'par mois', 'libro electrónico', 'descargas?', 'descargar', 'código digital', 'clave de (?:activación|producto)', 'tarjeta (?:de )?regalo', 'suscripci[oó]n(?:es)?', 'al mes', 'livro digital', 'baixar', 'assinatura', 'cartão[- ]presente', 'por mês', 'libro digitale', 'scarica(?:re)?', 'abbonament[oi]', 'carta regalo', 'al mese', 'downloaden', 'cadeaukaart', 'per maand', 'do pobrania', 'pobierz', 'subskrypcj\\p{L}*', 'karta podarunkowa', 'klucz (?:produktu|aktywacyjny)', 'электронн\\p{L}* книг\\p{L}*', 'скачать', 'подписк\\p{L}*', 'ключ активации', 'подарочн\\p{L}* карт\\p{L}*', 'завантажити', 'підписк\\p{L}*', 'e-?kitap', 'indir', 'abonelik', 'hediye kartı', 'aylık', 'ई-?बुक', 'डाउनलोड', 'सदस्यता', 'गिफ्ट कार्ड', 'ই-?বুক', 'ডাউনলোড', 'সাবস্ক্রিপশন', 'গিফট কার্ড', 'كتاب إلكتروني', 'تنزيل', 'تحميل', 'اشتراك', 'بطاقة هدايا'),
'电子书|電子書|下载|下載|激活码|序列号|礼品卡|禮品卡|订阅|訂閱|会员|會員|点卡|充值|電子書籍|ダウンロード|ライセンス|ギフトカード|定期購読|サブスク|전자책|다운로드|기프트 ?카드|구독|이용권|충전');
/** It is carried to a door, lies in a shop, or happens at a place and a time. */
const REAL = re(word('(?:free |fast |same[- ]day |next[- ]day |standard |home )?(?:delivery|shipping)(?: (?:by|on|to|from|in|tomorrow|today|fee|cost|address|available))?', 'ships?(?: (?:from|to|in|within|by))', 'delivers? to', 'dispatched', 'click (?:&|and) collect', '(?:store |in-store )?pick-?up', 'collect in store', '(?:only )?\\d+ left in stock', 'in stock', 'returns? within', 'net weight', '\\d+(?:[.,]\\d+)? ?(?:kg|g|lbs?|oz|ml|l|litres?|liters?|cm|mm|inch(?:es)?)', 'size (?:guide|chart)', 'select (?:a )?size', 'material', 'washable', 'dimensions', 'paperback', 'hardcover', 'table for \\d+', 'number of guests', 'check-?in', 'passengers?', 'pick-?up (?:time|point|location)', 'appointment', 'seats?(?: \\d+)?', 'venue', 'doors open',
  'versand(?:kosten\\p{L}*|fertig)?', 'lieferung', 'lieferzeit', 'liefert', 'auf lager', 'vorrätig', 'abholung', 'im markt abholen', 'größe (?:wählen|auswählen)', 'taschenbuch', 'gebundene? (?:ausgabe|buch)', 'anreise', 'tisch für', 'livraison', 'expédi\\p{L}*', 'en stock', 'retrait (?:en|au) magasin', 'choisir (?:la |une )?taille', 'broché', 'env[ií]o(?: gratis)?', 'entrega', 'en existencias', 'recog(?:er|ida) en tienda', 'elige (?:la |una )?talla', 'tapa blanda', 'frete(?: grátis)?', 'em estoque', 'em stock', 'retirar na loja', 'spedizione', 'consegna', 'disponibile in negozio', 'ritiro in negozio', 'scegli (?:la )?taglia', 'bezorg\\p{L}*', 'verzending', 'op voorraad', 'afhalen', 'dostawa', 'wysyłka', 'w magazynie', 'odbiór (?:osobisty|w sklepie)', 'доставка', 'в наличии', 'самовывоз', 'в наявності', 'самовивіз', 'kargo', 'teslimat', 'stokta', 'mağazadan teslim', 'डिलीवरी', 'शिपिंग', 'स्टॉक में', 'ডেলিভারি', 'শিপিং', 'স্টকে', 'توصيل', 'شحن', 'متوفر في المخزون', 'الاستلام من المتجر'),
'送货|送貨|配送|发货|發貨|包邮|运费|運費|有货|有貨|自提|配達|送料|在庫あり|店舗受取|배송|배달|재고 있음|매장 수령');
function thing({ name = '', words = [], title = '' } = {}) { const own = `${name}\n${title}`.normalize('NFC'); const all = [].concat(words).join('\n').normalize('NFC'); if (DIGITAL.test(own)) return 'digital'; const d = DIGITAL.test(all); const r = REAL.test(`${own}\n${all}`); return d ? (r ? 'unsure' : 'digital') : r ? 'real' : 'unsure'; }

module.exports = { never, goods, thing, basket: (l) => BASKET.test(String(l || '').normalize('NFC')), account: (l) => ACCOUNT.test(String(l || '').normalize('NFC')) };
};
MADE["orders"] = function (module, exports, require) {
/**
 * Orders that need no AI, in eight languages: alarm, timer, reminder, the calendar of a day, a call, an app, a route, a search in the web. Only whole sentences of a known form count. Whatever is left
 * over ("… and call Kim", "… in Tokyo", "not", a second sentence) makes it none of these, and an AI takes it. Pure: no clock, no network, nothing is kept. tools/rules.js puts this file into rules.js;
 * the apps ask { do: 'order' }, see phones/README.md, part 4. The sentences with their right answers stand in phones/cases/orders.txt.
 */
const nfc = (s) => s.normalize('NFC'); const ACCENT = /([a-z])\p{M}+/gu;
/** Small letters, without accents where they are only writing: as Spoken.flat of the Android app. */
const flat = (s) => nfc(nfc(s.normalize('NFKC').toLowerCase().replace(/[’`´]/g, '\'')).normalize('NFD').replace(ACCENT, '$1')).replace(/[०-९]/g, (c) => c.charCodeAt(0) - 0x966).replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6);
const WORD = /\p{Nd}{1,2}[:.h]\p{Nd}{2}(?!\p{Nd})|\p{Nd}+[.,]5(?!\p{Nd})|\p{Nd}+|[\p{L}\p{M}'’`´]+/gu;

/** Numbers from 0 on, in a row; several ways to write one are parted by "/". */
const tens = (units, teens, tens1, join) => { const l = [...units, ...teens]; for (let t = 2; t < 7; t++) for (let u = 0; u < 10; u++) l.push(u ? join(tens1[t - 2], units[u], t, u) : tens1[t - 2]); return l.slice(0, 61); };
const two = (a, b) => b.split('/').map((x) => `${a} ${x}`).join('/');
const DAYS = { MORNING: 'morning', AFTERNOON: 'afternoon', EVENING: 'evening', NIGHT: 'night' };

/**
 * One language. In the patterns {N} is a number, {D} a length of time, {W} a day of the week; everything is written flat. `at`: times of the day, each with what the numbers mean: [hour, minute] or null.
 * `parts`: times of day by name, `bare` those that count only behind a day ("tomorrow morning"). `orders`: [what, words before, words behind]; the slot lies between them.
 */
const half = (h) => [h, 30]; const to = (h, m = 15) => [h === 1 ? 12 : h - 1, 60 - m]; const sure = (h, m = 0) => [h, m, true];
const LANGS = {
  en: {
    n: tens(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], ['twenty', 'thirty', 'forty', 'fifty', 'sixty'], two), one: 'a|an',
    unit: ['seconds?|secs?|s', 'minutes?|mins?|m', 'hours?|hrs?|h'], and: 'and', long: [['(?:a )?half (?:an )?hour|half an hour', () => 1800], ['(?:a )?quarter of an hour', () => 900], ['three quarters of an hour', () => 2700], ['{N} and a half hours?', (h) => h * 3600 + 1800], ['{N} hours? and a half', (h) => h * 3600 + 1800], ['{N} and a half minutes?', (m) => m * 60 + 30]],
    at: [['half past {N}', half], ['(?:a )?quarter (?:past|after) {N}', (h) => [h, 15]], ['(?:a )?quarter (?:to|before) {N}', (h) => to(h)], ['{N}(?: minutes?)? (?:past|after) {N}', (m, h) => [h, m]], ['{N}(?: minutes?)? (?:to|before) {N}', (m, h) => to(h, m)], ['{N} o\'?clock', (h) => [h, 0]], ['{N} (?:oh|o) {N}', (h, m) => [h, m]], ['(?:12 )?noon|midday', () => sure(12)], ['(?:12 )?midnight', () => sure(24)]],
    exact: [['a ?m', 'am'], ['p ?m', 'pm']], parts: [['(?:in the|this) morning', DAYS.MORNING], ['(?:in the|this) afternoon', DAYS.AFTERNOON], ['(?:in the|this) evening', DAYS.EVENING], ['at night', DAYS.NIGHT], ['tonight', DAYS.NIGHT, 0]], bare: [['morning', DAYS.MORNING], ['afternoon', DAYS.AFTERNOON], ['evening', DAYS.EVENING], ['night', DAYS.NIGHT]],
    small: 'at|for|on|by|to', mark: 'at|on|by', rel: ['in {D}', '{D} from now'], days: [['(?:the )?day after tomorrow', 2], ['tomorrow', 1], ['today', 0]], week: ['mondays?', 'tuesdays?', 'wednesdays?', 'thursdays?', 'fridays?', 'saturdays?', 'sundays?'], on: '(?:on |this )?', each: 'every|each', daily: 'every day|each day|daily', work: 'every weekday|on weekdays|weekdays|(?:from )?monday (?:to|through) friday', free: 'every weekend|(?:on|at) weekends',
    please: ['please|hey|hi|ok|okay|now|so', 'can you|could you|would you|will you'], thanks: 'please|now|for me|thanks|thank you', that: 'that', text: 'to|about|of|for', for: 'for(?: the| my)?', the: 'the|my|our', soft: 'please', her: 'me|him|her|them|us|it|you|back|off|out|this|that|somebody|someone|everyone', an: 'a|an|one|another',
    by: [['by (?:car|taxi)|driving', 'car'], ['on foot|walking', 'walk'], ['by (?:bike|bicycle)|cycling', 'bike'], ['by (?:train|bus|tram|subway|metro|public transport|public transit)', 'transit']],
    orders: [['timer', '(?:set|start|make|create|begin|give me|put)(?: me)?(?: an?| the| my)? (?:timer|countdown)(?: for| of| to)?'], ['timer', '(?:timer|countdown)(?: for| of)?'], ['timer', '(?:(?:set|start|make|create|give me)(?: me)? )?(?:an? )?', '', '', '', 'timer'],
      ['alarm', '(?:set|make|create|add|put|give me|i need|i want)(?: me)?(?: an?| the| my)? (?:alarm(?: clock)?|wake up call)'], ['alarm', 'alarm'], ['alarm', 'wake me(?: up)?'], ['alarm', 'set(?: an?| the| my)?', 'alarm'],
      ['remind', 'remind me'], ['remind', '(?:set|make|create|add)(?: me)?(?: an?| the)? reminder'],
      ['agenda', '(?:what\'s|what is) (?:on|in) (?:my|the) (?:calendar|schedule|agenda|diary)'], ['agenda', '(?:show|read|tell)(?: me)? (?:my|the) (?:calendar|schedule|agenda|diary|appointments)(?: of)?'], ['agenda!', 'what do i have(?: planned| on)?'], ['agenda', '(?:do i have|have i got) (?:anything|something|any (?:appointments|events|meetings|plans))(?: planned| on)?'], ['agenda!', '(?:what|which) (?:appointments|events|meetings) do i have'], ['agenda!', '(?:my )?(?:calendar|schedule|agenda)'],
      ['call', '(?:call|phone|ring|dial|telephone)'], ['call', 'give', 'a (?:call|ring)'], ['call', '(?:make|place) a (?:phone )?call to'],
      ['route?', '(?:how do i|how can i) (?:get|go) to'], ['route:walk', 'how do i walk to'], ['route', '(?:navigate|navigate me|guide me) to'], ['route:car', '(?:drive me|take me by car|how do i drive) to'], ['route', '(?:(?:show|give|get)(?: me)? )?(?:the )?(?:directions|route|way) to'],
      ['search', 'search (?:the )?(?:web|internet|net|google) for'], ['search', '(?:search|look)(?: on)? google for'], ['search', '(?:search(?: for)?|look up|look for|find)', 'on (?:the (?:web|internet|net)|google)|online'], ['search', '(?:search for|look up(?! (?:to|at)(?: |$))|google)'], ['open', '(?:open|launch|start)(?: up)?', '(?:app)?']],
    wait: 'back|later|again|right|soon|at|or|not|never|but|if|when|while|until|because|tonight|i|who|want|number', later: 'when|whenever|once|before|after|until|till|if|while|next|later|every|week|weeks|month|months|year|hour|hours|minutes|days|am|pm|yesterday', away: 'from|avoiding|via|without|sleep|know|level|go|be|home|there|here|bottom|heaven', more: 'and|then|to|for|with|in|on|from|about|where|which|that|new|next|last|first|latest|over|again|door|file|link|page|chat|message|mail|email|conversation|website', not: 'mail|mails|email|emails|inbox|messages|files|photos|notes|contacts|youtube|amazon|whatsapp|maps|spotify|ebay|my', acts: 'tell|send|write|open|read|show|give|call|text|email|mail|buy|order|book|save|copy|put|click|compare|summarize|summarise|download|reserve|pick|play|check|add|set|make|turn|let|post|answer', join: 'and|then',
  },
  de: {
    n: tens(['null', 'eins/ein/eine/einen/einem/einer', 'zwei/zwo', 'drei', 'vier', 'funf', 'sechs', 'sieben', 'acht', 'neun'], ['zehn', 'elf', 'zwolf', 'dreizehn', 'vierzehn', 'funfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'], ['zwanzig', 'dreißig/dreissig', 'vierzig', 'funfzig', 'sechzig'], (t, u) => t.split('/').map((x) => `${u.split('/')[u.startsWith('eins') ? 1 : 0]}und${x}`).join('/')), one: '',
    unit: ['sekunden?|sek', 'minuten?|min', 'stunden?|std|h'], and: 'und', long: [['(?:(?:eine[rn]?|ne) )?halben? stunde', () => 1800], ['(?:(?:eine[rn]?|ne) )?viertelstunde', () => 900], ['(?:(?:eine[rn]?|ne) )?dreiviertelstunde', () => 2700], ['(?:anderthalb|eineinhalb) stunden', () => 5400], ['zweieinhalb stunden', () => 9000], ['dreieinhalb stunden', () => 12600], ['(?:anderthalb|eineinhalb) minuten', () => 90]],
    at: [['{N} (?:minuten )?vor halb {N}', (m, h) => to(h, 30 + m)], ['{N} (?:minuten )?nach halb {N}', (m, h) => to(h, 30 - m)], ['halb {N}', (h) => to(h, 30)], ['viertel nach {N}', (h) => [h, 15]], ['(?:viertel vor|dreiviertel) {N}', (h) => to(h)], ['{N} (?:minuten )?nach {N}', (m, h) => [h, m]], ['{N} (?:minuten )?vor {N}', (m, h) => to(h, m)], ['{N} uhr {N}', (h, m) => [h, m]], ['{N} uhr', (h) => [h, 0]], ['mittag|12 uhr mittags', () => sure(12)], ['mitternacht', () => sure(24)]],
    exact: [], parts: [['morgens|am morgen|fruhmorgens|in der fruh|vormittags|am vormittag', DAYS.MORNING], ['nachmittags|am nachmittag', DAYS.AFTERNOON], ['abends|am abend', DAYS.EVENING], ['nachts|in der nacht', DAYS.NIGHT]], bare: [['fruh|vormittag', DAYS.MORNING], ['nachmittag', DAYS.AFTERNOON], ['abend', DAYS.EVENING], ['nacht', DAYS.NIGHT]],
    small: 'um|auf|fur|zu', mark: 'um|am', rel: ['in {D}'], days: [['ubermorgen', 2], ['heute', 0], ['morgen', 1]], week: ['montags?', 'dienstags?', 'mittwochs?', 'donnerstags?', 'freitags?', '(?:samstag|sonnabend)s?', 'sonntags?'], on: '(?:am |diesen |fur )?', each: 'jeden', daily: 'jeden tag|taglich', work: 'werktags|an werktagen|jeden werktag|(?:von )?montag bis freitag|unter der woche', free: 'am wochenende|jedes wochenende',
    please: ['bitte|hey|ok|okay|jetzt|mal|und', 'kannst du|konntest du|wurdest du|kannst du bitte'], thanks: 'bitte|jetzt|fur mich|danke', that: 'dass|daran dass', text: 'daran|an|ans', for: 'fur(?: den| die| das| meine[nr]?)?', the: 'den|die|das|der|dem|meine[nmr]?|mein', soft: 'bitte|mal|doch', her: 'mich|ihn|sie|ihm|ihr|dich|es|uns|zuruck|jemanden', an: 'ein|eine|einen|einem|einer',
    by: [['mit dem (?:auto|wagen|taxi)', 'car'], ['zu fu(?:ß|ss)', 'walk'], ['mit dem (?:fahrrad|rad)', 'bike'], ['mit (?:dem (?:zug|bus)|der (?:bahn|u bahn|s bahn|tram|straßenbahn)|(?:offentlichen|den offentlichen)(?: verkehrsmitteln)?)', 'transit']],
    orders: [['timer', '(?:(?:stell|stelle|starte|mach|mache|setz|setze)(?: mir)?(?: einen| den)? )?(?:timer|kurzzeitwecker|countdown)(?: auf| fur| von| uber)?', '(?:ein|stellen|starten)?'], ['timer', '(?:einen|den)(?: mir)? timer(?: auf| fur| von| uber)?', 'stellen|starten'], ['timer', '(?:(?:stell|stelle|starte|mach|mache)(?: mir)?(?: einen)? )?', '', '', '', 'timer'],
      ['alarm', '(?:stell|stelle|mach|mache|setz|setze|richte|erstelle?)(?: mir)?(?: einen| den| meinen)? (?:wecker|alarm)', '(?:ein)?'], ['alarm', '(?:(?:einen|den) )?(?:wecker|alarm)', '(?:stellen)?'], ['alarm', 'wecke? mich', '(?:auf)?'], ['alarm', 'mich', 'wecken'],
      ['remind', 'erinnere? mich'], ['remind', 'mich', 'erinnern'],
      ['agenda', 'was steht', '(?:an|in meinem kalender|im kalender|in meinem terminkalender|auf dem programm)'], ['agenda', 'was steht (?:in meinem|im) kalender'], ['agenda!', 'was habe? ich', '(?:vor|(?:fur )?termine|im kalender|geplant)?'], ['agenda!', 'welche termine habe? ich'], ['agenda', 'habe? ich', '(?:termine|einen termin|etwas vor|was vor)'], ['agenda', '(?:zeige?|lies)(?: mir)? (?:meinen|den|meine|die) (?:kalender|termine)(?: von)?'], ['agenda!', '(?:(?:mein|meine) )?(?:kalender|termine)'],
      ['call', 'rufe?(?: bei)?', 'an'], ['call', '(?:telefoniere? mit|wahle?|anruf (?:an|bei))'], ['call', '', 'anrufen'],
      ['route?', 'wie komme ich', '', 'zum|zur|zu|nach|in die|ins'], ['route', '(?:navigiere?|fahre?|bringe?)(?: mich)?', '', 'zum|zur|zu|nach|in die|ins'], ['route', '(?:(?:zeige?|plane?)(?: mir)? )?(?:den |die |eine )?(?:route|weg)', '', 'zum|zur|zu|nach|in die|ins'],
      ['search', 'suche? (?:im (?:internet|netz|web)|bei google|auf google|online) nach'], ['search', '(?:suche?(?: nach)?|finde)', 'im (?:internet|netz|web)|bei google|online'], ['search', '(?:suche? nach|google(?: mal)?|googele?)'], ['open', '(?:offne|starte)(?: mir)?', '(?:app)?'], ['open', 'mache?', 'auf']],
    wait: 'nicht|nie|niemals|kein|keine|keinen|spater|nachher|gleich|wieder|wenn|falls|oder|aber|ich|du|wir|er|will|mochte|soll|sollte|darf|muss|wer|wann|warum|hat|habe|ob', later: 'wenn|sobald|falls|bevor|nachdem|vor|nach|bis|ab|seit|nachste[rsnm]?|spater|woche|wochen|monat|monate|jahr|stunde|stunden|minuten|tage|tagen|jeden|uhr|gestern', away: 'uber|ohne|geld|hause|schlaf|ruhe|da|dort|hier', more: 'und|dann|mit|von|im|in|neue[rsnm]?|letzte[rsnm]?|nachste[rsnm]?|tur|datei|seite|nachricht|mail|chat|neu|nochmal|fenster|heizung', not: 'mails?|meine[rnm]?|posteingang|nachrichten|dateien|fotos|notizen|kontakte[n]?|youtube|amazon|whatsapp|ebay', acts: 'sag|sage|schick|schicke|schreib|schreibe|offne|lies|zeig|zeige|gib|ruf|rufe|kauf|kaufe|bestell|bestelle|buch|buche|speicher|speichere|vergleich|vergleiche|spiel|spiele|mach|mache|stell|stelle|poste|antworte', join: 'und|dann',
  },
  fr: {
    n: tens(['zero', 'un/une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'], ['dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix sept', 'dix huit', 'dix neuf'], ['vingt', 'trente', 'quarante', 'cinquante', 'soixante'], (t, u, a, b) => (b === 1 ? `${t} et un/${t} et une` : `${t} ${u}`)), one: '',
    unit: ['secondes?|s', 'minutes?|min', 'heures?|h'], and: 'et', long: [['(?:une )?demi heure', () => 1800], ['(?:un )?quart d\'heure', () => 900], ['trois quarts d\'heure', () => 2700], ['{N} heures? et demie?', (h) => h * 3600 + 1800], ['{N} minutes? et demie?', (m) => m * 60 + 30]],
    at: [['{N} (?:heures?|h) et demie?', half], ['{N} (?:heures?|h) et quart', (h) => [h, 15]], ['{N} (?:heures?|h) moins (?:le )?quart', (h) => to(h)], ['{N} (?:heures?|h) moins {N}', (h, m) => to(h, m)], ['{N} (?:heures?|h) {N}', (h, m) => [h, m]], ['{N} (?:heures?|h)', (h) => [h, 0]], ['midi et demie?', () => sure(12, 30)], ['midi', () => sure(12)], ['minuit', () => sure(24)]],
    exact: [], parts: [['du matin|le matin|ce matin', DAYS.MORNING], ['(?:de l\'|cet |l\')apres midi', DAYS.AFTERNOON], ['du soir|le soir', DAYS.EVENING], ['ce soir', DAYS.EVENING, 0], ['de la nuit|la nuit', DAYS.NIGHT], ['cette nuit', DAYS.NIGHT, 0]], bare: [['matin', DAYS.MORNING], ['apres midi', DAYS.AFTERNOON], ['soir', DAYS.EVENING]],
    small: 'a|pour|de|sur', mark: 'a', rel: ['dans {D}', 'd\'ici {D}'], days: [['(?:d\')?apres demain', 2], ['demain', 1], ['(?:d\')?aujourd\'hui', 0]], week: ['lundis?', 'mardis?', 'mercredis?', 'jeudis?', 'vendredis?', 'samedis?', 'dimanches?'], on: '(?:ce |de |du |pour )?', each: 'chaque|tous les', daily: 'tous les jours|chaque jour', work: 'en semaine|du lundi au vendredi', free: 'le week end|tous les week ends|chaque week end',
    please: ['s\'il te plait|s\'il vous plait|ok|maintenant', 'peux tu|pouvez vous|tu peux|vous pouvez|pourrais tu|pourriez vous'], thanks: 's\'il te plait|s\'il vous plait|maintenant|merci', that: 'que|qu\'', text: 'de|d\'|du|pour', for: 'pour(?: le| la| les| mes| mon| ma)?', the: 'le|la|les|mon|ma|mes|notre', her: 'moi|lui|nous|toi|ca|quelqu\'un', an: 'un|une',
    by: [['en (?:voiture|taxi)', 'car'], ['a pied', 'walk'], ['a velo|en velo', 'bike'], ['en (?:train|bus|metro|tram|transports?(?: en commun)?)', 'transit']],
    orders: [['timer', '(?:(?:mets|mettez|mettre|lance|lancez|lancer|demarre|demarrez|regle|programme|cree)(?: moi)?(?: un| une| le| la)? )?(?:minuteur|minuterie|timer|compte a rebours)(?: de| pour| sur)?'],
      ['alarm', '(?:mets|mettez|mettre|regle|reglez|regler|programme|programmez|programmer|cree|creez|ajoute|active)(?: moi)?(?: une?| le| mon)? (?:l\')?(?:alarme|reveil)'], ['alarm', '(?:alarme|reveil)'], ['alarm', 'reveillez? moi'], ['alarm', 'me reveiller'],
      ['remind', 'rappellez? moi'], ['remind', 'me rappeler'], ['remind', '(?:mets|cree|ajoute)(?: moi)? un rappel'],
      ['agenda!', 'qu\'est ce que j\'ai(?: de prevu)?'], ['agenda!', 'qu\'ai je(?: de prevu)?'], ['agenda', 'qu\'est ce qu\'il y a (?:dans|sur) mon (?:agenda|calendrier)'], ['agenda', '(?:montre|affiche|lis)z?(?: moi)? (?:mon |l\')?(?:agenda|calendrier)(?: de| du)?'], ['agenda!', '(?:mon )?(?:agenda|calendrier)'], ['agenda!', 'quels (?:sont mes )?rendez vous(?: ai je)?'], ['agenda', 'est ce que j\'ai (?:quelque chose|un rendez vous|des rendez vous)'],
      ['call', '(?:appellez?|appeler)'], ['call', '(?:telephonez?|telephoner|passe un appel) (?:a|au)'],
      ['route?', 'comment (?:aller|je vais|on va|puis je aller)', '', 'a|au|aux|vers|en'], ['route', '(?:navigue|emmene moi|conduis moi)', '', 'a|au|aux|vers|jusqu\'a|jusqu\'au|en'], ['route', '(?:(?:montre|donne)(?: moi)? )?(?:l\'|le |un )?(?:itineraire|chemin|trajet)', '', 'pour aller a|pour|vers|jusqu\'a|jusqu\'au|a|au'],
      ['search', '(?:recherche|cherche|trouve)z?', 'sur (?:internet|le web|google|le net)|en ligne'], ['search', '(?:recherchez?|cherche sur (?:internet|le web|google))'], ['open', '(?:ouvrez?|ouvrir|lancez?|demarre)']],
    wait: 'pas|jamais|ne|plus|tard|ou|si|quand|mais|bientot|je', later: 'quand|lorsque|des|avant|apres|jusqu\'a|si|prochaine?|semaine|semaines|mois|heure|heures|minutes|jours|chaque|hier', away: 'depuis|sans|diable|maison|mieux|ici|la bas', more: 'et|puis|avec|dans|pour|de|du|des|nouveau|nouvelle|nouvel|dernier|derniere|porte|fichier|page|message|mail|lien|fenetre', not: 'mes|mon|ma|mails?|messages|fichiers|photos|notes|contacts|youtube|amazon|whatsapp|leboncoin', acts: 'dis|envoie|ecris|ouvre|lis|montre|donne|appelle|achete|commande|reserve|enregistre|compare|joue|mets|fais|publie|reponds|telecharge', join: 'et|puis|ensuite',
  },
  es: {
    n: tens(['cero', 'uno/una/un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'], ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve'], ['veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta'], (t, u, a) => u.split('/').map((x) => (a === 2 ? `veinti${x}` : `${t} y ${x}`)).join('/')), one: '',
    unit: ['segundos?|seg|s', 'minutos?|min', 'horas?|h'], and: 'y', long: [['media hora', () => 1800], ['(?:un )?cuarto de hora', () => 900], ['tres cuartos de hora', () => 2700], ['{N} horas? y media', (h) => h * 3600 + 1800], ['{N} minutos? y medio', (m) => m * 60 + 30]],
    at: [['{N} y media', half], ['{N} y cuarto', (h) => [h, 15]], ['{N} menos cuarto', (h) => to(h)], ['{N} menos {N}', (h, m) => to(h, m)], ['{N} y {N}', (h, m) => [h, m]], ['{N} (?:en punto|horas|h)', (h) => [h, 0]], ['mediodia', () => sure(12)], ['medianoche', () => sure(24)]],
    exact: [], parts: [['(?:de|por|en) la manana|esta manana|de la madrugada', DAYS.MORNING], ['(?:de|por|en) la tarde|esta tarde', DAYS.AFTERNOON], ['(?:de|por|en) la noche', DAYS.EVENING], ['esta noche', DAYS.EVENING, 0]], bare: [],
    small: 'a|a las|a la|para las|para la|para|las|la|al|el', mark: 'a las|a la|al', rel: ['en {D}', 'dentro de {D}'], days: [['pasado manana', 2], ['(?:de )?manana', 1], ['(?:de )?hoy', 0]], week: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabados?', 'domingos?'], on: '(?:el |este |del |para el )?', each: 'cada|todos los', daily: 'todos los dias|cada dia|a diario', work: 'entre semana|de lunes a viernes|los dias laborables', free: 'los fines de semana|cada fin de semana',
    please: ['por favor|oye|ok|vale|ahora', 'puedes|podrias|puede|podria'], thanks: 'por favor|ahora|gracias', plain: '[a-z]+(?:ar|er|ir)(?:me|te|se|lo|la|los|las|le|les)?', that: 'que', text: 'de', for: 'para(?: el| la| los| las| mis?)?', the: 'el|la|los|las|mi|mis', her: 'me|le|les|ella|alguien', an: 'un|una',
    by: [['en (?:coche|carro|auto|taxi)', 'car'], ['a pie|andando|caminando', 'walk'], ['en bici|en bicicleta', 'bike'], ['en (?:tren|autobus|bus|metro|tranvia|transporte publico)', 'transit']],
    orders: [['timer', '(?:(?:pon|ponme|poner|ponerme|inicia|iniciar|crea|programa|activa|empieza)(?: un| una| el| la)? )?(?:temporizador|timer|cuenta atras)(?: de| para| por)?'],
      ['alarm', '(?:pon|ponme|poner|ponerme|crea|crear|programa|programar|configura|activa)(?: una?| la| mi| el)? (?:alarma|despertador)'], ['alarm', '(?:alarma|despertador)'], ['alarm', '(?:despiertame|despertarme)'],
      ['remind', '(?:recuerdame|recordarme)'], ['remind', '(?:pon|ponme|crea)(?: me)? un recordatorio(?: para)?'],
      ['agenda!', 'que tengo(?: planeado| programado)?(?: en (?:la agenda|mi agenda|el calendario|mi calendario))?'], ['agenda', 'que hay en mi (?:agenda|calendario)'], ['agenda', '(?:muestrame|ensename|lee|leeme|muestra)(?: mi| el| la)? (?:agenda|calendario)(?: de)?'], ['agenda!', '(?:mi )?(?:agenda|calendario)'], ['agenda', 'tengo (?:algo|citas|alguna cita)(?: planeado)?'],
      ['call', '(?:llama|llamar|telefonea) (?:a|al)'], ['call', 'marca'],
      ['route?', 'como (?:llego|voy|puedo ir|se llega)', '', 'a|al|hasta|hacia'], ['route', '(?:llevame|navega|guiame|llevarme)', '', 'a|al|hasta|hacia'], ['route', '(?:(?:muestrame|dame) )?(?:la |el )?(?:ruta|camino|indicaciones)', '', 'a|al|hasta|hacia|para llegar a|para'],
      ['search', '(?:busca|buscame|buscar)', 'en (?:internet|la web|google|la red)'], ['search', '(?:busca|buscar) en (?:internet|la web|google)'], ['search', '(?:busca|googlea)'], ['open', '(?:abre|abrir|abreme|inicia|lanza)(?: la aplicacion| la app)?']],
    wait: 'no|nunca|luego|mas|tarde|o|si|cuando|pero|pronto|yo|quiero', later: 'cuando|antes|despues|hasta|si|proxima|proximo|semana|semanas|mes|hora|horas|minutos|dias|cada|ayer', away: 'desde|sin|fin|casa|aqui|alli', more: 'y|con|en|para|de|del|nuevo|nueva|ultimo|ultima|puerta|archivo|pagina|mensaje|correo|chat|enlace|ventana', not: 'mi|mis|correos?|mensajes|archivos|fotos|notas|contactos|youtube|amazon|whatsapp', acts: 'dile|di|envia|manda|escribe|abre|lee|muestra|muestrame|dame|dime|llama|compra|pide|reserva|guarda|compara|pon|haz|publica|responde|descarga', join: 'y|luego|despues',
  },
  pt: {
    n: tens(['zero', 'um/uma', 'dois/duas', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'], ['dez', 'onze', 'doze', 'treze', 'quatorze/catorze', 'quinze', 'dezesseis/dezasseis', 'dezessete/dezassete', 'dezoito', 'dezenove/dezanove'], ['vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta'], (t, u) => u.split('/').map((x) => `${t} e ${x}`).join('/')), one: '',
    unit: ['segundos?|seg|s', 'minutos?|min', 'horas?|h'], and: 'e', long: [['meia hora', () => 1800], ['(?:um )?quarto de hora', () => 900], ['tres quartos de hora', () => 2700], ['{N} horas? e meia', (h) => h * 3600 + 1800], ['{N} minutos? e meio', (m) => m * 60 + 30]],
    at: [['{N}(?: horas?)? e meia', half], ['{N} para (?:as|a) {N}', (m, h) => to(h, m)], ['{N}(?: horas?)? e {N}(?: minutos)?', (h, m) => [h, m]], ['{N} (?:horas?|h|em ponto)', (h) => [h, 0]], ['meio dia e meia', () => sure(12, 30)], ['meio dia', () => sure(12)], ['meia noite', () => sure(24)]],
    exact: [], parts: [['(?:da|de|pela) manha|esta manha|da madrugada', DAYS.MORNING], ['(?:da|de|a|pela) tarde|esta tarde', DAYS.AFTERNOON], ['(?:da|de|a|pela) noite', DAYS.EVENING], ['esta noite', DAYS.EVENING, 0]], bare: [],
    small: 'as|a|ao|para|para as|para a|para o|no|na', mark: 'as|ao', rel: ['em {D}', 'daqui a {D}', 'dentro de {D}'], days: [['depois de amanha', 2], ['(?:de )?amanha', 1], ['(?:de )?hoje', 0]], week: ['segundas?(?: feiras?)?', 'tercas?(?: feiras?)?', 'quartas?(?: feiras?)?', 'quintas?(?: feiras?)?', 'sextas?(?: feiras?)?', 'sabados?', 'domingos?'], on: '(?:na |no |de |da |do |nesta |neste )?', each: 'cada|toda|todo|todas as|todos os', daily: 'todos os dias|todo dia|cada dia|diariamente', work: 'nos dias de semana|de segunda a sexta', free: 'nos fins de semana',
    please: ['por favor|ei|ok|agora', 'voce pode|pode|voce poderia|poderia|podes'], thanks: 'por favor|agora|obrigado|obrigada', that: 'que', text: 'de|do|da|sobre', for: 'para(?: o| a| os| as)?', the: 'o|a|os|as|meu|minha', her: 'me|ele|ela|mim|alguem', an: 'um|uma',
    by: [['de (?:carro|taxi)', 'car'], ['a pe', 'walk'], ['de (?:bicicleta|bike)', 'bike'], ['de (?:trem|comboio|onibus|autocarro|metro|transporte publico)', 'transit']],
    orders: [['timer', '(?:(?:coloque|coloca|colocar|ponha|inicie|inicia|iniciar|crie|cria|programe|defina|comece|ative)(?: um| o)? )?(?:timer|temporizador)(?: de| para| por)?'],
      ['alarm', '(?:coloque|coloca|colocar|ponha|poe|crie|cria|programe|defina|ative|ajuste|bote)(?: um| o| meu)? (?:alarme|despertador)'], ['alarm', '(?:alarme|despertador)'], ['alarm', 'me (?:acorde|acorda|acordar|desperte)'], ['alarm', '(?:acorde|acorda|desperte) me'],
      ['remind', 'me (?:lembre|lembra|lembrar|avise|avisa)'], ['remind', '(?:lembre|lembra|avise) me'], ['remind', '(?:crie|cria|coloque) um lembrete(?: para)?'],
      ['agenda!', 'o que (?:eu )?tenho(?: marcado| na agenda| no calendario)?(?: para)?'], ['agenda', '(?:mostre|mostra|leia)(?: me)?(?: a| o)?(?: minha| meu)? (?:agenda|calendario)(?: para)?'], ['agenda!', '(?:minha |meu )?(?:agenda|calendario)(?: para)?'], ['agenda', '(?:eu )?tenho (?:algo|alguma coisa|compromissos|algum compromisso)(?: marcado)?(?: para)?'],
      ['call', '(?:ligue|liga|ligar|telefone|telefona) (?:para|pra|pro)'],
      ['route?', 'como (?:eu )?(?:chego|vou|faco para chegar)', '', 'a|ao|aos|em|no|na|para|ate'], ['route', '(?:me leve|me leva|leve me|navegue|navega)', '', 'a|ao|para|para o|para a|ate|ate o|ate a'], ['route', '(?:(?:mostre|mostra)(?: me)? )?(?:a |o )?(?:rota|caminho|trajeto)', '', 'para|para o|para a|ate|ate o|ate a'],
      ['search', '(?:pesquise|pesquisa|procure|procura|busque|busca)(?: por)?', '(?:na (?:internet|web)|no google)'], ['search', '(?:pesquise|pesquisa) (?:na (?:internet|web)|no google)(?: por)?'], ['search', '(?:pesquise|pesquisa|busque)(?: por)?'], ['open', '(?:abra|abre|abrir|inicie|inicia)(?: o aplicativo| o app)?']],
    wait: 'nao|nunca|depois|mais|tarde|ou|se|quando|mas|logo|eu|quero', later: 'quando|antes|depois|ate|se|proxima|proximo|semana|semanas|mes|hora|horas|minutos|dias|cada|ontem', away: 'desde|sem|fim|casa|aqui|la', more: 'e|com|em|para|de|do|da|novo|nova|ultimo|ultima|porta|arquivo|pagina|mensagem|email|link|janela', not: 'meu|minha|meus|minhas|emails?|mensagens|arquivos|fotos|notas|contatos|youtube|amazon|whatsapp', acts: 'diga|diz|envie|mande|escreva|abra|leia|mostre|ligue|compre|peca|reserve|salve|compare|coloque|faca|publique|responda|baixe|fale', join: 'e|depois',
  },
  it: {
    n: tens(['zero', 'uno/una/un', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'], ['dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'], ['venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta'], (t, u) => { const x = u.split('/')[0]; return /^[uo]/.test(x) ? t.slice(0, -1) + x : t + x; }), one: '',
    unit: ['second[oi]|sec', 'minut[oi]|min', 'or[ae]|h'], and: 'e', long: [['un\'ora e mezz[ao]', () => 5400], ['un\'ora e {N} minut[oi]', (m) => 3600 + m * 60], ['un\'ora', () => 3600], ['(?:una )?mezz\'ora|una mezz\'ora|mezzora|mezza ora', () => 1800], ['(?:un )?quarto d\'ora', () => 900], ['tre quarti d\'ora', () => 2700], ['{N} or[ae] e mezz[ao]', (h) => h * 3600 + 1800], ['{N} minut[oi] e mezzo', (m) => m * 60 + 30]],
    at: [['all\'una e mezz[ao]', () => [1, 30]], ['all\'una', () => [1, 0]], ['{N} e mezz[ao]', half], ['{N} e un quarto', (h) => [h, 15]], ['{N} meno un quarto', (h) => to(h)], ['{N} e tre quarti', (h) => [h, 45]], ['{N} meno {N}', (h, m) => to(h, m)], ['{N} e {N}', (h, m) => [h, m]], ['{N} in punto', (h) => [h, 0]], ['mezzogiorno', () => sure(12)], ['mezzanotte', () => sure(24)]],
    exact: [], parts: [['di mattina|del mattino|della mattina|di mattino|stamattina', DAYS.MORNING], ['(?:di|del|nel) pomeriggio', DAYS.AFTERNOON], ['di sera|della sera', DAYS.EVENING], ['stasera', DAYS.EVENING, 0], ['di notte|della notte', DAYS.NIGHT], ['stanotte', DAYS.NIGHT, 0]], bare: [['mattina', DAYS.MORNING], ['pomeriggio', DAYS.AFTERNOON], ['sera', DAYS.EVENING], ['notte', DAYS.NIGHT]],
    small: 'alle ore|alle|a|per le|per|le|ore|di|il', mark: 'alle|a', rel: ['tra {D}', 'fra {D}', 'in {D}'], days: [['dopodomani', 2], ['(?:di )?domani', 1], ['(?:di )?oggi', 0]], week: ['lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato', 'domenica'], on: '(?:di |questo |per )?', each: 'ogni|tutti i', daily: 'ogni giorno|tutti i giorni', work: 'nei giorni feriali|dal lunedi al venerdi', free: 'nel fine settimana|ogni fine settimana',
    please: ['per favore|ehi|ok|adesso|ora', 'puoi|potresti|mi puoi'], thanks: 'per favore|adesso|ora|grazie', that: 'che', text: 'di|del|della|d\'', for: 'per(?: il| la| i| le| gli)?', the: 'il|la|lo|i|le|gli|mio|mia', her: 'mi|lui|lei|li|qualcuno', an: 'un|una',
    by: [['in (?:auto|macchina|taxi)', 'car'], ['a piedi', 'walk'], ['in (?:bici|bicicletta)', 'bike'], ['in (?:treno|autobus|metro|tram)|con i mezzi(?: pubblici)?', 'transit']],
    orders: [['timer', '(?:(?:metti|mettimi|mettere|imposta|impostare|avvia|avviare|crea|punta)(?: un| il)? )?(?:timer|conto alla rovescia)(?: di| da| per)?'],
      ['alarm', '(?:metti|mettimi|mettere|imposta|impostare|crea|punta|aggiungi|attiva|programma)(?: un| una| la| il)? (?:un\'|l\')?(?:allarme|sveglia)'], ['alarm', '(?:allarme|sveglia)'], ['alarm', '(?:svegliami|svegliarmi)'],
      ['remind', '(?:ricordami|ricordarmi)'], ['remind', '(?:crea|metti|imposta) un promemoria(?: per)?'],
      ['agenda!', '(?:che )?cosa ho(?: in (?:agenda|programma|calendario))?'], ['agenda!', 'che (?:impegni|appuntamenti) ho'], ['agenda', '(?:mostrami|mostra|leggi|leggimi)(?: il mio| la mia| il| la)? (?:l\')?(?:agenda|calendario)'], ['agenda!', '(?:agenda|calendario)'], ['agenda', 'ho (?:impegni|qualcosa|appuntamenti)(?: in programma)?'],
      ['call', '(?:chiama|chiamare|telefona (?:a|al|alla))'],
      ['route?', 'come (?:arrivo|vado|ci arrivo|si arriva)', '', 'a|al|alla|all\'|allo|in'], ['route', '(?:portami|naviga|guidami)', '', 'a|al|alla|all\'|allo|verso|fino a|in'], ['route', '(?:(?:mostrami|dammi) )?(?:il |la |le )?(?:percorso|strada|indicazioni)', '', 'per|a|al|alla|verso|fino a'],
      ['search', '(?:cerca|cercami|cercare)', 'su (?:internet|google)|sul web|in rete|online'], ['search', '(?:cerca|cercare) (?:su (?:internet|google)|sul web)'], ['search', '(?:cerca|googla)'], ['open', '(?:apri|aprire|aprimi|avvia)(?: l\'app)?']],
    wait: 'non|mai|dopo|piu|tardi|o|oppure|se|quando|ma|presto|io|voglio', later: 'quando|prima|dopo|fino|se|prossima|prossimo|settimana|settimane|mese|ora|ore|minuti|giorni|ogni|ieri', away: 'da|senza|fine|casa|qui|li', more: 'e|con|in|per|di|del|della|nuovo|nuova|ultimo|ultima|porta|file|pagina|messaggio|mail|email|link|finestra', not: 'mio|mia|miei|mie|mail|email|messaggi|foto|note|contatti|youtube|amazon|whatsapp', acts: 'dille|digli|di|manda|invia|scrivi|apri|leggi|mostrami|dimmi|dammi|chiama|compra|ordina|prenota|salva|confronta|metti|fai|pubblica|rispondi|scarica', join: 'e|poi',
  },
  hi: {
    n: 'शून्य एक दो तीन चार पाँच/पांच छह/छः/छे सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अट्ठाइस उनतीस तीस इकतीस/इकत्तीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस/चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ'.split(' '), one: '',
    unit: ['सेकंड|सेकेंड|सेकण्ड', 'मिनट|मिनिट', 'घंटे|घंटा|घण्टे|घण्टा'], and: 'और', long: [['(?:आधे घंटे|आधा घंटा)', () => 1800], ['(?:डेढ़) (?:घंटे|घंटा)', () => 5400], ['ढाई (?:घंटे|घंटा)', () => 9000], ['(?:पौन|पौने) (?:घंटे|घंटा)', () => 2700], ['साढ़े {N} (?:घंटे|घंटा)', (h) => h * 3600 + 1800], ['सवा {N} (?:घंटे|घंटा)', (h) => h * 3600 + 900]],
    at: [['साढ़े {N}(?: बजे)?', half], ['सवा {N}(?: बजे)?', (h) => [h, 15]], ['पौने {N}(?: बजे)?', (h) => to(h)], ['डेढ़ बजे', () => [1, 30]], ['ढाई बजे', () => [2, 30]], ['{N} बजकर {N} मिनट(?: पर)?', (h, m) => [h, m]], ['{N} बजे', (h) => [h, 0]], ['आधी रात', () => sure(24)]],
    exact: [], parts: [['सुबह(?: के| को)?', DAYS.MORNING], ['दोपहर(?: के| को| में)?', DAYS.AFTERNOON], ['शाम(?: के| को)?', DAYS.EVENING], ['रात(?: के| को| में)?', DAYS.NIGHT]], bare: [],
    small: 'को|पर|का|के लिए|के', mark: '', rel: ['{D} (?:में|बाद|के बाद)'], days: [['परसों', 2], ['आज(?: के| का| की| रात)?', 0], ['कल(?: के| का| की)?', 1]], week: ['सोमवार', 'मंगलवार', 'बुधवार', '(?:गुरुवार|बृहस्पतिवार)', 'शुक्रवार', 'शनिवार', '(?:रविवार|इतवार)'], on: '', each: 'हर', daily: 'रोज़|रोज|हर दिन|हर रोज़|हर रोज|प्रतिदिन', work: 'सोमवार से शुक्रवार(?: तक)?', free: '',
    please: ['कृपया|प्लीज़|प्लीज|ज़रा|ज़रा', 'क्या तुम|क्या आप'], thanks: 'कृपया|प्लीज़|प्लीज|धन्यवाद', that: 'कि', text: '', tail: 'की|का|के लिए|के बारे में', for: '', the: 'मेरी|मेरे|मेरा', her: 'मुझे|मुझ|उसे|उस|उन्हें|हमें', an: 'एक|कोई',
    by: [['(?:कार|गाड़ी|टैक्सी) से', 'car'], ['पैदल', 'walk'], ['साइकिल से', 'bike'], ['(?:ट्रेन|बस|मेट्रो) से', 'transit']],
    orders: [['timer', '', '(?:का |के लिए )?टाइमर(?: {DO}| शुरू करो| शुरू करें| चालू करो| चलाओ)?'], ['timer', 'टाइमर', '(?:का|के लिए)?(?: ?{DO})?'], ['alarm', '(?:मेरे लिए )?', '(?:का |के लिए )?अलार्म(?: {DO})?'], ['alarm', 'अलार्म', '(?:का|के लिए)?(?: ?{DO})?'], ['alarm', 'मुझे', '(?:जगाओ|जगा दो|जगा देना|जगाना|जगा दीजिए|उठाओ|उठा दो|उठा देना|उठाना)'],
      ['remind', '(?:मुझे )?याद दिला(?:ना|ओ| दो| देना|इए)'], ['remind', '(?:मुझे )?', 'याद (?:दिलाना|दिलाओ|दिला दो|दिला देना|दिलाइए|दिलाएँ|दिलाएं)'],
      ['agenda', '(?:मेरे |मेरा )?', '(?:मेरे |मेरा )?(?:कैलेंडर|कैलंडर|शेड्यूल|कार्यक्रम)(?: में)?(?: क्या (?:है|हैं)| दिखाओ| बताओ| दिखाइए| बताइए)'], ['agenda', 'मेरे (?:कैलेंडर|कैलंडर) में', 'क्या है'],
      ['call', '', '(?:को |पर )?(?:कॉल|फोन|फ़ोन) (?:करो|करें|कर दो|कीजिए|लगाओ|लगा दो|लगाइए|मिलाओ)'],
      ['route', '', '(?:तक )?(?:जाने )?(?:का|तक का) (?:रास्ता|रूट)(?: दिखाओ| बताओ| दिखाइए| बताइए)?'], ['route?', '', '(?:तक )?कैसे (?:जाऊँ|जाऊं|जाएँ|जाएं|पहुँचूँ|पहुंचूं|जाना है)'],
      ['search', '(?:गूगल|इंटरनेट|वेब) पर', '(?:को )?(?:सर्च करो|सर्च करें|खोजो|खोजिए|ढूँढो|ढूंढो|ढूँढ़ो)'], ['search', '', '(?:को )?(?:गूगल|इंटरनेट|वेब) पर (?:सर्च करो|सर्च करें|खोजो|खोजिए|ढूँढो|ढूंढो|ढूँढ़ो)'], ['search', '', '(?:सर्च|गूगल) (?:करो|करें)'], ['open', '', '(?:ऐप |को )?(?:खोलो|खोलिए|खोल दो|खोलें|ओपन करो)']],
    do: '(?:लगाओ|लगा दो|लगा देना|लगाइए|लगाना|लगाएँ|लगाएं|सेट करो|सेट कर दो|सेट करें|सेट कीजिए)', wait: 'मत|नहीं|ना|न|या|बाद|अगर|जब|लेकिन', later: 'जब|अगर|बाद|पहले|तक|अगले|अगली|हफ्ते|महीने|दिन|घंटे|मिनट|बजे|हर|तारीख|कल', away: 'से|घर|यह|वह|यहाँ|वहाँ|बिना', more: 'और|फिर|में|से|नया|नई|आखिरी|पिछला|पिछली|दरवाज़ा|दरवाजा|फ़ाइल|पेज|मैसेज|मेल', not: 'मेरे|मेरी|मेरा|मेल|मैसेज|यूट्यूब|व्हाट्सएप', acts: '.+', join: 'और|फिर',
  },
  bn: {
    n: 'শূন্য এক দুই/দু তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো/এগার বারো/বার তেরো/তের চৌদ্দ পনেরো/পনের ষোলো/ষোল সতেরো/সতের আঠারো/আঠার উনিশ বিশ/কুড়ি একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ/উনত্রিশ ত্রিশ/তিরিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ/উনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ/উনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট/উনষাট ষাট'.split(' '), one: '',
    unit: ['সেকেন্ড(?:ের|ে)?', 'মিনিট(?:ের|ে)?', '(?:ঘণ্টা|ঘন্টা)(?:র|য়)?'], and: 'এবং|আর', long: [['(?:আধা |আধ |আধ)(?:ঘণ্টা|ঘন্টা)(?:র|য়)?', () => 1800], ['দেড় (?:ঘণ্টা|ঘন্টা)(?:র|য়)?', () => 5400], ['আড়াই (?:ঘণ্টা|ঘন্টা)(?:র|য়)?', () => 9000], ['সাড়ে {N} (?:ঘণ্টা|ঘন্টা)(?:র|য়)?', (h) => h * 3600 + 1800]],
    at: [['সাড়ে {N} ?{TA}', half], ['সোয়া {N} ?{TA}', (h) => [h, 15]], ['পৌনে {N} ?{TA}', (h) => to(h)], ['দেড় ?{TA}', () => [1, 30]], ['আড়াই ?{TA}', () => [2, 30]], ['{N} ?{TA} {N} মিনিটে(?:র)?', (h, m) => [h, m]], ['{N} ?{TA}', (h) => [h, 0]], ['মধ্যরাতে?', () => sure(24)]], ta: '(?:টায়|টার|টা|টাতে|টোয়|টো)',
    exact: [], parts: [['সকালে?|ভোরে?', DAYS.MORNING], ['দুপুরে?|বিকালে?|বিকেলে?', DAYS.AFTERNOON], ['সন্ধ্যায়?', DAYS.EVENING], ['রাতে?', DAYS.NIGHT]], bare: [],
    small: 'এ|জন্য|এর|সময়', mark: '', rel: ['{D} (?:পরে|পর|বাদে|মধ্যে)'], days: [['পরশু', 2], ['আজকের|আজকে|আজ', 0], ['আগামীকালের|আগামীকাল|কালকের|কালকে|কাল', 1]], week: ['সোমবার(?:ে|ের)?', 'মঙ্গলবার(?:ে|ের)?', 'বুধবার(?:ে|ের)?', 'বৃহস্পতিবার(?:ে|ের)?', 'শুক্রবার(?:ে|ের)?', 'শনিবার(?:ে|ের)?', 'রবিবার(?:ে|ের)?'], on: '', each: 'প্রতি', daily: 'প্রতিদিন|রোজ', work: '', free: '',
    please: ['দয়া করে|প্লিজ|একটু', 'তুমি কি|আপনি কি'], thanks: 'প্লিজ|দয়া করে|ধন্যবাদ', that: 'যে', text: '', tail: '', for: '', the: 'আমার', her: 'আমাকে|তাকে|ওকে|আমা|তা|ও', an: 'একটা|একটি|একজন',
    by: [['গাড়িতে', 'car'], ['হেঁটে|পায়ে হেঁটে', 'walk'], ['সাইকেলে', 'bike'], ['ট্রেনে|বাসে|মেট্রোতে', 'transit']],
    orders: [['timer', '(?:একটা |একটি )?', '(?:এর |জন্য )?টাইমার(?: {DO}| চালু করো| চালু করুন| শুরু করো| শুরু করুন)?'], ['timer', 'টাইমার', '(?:{DO})?'], ['alarm', '', '(?:এর |জন্য )?(?:অ্যালার্ম|এলার্ম|অ্যালার্ম)(?: {DO})?'], ['alarm', '(?:অ্যালার্ম|এলার্ম)', '(?:{DO})?'], ['alarm', '(?:আমাকে )?', '(?:আমাকে )?(?:জাগিয়ে দিও|জাগিয়ে দাও|জাগিয়ে দিন|জাগাও|ডেকে দিও|ডেকে দাও|ডেকে দিন)'],
      ['remind', '(?:আমাকে )?', '(?:আমাকে )?মনে করিয়ে (?:দাও|দিও|দিন|দেবে|দেবেন)', '', 'আমাকে'],
      ['agenda', '(?:আমার )?', '(?:আমার )?ক্যালেন্ডার(?:ে)?(?: (?:কী|কি) আছে| দেখাও| দেখান)'], ['agenda', 'আমার ক্যালেন্ডারে', '(?:কী|কি) আছে'], ['agenda!', '', 'আমার (?:কী|কি) (?:কাজ |প্রোগ্রাম )?আছে'],
      ['call', '', '(?:কে )?(?:কল|ফোন) (?:করো|কর|করুন|দাও|দিন|লাগাও)'],
      ['route', '', '(?:যাওয়ার |যাবার )?(?:রাস্তা|পথ|রুট)(?: দেখাও| দেখান| বলো| বলুন)'], ['route?', '', '(?:কীভাবে|কিভাবে) (?:যাব|যাবো|যেতে হয়|পৌঁছাব)'],
      ['search', '(?:গুগলে|ইন্টারনেটে|ওয়েবে)', '(?:সার্চ করো|সার্চ করুন|খোঁজো|খুঁজুন|খুঁজে দেখো)'], ['search', '', '(?:গুগলে|ইন্টারনেটে|ওয়েবে) (?:সার্চ করো|সার্চ করুন|খোঁজো|খুঁজুন)'], ['search', '', 'সার্চ (?:করো|করুন)'], ['open', '', '(?:অ্যাপ )?(?:খোলো|খোল|খুলুন|খুলে দাও|ওপেন করো)']],
    do: '(?:দাও|দিন|দিও|সেট করো|সেট করুন|সেট কর|লাগাও|দিয়ে দাও)', wait: 'না|নয়|বা|অথবা|পরে|যদি|যখন|কিন্তু', later: 'যখন|যদি|পরে|পর|আগে|পর্যন্ত|আগামী|সপ্তাহে?|মাসে?|দিন|ঘণ্টা|মিনিট|তারিখে?|প্রতি', away: 'থেকে|বাড়ির|বাড়ি|এটা|এখানে|ওখানে', more: 'এবং|আর|তারপর|থেকে|নতুন|শেষ|দরজা|ফাইল|পেজ|মেসেজ|মেইল', not: 'আমার|মেইল|মেসেজ|ইউটিউবে?|হোয়াটসঅ্যাপে?', acts: '.+', join: 'এবং|আর|তারপর',
  },
};

const src = (s) => nfc(s); const any = (l) => (l && (Array.isArray(l) ? l.length : true) ? [].concat(l).join('|') : '(?!)');
/** The patterns of a language, made when they are first needed. */
const MADE1 = {};
function made(lang) {
  if (MADE1[lang]) return MADE1[lang]; const L = LANGS[lang]; const num = new Map(); L.n.forEach((x, i) => x.split('/').forEach((w) => num.set(src(w), i))); L.one.split('|').filter(Boolean).forEach((w) => num.set(w, 1));
  const words = (l) => l.sort((a, b) => b.length - a.length).join('|'); const all = [...num.keys()]; const ones = L.one.split('|'); const N = `(${words(all)}|\\d{1,3}(?:[.,]5)?)`; const H = `(${words(all.filter((w) => !ones.includes(w)))}|\\d{1,2})`; const fill = (s) => src(s).replace(/\{H\}/g, H).replace(/\{N\}/g, N).replace(/\{TA\}/g, src(L.ta || '')).replace(/\{DO\}/g, src(L.do || ''));
  const head = (s) => new RegExp(`^(?:${fill(s)})(?= |$)`, 'u'); const ends = (s) => new RegExp(`(?:^| )(?:${fill(s)})$`, 'u'); const value = (w) => (num.has(w) ? num.get(w) : Number(w.replace(',', '.')));
  const list = (l) => l.map(([p, ...x]) => [head(p), ...x]); const times = (l) => list(l.map(([p, ...x]) => [p.replace(/\{N\}/g, '{H}'), ...x])); const W = L.week.map((w) => `(?:${w})`).join('|');
  const m = { L, value, head, ends, long: list(L.long), unit: L.unit.map((u) => head(`{N} (?:${u})`)), and: head(L.and), at: times([['(\\d{1,2})[:.h](\\d{2})(?: (?:uhr|h|hs|horas?|heures?|ore|o\'clock|बजे|টায়|টা))?', (h, x) => [h, x]], ...L.at, [lang === 'en' ? '{N} {N}' : '(?!)', (h, x) => (x < 10 ? null : [h, x])], ['{N}', (h) => [h, 0]]]), exact: list(L.exact), parts: list(L.parts), bare: list(L.bare),
    small: head(any(L.small.split('|').sort((a, b) => b.length - a.length))), mark: L.mark ? head(L.mark) : null, rel: L.rel.map((r) => r.split('{D}').map((x) => x.trim())).map(([a, b]) => [a && head(a), b && head(b)]), days: list(L.days), week: L.week.map((w) => head(L.on + `(?:${w})`)), plural: head(W), each: head(L.each), daily: head(L.daily), work: head(L.work || '(?!)'), free: head(L.free || '(?!)'),
    first: head(L.please[0]), can: head(L.please[1]), thanks: ends(L.thanks), that: head(L.that), text: L.text ? head(L.text) : null, plain: L.plain ? new RegExp(`^(?:${L.plain})(?= |$)`, 'u') : null, tail: L.tail ? ends(L.tail) : null, for: L.for ? new RegExp(` ${L.for} `, 'u') : null, the: head(L.the), her: new RegExp(`^(?:(?:${src(L.her)})(?= |$)|(?:${src(L.the)})$)`, 'u'), soft: L.soft ? new RegExp(`^(?:${src(L.soft)})$`, 'u') : null, an: head(L.an), by: L.by.map(([p, w]) => [head(p), ends(p), w]), not: new RegExp(`(?:^| )(?:${src(L.not)})(?= |$)`, 'u'), more: new RegExp(`(?:^| )(?:${src(L.more)})(?= |$)`, 'u'), wait: new RegExp(`(?:^| )(?:${src(L.wait)})(?= |$)`, 'u'), later: new RegExp(`(?:^| )(?:${src(L.later)})(?= |$)`, 'u'), away: new RegExp(`(?:^| )(?:${src(L.away)})(?= |$)`, 'u'), join: new RegExp(`(?:^| )(?:${src(L.join)})(?= |$)`, 'u'), acts: new RegExp(`(?:^| )(?:${src(L.join)}) (?:${src(L.join)} )?(?:${src(L.acts)})(?:me|mi|lo|la|los|las|le|les|li|ne)?(?= |$)`, 'u'),
    orders: L.orders.map(([what, before, behind = '', way = '', cut = '', mid = '']) => ({ mid: mid ? new RegExp(` (?:${fill(mid)})(?= |$)`, 'u') : null, what: what.replace(/[!?]$|:.*$/, ''), by: what.split(':')[1] || '', must: what.endsWith('!'), asks: what.endsWith('?') || what.startsWith('agenda'), before: before ? new RegExp(`^(?:${fill(before)})${new RegExp(`^(?:${fill(before)})$`, 'u').test('') ? '' : '(?: |$)'}`, 'u') : null, behind: behind ? ends(behind) : null, loose: new RegExp(`^(?:${fill(behind)})$`, 'u').test(''), way: way ? head(any(way.split('|').sort((a, b) => b.length - a.length))) : null, cut: cut ? head(cut) : null })) };
  return (MADE1[lang] = m);
}

const count = (s) => (s.trim() ? s.trim().split(' ').length : 0); const cut = (s, m) => s.slice(m[0].length).trim();
/** A length of time at the beginning of s: [seconds, what follows], or null. */
function length(m, s) {
  for (const [r, f] of m.long) { const x = r.exec(s); if (x) return [f(...x.slice(1).map(m.value)), cut(s, x)]; }
  let all = 0; let last = 3; let rest = s; for (;;) { let hit = null; for (let u = 2; u >= 0; u--) { const x = m.unit[u].exec(rest); if (x && u < last) { hit = [m.value(x[1]) * [1, 60, 3600][u], cut(rest, x)]; last = u; break; } } if (!hit) break; all += hit[0]; rest = hit[1]; const a = m.and.exec(rest); if (a && last && m.unit.slice(0, last).some((r) => r.test(cut(rest, a)))) rest = cut(rest, a); }
  return last < 3 ? [all, rest] : null;
}

/** All that s says of when, or null when a word is left over. `marked`: does it speak of time beyond doubt, and not only with a number? */
function when(m, s) {
  const w = { in: 0, day: null, week: 0, every: null, at: null, exact: '', part: '', marked: false }; let rest = s; let turns = 0; const first = (l) => { for (const [r, ...x] of l) { const hit = r.exec(rest); if (hit) return [hit, ...x]; } return null; };
  const days = (r) => { const x = r.exec(rest); if (!x) return false; w.marked = true; rest = cut(rest, x); return true; };
  while (rest) {
    if (turns++ > 8) return null; let x;
    if (!w.every && days(m.work)) { w.every = [1, 2, 3, 4, 5]; continue; } if (!w.every && days(m.free)) { w.every = [6, 7]; continue; } if (!w.every && days(m.daily)) { w.every = [1, 2, 3, 4, 5, 6, 7]; continue; }
    if (!w.every && (x = m.each.exec(rest))) { const l = []; let r = cut(rest, x); for (;;) { const i = m.week.findIndex((d) => d.test(r)); if (i < 0) break; l.push(i + 1); r = cut(r, m.week[i].exec(r)); const a = m.and.exec(r); if (a && m.week.some((d) => d.test(cut(r, a)))) r = cut(r, a); } if (l.length) { w.every = l.sort(); w.marked = true; rest = r; continue; } const p = m.bare.find(([b]) => b.test(r)); if (p && !w.part) { w.every = [1, 2, 3, 4, 5, 6, 7]; w.part = p[1]; w.marked = true; rest = cut(r, p[0].exec(r)); continue; } return null; }
    if (!w.in && !w.at) { const r = m.rel.find(([a, b]) => { const y = a ? a.exec(rest) : ['']; if (!y) return false; const d = length(m, a ? cut(rest, y) : rest); if (!d) return false; const z = b ? b.exec(d[1]) : ['']; if (!z) return false; x = [d[0], b ? cut(d[1], z) : d[1]]; return true; }); if (r) { w.in = x[0]; if (!w.in) return null; w.marked = true; rest = x[1]; continue; } }
    if (!w.part && (x = first(m.parts))) { w.part = x[1]; if (x[2] === 0 && w.day === null) w.day = 0; w.marked = true; rest = cut(rest, x[0]); continue; }
    if (w.day === null && !w.week && !w.every) { if ((x = first(m.days))) { w.day = x[1]; w.marked = true; rest = cut(rest, x[0]); const b = !w.part && first(m.bare); if (b) { w.part = b[1]; rest = cut(rest, b[0]); } continue; } const i = m.week.findIndex((d) => d.test(rest)); if (i >= 0) { const y = m.week[i].exec(rest); w.week = i + 1; w.marked = true; rest = cut(rest, y); const b = !w.part && first(m.bare); if (b) { w.part = b[1]; rest = cut(rest, b[0]); } continue; } }
    if (!w.at && !w.in && (x = first(m.at))) { const t = x[1](...x[0].slice(1).filter((y) => y !== undefined).map(m.value)); if (!t) return null; const plain = /^\S+$/.test(x[0][0]) && !/[:.h]/.test(x[0][0]); w.at = t; w.written = /^0\d/.test(x[0][0]); if (!plain || t[2]) w.marked = true; rest = cut(rest, x[0]); const e = first(m.exact); if (e) { w.exact = e[1]; w.marked = true; rest = cut(rest, e[0]); } continue; }
    if ((x = m.small.exec(rest)) && cut(rest, x)) { const r = cut(rest, x); if (m.mark && m.mark.test(rest) && m.at.some(([a]) => a.test(r))) w.marked = true; rest = r; continue; } return null;
  }
  if (w.in && (w.at || w.every || w.week || w.day !== null || w.part)) return null; return w.in || w.at || w.every || w.week || w.day !== null || w.part ? w : null;
}

const pad = (n) => String(n).padStart(2, '0'); const day = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; const stamp = (d) => `${day(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const plus = (d, minutes) => new Date(d.getTime() + minutes * 60000); const midnight = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const weekday = (d) => d.getUTCDay() || 7;
/** The hour on a clock of 24 hours, where a part of the day was named; null: the two do not fit together. */
function hour(h, w) {
  if (w.exact === 'am') return h < 1 || h > 12 ? null : h % 12; if (w.exact === 'pm') return h < 1 || h > 12 ? null : (h % 12) + 12; if (h > 12 || h === 0) return h;
  switch (w.part) { case DAYS.MORNING: return h === 12 ? null : h; case DAYS.AFTERNOON: return h === 12 ? 12 : h + 12; case DAYS.EVENING: return h === 12 ? 24 : h < 4 ? null : h + 12; case DAYS.NIGHT: return h === 12 ? 24 : h < 6 ? h + 24 : h + 12; default: return h; }
}
const USUAL = { morning: 9, afternoon: 15, evening: 19, night: 21 };
/** When that is, seen from now: { at, days, in, guessed }, or null when it is no time or lies behind us. `wakes`: an alarm is for the morning when nothing else is said. */
function moment(w, now, wakes) {
  if (w.in) return { at: stamp(plus(now, w.in / 60)), in: w.in }; const from = midnight(now); let guessed = false; let h = null; let min = 0;
  if (w.at) { [h, min] = w.at; if (!Number.isInteger(h) || !Number.isInteger(min) || h > 24 || min > 59 || (h === 24 && min)) return null; h = hour(h, w); if (h === null) return null; } else if (w.part) { h = USUAL[w.part]; guessed = true; }
  if (h === null) { if (w.every) return null; return { at: day(plus(from, 1440 * (w.week ? (w.week - weekday(now) + 7) % 7 || 7 : w.day))) }; }
  const open = w.at && !w.at[2] && !w.exact && !w.part && !w.written && h > 0 && h < 13; const fits = (d) => !w.every || w.every.includes(weekday(plus(d, -60 * (h >= 24 ? 24 : 0)))); const try1 = (base, hh) => { const t = plus(base, hh * 60 + min); return t > now ? t : null; };
  const hours = !open ? [h] : wakes ? (h > 3 && h < 12 ? [h] : [h % 12, (h % 12) + 12]) : w.day === null && !w.week && !w.every ? [h % 12, (h % 12) + 12] : h < 7 || h === 12 ? [(h % 12) + 12] : [h]; if (open) guessed = true;
  const bases = w.every ? [0, 1, 2, 3, 4, 5, 6, 7] : w.week ? [(w.week - weekday(now) + 7) % 7, (w.week - weekday(now) + 7) % 7 + 7] : w.day !== null ? [w.day] : [0, 1];
  // Said today without a half, and that hour has gone by: the other one is meant.
  const ways = open && w.day === 0 && !wakes ? [h % 12, (h % 12) + 12] : hours; for (const b of bases) for (const x of ways) { const t = try1(plus(from, b * 1440), x); if (t && fits(t)) return { at: stamp(t), ...(w.every ? { days: w.every } : {}), ...(guessed ? { guessed: true } : {}) }; } return null;
}

/** Two halves of one time: "tomorrow" before the words, "at eight" behind them. */
function both(a, b) { if (!a || !b) return a || b; if (a.in || b.in) return null; const o = { ...a }; for (const k of ['day', 'every', 'at']) if (b[k] !== null) { if (o[k] !== null) return null; o[k] = b[k]; } if (b.week) { if (o.week || o.day !== null) return null; o.week = b.week; } if (b.part) { if (o.part) return null; o.part = b.part; } if (b.exact) o.exact = b.exact; if (b.written) o.written = true; return o; }

const KINDS = {
  timer(m, t, now, o) { if (o.mid && !o.mid.test(t.s)) return null; const l = length(m, o.mid ? t.s.replace(o.mid, '') : t.s); if (!l) return null; const [sec, rest] = l; let label = ''; if (rest) { const f = m.for && m.for.exec(` ${rest} `); if (!f || f.index) return null; label = t.words(t.to - count(cut(` ${rest}`, [f[0].slice(0, -1)])), t.to); if (!label) return null; } const s = Math.round(sec); return s < 1 || s > 86400 ? null : { seconds: s, label }; },
  alarm(m, t, now) { const w = when(m, t.s); if (!w || (!w.at && !w.in && !w.part)) return null; return moment(w, now, true); },
  remind(m, t, now) {
    let { from, to: till } = t; let before = null; let behind = null; const s = (a, b) => t.flat(a, b); for (let j = till; j > from; j--) { const w = when(m, s(from, j)); if (w && w.marked) { before = w; from = j; break; } }
    const that = m.that.exec(s(from, till)); if (that) from += count(that[0]); else for (let i = from + 1; i < till; i++) { const w = when(m, s(i, till)); if (w && w.marked) { behind = w; till = i; break; } }
    const w = both(before, behind); if (!w && before && behind) return null; let led = !!that; if (!that && m.text) { const x = m.text.exec(s(from, till)); if (x) { from += count(x[0]); led = true; } else led = /^(?:d|qu)'\p{L}/u.test(s(from, till)); } else if (!that && m.tail) { const x = m.tail.exec(s(from, till)); if (x) till -= count(x[0]); led = true; } else led = true;
    // What stands there without such a word is a time or a condition that was not understood ("when I get home", "in two days").
    if (!led && !(m.plain && m.plain.test(s(from, till)))) return null; if (!that && (m.later.test(s(from, till)) || m.acts.test(s(from, till)))) return null;
    if (!that && m.that.test(s(from, till))) from += 1; const x = t.words(from, till); if (!x || (m.her.test(s(from, till)) && till - from === 1)) return null; const at = w ? moment(w, now, false) : {}; return at ? { text: x.replace(/^(?:d|qu)['’]/i, ''), ...at } : null;
  },
  agenda(m, t, now, o) { if (!t.s) return o.must ? null : { day: day(midnight(now)) }; const w = when(m, t.s); if (!w || w.at || w.in || w.every || w.part) return null; return { day: day(plus(midnight(now), 1440 * (w.week ? (w.week - weekday(now) + 7) % 7 : w.day))) }; },
  call(m, t) {
    let { from, to: till } = t; let s = t.s; const the = m.the.exec(s); if (the && the[0] !== s) { from += count(the[0]); s = t.flat(from, till); } if (!s || m.her.test(s) || m.an.test(s)) return null; const digits = /^[\d ]+$/.test(s); if (till - from > (digits ? 15 : 4) || m.more.test(s) || m.wait.test(s) || (!digits && /\d/.test(s))) return null;
    for (let i = from; i < till && !digits; i++) { const w = when(m, t.flat(i, till)) || when(m, t.flat(from, i + 1)); if (w && w.marked) return null; } const who = t.words(from, till).replace(/^(\S.*\S)কে$/u, '$1'); return { who };
  },
  open(m, t) { let { from, to: till } = t; const the = m.the.exec(t.s); if (the && the[0] !== t.s) from += count(the[0]); const s = t.flat(from, till); const app = t.words(from, till).replace(/^[lL]['’]/, ''); if (!s || till - from > 3 || m.more.test(s) || m.wait.test(s) || m.her.test(s) || m.an.test(s) || /[.:/@]\S/.test(app)) return null; return { app }; },
  route(m, t, now, o) {
    let { from, to: till } = t; let by = o.by; const strip = () => { const s = t.flat(from, till); for (const [a, b, w] of m.by) { const x = a.exec(s); if (x && o.way) { from += count(x[0]); by = w; return; } const y = b.exec(s); if (y) { till -= count(y[0]); by = w; return; } } }; strip();
    if (o.way) { const x = o.way.exec(t.flat(from, till)); if (!x) return null; from += count(x[0]); if (!by) strip(); } const s = t.flat(from, till); if (!s || m.join.test(s) || m.her.test(s) || m.away.test(s) || till - from > 12 || /^(?:settings|einstellungen|parametres|ajustes|configuracoes|impostazioni)$/.test(s)) return null; const x = t.words(from, till); return x ? { to: x, by } : null;
  },
  search(m, t) { const s = t.s; if (!s || m.acts.test(s) || m.not.test(s) || m.her.test(s)) return null; return { for: t.words(t.from, t.to) }; },
};

/** The sentence, word by word: as it was written and flat. */
function parts(text, own) {
  if (!own) { own = []; for (const x of text.matchAll(WORD)) own.push({ at: x.index, end: x.index + x[0].length, f: flat(x[0]).trim() }); } const flats = own.map((w) => w.f);
  return { n: own.length, without: (f) => parts(text, own.filter((w, i) => !f(w.f, i))), flat: (a, b) => flats.slice(a, b).join(' '), words: (a, b) => { if (a >= b) return ''; let i = own[a].at; if (text[i - 1] === '+') i--; return text.slice(i, own[b - 1].end); } };
}
/** More than one sentence: a full stop, a question mark or a semicolon with words behind it. Short forms ("Dr. Berg") are none. */
const several = (t) => /[!?;。！？।]\s*[\p{L}\p{N}]/u.test(t) || /(?:^|\s)[\p{L}\p{M}\p{N}']{4,}\.\s+[\p{L}\p{N}]/u.test(t) || /(?:^|\s)(?![A-Z][a-z]{1,2}\.)[\p{L}\p{M}]{1,3}\.\s+\p{Lu}[\p{L}']*\s+\p{L}/u.test(t.replace(/\b[ap]\.\s?m\./gi, 'am'));

function read(lang, p0, text, now, had) {
  const m = made(lang); const p = m.soft ? p0.without((f, i) => i > 0 && i < 3 && m.soft.test(f)) : p0; let a = 0; let b = p.n; let can = false; for (let i = 0; i < 4; i++) { const s = p.flat(a, b); const x = m.first.exec(s) || (!can && m.can.exec(s)); if (!x || x[0] === s) break; if (!m.first.test(s)) can = true; a += count(x[0]); } for (let i = 0; i < 2; i++) { const s = p.flat(a, b); const x = m.thanks.exec(s); if (!x || x[0].trim() === s) break; b -= count(x[0]); }
  const s = p.flat(a, b); const asks = /\?/.test(text) && !can;
  for (const o of m.orders) {
    if ((asks && !o.asks) || had.before.has(o.what)) continue; let from = a; let till = b; if (o.before) { const x = o.before.exec(s); if (!x) continue; from += count(x[0]); } if (o.behind && from < till) { const r = p.flat(from, till); const x = o.behind.exec(r); if (!x) { if (!o.loose) continue; } else till -= count(x[0]); } else if (o.behind && !o.loose) continue;
    if (o.cut) { const x = o.cut.exec(p.flat(from, till)); if (x) from += count(x[0]); else { const r = p.flat(from, till).split(' '); const i = r.findIndex((w) => o.cut.test(w)); if (i > 0) { const w = when(m, r.slice(0, i).join(' ')); if (w && w.marked) { const at = moment(w, now, false); const t = p.words(from + i + 1, till); if (at && t) return { is: o.what, text: t, ...at, lang }; } } } }
    const t = { from, to: till, s: p.flat(from, till), flat: p.flat, words: p.words }; const got = KINDS[o.what](m, t, now, o); if (got) return { is: o.what, ...got, lang }; if (LEAD.includes(o.what) && o.before) had.now.add(o.what);
  }
  had.now.forEach((x) => had.before.add(x)); return null;
}

/** What one language knows by its first word and then refuses ("google it"), no other language takes for the same. */
const LEAD = ['call', 'open', 'route', 'search'];

/** `text`: what was said, `now`: the phone's own clock as "2027-01-01T15:10", `lang`: the language of the phone, asked first. */
function order(q) {
  const text = nfc(String(q.text == null ? '' : q.text)).trim(); const c = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(String(q.now || '')); if (!c) throw new Error('now is missing'); if (!text || text.length > 200 || /\n/.test(text) || several(text)) return { is: '' };
  const now = new Date(Date.UTC(+c[1], c[2] - 1, +c[3], +c[4], +c[5])); const p = parts(text); if (p.n < 2 || p.n > 30) return { is: '' }; const own = String(q.lang || '').slice(0, 2).toLowerCase(); const langs = Object.keys(LANGS);
  const had = { before: new Set(), now: new Set() }; for (const l of [own, ...langs.filter((x) => x !== own)]) { const a = LANGS[l] && read(l, p, text, now, had); if (a) return a; } return { is: '' };
}
module.exports = { order };
};
var module = { exports: null };
/**
 * The phones' side of the computer's rules: one question as JSON text, one answer as JSON text. It is the last part of phones/rules.js (made by phones/tools/rules.js) and holds no rule of its own about
 * sending; only the two lists at its end, what asks for buying and for deleting, come from the Android app (core/Drafts.kt before). The questions stand in phones/README.md, part 3.
 */
const sending = need('sending'); const doubt = need('doubt'); const { createUnsent } = need('unsent'); const field = need('writing-field'); const store = need('store'); const orders = need('orders');
const list = (x) => [].concat(x == null ? [] : x).map((t) => String(t == null ? '' : t)).filter((t) => t.trim()); const text = (x) => String(x == null ? '' : x);
/** The computer's texts for the AI speak of a line that the phones do not have. */
const ours = (t) => t.replace('; where you write lines, begin with this one, their words copied as they stand: yes send <their words>', '');

let un = null; let job = null;
const words = () => [job.order, ...job.said]; const hear = (q) => { if (!un) throw new Error('no job has begun'); if (q.said) job.said = list(q.said); };

/** What the hands see now, as unsent.js wants it: { app, at, fields: the texts in the fields, buttons: the names of what can be pressed, hand: has the person touched the screen since the text was written, piece: no field that was written in is in sight, so nobody knows what stands beside it }. A phone shows a piece of a page: a button that sends, once seen beside the text, is still there when it is covered or scrolled away. */
const seen = (v) => { if (!v) return null; const t = list(v.buttons); const sends = chats(v) || t.some(sends1) || (!!job && job.near !== null && job.near === text(v.at)); return { at: text(v.at), fields: list(v.fields), names: t, button: sends || t.some(sending.replies) || (v.piece === true ? null : false), sends, hand: !!v.hand, chat: chats(v) }; };
const chats = (q) => need('gate').isChatApp({ name: text(q.app) });
/** Words as in a text, and not the name of a town in a field (live-loop.js); and a field to search with. */
const prose = (s) => (/\s/.test(s) && (s.length >= 20 || s.split(/\s+/).length >= 4)) || /[\u3040-\u30ff\u3400-\u9fff]{6}/.test(s); const SEEKS = /search|find|address|url|suche|buscar|recherch|cerca|szukaj|поиск|搜|検索|검색|بحث|खोज|খুঁজ/i;
/** What stands in the fields: texts, or { label, text }. */
const written = (x) => [].concat(x == null ? [] : x).map((t) => (t && typeof t === 'object' ? { label: text(t.label), text: text(t.text) } : { label: '', text: text(t) })).filter((t) => t.text.trim());
/** A field for the person it goes to. */
const TO = /^\W*(?:to|recipients?|an|empfänger|à|destinataires?|para|destinatarios?|destinatári[oa]s?|a|destinatar[io]+|aan|ontvangers?|do|odbiorc[ay]|кому|получател[ьи]|одержувач|kime|alıcı(?:lar)?|إلى|المستلم|को|प्राप्तकर्ता|প্রাপক|收件人|宛先|받는 ?사람)(?:\W*$|[:：,(])/iu;
/** What the job before left open, while it is still meant: after twelve hours nobody means it any more. */
const still = (l) => (l && l.open && (l.texts || []).length ? l : null);
const sends1 = (label) => sending.goesOut({ command: { cmd: 'click' }, element: { kind: 'button', label: text(label) } }) === 'send';

/** An answer for which the hands may have to look again. Until it is there every call gives { later: true }, or { look: true } when a new look is wanted. */
let open = null;
function slowly(view, f) {
  const me = { view: seen(view), want: null, out: null }; open = me;
  un.looks = (again) => (again ? new Promise((done) => { me.want = done; }) : Promise.resolve(me.view));
  f().then((out) => { me.out = out || {}; }, (e) => { me.out = { error: text(e && e.message) }; }); return { later: true };
}
function more(q) {
  if (!open) throw new Error('nothing is on its way'); if (open.out) { const o = open.out; open = null; return o; }
  if (open.want && q.view !== undefined) { const f = open.want; open.want = null; open.view = seen(q.view); f(open.view); return { later: true }; } return open.want ? { look: true } : { later: true };
}

/** "Make it shorter" after "Draft a post": what is added to a draft leaves it a draft. The job that began the text counts, and what was changed in it since. null: it is none of that. */
function adds(now, before) { const k = sending.keeping(now); if (k.is || k.doubt || !now.length || !before.length || !sending.asksChange(now.slice(0, 1))) return null; let i = before.length - 1; while (i > 0 && sending.asksChange([before[i]])) i--; const old = sending.keeping(before.slice(i)); return old.is === 'stays' || old.doubt ? old : null; }

const DO = {
  /** What these words say about sending, without a job: `now` the order and what was said since, `before` the orders before it in the same talk. */
  words(q) {
    const now = list(q.now); const before = list(q.before); const k = adds(now, before) || sending.keeping(now);
    const own = now.flatMap(speaks);
    return { is: k.is || (k.doubt ? 'doubt' : ''), kind: k.kind || '', of: text(k.of), bare: !!k.bare, wants: sending.wantsOut(now), change: sending.asksChange(now), buys: own.some((t) => BUYS.test(t) || BUYS_PACKED.test(t)), wipes: own.some((t) => WIPES.test(t) || WIPES_PACKED.test(t)) };
  },
  /** A new job. `left`: what the job before gave at its end, `answer`: what the person was told then, `done`: was that job done; `before`: the orders before it in this talk, for when nothing else is known of them. Gives { yes }: these words are their yes to what was left open. The steps are those of the computer's app (app/lib/service.js). */
  begin(q) {
    const order = text(q.order); const old = q.left || null; const answer = text(q.answer); const waits1 = answer ? sending.waitsFor({ said: answer, wipes: true }) : ''; const bids = !!still(old) && !['pay', 'delete', 'send'].includes(waits1) && sending.bids(order);
    const open1 = bids || ((!waits1 || waits1 === 'ask') && !!old && !!old.waits && (q.done !== false || !!old.owed) && !sending.asks(sending.unquoted(answer)) && !sending.lauds(order) && (!old.by || !!old.owed) && !!sending.lets(order, { waits: 'send' }) && !sending.lets(order, { waits: '' }));
    const waits = open1 ? 'send' : waits1; const yes = waits === 'send' && !!sending.lets(order, { waits }); job = { order, said: list(q.said), settled: [], typed: '', before: old ? [] : list(q.before), store: !!q.store, asked: '', agreed: '', near: null }; un = createUnsent(); open = null; un.begin({ order, said: () => job.said, before: old, yes, asked: waits1 === 'send' }); return { yes };
  },
  /** A text was written. `field`: { label, hint, many: has it room for many lines }, `beside`: does a button that sends stand there too. Of a password nothing is told. */
  wrote(q) {
    hear(q); if (q.beside) job.near = text(q.at); else if (job.near !== text(q.at)) job.near = null; const t = text(q.text).trim(); const f = q.field || {}; const e = { kind: f.many ? 'text area' : 'text field', label: text(f.label), placeholder: text(f.hint) };
    if (t && !SEEKS.test(`${e.label} ${e.placeholder}`) && (f.many || prose(t) || (field.said(t) && (q.beside || chats(q) || field.writesIn(e))))) { job.typed = t.slice(0, 300); un.wrote(job.typed, text(q.at), !chats(q) && field.plain(e, !prose(t))); }
    un.acted(); un.touched(/[\p{L}\p{N}]/u.test(t)); return {};
  },
  /** Something was pressed that is no field: a button with this name, or Enter (no name). `sends`: the phone's own rules say that it sends. */
  pressed(q) { hear(q); const l = text(q.label); const goes = !!q.sends || (!!l && sends1(l)); const opens = !goes && sending.replies(l); un.pressed(goes || opens, opens, text(q.at)); if (!goes && !opens) un.touched(false); return {}; },
  /** Something else was done: an app opened, a page scrolled, a switch set. `changed`: it can have changed what stands in a text. */
  did(q) { hear(q); un.acted(); if (q.changed) un.touched(false); return {}; },
  /** Before something is pressed that lets a text go: may it? `texts`: what stands in the fields now; `label` and not `sends`: a button whose name alone does not say so ("Reply", "Share"), which sends when the text that was written stands beside it. is: '' or 'goes' yes; 'stays', 'nod', 'change' no; 'doubt' not now, and once it was said the same press goes through. `tell`: what the AI hears. */
  may(q) {
    hear(q); const own = written(q.texts); const texts = own.map((t) => t.text); const label = text(q.label).trim(); const open1 = (job.typed || un.drafts()) && texts.length > 0; const mute = job.store && !label && open1; if (q.sends === false && !sends1(label) && !(sending.replies(label) && open1) && !mute) return { is: '' };
    if (un.untouched() && sending.asksChange(words())) { const same = un.untouched(texts); if (same && (!un.wasTouched || (same === 'same' && !job.saidSame && !sending.beside(words())))) { job.saidSame = true; return { is: 'change', tell: sending.HELD_CHANGE }; } }
    const past = adds(words(), job.before); if (past && past.is === 'stays') { un.held(); return { is: 'stays', tell: sending.HELD_DRAFT }; }
    const w = un.stance(texts, !!job.typed) || (past && { words: past.of, old: '' }); if (!w) return goes(q, own, sending.keeping(words()).is);
    if (w === 'stays' || w === 'nod') { un.held(); return { is: w, tell: w === 'nod' ? sending.HELD_NOD : sending.HELD_DRAFT }; }
    if (job.settled.includes(w.words)) return goes(q, own, ''); job.settled.push(w.words); return { is: 'doubt', tell: ours(sending.HELD_DOUBT(text(w.words).slice(0, 400), text(w.old).slice(0, 300))) };
  },
  /** The person's answer to "Send it?", as words or a pressed button. Nothing else is a yes, and it counts for the text and the receiver they were asked about, once. */
  agreed(q) { hear(q); const yes = !!job.asked && (q.button === true || (!!text(q.words).trim() && !!sending.lets(text(q.words), { waits: true }))); job.agreed = yes ? job.asked : ''; job.asked = ''; return { yes }; },
  /** Do these words order something that the stores' builds do not help to get? Of which kind, or ''. */
  never(q) { const k = store.never(text(q.words)); return k ? { never: k, tell: NEVER } : { never: '' }; },
  /** In the stores' builds, before every press on a page. */
  shop(q) {
    const l = text(q.label); const pays = sending.goesOut({ command: { cmd: 'click' }, element: { kind: 'button', label: l }, app: { kind: 'web', name: 'web', url: text(q.url), title: text(q.title) } }) === 'pay' || q.pays === true; const basket = store.basket(l); const account = store.account(l); if (!pays && !basket && !account) return { is: '' };
    const k = store.goods(`${text(q.name)}\n${text(q.title)}\n${l}`, q.host); if (k) return { is: 'never', why: k, tell: NEVER }; if (pays) return { is: 'theirs', why: 'pay', tell: 'Here it costs money, and that press is always the person’s. The page is theirs now.' };
    const t = basket ? store.thing({ name: text(q.name), title: text(q.title), words: list(q.words) }) : 'real'; return t === 'real' ? { is: '' } : { is: 'theirs', why: t, tell: t === 'digital' ? 'This is no thing that somebody brings, but a file, a code, credit or a subscription. SwoopDive puts none of that into a basket: the page is the person’s now.' : 'It does not stand on this page for certain that this is a real thing or a service at a place, so SwoopDive does not put it into a basket: the page is the person’s now.' };
  },
  /** Before a job ends with this sentence. Gives { tell } for the AI, once; or { status, message } where the person hears something else; or {} when it is right. Then `more` until it is there. */
  ends(q) { hear(q); return slowly(q.view, async () => { const tell = await un.doubt(text(q.say), text(q.proof), !!q.filed); return tell ? { tell } : un.truth(text(q.say)) || {}; }); },
  /** At the end of a job: what it leaves open, for the next `begin`. */
  left(q) { hear(q); return slowly(q.view, async () => ({ left: await un.left(text(q.answer)) })); },
  more,
  /** An order that needs no AI (phones/orders.js), or { is: '' }. `store`: in the stores' builds neither a search nor a route leads to what they do not help to get. */
  order(q) { const a = orders.order(q); const k = q.store && (a.is === 'search' || a.is === 'route') ? store.never(text(q.text)) || store.goods(text(a.for || a.to), '') : ''; return k ? { is: 'never', why: k, lang: a.lang } : a; },
  /** What does a button of this name do: send, pay or ''? `url`, `title`: of the page it stands on. */
  button(q) { return { goes: sending.goesOut({ command: { cmd: 'click' }, element: { kind: text(q.kind) || 'button', label: text(q.label) }, app: { kind: 'web', name: 'web', url: text(q.url), title: text(q.title) } }) }; },
  /** Are these words the person's yes to what they were asked? `to`: send, pay or delete. */
  yes(q) { const t = text(q.words); return { yes: q.to === 'pay' ? sending.buys(t, { waits: true }) : q.to === 'delete' ? sending.wipes(t, { waits: true }) : sending.lets(t, { waits: true }) }; },
  /** What would a yes do after this sentence? send, pay, delete, ask (something else) or ''. */
  waits(q) { return { waits: sending.waitsFor({ said: text(q.say), wipes: true }) }; },
  /** Does this sentence say that something has gone out ('sent') or was saved ('saved')? */
  claims(q) { return { claims: need('unsent').claims(text(q.say)) }; },
};

const NEVER = 'SwoopDive does not help to get this: no shop is looked for, nothing is put into a basket and no account is made. End the job and say so in one sentence.';
/** In a build for a store nothing goes out before the person has said yes to this very text and receiver. */
function goes(q, own, is) {
  if (!job.store) return { is }; const field1 = own.find((t) => TO.test(t.label)); const to = field1 ? field1.text.trim() : text(q.to).trim(); const say = own.filter((t) => t !== field1).map((t) => t.text.trim()).join('\n'); const where = text(q.where || q.at); const key = JSON.stringify([to, say, where]);
  if (job.agreed && job.agreed === key) { job.agreed = ''; return { is: 'goes' }; } job.agreed = ''; job.asked = key; return { is: 'ask', to, text: say, where };
}

/** The parts of an order that speak to the app, and not what it dictates or what a text is to be about. */
const WRITES = /^[^\p{L}]*(?:(?:please|now|and|then|bitte|und|dann)[\s,]+)*(?:write|draft|compose|comment|schreib\p{L}*|verfass\p{L}*|entw\p{L}*|écri\p{L}*|rédig\p{L}*|escrib\p{L}*|redact\p{L}*|scriv\p{L}*|napisz|напиши|লেখো|लिखो)(?!\p{L})/iu;
const speaks = (t) => doubt.apart(t).asks.map((p) => p.trim()).filter((p) => p && !WRITES.test(p));
const whole = (s) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${s})(?![\\p{L}\\p{M}\\p{N}])`.normalize('NFC'), 'iu');

/** Words that ask for something to be bought. Only then the hands may press the button that pays after three seconds; otherwise they wait for a yes. */
const BUYS = whole(String.raw`buy(?:ing)?|purchase|order(?:ing)?\s+(?:it|this|that|them|me|us|a|an|the|some|one|two|three|four|five|six|\d+|more|another|my\s+usual|food|pizza)|pay(?:ing)?|book(?:ing)?\s+(?:it|this|that|me|us|a|an|the|one|two|three|\d+|tickets?)|place\s+(?:the\s+|my\s+|an\s+)?order|subscribe|donate|top\s+up|check\s*out|transfer|send\s+(?:\S+\s+){0,3}[$€£¥₹৳]?\d+|kauf(?:e|en)?|bestell(?:e|en)?|(?:be)?zahl(?:e|en)?|buch(?:e|en)?|überweis(?:e|en)?|achète(?:r|z)?|commande(?:r|z)?|paie|paye(?:r|z)?|réserve(?:r|z)?|compra(?:r)?|cómpra(?:me|lo)|pide|pedir|paga(?:r)?|reserva(?:r)?|compre|peça|pague|reserve|acquista(?:re)?|ordina(?:re)?|prenota(?:re)?|kup|zamów|zapłać|купи(?:ть)?|закажи|оплати|satın\s+al|sipariş\s+ver|öde|खरीदो|खरीदें|खरीद|ऑर्डर|भुगतान|बुक|কিনো|কেনো|কিনে|কিনুন|অর্ডার|পেমেন্ট|বুক|اشتر|اطلب|ادفع`);
const BUYS_PACKED = /买|購買|购买|下单|付款|支付|预订|買って|購入|注文|予約|支払|구매|주문|결제|예약/u;
/** Did the person themself speak of deleting? */
const PACKED = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; const DELETES = need('gate').LOCAL_FLOOR.delete; const plain = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WIPES = whole([String.raw`delete|remove|erase|uninstall|discard|clear|empty|trash|wipe|throw (?:it |them )?away|get rid of|cancel|unsubscribe|deactivate|close (?:the |my )?account|clean up`, ...DELETES.filter((t) => !PACKED.test(t)).map(plain), 'lösche', 'entferne', 'leere', 'deinstalliere', 'supprime', 'efface', 'vide', 'désinstalle', 'borra', 'vacía', 'apague', 'exclua', 'remova', 'cancella', 'svuota', 'удали', 'сотри', 'видали', 'हटाओ', 'मिटाओ', 'डिलीट', 'মুছে', 'মোছো', 'ডিলিট'].join('|'));
const WIPES_PACKED = new RegExp(DELETES.filter((t) => PACKED.test(t)).map(plain).join('|'), 'u');

module.exports = (asked) => { let a; try { const q = JSON.parse(asked); const f = Object.prototype.hasOwnProperty.call(DO, q.do) ? DO[q.do] : null; a = f ? f(q) : { error: 'no such question' }; } catch (e) { a = { error: String((e && e.message) || e) }; } return JSON.stringify(a); };
return module.exports;
})();
