'use strict';
/**
 * Is what somebody says while a card asks (card.js) its answer? "Allow", "yes", "pay it": sending.js knows these words in many languages, and one word more that it does not know makes it no yes. A "no" is taken more
 * easily, because it only holds one step back: at the beginning of what is said, or anywhere in a few words. What is neither goes to the AI, which understands it.
 */
const { isStop, isPause, flat } = require('./words');
const NOT = String.raw`no|nope|nah|not|never|don['’]?t|do not|deny|denied|refuse|reject|nein|nicht|nö|niemals|ablehnen|abgelehnt|verbiete|non|ne|pas|jamais|refuse[rz]?|refusé|no lo|nunca|jamás|rechaza[r]?|deniega|não|nao|nunca|recusa[r]?|nega[r]?|mai|rifiuta(?:re)?|nega|nee|niet|nooit|weiger(?:en)?|nie|nigdy|odmawiam|odrzuć|нет|не|никогда|запретить|запрещаю|отклонить|ні|ніколи|заборонити|відхилити|hayır|değil|asla|reddet|izin verme|yapma|nahi|nahin|नहीं|नही|मत|ना|न|না|নয়|নাহ|لا|ليس|ارفض|رفض|مت|نہیں|نہ|نه|خیر|לא|אל|όχι|μη|μην|δεν|nej|inte|aldrig|ikke|nei|aldri|älä|nechci|nem|tidak|jangan|không|đừng|hapana|huwag|இல்லை|வேண்டாம்|வேண்டா|కాదు|వద్దు|లేదు|ಇಲ್ಲ|ಬೇಡ|അല്ല|വേണ്ട|ഇല്ല|ના|નહીં|નહી|ਨਹੀਂ|ਨਾ|ਨਾਂਹ`;
const CJK_NOT = '不|别|別|勿|拒绝|拒絕|いいえ|いや|だめ|ダメ|駄目|まだ|しない|ないで|拒否|아니|안\\s?돼|하지\\s?마|말아|싫어|거부|아직|ไม่|อย่า';
const FIRST = 'mat|na|ei|en|nu|usi|hindi'; // elsewhere in a sentence these are other words, or belong to another language
const STARTS = new RegExp(`^(?:(?:${NOT}|${FIRST})(?![\\p{L}\\p{M}\\p{N}])|(?:${CJK_NOT}))`, 'iu'); const HAS = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${NOT})(?![\\p{L}\\p{M}\\p{N}])|(?:${CJK_NOT})`, 'iu'); const NOTS = new RegExp(HAS.source, 'giu'); const CJK = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
/** Words that say "all" of what is still to come, after a yes or alone. */
const ALL = /(?<![\p{L}\p{M}])(?:all(?: of (?:them|it|those))?|everything|the rest|alles?|den rest|tou(?:s|tes)|tout|le reste|tod[oa]s?|el resto|o resto|tutt[ei]|tutto|il resto|allemaal|de rest|wszystk\p{L}+|все|всё|остальные|всі|hepsi|hepsini|tümü|सब|सभी|সব|সবগুলো|الكل|كلها|سب|همه)(?![\p{L}\p{M}])|全部|都|全て|すべて|모두|전부/giu; const FEW = /^(?:\s|[\p{P}\p{S}]|\d|too|as well|auch|aussi|también|anche|também|ook|też|тоже|भी|ও)*$/iu;
const DELETES = /^(?:(?:yes|ok|okay|sure|please|ja|oui|sí|si|sim)[\s,]+)*(?:delete|remove|erase|trash|lösch(?:e|en)?|entfernen?|supprime(?:r|z)?|efface(?:r|z)?|elimina(?:r|l[oa]s?)?|borra(?:r|l[oa]s?)?|apaga(?:r)?|cancellal[oaei]|verwijder(?:en)?|usuń|удали(?:ть|те)?|видали(?:ти)?|sil)(?:-l[ea]s?)?(?:\s+(?:it|them|this|that|these|those|es|sie|ihn|das|now|jetzt|please|bitte|het|ze|to|je|его|их))*$|^(?:हाँ[\s,]*)?(?:हटा|मिटा|डिलीट कर)\s?(?:दो|दीजिए|दें)$|^(?:হ্যাঁ[\s,]*)?(?:মুছে|ডিলিট করে)\s?(?:দাও|দিন|ফেলো|ফেলুন)$|^(?:はい)?(?:削除して|削除する|削除|消して)$|^(?:是的?)?(?:删除|删掉|刪除|刪掉)吧?$|^(?:네|예)?\s?(?:삭제해|삭제|지워)(?:\s?(?:줘|주세요))?$/iu;

/**
 * 'yes', 'no', 'all', 'stop' (the whole job, as at any other time), or ''. `more`: there is something in it for the AI as well ("no, change the address first").
 * kind: 'pay', 'send', 'delete' … ; all: the card has a button for all that is still to come; sending: src/sending.js
 */
function answerOf(text, { kind = '', all = false, sending }) {
  const t = String(text || '').normalize('NFC').trim(); const none = { is: '', more: true }; const plain = flat(t); if (!plain) return { is: '', more: false }; if (isStop(t)) return { is: 'stop', more: false }; if (isPause(t)) return { is: 'no', more: false };
  const agrees = (x) => { const s = sending.lets(x, { waits: true }); const b = sending.buys(x, { waits: true }); return kind === 'pay' ? b : kind === 'send' ? s : (s && b) || (kind === 'delete' && (DELETES.test(x.replace(/[\p{P}\p{S}]+$/u, '')) || DELETES.test(flat(x)))); };
  const less = t.replace(ALL, ' '); if (agrees(t)) return { is: all && less !== t ? 'all' : 'yes', more: false }; if (less !== t && (FEW.test(less) || agrees(less.replace(/\d+/g, ' ')))) return { is: all ? 'all' : 'yes', more: false };
  const count = (x) => (CJK.test(x) ? [...x.replace(/[^\p{L}\p{N}]/gu, '')].length / 2 : x.split(/[^\p{L}\p{M}\p{N}'’]+/u).filter(Boolean).length); const beside = count(plain.replace(NOTS, ' ')); // so many words besides the "no"
  return STARTS.test(plain) || STARTS.test(t) || (count(plain) <= 4 && HAS.test(t)) ? { is: 'no', more: beside > 2 } : none;
}
module.exports = { answerOf };
