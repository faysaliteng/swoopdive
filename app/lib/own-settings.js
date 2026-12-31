'use strict';
/**
 * The user changes SwoopDive's own settings by saying so: "set the listening language to Bengali", "speak Hindi with me", "I'll call you Kiri", "talk slower". Only what the user says or types gets here,
 * never what stands on a page, and every part of the line must be understood: "write the answer in Bengali" and "open the settings of Chrome" stay jobs.
 */
const { langOf: written } = require('../../src/language');
const { lead, tail } = require('./wording'); const { flat } = require('./words'); const { VOICES } = require('./mouth');
const re = (s, flags = 'u') => new RegExp(s.normalize('NFKC').normalize('NFC'), flags);
/** What the languages are called, in English, by those who speak them, and by Bengali and Hindi speakers. */
const NAMES = {
  en: ['English', 'english|englisch|anglais|ingles|inglese|engels|angielsk\\p{L}*|английск\\p{L}*|англійськ\\p{L}*|ingilizce|(?:ال)?انجليزي[ةه]?|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ইংরেজি|ইংরাজি|ইংলিশ|英语|英文|英語|영어'], de: ['German', 'german|deutsch|allemand|aleman|alemao|tedesco|duits|niemieck\\p{L}*|немецк\\p{L}*|німецьк\\p{L}*|almanca|(?:ال)?الماني[ةه]?|जर्मन|জার্মান|德语|德文|ドイツ語|독일어'],
  fr: ['French', 'french|franzosisch|francais|frances|francese|frans|francusk\\p{L}*|французск\\p{L}*|французьк\\p{L}*|fransızca|(?:ال)?فرنسي[ةه]?|फ्रेंच|फ़्रेंच|ফরাসি|ফ্রেঞ্চ|法语|法文|フランス語|프랑스어'], es: ['Spanish', 'spanish|spanisch|espagnol|espanol|castellano|spagnolo|spaans|hiszpansk\\p{L}*|испанск\\p{L}*|іспанськ\\p{L}*|ispanyolca|(?:ال)?اسباني[ةه]?|स्पेनिश|স্প্যানিশ|西班牙语|スペイン語|스페인어'],
  it: ['Italian', 'italian|italienisch|italien|italiano|italiaans|włosk\\p{L}*|итальянск\\p{L}*|італійськ\\p{L}*|italyanca|(?:ال)?ايطالي[ةه]?|इतालवी|ইতালীয়|ইতালিয়ান|意大利语|イタリア語|이탈리아어'], pt: ['Portuguese', 'portuguese|portugiesisch|portugais|portugues|portoghese|portugees|portugalsk\\p{L}*|португальск\\p{L}*|португальськ\\p{L}*|portekizce|(?:ال)?برتغالي[ةه]?|पुर्तगाली|পর্তুগিজ|葡萄牙语|ポルトガル語|포르투갈어'],
  nl: ['Dutch', 'dutch|niederlandisch|hollandisch|neerlandais|holandes|olandese|nederlands'], pl: ['Polish', 'polish|polnisch|polonais|polaco|polacco|pools|polsk\\p{L}*|po polsku'], ru: ['Russian', 'russian|russisch|russe|ruso|russo|русск\\p{L}*|по русски|rusça|rusca|(?:ال)?روسي[ةه]?|रूसी|রুশ|রাশিয়ান|俄语|ロシア語|러시아어'], uk: ['Ukrainian', 'ukrainian|ukrainisch|ukrainien|ucraniano|українськ\\p{L}*|украинск\\p{L}*'],
  tr: ['Turkish', 'turkish|turkisch|turc|turco|türkçe|turkce|турецк\\p{L}*|(?:ال)?تركي[ةه]?|तुर्की|তুর্কি|土耳其语|トルコ語|터키어'], ar: ['Arabic', 'arabic|arabisch|arabe|arabo|арабск\\p{L}*|(?:ال)?عربي[ةه]?|arapça|arapca|अरबी|আরবি|阿拉伯语|アラビア語|아랍어'],
  hi: ['Hindi', 'hindi|хинди|हिंदी|हिन्दी|হিন্দি|(?:ال)?هندي[ةه]?|印地语|ヒンディー語|힌디어'], bn: ['Bengali', 'bengali|bangla|bangali|bengalisch|bengalese|бенгальск\\p{L}*|বাংলা|বাঙলা|बांग्ला|बंगाली|बंगला|(?:ال)?بنغالي[ةه]?|孟加拉语|ベンガル語|벵골어'],
  zh: ['Chinese', 'chinese|mandarin|chinesisch|chinois|chino|cinese|китайск\\p{L}*|चीनी|চীনা|চাইনিজ|中文|汉语|普通话|中国語|중국어'], ja: ['Japanese', 'japanese|japanisch|japonais|japones|giapponese|японск\\p{L}*|जापानी|জাপানি|日语|日文|日本語|일본어'], ko: ['Korean', 'korean|koreanisch|coreen|coreano|корейск\\p{L}*|कोरियाई|কোরিয়ান|韩语|韓国語|한국어'],
  sv: ['Swedish', 'swedish|schwedisch|suedois|sueco|svenska'], da: ['Danish', 'danish|danisch|danois|danes|dansk'], fi: ['Finnish', 'finnish|finnisch|finnois|suomi|suomea|suomeksi'], cs: ['Czech', 'czech|tschechisch|tcheque|cesky|cestina|cestinu'], el: ['Greek', 'greek|griechisch|grec|griego|ελληνικα'], ro: ['Romanian', 'romanian|rumanisch|roumain|rumano|romana|romaneste'], hu: ['Hungarian', 'hungarian|ungarisch|hongrois|hungaro|magyar|magyarul'],
  id: ['Indonesian', 'indonesian|indonesisch|indonesien|bahasa indonesia|bahasa'], vi: ['Vietnamese', 'vietnamese|vietnamesisch|vietnamien|vietnamita|tieng viet'], th: ['Thai', 'thai|thailandisch|ภาษาไทย|ไทย'], fa: ['Persian', 'persian|farsi|persisch|persan|فارسی|فارسي'],
  gu: ['Gujarati', 'gujarati|gujrati|ગુજરાતી|गुजराती|গুজরাটি'],
  pa: ['Punjabi', 'punjabi|panjabi|ਪੰਜਾਬੀ|پنجابی|पंजाबी|পাঞ্জাবি'],
  ta: ['Tamil', 'tamil|தமிழ்|तमिल|তামিল'],
  te: ['Telugu', 'telugu|తెలుగు|तेलुगु|तेलुगू|তেলুগু'],
  kn: ['Kannada', 'kannada|ಕನ್ನಡ|कन्नड़|কন্নড়'],
  ml: ['Malayalam', 'malayalam|മലയാളം|मलयालम|মালয়ালম'],
  mr: ['Marathi', 'marathi|मराठी|মারাঠি'],
  ne: ['Nepali', 'nepali|नेपाली|নেপালি'],
  as: ['Assamese', 'assamese|asamiya|অসমীয়া|असमिया|অসমিয়া'],
  or: ['Odia', 'odia|oriya|ଓଡ଼ିଆ|उड़िया|ওড়িয়া'],
  ur: ['Urdu', 'urdu|اردو|उर्दू|উর্দু'],
  si: ['Sinhala', 'sinhala|sinhalese|සිංහල'],
  he: ['Hebrew', 'hebrew|hebraisch|hebreu|hebreo|עברית'],
  ps: ['Pashto', 'pashto|پښتو'],
  ku: ['Kurdish', 'kurdish|kurdisch|kurdi|kurde'],
  sw: ['Swahili', 'swahili|kiswahili'],
  ha: ['Hausa', 'hausa'],
  yo: ['Yoruba', 'yoruba'],
  ig: ['Igbo', 'igbo'],
  zu: ['Zulu', 'zulu|isizulu'],
  am: ['Amharic', 'amharic|አማርኛ'],
  so: ['Somali', 'somali|soomaali'],
  af: ['Afrikaans', 'afrikaans'],
  ms: ['Malay', 'malay|bahasa melayu|bahasa malaysia|melayu'],
  fil: ['Filipino', 'filipino|tagalog'],
  jv: ['Javanese', 'javanese|basa jawa'],
  my: ['Burmese', 'burmese|မြန်မာ'],
  km: ['Khmer', 'khmer|ខ្មែរ'],
  lo: ['Lao', 'lao|ລາວ'],
  mn: ['Mongolian', 'mongolian|монгол'],
  kk: ['Kazakh', 'kazakh|қазақша|казахск\\p{L}*'],
  uz: ['Uzbek', 'uzbek|ozbekcha|узбекск\\p{L}*'],
  az: ['Azerbaijani', 'azerbaijani|azeri|azerbaycanca'],
  hy: ['Armenian', 'armenian|armenisch|հայերեն'],
  ka: ['Georgian', 'georgian|georgisch|ქართული'],
  bg: ['Bulgarian', 'bulgarian|bulgarisch|bulgare|български'],
  hr: ['Croatian', 'croatian|kroatisch|croate|hrvatski'],
  sr: ['Serbian', 'serbian|serbisch|serbe|srpski|српски'],
  bs: ['Bosnian', 'bosnian|bosnisch|bosanski'],
  sk: ['Slovak', 'slovak|slowakisch|slovaque|slovencina|slovensky|po slovensky'],
  sl: ['Slovenian', 'slovenian|slovene|slowenisch|slovenscina|slovensko'],
  mk: ['Macedonian', 'macedonian|mazedonisch|македонски'],
  sq: ['Albanian', 'albanian|albanisch|shqip'],
  lt: ['Lithuanian', 'lithuanian|litauisch|lietuviu|lietuviskai'],
  lv: ['Latvian', 'latvian|lettisch|latviesu|latviski'],
  et: ['Estonian', 'estonian|estnisch|eesti'],
  nb: ['Norwegian', 'norwegian|norwegisch|norvegien|noruego|norsk'],
  is: ['Icelandic', 'icelandic|islandisch|islenska'],
  ca: ['Catalan', 'catalan|katalanisch|catala'],
  eu: ['Basque', 'basque|baskisch|euskara'],
  gl: ['Galician', 'galician|galicisch|galego'],
  cy: ['Welsh', 'welsh|cymraeg'],
  ga: ['Irish', 'irish|gaeilge'],
  yue: ['Cantonese', 'cantonese|kantonesisch|粤语|粵語|廣東話|广东话'],
};
const ANY = '(?:any|every|all|whatever|each)(?: of the| the| my)?(?: natural| human| spoken)? languages?(?: i speak)?|(?:the |my )?language (?:automatically|by itself|by yourself|on its own|on your own)|automatic(?:ally)?|auto|jede sprache|alle sprachen|automatisch|যে কোনো ভাষা|যেকোনো ভাষা|সব ভাষা|कोई भी भाषा|हर भाषा';
const L = `(${Object.values(NAMES).map(([, n]) => n).join('|')}|${ANY})`; const WHICH = Object.entries(NAMES).map(([id, [, n]]) => [id, re(`^(?:${n})$`)]);
const langOf = (t) => (re(`^(?:${ANY})$`).test(t) ? '' : (WHICH.find(([, r]) => r.test(t)) || [])[0]);
const NOW = '(?: (?:now|right now|from now on|always|only|please|instead|again|too|as well|ab jetzt|ab sofort|bitte|desormais|a partir de ahora|এখন|এখন থেকে|প্লিজ|अब|अब से))*'; const ME = '(?: (?:to|with|for) me| me)?'; const line = (s) => re(`^${s}${NOW}$`);
const TO = '(?:language|sprache|langue|idioma|lingua|taal|ভাষা|भाषा)';
/* [what is said, what it is about]. hear: the language that is listened for; say: the one it talks in; both. */
const SPOKEN = [
  [`(?:set|change|switch|put|turn|make|move)(?: over| back)?(?: (?:the|your|my|its|swoopdive'?s?))?(?: (?:listening|hearing|speech|input|voice input|recognition|microphone))(?: languages?)? (?:to|into|as|on|in)? ?${L}(?: language)?`, 'hear'], [`(?:the |your |my )?(?:listening|hearing|speech|input) language(?: is| should be|:)? ${L}`, 'hear'],
  [`(?:set|change|switch|put|turn|make|move)(?: over| back)?(?: (?:the|your|my|its|swoopdive'?s?))?(?: (?:speaking|talking|spoken|answer|answering|reply|output|voice))(?: languages?)? (?:to|into|as|on|in)? ?${L}(?: language)?`, 'say'], [`(?:the |your )?(?:speaking|talking|answer|answering|reply) language(?: is| should be|:)? ${L}`, 'say'],
  [`(?:set|change|switch|put|turn|make|move)(?: over| back)?(?: (?:the|your|my|its|swoopdive'?s?))?(?: (?:listening and speaking|speaking and listening|own|whole))? (?:to )?languages? (?:to|into|as|on) ${L}`, 'both'], [`(?:switch|change)(?: over| back)? to ${L}(?: language)?`, 'both'], [`(?:your |my |the )?language(?: is| should be|:)? ${L}`, 'both'],
  [`(?:listen(?: out)?|hear|understand)${ME}(?: only)?(?: in| to| for)? ${L}(?: language)?`, 'hear'], [`(?:i|we)(?: will| want to| would like to| am going to|'m going to|'ll|'d like to)? (?:speak|talk)(?: to you| with you)?(?: in)? ${L}(?: to you| with you)?`, 'hear'],
  [`(?:let's|let us|can we|we can|we will)(?: speak| talk)(?: together)?(?: in)? ${L}`, 'both'], [`(?:always )?(?:speak|talk)(?: back)?${ME}(?: only)?(?: in)? ${L}(?: language)?${ME}`, 'say'], [`always (?:answer|reply|respond)${ME} in ${L}`, 'say'], [`(?:answer|reply to|respond to) me(?: only)? in ${L}`, 'say'], [`(?:detect|find out|recogni[sz]e|figure out) ${L}`, 'hear'],
  [`(?:stell|stelle|setz|setze|ander|andere)(?: (?:die|deine))?(?: (?:hor|eingabe))sprache auf ${L}(?: um| ein)?`, 'hear'], [`(?:stell|stelle|setz|setze|ander|andere)(?: (?:die|deine))? sprache auf ${L}(?: um| ein)?`, 'both'], [`(?:sprich|rede|red)(?: mit mir)?(?: nur)?(?: auf| in)? ${L}(?: mit mir)?`, 'say'], [`antworte mir (?:auf|in) ${L}`, 'say'], [`ich (?:spreche|rede)(?: mit dir)?(?: auf)? ${L}(?: mit dir)?`, 'hear'], [`hor(?: mir)?(?: auf)? ${L} zu`, 'hear'],
  [`(?:parle|parlez)(?: moi| avec moi)?(?: en)? ${L}`, 'say'], [`reponds moi en ${L}`, 'say'], [`je (?:parle|vais parler)(?: en)? ${L}`, 'hear'], [`(?:mets|change|passe) (?:la |ta )?langue en ${L}`, 'both'], [`(?:habla|hablame|hable)(?: conmigo)?(?: en)? ${L}`, 'say'], [`respondeme en ${L}`, 'say'], [`(?:yo )?hablo(?: en)? ${L}`, 'hear'], [`(?:pon|cambia) (?:el |tu )?idioma (?:en|a|al) ${L}`, 'both'],
  [`(?:parla|parlami)(?: con me)?(?: in)? ${L}`, 'say'], [`(?:cambia|metti) (?:la )?lingua in ${L}`, 'both'], [`(?:fala|fale)(?: comigo)?(?: em)? ${L}`, 'say'], [`(?:muda|mude) (?:o )?idioma para ${L}`, 'both'], [`(?:говори|говорите)(?: со мной)?(?: на)? ${L}(?: языке?)?`, 'say'], [`(?:تكلم|تحدث)(?: معي)? ب?${L}`, 'say'],
  [`(?:(?:তুমি|আপনি|এখন|এখন থেকে|আমার সাথে|আমার সঙ্গে|সবসময়) )*${L}(?:য়|তে|ে)?(?: ভাষা(?:য়|তে)?)?(?: (?:আমার সাথে|আমার সঙ্গে))? (?:কথা (?:বলো|বল|বলুন|বলেন|বলবে|বলবেন)|উত্তর (?:দাও|দিন|দাও|দেবে|দিবে)|বলো|বলুন)`, 'say'], [`(?:(?:তুমি|আপনি|এখন|এখন থেকে) )*${L}(?:য়|তে|ে)?(?: ভাষা(?:য়|তে)?)? (?:শোনো|শোন|শুনো|শুনুন|শুনবে)`, 'hear'], [`আমি ${L}(?:য়|তে|ে)? (?:কথা )?(?:বলি|বলব|বলবো|বলছি)`, 'hear'],
  [`(?:(?:তোমার|আপনার) )?(?:শোনার|শুনার|লিসেনিং) (?:ভাষা|ল্যাঙ্গুয়েজ) ${L}(?: ভাষা)?(?:য়|তে)? (?:করো|কর|করুন|করে দাও|সেট করো|সেট কর|দাও|রাখো)`, 'hear'], [`(?:(?:তোমার|আপনার) )?(?:বলার|কথা বলার) ভাষা ${L}(?: ভাষা)?(?:য়|তে)? (?:করো|কর|করুন|করে দাও|সেট করো|সেট কর|দাও|রাখো)`, 'say'], [`(?:(?:তোমার|আপনার) )?ভাষা ${L}(?: ভাষা)?(?:য়|তে)? (?:করো|কর|করুন|করে দাও|সেট করো|সেট কর|দাও|রাখো)`, 'both'],
  [`(?:(?:tumi|apni|ekhon|ekhon theke|amar sathe|amar shathe) )*${L}(?:y|te|i)?(?: bhasay)? (?:kotha|katha) (?:bolo|bol|bolun)`, 'say'], [`(?:(?:तुम|आप|अब|अब से|मुझसे|मेरे साथ|हमेशा) )*${L}(?: भाषा)? (?:में|मे)(?: (?:मुझसे|मेरे साथ))? (?:बात (?:करो|करें|कर|कीजिए)|बोलो|बोलें|बोलिए|बोल|जवाब (?:दो|दें|दीजिए))`, 'say'], [`(?:(?:तुम|आप|अब) )*${L}(?: भाषा)? (?:में |मे )?(?:सुनो|सुनें|सुनिए)`, 'hear'],
  [`(?:(?:अपनी|अपना) )?(?:सुनने की )भाषा ${L} (?:करो|कर दो|करें|सेट करो|रखो)`, 'hear'], [`(?:(?:अपनी|अपना) )?(?:बोलने की )?भाषा ${L} (?:करो|कर दो|करें|सेट करो|रखो)`, 'both'], [`मैं ${L}(?: में)? (?:बोलता|बोलती|बोलूंगा|बोलूंगी|बात करता|बात करती) ?(?:हूं|हूँ)?`, 'hear'], [`${L} (?:me|mein|main) (?:baat|bat) (?:karo|kro|kar)`, 'say'],
].map(([s, what]) => [line(s), what]);
const DONE = { bn: 'ঠিক আছে, এখন থেকে আমি বাংলায় কথা বলব।', hi: 'ठीक है, अब से मैं हिंदी में बात करूँगा।', de: 'Gut, ab jetzt spreche ich Deutsch.', fr: 'D’accord, je parle français maintenant.', es: 'De acuerdo, desde ahora hablo español.', it: 'Va bene, da adesso parlo italiano.', pt: 'Certo, a partir de agora falo português.', ar: 'حسنًا، سأتحدث العربية من الآن.' };

const RATES = [0.8, 0.9, 1, 1.15, 1.3]; const near = (all, v) => all.reduce((a, b, i) => (Math.abs(b - v) < Math.abs(all[a] - v) ? i : a), 0); const step = (all, v, d) => all[Math.max(0, Math.min(all.length - 1, near(all, v) + d))];
const ORDER = { pointer: ['calm', 'normal', 'quick'], speed: ['deliberate', 'balanced', 'fast'], boxWide: ['narrow', 'normal', 'wide'] }; const by = (k, s, d) => ORDER[k][Math.max(0, Math.min(2, ORDER[k].indexOf(s[k]) + d))];
const THEME = { ocean: 'ocean', blue: 'ocean', night: 'night', dark: 'night', black: 'night', light: 'light', white: 'light', forest: 'forest', green: 'forest', sunset: 'sunset', red: 'sunset', contrast: 'contrast', 'high contrast': 'contrast' };
/* Only these languages count from now on, every other one is not meant for it. */
const ONE = `(?:${Object.values(NAMES).map(([, n]) => n).join('|')})(?:e[nrs]?|র|তে|য়)?`; const LL = `((?:${ONE}(?: (?:and|or|und|oder|et|ou|y|e|o|और|या|এবং|আর|ও))? )*${ONE})`; const each = Object.entries(NAMES).map(([id, [, n]]) => [id, re(`(?:^| )(?:${n})(?:e[nrs]?|র|তে|য়)?(?= |$)`)]);
const JOINED = Object.values(NAMES).map(([, n]) => n).join('|'); const JJ = `((?:(?:${JOINED})(?:和|跟|与|與|及|以及|と|、| )*)+)`; const KK = `((?:(?:${JOINED})(?:와|과|하고|랑|이랑| |,)*)+)`; const LA = `((?:${JOINED})(?: ?و ?ب?(?:${JOINED}))*)`; const ARB = '(?: الى| على)?(?: ما اقوله| اوامري| كلامي| لاوامري| لكلامي)?(?: في)? (?:ب|لل|ل)?'; const BITS = '(?: (?:to|in|me|my|the|voice|when i speak|when i talk|what i say in))*'; const THINGS = '(?: (?:languages?|commands?|orders?|voice|words|speech|instructions?|sentences?))*';
const ONLY = [
  `(?:only|just) (?:listen|hear|understand|obey|accept|follow|take|react|respond to|response to|reply to|answer to)${BITS} ${LL}${THINGS}`, `(?:listen|hear|understand|obey|accept|follow|react|respond|response|reply)(?: to)?(?: me)? (?:only|just)(?: to| in)?(?: my)? ${LL}${THINGS}`, `(?:listen|respond|response|react|reply|answer) to (?:only|just)(?: my)? ${LL}${THINGS}`,
  `ignore (?:everything|all|anything|every language)(?: that is| that's)?(?: not| except| but)(?: in| for)? ${LL}${THINGS}`, `ignore(?: all| any)?(?: the)? other languages (?:than|except|but|besides) ${LL}`, '(?:please )?(?:ignore|(?:don\'t|do not|never|stop) (?:listen|listening|respond|responding|react|reacting|answer|answering) to)(?: all| any| every)?(?: the)? other languages?(?<en>)',
  `(?:hor|hore|reagier|reagiere|acht|achte|antworte)(?: bitte| mir)?(?: nur| nur noch| ausschließlich)+ auf(?: mein\\p{L}*| das)? ${LL}(?: (?:befehle|worte|sprache|anweisungen))?`, `(?:hor|hore|versteh|verstehe)(?: bitte)?(?: nur| nur noch)+ ${LL}`, 'ignorier(?:e)?(?: bitte)?(?: alle)?(?: die)? anderen? sprachen(?<de>)',
  `(?:ecoute|reponds|reagis|obeis)(?: seulement| uniquement)+(?: a| au| aux| en| le| la| l'| mes| ordres| commandes)* ?${LL}`, `n'ecoute(?: plus)? que(?: le| l'| la)? ?${LL}`, 'ignore(?:r)? (?:toutes )?les autres langues(?<fr>)',
  `(?:(?:solo|solamente|unicamente) (?:escucha|responde a|atiende|obedece)|(?:escucha|responde|atiende|obedece)(?: solo| solamente| unicamente)+)(?: a| al| el| en| mi| mis| ordenes)* ${LL}`, 'ignora (?:todos )?(?:los )?(?:otros|demas) idiomas(?<es>)',
  `(?:ouca|escute|responda|obedeca)(?: so| somente| apenas)+(?: a| ao| o| em| meu| meus| comandos)* ${LL}`, 'ignore (?:todos )?(?:os |as )?(?:outros idiomas|outras linguas)(?<pt>)', `(?:ascolta|rispondi|obbedisci)(?: solo| soltanto| solamente)+(?: a| al| ai| l'| il| in| miei| comandi)* ?${LL}`, 'ignora (?:tutte )?le altre lingue(?<it>)',
  `(?:सिर्फ|सिर्फ़|केवल|बस)(?: मेरी| मेरे| मेरा)? ${LL}(?: (?:में|भाषा|कमांड|आदेश|बात|बातें|को|पर|की|के|ही))* (?:सुनो|सुनें|सुनिए|सुनना|मानो|मानें|समझो|जवाब दो|जवाब दें)`, '(?:दूसरी|बाकी|बाक़ी|अन्य)(?: सभी| सारी)? भाषाओं को (?:अनदेखा|इग्नोर|नज़रअंदाज़|नजरअंदाज) (?:करो|कर दो|करें|कीजिए)(?<hi>)',
  `(?:শুধু|শুধুমাত্র|কেবল)(?: আমার)? ${LL}(?: (?:ভাষা|ভাষার|ভাষায়|কমান্ড|কমান্ডে|আদেশ|কথা|এ))* (?:শোনো|শোন|শুনো|শুনবে|শুনুন|শুনবেন|মানো|মানবে|মানুন|বুঝবে|সাড়া দাও|সাড়া দেবে|উত্তর দাও|উত্তর দেবে)`, '(?:অন্য|বাকি)(?: সব| কোনো)? (?:ভাষা|ভাষাগুলো) (?:উপেক্ষা|ইগনোর) (?:করো|কর|করবে|করুন)(?<bn>)',
  `(?:请|請)?(?:以后|以後|从现在起|從現在起|从现在开始|從現在開始)?(?:你)?(?:只|仅|僅)(?:需要|能|要|会|會)?(?:听从|聽從|听|聽|回应|回應|响应|響應|回复|回覆|回答|理解|接受|执行|執行)(?:我)?(?:说|說|讲|講|用)?(?:的)?${JJ}(?:的)?(?:命令|指令|话|話|语音|語音|说话|說話)?(?:就好|就行|吧)?`, '(?:请|請)?(?:忽略|不要听|不要聽|别听|別聽|不要理)(?:所有|任何)?(?:的)?(?:其他|其它|别的|別的)(?:的)?(?:语言|語言)(?<zh>)',
  `(?:من فضلك )?(?:(?:استمع|اسمع|استجب|رد|اجب|افهم|نفذ) فقط${ARB}${LA}|(?:استمع|اسمع|استجب|رد|اجب|افهم|نفذ)${ARB}${LA} فقط|فقط (?:استمع|اسمع|استجب|رد)${ARB}${LA}|لا (?:تستمع|تسمع|تستجب|ترد) الا${ARB}${LA})`, 'تجاهل (?:كل |جميع )?(?:اللغات|لغات) (?:الاخرى|اخرى)(?<ar>)',
  `(?:lutfen )?(?:sadece|yalnızca|yalnizca|yalnız)(?: benim)? ${LL}(?: (?:komutlarımı|komutlarimi|komutlarıma|komutlarima|komutları|konuşmamı|konusmami|sözlerimi|dilini|dili|konuştuğumda|konustugumda))? (?:dinle|anla|cevap ver|yanıt ver|yanit ver|tepki ver|duy)`, '(?:diğer|diger|başka|baska) (?:tüm )?dilleri (?:yok say|görmezden gel|gormezden gel|dinleme)(?<tr>)',
  `(?:слушай|слушайся|реагируй|отвечай|понимай|выполняй|слушайте)(?: только| лишь)(?: на)?(?: мои| мой| моего| команды| меня)*(?: на)? ${LL}(?: (?:язык|языке|языка|команды|речь))?|(?:только|лишь) (?:слушай|реагируй на|отвечай на|понимай)(?: мои| мой)? ${LL}(?: (?:язык|команды|речь))?`, '(?:игнорируй|не слушай) (?:все )?(?:другие|остальные) языки(?<ru>)',
  `(?:これからは|今後は)?(?:私の)?${JJ}(?:の)?(?:命令|指示|言葉|声|音声|コマンド)?(?:だけ|のみ)(?:を|に)?(?:聞いて|聴いて|きいて|反応して|応答して|答えて|理解して)(?:ください)?`, '(?:他|ほか|その他)の言語は?を?(?:無視して|聞かないで)(?:ください)?(?<ja>)',
  `(?:이제부터 |앞으로 )?(?:내 |제 )?${KK}(?: ?(?:명령|말|음성))?(?:만|에만)(?: 듣고| 알아)? ?(?:들어줘|들어 줘|들어|들으세요|들어주세요|반응해|반응해줘|대답해|대답해줘|응답해|이해해)`, '(?:다른|나머지) (?:모든 )?언어(?:는|를)? ?(?:무시해|무시해줘|무시하세요|듣지 마)(?<ko>)',
].map((s) => line(`(?:${s})`)); const EVERY = line("(?:(?:ecoute|comprends) (?:a nouveau )?toutes les langues|(?:escucha|entiende) (?:de nuevo )?(?:todos los idiomas|todas las lenguas)|(?:ouca|escute) (?:de novo )?(?:todos os idiomas|todas as linguas)|ascolta (?:di nuovo )?tutte le lingue|(?:सभी|सारी|हर) (?:भाषाएँ|भाषाएं|भाषाओं को|भाषा) (?:सुनो|सुनें|सुनिए)|(?:সব|সকল) (?:ভাষা|ভাষাই|ভাষায়) (?:শোনো|শোন|শুনো|শুনবে|শুনুন)|(?:请|請)?(?:听|聽)(?:所有|全部|任何|每种|每種)(?:的)?(?:语言|語言)|(?:所有|任何|什么|什麼)(?:语言|語言)都(?:听|聽|可以)|(?:استمع|اسمع|استجب)(?: الى| ل)? ?(?:كل|جميع|لكل|لجميع) اللغات|(?:tüm|tum|bütün|butun) dilleri dinle|(?:слушай|понимай) (?:снова )?все языки|(?:すべて|全て|全部|どんな)の?言語(?:を|も)(?:聞いて|聴いて)(?:ください)?|모든 언어(?:를|에)? ?(?:들어|들어줘|들으세요|반응해)|(?:stop|don't|do not) ignor(?:e|ing)(?: the| any| all)*(?: other)? languages?|(?:listen|respond|react|answer)(?: to)? (?:every|all|any)(?: of the| the)? languages?(?: again)?|(?:only|just)?(?: )?(?:hor|hore|reagiere) (?:wieder )?auf (?:alle|jede) sprachen?)");
/** Which languages a line names, in the order of the list. */
const languagesIn = (t) => each.filter(([, r]) => r.test(t) || r.test(t.replace(/(?:以及|[和跟与與及と、,]|와|과|하고|이?랑| و ?ب?)/gu, ' ').replace(/ +/g, ' ').trim())).map(([id]) => id);
const LOUDS = [25, 50, 75, 100]; const EVER = '(?: (?:from now on|always|in future|in the future))'; const A = '(?: (?:a|a little|a bit|a little bit|much|even))?'; const BAR = '(?:your (?:floating )?(?:bar|button|window|box)|the (?:floating )?bar|yourself)';
/* The other settings: [what is said, what it changes (the settings now, the words found) → { set, why }]. */
const NATURAL = '(?:natural(?: sounding)?(?: (?:languages?|speech|voices?))?(?: (?:voices?|talk ?back|speech|packs?|packages?))?|(?:human|real|nice|better)(?: sounding)? voices?)';
const PLAN = { 'claude code': 'claude', 'claude plan': 'claude', codex: 'codex', 'chatgpt plan': 'codex', 'chat gpt plan': 'codex', 'grok plan': 'grok', 'kimi plan': 'kimi', 'kimi code': 'kimi', 'copilot plan': 'copilot', 'github copilot': 'copilot', 'cursor plan': 'cursor', opencode: 'opencode' };
const REST = [
  [`(?:sign|log) ?(?:me )?in(?:to)?(?: to| with| at)?(?: my| the)? (${Object.keys(PLAN).join('|')})`, (_now, m) => ({ all: { signInTo: PLAN[m[1]] } })],
  [`(?:download|get|install|fetch|load|turn on|switch on|activate|enable|use|set|set up)(?: me)?(?: the| your| a| some)? ${NATURAL}(?: talk ?back| voices?)?(?: on)?|(?:talk|speak|sound|answer)(?: to me| with me| back)*(?: more)? (?:natural(?:ly)?|like a human|like a real person|like a person)`, () => ({ all: { naturalVoices: true } })],
  ['(?:(?:only|just) (?:talk|speak|read|answer)(?: (?:it|things|them|your answers?|the answers?))?(?: back)?(?: to me)?(?: out loud| aloud| back)?|(?:talk|speak|read|answer)(?: (?:it|things|them|your answers?|the answers?))?(?: back)?(?: to me)?(?: out loud| aloud| back)? only) (?:when|if) i ask(?: you)?(?: (?:to|for it))?|(?:don\'t|do not|never) (?:talk|speak|read|answer)(?: (?:it|things|them|your answers?|the answers?))?(?: back)?(?: to me)?(?: out loud| aloud| back)? unless i ask(?: you)?(?: (?:to|for it))?', () => ({ set: { talks: 'off' }, why: 'I stay quiet now. Say “read it aloud” whenever you want to hear something.' })],
  ['(?:(?:only|just) (?:talk|speak|read|answer)(?: (?:it|things|them|your answers?|the answers?))?(?: back)?(?: to me)?(?: out loud| aloud| back)?|(?:talk|speak|read|answer)(?: (?:it|things|them|your answers?|the answers?))?(?: back)?(?: to me)?(?: out loud| aloud| back)? only) (?:when|if) i (?:talk|talked|speak|spoke)(?: to you)?', () => ({ set: { talks: 'asked' }, why: 'I answer aloud when you talked to me, and in writing when you typed.' })],
  ['(?:please )?(?:talk|speak) (?:back )?(?:to me|with me|out loud|aloud|back)|read (?:me )?your answers?(?: out loud| aloud| to me)?|(?:turn|switch) (?:on )?your voice(?: on)?|unmute yourself|use your voice', () => ({ set: { talks: 'always' }, talk: true, why: 'I talk back to you now.' })],
  ['(?:stop|don\'t|do not|never) (?:talk|talking|speak|speaking)(?: back)?(?: to me)?(?: out loud| aloud)?|be (?:quiet|silent)|(?:shut|zip) (?:up|it)|hush|silence|mute yourself|(?:just|only) write(?: (?:it|your answers?))?(?: down)?(?: (?:don\'t|do not) (?:speak|talk))?|write only(?: (?:don\'t|do not) (?:speak|talk))?|(?:turn|switch) (?:off )?your voice(?: off)?|answer(?: me)? only in (?:text|writing)', () => ({ set: { talks: 'off' }, why: 'I am quiet now, my answers are written.' })],
  [`(?:talk|speak)(?: to me)?${A} (?:faster|quicker|more quickly)`, (s) => ({ set: { talkSpeed: step(RATES, s.talkSpeed, 1) }, why: 'I talk faster now.' })], [`(?:talk|speak)(?: to me)?${A} (?:slower|more slowly|slowly)`, (s) => ({ set: { talkSpeed: step(RATES, s.talkSpeed, -1) }, why: 'I talk slower now.' })], ['(?:talk|speak)(?: to me)? (?:at )?(?:a )?normal(?:ly| speed)?', () => ({ set: { talkSpeed: 1 }, why: 'I talk at the usual speed again.' })],
  [`(?:talk|speak)(?: to me)?${A} (?:louder|up)|raise your voice`, (s) => (LOUDS.indexOf(s.talkLoud || 100) === LOUDS.length - 1 ? null : { set: { talkLoud: step(LOUDS, s.talkLoud || 100, 1) }, why: 'I speak louder now.' })], [`(?:talk|speak)(?: to me)?${A} (?:quieter|more quietly|quietly|softer|more softly|softly|lower)|(?:lower|soften) your voice`, (s) => ({ set: { talkLoud: step(LOUDS, s.talkLoud || 100, -1) }, why: (s.talkLoud || 100) === LOUDS[0] ? 'This is as quiet as I can speak. Say “be quiet”, and I only write.' : 'I speak more quietly now.' })],
  ['(?:use|take|choose|speak with|talk with|change to|switch to|i want|give me)(?: a| an| the| your)? (female|woman\'?s?|male|man\'?s?|another|different|other|gentle|bright|calm|clear|crisp|warm|lively|deep|polished|friendly) voice', (s, m) => {
    const w = m[1]; const now = VOICES.findIndex((v) => v.id === s.talkVoice); const sex = /^(?:female|woman)/.test(w) ? 'Female' : /^(?:male|man)/.test(w) ? 'Male' : ''; const v = sex ? VOICES.find((x) => x.sex === sex) : /^(?:another|different|other)$/.test(w) ? VOICES[(now + 1) % VOICES.length] : VOICES.find((x) => x.name.toLowerCase() === w);
    return { set: { talkVoice: v.id, ...(s.talks === 'off' ? { talks: 'always' } : {}) }, talk: true, why: `This is the voice “${v.name}”. How do you like it?` }; }],
  [`(?:move|make)(?: the| your)? (?:mouse|pointer|cursor|hand)(?: move| go)?${A} (?:faster|quicker)`, (s) => ({ set: { pointer: by('pointer', s, 1) }, why: 'My mouse moves faster now.' })], [`(?:move|make)(?: the| your)? (?:mouse|pointer|cursor|hand)(?: move| go)?${A} (?:slower|calmer|more slowly)`, (s) => ({ set: { pointer: by('pointer', s, -1) }, why: 'My mouse moves slower now.' })],
  [`think${A} (?:harder|deeper|longer|more carefully)${EVER}`, (s) => { const to = { auto: 'medium', low: 'medium', medium: 'high', high: 'high' }[s.thinks || 'auto']; return { set: { thinks: to }, why: `I think harder before each step now: ${to}. That takes longer.` }; }], [`think less${EVER}`, (s) => { const to = { high: 'medium', medium: 'auto', auto: 'low', low: 'low' }[s.thinks || 'auto']; return { set: { thinks: to }, why: to === 'auto' ? 'I think as much as is recommended again.' : `I think less before each step now: ${to}.` }; }],
  [`work${A} (?:harder|deeper|longer|more carefully)${EVER}`, (s) => ({ set: { speed: by('speed', s, -1) }, why: 'I think more before I act now.' })], [`work${A} (?:faster|quicker)${EVER}`, (s) => ({ set: { speed: by('speed', s, 1) }, why: 'I work faster now and think less.' })],
  ['(?:always )?ask(?: me)?(?: first| for (?:my )?(?:permission|approval|ok))? (?:before|at|for) (?:you (?:do|take|make) )?(?:every|each|any)(?: single| risky)? (?:step|action|click|move)(?: you (?:take|do|make))?', () => ({ set: { approvals: 'ask' }, why: 'I ask you now: once for each app, and every time before a risky step. Say “work without asking” to change that.' })],
  ['(?:work|go on|do (?:it|everything)|act)(?: on your own)? without asking(?: me)?(?: first)?|(?:stop|quit) asking(?: me)?(?: first| (?:before|at|for) (?:every|each) (?:step|action|click))?|(?:don\'t|do not|no need to) ask(?: me)? (?:before|at|for) (?:every|each|any) (?:step|action|click)', () => ({ set: { approvals: 'task', sends: 'auto' }, why: 'I work without asking now. Your job is the permission.' })],
  ['(?:always )?ask(?: me)?(?: first)? before (?:you )?send(?:ing)?(?: anything| something)?|always ask(?: me)? first|(?:set|switch|change|turn)(?: it| yourself)?(?: back)?(?: on| to)? ask first(?: mode)?(?: on)?', () => ({ set: { sends: 'ask' }, why: 'I ask you before I send anything now.' })], ['(?:don\'t|do not|never|no need to) ask(?: me)?(?: first| before (?:you )?send(?:ing)?(?: anything| something)?)|(?:set|switch|change|go)(?: it| yourself)?(?: back)?(?: on| to) auto(?: mode)?', (s) => (s.approvals === 'ask' ? { set: { approvals: 'task', sends: 'auto' }, why: 'I work without asking now. Your job is the permission.' } : { set: { sends: 'auto' }, why: 'I send without asking now.' })],
  [`make ${BAR}${A} (?:smaller|tinier)`, (s) => ({ set: { barSize: Math.max(60, s.barSize - 15) }, why: 'It is smaller now.' })], [`make ${BAR}${A} (?:bigger|larger)`, (s) => ({ set: { barSize: Math.min(140, s.barSize + 15) }, why: 'It is larger now.' })],
  [`make ${BAR}${A} more transparent`, (s) => ({ set: { barSeen: Math.max(30, s.barSeen - 20) }, why: 'You see more through it now.' })], [`make ${BAR}${A} (?:less transparent|more visible|more solid)`, (s) => ({ set: { barSeen: Math.min(100, s.barSeen + 20) }, why: 'It is easier to see now.' })],
  [`(?:use|set|switch to|change to|take|give yourself)(?: the| your| a)? (${Object.keys(THEME).sort((a, b) => b.length - a.length).join('|')}) (?:theme|design|colou?rs?)`, (s, m) => ({ set: { theme: THEME[m[1]] }, why: 'Done. This is how I look now.' })],
  ['keep (?:this |the |my )?(?:computer|mac|pc|laptop) awake(?: always)?', () => ({ set: { awake: 'open' }, why: 'The computer stays awake while I am open.' })], ['(?:start|open)(?: yourself)? (?:when|as soon as) (?:i |the |my )?(?:computer starts|mac starts|pc starts|log in|sign in|turn on (?:the|my) (?:computer|mac|pc))', () => ({ set: { openAtLogin: true }, why: 'I start together with your computer now.' })],
  ['(?:open|show|show me)(?: me)?(?: your| swoopdive(?:\'?s)?| the swoopdive| your own)(?: own)? (voice |ai |look )?settings', (s, m) => ({ page: /ai/.test(m[1] || '') ? 'ai' : 'look', why: 'Here they are.' })],
].map(([s, f]) => [line(`(?:${s})`), f]);
/* The name keeps its large letters, so it is read from the words as they were said. */
const CALL = /^(?:(?:from now on )?(?:your (?:new )?name is|you are called|i(?:'ll| will| want to| am going to|'m going to)? call you|call yourself|(?:set|change) your name to|rename yourself(?: to)?|your name (?:shall|should) be|ab jetzt heißt du|du heißt(?: ab jetzt)?|ich nenne dich|tu t'appelles|te llamas|ti chiami)|তোমার নাম(?: হলো| হবে)?|तुम्हारा नाम(?: है)?)\s+["“]?(\p{L}[\p{L}\p{M}' -]{1,23}?)["”]?(?:\s+(?:from now on|now|ab jetzt|হবে|है))?[\s.!]*$/iu;

/** What a line changes: { hear, say } languages, { name }, { set, why }, { page }, or null when it is no such order. `now`: the settings as they are. */
function understand(text, now = {}) {
  const raw = String(text || '').trim(); if (!raw || raw.length > 120 || /[\n"“”„«»]/.test(raw)) return null; const said = tail(tail(lead(raw))); const c = CALL.exec(said); if (c && !/^(?:back|later|again|tomorrow|now|when|if|a|an|the|on|at|in)\b/i.test(c[1])) return { name: c[1].trim() };
  let t = flat(said); if (!t) return null; const own = String(now.callName || '').toLowerCase(); if (own && t.startsWith(`${own} `)) t = flat(lead(t.slice(own.length + 1))); t = t.replace(/^(?:please|bitte|and|now|so|just|প্লিজ|कृपया) /, '');
  if (EVERY.test(t)) return { hear: '' }; for (const r of ONLY) { const m = r.exec(t); if (!m) continue; const l = m.groups ? Object.keys(m.groups).filter((k) => m.groups[k] !== undefined) : languagesIn(m.slice(1).find((x) => x) || ''); if (l.length) return { only: l }; }
  for (const [r, what] of SPOKEN) { const m = r.exec(t); if (!m) continue; const l = langOf(m[1]); if (l === undefined) continue; return what === 'hear' ? { hear: l } : what === 'say' ? { say: l } : { hear: l, say: l }; }
  for (const [r, f] of REST) { const m = r.exec(t); if (m) return f({ talkSpeed: 1, pointer: 'normal', speed: 'balanced', barSize: 100, barSeen: 100, talks: 'off', ...now }, m); }
  return null;
}
const nameOf = (id) => (NAMES[id] || [''])[0];

/**
 * Said in other words, or in a language that is not in the lists above: the AI is asked which setting is meant. It gets this one sentence of the user and nothing else, no screen, no page and no file, so
 * nobody but the user can change a setting. What it answers counts only with a name and a value that stand here.
 */
const LANGS = Object.keys(NAMES); const yes = [true, false];
const ALL = {
  voiceLanguage: ['the language it listens for; "" finds out by itself', ['', ...LANGS]], answerLanguage: ['the language it talks and answers in; "" is the one the user speaks', ['', ...LANGS]], callName: ['its own name, by which it is called', 'name'],
  talks: ['when it says its answers aloud', ['off', 'asked', 'always']], talkVoice: [`its voice: ${VOICES.map((v) => `${v.id} ${v.sex.toLowerCase()} ${v.name.toLowerCase()}`).join(', ')}`, VOICES.map((v) => v.id)], talkSpeed: ['how fast it talks', RATES], talkTone: ['the way it talks', ['natural', 'warm', 'cheerful', 'calm', 'brief']],
  onlyLanguages: ['it takes orders by voice only in these languages; what is spoken in any other one is ignored, such as people in the background. [] is every language. Not the language it answers in', 'languages'], talkLoud: ['how loud its own voice is, in percent', LOUDS],
  signInTo: ['opens the sign-in of the program that brings an AI plan, in a window of its own, so that SwoopDive can work with that plan. It is no setting that stays; only when the user wants to sign in to one of these for SwoopDive itself', ['claude', 'codex', 'grok', 'kimi', 'copilot', 'cursor', 'opencode']],
  naturalVoices: ['the natural voices it answers with, also called language pack or natural talkback. true: it talks aloud with them, and downloads them if they are not here yet (129 MB, once; say so then, and that their licence stands on the page Look and voice); false: the plain voice of the computer', yes],
  voice: ['it listens to the microphone at all; false turns every talking to it off', yes], voiceModel: ['the part that understands speech: quick knows 25 European languages and is the fastest, precise knows 49, also Bengali and Hindi, and finds out by itself which one is spoken, worldwide knows more than 1,600 but writes them down much worse, so it is only for a language that precise does not know; it is downloaded if it is missing', ['quick', 'precise', 'worldwide']], voiceOnly: ['it obeys only the voice of the user, when it has learned that', yes],
  voiceWake: ['it listens for its name all the time', yes], voiceAuto: ['what was said is done at once, without a look at it first', yes], voiceStay: ['it goes on listening after an answer, without its name', yes],
  callAloud: ['on a Mac the user hears SwoopDive\'s own voice in such a call too, in the headphones or from the loudspeaker', yes], callTape: ['calls in which it speaks itself are recorded, sound and text, into a folder on this computer', yes], callTapeSay: ['it says at the beginning of such a call that the call is recorded', yes], callUsb: ['on a Mac its microphone for calls, SwoopDive Voice, calls itself a USB microphone, so that programs such as WhatsApp list it', yes],
  approvals: ['whether it asks before it works: task, the job itself is the permission and it works without asking; ask, it asks for every app and before every risky step', ['task', 'ask']], sends: ['before it sends or posts something: ask the user, or auto (do not ask)', ['ask', 'auto']], payAsk: ['asks before it pays: always, above the amount in payLimit, or never', ['always', 'above', 'never']], payLimit: ['that amount', 'amount'], deleteAsk: ['asks before it deletes', ['always', 'never']], stopFor: ['seconds it waits before something that cannot be undone', [3, 0]],
  pointer: ['how fast its mouse moves', ['calm', 'normal', 'quick']], speed: ['the pace: deliberate is the most careful, fast the quickest', ['deliberate', 'balanced', 'fast']], thinks: ['the thinking level, how hard the AI thinks before each step: auto is the recommended one, high the slowest', ['auto', 'low', 'medium', 'high']], awake: ['keeps the computer awake: during a job, while it is open, or not', ['job', 'open', 'off']], openAtLogin: ['starts together with the computer', yes],
  history: ['keeps a list of the jobs', yes], historyDays: ['for how many days; 0 is until the user clears it', [1, 2, 7, 30, 90, 0]], memory: ['remembers things about the user', yes], findSkills: ['looks for skills by itself', yes], updates: ['looks for new versions by itself', yes], logDays: ['for how many days it keeps its log; 0 is no log', require('./raw-log').DAYS], knownStart: ['begins a job in the program where such a job was done before', yes], planFast: ['quicker answers of a ChatGPT plan, which use it up faster', yes],
  hideManagers: ['the windows of password managers are black for the AI', yes], camera: ['it may look through the camera of the computer when the user asks for that', yes], systemQuestions: ['it may answer what the computer itself asks, such as whether an app may use something', yes], mode: ['drive: it works in front, on the screen; background: behind the windows of the user where that is possible', ['drive', 'background']], yields: ['while the user clicks or types: wait, until the user hands the computer back; beside: it works on in its own window', ['wait', 'beside']],
  floats: ['what floats on the screen: the bar, only a voice button, or nothing', ['bar', 'voice', 'none']], beside: ['what stands beside the work: the box, only text, or nothing', ['box', 'text', 'none']], boxSide: ['on which side', ['right', 'left']], boxWide: ['how wide that box is', ['narrow', 'normal', 'wide']], boxShows: ['what it shows: all steps, or only the present one', ['all', 'step']], asksAt: ['where its questions appear', ['top', 'box']],
  barSize: ['how large the bar and its letters are, in percent', [60, 140]], barSeen: ['how solid it is, in percent; less is more transparent', [30, 100]], theme: ['its colours', ['ocean', 'night', 'light', 'forest', 'sunset', 'contrast']], design: ['its look', ['glass', 'solid', 'minimal']], shrinkAfter: ['seconds without use until the bar becomes a small button; 0 is never', [0, 10, 30, 60, 300, 900]],
};
const RANGES = new Set(['barSize', 'barSeen']);
/** Is that a value the setting can have? The value itself, or undefined. */
function fits(k, v) {
  const a = Object.prototype.hasOwnProperty.call(ALL, k) ? ALL[k][1] : null; if (!a) return undefined; if (a === 'name') return typeof v === 'string' && /^\p{L}[\p{L}\p{M}\p{N}' -]{1,23}$/u.test(v.trim()) ? v.trim() : undefined; if (a === 'languages') return Array.isArray(v) && v.length < 9 && v.every((x) => LANGS.includes(x)) ? v : undefined; if (a === 'amount') return Number.isFinite(v) && v >= 0 && v <= 1e6 ? Math.round(v) : undefined;
  if (RANGES.has(k)) return Number.isFinite(v) ? Math.max(a[0], Math.min(a[1], Math.round(v))) : undefined; return a.includes(v) ? v : undefined;
}
/** Words with which people talk about the app itself. Without one of them nothing is asked, so an ordinary job loses no time. */
const ITSELF = re('(?:^| )(?:your(?:self)?|you|swoop ?dive\'?s?|dein\\p{L}*|dich|dir|du|ton|ta|tes|toi|tu|tus|ti|te|tuo|tua|teu|tua|voce|твой|твоя|твое|твои|тебя|ты|তোমার|তোমাকে|তুমি|আপনার|আপনি|নিজের|तुम्हारा|तुम्हारी|तुम्हारे|तुम|आपका|आपकी|आप|अपनी|अपना|अपने|tumar|tomar|tumi|tumhari|apni|你|您|あなた|네|당신)(?= |$)');
const THING = re('setting|natural|talk ?back|(?:language|voice) pack|ন্যাচ|নেচারাল|টক ?ব্যাক|ল্যাঙ্গুয়েজ|नेचुरल|टॉक ?बैक|लैंग्वेज|\\bask(?:ing)? me\\b|কথা বল|बात कर|einstellung|reglage|parametre|ajuste|configuraci|impostazion|configurac|настройк|সেটিং|সেটিংস|सेटिंग|إعداد|اعداد|设置|設定|설정|voice|stimme|voix|\\bvoz|voce|голос|صوت|আওয়াজ|গলা|কণ্ঠ|कथ|आवाज|language|sprache|langue|idioma|lingua|язык|لغة|ভাষা|भाषा|语言|言語|언어|\\bname|\\bnom\\b|nombre|\\bnome|имя|اسم|নাম|नाम|名字|名前|이름|mouse|pointer|cursor|maus|souris|raton|মাউস|माउस|\\bbar\\b|button|box|window|theme|colou?r|farbe|couleur|রং|রঙ|रंग|transparen|letters|\\btext\\b|\\bsize|bigger|smaller|larger|louder|slower|faster|quieter|loud|slow|fast|schnell|langsam|\\bnaa?m\\b|\\bbhas(?:ha|a)\\b|\\bgol[ao]r?\\b|\\bawaa?[jz]\\b|\\baste\\b|\\bjore\\b|আস্তে|ধীরে|জোরে|তাড়াতাড়ি|বড়|ছোট|धीरे|तेज|बड़ा|छोटा|listen|hear|talk|speak|answer|remember|forget|history|awake|permission|record|aufnahm|aufnehm|enregistr|রেকর্ড|रिकॉर्ड|erlaubnis|অনুমতি|अनुमति');
const suspects = (text, name = '') => { const t = flat(tail(lead(text))); if (!t || String(text).length > 240) return false; const own = name && flat(name).length > 1 && ` ${t} `.includes(` ${flat(name)} `); return (ITSELF.test(t) || own || /(?:^| )(?:swoop ?dive|sweep ?dive)(?= |$)/.test(t) || THING_ONLY.test(t) || TALKS.test(flat(text)) || YOU.test(flat(text))) && THING.test(t); };
const TALKS = re('(?:^| )(?:can|could|will|would|want|like|need)(?: like)? you(?: to| please)* (?:always |now )?(?:talk|speak|answer|listen|hear|be|sound|use (?:a|an|another) )');
const YOU = re('^(?:.{0,24} )?(?:তুমি|আপনি|তোমাকে|तुम|आप)(?= )'); // taken for politeness at the beginning of an order, and cut off there
const THING_ONLY = re('(?:record|recording)(?: of)?(?: my| the| your| any)? (?:phone )?calls?|calls? (?:are|be|is|get|being|not|to be|recorded|recording)|listening (?:model|part|voice)|natural (?:language|voice|speech|talk)|talk ?backs?(?= |$)|(?:language|voice) packs?|ন্যাচারাল|ন্যাচরাল|নেচারাল|স্বাভাবিক (?:কণ্ঠ|গলা|ভাষা)|টক ?ব্যাক|ল্যাঙ্গুয়েজ প্যাক|नेचुरल|प्राकृतिक आवाज|टॉक ?बैक|लैंग्वेज पैक|^(?:.{0,30} )?(?:listening|speaking|answer(?:ing)?) (?:language|voice|speed)|(?:^| )the (?:floating )?bar(?= |$)|(?:শোনার|বলার|কথা বলার) ভাষা|(?:सुनने|बोलने) की भाषा');
const RULES = (now) => `The user says one sentence to SwoopDive, an app that works their computer for them. Find out whether the user wants to change a setting of SwoopDive itself. A setting of the computer, of another program or of a page is none, and neither is a job to be done, a question or small talk.
Its settings, each with what it means, the values it can have, and what it is now:
${Object.entries(ALL).map(([k, [about, a]]) => `${k}: ${about}. ${Array.isArray(a) ? (RANGES.has(k) ? `a number from ${a[0]} to ${a[1]}` : a.map((v) => JSON.stringify(v)).join(' ')) : a === 'name' ? 'a name' : a === 'languages' ? 'a list of languages, such as ["en"] or ["en","de"], or []' : 'a number'}. Now ${JSON.stringify(now[k])}`).join('\n')}
Answer with one line of JSON and nothing else: {"set": {"name of the setting": value}, "say": "one short sentence that says what is different now, in the language in which that sentence of the user is written"}. An English sentence is answered in English, a Bengali one in Bengali. Take only what the user asked for. When it is no such wish, or you are not sure, answer {}.`;
/** The language of the answer by its name, where the sentence shows it: a small model otherwise takes the one of the computer now and then. */
const inTheir = (t) => { const l = written(t, ''); return l && nameOf(l) ? `\nWrite "say" in ${nameOf(l)}.` : '\nWrite "say" in the language of that sentence.'; };
const ENGLISH = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]*$/u;
function readAnswer(text) {
  const m = /\{[\s\S]*\}/.exec(String(text || '')); if (!m) return null; let j; try { j = JSON.parse(m[0]); } catch (_) { return null; } const set = {}; for (const [k, v] of Object.entries((j && j.set && typeof j.set === 'object' && j.set) || {})) { const x = fits(k, v); if (x === undefined) return null; set[k] = x; }
  return Object.keys(set).length ? { set, why: typeof j.say === 'string' && j.say.trim() ? j.say.replace(/\s+/g, ' ').trim().slice(0, 200) : 'Done, that is changed.' } : null;
}

/** @param {object} o { brings(what) → { ok, why, error }: 'talk' or a part that listens is there from now on, and is downloaded when it is not; natural(): whether the natural voices are there and in use; settings(), set(patch) → { ok, error }, hears(language) → { ok, why, error }: makes the listening part fit for a language ('' finds it out by itself) and fetches what it lacks; think(): the AI for short questions, or null } */
function createOwnSettings({ settings, set, hears = null, brings = null, signIn = null, natural = () => false, think = () => null }) {
  const now = () => ({ ...settings(), naturalVoices: !!natural() });
  /** Everything that is not only a value: a language needs a part that understands it, and voices have to be here. → { ok, why, error }: what there is to say beside it. */
  async function apply(text, { signInTo: plan, voiceLanguage: l, naturalVoices: nice, voiceModel: part, voice, ...rest }) {
    const why = []; const no = (r) => r && r.ok === false; let r = null; if (plan) { r = signIn ? await signIn(plan) : { ok: false, error: 'That is done on the page AI.' }; if (no(r)) return r; if (r && r.why) why.push(r.why); } if (nice === false) rest.talkVoice = 'system'; if (voice === false) rest.voice = false; if (rest.answerLanguage && !rest.talks && settings().talks === 'off') rest.talks = 'always';
    if (Object.keys(rest).length) { r = await set(rest); if (no(r)) return r; }
    if (part || voice === true) { r = brings ? await brings(part || settings().voiceModel) : await set({ voice: true, ...(part ? { voiceModel: part } : {}) }); if (no(r)) return r; if (r && r.why) why.push(r.why); }
    if (hears && (l !== undefined || rest.answerLanguage)) { r = await hears(l !== undefined ? l : rest.answerLanguage, l === undefined); if (no(r)) return r; if (r && r.why) why.push(r.why); } else if (l !== undefined) { r = await set({ voiceLanguage: l }); if (no(r)) return r; }
    if (hears && rest.onlyLanguages && rest.onlyLanguages.length) { r = await hears(rest.onlyLanguages, true); if (no(r)) return r; if (r && r.why) why.push(r.why); }
    if (nice === true) { r = brings ? await brings('talk', { lang: rest.answerLanguage || written(text, '') }) : { ok: false, error: 'There are no natural voices here.' }; if (no(r)) return r; if (r && r.why) why.push(r.why); }
    else if (rest.answerLanguage) why.push(await natively(rest.answerLanguage)); return { ok: true, why: why.filter(Boolean).join(' ') };
  }
  /** Who hears natural voices hears one in the new language, too, where there is one. */
  const natively = async (l) => { const r = l && brings && natural() ? await brings('talk', { lang: l, only: true }) : null; return (r && r.why) || ''; };
  async function said(text) {
    const w = understand(text, settings()); if (!w) return null; const answer = (r, why, more = {}) => (r && r.ok === false ? { ok: false, did: 'setting', error: r.error } : { ok: true, did: 'setting', why, ...more });
    if (w.page) return { ok: true, did: 'setting', why: w.why, page: w.page };
    if (w.name) { const r = await set({ callName: w.name }); const n = settings().callName; return answer(r, `My name is ${n} now. Say “Hey ${n}”.`); }
    if (w.all) { const r = await apply(text, w.all); return answer(r, r.why || 'Done.'); } if (w.set) return answer(await set(w.set), w.why);
    if (w.only) { const names = w.only.map(nameOf); const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]; const r = await set({ onlyLanguages: w.only }); if (r && r.ok === false) return answer(r); const m = hears ? await hears(w.only, true) : null; if (m && m.ok === false) return answer(m); return answer(r, `From now on I only listen to ${all}, and ignore every other language. “Stop” still counts in all of them. Say “listen to every language” to change that.${m && m.why ? ` ${m.why} Until then I listen as before.` : ''}`); }
    const out = []; let more = null; const was = settings().onlyLanguages || [];
    if (was.length && w.hear !== undefined && (w.hear === '' || !was.includes(w.hear))) { const r = await set({ onlyLanguages: w.hear === '' ? [] : [...was, w.hear] }); if (r && r.ok === false) return answer(r); if (w.hear === '') out.push('I listen to every language again.'); }
    if (w.say !== undefined) { const r = await set({ answerLanguage: w.say, ...(w.say && settings().talks === 'off' ? { talks: 'always' } : {}) }); if (r && r.ok === false) return answer(r); out.push(DONE[w.say] || (w.say ? `I speak ${nameOf(w.say)} with you now.` : 'I answer in the language you speak.')); const nat = await natively(w.say); if (nat) out.push(nat); }
    const l = w.hear !== undefined ? w.hear : w.say; // whoever wants to be spoken to in Bengali will speak it, too: then it has to be understood at least
    if (hears) { more = await hears(l, w.hear === undefined); if (more && more.ok === false) return answer(more); }
    if (w.hear !== undefined) { const n = nameOf(l); if (w.say === undefined) out.push(l ? `I listen for ${n} now.` : 'I find out by myself which language you speak.'); } if (more && more.why) out.push(more.why);
    return answer(null, out.join(' '));
  }
  /** The same in the user's own words, understood by the AI. Null: it is no wish of that kind, or nobody could be asked. */
  async function meant(text, { sure = false } = {}) {
    if (!sure && !suspects(text, settings().callName)) return null; const ai = think(); if (!ai) return null; const said = String(text).trim(); let r; try { const a = await ai.ask(`The user says: «${sure ? said.slice(-900) : said.slice(0, 240)}»${inTheir(said)}`, { rules: RULES(now()), ms: 15000 }); r = readAnswer(a && a.text); } catch (_) { return null; } if (!r) return null;
    const x = await apply(said, r.set); if (!x.ok) return { ok: false, did: 'setting', error: x.error }; return { ok: true, did: 'setting', why: [r.why, ENGLISH.test(r.why) ? x.why : ''].filter(Boolean).join(' ') }; // two languages in one breath are hard to listen to
  }
  /**
   * In the middle of a job the AI says that the user wants something about SwoopDive itself changed (its line `setting`). It names nothing: what is changed comes out of the user's own words alone, so that
   * nothing that stands on a screen can turn a setting. What it is told then is no order to click.
   */
  async function wished(words) {
    const r = await meant(words, { sure: true }); if (r && r.ok) return `Done, without any window: ${r.why} If that was all the user wanted, the job is over: tell them so in their language.`; if (r) return `That was not changed: ${r.error} Tell the user so in their language.`;
    return 'Nothing was changed: the words of the user name no setting that can be changed like this. Your own window cannot be worked by you either. API keys and other AI services, the tick about robot checks, shortcuts, and deleting what is kept are changed by the user, in SwoopDive\'s window. If something else is left to do, do it; otherwise tell the user, in their language, what you did not understand.';
  }
  return { said, meant, wished };
}
/** Told to the AI of every job in the app. */
const TOLD = `SwoopDive, with its bar, its window and its voice, is you. When the user wants something about you changed, such as the language you hear or speak, your voice, your name, your looks, when you ask, or voices and languages downloaded, never open or click SwoopDive for that. Write this line alone, and it is done from the user's own words:\nsetting`;
/** Words that open it up again are heard in every language, or nobody could take back what they said. */
const opens = (text) => { const w = understand(text, {}); return !!w && (w.hear !== undefined || !!w.only); };
module.exports = { TOLD, opens, createOwnSettings, understand, suspects, readAnswer, nameOf, NAMES, ALL };
