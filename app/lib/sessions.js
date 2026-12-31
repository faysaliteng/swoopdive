'use strict';
/**
 * Sessions: the jobs that belong together. What was said in one is still known to the AI in the next job of it; a new session begins without that.
 * "New session", "forget this session", "delete the session about the invoices", "clear the history" are said to SwoopDive itself: no AI is asked.
 * Only whole sentences with the word for a session or the history count, so "start a new chat with Anna" stays a job, and nothing is taken for near enough.
 * "Delete the session with Anna" may as well mean a calendar: "forget" and "… from the history" can mean nothing else (`sure`), and neither can this one and the last one. The rest is asked first where the history has such a session, and is a job where it has none.
 */
const { flat } = require('./words');
const re = (s) => new RegExp(s.normalize('NFC'), 'u');
const GAP = 8 * 3600000; // as long as a talk is still known
/** For each language: a new one; how "forget" sounds before or behind; this one, the last one, all of them, the history; and "the one about …". `S`, `P`: one, several. */
const L = [
  { S: '(?:session|conversation)', P: '(?:sessions|conversations)', make: '(?:(?:please )?(?:(?:start|open|begin|create|make|give me|i want|let\'s start|can you (?:start|open|create|make)) )?(?:a |an |the )?(?:(?:brand )?new|fresh|another|empty) S(?: please| now)?)',
    kill: '(?:please |can you |could you )?(?:(forget)|delete|remove|erase|clear|drop)', own: '(?:this|that|this whole|this entire|the current|our|the whole|the entire|the)', last: '(?:the |my |our )?(?:last|previous)', all: '(?:all|all my|all the|all our|all of my|all of the|every|every single)', history: '(?:the |my |your |our )?(?:whole |entire |complete |full )?(?:history|session history|history of (?:my |the |our )?sessions)', from: '( from (?:the |my |your )?history)?(?: please| now)?',
    about: '(?:the |my |our |that )?S (?:about|with|on|where|for|named|called)(?: the| my| a)? (.+)', today: "(?:today's|from today|of today)", yesterday: "(?:yesterday's|from yesterday|of yesterday)" },
  { S: '(?:sitzung|session|unterhaltung)', P: '(?:sitzungen|sessions|unterhaltungen)', make: '(?:(?:bitte )?(?:(?:starte?|beginne?|offne|mache?|erstelle?|lege|ich mochte|ich will) )?(?:bitte )?(?:eine )?(?:ganz )?neue S(?: (?:starten|beginnen|anfangen|offnen|machen|erstellen|an))?(?: bitte)?)',
    kill: '(?:bitte )?(?:(vergiss|vergesse)|losche?|entferne?)', own: '(?:diese|diese ganze|die aktuelle|die jetzige|unsere)', last: '(?:die |meine )?(?:letzte|vorige|vorherige)', all: '(?:alle|alle meine|alle unsere)', history: '(?:den |meinen |deinen )?(?:ganzen |gesamten )?verlauf', from: '( aus dem verlauf)?(?: bitte)?',
    about: '(?:die |meine |unsere )?S (?:uber|mit|zu|zum|zur|namens|wegen)(?: den| die| das| dem| der| meine[nrms]?)? (.+)', today: '(?:von heute|die heutige|heutige)', yesterday: '(?:von gestern|die gestrige|gestrige)' },
  { S: '(?:session|conversation)', P: '(?:sessions|conversations)', make: "(?:(?:(?:commence|demarre|ouvre|cree|lance|je veux) )?(?:une )?nouvelle S(?: s'il te plait| s'il vous plait)?)",
    kill: '(?:(oublie)|efface|supprime)', own: '(?:cette|toute cette|la|notre)', last: '(?:la |ma )?(?:derniere|precedente)', all: '(?:toutes les|toutes mes)', history: "(?:l'|mon |ton |tout l'|tout mon )historique", from: "( de l'historique)?(?: s'il te plait| s'il vous plait)?",
    about: '(?:la |ma |notre )?S (?:sur|avec|de|des|du|pour|a propos de|concernant)(?: les| la| le| mes| mon| ma)? (.+)', today: "(?:d'aujourd'hui)", yesterday: "(?:d'hier)" },
  { S: '(?:sesion|conversacion)', P: '(?:sesiones|conversaciones)', make: '(?:(?:(?:empieza|inicia|abre|crea|comienza|quiero) )?(?:una )?(?:nueva S|S nueva)(?: por favor)?)',
    kill: '(?:(olvida)|borra|elimina)', own: '(?:esta|toda esta|la|nuestra)', last: '(?:la |mi )?(?:ultima|anterior)', all: '(?:todas las|todas mis)', history: '(?:el |mi |tu |todo el |todo mi )?historial', from: '( del historial)?(?: por favor)?',
    about: '(?:la |mi |nuestra )?S (?:sobre|con|de|para)(?: las| los| la| el| mis| mi)? (.+)', today: '(?:de hoy)', yesterday: '(?:de ayer)' },
  { S: '(?:sessao|conversa)', P: '(?:sessoes|conversas)', make: '(?:(?:(?:comece|inicie|abra|crie|quero) )?(?:uma )?nova S(?: por favor)?)',
    kill: '(?:(esqueca)|apague|exclua|elimine)', own: '(?:esta|essa|toda esta|a|nossa)', last: '(?:a |minha )?(?:ultima|anterior)', all: '(?:todas as|todas as minhas)', history: '(?:o |meu |o meu |todo o )?historico', from: '( do historico)?(?: por favor)?',
    about: '(?:a |minha |nossa )?S (?:sobre|com|de|para)(?: as| os| a| o| minhas| meu)? (.+)', today: '(?:de hoje)', yesterday: '(?:de ontem)' },
  { S: '(?:sessione|conversazione)', P: '(?:sessioni|conversazioni)', make: '(?:(?:(?:inizia|avvia|apri|crea|voglio) )?(?:una )?nuova S(?: per favore)?)',
    kill: '(?:(dimentica)|cancella|elimina)', own: '(?:questa|tutta questa|la|nostra)', last: "(?:l'|la |la mia )?(?:ultima|precedente)", all: '(?:tutte le|tutte le mie)', history: '(?:la |la mia |tutta la )?cronologia', from: '( dalla cronologia)?(?: per favore)?',
    about: '(?:la |la mia |la nostra )?S (?:su|con|di|sulle|sui|sulla|per)(?: le| i| la| il| mie| miei)? (.+)', today: '(?:di oggi)', yesterday: '(?:di ieri)' },
  { S: '(?:सेशन|सत्र|बातचीत)', P: '(?:सेशन|सत्र)', make: '(?:(?:एक )?(?:नया|नई|नयी) S(?: (?:शुरू|शुरु|चालू|स्टार्ट) (?:करो|करें|कीजिए|कर दो)| (?:बनाओ|बनाइए|खोलो|खोलिए))?)', after: '(?:को )?(?:हिस्ट्री से )?(?:भूल जाओ|भूल जाइए|हटाओ|हटा दो|हटाइए|मिटाओ|मिटा दो|मिटाइए|डिलीट (?:करो|कर दो|कीजिए))',
    own: '(?:यह|ये|इस|यह वाला)', last: '(?:पिछला|पिछले|पिछली|आखिरी)', all: '(?:सारे|सभी|सब)', history: '(?:(?:सारी|पूरी|मेरी) )?(?:हिस्ट्री|इतिहास)', about: '(.+?) (?:वाला|वाले|वाली|के बारे में) S', today: '(?:आज का|आज के|आज की)', yesterday: '(?:कल का|कल के|कल की)' },
  { S: '(?:সেশন|সেশনটা|সেশনটি|কথোপকথন)', P: '(?:সেশন|সেশনগুলো)', make: '(?:(?:একটা |একটি )?নতুন S(?: (?:শুরু|চালু) (?:করো|করুন|কর)| (?:খোলো|খুলুন|বানাও|তৈরি করো|তৈরি করুন))?)', after: '(?:হিস্ট্রি থেকে )?(?:ভুলে যাও|ভুলে যান|মুছে ফেলো|মুছে ফেলুন|মুছে দাও|মুছে দিন|মোছো|ডিলিট (?:করো|করুন|করে দাও))',
    own: '(?:এই|এ)', last: '(?:আগের|শেষ|গত)', all: '(?:সব|সবগুলো|সমস্ত)', history: '(?:(?:সব|পুরো|আমার) )?(?:হিস্ট্রি|ইতিহাস)', about: '(.+?) (?:নিয়ে|সম্পর্কে|এর|র) S', today: '(?:আজকের)', yesterday: '(?:গতকালের|কালকের)' },
].map((l) => {
  const p = (s) => s.replace(/\bS\b/g, l.S).replace(/\bP\b/g, l.P); const any = `(?:${l.S}|${l.P})`;
  const wrap = (s) => re(l.after ? `^${p(s)} ${l.after}$` : `^${l.kill} ${p(s)}${l.from}$`);
  return { S: l.S, P: l.P, make: re(`^${p(l.make)}$`), own: wrap(`${l.own} ${l.S}`), last: wrap(l.last.includes("l'") ? `${l.last} ?${l.S}` : `(?:${l.last} ${l.S}|(?:la |a )?${l.S} (?:precedente|anterior))`), all: wrap(`(?:${l.all} ${any}|${l.history})`),
    day: ['today', 'yesterday'].map((d) => [d, wrap(`(?:(?:the |my |all |all the |all my |die |alle |les |toutes les |las |todas las |as |todas as |le |tutte le |सारे |সব )?(?:${l[d]} (${l.P})|${l[d]} ${l.S}|(${l.P}) ${l[d]})|(?:the |my |die |la |a )?${l.S} ${l[d]})`)]),
    about: l.after ? wrap(l.about) : re(`^${l.kill} ${p(l.about)}$`), tail: l.after ? null : re(`${l.from}$`), forget: l.after ? null : re(`^${l.kill} `) };
});
const P = ['sessions|conversations|sitzungen|unterhaltungen|sesiones|conversaciones|sessoes|conversas|sessioni|conversazioni', 'सारे|सभी|सब', 'সব|সবগুলো|সেশনগুলো'].map((s) => re(`(?:^| )(?:${s})(?= |$)`));
/** "Clear the history" may mean the one of a browser; "all sessions" and "your history" are its own. */
const NAMED = re(`(?:^| )(?:${L.map((l) => `${l.S}|${l.P}`).join('|')}|your|deinen|ton|tu|teu|seu|tua)(?= |$)`);
const SURE = /(?:भूल जा|ভুলে যা|हिस्ट्री से|হিস্ট্রি থেকে)/u;
/** The other languages that SwoopDive speaks, whole sentences: a new one, this one, the last one, all of them, the history, and "the one about …" with a word that can only mean forgetting. */
const MORE = {
  nl: ['(?:(?:start|begin|open|maak) )?(?:een )?nieuwe (?:sessie|conversatie)', '(?:vergeet|verwijder|wis) (?:deze|dit) (?:sessie|conversatie|gesprek)', '(?:vergeet|verwijder|wis) (?:de |mijn )?(?:laatste|vorige) sessie', '(?:vergeet|verwijder|wis) alle (?:mijn )?sessies', '(?:wis|verwijder) (?:de|mijn|je) geschiedenis', 'vergeet de sessie (?:over|met) (?:de |het )?(.+)'],
  pl: ['(?:(?:zacznij|rozpocznij|otworz|utworz) )?(?:nowa|nowe) (?:sesja|sesje)', '(?:zapomnij|usuń|usun|skasuj) te sesje', '(?:zapomnij|usuń|usun|skasuj) (?:ostatnia|poprzednia) sesje', '(?:zapomnij|usuń|usun|skasuj) wszystkie sesje', '(?:usuń|usun|wyczysc|skasuj) (?:cala )?historie', 'zapomnij sesje (?:o|z) (.+)'],
  ru: ['(?:(?:начни|начать|открой|создай) )?(?:новая сессия|новую сессию|новый сеанс)', '(?:забудь|удали|сотри) (?:эту сессию|этот сеанс)', '(?:забудь|удали|сотри) (?:последнюю|прошлую|предыдущую) сессию', '(?:забудь|удали|сотри) все сессии', '(?:очисти|удали|сотри) (?:всю )?историю', 'забудь сессию (?:про|о|об|с) (.+)'],
  uk: ['(?:(?:почни|розпочни|відкрий|створи) )?(?:нова сесія|нову сесію|новий сеанс)', '(?:забудь|видали|зітри) (?:цю сесію|цей сеанс)', '(?:забудь|видали|зітри) (?:останню|минулу|попередню) сесію', '(?:забудь|видали|зітри) (?:всі|усі) сесії', '(?:очисти|видали|зітри) (?:всю |усю )?історію', 'забудь сесію (?:про|з) (.+)'],
  tr: ['yeni (?:bir )?oturum(?: (?:baslat|ac|olustur))?', 'bu oturumu (?:unut|sil)', '(?:son|onceki) oturumu (?:unut|sil)', 'tüm oturumları (?:unut|sil)|(?:tum|butun) oturumları (?:unut|sil)', '(?:tum )?gecmisi (?:sil|temizle)', '(.+?) (?:hakkındaki|ile ilgili) oturumu unut'],
  ar: ['(?:ابد[اأ] |افتح )?جلسة جديدة', '(?:انس|انسى|احذف|امسح) هذه الجلسة', '(?:انس|انسى|احذف|امسح) (?:الجلسة (?:الاخيرة|السابقة)|اخر جلسة)', '(?:انس|انسى|احذف|امسح) (?:كل|جميع) الجلسات', '(?:احذف|امسح) السجل', '(?:انس|انسى) الجلسة (?:عن|حول|مع) (.+)'],
  zh: ['(?:请)?(?:开始|打开|新建|创建)?(?:一个)?新的?(?:会话|對話|对话|會話)|新建(?:会话|对话)', '(?:请)?(?:忘记|忘掉|删除|刪除)(?:这个|這個|这次|当前)(?:会话|对话|會話|對話)', '(?:请)?(?:忘记|忘掉|删除|刪除)(?:上一个|上一個|上次的?|最后一个)(?:会话|对话|會話|對話)', '(?:请)?(?:忘记|忘掉|删除|刪除)(?:所有|全部)的?(?:会话|对话|會話|對話)', '(?:请)?(?:清除|清空|删除|刪除)(?:所有|全部)?(?:历史记录|历史|歷史記錄)', '(?:请)?(?:忘记|忘掉)(?:关于|關於)?(.+?)的(?:会话|对话|會話|對話)'],
  ja: ['新しい(?:セッション|会話)(?:を?(?:始めて|開始して?|開いて|作って)(?:ください)?)?', '(?:この|今の)(?:セッション|会話)を(?:忘れて|削除して?|消して)(?:ください)?', '(?:最後|前|前回)の(?:セッション|会話)を(?:忘れて|削除して?|消して)(?:ください)?', '(?:すべて|全て|全部)の(?:セッション|会話)を(?:忘れて|削除して?|消して)(?:ください)?', '履歴を(?:消去して?|削除して?|消して)(?:ください)?', '(.+?)(?:について)?の(?:セッション|会話)を忘れて(?:ください)?'],
  ko: ['새(?:로운)? ?(?:세션|대화)(?:을|를)?(?: ?(?:시작해|시작|열어|만들어)(?: ?줘)?)?', '(?:이|지금) ?(?:세션|대화)(?:을|를|은|는)? ?(?:잊어|삭제해|지워)(?: ?줘)?', '(?:마지막|지난|이전) ?(?:세션|대화)(?:을|를)? ?(?:잊어|삭제해|지워)(?: ?줘)?', '(?:모든|전체) ?(?:세션|대화)(?:을|를)? ?(?:잊어|삭제해|지워)(?: ?줘)?', '(?:기록|히스토리)(?:을|를)? ?(?:삭제해|지워)(?: ?줘)?', '(.+?)(?:에 대한|에 관한)? (?:세션|대화)(?:을|를)? ?잊어(?: ?줘)?'],
  sv: ['(?:(?:starta|borja|oppna) )?(?:en )?ny session', '(?:glom|ta bort|radera) (?:den har|denna) session(?:en)?', '(?:glom|ta bort|radera) (?:den )?(?:senaste|sista|forra) sessionen', '(?:glom|ta bort|radera) alla sessioner', '(?:rensa|ta bort|radera) (?:hela )?historiken', 'glom sessionen (?:om|med) (.+)'],
  da: ['(?:(?:start|begynd|åbn|abn) )?(?:en )?ny session', '(?:glem|slet) denne session', '(?:glem|slet) (?:den )?(?:sidste|forrige|seneste) session', '(?:glem|slet) alle sessioner', '(?:ryd|slet) (?:hele )?historikken', 'glem sessionen (?:om|med) (.+)'],
  fi: ['(?:(?:aloita|avaa) )?uusi (?:istunto|keskustelu)', '(?:unohda|poista) tama (?:istunto|keskustelu)', '(?:unohda|poista) (?:viimeisin|edellinen|viime) (?:istunto|keskustelu)', '(?:unohda|poista) kaikki (?:istunnot|keskustelut)', '(?:tyhjenna|poista) (?:koko )?historia', 'unohda istunto aiheesta (.+)'],
  cs: ['(?:(?:zacni|spust|otevri) )?(?:nova relace|novou relaci|nove sezeni)', '(?:zapomen|smaz|odstran) (?:tuto|tuhle) relaci|(?:zapomen|smaz|odstran) toto sezeni', '(?:zapomen|smaz|odstran) (?:posledni|predchozi|minulou) relaci', '(?:zapomen|smaz|odstran) vsechny relace', '(?:vymaz|smaz) (?:celou )?historii', 'zapomen relaci (?:o|s) (.+)'],
  sk: ['(?:(?:zacni|spusti|otvor) )?(?:nova relacia|novu relaciu)', '(?:zabudni|zmaz|odstran|vymaz) tuto relaciu', '(?:zabudni|zmaz|odstran|vymaz) (?:poslednu|predchadzajucu|minulu) relaciu', '(?:zabudni|zmaz|odstran|vymaz) vsetky relacie', '(?:vymaz|zmaz) (?:celu )?historiu', 'zabudni relaciu (?:o|s) (.+)'],
  sl: ['(?:(?:zacni|odpri) )?(?:nova seja|novo sejo)', '(?:pozabi|izbrisi) to sejo', '(?:pozabi|izbrisi) (?:zadnjo|prejsnjo) sejo', '(?:pozabi|izbrisi) vse seje', '(?:pocisti|izbrisi) (?:vso )?zgodovino', 'pozabi sejo (?:o|z|s) (.+)'],
  hr: ['(?:(?:zapocni|pokreni|otvori) )?(?:nova sesija|novu sesiju)', '(?:zaboravi|izbrisi|obrisi) ovu sesiju', '(?:zaboravi|izbrisi|obrisi) (?:zadnju|posljednju|prethodnu|proslu) sesiju', '(?:zaboravi|izbrisi|obrisi) sve sesije', '(?:ocisti|izbrisi|obrisi) (?:cijelu )?povijest', 'zaboravi sesiju (?:o|s|sa) (.+)'],
  bg: ['(?:(?:започни|отвори|създай) )?нова сесия', '(?:забрави|изтрий) тази сесия', '(?:забрави|изтрий) (?:последната|предишната) сесия', '(?:забрави|изтрий) всички сесии', '(?:изчисти|изтрий) (?:цялата )?история(?:та)?', 'забрави сесията (?:за|с|със) (.+)'],
  el: ['(?:(?:ξεκίνα|ξεκίνησε|άνοιξε) )?(?:μια )?νέα (?:συνεδρία|συνομιλία)', '(?:ξέχασε|ξέχνα|διάγραψε|σβήσε) αυτή(?:ν)? τη(?:ν)? (?:συνεδρία|συνομιλία)', '(?:ξέχασε|ξέχνα|διάγραψε|σβήσε) την (?:τελευταία|προηγούμενη) (?:συνεδρία|συνομιλία)', '(?:ξέχασε|ξέχνα|διάγραψε|σβήσε) όλες τις (?:συνεδρίες|συνομιλίες)', '(?:καθάρισε|διάγραψε|σβήσε) το ιστορικό', '(?:ξέχασε|ξέχνα) τη(?:ν)? συνεδρία (?:για|με) (.+)'],
  ro: ['(?:(?:incepe|porneste|deschide) )?(?:o )?(?:sesiune noua|noua sesiune)', '(?:uita|sterge) (?:aceasta sesiune|sesiunea asta|sesiunea aceasta)', '(?:uita|sterge) (?:ultima sesiune|sesiunea anterioara)', '(?:uita|sterge) toate sesiunile', 'sterge (?:tot )?istoricul', 'uita sesiunea (?:despre|cu) (.+)'],
  hu: ['(?:(?:kezdj|indits|nyiss) )?(?:egy )?uj (?:munkamenet(?:et)?|beszelgetes(?:t)?)', '(?:felejtsd el|torold) ezt a (?:munkamenetet|beszelgetest)', '(?:felejtsd el|torold) az (?:utolso|elozo) (?:munkamenetet|beszelgetest)', '(?:felejtsd el|torold) az osszes (?:munkamenetet|beszelgetest)', 'torold az (?:egesz )?elozmenyeket', 'felejtsd el a (.+?)(?:rol|rol szolo|val)? (?:munkamenetet|beszelgetest)'],
  id: ['(?:(?:mulai|buka|buat) )?sesi baru', '(?:lupakan|hapus) sesi ini', '(?:lupakan|hapus) sesi (?:terakhir|sebelumnya|tadi)', '(?:lupakan|hapus) semua sesi', '(?:hapus|bersihkan) (?:semua )?riwayat', 'lupakan sesi (?:tentang|dengan) (.+)'],
  vi: ['(?:(?:bat dau|mo|tao) )?(?:một |mot )?phien (?:lam viec )?moi', '(?:quen|xoa) phien (?:lam viec )?nay', '(?:quen|xoa) phien (?:lam viec )?(?:truoc|cuoi|vua roi)', '(?:quen|xoa) (?:tat ca|moi) (?:cac )?phien', '(?:xoa) (?:toan bo )?lich su', 'quen phien (?:lam viec )?(?:ve|voi) (.+)'],
  et: ['(?:(?:alusta|ava) )?(?:uus|uut) (?:seanss|seanssi|vestlus|vestlust)', '(?:unusta|kustuta) see (?:seanss|vestlus)', '(?:unusta|kustuta) (?:viimane|eelmine) (?:seanss|vestlus)', '(?:unusta|kustuta) koik (?:seansid|vestlused)', '(?:tuhjenda|kustuta) (?:kogu )?ajalugu', 'unusta seanss teemal (.+)'],
  lt: ['(?:(?:pradek|atidaryk) )?(?:nauja|naują) (?:sesija|seansas|seansa)', '(?:pamirsk|istrink) (?:sia sesija|si seansa)', '(?:pamirsk|istrink) (?:paskutine|ankstesne) sesija', '(?:pamirsk|istrink) visas sesijas', '(?:isvalyk|istrink) (?:visa )?istorija', 'pamirsk sesija apie (.+)'],
  lv: ['(?:(?:sac|atver) )?(?:jauna|jaunu) (?:sesija|sesiju)', '(?:aizmirsti|izdzes) so sesiju', '(?:aizmirsti|izdzes) (?:pedejo|ieprieksejo) sesiju', '(?:aizmirsti|izdzes) visas sesijas', '(?:notiri|izdzes) (?:visu )?vesturi', 'aizmirsti sesiju par (.+)'],
};
const REST = Object.values(MORE).map((l) => l.map((s) => re(`^(?:${s})$`)));
/** → { op: 'new' } or { op: 'drop', which: 'this' | 'last' | 'all' | 'today' | 'yesterday' | 'about', sure, words, many }, or null for everything else. */
function asked(text) {
  const t = flat(text); if (!t || t.length > 160) return null;
  if (L.some((l) => l.make.test(t)) || REST.some((l) => l[0].test(t))) return { op: 'new' };
  const sure = SURE.test(t) || L.some((l) => l.forget && ((l.forget.exec(t) || [])[1] || (l.forget.test(t) && (l.tail.exec(t) || [])[1])));
  const drop = (which, more = {}) => ({ op: 'drop', which, sure: !!sure, ...more });
  for (const l of L) if (l.own.test(t)) return drop('this', { sure: true });
  for (const l of L) if (l.last.test(t)) return drop('last', { sure: true });
  for (const l of L) for (const [d, x] of l.day) { const m = x.exec(t); if (m) return drop(d, { many: P.some((p) => p.test(t)) }); }
  for (const l of L) if (l.all.test(t)) return drop('all', { sure: NAMED.test(t) });
  for (const l of L) { const m = l.about.exec(t); const w = m && m[m.length - 1]; const words = w && (l.tail ? w.replace(l.tail, '') : w).trim(); if (words && words.length > 1) return drop('about', { words }); }
  for (const l of REST) { for (const [i, which, own] of [[1, 'this', true], [2, 'last', true], [3, 'all', true], [4, 'all', false]]) if (l[i].test(t)) return drop(which, { sure: own }); const m = l[5].exec(t); if (m && m[1].trim().length) return drop('about', { sure: true, words: m[1].trim() }); }
  return null;
}
const end = (j) => j.at + (j.ms || 0);
/** Which session a job belongs to that begins now: the one of the job before it, unless a new one was asked for since or a long time has gone by. */
const nextOf = (past, at, begun = 0) => { const p = past[0]; return p && p.at > begun && at - end(p) < GAP ? p.s || firstOf(past) : at; };
/** Jobs of versions before 0.15.4 carry no session: there it is told by the time between them. */
function firstOf(past) { let i = 0; while (i + 1 < past.length && !past[i].s && past[i].at - end(past[i + 1]) < GAP) i++; return past[i].s || past[i].at; }
/** The history, newest first, as sessions: [{ s, at, to, jobs }]. */
function group(past) { const out = []; past.forEach((j, i) => { const s = j.s || firstOf(past.slice(i)); const g = out.find((x) => x.s === s); if (g) { g.jobs.push(j); g.at = Math.min(g.at, j.at); } else out.push({ s, at: j.at, to: end(j), jobs: [j] }); }); return out; }
/** Does the next job still belong to it? */
const isOpen = (g, begun = 0, now = Date.now()) => !!g && g.jobs[0].at > begun && now - g.to < GAP;
const FILL = new Set('the a an my our of in on at for and to with that this it is was job jobs der die das den dem mein meine und mit von zu im in le la les un une de des du et mon ma mes el los las y mi mis o os as e meu minha il lo gli i mio mia का की के को में और ও এর টা'.split(' '));
const wordsOf = (s) => flat(s).split(' ').filter((w) => w && !FILL.has(w));
/** Those whose jobs hold every word that was named; "invoices" is found in "invoice" and the other way round. */
function about(groups, words) {
  const want = wordsOf(words); if (!want.length) return []; const near = (a, b) => a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) < 3);
  return groups.filter((g) => { const has = wordsOf(g.jobs.map((j) => `${j.task} ${(j.words || []).join(' ')} ${j.app || ''} ${j.message || ''}`).join(' ')); return want.every((w) => has.some((h) => near(w, h))); });
}
const day = (at, now) => { const a = new Date(at); a.setHours(0, 0, 0, 0); const b = new Date(now); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 86400000); };
/** What is meant: { groups } to be taken out, or { none } or { which } when it has to be asked. `begun`: a new session was asked for then, and nothing is in it yet. */
function pick(a, past, { now = Date.now(), begun = 0 } = {}) {
  const all = group(past); const open = isOpen(all[0], begun, now) ? all[0] : null;
  if (a.which === 'all') return all.length ? { groups: all, all: true } : { none: true };
  if (a.which === 'this') return open ? { groups: [open], open: true } : { none: true };
  if (a.which === 'last') { const g = open ? all[1] : all[0]; return g ? { groups: [g] } : { none: true }; }
  const found = a.which === 'about' ? about(all, a.words) : all.filter((g) => day(g.to, now) === (a.which === 'today' ? 0 : 1));
  return !found.length ? { none: true } : found.length === 1 || a.many ? { groups: found, open: found.includes(open) } : { which: found };
}
module.exports = { asked, nextOf, group, pick, isOpen };
