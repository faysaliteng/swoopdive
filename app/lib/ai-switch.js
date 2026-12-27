'use strict';
/**
 * Which AI does the jobs, chosen from the floating bar or by words. There is no setting of its own here: what is set up is read from the store, and a choice goes through the same operations as the
 * page AI (`call`), so the window and the bar never say different things. No key, nor anything of one, is in what this gives away.
 *
 * Every part of a line must be understood, and the name has to be one that is set up. So "use Excel", "search for Claude", "open the DeepSeek site" and "use Claude to write a letter" stay what they are.
 */
const { lead, tail, thing } = require('./wording'); const { flat } = require('./words');

/* What people call an AI. The first ones say it without a doubt; "model" and "provider" are words for other things, too. */
const AI = 'ai model|ai provider|language model|ai|a i|llm|ki modell|ki|k i|sprachmodell|modele d\'ia|ia|i a|intelligence artificielle|modelo de ia|inteligencia artificial|modello (?:di )?(?:ia|ai)|intelligenza artificiale|taalmodel|sztuczn(?:a|ej) inteligencj[ai]|ии|нейросеть|нейросети|искусственный интеллект|ші|штучний інтелект|нейромереж[ау]|yapay zeka(?:yı|yi|ya)?|الذكاء الاصطناعي|ذكاء اصطناعي|एआई|এআই';
const MODEL = 'model|models|provider|modell|anbieter|modele|fournisseur|modelo|proveedor|provedor|modello|fornitore|modelu|modeli|modelı|модель|модели|моделью|النموذج|نموذج|الموديل|موديل|मॉडल|মডেল'; const EAST = '(?:ai)?(?:大?模型)|人工智能|人工智慧|モデル|人工知能|모델|인공지능';
const NOUN = `${AI}|${MODEL}`; const ART = '(?:the|my|your|our|a|an|den|die|das|dem|der|deine?[nmr]?|meine?[nmr]?|eine?[nmr]?|le|la|les|l\'|ton|ta|mon|ma|un|une|el|lo|los|las|tu|mi|o|os|as|meu|minha|teu|tua|seu|sua|il|i|gli|mio|mia|tuo|tua|uno|una|het|de|een|mijn|jouw|je|moj|moja|twoj|twoja|мою|мой|твою|твой|мій|твій|benim|मेरा|मेरी|আমার)';
/* What may stand behind the name: that it counts from now on, or for the next job. */
const AFTER = 'instead|again|from now on|for now|from the next (?:job|task) on|for (?:the |my )?next (?:one|jobs?|tasks?)|for (?:all|every|the|my) (?:jobs?|tasks?)|as (?:the |your |my )?(?:ai|model)|next time|stattdessen|wieder|ab jetzt|ab sofort|ab dem nachsten (?:auftrag|job)|fur (?:den|die|das) nachsten? (?:auftrag|auftrage|aufgaben?|jobs?)|als (?:ki|modell)|a la place|a nouveau|de nouveau|desormais|a partir de maintenant|pour la prochaine tache|comme (?:ia|modele)|en su lugar|de nuevo|otra vez|a partir de ahora|para la proxima tarea|como (?:ia|modelo)|em vez disso|de novo|a partir de agora|para a proxima tarefa|invece|di nuovo|da adesso in poi|d\'ora in poi|per il prossimo (?:compito|lavoro)|come (?:ia|modello)';
const NEXT = /next|nachst|prochain|proxim|prossim/;
const whole = (s, flags = 'u') => new RegExp(s.normalize('NFKC').normalize('NFC'), flags); const line = (s) => whole(`^(?:${s})$`);
const N = `(?:${ART} ?)?(?:${NOUN})`;

/** "Use X", by language. `opens`: with these words people also go to a program or a page of that name ("switch to Claude"). `noun`: only together with the word AI or model. */
const USE = [
  ['use|work with|run (?:on|with)|start using', ''], [`(?:switch|change|swap|set|move)(?: over| back)? ${N}(?: over| back)? to`, '', { sure: true }], ['take|choose|select|pick|go with', '', { noun: true }], ['(?:switch|change|swap)(?: over| back)? to|go back to|move (?:over|back) to', '', { opens: true }], [`(?:switch|change|swap) from [^ ]+(?: [^ ]+){0,2} to`, '', { opens: true }],
  ['benutze?|benutz|benutzen sie|nutze?|verwende|verwenden sie|nimm|arbeite (?:mit|auf)', ''], ['', 'benutzen|nutzen|verwenden|nehmen'], [`(?:wechsle?|wechsel|andere|schalte?|stelle?) ${N}(?: um| zuruck)? (?:zu|zum|zur|auf|nach)`, '(?: um| zuruck)?', { sure: true }], ['(?:wechsle?|wechsel|schalte?|stelle?|geh)(?: um| zuruck)? (?:zu|zum|zur|auf|nach)', '(?: um| zuruck)?', { opens: true }],
  ['utilise[rz]?|emploie|prends|travaille avec|sers toi de', ''], [`(?:passe[rz]?|change[rz]?|bascule[rz]?) ${N} (?:a|sur|pour|vers|par)`, '', { sure: true }], ['(?:passe[rz]?|change[rz]?|bascule[rz]?|reviens|retourne) (?:a|au|sur|pour|vers)', '', { opens: true }],
  ['usa|use|usar|utiliza|utilice|utilizar|trabaja con', ''], [`(?:cambia|cambie|cambiar|pasa) ${N} (?:a|al|por)`, '', { sure: true }], ['(?:cambia|cambie|cambiar|cambiate|pasa|pasate|vuelve) (?:a|al)', '', { opens: true }],
  ['utilize|trabalh[ae] com', ''], [`(?:muda|mude|mudar|troca|troque|trocar) (?:d?[oa] )?(?:${NOUN}) (?:para|pro|pra|por)`, '', { sure: true }], ['(?:muda|mude|mudar|troca|troque|trocar|passa|passe|volta|volte) (?:para|pro|pra)', '', { opens: true }],
  ['usare|utilizza|utilizzare|lavora con|prendi', ''], [`(?:passa|cambia|cambiare) ${N} (?:a|al|su|con|in)`, '', { sure: true }], ['(?:passa|passare|cambia|torna) (?:a|al|su)', '', { opens: true }],
  ['gebruik|neem|werk met', ''], ['', 'gebruiken'], ['(?:schakel|wissel|stap|ga terug)(?: terug| over)? (?:naar|over op|over naar|op)', '(?: over)?', { opens: true }],
  ['uzyj|uzywaj|korzystaj z|wez|pracuj z', ''], [`(?:przełacz|zmien) ${N} na`, '', { sure: true }], ['(?:przełacz|przejdz|zmien|wroc)(?: sie)? (?:na|do)', '', { opens: true }],
  ['используй|используйте|использовать|возьми|работай (?:с|на)|пользуйся', ''], [`(?:переключи|смени|поменяй|замени) ${N} на`, '', { sure: true }], ['(?:переключись|переключитесь|переключи|перейди|перейдите|вернись) (?:на|к)', '', { opens: true }],
  ['використовуй|використовуйте|використай|користуйся|візьми|працюй (?:з|на)', ''], [`(?:переключи|зміни|поміняй|заміни) ${N} на`, '', { sure: true }], ['(?:переключись|перемкнись|перемкни|перейди|повернись) (?:на|до)', '', { opens: true }],
  ['', 'kullan|kullanın|kullansana|kullanır mısın(?:ız)?'], ['', 'gec|gecin|gecis yap|don', { opens: true }],
  ['استخدم|استخدمي|استعمل|استعملي|اشتغل (?:على|ب)', ''], [`(?:غير|بدل|حول) ${N} (?:الى|ل)`, '', { sure: true }], ['(?:انتقل|انتقلي|بدل|حول|ارجع) الى', '', { opens: true }],
  ['', '(?:का |को )?(?:इस्तेमाल|उपयोग|यूज|प्रयोग) (?:करो|करें|कर|करना|कीजिए|कर लो)'], ['', '(?:पर|पे|में) (?:स्विच (?:करो|करें|कर|कर दो|हो जाओ)|बदलो|बदल दो|बदलें|आ जाओ|वापस जाओ)', { opens: true }],
  ['', '(?:ব্যবহার|ইউজ) (?:করো|কর|করুন|করেন)'], ['', '(?:এ |তে )?(?:সুইচ|বদল) (?:করো|কর|করুন)', { opens: true }],
];
const LINES = USE.map(([a, b, o = {}]) => ({ re: whole(`^${a ? `(?:${a}) ` : ''}(.+?)${b ? `${b.startsWith('(?: ') ? b : ` (?:${b})`}` : ''}$`), ...o }));
/** Languages without spaces between the words. */
const EASTERN = [
  ['(?:请|請|帮我|幫我|麻烦|把(?:模型|ai)?)*(?:使用|改用|换用|換用|用)', '(?:来工作)?(?:吧|一下)*'], ['(?:请|請|帮我|幫我|麻烦|把(?:模型|ai)?)*(?:换成|換成|换到|換到|切换到|切換到|切换成|切換成|切换至|切到|换回|換回|改成|改为|改為)', '(?:吧|一下)*', { opens: true }],
  ['', '(?:を)?(?:使って|使用して|使え|使用)(?:ください|下さい|くれ|ね|よ)*'], ['', '(?:に|へ)(?:切り替えて|切り換えて|切替えて|変えて|変更して|戻して|して)(?:ください|下さい|くれ|ね|よ)*', { opens: true }],
  ['', '(?:를|을)? ?(?:써|사용해|이용해)(?: ?(?:줘|줘요|주세요|줄래|요))?'], ['', '(?:으로|로|에) ?(?:바꿔|전환해|변경해|돌아가)(?: ?(?:줘|줘요|주세요|요))?', { opens: true }],
].map(([a, b, o = {}]) => ({ re: whole(`^${a} ?(.+?) ?${b}$`), ...o }));

const YOU = '(?: (?:right now|now|currently|at the moment|today|gerade|jetzt|im moment|momentan|en ce moment|actuellement|maintenant|ahora(?: mismo)?|agora|adesso|ora|nu|op dit moment|teraz|сейчас|зараз|şu anda|su anda|الان|अभी|এখন))*';
/** "Which AI are you using?" With "model" alone it has to be said that SwoopDive is meant: "what model is this?" can be asked of a car. */
const WHICH = [
  `(?:which|what) (?:${NOUN})(?: model)? (?:are|do|am|were) (?:you|i|we)(?: (?:currently|now))?(?: (?:using|use|on|running|running on|run on|working with))${YOU}`, `(?:which|what) (?:${AI}) (?:is|does) (?:this|it|that|swoopdive|in use|active|on|selected|working|doing (?:the|my|your) (?:work|jobs?))(?: (?:using|use|in use|running))?${YOU}`, `what are you running on${YOU}`,
  `(?:welche[rsnm]?|was fur eine?n?) (?:${NOUN}) (?:benutzt|verwendest|nutzt|nimmst) du${YOU}`, `(?:mit|auf) (?:welche[rsnm]?) (?:${NOUN}) (?:arbeitest|laufst) du${YOU}`, `welche[rsnm]? (?:${AI}|modell) ist(?:${YOU}) (?:aktiv|in benutzung|an|ausgewahlt|eingestellt|dran)`,
  `(?:quelle?|quels?) (?:${NOUN}) (?:utilises tu|est ce que tu utilises|tu utilises|utilisez vous|emploies tu)${YOU}`, `tu utilises (?:quelle?) (?:${NOUN})${YOU}`, `quelle? (?:${AI}|modele) est (?:utilisee?|active?|en cours)`,
  `(?:que|cual|con que) (?:${NOUN}) (?:estas usando|estas utilizando|usas|utilizas|esta usando|trabajas|esta en uso|esta activ[oa])${YOU}`, `(?:que|qual) (?:${NOUN}) (?:voce esta usando|voce usa|esta usando|estas a usar|usas|esta em uso|esta ativ[oa])${YOU}`, `(?:che|quale) (?:${NOUN}) (?:stai usando|usi|utilizzi|stai utilizzando|e in uso|e attiv[oa])${YOU}`,
  `(?:welke?|wat voor) (?:${NOUN}) (?:gebruik je|gebruikt u|is actief|is in gebruik)${YOU}`, `(?:jakiej|jakiego|ktorego|ktorej) (?:${NOUN}) (?:teraz )?uzywasz${YOU}`, `(?:jaki|jaka) (?:${NOUN}) jest (?:wlaczon[ya]|właczon[ya]|aktywn[ya]|w uzyciu)`,
  `(?:какую|какой|какая|какое) (?:${NOUN}) (?:ты |вы |сейчас )*(?:используешь|используете|используется|работает|включена|выбрана)${YOU}`, `(?:на|с) како[йм] (?:${NOUN}) ты работаешь${YOU}`, `(?:який|яку|яка|яке) (?:${NOUN}) (?:ти |ви |зараз )*(?:використовуєш|використовуєте|використовується|працює)${YOU}`,
  '(?:şu anda |su anda |şimdi |simdi )?(?:hangi|ne) (?:yapay zekayı|yapay zekayi|yapay zeka|modeli|model|ai) (?:kullanıyorsun|kullanıyorsunuz|kullanılıyor|aktif|secili)', `(?:ما|ما هو|ما هي|اي) (?:${NOUN}) (?:الذي |التي )?(?:تستخدم|تستخدمه|تستخدمها|تستعمل|تستعمله|المستخدم)${YOU}`,
  `(?:तुम |आप )?(?:अभी )?(?:कौन सा|कौन सी|कौनसा|कौनसी|किस) (?:${NOUN}|ai) (?:का )?(?:इस्तेमाल|उपयोग|यूज) (?:कर रहे हो|कर रहे हैं|कर रही हो|कर रही हैं|करते हो|करते हैं|हो रहा है)`, `(?:তুমি |আপনি )?(?:এখন )?(?:কোন|কী) (?:${NOUN}|ai) (?:ব্যবহার|ইউজ) (?:করছ|করছো|করছেন|করো|করেন|হচ্ছে)`,
  '(?:你|您)?(?:现在|現在|正在|目前|在)*(?:用|使用)(?:的)?(?:是)?(?:哪个|哪個|什么|什麼|哪种|哪一个) ?(?:ai ?)?(?:ai|人工智能|人工智慧|模型|大模型)', '(?:今|いま)?(?:、)?(?:どの|何の|なんの) ?(?:ai|モデル|人工知能) ?(?:を|が)?(?:使って(?:いる|います|る|ます)|使用中です|使用中)(?:か|の|んですか)?', '(?:지금 )?(?:어떤|무슨|어느) ?(?:ai|모델|인공지능)(?:를|을)? ?(?:쓰고|사용하고|사용) ?(?:있어|있나요|있니|있어요|중이야|중이에요|중)',
].map(line);
/** "Use another AI": the list says which there are. */
const OTHER = line(`(?:(?:change|switch|choose|pick|select|show(?: me)?|use|swap)(?: to)? (?:the |your |my |me |an |a |another |other |different |all )*|(?:wechsle?|wechsel|andere|zeig(?:e)?(?: mir)?|nimm|benutze?) (?:die |deine |eine |andere |alle )*|(?:change[rz]?|montre(?: moi)?|utilise|choisis) (?:d'|de |l'|la |les |une |autre )*|(?:cambia|usa|elige|muestrame|muda|troca|use|escolhe|mostra|scegli|mostrami) (?:la |tu |otra |las |d?a |outra |sua |l'|un'|un |altra |le )*|(?:wissel|verander|gebruik) (?:van |de |een |andere )*)(?:${AI}|ais|kis|ias)`);
/** "The fast model": the quickest of the one that is in use. */
const FAST = line('fast|faster|fastest|quick|quicker|quickest|schnelle[rsn]?|schnellere[rsn]?|schnellste[rsn]?|(?:plus )?rapide|(?:mas |mais |piu )?rapid[oa]|(?:piu )?veloce|snelle|snellere|snelste|szybki|szybkiego|szybszego|najszybszego|(?:самую )?быструю|быстрая|более быструю|побыстрее|швидку|швидшу|найшвидшу|(?:daha |en )?hızlı|(?:daha |en )?hizli|السريع|سريع|الاسرع|(?:सबसे )?(?:तेज|फास्ट)|(?:সবচেয়ে )?(?:দ্রুত|ফাস্ট)|(?:更|最)?快(?:速)?(?:的)?|(?:一番)?(?:速い|早い|高速な|高速)|(?:가장 |더 )?빠른');
const QUICK = new Set(['mini', 'nano', 'flash', 'lite', 'haiku', 'fast', 'turbo', 'instant', 'air', 'small', 'spark']);

/** Names the way they are written down in other scripts, when somebody says them. */
const SAID = Object.entries({
  claude: 'клод|كلود|क्लॉड|क्लाउड|ক্লড|クロード|클로드|克劳德|克勞德', sonnet: 'соннет|сонет|سونيت|سونت|सॉनेट|সনেট|ソネット|소네트|소넷', opus: 'опус|اوبوس|ओपस|ওপাস|オーパス|오퍼스', haiku: 'хайку|هايكو|हाइकु|হাইকু|ハイク|하이쿠', deepseek: 'дипсик|ديب ?سيك|डीप ?सीक|ডিপ ?সিক|ディープシーク|딥시크|深度求索',
  gemini: 'джемини|гемини|جيميني|جيمناي|जेमिनी|জেমিনি|ジェミニ|제미나이|제미니', chatgpt: 'чат ?гпт|чат ?джипити|شات جي بي تي|चैट ?जीपीटी|চ্যাট ?জিপিটি|チャットgpt|챗 ?gpt|챗 ?지피티', codex: 'кодекс|كوديكس|कोडेक्स|কোডেক্স|コーデックス|코덱스', grok: 'грок|جروك|غروك|ग्रोक|গ্রোক|グロック|그록', kimi: 'кими|كيمي|किमी|কিমি|キミ|키미', qwen: 'квен|كوين|क्वेन|কোয়েন|クウェン|큐원|通义千问', llama: 'لاما|लामा|লামা|ラマ|라마',
}).map(([to, s]) => [whole(s, 'gu'), ` ${to} `]);
const latin = (t) => { let r = t; for (const [re, to] of SAID) r = r.replace(re, to); return r.replace(/\s+/g, ' ').trim(); };
const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const numbered = (t) => t.replace(/(?<=\S )(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (w) => COUNT[w]).replace(/(?<=\d) (?:point|dot|punkt|komma|virgule|punto|ponto) (?=\d)/g, ' ');
/** What somebody could mean by a model's name. Only then the lists of the services are asked for: that takes a moment. */
const FAMILY = /^(?:claude|sonnet|opus|haiku|fable|gpt|chat ?gpt|codex|o ?\d|gemini|gemma|grok|deep ?seek|kimi|qwen|glm|llama|mistral|mixtral|magistral|ministral|codestral|devstral|phi|nova|command|minimax|nemotron|copilot|open ?ai|open ?router|ollama|anthropic|perplexity|sonar|hunyuan|ernie|doubao)/;

const AS_AI = new RegExp(`^(?:${AI})(?: |$)`, 'u'); const HAS_NOUN = whole(`^(?:${NOUN}) `); const ENDS_NOUN = whole(` (?:${NOUN})$`); const KIND_WORD = whole('^(?:please|bitte(?: mal)?|mal|doch|s\'il (?:te|vous) plait|por favor|per favore|alsjeblieft|graag|prosze|пожалуйста|будь ласка|lutfen|lütfen|من فضلك|कृपया|দয়া করে) '); const HAS_ART = whole(`^(?:${ART}) |^l'`); const ENDS_AFTER = whole(` (?:${AFTER})$`); const EAST_FIRST = whole(`^(?:${EAST}) ?`); const EAST_LAST = whole(` ?(?:の|的)?(?:${EAST})$`); const PLAN = / (?:plan|abo|abonnement|subscription|forfait|suscripcion|assinatura|abbonamento)$/;
/** The name without what stands round it: "the model Sonnet instead" → sonnet. `ai`: it was called an AI, `noun`: at least a model. */
function bare(text) {
  let t = text; const r = { ai: false, noun: false, next: false }; const cut = (re, f) => { const m = re.exec(t); if (!m) return; const rest = m.index ? t.slice(0, m.index) : t.slice(m[0].length); if (!rest.trim()) return; t = rest.trim(); if (f) f(m[0].trim()); }; const named = (w) => { r.noun = true; if (AS_AI.test(w)) r.ai = true; };
  for (let i = 0; i < 6; i++) { const was = t; cut(KIND_WORD); cut(ENDS_AFTER, (w) => { if (NEXT.test(w)) r.next = true; if (/\b(?:ai|ki|ia)$/.test(w)) r.ai = r.noun = true; }); cut(HAS_NOUN, named); cut(ENDS_NOUN, named); cut(EAST_FIRST, () => named('ai')); cut(EAST_LAST, () => named('ai')); cut(HAS_ART); cut(PLAN, () => { r.noun = true; }); if (t === was) break; }
  return { name: t, ...r };
}

/** What a line asks of this: { ask }, { list }, { fast }, { name, … }, or null when it is no such order. Whether the name is one that is set up is not known here. */
function understand(text) {
  const raw = String(text || ''); if (raw.length > 120 || /[\n"“”„«»]/.test(raw)) return null; const t = flat(tail(tail(lead(raw)))); if (!t) return null;
  if (WHICH.some((re) => re.test(t))) return { ask: true }; if (OTHER.test(t)) return { list: true };
  for (const l of [...LINES, ...EASTERN]) {
    const m = l.re.exec(t); if (!m) continue; const b = bare(m[1].trim()); if (l.noun && !b.noun) continue; if (l.sure) { b.noun = true; if (whole(`(?:^| |')(?:${AI}) `).test(t)) b.ai = true; }
    if (FAST.test(b.name)) { if (b.noun) return { fast: true, next: b.next }; continue; } if (b.name.split(' ').length > 6) continue;
    return { name: numbered(latin(b.name)), opens: !!l.opens && !b.noun, ai: b.ai, noun: b.noun, next: b.next };
  }
  return null;
}

/* Names: how a model is called for short, and which one is meant. */
const BRANDS = { gpt: 'GPT', chatgpt: 'ChatGPT', deepseek: 'DeepSeek', openai: 'OpenAI', glm: 'GLM', minimax: 'MiniMax', llama: 'Llama', qwen: 'Qwen', gemini: 'Gemini', gemma: 'Gemma', grok: 'Grok', kimi: 'Kimi', mistral: 'Mistral', sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku', fable: 'Fable' };
/** "anthropic/claude-sonnet-5-6-20261001" → "Sonnet 5.6", "gpt-5.6-mini" → "GPT-5.6 mini", "llama3.2:3b" → "Llama 3.2 3b". What is not known stays as it is written. */
function short(id) {
  const last = String(id || '').split('/').pop().trim(); let t = last.replace(/^[^:/]{2,24}: (?=\S)/, '').replace(/[-_:@](?:latest|20\d{6}|20\d\d-\d\d-\d\d)$/i, '').replace(/^claude[-_ ](?=\w)/i, ''); const old = /^(\d+(?:[-.]\d+)?)[-_ ](sonnet|opus|haiku)(.*)$/i.exec(t); if (old) t = `${old[2]}-${old[1]}${old[3]}`;
  const w = t.replace(/(?<=\d)-(?=\d(?:\D|$))/g, '.').split(/[-_: ]+/).filter(Boolean); if (!w.length) return last; const m = /^([a-z]+)(\d.*)$/i.exec(w[0]); if (m && BRANDS[m[1].toLowerCase()]) w.splice(0, 1, m[1], m[2]); const brand = BRANDS[w[0].toLowerCase()]; if (!brand) return last;
  const rest = w.slice(1).map((x) => BRANDS[x.toLowerCase()] || (/^(?:mini|nano|\d|[a-z]$)/.test(x) ? x : x.replace(/^[a-z]/, (c) => c.toUpperCase()))); return /^(?:GPT|GLM)$/.test(brand) && /^\d/.test(rest[0] || '') ? [`${brand}-${rest[0]}`, ...rest.slice(1)].join(' ') : [brand, ...rest].join(' ');
}
const squeeze = (s) => (flat(s).match(/[\p{L}\p{N}]+/gu) || []).join(''); const tokens = (s) => flat(s).match(/\p{L}+|\p{N}+/gu) || [];
const KIND = new Set('mini nano pro chat latest preview instruct flash lite vision max plus turbo fast small large medium high low thinking reasoning coder code free beta exp air instant base ultra live audio realtime online the it hf models model ai'.split(' ')); const isDate = (t) => /^\d{6,}$/.test(t);
/** x: letters and digits only. Which parts of a name it is made of, in their order; null when it is something else. */
function covers(x, all, from = 0, used = []) { if (!x) return used; for (let i = from; i < all.length; i++) if (x.startsWith(all[i])) { const r = covers(x.slice(all[i].length), all, i + 1, [...used, i]); if (r) return r; } return null; }
function fits(x, m) {
  const all = tokens(`${m.id}`.split('/').pop()); const byName = m.name && m.name !== m.id ? tokens(m.name) : []; let best = null;
  for (const list of [all, byName]) { const used = list.length ? covers(x, list) : null; if (!used) continue; const first = used.find((i) => (/^\p{L}{3,}$/u.test(list[i]) && !KIND.has(list[i])) || (list[i] === 'o' && /^\d/.test(list[i + 1] || ''))); if (first === undefined) continue; const left = list.filter((t, i) => i > first && !used.includes(i) && !isDate(t) && t !== 'latest'); const r = { m, other: left.filter((t) => !/^\d+$/.test(t)), version: list.filter((t) => /^\d+$/.test(t) && !isDate(t)).map(Number) }; if (!best || r.other.length < best.other.length) best = r; }
  return best;
}
const newer = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (b[i] || 0) - (a[i] || 0); return 0; };
/** Of several that fit: the one that is called just that, and of its versions the newest. null: it is not clear which one is meant. */
function meant(hits) { if (hits.length < 2) return hits[0] || null; const just = hits.filter((h) => !h.other.length); return just.length ? just.sort((a, b) => newer(a.version, b.version) || a.m.id.length - b.m.id.length)[0] : null; }
const ENDING = /'?(?:ye|ya|yi|yı|yu|yü|nin|em|ie|а|е|у|ом|ой|ы|a|e|i|ı|u|ü|y)$/u;

/** Plans of the command-line programs, as the page AI calls them, and what else people say for them. */
const ON = { claude: 'your Claude plan', codex: 'your ChatGPT plan', grok: 'your Grok plan', kimi: 'your Kimi plan', copilot: 'your GitHub Copilot plan', cursor: 'your Cursor plan', opencode: 'the accounts you have set up there' };
const ALSO = { claude: ['claude', 'anthropic'], codex: ['chatgpt'], copilot: ['copilot'], openai: ['openai'], gemini: ['gemini'] };
/** Claude Code has no list of models here: the pace of the work says which one it takes (Help and system). The window says the same words of them. */
const PACES = [['fast', 'Haiku', 'the quickest'], ['balanced', 'Sonnet', 'quick and good'], ['deliberate', 'Opus', 'for hard jobs']];
const OUT = /not signed in/i; const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
/** A job in which AIs are spoken of: there "use Opus" can be a word to the job. */
const OF_AI = /\b(?:ai|ki|ia|llm|model\w*|chat ?bot|chat ?gpt|gpt|claude|anthropic|sonnet|opus|haiku|gemini|deep ?seek|grok|copilot|kimi|qwen|llama|mistral|ollama|open ?ai|open ?router)\b|模型|人工智能|モデル|모델|मॉडल|মডেল|модел|нейросет|نموذج/iu;

/**
 * @param {object} o
 * @param {object} o.store                         the settings and whether there are keys
 * @param {(op, payload) => Promise} o.call        the operations of the service, the same as the window's
 * @param {() => string} o.who                     who does the jobs: 'claude', 'plan', 'service', 'openai', 'gemini' or ''
 * @param {() => boolean} o.claude                 Claude Code is on this computer
 * @param {() => object[]} o.plans                 the other programs with a plan: [{ id, name }]
 * @param {object} o.services                      names of services by their address (src/services.js)
 * @param {() => object|null} o.busy               the job that runs: { quick, task, words, ai }
 */
function createAiSwitch({ store, call, who, claude, plans, services, busy, emit = () => {}, installed = async () => false, live = {}, platform = process.platform, listMs = 6000, tries = null }) {
  let pending = null; // what was taken from the list and has not answered yet
  const outs = new Map(); const lists = new Map(); const mid = () => { const b = busy(); return b && !b.quick ? b : null; };
  /** Everything that is set up, the plans first. `off`: why it cannot work now. */
  function all() {
    const s = store.settings(); const w = who(); const keys = store.keyInfo(); const r = []; const add = (x) => r.push({ off: '', ...x, names: [...new Set([x.name, ...x.names])] });
    if (claude()) add({ id: 'claude', kind: 'claude', name: 'Claude Code', names: ALSO.claude, about: `on ${ON.claude}`, on: w === 'claude', model: s.speed, short: (PACES.find((p) => p[0] === s.speed) || PACES[1])[1], more: true, off: outs.get('claude') || '' });
    for (const p of plans()) { const m = (s.planModels[p.id] || {}).id || ''; add({ id: `plan:${p.id}`, kind: 'plan', key: p.id, name: p.name, names: ALSO[p.id] || [], about: `on ${ON[p.id] || 'its plan'}`, on: w === 'plan' && s.plan === p.id, model: m, short: m ? short(m) : p.name, more: true, off: outs.get(p.id) || '' }); }
    for (const [id, name] of [['openai', 'OpenAI'], ['gemini', 'Google Gemini']]) if (keys[id] && keys[id].saved) add({ id, kind: 'live', name, names: ALSO[id], about: 'your API key, live video', on: w === id, model: '', short: name, more: false, runs: s.models[id] || live[id] || '' });
    const near = (x) => (services.runsAt(x.url, x.model) ? 1 : 0); for (const x of [...s.services].sort((a, b) => near(a) - near(b))) { const name = services.nameOf(x.url); const own = services.runsAt(x.url, x.model); const listed = services.SERVICES.some((y) => y.url && y.name === name); const has = !!(keys[`service:${x.id}`] || {}).saved; const parts = name.split(/[()]/).map((p) => p.trim()).filter((p) => p && p !== 'chat models'); add({ id: `service:${x.id}`, kind: 'service', key: x.id, name, names: [...parts, ...parts.map((p) => p.replace(/ (?:AI|AI Gateway)$/, ''))], about: own === 'cloud' ? 'on Ollama’s servers' : own ? 'on this computer or in your network' : 'your API key', on: w === 'service' && s.service === x.id, model: x.model, short: short(x.model), more: true, off: listed && !own && !has ? 'No key' : '' }); }
    return r;
  }
  const full = (x, m = x.short) => (!m || m === x.name ? x.name : flat(m).startsWith(flat(x.name).split(' ')[0]) ? m : `${m} (${x.name})`);
  const inUse = () => all().find((x) => x.on) || null; const shown = (x) => ({ id: x.id, name: x.name, about: x.about, on: x.on, off: x.off, model: x.model, short: x.short, more: x.more });
  /** For the list and the small button: what is there, what is in use, and what the running job works with. */
  function list() { const xs = all(); const on = xs.find((x) => x.on); const b = mid(); return { ok: true, now: on ? { id: on.id, name: on.name, model: on.model, short: on.short, full: full(on) } : null, job: b && b.ai ? { short: b.ai.short, full: b.ai.full, same: !!on && b.ai.full === full(on) } : null, checks: pending ? pending.is : '', thinks: store.settings().thinks || 'auto', all: xs.map(shown) }; }
  /** The models of one of them, as the page AI lists them. They are asked for once in ten minutes. */
  async function models(id) {
    const x = all().find((y) => y.id === id); if (!x) throw new Error('This AI is not set up any more.'); if (x.kind === 'claude') return PACES.map(([p, name, about]) => ({ id: p, name, about, on: x.on && x.model === p })); if (x.kind === 'live') return [];
    let l = lists.get(id); if (!l || Date.now() - l.at > 600000) { const r = await call(x.kind === 'plan' ? 'planModels' : 'serviceModels', { id: x.key }); if (!r || !r.ok) { const e = (r && r.error) || 'It did not say which models it has.'; if (x.kind === 'plan' && OUT.test(e)) outs.set(x.key, 'Not signed in'); throw new Error(e); } if (x.kind === 'plan') outs.delete(x.key); l = { at: Date.now(), models: r.models || [] }; lists.set(id, l); }
    return l.models.map((m) => ({ id: m.id, name: m.name || m.id, about: m.sees === false ? 'sees no pictures' : m.own ? 'its own choice' : '', sees: m.sees !== false, on: x.on && (x.model ? m.id === x.model : !!m.own) }));
  }
  /** Another one does the jobs: tried first where the page AI tries it, too, and the one before stays when it does not answer. A job that runs goes on with its own. */
  async function use({ id, model = '' } = {}) {
    const x = all().find((y) => y.id === id); if (!x) return { ok: false, error: 'This AI is not set up any more.' }; if (x.off === 'No key') return { ok: false, error: `${x.name} is not in use. It has no key: add one in the window, on the page AI.` }; let m = null; if (model && x.kind !== 'live') { let ms = []; try { ms = await models(id); } catch (e) { if (model !== x.model) return { ok: false, error: e.message }; } m = ms.find((y) => y.id === model); if (!m && model !== x.model) return { ok: false, error: `${x.name} has no model of this name.` }; }
    const named = !model ? x.short : x.kind === 'claude' ? m.name : short(model); const is = full(x, named); if (x.on && (!model || model === x.model)) return { ok: true, same: true, full: is };
    emit({ kind: 'ai', trying: x.kind === 'plan' || (x.kind === 'service' && model && model !== x.model) ? named : '' }); let r;
    try {
      r = x.kind === 'claude' ? await call('set', { backend: 'claude', ...(model ? { speed: model } : {}) }) : x.kind === 'live' ? await call('set', { backend: id }) : x.kind === 'plan' ? await call('usePlan', model ? { id: x.key, model, sees: !m || m.sees } : { id: x.key }) : !model || model === x.model ? await call('useService', { id: x.key }) : await call('saveService', { id: x.key, model });
    } catch (e) { r = { ok: false, error: String((e && e.message) || e).slice(0, 300) }; }
    emit({ kind: 'ai' }); return r && r.ok ? { ok: true, full: is, blind: r.sees === false } : { ok: false, error: `${is} is not in use. ${(r && r.error) || 'That did not work.'}` };
  }
  /**
   * From the list of the bar: what is chosen is in use at once, and nobody waits for it. Whether it answers is looked at meanwhile, which takes some seconds with most programs; only when it does not,
   * the last one that did comes back, with the reason. Who chooses a third one before that is not disturbed by the second.
   */
  async function take({ id, model = '' } = {}) {
    const x = all().find((y) => y.id === id); const other = x && model && model !== x.model; const slow = x && x.off !== 'No key' && (x.kind === 'plan' ? !x.on || other : x.kind === 'service' && other); if (!tries || !slow) { const r = await use({ id, model }); if (r.ok) pending = null; return r; }
    let m = null; if (model) { let ms = []; try { ms = await models(id); } catch (e) { if (other) return { ok: false, error: e.message }; } m = ms.find((y) => y.id === model); if (!m && other) return { ok: false, error: `${x.name} has no model of this name.` }; }
    const s = store.settings(); const was = { backend: s.backend, plan: s.plan, service: s.service, planModels: s.planModels, services: s.services }; const is = full(x, model ? short(model) : x.short); const me = { is, before: pending ? pending.before : was }; pending = me; const one = model ? { id: model, sees: !m || m.sees } : s.planModels[x.key]; let r;
    if (x.kind === 'plan') { const all1 = { ...s.planModels }; if (one) all1[x.key] = one; r = await call('set', { backend: 'plan', plan: x.key, planModels: all1 }); } else { store.set({ services: s.services.map((y) => (y.id === x.key ? { ...y, model, sees: one.sees } : y)) }); r = await call('useService', { id: x.key }); }
    if (!r || !r.ok) { if (pending === me) pending = null; return { ok: false, error: `${is} is not in use. ${(r && r.error) || 'That did not work.'}` }; } emit({ kind: 'ai' }); answers(x, one, me).catch(() => { if (pending === me) pending = null; }); return { ok: true, full: is, blind: !!one && one.sees === false };
  }
  async function answers(x, one, me) {
    let error = ''; let t = null; try { t = x.kind === 'plan' ? await tries.plan(x.key, one) : await tries.service({ id: x.key, model: one.model || one.id }); if (t && t.ok === false) error = t.error || 'It did not answer.'; } catch (e) { error = String((e && e.message) || e).slice(0, 300); }
    if (x.kind === 'plan') { if (!error) outs.delete(x.key); else if (OUT.test(error)) outs.set(x.key, 'Not signed in'); } const s = store.settings(); const kept = s.services.find((y) => y.id === x.key); const still = x.kind === 'plan' ? s.backend === 'plan' && s.plan === x.key && ((s.planModels[x.key] || {}).id || '') === ((one || {}).id || '') : s.backend === 'service' && s.service === x.key && !!kept && kept.model === one.id; const last = pending === me;
    if (!error) { if (x.kind === 'service' && kept && kept.model === one.id) store.set({ services: s.services.map((y) => (y.id === x.key ? { ...y, url: t.base || y.url, format: t.format || y.format, sees: t.sees !== false } : y)) }); if (last) pending = null; else if (pending) pending.before = { ...me.before, ...(x.kind === 'plan' ? { backend: 'plan', plan: x.key, planModels: { ...me.before.planModels, ...(one ? { [x.key]: one } : {}) } } : { backend: 'service', service: x.key, services: store.settings().services }) }; emit({ kind: 'ai' }); return; }
    if (!last || !still) { if (last) pending = null; emit({ kind: 'ai' }); return; } // something else was chosen since then
    pending = null; const b = me.before; const old = b.services.find((y) => y.id === x.key); const plans1 = { ...s.planModels }; if (x.kind === 'plan') { if (b.planModels[x.key]) plans1[x.key] = b.planModels[x.key]; else delete plans1[x.key]; } store.set({ service: b.service, services: x.kind === 'service' && old ? s.services.map((y) => (y.id === x.key ? old : y)) : s.services }); await call('set', { backend: b.backend, plan: b.plan, planModels: plans1 });
    const back = inUse(); emit({ kind: 'ai', failed: `${me.is} is not in use. ${error}${back ? ` ${full(back)} does your jobs again.` : ''}` });
  }
  /** What was tried is remembered, whoever tried it: a plan that is not signed in stands there grey. And whatever changes the AI is told to the bar and to the window. */
  function moved(op, p, r, was) { if (op === 'usePlan') { if (r.ok) outs.delete(p.id); else if (OUT.test(r.error || '')) outs.set(p.id, 'Not signed in'); } if (op === 'findPlans') outs.clear(); if (['saveService', 'removeService', 'saveKey', 'removeKey', 'reset', 'findPlans'].includes(op)) lists.clear(); if (state() !== was) emit({ kind: 'ai' }); }
  const state = () => JSON.stringify(all().map((x) => [x.id, x.on, x.off, x.model]));

  const answer = (why, more = {}) => ({ ok: true, did: 'ai', why, ...more }); const after = (is) => { const b = mid(); return b && b.ai ? `From the next job on it is ${is}. This job goes on with ${b.ai.full}.` : `${is} is in use.`; };
  function which() { const x = inUse(); const b = mid(); if (!x && !(b && b.ai)) return 'None yet. You can add one on the page AI.'; if (b && b.ai && (!x || b.ai.full !== full(x))) return `${b.ai.full} does this job.${x ? ` From the next job on it is ${full(x)}.` : ''}`; return `${full(x)} does your jobs.${x.kind === 'live' && x.runs ? ` The model is ${x.runs}.` : ''}`; }
  /** Which AI and which model a name means: { x, model }, { many }, or null when nothing of that name is set up. */
  async function find(name, load) {
    const xs = all(); const q = squeeze(name); if (!q) return null; const by = (z) => xs.filter((x) => x.names.some((n) => squeeze(n) === z)); let named = by(q); let z = q; if (!named.length && ENDING.test(name)) { z = squeeze(name.replace(ENDING, '')); if (z.length > 2) named = by(z); } if (named.length) return named.length === 1 ? { x: named[0] } : { many: true };
    if (!FAMILY.test(name)) load = false; if (load) await Promise.race([Promise.all(xs.filter((x) => x.more && !x.off).map((x) => models(x.id).catch(() => []))), wait(listMs)]);
    const has = (x) => (x.kind === 'claude' ? PACES.map(([id, n]) => ({ id, name: n })) : (lists.get(x.id) || { models: x.model ? [{ id: x.model }] : [] }).models); const found = [];
    for (const x of xs.filter((y) => !y.off)) { for (const y of [q, z]) { const hits = has(x).map((m) => fits(x.kind === 'claude' ? y.replace(/\d+$/, '') : y, x.kind === 'claude' ? { id: m.name, pace: m.id } : m)).filter(Boolean); if (!hits.length) continue; const best = meant(hits); found.push({ x, model: best ? best.m.pace || best.m.id : '', many: !best, near: x.kind === 'claude' && /\d$/.test(y) }); break; } }
    const sharp = found.filter((f) => !f.near); const pick = (sharp.length ? sharp : found); const mine = pick.find((f) => f.x.on); if (mine) return mine; return pick.length === 1 ? pick[0] : pick.length ? { many: true } : null;
  }
  /** Of the models of the one in use the quick one, if it is clear which one that is. */
  async function quickest() {
    const x = inUse(); if (!x) return null; if (x.kind === 'claude') return { x, model: 'fast' }; let ms = []; try { ms = await models(x.id); } catch (_) { return { many: true }; } const first = tokens(x.model.split('/').pop())[0]; const kin = ms.filter((m) => !first || !x.model || tokens(m.id.split('/').pop())[0] === first); const hits = kin.filter((m) => tokens(m.id).some((t) => QUICK.has(t))).map((m) => ({ m, other: tokens(m.id).filter((t) => !/^\d+$/.test(t)), version: tokens(m.id).filter((t) => /^\d+$/.test(t) && !isDate(t)).map(Number) }));
    if (!hits.length) return { many: true }; const kinds = new Set(hits.map((h) => h.other.join(' '))); if (kinds.size > 1) return { many: true }; return { x, model: hits.sort((a, b) => newer(a.version, b.version))[0].m.id };
  }
  /** A line that somebody wrote or said. null: it is about something else. `window`: it was written in the window, which has a page for the list. */
  async function said(text, { spoken = false, window = false } = {}) {
    const w = understand(text); if (!w) return null; const b = mid(); if (w.ask) return answer(which()); if (b && !w.next && OF_AI.test([b.task, ...(b.words || [])].join('\n'))) return null; // "use Opus" in a job about AIs is a word to that job
    const show = (why, look = '') => { if (!window) emit({ kind: 'ai', open: true, find: look, keys: !spoken }); return answer(why, { list: true, page: 'ai' }); }; if (w.list) return show('These are set up. Which one shall it be?');
    let hit; const as = w.name && ((i) => (i < 0 ? w.name : String(text).slice(i, i + w.name.length)))(String(text).toLowerCase().indexOf(w.name));
    if (w.fast) { hit = await quickest(); if (!hit) return answer(which(), { page: 'ai' }); if (hit.many) return show('Which one is the quick one for you? Choose it in the list.'); }
    else {
      const other = thing(w.name, platform); hit = await find(w.name, !b || w.noun || w.next); if (hit && !hit.many && hit.model && !w.noun && other && (other.app || (await installed(w.name).catch(() => false))) && !FAMILY.test(w.name)) return null; // a program that is called like some model in a long list
      if (!hit) return w.ai || (w.noun && FAMILY.test(w.name)) ? show(`${as} is not set up here. These are; you can also add another one.`) : null; if (hit.many) return show(`There is more than one that fits “${as}”. Choose it in the list.`, w.name);
      if (w.opens && (await installed(as).catch(() => false))) return show(`Do you mean the AI? Then choose it in the list. For the program say “open ${as}”.`, w.name);
    }
    const r = await use({ id: hit.x.id, model: hit.model || '' }); if (!r.ok) return { ok: false, did: 'ai', error: r.error }; return answer(r.same ? (b ? which() : `${r.full} is in use already.`) : `${after(r.full)}${r.blind ? ' It sees no pictures: it works from the words on the screen.' : ''}`);
  }
  async function press({ action, id, model } = {}) {
    if (action === 'think') { if (!['auto', 'low', 'medium', 'high'].includes(id)) return { ok: false, error: 'There is no such level.' }; const r = await call('set', { thinks: id }); return r && r.ok === false ? r : list(); }
    if (action === 'models') { try { return { ok: true, models: await models(String(id)) }; } catch (e) { return { ok: false, error: e.message }; } }
    if (action === 'use') { const r = await take({ id: String(id), model: String(model || '') }); return r.ok ? { ...list(), plain: !r.blind && !mid(), why: r.same ? '' : `${after(r.full)}${r.blind ? ' It sees no pictures: it works from the words on the screen.' : ''}` } : r; }
    return list();
  }
  /** What a program says itself about its sign-in; null: it cannot say. True: that is news. */
  function known(id, is) { if (is === null || is === undefined || outs.has(id) === !is) return false; if (is) outs.delete(id); else outs.set(id, 'Not signed in'); emit({ kind: 'ai' }); return true; }
  return { list, models, use, said, press, moved, state, known, off: (id) => outs.get(id) || '', /** The one that does the jobs now, or `by` when that one took a job over: what a job is called by for as long as it runs. */
    of: (by = '') => { const xs = all(); const x = (by === 'claude' && xs.find((y) => y.id === by)) || xs.find((y) => y.on); return x ? { id: x.id, short: x.short, full: full(x) } : null; } };
}
module.exports = { createAiSwitch, understand, short, fits, meant, PACES };
