'use strict';
/**
 * How people ask for a thing to be opened: "Hey SwoopDive, could you please open the browser for me?", "ব্রাউজার খোলো",
 * "ブラウザを開いて". The polite words around a command are taken off, and the thing is looked up: the person's own
 * browser, an app known by what it is, or a web site. What is not known for sure is left to the caller.
 */
const { called, flat } = require('./words');

/** What stands before the command itself, by language. */
const LEAD = [
  'hey|hi|hello|ok|okay|so|well|um+|uh+|oh|alright|now|please|kindly|just|(?:can|could|would|will) (?:you|we|u)(?: (?:please|just|kindly|maybe|possibly|quickly))*|i (?:want|need|would like) (?:you )?to|i\'d (?:like|love) (?:you )?to|i wanna|let\'s|let us|go ahead and|help me(?: to)?|do me a favou?r and', // en
  'bitte|also|(?:kannst|könntest|würdest|magst) du(?: (?:bitte|mal|mir|für mich))*|(?:können|könnten|würden) sie(?: (?:bitte|mal|mir))*|ich (?:will|möchte|würde gern(?:e)?)(?:,? dass du)?', // de
  's\'il (?:te|vous) pla[iî]t|(?:est-ce que )?tu (?:peux|pourrais)(?: m\')?|(?:peux|pourrais)[- ]tu(?: m\')?|(?:pouvez|pourriez)[- ]vous(?: m\')?|je (?:veux|voudrais)(?: que tu)?|j\'aimerais(?: que tu)?|vas-y', // fr
  'por favor|(?:me )?(?:puedes|podrías|puede|podría)|quiero(?: que)?|quisiera|me gustaría(?: que)?|necesito(?: que)?|oye', // es
  '(?:você )?(?:pode|podes|poderia|consegue)(?: me)?|quero(?: que(?: você)?)?|gostaria (?:de|que)|eu quero', // pt
  'per favore|per piacere|(?:mi )?(?:puoi|potresti|può|potrebbe)|voglio(?: che)?|vorrei(?: che)?', // it
  'alsjeblieft|(?:kun|kan|wil|zou) (?:je|jij|u)(?: (?:alsjeblieft|even|voor mij))*|ik wil(?: dat je)?', // nl
  'proszę|(?:czy )?(?:możesz|mógłbyś|mogłabyś|może pan|może pani)(?: (?:proszę|mi))*|chcę(?:,? żebyś)?', // pl
  'пожалуйста|(?:ты )?(?:можешь|можете|мог бы|не мог бы|не могли бы)(?: (?:ты|вы|пожалуйста))*|(?:я )?хочу(?:,? чтобы ты)?|давай', // ru
  'будь ласка|(?:чи )?(?:можеш|можете|міг би|не міг би|не могли б)(?: (?:ти|ви|будь ласка))*|(?:я )?хочу(?:,? щоб ти)?', // uk
  'lütfen|bana|benim için', // tr
  'من فضلك|لو سمحت|رجاء|هل (?:يمكنك|تستطيع|ممكن)(?: ان)?|ممكن|اريد(?:ك)?(?: منك)?(?: ان)?', // ar
  'कृपया|प्लीज|क्या (?:आप|तुम)|(?:आप|तुम)|जरा|मेरे लिए|मुझे', // hi
  'দয়া করে|প্লিজ|(?:তুমি|আপনি|তুই)(?: কি)?|আমার জন্য|আমাকে|আমারে|একটু', // bn
].join('|');
/** And after it. */
const TAIL = [
  'please|for me|right now|now|thanks|thank you|if you can|real quick|quickly|will you|would you|can you',
  'bitte|für mich|jetzt|danke', 's\'il (?:te|vous) pla[iî]t|pour moi|maintenant|merci', 'por favor|para mí|ahora|gracias', 'para mim|agora|obrigad[oa]', 'per favore|per piacere|per me|adesso|ora|grazie', 'alsjeblieft|voor mij|nu|bedankt', 'proszę|dla mnie|teraz|dzięki', 'пожалуйста|для меня|сейчас|спасибо', 'будь ласка|для мене|зараз|дякую', 'lütfen|benim için|şimdi|teşekkürler', 'من فضلك|لو سمحت|لي|الان|شكرا', 'कृपया|प्लीज|मेरे लिए|अभी|धन्यवाद', 'প্লিজ|দয়া করে|আমার জন্য|এখন|এখনই|ধন্যবাদ',
].join('|');
const LEADS = new RegExp(`^(?:${LEAD})(?:[\\s,.!…]+)(?=\\S)`, 'iu'); const TAILS = new RegExp(`[\\s,.]+(?:${TAIL})[\\s.!?…]*$`, 'iu');
const END = /[\s.,!?…。！？、।॥؟،]+$/u; // how a sentence is closed, in all the scripts
const plain = (s) => String(s).replace(/[’`´]/g, "'").replace(/^[\s¿¡]+/, '');
/** The line without its name and its polite beginning. What the user wants typed keeps its end, so the end is taken off separately. */
function lead(text) { let t = plain(text); const rest = called(t); if (rest) t = rest; for (let i = 0; i < 8; i++) { const n = plain(t.replace(LEADS, '')); if (n === t) break; t = n; } return t; }
function tail(text) { let t = String(text); for (let i = 0; i < 4; i++) { const n = t.replace(TAILS, ''); if (n === t || !n.trim()) break; t = n; } return t; }

/* The browser of the person: the engine opens the one the system uses for links. */
const BROWSER = new RegExp(`^(?:${[
  '(?:(?:default|normal|usual) )?(?:web |internet )?browser(?: app| application| window)?|(?:the )?(?:internet|web)', '(?:standard|web|internet)?browser', 'navigateur(?: (?:web|internet|par defaut))?', 'navegador(?: (?:web|de internet|de web|predeterminado|padrao))?', 'browser (?:web|predefinito)|navigatore web', 'przegladark[aei](?: internetow[aae])?',
  '(?:веб |интернет )?браузер|интернет', '(?:веб |інтернет )?(?:браузер|переглядач)|інтернет', '(?:web |internet )?taray[iı]c[iı](?:s[iı])?(?:n[iı]|y[iı]|m[iı])?|interneti', '(?:ال)?متصفح(?:ي)?(?: (?:الانترنت|الويب|الانترنيت))?|(?:ال)?انترنت', '(?:वेब |इंटरनेट )?(?:ब्राउजर|ब्राउसर|ब्राऊजर)|इंटरनेट', '(?:ওয়েব |ইন্টারনেট )?(?:ব্রাউজার|ব্রাওজার|ব্রাউসার)(?:টা|টি|টাকে)?|ইন্টারনেট',
  '(?:默认|网页|網頁|网络|互联网)?(?:浏览器|瀏覽器)', '(?:ウェブ|web|インターネット)?ブラウザー?|インターネット', '(?:웹|인터넷)? ?브라우저|인터넷(?: ?창)?',
].map((s) => s.normalize('NFC')).join('|')})$`, 'u');
/** Apps by what they are: [how people call them, macOS, Windows, may stand with "a"]. */
const APPS = [
  [/^(?:calculator|(?:taschen)?rechner|calculatrice|calculadora|calcolatrice|rekenmachine|kalkulator|калькулятор|hesap makinesi(?:ni)?|(?:ال)?حاسبة|(?:ال)?الة الحاسبة|कैलकुलेटर|ক্যালকুলেটর(?:টা|টি)?|计算器|計算機|電卓|계산기)$/u, 'Calculator', 'Calculator', true],
  [/^(?:(?:system |mac |computer |windows )?settings|system preferences|(?:system)?einstellungen|reglages|parametres|ajustes|configuracion|configuracoes|impostazioni|instellingen|ustawienia|настройки|налаштування|ayarlar[iı]?|(?:ال)?اعدادات|सेटिंग्स?|সেটিংস?|设置|設定|설정)$/u, 'System Settings', 'Settings'],
  [/^(?:kalender|calendar|calendrier|calendario|agenda|kalendarz|календарь|календар|takvim(?:i)?|(?:ال)?تقويم|कैलेंडर|ক্যালেন্ডার|日历|カレンダー|캘린더|달력)$/u, 'Calendar', 'Calendar'],
  [/^notes$/, 'Notes', 'Notes'], [/^(?:notizen|notas|note|notities|notatki|заметки|нотатки|notlar[iı]?|(?:ال)?ملاحظات|नोट्स|নোটস?|备忘录|メモ|메모)$/u, 'Notes', 'Notepad'],
  [/^(?:file manager|finder|file explorer|windows explorer|explorer)$/, 'Finder', 'File Explorer'], [/^(?:terminal|command prompt|command line)$/, 'Terminal', 'Terminal', true],
];
/** Names of apps people say with any verb ("switch to Slack"), and in the languages where a name is not always written large. */
const NAMES = new Set('safari,chrome,google chrome,firefox,edge,microsoft edge,brave,opera,vivaldi,arc,slack,discord,spotify,whatsapp,telegram,signal,zoom,teams,microsoft teams,word,microsoft word,excel,microsoft excel,powerpoint,microsoft powerpoint,outlook,onenote,mail,finder,photos,music,reminders,maps,preview,terminal,xcode,vs code,visual studio code,visual studio,figma,notion,obsidian,photoshop,illustrator,blender,steam,vlc,keynote,pages,numbers,facetime,messages,imovie,garageband,textedit,notepad,paint,evernote,skype,viber,line,wechat,claude,chatgpt'.split(','));
/** What people call them for short, and what they are called on this computer: nothing there opens "Chrome" when it is "Google Chrome". */
const LONG = { chrome: ['Google Chrome'], edge: ['Microsoft Edge'], brave: ['Brave Browser'], word: ['Microsoft Word'], excel: ['Microsoft Excel'], powerpoint: ['Microsoft PowerPoint'], outlook: ['Microsoft Outlook'], onenote: ['Microsoft OneNote'], teams: ['Microsoft Teams'], 'vs code': ['Visual Studio Code'], zoom: ['zoom.us'], opera: ['Opera Browser'], zen: ['Zen Browser'] };
/** Written in the user's own letters: the name the system knows. */
const LOCAL = { সাফারি: 'Safari', ক্রোম: 'Chrome', 'গুগল ক্রোম': 'Google Chrome', ফায়ারফক্স: 'Firefox', ইউটিউব: 'YouTube', জিমেইল: 'Gmail', গুগল: 'Google', ফেসবুক: 'Facebook', হোয়াটসঅ্যাপ: 'WhatsApp', ইনস্টাগ্রাম: 'Instagram', মেসেঞ্জার: 'Messenger', টেলিগ্রাম: 'Telegram', নোটস: 'Notes', सफारी: 'Safari', क्रोम: 'Chrome', 'गूगल क्रोम': 'Google Chrome', यूट्यूब: 'YouTube', जीमेल: 'Gmail', गूगल: 'Google', फेसबुक: 'Facebook', व्हाट्सएप: 'WhatsApp', इंस्टाग्राम: 'Instagram', टेलीग्राम: 'Telegram', नोट्स: 'Notes', سفاري: 'Safari', كروم: 'Chrome', يوتيوب: 'YouTube', جيميل: 'Gmail', جوجل: 'Google', غوغل: 'Google', 'فيس بوك': 'Facebook', فيسبوك: 'Facebook', واتساب: 'WhatsApp', сафари: 'Safari', сафарі: 'Safari', хром: 'Chrome', ютуб: 'YouTube', ютюб: 'YouTube', гугл: 'Google', телеграм: 'Telegram', サファリ: 'Safari', クローム: 'Chrome', ユーチューブ: 'YouTube', グーグル: 'Google', ライン: 'LINE', 사파리: 'Safari', 크롬: 'Chrome', 유튜브: 'YouTube', 구글: 'Google', 지메일: 'Gmail', 谷歌: 'Google', 油管: 'YouTube', 微信: 'WeChat' };
const local = new Map(Object.entries(LOCAL).map(([k, v]) => [key(k), v]));
/** Those of these names that are written in the letters of a language: what a speech model may expect to hear, or it writes "Facebook" in Bengali in ever new ways. A dozen at most. */
const LETTERS_OF = { bn: /\p{Script=Bengali}/u, hi: /\p{Script=Devanagari}/u, ar: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, ru: /\p{Script=Cyrillic}/u, uk: /\p{Script=Cyrillic}/u, ja: /\p{Script=Katakana}/u, ko: /\p{Script=Hangul}/u, zh: /\p{Script=Han}/u };
const MOST_SAID = ['facebook', 'youtube', 'google', 'chrome']; // with these four alone "Facebook" was written right 6 times of 6, with twelve names 2 of 6: a long list pulls other words towards it
/** English words that stand in every second sentence about a computer there. Unknown to the model, “password” in Bengali became “five watt”. */
const BORROWED = { bn: ['পাসওয়ার্ড', 'ম্যানেজার', 'সেটিংস'], hi: ['पासवर्ड', 'मैनेजर', 'सेटिंग्स'] };
const namesIn = (lang) => { const l = LETTERS_OF[lang]; return l ? [...MOST_SAID.map((n) => Object.keys(LOCAL).find((k) => l.test(k) && String(LOCAL[k]).toLowerCase() === n)).filter(Boolean), ...(BORROWED[lang] || [])] : []; };
/** Web sites people open by name. An app of that name goes first when there is one. */
const SITES = {
  youtube: ['YouTube', 'youtube.com'], 'you tube': ['YouTube', 'youtube.com'], gmail: ['Gmail', 'mail.google.com'], 'google mail': ['Gmail', 'mail.google.com'], google: ['Google', 'google.com'], 'google maps': ['Google Maps', 'google.com/maps'], 'google docs': ['Google Docs', 'docs.google.com'], 'google sheets': ['Google Sheets', 'sheets.google.com'], 'google slides': ['Google Slides', 'slides.google.com'], 'google drive': ['Google Drive', 'drive.google.com'], 'google calendar': ['Google Calendar', 'calendar.google.com'], 'google translate': ['Google Translate', 'translate.google.com'], 'google photos': ['Google Photos', 'photos.google.com'],
  facebook: ['Facebook', 'facebook.com'], instagram: ['Instagram', 'instagram.com'], twitter: ['X', 'x.com'], reddit: ['Reddit', 'reddit.com'], wikipedia: ['Wikipedia', 'wikipedia.org'], amazon: ['Amazon', 'amazon.com'], ebay: ['eBay', 'ebay.com'], netflix: ['Netflix', 'netflix.com'], linkedin: ['LinkedIn', 'linkedin.com'], github: ['GitHub', 'github.com'], whatsapp: ['WhatsApp', 'web.whatsapp.com'], 'whatsapp web': ['WhatsApp', 'web.whatsapp.com'], spotify: ['Spotify', 'open.spotify.com'], tiktok: ['TikTok', 'tiktok.com'], 'tik tok': ['TikTok', 'tiktok.com'], pinterest: ['Pinterest', 'pinterest.com'], twitch: ['Twitch', 'twitch.tv'],
  chatgpt: ['ChatGPT', 'chatgpt.com'], 'chat gpt': ['ChatGPT', 'chatgpt.com'], gemini: ['Gemini', 'gemini.google.com'], outlook: ['Outlook', 'outlook.com'], yahoo: ['Yahoo', 'yahoo.com'], bing: ['Bing', 'bing.com'], duckduckgo: ['DuckDuckGo', 'duckduckgo.com'], notion: ['Notion', 'notion.so'], figma: ['Figma', 'figma.com'], canva: ['Canva', 'canva.com'], trello: ['Trello', 'trello.com'], discord: ['Discord', 'discord.com/app'], telegram: ['Telegram', 'web.telegram.org'], 'stack overflow': ['Stack Overflow', 'stackoverflow.com'],
};
function key(s) { return flat(s).replace(/[\u093c\u09bc]/g, '').normalize('NFC'); }
const BROWSERS = new RegExp(BROWSER.source.replace(/[\u093c\u09bc]/g, ''), 'u');
const APP_KEYS = APPS.map(([re, m, w, a]) => [new RegExp(re.source.replace(/[\u093c\u09bc]/g, ''), 'u'), m, w, a]);
const ANY = /^(?:an?|one|einen?|ein|une?|uno|una|um|uma|een|egy|jedną|какой-нибудь|एक|একটা|একটি)\s+/iu;
const THE = /^(?:the|my|our|your|den|die|das|dem|mein(?:en|e)?|dein(?:en|e)?|le|la|les|mon|ma|mes|el|los|las|mi|mis|tu|o|a|os|as|(?:o |a )?(?:meu|minha)|il|lo|gli|i|(?:il |la )?(?:mio|mia|miei)|de|het|mijn|moj[ąaeę]|m[oó]j|мой|мою|мо[иї]|мій|свой|свою|benim|मेरा|मेरी|मेरे|আমার|我的|私の|제|내)\s*(?=\s\S|(?<=[的の])\S)\s*|^l'/iu;

/** A thing by its name → { app } the browser, { app, sure } a known app, { app, site } a web site; null when it is none of them. */
function thing(text, platform) {
  let t = plain(text).trim().replace(END, ''); let any = false; let had = false;
  for (let i = 0; i < 3; i++) { if (ANY.test(t)) { t = t.replace(ANY, ''); any = true; } else if (THE.test(t)) { t = t.replace(THE, ''); had = true; } else break; }
  const app = /\s(?:app|application|programm?|programa|programme|приложение|uygulamas[ıi]n?[ıi]?)$/iu; const named = app.test(t); const bare = t.replace(app, '').replace(/^(?:l'application|l'app|application|aplicación|aplicativo|app|l'applicazione|applicazione|приложение|تطبيق)\s+/iu, '').replace(/'(?:y[ıiuü]|[ıiuü])$/iu, '');
  const k = key(bare); if (!k) return null; const mac = platform === 'darwin';
  if (BROWSERS.test(k) || BROWSERS.test(key(t))) return { app: 'browser', sure: true };
  const known = APP_KEYS.find((a) => a[0].test(k)); if (known && (!any || known[3])) return { app: mac ? known[1] : known[2], sure: true };
  if (any) return null;
  const own = local.get(k); const n = own ? key(own) : k; if (SITES[n]) return { app: SITES[n][0], site: SITES[n][1], ...(named ? { named } : {}) };
  if (own) return { app: own, named: true };
  if (NAMES.has(n) && !(had && !named)) return { app: bare, named: true };
  return { name: bare, said: had, suffix: named, app: '' };
}

/** Verbs that open something, before it. The weak ones ("go to", "show me") only count with a thing known for certain; "mach" is among them, since "mach es länger" opens nothing. */
const OPEN = /^(?:open(?: up)?(?: me)?|start(?: up)?|launch|run|fire up|(?:öffne|starte)(?: (?:mir|uns|mal|bitte|doch|schnell|kurz))*|(?:ouvre|ouvrez|ouvrir|lance|lancez|lancer|démarre|démarrer)(?:[- ]moi)?|(?:abre|abra|abrir|inicia|iniciar|ejecuta)(?: (?:me|para mim))?|ábreme|abrirme|abras|abras el|inicie|(?:apri|aprire|avvia|avviare|lancia)|aprimi|start|open|openen)\s+(.+)$/iu;
const WEAK = /^(?:mach(?:e)?(?: (?:mir|uns|mal|bitte|doch|schnell|kurz))*|go (?:to|on|onto)|switch (?:to|over to)|bring up|pull up|show(?: me)?|take me to|bring me to|visit|(?:geh(?:e)?|wechsle) (?:zu|auf|zum|ins)|zeig(?:e)?(?: mir)?|(?:va|vas|aller) (?:sur|à|dans)|montre(?:[- ]moi)?|affiche|(?:ve|ir|vete) (?:a|al)|muéstrame|enséñame|(?:vai|vá|ir) (?:para|a|ao|no)(?: [oa])?|mostra|mostre|me mostra|vai (?:su|a)|mostrami|ga naar|toon|laat|idź do|pokaż)\s+(.+)$/iu;
/** Languages where a name is only taken when it is known or written large. */
const OTHER = /^(?:open(?: even)?|start|otwórz|otworzyć|otwórzcie|uruchom|uruchomić|włącz|odpal|открой|откройте|открыть|открыл|запусти|запустите|запустить|включи|відкрий|відкрийте|відкрити|відкрив|запустіть|запустити|увімкни|افتح|افتحي|افتحوا|تفتح|تفتحي|فتح|شغل|تشغيل)(?: (?:mi|мне|мені|لي))?\s+(.+)$/iu;
const LAST = [
  /^(?:mach(?:e)?(?: (?:mir|mal|bitte|doch))* )(.+?)\s+(?:auf|an)$/iu, /^(.+?)\s+(?:öffnen|starten|aufmachen|openen|opstarten)$/iu,
  /^(.+?)\s+(?:aç|açın|açınız|açar m[ıi]s[ıi]n(?:[ıi]z)?|açabilir m[ıi]s[ıi]n(?:[ıi]z)?|başlat|başlatın|çalıştır)$/iu,
  /^(.+?)(?:\s+को)?\s+(?:(?:खोल|खोलो|खोलें|खोलिए|खोलिये|खोलना|ओपन|चालू|शुरू|स्टार्ट)(?:\s+(?:दो|दें|दीजिए|दीजिये|दे|करो|करें|कर|कीजिए|कर दो|कर दीजिए|सकते हो|सकते हैं|सकते है|सकती हो))?)$/u,
  /^(.+?)\s+(?:খোল|খোলো|খুলো|খোলেন|খুলুন|খুলেন|খুলবে|খুলবেন|খুলে (?:দাও|দিন|দেন|দে)|খুলতে (?:পারো|পারবে|পারবেন|পারেন)(?: কি)?|(?:চালু|ওপেন|শুরু|স্টার্ট) (?:করো|কর|করুন|করেন|করে দাও|করে দিন))$/u,
  /^(?:请|請|麻烦|麻煩|帮我|幫我|你?能不能|你?能|你?可以|我想|我要|给我|給我|把)*(?:打开|打開|开启|開啟|启动|啟動|运行)(?:一下|一个|一個)?(.+?)(?:一下|吧|吗|嗎|好吗|好嗎|谢谢|謝謝)*$/u, /^(?:请|請|麻烦|帮我|把)+(.+?)(?:打开|打開|启动)(?:一下|吧)*$/u,
  /^(?:すみません|ねえ|ちょっと)?、?\s*(.+?)(?:を|、)?\s*(?:開いて|ひらいて|開けて|開け|開く|起動して|起動|立ち上げて|オープンして)(?:ください|下さい|くれ|くれる|くれますか|くれません(?:か)?|もらえますか|もらえる|ほしい|欲しい|ね|よ)*$/u,
  /^(?:혹시|저기)?\s*(.+?)(?:를|을)?(?:\s*좀)?\s*(?:열어|켜|실행해|실행|띄워|시작해)(?:\s*(?:줘|줘요|주세요|줄래|줄래요|주실래요|주시겠어요|주겠니|봐|요))?$/u,
];
const BIG = /^[A-ZÀ-ÞА-ЯІЇЄҐ]|^[a-z]+[A-Z]/u; const HERE = /^(.+?)\s+(?:in|on|with|using|im|mit|dans|avec|sur|en|con|no|nel|su|em)\s+((?:the |my |a |le |mon |el |mi |o |meu |il |l')?[\p{L} ]{3,24})$/iu;

/** In English a note is something that was written, and an agenda is what a meeting is about; in other languages these are the apps. */
const PAPER = /^(?:the|my|our|your|this|that|an?) (?:notes?|agenda)$/i; const HOME = /^(?:run|start|launch) (?:home|away|along|late|low|free|wild|dry)$/i;
/** The end of a name: "the unarchiver app". */
const SUFFIX = /\s(?:app|application|programm?|programa|programme)$/iu;
/**
 * "open X" in any of the languages → { app, site?, sure?, named? }, { name } for the caller to judge (a strong verb with
 * a name nobody here knows), or null. `inside`: the browser a site was asked for in ("YouTube in Chrome"). `has(name)`: the app of this
 * computer with exactly this name, or '': it is opened whatever its name looks like ("Keep It", "One Switch"). `alone`: a name that is
 * only taken for one because it has a large letter, and that stands at the beginning, where every word has one.
 */
function opening(text, platform = process.platform, has = null) {
  const t = tail(tail(lead(text)).replace(END, '')).trim(); let m; let what = ''; let strict = false;
  if ((m = LAST[0].exec(t))) { what = m[1]; strict = true; } else if ((m = OPEN.exec(t))) what = m[1]; else if ((m = WEAK.exec(t)) || (m = OTHER.exec(t))) { what = m[1]; strict = true; } else for (const re of LAST) if ((m = re.exec(t))) { what = m[1]; strict = true; break; }
  if (!what || what.length > 80 || /[,;"“”„«»\n]/.test(what)) return null; what = tail(what);
  if ((m = HERE.exec(what))) { const b = thing(m[2], platform); const x = b && isBrowserName(b.app) ? thing(m[1], platform) : null; if (x && x.site) return { app: x.app, site: x.site, inside: realName(b.app, has) }; if (b && b.app === 'browser') return null; }
  const x = PAPER.test(what) && !/^(?:the|my|our|your) notes$/i.test(what) ? null : thing(what, platform); const weak = WEAK.test(t) && !OPEN.test(t) && !LAST[0].test(t); if (HOME.test(t)) return null;
  if (has && !weak && !(x && x.app)) { const n = plain(what).trim().replace(END, '').replace(SUFFIX, ''); const own = has(n) || (x && x.suffix && has(x.name)) || ''; if (own) return { app: own.toLowerCase() === n.toLowerCase() ? n : own, named: true }; }
  if (!x) return null; if (x.app && x.sure && /\san$/.test(t) && LAST[0].test(t)) return null; // "mach den Rechner an" means the computer
  if (x.app && x.named && !x.site) x.app = realName(x.app, has);
  if (x.app) return x.sure && x.app !== 'browser' && weak && x.app !== 'Calculator' ? null : x; // "go to settings" can mean the page in front
  if (/\bbrowsers?\b/i.test(x.name)) { const b = x.name.replace(/\s*(?:web )?browser$/i, ''); return NAMES.has(key(b)) || /^(?:tor|duckduckgo)$/i.test(b) ? { app: b, named: true } : null; }
  if (!strict) return x; // the caller knows what cannot be an app
  return BIG.test(x.name) && !x.said && !weak && x.name.split(/\s+/).length <= 3 && !LAST[0].test(t) && !LAST[1].test(t) ? { app: x.name, ...(t.startsWith(x.name) && !/['’ ]/.test(t.slice(0, x.name.length + 1).replace(/ $/, '')) ? { alone: true } : {}) } : null;
}
/** The name by which this computer opens it: "Chrome" is "Google Chrome" there. Without such an app it stays as it was said. */
const realName = (name, has) => (has && !has(name) && (LONG[key(name)] || []).map((n) => has(n)).find(Boolean)) || name;
const isBrowserName = (n) => /^(?:browser|safari|(?:google )?chrome|firefox|(?:microsoft )?edge|brave|opera|vivaldi|arc)$/i.test(String(n || ''));
module.exports = { namesIn, lead, tail, opening, thing, isBrowserName, SITES };
