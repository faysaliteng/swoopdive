//! How much is to be paid, as it stands on the screen: on the button itself, or behind a word such as "Total". Read by this computer, not by the AI, for the sign
//! before paying and for the setting "Ask me before paying". What is not clear is no amount: then the user is asked.
use crate::js::*;

pub const L: &str = "\\p{L}\\p{M}";
pub const SIGN: &str = "(?:US|CA|AU|NZ|HK|SG|C|A|R|NT)?\\$|[€£¥₹৳₽₺₴₩₪₫฿₱₦₨﷼]";
pub const CODE: &str = "(?:USD|EUR|GBP|CHF|INR|BDT|JPY|CNY|RMB|AUD|CAD|NZD|SGD|HKD|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|RUB|UAH|BRL|MXN|ARS|CLP|COP|ZAR|AED|SAR|EGP|QAR|KWD|ILS|KRW|IDR|MYR|THB|PHP|VND|PKR|LKR|NPR|NGN|KES)";
pub const NAME: &str = "(?:Tk\\.?|Rs\\.?|kr\\.?|zł|Kč|Ft|lei|лв\\.?|руб\\.?|р\\.|грн\\.?|TL|euros?|dollars?|pounds?|rupees?|taka|тг|元|円|圆|圓|원|टका|रुपये|रुपए|रु\\.?|টাকা|د\\.إ|ر\\.س|ريال|درهم|جنيه|تومان|ریال)";
pub const MONEY: &str = "(?:(?:US|CA|AU|NZ|HK|SG|C|A|R|NT)?\\$|[€£¥₹৳₽₺₴₩₪₫฿₱₦₨﷼]|(?<![\\p{L}\\p{M}])(?:USD|EUR|GBP|CHF|INR|BDT|JPY|CNY|RMB|AUD|CAD|NZD|SGD|HKD|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|RUB|UAH|BRL|MXN|ARS|CLP|COP|ZAR|AED|SAR|EGP|QAR|KWD|ILS|KRW|IDR|MYR|THB|PHP|VND|PKR|LKR|NPR|NGN|KES)(?![\\p{L}\\p{M}])|(?<![\\p{L}\\p{M}])(?:Tk\\.?|Rs\\.?|kr\\.?|zł|Kč|Ft|lei|лв\\.?|руб\\.?|р\\.|грн\\.?|TL|euros?|dollars?|pounds?|rupees?|taka|тг|元|円|圆|圓|원|टका|रुपये|रुपए|रु\\.?|টাকা|د\\.إ|ر\\.س|ريال|درهم|جنيه|تومان|ریال)(?![\\p{L}\\p{M}]))";
pub const NUMBER: &str = "\\d{1,3}(?:[ .,'’\\u00a0\\u202f]\\d{2,3})+(?:[.,]\\d{1,2})?(?!\\d)|\\d+(?:[.,]\\d{1,2})?(?!\\d)";
pub const COINS: &[(&str, &str)] = &[("€", "EUR"), ("£", "GBP"), ("₹", "INR"), ("৳", "BDT"), ("₽", "RUB"), ("₺", "TRY"), ("₴", "UAH"), ("₩", "KRW")]; // an object: js::pick(COINS, key)

regexes! {
    PRICE = r"((?:(?:US|CA|AU|NZ|HK|SG|C|A|R|NT)?\$|[€£¥₹৳₽₺₴₩₪₫฿₱₦₨﷼]|(?<![\p{L}\p{M}])(?:USD|EUR|GBP|CHF|INR|BDT|JPY|CNY|RMB|AUD|CAD|NZD|SGD|HKD|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|RUB|UAH|BRL|MXN|ARS|CLP|COP|ZAR|AED|SAR|EGP|QAR|KWD|ILS|KRW|IDR|MYR|THB|PHP|VND|PKR|LKR|NPR|NGN|KES)(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])(?:Tk\.?|Rs\.?|kr\.?|zł|Kč|Ft|lei|лв\.?|руб\.?|р\.|грн\.?|TL|euros?|dollars?|pounds?|rupees?|taka|тг|元|円|圆|圓|원|टका|रुपये|रुपए|रु\.?|টাকা|د\.إ|ر\.س|ريال|درهم|جنيه|تومان|ریال)(?![\p{L}\p{M}])))\s?(\d{1,3}(?:[ .,'’\u00a0\u202f]\d{2,3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d))|(?<![\d.,])(\d{1,3}(?:[ .,'’\u00a0\u202f]\d{2,3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d))(?:,-|\.-)?\s?((?:(?:US|CA|AU|NZ|HK|SG|C|A|R|NT)?\$|[€£¥₹৳₽₺₴₩₪₫฿₱₦₨﷼]|(?<![\p{L}\p{M}])(?:USD|EUR|GBP|CHF|INR|BDT|JPY|CNY|RMB|AUD|CAD|NZD|SGD|HKD|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|RUB|UAH|BRL|MXN|ARS|CLP|COP|ZAR|AED|SAR|EGP|QAR|KWD|ILS|KRW|IDR|MYR|THB|PHP|VND|PKR|LKR|NPR|NGN|KES)(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])(?:Tk\.?|Rs\.?|kr\.?|zł|Kč|Ft|lei|лв\.?|руб\.?|р\.|грн\.?|TL|euros?|dollars?|pounds?|rupees?|taka|тг|元|円|圆|圓|원|टका|रुपये|रुपए|रु\.?|টাকা|د\.إ|ر\.س|ريال|درهم|جنيه|تومان|ریال)(?![\p{L}\p{M}])))", "giu";
    DIGITS = r"[\p{Nd}]", "gu";
    PART = r"(?<![\p{L}\p{M}])(?:sub ?-?totals?|^items?|items? total|shipping|delivery|tax(?:es)?|vat|discount|savings?|saved?|you save|was|before|zwischensumme|warenwert|versand(?:kosten)?|lieferung|mwst\.?|steuern?|rabatt|ersparnis|gespart|sous-total|livraison|tva|remise|économi[es]\p{L}*|subtotale?|envío|iva|descuento|ahorr\p{L}*|spedizione|sconto|frete|desconto|subtotaal|verzend\p{L}*|btw|korting|suma częściowa|dostawa|rabat|промежуточный итог|доставка|скидка|ндс|проміжний підсумок|знижка|ara toplam|kargo|kdv|indirim|points?)(?![\p{L}\p{M}])|उप-?योग|उपयोग|शिपिंग|डिलीवरी|छूट|बचत|উপমোট|সাবটোটাল|ডেলিভারি|ছাড়|সাশ্রয়|小计|小計|运费|運費|优惠|折扣|税|送料|割引|배송|할인|소계|المجموع الفرعي|الشحن|التوصيل|خصم|ضريبة", "iu";
    DUE = r"(?<![\p{L}\p{M}])(?:grand total|order total|total due|amount due|due (?:today|now)|total to pay|(?:amount )?to pay|total (?:amount|price|cost)|you(?:[’']ll)? pay|pay(?:ment)? (?:amount|total)|gesamt(?:betrag|summe|preis)|zu zahlen(?:der betrag)?|zahlbetrag|rechnungsbetrag|endbetrag|summe inkl\.?.*|total ttc|montant total|(?:total |montant )?[àa] (?:payer|régler)|(?:importe |monto )?total a pagar|importe total|totale (?:ordine|da pagare|complessivo)|importo totale|(?:valor )?total a pagar|valor total|total(?:e)? do pedido|total del pedido|te betalen|totaalbedrag|do zapłaty|razem do zapłaty|łącznie|(?:итого |всего )?к оплате|сумма заказа|до сплати|сума замовлення|ödenecek(?: tutar)?|genel toplam|toplam tutar)(?![\p{L}\p{M}])|कुल (?:राशि|भुगतान|मूल्य)|देय राशि|সর্বমোট|মোট (?:পরিশোধ|মূল্য|টাকা)|应付|應付|实付|實付|订单总额|訂單總額|合计金额|お支払い(?:金額|合計)|ご請求(?:額|金額)|결제 ?금액|총 ?결제|المبلغ (?:الإجمالي|المستحق)|الإجمالي (?:الكلي|المستحق)", "iu";
    TOTAL = r"(?<![\p{L}\p{M}])(?:total|totals|gesamt|summe|totale|totaal|suma|razem|итого|всего|разом|усього|всього|toplam|tutar|sum|totalt|summa|yhteensä|celkem|összesen)(?![\p{L}\p{M}])|कुल|योग|মোট|总计|總計|合计|合計|总额|總額|합계|총액|الإجمالي|المجموع|جمع کل", "iu";
    WITHIN = r"(?:税込(?:み)?|含税|含稅|稅込|부가세 포함|(?:tax(?:es)?|vat|gst|shipping|delivery) included|(?:mwst\.?|steuern?) enthalten|(?:iva|envío|frete|spedizione) inclu[ist]\p{L}*|tva incluse|livraison incluse|btw inbegrepen|kdv dahil)", "giu";
    INCL = r"[(\s,]+(?:incl\p{L}*|inkl\p{L}*|einschl\p{L}*|y compris|with|mit|avec|con|com|met|z|включая|вкл\p{L}*|с учетом|в т\. ?ч)\.?(?=\s).*$", "iu";
}

/// A sum of money as it stands there
#[derive(Clone)]
pub struct Price {
    pub value: f64,
    pub currency: String,
    pub text: String,
}
impl From<Price> for Value {
    fn from(p: Price) -> Value {
        obj! { "value" => p.value, "currency" => p.currency, "text" => p.text }
    }
}
fn ascii(t: &str) -> String {
    let is = |k: u32| char::from_u32(k).is_some_and(|c| re!(r"\p{Nd}", "u").test(c.encode_utf8(&mut [0; 4])));
    let t = re!(r"[\u200e\u200f\u202a-\u202e\u2066-\u2069]", "g").replace(&s::nfkc(t), "").replace('\u{66b}', ".").replace('\u{66c}', ",");
    if t.is_ascii() {
        return t;
    }
    DIGITS
        .replace_with(&t, |m| {
            let c = m.s(0);
            if c <= "9" {
                return c.into();
            }
            let (mut k, mut n) = (c.chars().next().map_or(0, u32::from), 0);
            while n < 9 && is(k - 1) {
                k -= 1;
                n += 1;
            }
            n.to_string()
        })
        .into()
}
/// "1.234,50", "1,234.50", "1 234,50", "1,29,999": what number is meant. The last sign with one or two digits behind it is the decimal one.
fn to_number(t: &str) -> f64 {
    let s = re!(r"[\s'’\u00a0\u202f]", "g").replace(t, "");
    let Some(m) = re!(r"^(.*?)(?:[.,](\d{1,2}))?$").exec(&s) else { return f64::NAN };
    let whole = m.s(1).replace(['.', ','], "");
    if !whole.is_empty() && whole.bytes().all(|b| b.is_ascii_digit()) { num::parse(&format!("{whole}.{}", m.get(2).unwrap_or("0"))) } else { f64::NAN }
}
pub fn prices_in(text: &str) -> Vec<Price> {
    let mut out = vec![];
    for m in PRICE.iter(&ascii(text)) {
        let c = s::trim(m.get(1).or(m.get(4)).unwrap_or(""));
        let value = to_number(m.get(2).or(m.get(3)).unwrap_or(""));
        if value.is_finite() {
            out.push(Price { value, currency: pick(COINS, c).unwrap_or(c.strip_suffix('.').unwrap_or(c)).into(), text: s::trim(&re!(r"\s+", "g").replace(m.s(0), " ")).into() });
        }
    }
    out
}

/// "Total incl. VAT", "Gesamt inkl. MwSt.": what is in it does not make it a part.
fn core(t: &str) -> String {
    let s = WITHIN.replace(t, " ");
    if let Some(m) = INCL.exec(&s).filter(|m| m.index16() > 3) {
        let before = &s[..m.start()];
        let (own, all) = (prices_in(before), prices_in(&s));
        if !own.is_empty() || all.len() < 2 {
            return format!("{before} {}", if own.is_empty() { all.into_iter().map(|p| p.text).collect::<Vec<_>>().join(" ") } else { String::new() });
        }
    }
    s.into()
}
fn same(a: &Price, b: &Price) -> bool {
    (a.value - b.value).abs() < 0.005
}
fn one(l: &[Price]) -> Option<&Price> {
    l.first().filter(|f| l.iter().all(|p| same(p, f)))
}
fn rank(t: &str) -> usize {
    match DUE.test(t) {
        true => 2,
        false if PART.test(t) => 0,
        false => TOTAL.test(t) as usize,
    }
}

struct Line {
    t: String,
    c: Option<(f64, f64)>,
    p: Vec<Price>,
}
/// `snap`: what the front window shows (ax-snapshot.js); `label`: the button that is about to be pressed. None: it cannot be told.
pub fn amount_of(snap: &Value, label: &str) -> Option<Price> {
    let own = prices_in(label);
    let on_it = one(&own);
    if !own.is_empty() && on_it.is_none() {
        return None;
    }
    let mut all: Vec<Line> = vec![];
    for e in snap.get("elements").iter().into_iter().chain(snap.get("away").iter()) {
        if !e.truthy() || e.get("secure").truthy() || e.get("card").truthy() || re!(r"field|text area|button|link|window|web area").test(&e.get("kind").text()) {
            continue;
        }
        let (label, value) = (e.get("label"), e.get("value"));
        let t = if value.truthy() && value != label { format!("{} {}", label.text(), value.string()) } else { label.or(value).text().to_string() };
        let t = re!(r"\s+", "g").replace(&t, " ");
        let t = s::trim(&t);
        if t.is_empty() || s::len(t) >= 200 {
            continue;
        }
        let t = s::trim(&core(t)).to_string();
        let c = e.get("center");
        all.push(Line { p: prices_in(&t), t, c: c.truthy().then(|| (c.get("x").num(), c.get("y").num())) });
    }
    let mut found: [Vec<Price>; 3] = Default::default();
    for (i, e) in all.iter().enumerate() {
        let k = rank(&e.t);
        if k == 0 {
            continue;
        }
        if !e.p.is_empty() {
            match one(&e.p) {
                Some(p) => found[k].push(p.clone()),
                None => found[k].extend(e.p.iter().cloned()),
            }
            continue;
        }
        if s::len(&e.t) > 60 {
            continue;
        }
        // Beside it in the same row, or right below it; without places, the next words.
        let x = match e.c {
            None => all.get(i + 1).filter(|x| !x.p.is_empty()),
            Some((ex, ey)) => {
                let placed = || all.iter().filter(|x| !x.p.is_empty()).filter_map(|x| Some((x, x.c?)));
                let mut near: Vec<_> = placed().filter(|(x, c)| (c.1 - ey).abs() <= 14.0 && c.0 > ex && rank(&x.t) == 0).collect();
                num::sort(&mut near, |a, b| b.1.0 - a.1.0);
                let mut under: Vec<_> = placed().filter(|(x, c)| c.1 > ey && c.1 - ey < 44.0 && (c.0 - ex).abs() < 120.0 && !PART.test(&x.t)).collect();
                num::sort(&mut under, |a, b| a.1.1 - b.1.1);
                near.first().or(under.first()).map(|x| x.0)
            }
        };
        found[k].extend(x.and_then(|x| x.p.last()).cloned());
    }
    let listed = if found[2].is_empty() { &found[1] } else { &found[2] };
    match on_it {
        Some(p) => (listed.is_empty() || listed.iter().any(|x| same(x, p))).then(|| p.clone()),
        None => one(listed).cloned(),
    }
}

pub fn exports() -> Value {
    obj! {
        "amountOf" => func!(|a| Ok(amount_of(&a[0], &a[1].text()).map_or(Null, Value::from))),
        "pricesIn" => func!(|a| Ok(prices_in(&a[0].text()).into())),
    }
}
