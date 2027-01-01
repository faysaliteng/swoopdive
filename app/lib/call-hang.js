'use strict';
/**
 * Does the user want the call that is on to be ended, now? "Don't hang up" wants the opposite, "tell her to stop by and call me" is something to pass on, and "hang up when she is done" is for the one that talks. What is no clear wish to hang up goes to the
 * one that talks, which can say goodbye and hang up by itself; "stop" ends everything at once in any case.
 */
const EN = "(?:hang(?:ing)? up|disconnect(?:ing)?|(?:end|stop|leave|drop|finish|decline|reject|cancel|quit|abort)(?:ing)? (?:(?:the|this|that|my|our|your|her|his|any) (?:(?!(?:and|or|to)(?!\\p{L}))\\p{L}+ )?)?(?:call(?:ing)?|ringing|diall?ing))(?!\\p{L})";
const DE = "(?:auf(?:zu)?leg\\p{L}*|leg\\p{L}{0,2} (?:(?!nicht(?!\\p{L}))\\p{L}+ ){0,3}auf(?=\\W*$|\\s*[,.;:!?]| (?:und|wenn|sobald|falls|nachdem|bevor|jetzt|bitte|sofort)(?!\\p{L})))"; const HANG = `(?<!\\p{L})(?:${EN}|${DE}|raccroch\\p{L}*|cuelg\\p{L}*|deslig\\p{L}*|riaggancia\\p{L}*)`;
const HANGS = new RegExp(HANG, 'iu');
/** "No, please don't hang up yet": with the words that only lead to it and end it, so that what is left can be read for itself. */
const STAYS = new RegExp(`(?<!\\p{L})(?:(?:no|nein|nee|non|não|nao|please|oh|ok|okay|hey|stop|wait|but|and|bitte|warte|halt|aber|und)[\\s,.!]+)*(?:(?:you|i|we|she|he|they|it|du|ihr|sie|er|ich) (?:(?:should|must|may|can|will|sollst|soll|darfst|darf|musst|sollen|will|möchte) )?)?(?:${[
  `(?<!why )(?:(?:do|does|did|must|should)n['’]?t|not|never|do not) (?:(?:you|ever|just|yet|please|dare|to|have|want|need|wanna|her|him|them|me|us|let|make) ){0,5}${EN}`, `(?:noch )?nicht (?:(?:gleich|jetzt|sofort|einfach|schon|wieder|bitte) )*auf(?:zu)?leg\\p{L}*`, 'leg\\p{L}{0,2} (?:\\p{L}+ ){0,3}?nicht (?:\\p{L}+ )?auf(?!\\p{L})',
  "ne (?:(?:me|lui|pas|nous) )*raccroch\\p{L}*", '(?:pas|jamais) raccroch\\p{L}*', 'raccroch\\p{L}* (?=pas(?!\\p{L}))', '(?:no|nunca) (?:(?:me|le|la|lo) )*cuelgu\\p{L}*', '(?:não|nao|nunca) (?:\\p{L}+ )?deslig\\p{L}*', '(?:non|mai) riaggancia\\p{L}*'].join('|')})(?:,? (?:yet|now|please|first|again|on (?:me|her|him|them|us)|jetzt|bitte|noch|pas|encore|todavía|aún|ainda|ancora)(?!\\p{L}))*`, 'giu');
/** Not now: "before you hang up, ask her …", "when she is done, hang up", "hang up if it is the machine", "did she hang up?" */
const WHO = '(?:you|we|she|he|they|i|it|that|this|the|her|his|all)'; const LATER = new RegExp(`(?<!\\p{L})(?:(?:before|until|till|once|after) (?:${WHO}|hanging)|when|if|unless|as soon as (?!possible)|did|does|has|bevor|ehe|wenn|falls|sobald|nachdem|bis (?:du|ich|sie|er|wir)|avant|quand|dès|antes|cuando|prima|quando)(?!\\p{L})[^.!?;]*?${HANG}|${HANG}(?:,? (?:please|bitte|then|dann))?,? (?:when|if|once|after|unless|until|as soon as (?!possible)|in (?:a|an|one|two|three|five|ten|einer|zwei|drei|fünf|zehn|\\d+)|wenn|falls|sobald|nachdem|bevor|quand|dès|si|cuando|quando|se)(?!\\p{L})`, 'iu');
const AT_LAST = new RegExp(`(?:[,.;!]|(?<!\\p{L})(?:and|then|und|dann|et|puis|y|e|en))\\s*(?:(?:then|just|please|bitte|dann|puis|you can|to) )*${HANG}(?:,? (?:now|please|then|immediately|jetzt|bitte|sofort))*\\W*$`, 'iu'); const THEY = /^\W*(?:(?:and|also|then|but|und|auch|aber|dann) )*(?:she|he|they|sie|er) (?:can|could|may|might|should|must|will|kann|könnte|soll|sollte|darf|muss|will)(?!\p{L})/iu;
/** What is left without "don't hang up"; empty when nothing else was said. */
const rest = (t) => String(t || '').replace(STAYS, ' ').replace(/\s+/g, ' ').replace(/^[\s,.;:!?-]+|[\s,;:-]+$/g, '').replace(/^\W+$/, '');
/** `more`: is it something to pass on? (call-job.js) */
function hangs(text, more = () => false) { const t = rest(text); return HANGS.test(t) && !LATER.test(t) && !(((more(t) && !/^\W*let(?:['’]?s| us)(?!\p{L})/iu.test(t)) || THEY.test(t)) && !AT_LAST.test(t)); }
module.exports = { rest, hangs };
