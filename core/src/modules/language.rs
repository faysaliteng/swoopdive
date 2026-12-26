//! Which language a short text is in: for the voice that reads it and for the button that answers a question. By its letters first, then by the small words of the language.
//! A guess, made on this computer; nobody is asked. No dependencies.
use crate::js::*;
use std::collections::HashSet;
use std::sync::LazyLock;

const COMMON: &[(&str, &str)] = &[
    ("en", "the and is are was were to of in on for with it you your not this that has have done open now shall should want send buy my"),
    ("de", "der die das und ist sind war ein eine einen zu von mit auf für nicht ich du dein deine wurde fertig im den dem soll sie es dir ihnen abschicken kaufen"),
    ("fr", "le la les et est sont un une des du de pour avec pas je tu vous votre dans sur fait ouvert au ce dois faut il envoyer acheter que"),
    ("es", "el la los las y es son un una de del para con no que en tu su está hecho listo se al lo debo quieres envíe compre"),
    ("pt", "o a os as e é são um uma de do da para com não que em seu sua está feito no na devo quer envie compre você"),
    ("it", "il la lo gli le e è sono un una di del della per con non che in tuo sua fatto nel si devo vuoi invii compri sto"),
    ("nl", "de het een en is zijn van voor met niet ik je jouw op in dat deze klaar zal wil versturen kopen"),
    ("pl", "i jest są nie na w z do to się jak twój gotowe że o dla czy mam wysłać kupić"),
    ("tr", "ve bir bu için ile değil var yok açık tamam çok ne sen mi mı mu göndereyim alayım"),
    ("id", "yang dan di ke dari untuk dengan ini itu tidak sudah akan saya anda kamu apakah kirim beli bisa pada ada adalah belum atau aku mau siap sekarang nanti pesan"),
    ("vi", "và là của có không được cho tôi bạn đã với này một để các trong gửi ngay thì nhé rồi mua bây giờ"),
    ("sw", "na ya wa ni kwa hii katika si la za je nitume ninunue unataka sasa tayari hiyo ujumbe nimeandika barua"),
    ("fil", "ang ng sa na at mga ay ko mo ito hindi ba para naman po ipadala bilhin ngayon handa"),
    ("sv", "och är det en ett jag du ska vill som på med för inte har att den av till kan så skicka köpa nu klart"),
    ("da", "og er det en et jeg du skal vil som på med for ikke har at den af til kan så sende købe nu mig dig klar"),
    ("no", "og er det en et jeg du skal vil som på med for ikke har at den av til kan så sende kjøpe nå meg deg klar"),
    ("fi", "ja on ei se että hän minä sinä mutta tämä onko olen olet nyt sen joka lähetänkö ostanko lähettää ostaa valmis"),
    ("cs", "je se na to že a v s z do jsem jsi mám ne si pro ale jak už teď odeslat koupit poslat hotovo"),
    ("ro", "și este nu la de pe cu în să un o pentru că mai sunt ești acum trimit cumpăr vrei gata"),
    ("hu", "és az egy nem hogy van ez azt meg de már most küldjem elküldjem vegyem megvegyem el is kész"),
];
static SETS: LazyLock<Vec<(&str, HashSet<&str>)>> = LazyLock::new(|| COMMON.iter().map(|(l, w)| (*l, w.split(' ').collect())).collect());

regexes! {
    SHORTER = r"(?<!\p{L})(?:shorter|shorten|more concise|kürzer|kürze|kürzen|(?:plus|más|mais|più|mai|més) (?:court|cort|breve?|curt|concis)\p{L}*|raccourci\p{L}*|acort\p{L}*|acorci\p{L}*|abrevi\p{L}*|encurt\p{L}*|accorci\p{L}*|korter|inkorten|kortare|korta ner|kortere|forkort\p{L}*|lyhyemp\p{L}*|lyhenn\p{L}*|krótsz\p{L}*|skróć|kratší\p{L}*|zkrať|skráť|rövidebb\p{L}*|rövidíts\p{L}*|scurteaz\p{L}*|короче|покороче|сократи\p{L}*|коротш\p{L}*|скороти\p{L}*|по-крат\p{L}*|kraće|krać\p{L}*|συντομ\p{L}*|daha kısa|kısalt\p{L}*|lebih pendek|lebih singkat|persingkat|ngắn (?:hơn|lại|gọn)|rút ngắn)(?!\p{L})|छोटा कर|छोटी कर|और छोट|संक्षिप्त|ছোট কর|আরও ছোট|আরো ছোট|সংক্ষিপ্ত|সংক্ষেপ|குறுக்|சுருக்|مختصر|أقصر|اقصر|اختصر|کوتاه\u200c?تر|مختصر کر|קצר יותר|יותר קצר|תקצר|לקצר|短一点|短一點|短点|短些|更短|缩短|縮短|精简|精簡|簡短|简短|短く|もっと短|短め|짧게|더 짧|줄여|สั้นลง|สั้นกว่า|สั้นๆ", "iu";
}

fn letters() -> [(&'static Re, &'static [&'static str]); 11] {
    [
        (re!(r"[łąęśżźć]", "i"), &["pl"]),
        (re!(r"[řěů]", "i"), &["cs"]),
        (re!(r"[őű]", "i"), &["hu"]),
        (re!(r"[șțţ]", "i"), &["ro"]),
        (re!(r"[ığş]", ""), &["tr"]),
        (re!(r"[¿¡ñ]", "i"), &["es"]),
        (re!(r"[ãõ]", "i"), &["pt"]),
        (re!(r"ß", ""), &["de"]),
        (re!(r"[øæ]", "i"), &["da", "no"]),
        (re!(r"å", "i"), &["sv", "da", "no"]),
        (re!(r"[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹơưđ]", "i"), &["vi", "vi", "vi"]),
    ]
}
/// By its letters: a sixth of the text in one script tells
fn by_script(t: &str) -> Option<&'static str> {
    if t.is_ascii() {
        return None;
    }
    let sixth = s::len(t) as f64 / 6.0;
    let much = |r: &Re| r.all(t).len() as f64 > sixth;
    for (r, l) in [
        (re!(r"\p{Script=Tamil}", "gu"), "ta"),
        (re!(r"\p{Script=Telugu}", "gu"), "te"),
        (re!(r"\p{Script=Kannada}", "gu"), "kn"),
        (re!(r"\p{Script=Malayalam}", "gu"), "ml"),
        (re!(r"\p{Script=Gujarati}", "gu"), "gu"),
        (re!(r"\p{Script=Gurmukhi}", "gu"), "pa"),
        (re!(r"\p{Script=Hebrew}", "gu"), "he"),
        (re!(r"\p{Script=Bengali}", "gu"), "bn"),
        (re!(r"\p{Script=Devanagari}", "gu"), "hi"),
        (re!(r"\p{Script=Hangul}", "gu"), "ko"),
        (re!(r"\p{Script=Greek}", "gu"), "el"),
        (re!(r"\p{Script=Thai}", "gu"), "th"),
    ] {
        if much(r) {
            return Some(l);
        }
    }
    if much(re!(r"[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]", "gu")) {
        return Some(if re!(r"[\p{Script=Hiragana}\p{Script=Katakana}]", "u").test(t) { "ja" } else { "zh" });
    }
    // Languages that share their letters: a few of them stand only in one.
    if much(re!(r"\p{Script=Cyrillic}", "gu")) {
        return Some(if re!(r"[їєґ]|(?<!\p{L})(?:його|чи|що|це|зараз|надіслати|відправити)(?!\p{L})", "iu").test(t) || (re!(r"і", "i").test(t) && !re!(r"[ыэъў]", "i").test(t)) { "uk" } else { "ru" });
    }
    if much(re!(r"\p{Script=Arabic}", "gu")) {
        return Some(if re!(r"[ٹڈڑںےہھ]").test(t) {
            "ur"
        } else if re!(r"[پچژگکی]|(?<!\p{L})(?:بخرم|بفرستم|است|آن)(?!\p{L})", "u").test(t) {
            "fa"
        } else {
            "ar"
        });
    }
    None
}
/// Short texts are a guess: `other` wins a tie.
pub fn lang_of(text: &str, other: &str) -> String {
    let t = s::nfc(text);
    if let Some(l) = by_script(&t) {
        return l.into();
    }
    let low = s::lower(&t);
    let words = re!(r"\p{L}+", "gu").all(&low);
    let more: Vec<&str> = letters().into_iter().filter(|(r, _)| r.test(&t)).flat_map(|(_, l)| l.iter().copied()).collect();
    let (mut best, mut most) = (other, 0);
    for l in std::iter::once(other).chain(SETS.iter().map(|x| x.0)) {
        let n = SETS.iter().find(|x| x.0 == l).map_or(0, |(_, set)| words.iter().filter(|w| set.contains(**w)).count()) + more.iter().filter(|x| **x == l).count();
        if n > most {
            (most, best) = (n, l);
        }
    }
    best.into()
}

pub fn exports() -> Value {
    obj! {
        "langOf" => func!(|a| {
            let other = a[1].un("en");
            let l = lang_of(&a[0].text(), &other.string());
            Ok(if *l == *other.string() { other } else { l.into() })
        }),
        "wantsShorter" => func!(|a| Ok(SHORTER.test(&a[0].text()).into())),
    }
}
