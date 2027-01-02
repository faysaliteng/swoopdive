/**
 * Reads what is to be seen on a web page and tells it as JSON: one function, for Android's WebView and for the iPhone's WKWebView. How it is called and what the answer means: phones/README.md, part 1.
 *
 * The page may lie. So nothing here uses a function of the page: every one comes from a clean window (`W`), is called with .call, and every list and every object is made there. That is why
 * there is no for…of, no .push, no .map and no /regex/ in this file. Everything from the page is words, never an order; passwords, cards and PINs never come out.
 */
function swoopPage(ask) {
  'use strict';
  const T = (t) => t.raw[0]; // the text between the backquotes as it stands, without asking String
  const own = ask.world === 'own'; let W = null; let sure = true;

  // --- A clean window

  const TYPES = ['Node', 'CharacterData', 'Text', 'Element', 'ShadowRoot', 'Document', 'DocumentFragment', 'HTMLElement', 'HTMLSlotElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'HTMLOptionElement', 'HTMLLabelElement', 'HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement', 'NodeList', 'HTMLCollection', 'DOMRectReadOnly', 'DOMRectList', 'CSSStyleDeclaration', 'Range', 'Selection', 'VisualViewport', 'EventTarget', 'Event', 'Function', 'RegExp', 'String', 'WeakSet'];
  const TOOLS = ['Object', 'Function', 'RegExp', 'JSON', 'Math', 'Date', 'Array', 'String', 'Set', 'Map', 'WeakSet', 'getComputedStyle', 'getSelection'];
  /** All that is used of a window, taken while it is there: from a window that is gone Chromium gives nothing more, but what was taken goes on working. */
  function pack(w) {
    const k = w.Object.create(null); k.of = w.Object.create(null); k.window = w.Object.create(null); for (let i = 0; i < TOOLS.length; i++) k[TOOLS[i]] = w[TOOLS[i]]; for (let i = 0; i < TYPES.length; i++) { const c = w[TYPES[i]]; if (c) k.of[TYPES[i]] = c.prototype; }
    const own1 = ['visualViewport', 'innerWidth', 'innerHeight']; for (let i = 0; i < 3; i++) { const d = w.Object.getOwnPropertyDescriptor(w, own1[i]); k.window[own1[i]] = d && d.get; } return k;
  }
  /** On the iPhone this script has a world of its own. On Android a fresh, empty frame is put into the page for a moment. */
  function clean() {
    if (own) return pack(window);
    const root = document.documentElement; let f = null; let w = null; if (!root) return null;
    try {
      let n = 0; const old = {}; while (window[n]) { old[n] = window[n]; n++; }
      f = document.createElementNS('http://www.w3.org/1999/xhtml', 'iframe'); f.setAttribute('hidden', ''); f.setAttribute('width', '0'); f.setAttribute('height', '0'); f.setAttribute('aria-hidden', 'true'); root.appendChild(f);
      for (let i = 0; window[i] && !w; i++) { let known = false; for (let k = 0; k < n; k++) if (old[k] === window[i]) known = true; if (!known) w = window[i]; } // not f.contentWindow: that one the page can replace, this one it cannot
      if (w && !(w.Object && w.Function && w.RegExp && w.JSON && w.Element && w.Object !== window.Object)) w = null; if (w) w = pack(w);
    } catch { w = null; }
    try { if (f) f.remove(); } catch { /* it stays, and is hidden */ }
    return w;
  }
  W = clean(); if (!W) { W = pack(window); sure = false; }

  const O = W.Object; const S = W.String.prototype; const gopd = O.getOwnPropertyDescriptor; const shows = W.Function.prototype.toString; const M = W.Math;
  const obj = () => O.create(null); const arr = () => new W.Array(); const push = (a, x) => { a[a.length] = x; };
  const made = O.create(null); const rx = (t, flags) => { const k = `${flags || ''}/${t}`; const r = made[k] || (made[k] = new W.RegExp(t, flags || '')); r.lastIndex = 0; return r; }; const rep = (s, r, to) => S.replace.call(s, r, to); const low = (s) => S.toLowerCase.call(s); const cutTo = (s, a, b) => S.slice.call(s, a, b); const at = (s, what) => S.indexOf.call(s, what);
  const is = (r, s) => { r.lastIndex = 0; return r.test(s); };
  const now = W.Date.now; const born = now.call(W.Date); let began = born;
  const none = () => undefined;
  const get = (type, name) => { const p = W.of[type]; const d = p && gopd(p, name); return (d && d.get) || none; };
  const fn = (type, name) => { const p = W.of[type]; return (p && typeof p[name] === 'function' && p[name]) || none; };

  // --- Has the page put its own functions in place of the browser's?

  const changed = arr();
  /** A function of the browser says of itself that it is one, and says its name. */
  function native(f, name) { if (typeof f !== 'function') return false; try { return is(rx(`^\\s*(?:async )?function\\s*(?:get |set )?${rep(name, rx('[$]', 'g'), '\\$')}\\s*\\(\\)\\s*\\{\\s*\\[native code\\]\\s*\\}\\s*$`), shows.call(f)); } catch { return false; } }
  const WATCHED = ['Node firstChild', 'Node nextSibling', 'Node parentNode', 'Node textContent', 'Node appendChild', 'Node contains', 'Element getBoundingClientRect', 'Element getClientRects', 'Element getAttribute', 'Element shadowRoot', 'Element matches', 'Element querySelectorAll', 'Element innerHTML', 'Element scrollTop', 'HTMLElement innerText', 'HTMLElement offsetWidth', 'HTMLElement offsetHeight',
    'Document createElement', 'Document createElementNS', 'Document elementFromPoint', 'Document elementsFromPoint', 'Document querySelectorAll', 'Document createRange', 'Document title', 'Document activeElement', 'ShadowRoot elementFromPoint', 'HTMLInputElement value', 'HTMLInputElement type', 'HTMLInputElement checked', 'HTMLTextAreaElement value', 'HTMLSelectElement value',
    'HTMLIFrameElement contentDocument', 'HTMLIFrameElement contentWindow', 'CSSStyleDeclaration getPropertyValue', 'Range getClientRects', 'Range getBoundingClientRect', 'DOMRectReadOnly left', 'DOMRectReadOnly top', 'CharacterData data', 'Function toString', 'RegExp exec', 'RegExp test', 'String replace', 'String toLowerCase'];
  const ALONE = [['JSON', 'stringify'], ['JSON', 'parse'], ['Object', 'getOwnPropertyDescriptor'], ['Object', 'defineProperty'], [null, 'getComputedStyle']];
  function watch() {
    for (let i = 0; i < WATCHED.length; i++) {
      const gap = at(WATCHED[i], ' '); const type = cutTo(WATCHED[i], 0, gap); const name = cutTo(WATCHED[i], gap + 1); const c = W.of[type] && gopd(W.of[type], name); if (!c) continue;
      let ok = native(c.get || c.value, name); if (!ok && !own) { sure = false; } // even the fresh window is not clean
      if (!own) { ok = false; try { const d = gopd(window[type].prototype, name); ok = !!d && native(d.get || d.value, name); } catch { ok = false; } }
      if (!ok) push(changed, `${type}.${name}`);
    }
    if (own) return;
    for (let i = 0; i < ALONE.length; i++) { let f = null; try { f = (ALONE[i][0] ? window[ALONE[i][0]] : window)[ALONE[i][1]]; } catch { f = null; } if (!native(f, ALONE[i][1])) push(changed, ALONE[i][0] ? `${ALONE[i][0]}.${ALONE[i][1]}` : ALONE[i][1]); }
  }

  // --- What is asked of a page

  const firstChild = get('Node', 'firstChild'); const nextSibling = get('Node', 'nextSibling'); const parentNode = get('Node', 'parentNode'); const nodeType = get('Node', 'nodeType'); const textContent = get('Node', 'textContent'); const rootOf = fn('Node', 'getRootNode'); const ownerDocument = get('Node', 'ownerDocument'); const data = get('CharacterData', 'data');
  const localName = get('Element', 'localName'); const space = get('Element', 'namespaceURI'); const shadowRoot = get('Element', 'shadowRoot'); const slotOf = get('Element', 'assignedSlot'); const textSlot = get('Text', 'assignedSlot'); const hostOf = get('ShadowRoot', 'host'); const assigned = fn('HTMLSlotElement', 'assignedNodes');
  const rectOf = fn('Element', 'getBoundingClientRect'); const rectsOf = fn('Element', 'getClientRects'); const attribute = fn('Element', 'getAttribute'); const hasAttribute = fn('Element', 'hasAttribute'); const matches = fn('Element', 'matches'); const first = fn('Element', 'querySelector'); const allIn = fn('Element', 'querySelectorAll');
  const scrollLeft = get('Element', 'scrollLeft'); const scrollTop = get('Element', 'scrollTop'); const scrollWidth = get('Element', 'scrollWidth'); const scrollHeight = get('Element', 'scrollHeight'); const clientWidth = get('Element', 'clientWidth'); const clientHeight = get('Element', 'clientHeight'); const clientLeft = get('Element', 'clientLeft'); const clientTop = get('Element', 'clientTop');
  const offsetWidth = get('HTMLElement', 'offsetWidth'); const editable = get('HTMLElement', 'isContentEditable'); const innerText = get('HTMLElement', 'innerText');
  const left = get('DOMRectReadOnly', 'left'); const top = get('DOMRectReadOnly', 'top'); const right = get('DOMRectReadOnly', 'right'); const bottom = get('DOMRectReadOnly', 'bottom'); const rectCount = get('DOMRectList', 'length'); const listCount = get('NodeList', 'length'); const optionCount = get('HTMLCollection', 'length'); const styleOf = W.getComputedStyle; const cssOf = fn('CSSStyleDeclaration', 'getPropertyValue');
  const docAll = fn('Document', 'querySelectorAll'); const partAll = fn('DocumentFragment', 'querySelectorAll'); const docId = fn('Document', 'getElementById'); const partId = fn('DocumentFragment', 'getElementById'); const docHit = fn('Document', 'elementFromPoint'); const partHit = fn('ShadowRoot', 'elementFromPoint'); const docHits = fn('Document', 'elementsFromPoint'); const docActive = get('Document', 'activeElement'); const partActive = get('ShadowRoot', 'activeElement'); const rootElement = get('Document', 'documentElement'); const bodyOf = get('Document', 'body'); const scroller = get('Document', 'scrollingElement'); const createRange = fn('Document', 'createRange'); const docURL = get('Document', 'URL'); const docTitle = get('Document', 'title'); const ready = get('Document', 'readyState');
  const setStart = fn('Range', 'setStart'); const setEnd = fn('Range', 'setEnd'); const rangeRects = fn('Range', 'getClientRects'); const rangeRect = fn('Range', 'getBoundingClientRect');
  const inputType = get('HTMLInputElement', 'type'); const inputValue = get('HTMLInputElement', 'value'); const areaValue = get('HTMLTextAreaElement', 'value'); const ticked = get('HTMLInputElement', 'checked'); const half = get('HTMLInputElement', 'indeterminate'); const inputLabels = get('HTMLInputElement', 'labels'); const areaLabels = get('HTMLTextAreaElement', 'labels'); const pickLabels = get('HTMLSelectElement', 'labels');
  const options = get('HTMLSelectElement', 'options'); const optionText = get('HTMLOptionElement', 'text'); const optionOn = get('HTMLOptionElement', 'selected'); const controlOf = get('HTMLLabelElement', 'control'); const frameDoc = get('HTMLIFrameElement', 'contentDocument'); const oldFrameDoc = get('HTMLFrameElement', 'contentDocument'); const objectDoc = get('HTMLObjectElement', 'contentDocument'); const frameSrc = get('HTMLIFrameElement', 'src');
  const html = 'http://www.w3.org/1999/xhtml';

  const tagOf = (el) => (space.call(el) === html ? localName.call(el) : `:${localName.call(el)}`);
  const attr = (el, name) => { const v = attribute.call(el, name); return typeof v === 'string' ? v : ''; };
  const style = (el, pseudo) => styleOf.call(window, el, pseudo || null);
  const css = (cs, name) => cssOf.call(cs, name) || '';
  const num = (s) => { const x = +rep(s || '', rx('[^0-9.eE+-]', 'g'), ''); return x === x ? x : 0; };
  const list = (r, count) => { const a = arr(); const n = r ? count.call(r) : 0; for (let i = 0; i < n; i++) push(a, r[i]); return a; };
  const within = (root, what) => list((nodeType.call(root) === 9 ? docAll : partAll).call(root, what), listCount);

  // --- Words

  const INK = rx(T`[^\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad\u034f\u061c\u180e\u115f\u1160\u3164\uffa0\u2800]`); const NOT = rx(T`[\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad\u034f\u061c\u180e\u115f\u1160\u3164\uffa0\u0000-\u0008\u000e-\u001f\u007f-\u009f\ufff0-\uffff]`, 'g'); const FAR = rx(T`[\u{e0000}-\u{e0fff}\u{f0000}-\u{10ffff}\ue000-\uf8ff]`, 'gu'); const JOINS = rx(T`(\ufe0f\u200d|[\u200c\u200d\ufe00-\ufe0f])[\u200c\u200d\ufe00-\ufe0f]*`, 'g'); const LONE = rx(T`(^|[\s])[\u200c\u200d]+|[\u200c\u200d]+(?=[\s]|$)`, 'g');
  const TURNS = rx(T`[\u202d\u202e]`); const RTL = rx(T`[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]`); const WHITE = rx(T`\s+`, 'g'); const ENDS = rx(T`^\s+|\s+$`, 'g');
  /** Signs that nobody can see can carry a message for a machine, so they go. What joins the letters of a word in Persian or Hindi, and an emoji, stays. */
  const plain = (s) => rep(rep(rep(rep(s, NOT, ''), FAR, ''), JOINS, '$1'), LONE, '$1');
  const line = (s) => rep(rep(plain(s), WHITE, ' '), ENDS, '');
  const letters = (s) => rep(low(s), rx(T`[^\p{L}\p{N}]+`, 'gu'), ' ');
  /** At most so long, at the end of a word, and never through the middle of a sign. */
  function short(s, most) { if (s.length <= most) return s; let n = most; while (n > most - 40 && s[n] !== ' ') n--; if (s[n] !== ' ') n = most; const c = S.charCodeAt.call(s, n - 1); if (c >= 0xd800 && c < 0xdc00) n--; return cutTo(s, 0, n); }

  const AD = rx(T`^(?:(?:sponsored|ads?|advertisements?|advertising|promoted|sponsored (?:results?|posts?|links?|products?|by .{1,40})|promoted (?:by .{1,40}|results?|posts?)|paid (?:partnership|promotion|results?)|anzeige|werbung|gesponsert(?:e .{1,20})?|bezahlte (?:anzeige|werbung|partnerschaft)|annonce|sponsoris[ée]e?s?|publicit[ée]s?|contenu sponsoris[ée]|patrocinad[oa]s?|anuncio|publicidad|publicidade|sponsorizzat[oia]|annuncio|pubblicità|gesponsord|advertenties?|sponsorowan[eay]|reklam[ay]?|материалы партнёров|реклама|спонсируется|sponsrad|annons|sponseret|sponset|annonse|sponsoroitu|mainos|sponzorov[aá]n[oéý]|sponzorované|szponzorált|hirdetés(?:ek)?|sponsorizat|publicitate|χορηγούμενο|χορηγούμενη|διαφήμιση|διαφημίσεις|sponsorlu|reklamlar|iklan|bersponsor|disponsori|penajaan|được tài trợ|quảng cáo|โฆษณา|ได้รับการสนับสนุน|ממומן|מודעה|פרסומת|إعلان(?:ات)?|ممو[ّ]?ل(?:ة)?|مُموَّل|دعاية|آگهی|تبلیغات|विज्ञापन|प्रायोजित|বিজ্ঞাপন|স্পনসর(?:ড| করা)?|広告|スポンサー|プロモーション|광고|스폰서|广告|廣告|赞助|贊助|推广|推廣))(?:\s*[·•:|ⓘ].{0,60})?\s*$`, 'i');
  const AD_PARTS = 'ins.adsbygoogle,[data-text-ad],[data-ad-slot],[data-ad-client],[data-ad-unit],[data-google-query-id],[id^="google_ads"],[id^="div-gpt-ad"],[id^="taboola-"],.OUTBRAIN,amp-ad,[data-sponsored="true"],[data-is-sponsored="true"],[data-component-type="sp-sponsored-result"]';
  const AD_HOST = rx(T`(?:^|\.)(?:doubleclick|googlesyndication|googleadservices|2mdn|adnxs|amazon-adsystem|taboola|outbrain|criteo|rubiconproject|pubmatic|openx|adform|smartadserver|teads|casalemedia|3lift|adsrvr|adition|yieldlab|moatads|media\.net)(?:\.|$)`, 'i');
  const ROBOT = rx(T`(?:re|h|fun)captcha|captcha|challenges\.cloudflare|cf-turnstile|arkoselabs|geetest|px-cloud|datadome|i.?m not a robot|not a robot|kein roboter|pas un robot|no soy un robot|non sono un robot|не робот|ボットではありません|রোবট নই`, 'i');
  const PAY = rx(T`(?<!\p{L})(?:pay(?:ment)?(?! attention)|pay now|place (?:your |my )?order|submit order|complete (?:purchase|order|payment)|confirm (?:and|&) pay|bezahl\p{L}*|zahl(?:en|ung)\p{L}*|(?:kosten|zahlungs)pflichtig\p{L}*|payer|paiement|passer (?:la )?commande|valider (?:la |ma )?commande|pagar|pago|realizar (?:el )?pedido|finalizar (?:la )?compra|pagamento|finalizar pedido|paga(?:re)?|effettua ordine|betal(?:en|ing)|afrekenen|zapłać|płatność|zamawiam|оплат\p{L}*|оформить заказ|оплатить|支付|付款|提交订单|結帳|结账|支払\p{L}*|注文を確定|결제\p{L}*|주문하기|ادفع|الدفع|إتمام الطلب|پرداخت|תשלום|לתשלום|भुगतान|পেমেন্ট|পরিশোধ|ödeme\p{L}*|öde|siparişi (?:ver|tamamla)|thanh toán|đặt hàng|bayar|pembayaran|ชำระเงิน|สั่งซื้อ|betala|betal|til betaling|maksa|πληρωμή|zaplatit|fizetés|plată|plătește)(?!\p{L})`, 'iu');
  const SUM = rx(T`(?:[€$£¥₹৳₽₩₺₫฿₪₴₦₱]|(?<!\p{L})(?:EUR|USD|GBP|CHF|JPY|INR|BDT|RUB|TRY|PLN|SEK|NOK|DKK|CZK|HUF|RON|BRL|MXN|CAD|AUD|AED|SAR|Rs|Tk|zł|kr|Kč|Ft|lei|R\$))\.?\s?\p{N}|\p{N}\s?(?:[€$£¥₹৳₽₩₺₫฿₪₴₦₱円元원]|(?:EUR|USD|GBP|CHF|zł|kr|Kč|Ft|lei|руб|TL)(?!\p{L}))`, 'iu');

  // --- Fields whose words never come out

  const CARD = rx(T`(?<!\p{L})(?:card ?(?:number|no|num|code|security)|credit ?card|debit ?card|cc-?(?:number|num|no|exp|csc|cvc|cvv)|cardnumber|cvc2?|cvv2?|csc|security ?code|mm ?/ ?yy(?:yy)?|mm ?/ ?jj|kartennummer|karten-?nr|kreditkarte\p{L}*|prüfnummer|prüfziffer|kartenprüf\p{L}*|num[ée]ro de (?:la )?carte|carte bancaire|cryptogramme|n[úu]mero (?:de (?:la )?tarjeta|do cart[ãa]o)|tarjeta de (?:cr[ée]dito|d[ée]bito)|c[óo]digo de seguridad|c[óo]digo de segurança|numero (?:della )?carta|codice di sicurezza|kaartnummer|numer karty|номер карты|код безопасности|kart numarası|卡号|信用卡号|安全码|カード番号|セキュリティコード|카드 ?번호|رقم البطاقة|رمز الأمان|מספר כרטיס|شماره کارت|कार्ड (?:नंबर|संख्या)|কার্ড নম্বর|số thẻ|nomor kartu|หมายเลขบัตร)(?!\p{L})`, 'iu');
  const UNTIL = rx(T`(?<!\p{L})(?:expir\p{L}*(?: ?date)?|exp ?(?:date|month|year|mm|yy)?|valid (?:until|thru|to)|gültig bis|ablaufdatum|verfallsdatum|date d.expiration|expire fin|fecha de (?:caducidad|vencimiento)|caducidad|validade|data di scadenza|scadenza|vervaldatum|data ważności|срок действия|son kullanma(?: tarihi)?|有效期|有効期限|유효 ?기간|تاريخ الانتهاء|تاریخ انقضا)(?!\p{L})`, 'iu'); // a passport has such a date too, so this one counts only beside a card number
  const PIN = rx(T`(?<!\p{L})(?:pin|pin ?code|m?tan|otp|one.?time.?(?:code|pass(?:word|code)?|pin)|passcode|verification ?code|security ?pin|auth(?:entication|enticator)? ?code|2fa(?: ?code)?|mfa ?code|sms.?code|login ?code|confirmation ?code|einmal(?:code|passwort)|bestätigungscode|sicherheitscode|code (?:de v[ée]rification|de confirmation|secret|pin|sms)|c[óo]digo (?:de verificaci[óo]n|de verificação|pin|sms)|codice (?:di verifica|pin|sms)|verificatiecode|pincode|kod (?:pin|sms|weryfikacyjny)|пин(?:-?код)?|код (?:из смс|подтверждения)|doğrulama kodu|验证码|驗證碼|動態密碼|認証コード|暗証番号|인증 ?번호|رمز (?:التحقق|التأكيد)|קוד אימות|کد تأیید|ओटीपी|सत्यापन कोड|ওটিপি|যাচাইকরণ কোড|পিন|mã xác (?:minh|nhận)|kode verifikasi|รหัส ?otp)(?!\p{L})`, 'iu');
  const PASS = rx(T`(?:pass(?:word|wd|wort|phrase|ord)|(?<!\p{L})(?:pwd|passw|pswd|kennwort|mot de passe|mdp|contrase[ñn]a|clave(?: de acceso)?|senha|palavra-passe|parola(?: d.ordine)?|wachtwoord|hasło|haslo|heslo|jelszó|parolă|lösenord|adgangskode|salasana|şifre|sifre|пароль|парола|κωδικός|密码|密碼|パスワード|비밀 ?번호|암호|كلمة (?:المرور|السر)|סיסמ[אה]|رمز عبور|گذرواژه|पासवर्ड|কূটশব্দ|পাসওয়ার্ড|mật khẩu|kata sandi|รหัสผ่าน)(?!\p{L}))`, 'iu');
  const NO_SECRET = rx(T`(?<!\p{L})(?:search|suche|such\p{L}*|find|filter|email|e-mail|mail|user ?name|benutzername|gift ?card|geschenkkarte|post ?card|library card|postal|zip|plz|postleitzahl|forgot|vergessen|sub(?:ject)?|betreff|message|nachricht|comment|title|titel)(?!\p{L})`, 'iu');
  const split = (s) => rep(rep(rep(s, rx(T`([\p{Ll}\d])(\p{Lu})`, 'gu'), '$1 $2'), rx(T`[_\[\].:/-]+`, 'g'), ' '), WHITE, ' ');
  function luhn(d) { let sum = 0; let twice = false; for (let i = d.length - 1; i >= 0; i--) { let x = +d[i]; if (twice) { x *= 2; if (x > 9) x -= 9; } sum += x; twice = !twice; } return d.length >= 13 && d.length <= 19 && sum % 10 === 0 && !is(rx('^(.)\\1+$'), d); }
  const digits = (s) => rep(s, rx(T`[\s\u00a0-]`, 'g'), '');
  const fieldValue = (el, tag) => (tag === 'input' ? inputValue.call(el) : tag === 'textarea' ? areaValue.call(el) : tag === 'select' ? '' : innerText.call(el)) || '';
  /** A field that was for a password once stays one. Kept beside the page's own things, in this world only, and without a word in it. */
  const KEPT = '__swoopKept'; const kept = (() => { let k = null; try { const d = gopd(window, KEPT); k = d && d.value; if (k && typeof fn('WeakSet', 'has').call(k, O.create(null)) !== 'boolean') k = null; } catch { k = null; } if (!k) { k = new W.WeakSet(); try { O.defineProperty(window, KEPT, { __proto__: null, value: k, enumerable: false, configurable: true, writable: true }); } catch { /* then only its name speaks for it */ } } return k; })();
  const keptHas = fn('WeakSet', 'has'); const keptAdd = fn('WeakSet', 'add'); const known = new W.Map();
  function secret(el, tag) {
    if (known.has(el)) return known.get(el); const v = secretNew(el, tag); known.set(el, v); if (v === 'password') keptAdd.call(kept, el); return v;
  }
  function secretNew(el, tag) {
    const type = tag === 'input' ? low(inputType.call(el) || '') : ''; if (type === 'password') { const a = `${split(attr(el, 'name'))} ${split(attr(el, 'id'))} ${attr(el, 'autocomplete')} ${attr(el, 'placeholder')} ${attr(el, 'aria-label')}`; return is(rx(T`cc-|cvc|cvv|csc`, 'i'), a) ? 'card' : 'password'; }
    if (tag === 'input' && !is(rx('^(?:text|tel|number|search|url|email|month|date|)$'), type)) return '';
    const auto = low(attr(el, 'autocomplete')); if (is(rx(T`(?:^|\s)cc-(?:number|csc|exp|exp-month|exp-year)(?:\s|$)`), auto)) return 'card'; if (is(rx(T`(?:^|\s)(?:current|new)-password(?:\s|$)`), auto)) return 'password'; if (is(rx(T`(?:^|\s)one-time-code(?:\s|$)`), auto)) return 'pin';
    if (keptHas.call(kept, el)) return 'password';
    const hides = css(style(el), '-webkit-text-security'); if (hides && hides !== 'none') return 'password';
    if (tag !== 'select') { const d = digits(short(fieldValue(el, tag), 40)); if (is(rx('^\\d{13,19}$'), d) && luhn(d)) return 'card'; }
    const words = `${split(attr(el, 'name'))} | ${split(attr(el, 'id'))} | ${attr(el, 'aria-label')} | ${attr(el, 'placeholder')} | ${attr(el, 'title')}`; const label = labelText(el, tag);
    const both = `${words} | ${label}`; if (both.length > 1200) return '';
    if (is(CARD, both) && !is(NO_SECRET, label || words)) return 'card'; if (is(UNTIL, both) && nearCard(el)) return 'card';
    if (tag === 'select') return '';
    if (is(PASS, both) && !is(NO_SECRET, label || words)) return 'password'; if (is(PIN, both) && !is(NO_SECRET, label || words) && !(is(rx('pin ?code', 'i'), both) && inAddress(el))) return 'pin';
    if (tag === 'input' && attr(el, 'maxlength') === '1') { let n = 0; let p = el; for (let i = 0; i < 4 && p && n < 4; i++) { p = parentNode.call(p); if (p && nodeType.call(p) === 1) n = listCount.call(allIn.call(p, 'input[maxlength="1"]')); } if (n >= 4 && n <= 10) return 'pin'; }
    return '';
  }
  const around = (el) => { let p = el; for (let i = 0; i < 12 && p; i++) { const q = parentNode.call(p); if (!q || nodeType.call(q) !== 1 || localName.call(q) === 'body') break; p = q; if (localName.call(p) === 'form') break; } return p; };
  function nearCard(el) { const f = around(el); const l = f && localName.call(f) === 'form' ? list(allIn.call(f, 'input,iframe'), listCount) : within(rootOf.call(el), 'input,iframe'); for (let i = 0; i < l.length && i < 60; i++) { if (l[i] === el) continue; const a = `${split(attr(l[i], 'name'))} | ${split(attr(l[i], 'id'))} | ${attr(l[i], 'aria-label')} | ${attr(l[i], 'placeholder')} | ${attr(l[i], 'title')}`; if (is(rx('(?:^|\\s)cc-(?:number|csc)'), low(attr(l[i], 'autocomplete'))) || is(CARD, a) || is(CARD, labelText(l[i], tagOf(l[i])))) return true; } return false; }
  const inAddress = (el) => low(attr(el, 'autocomplete')) === 'postal-code' || !!first.call(around(el), '[autocomplete*="address"],[autocomplete="postal-code"],[name*="city" i],[id*="city" i],[name*="address" i],[id*="address" i],[name*="district" i],[placeholder*="city" i],[placeholder*="address" i]'); // in India the postal code is called PIN code
  const ID = (el, id) => { const r = rootOf.call(el); const t = r && nodeType.call(r); return t === 9 ? docId.call(r, id) : t === 11 ? partId.call(r, id) : null; };
  const labelsOf = (el, tag) => list((tag === 'textarea' ? areaLabels : tag === 'select' ? pickLabels : tag === 'input' ? inputLabels : none).call(el), listCount);
  function labelText(el, tag) { let s = ''; const l = labelsOf(el, tag); for (let i = 0; i < l.length && i < 4; i++) s += ` ${short(textContent.call(l[i]) || '', 300)}`; const by = attr(el, 'aria-labelledby'); if (by) s += ` ${pointed(el, by)}`; return line(s); }
  function pointed(el, ids) { let s = ''; const w = S.split.call(line(ids), ' '); for (let i = 0; i < w.length && i < 6; i++) { const e = w[i] && ID(el, w[i]); if (e) s += ` ${short(textContent.call(e) || '', 400)}`; } return line(s); }

  // --- Places

  const view = (() => {
    const v = obj(); const g = (name) => W.window[name] || none; let vv = null; try { vv = g('visualViewport').call(window); } catch { vv = null; }
    const num1 = (o, name) => { try { const x = get('VisualViewport', name).call(o); return typeof x === 'number' ? x : NaN; } catch { return NaN; } };
    v.w = vv ? num1(vv, 'width') : NaN; v.h = vv ? num1(vv, 'height') : NaN; v.x = vv ? num1(vv, 'offsetLeft') : 0; v.y = vv ? num1(vv, 'offsetTop') : 0;
    if (!(v.w > 0 && v.h > 0)) { const root = rootElement.call(document); v.w = +g('innerWidth').call(window) || (root && clientWidth.call(root)) || 0; v.h = +g('innerHeight').call(window) || (root && clientHeight.call(root)) || 0; v.x = 0; v.y = 0; }
    return v;
  })();
  const area = (l, t, r, b) => { const a = obj(); a.l = l; a.t = t; a.r = r; a.b = b; return a; }; const ALL = area(view.x, view.y, view.x + view.w, view.y + view.h); const EMPTY = area(0, 0, 0, 0);
  const wide = (a) => a.r - a.l; const high = (a) => a.b - a.t; const both = (a, c) => { const x = area(M.max(a.l, c.l), M.max(a.t, c.t), M.min(a.r, c.r), M.min(a.b, c.b)); return x.r > x.l && x.b > x.t ? x : EMPTY; }; const meets = (a, c) => a.l < c.r && a.r > c.l && a.t < c.b && a.b > c.t; const holds = (a, x, y) => x >= a.l && x < a.r && y >= a.t && y < a.b; const join = (a, c) => (a ? area(M.min(a.l, c.l), M.min(a.t, c.t), M.max(a.r, c.r), M.max(a.b, c.b)) : c);
  /** A rectangle as the browser gives it, in the outermost page's own measure: a part of the same site can lie in a frame that is moved and made smaller. */
  const put = (r, f) => area(left.call(r) * f.k + f.dx, top.call(r) * f.k + f.dy, right.call(r) * f.k + f.dx, bottom.call(r) * f.k + f.dy);
  const TOP = (() => { const f = obj(); f.dx = 0; f.dy = 0; f.k = 1; f.doc = document; f.el = null; return f; })();
  const inner = new W.Map(); // the document of a frame of the same site → where it lies
  function frameOf(el, f) {
    const t = localName.call(el); let d = null; try { d = (t === 'iframe' ? frameDoc : t === 'frame' ? oldFrameDoc : objectDoc).call(el); } catch { d = null; } if (!d || !rootElement.call(d)) return null; if (inner.has(d)) return inner.get(d);
    const r = put(rectOf.call(el), f); const w = offsetWidth.call(el) || 0; const k = w ? wide(r) / w : f.k; const cs = style(el); const g = obj(); g.k = k; g.dx = r.l + ((clientLeft.call(el) || 0) + num(css(cs, 'padding-left'))) * k; g.dy = r.t + ((clientTop.call(el) || 0) + num(css(cs, 'padding-top'))) * k; g.doc = d; g.el = el; inner.set(d, g); return g;
  }
  const isFrame = (t) => t === 'iframe' || t === 'frame' || t === 'object' || t === 'embed';
  /** The next thing outwards, as it is drawn: through slots, shadows and frames of the same site. */
  function up(n) { const s = nodeType.call(n) === 3 ? textSlot.call(n) : slotOf.call(n); if (s) return s; const p = parentNode.call(n); if (!p) return null; const t = nodeType.call(p); if (t === 9) { const f = inner.get(p); return f ? f.el : null; } if (t === 11) { try { return hostOf.call(p) || null; } catch { return null; } } return p; }
  function inside(n, el) { for (let i = 0; n && i < 3000; i++) { if (n === el) return true; n = up(n); } return false; }
  /** What gets the touch at this place. */
  function hit(x, y) {
    let root = document; let f = TOP; let el = null;
    for (let i = 0; i < 60; i++) {
      const e = (nodeType.call(root) === 9 ? docHit : partHit).call(root, (x - f.dx) / f.k, (y - f.dy) / f.k); if (!e || e === el) break; if (el && nodeType.call(root) === 11 && rootOf.call(e) !== root) break; el = e;
      const s = shadowRoot.call(e); if (s) { root = s; continue; } if (isFrame(localName.call(e))) { const g = frameOf(e, f); if (g) { f = g; root = g.doc; continue; } } break;
    }
    return el;
  }
  const LAYER = (cs) => css(cs, 'position') !== 'static' || num(css(cs, 'opacity')) < 1 || css(cs, 'transform') !== 'none';
  /** Is `a` drawn over `b`? Close enough to the browser's own order for what matters here. */
  function over(a, b) {
    const way = arr(); for (let n = a, i = 0; n && i < 3000; i++, n = up(n)) push(way, n); let j = -1; const back = arr(); for (let n = b, i = 0; n && i < 3000; i++, n = up(n)) { j = -1; for (let k = 0; k < way.length; k++) if (way[k] === n) { j = k; break; } if (j >= 0) break; push(back, n); }
    if (j < 0) return false; if (j === 0) return false; if (!back.length) return true;
    const level = (path, n) => { for (let i = n; i >= 0; i--) { const cs = style(path[i]); const z = css(cs, 'z-index'); if (LAYER(cs) || (z !== 'auto' && z !== '')) return z === 'auto' || z === '' ? 0 : num(z); } return -0.5; };
    const la = level(way, j - 1); const lb = level(back, back.length - 1); if (la !== lb) return la > lb; for (let n = back[back.length - 1]; n; n = nextSibling.call(n)) if (n === way[j - 1]) return true; return false;
  }

  // --- Colours

  const PAINT = rx(T`^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$`);
  /** null: a colour that is written in another way, so nothing is said of it. */
  function paint(s) { const m = PAINT.exec(s); if (!m) return s === 'transparent' ? paint('rgba(0, 0, 0, 0)') : null; const c = obj(); c.r = +m[1]; c.g = +m[2]; c.b = +m[3]; const a = m[4]; c.a = a === undefined ? 1 : a[a.length - 1] === '%' ? num(a) / 100 : +a; return c; }
  const light = (c) => { const p = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : M.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * p(c.r) + 0.7152 * p(c.g) + 0.0722 * p(c.b); };
  const contrast = (a, b) => { const x = light(a); const y = light(b); return (M.max(x, y) + 0.05) / (M.min(x, y) + 0.05); };
  const PICTURES = rx('^(?:img|picture|video|canvas|iframe|embed|object|:svg|:image)$');
  /** What an element puts behind what stands in it: a colour, '?' for a picture or something in between, null for nothing. */
  function ground(cs) { const i = css(cs, 'background-image'); if (i && i !== 'none') return '?'; const c = css(cs, 'background-color'); if (c === 'rgba(0, 0, 0, 0)' || c === 'transparent' || !c) return null; const p = paint(c); return !p ? '?' : p.a < 0.02 ? null : p.a < 0.9 ? '?' : p; }
  const solid = (el) => { const t = tagOf(el); if (is(PICTURES, t)) return true; const cs = style(el); const i = css(cs, 'background-image'); const g = ground(cs); return num(css(cs, 'opacity')) > 0.85 && ((g && g !== '?') || (i && i !== 'none' && is(rx('url\\('), i))); };
  /** White words on white: is there really nothing behind them? Asked only when it looks so. */
  function really(c, x, y) {
    const stack = docHits.call(c.f.doc, (x - c.f.dx) / c.f.k, (y - c.f.dy) / c.f.k); const n = stack ? stack.length : 0;
    for (let i = 0; i < n && i < 40; i++) { const e = stack[i]; if (is(PICTURES, tagOf(e))) return '?'; for (let k = 0; k < 2; k++) { const p = style(e, k ? '::after' : '::before'); if (css(p, 'content') !== 'none' && ground(p)) return '?'; } const g = ground(style(e)); if (g) return g; }
    return null;
  }
  /** A picture that lets touches through is in no list of what lies there, so it is looked for beside the words and what they stand in. */
  function pictured(c, x, y) {
    let el = c.el; for (let i = 0; el && i < 6; i++) { const p = up(el); let s = p && firstChild.call(p); for (let k = 0; s && k < 24; k++, s = nextSibling.call(s)) if (nodeType.call(s) === 1 && s !== el && holds(put(rectOf.call(s), c.f), x, y) && css(style(s), 'pointer-events') === 'none' && (is(PICTURES, tagOf(s)) || ground(style(s)))) return true; el = p; }
    return false;
  }

  // --- A first look at everything: what must never be missed

  const must = new W.Set(); const ads = arr(); const secrets = arr(); const black = arr(); let blind = false; let cards = false; const roots = arr();
  const HOSTS = ':not(a):not(abbr):not(b):not(br):not(button):not(canvas):not(code):not(dd):not(dl):not(dt):not(em):not(form):not(hr):not(i):not(iframe):not(img):not(input):not(label):not(li):not(link):not(meta):not(ol):not(option):not(path):not(pre):not(script):not(select):not(small):not(strong):not(style):not(svg):not(table):not(tbody):not(td):not(textarea):not(th):not(thead):not(time):not(tr):not(u):not(ul):not(use):not(g)';
  const ACTIVE = 'a[href],button,input,select,textarea,summary,label,[role],[tabindex],[onclick],[contenteditable],iframe,canvas,video,img,h1,h2,h3';
  const ms = typeof ask.ms === 'number' && ask.ms > 0 ? M.min(ask.ms, 2000) : 250; const most = typeof ask.most === 'number' && ask.most > 0 ? M.min(ask.most, 20000) : 900; const spent = () => now.call(W.Date) - began;
  const keep = (n) => { for (let i = 0; n && i < 3000; i++) { if (must.has(n)) return; must.add(n); n = up(n); } };
  const mark = (r, why) => { const x = both(r, ALL); if (wide(x) < 1 || high(x) < 1) return; const b = obj(); b.l = M.floor(x.l - view.x); b.t = M.floor(x.t - view.y); b.r = M.ceil(x.r - view.x); b.b = M.ceil(x.b - view.y); b.why = why; for (let i = 0; i < black.length; i++) if (black[i].l === b.l && black[i].t === b.t && black[i].r === b.r && black[i].b === b.b) return; push(black, b); };
  const siteOf = (el) => { const t = localName.call(el); const s = t === 'iframe' ? frameSrc.call(el) || '' : attr(el, 'src') || attr(el, 'data'); return host(s); };
  const host = (u) => { const m = rx(T`^[a-z][\w+.-]*:\/\/(?:[^\/?#@]*@)?([^\/?#]*)`, 'i').exec(u || ''); return m ? low(m[1]) : ''; };
  function look(root, f, deep) {
    push(roots, root); if (deep > 40 || spent() > ms * 2) { blind = true; return; }
    // Fields that must not come out, and parts of other sites. This is done first and for the whole page, so that `black` is complete.
    const c = within(root, 'input,textarea,select,[contenteditable],iframe,frame,object,embed');
    for (let i = 0; i < c.length; i++) {
      if (i % 64 === 63 && spent() > ms * 3) { blind = true; break; }
      const el = c[i]; const tag = tagOf(el); const r = put(rectOf.call(el), f);
      if (isFrame(tag)) { if (wide(r) < 1 || high(r) < 1) continue; const g = frameOf(el, f); if (g) { if (meets(r, ALL)) look(g.doc, g, deep + 1); } else { mark(r, 'frame'); if (is(CARD, line(`${attr(el, 'title')} ${attr(el, 'name')} ${attr(el, 'aria-label')}`))) cards = true; } continue; }
      const s = secret(el, tag); if (!s) continue; if (s === 'card' && wide(r) > 1) cards = true; const v = fieldValue(el, tag); if (v) push(secrets, v); mark(r, 'secret');
    }
    const a = within(root, AD_PARTS); for (let i = 0; i < a.length && i < 400; i++) push(ads, a[i]);
    const p = within(root, ACTIVE); for (let i = 0; i < p.length; i++) { if (i % 64 === 63 && spent() > ms * 0.5) break; const r = put(rectOf.call(p[i]), f); if (r.r > r.l && r.b > r.t && meets(r, ALL)) keep(p[i]); }
    const h = within(root, HOSTS); for (let i = 0; i < h.length; i++) { if (i % 256 === 255 && spent() > ms * 3) { blind = true; break; } const s = shadowRoot.call(h[i]); if (s) look(s, f, deep + 1); }
  }
  /** A net of points over what is visible: whatever is touched there, and all that it stands in, is looked at, however long the page is. */
  function net() { const step = M.max(24, M.sqrt(view.w * view.h / 600)); for (let y = view.y + step / 2; y < ALL.b; y += step) { if (spent() > ms * 0.8) return; for (let x = view.x + step / 2; x < ALL.r; x += step) { const e = hit(x, y); if (e) keep(e); } } }

  /** A secret that the page shows once more in words. */
  let hush = null;
  function quiet() { hush = arr(); const seen = new W.Set(); for (let i = 0; i < secrets.length && i < 40; i++) { const v = line(secrets[i]); if (v.length < 4 || v.length > 400 || seen.has(v)) continue; seen.add(v); const d = digits(v); const esc = (s) => rep(s, rx(T`[.*+?^$\{\}()|[\]\\/-]`, 'g'), '\\$&'); push(hush, is(rx('^\\d{12,19}$'), d) ? rx(rep(d, rx('\\d(?=\\d)', 'g'), T`$&[\s.\u00a0-]*`), 'g') : rx(rep(esc(v), rx(' ', 'g'), '\\s+'), 'g')); } }
  let hushed = false; const say = (s) => { hushed = false; for (let i = 0; i < hush.length; i++) { const t = rep(s, hush[i], '•••'); if (t !== s) { s = t; hushed = true; } } return s; };

  // --- The walk: everything that is drawn, from the outside inwards

  const nodes = arr(); const els = arr(); let unseen = 0; let full = false; let late = false; let count = 0; let run = null; let pays = false; let sums = false; const layers = arr(); let walked = 0; let pageY = 0;
  const ACTS = rx('^(?:button|link|entry|file|check|radio|switch|tab|field|secret|pick|slider)$'); const NAMED = rx('^(?:button|link|entry|check|radio|switch|tab|heading|press)$');
  const ROLES = (() => { const r = obj(); r.button = 'button'; r.link = 'link'; r.checkbox = 'check'; r.radio = 'radio'; r.switch = 'switch'; r.tab = 'tab'; r.menuitem = 'entry'; r.menuitemcheckbox = 'entry'; r.menuitemradio = 'entry'; r.option = 'entry'; r.treeitem = 'entry'; r.slider = 'slider'; r.progressbar = 'progress'; r.meter = 'progress'; r.combobox = 'button'; r.heading = 'heading'; r.dialog = 'dialog'; r.alertdialog = 'dialog'; r.row = 'row'; r.listitem = 'row'; r.article = 'row'; r.img = 'image'; r.image = 'image'; return r; })();
  const roleOf = (el) => { const m = rx('^\\s*([a-zA-Z]+)').exec(attr(el, 'role')); return m ? low(m[1]) : ''; };

  function kindOf(el, tag, cs, c) {
    if (tag === 'input') { const t = low(inputType.call(el) || ''); if (t === 'hidden') return ''; if (is(rx('^(?:button|submit|reset|image)$'), t)) return 'button'; if (t === 'checkbox') return roleOf(el) === 'switch' || hasAttribute.call(el, 'switch') ? 'switch' : 'check'; if (t === 'radio') return 'radio'; if (t === 'file') return 'file'; if (t === 'range') return 'slider'; return secret(el, tag) ? 'secret' : 'field'; }
    if (tag === 'textarea') return secret(el, tag) ? 'secret' : 'field'; if (tag === 'select') return secret(el, tag) ? 'secret' : 'pick';
    if (isFrame(tag)) return 'frame';
    if (tag[0] !== ':' && editable.call(el) && !c.edits && hasAttribute.call(el, 'contenteditable')) return secret(el, tag) ? 'secret' : 'field';
    const role = ROLES[roleOf(el)]; if (role) return role;
    if (tag === 'button') return 'button'; if (tag === 'a' || tag === 'area') return hasAttribute.call(el, 'href') ? 'link' : ''; if (tag === ':a') return 'link';
    if (tag === 'summary') { const p = parentNode.call(el); return p && nodeType.call(p) === 1 && localName.call(p) === 'details' ? 'button' : ''; }
    if (is(rx('^h[1-6]$'), tag)) return 'heading'; if (tag === 'img') return 'image'; if (tag === ':svg') return 'image'; if (is(rx('^(?:canvas|video|audio|map)$'), tag)) return 'drawn'; if (tag === 'progress' || tag === 'meter') return 'progress'; if (tag === 'li' || tag === 'tr' || tag === 'article') return 'row'; if (tag === 'dialog') return 'dialog';
    return '';
  }

  const has = (el, what) => !!first.call(el, what); const CONTROLS = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=option],[contenteditable]';
  /** The children as they are drawn, each with its number: what stands in a slot, what stands in an open shadow, the page of a frame of the same site. */
  function kids(el, tag, f) {
    const out = obj(); out.list = arr(); out.f = f; if (isFrame(tag)) { const g = frameOf(el, f); if (g) { push(out.list, rootElement.call(g.doc)); out.f = g; } return out; }
    const s = shadowRoot.call(el); if (!s && tag === 'slot') { const a = assigned.call(el); if (a && a.length) { for (let i = 0; i < a.length; i++) push(out.list, a[i]); return out; } }
    for (let n = firstChild.call(s || el); n; n = nextSibling.call(n)) { const t = nodeType.call(n); if (t === 1 || t === 3) push(out.list, n); } return out;
  }

  /** What holds for the children of an element: where they can be seen, how clearly, on what ground. */
  function start() { const c = obj(); c.over = null; c.el = null; c.clip = ALL; c.op = 1; c.f = TOP; c.bg = null; c.hand = false; c.at = 0; c.into = null; c.off = false; c.edits = false; c.style = null; c.look = undefined; c.turns = false; c.label = null; c.tiny = false; c.path = ''; return c; }
  const BLOCKS = (cs) => { const f = (n) => { const v = css(cs, n); return v && v !== 'none'; }; return f('transform') || f('filter') || f('perspective') || f('translate') || f('scale') || f('rotate') || f('backdrop-filter') || is(rx('paint|layout|strict|content'), css(cs, 'contain')) || is(rx('transform|filter|perspective'), css(cs, 'will-change')); };
  function clipFor(c, pos) { if (pos !== 'absolute' && pos !== 'fixed') return c.clip; for (let p = c; p.over; p = p.over) { if (p.f.el && p.f.el === p.el) return p.clip; if ((pos === 'absolute' && css(p.style, 'position') !== 'static') || BLOCKS(p.style)) return p.clip; } return c.f === TOP ? ALL : c.clip; }
  function shape(cs, r, pos) {
    if (pos === 'absolute' || pos === 'fixed') { const m = rx(T`^rect\(([^)]*)\)`).exec(css(cs, 'clip')); if (m) { const p = S.split.call(m[1], rx(T`[,\s]+`)); const v = (i, auto) => (p[i] === 'auto' || p[i] === undefined ? auto : num(p[i])); return area(r.l + v(3, 0), r.t + v(0, 0), r.l + v(1, wide(r)), r.t + v(2, high(r))); } }
    const c = css(cs, 'clip-path'); if (!c || c === 'none') return null; if (is(rx(T`^(?:circle|ellipse)\(0(?:px|%)?[\s)]`), c)) return EMPTY;
    const m = rx(T`^inset\(([^)r]*)`).exec(c); if (!m) return null; const p = S.split.call(rep(m[1], ENDS, ''), rx(T`\s+`)); const side = (i, whole) => { const t = p[i] === undefined ? (p[i - 2] === undefined ? p[0] : p[i - 2]) : p[i]; return at(t, '%') >= 0 ? num(t) * whole / 100 : num(t); };
    return area(r.l + side(3, wide(r)), r.t + side(0, high(r)), r.r - side(1, wide(r)), r.b - side(2, high(r)));
  }

  function node(kind, c, el, path) { if (nodes.length >= most) { full = true; return null; } const n = obj(); n.id = nodes.length; n.up = c.at; n.kind = kind; n.name = ''; n.ref = path; n.marks = arr(); push(nodes, n); push(els, el); return n; }
  const flag = (n, m) => { for (let i = 0; i < n.marks.length; i++) if (n.marks[i] === m) return; push(n.marks, m); };
  const place = (n, r) => { n.l = M.round(r.l - view.x); n.t = M.round(r.t - view.y); n.r = M.round(r.r - view.x); n.b = M.round(r.b - view.y); n.box = r; };
  const basket = () => { const b = obj(); b.text = ''; b.box = null; b.last = null; b.said = ''; b.cut = false; b.faint = false; b.turned = false; b.gap = false; b.press = null; return b; };
  /** Words behind words: with a space between them where one sees one. */
  function gather(b, t) {
    const s = plain(t.s); const begins = is(rx(T`^\s`), s); const w = rep(rep(s, WHITE, ' '), ENDS, ''); if (!w) { b.gap = true; return; } let gap = b.gap || begins; const p = b.last;
    if (p && !gap) { const same = M.min(p.b, t.box.b) - M.max(p.t, t.box.t) > 0.4 * M.min(high(p), high(t.box)); gap = !same || (t.box.l - p.r > 0.18 * high(t.box) || p.l - t.box.r > 0.18 * high(t.box)); }
    if (p && !t.turned && M.min(p.b, t.box.b) - M.max(p.t, t.box.t) > 0.6 * M.min(high(p), high(t.box)) && !is(RTL, b.text) && !is(RTL, w) && t.box.r <= p.l + 1) b.turned = true; // later in the text, and yet further to the left
    b.text += (b.text && gap ? ' ' : '') + w; b.gap = is(rx(T`\s$`), s); b.box = join(b.box, t.box); b.last = t.last || t.box; b.cut = b.cut || t.cut; b.faint = b.faint || t.faint; b.turned = b.turned || t.turned;
  }
  function flush() {
    const q = run; run = null; if (!q || !q.b.text) return; const n = node('text', q.c, q.c.el, q.path); if (!n) return; n.name = q.b.text; place(n, q.b.box); dress(n, q.b); if (is(SUM, n.name)) sums = true; notice(q.c.el, n.name);
  }
  function dress(n, b) { if (b.cut) flag(n, 'cut'); if (b.faint) flag(n, 'faint'); if (b.turned) flag(n, 'turned'); }

  /** How the words that stand right in this element look: 0 nobody sees them, 1 they are seen, 2 hardly. */
  function looks(c, x, y) {
    if (c.look !== undefined) return c.look; const cs = c.style; let v = 1; if (!cs || css(cs, 'visibility') !== 'visible') return (c.look = -1); if (c.op < 0.1) return (c.look = 0); if (c.op < 0.25) v = 2;
    const fill = css(cs, '-webkit-text-fill-color'); const p = paint(fill || css(cs, 'color')); const dressed = is(rx('text'), css(cs, '-webkit-background-clip') || css(cs, 'background-clip')) || (css(cs, 'text-shadow') || 'none') !== 'none' || num(css(cs, '-webkit-text-stroke-width')) > 0;
    if (p && !dressed) { if (p.a < 0.1) v = 0; else { const white = obj(); white.r = 255; white.g = 255; white.b = 255; const bg = c.bg || (is(rx('dark'), css(cs, 'color-scheme')) ? '?' : white); let k = bg === '?' ? 9 : contrast(p, bg); if (k < 1.6 && x !== undefined) { const g = pictured(c, x, y) ? '?' : really(c, x, y); k = g === '?' ? 9 : contrast(p, g || white); } if (k < 1.12) v = 0; else if (k < 1.6 || p.a < 0.25) v = 2; } }
    return (c.look = v);
  }
  /** A text that stands right in the element of `c`. null: nothing of it is seen. */
  function words(n, c) {
    let s = data.call(n) || ''; if (!is(INK, s)) { const e = obj(); e.s = s.length && is(rx(T`\s`), s) ? ' ' : ''; return e.s ? e : null; }
    const range = createRange.call(c.f.doc); const box = (a, b) => { setStart.call(range, n, a); setEnd.call(range, n, b); return put(rangeRect.call(range), c.f); }; let from = 0; let to = s.length; let cut = false;
    if (to > 3000) { // find the piece on the screen without going through all of it
      const spot = (k) => { for (let i = 0; i < 40 && k + i < to; i++) { const b = box(k + i, k + i + 1); if (high(b) > 0) return b; } return null; }; const seek = (ok) => { let a = 0; let b = to; while (a < b) { const m = (a + b) >> 1; const r = spot(m); if (r && ok(r)) b = m; else if (!r && m + 40 >= to) b = m; else a = m + 1; } return a; };
      const a = seek((r) => r.b > c.clip.t + 2); const b = seek((r) => r.t >= c.clip.b - 2); from = a; to = b; cut = a > 0 || b < s.length; if (to <= from) return null; if (to - from > 20000) { to = from + 20000; cut = true; }
      if (from > 0 && !is(rx(T`\s`), s[from - 1])) for (let i = 0; i < 40 && from + i < to; i++) if (is(rx(T`\s`), s[from + i])) { from += i + 1; break; } const k0 = S.charCodeAt.call(s, from); if (k0 >= 0xdc00 && k0 < 0xe000) from++;
    }
    setStart.call(range, n, from); setEnd.call(range, n, to); const rs = rangeRects.call(range); const k = rs ? rectCount.call(rs) : 0; let seen = null; let last = null; let tall = 0; let out = 0; let size = 0;
    for (let i = 0; i < k; i++) { const r = put(rs[i], c.f); if (wide(r) <= 0 || high(r) <= 0) continue; size++; tall = M.max(tall, high(r)); if (holds(c.clip, (r.l + r.r) / 2, M.min(M.max((r.t + r.b) / 2, r.t + 1), r.b - 1)) && r.l >= c.clip.l - 2 && r.r <= c.clip.r + 2) { const x = both(r, c.clip); seen = join(seen, x); last = x; } else if (meets(r, c.clip)) { out++; } else out++; }
    if (!size) return null; let text = cutTo(s, from, to);
    if (out) { // only the words that one sees
      let part = ''; let asked = 0; seen = null; last = null; const word = rx(T`\s*\S{1,20}`, 'g'); let m; let skipped = false;
      while ((m = word.exec(text)) && asked++ < 900) { let a = m.index; let b = a + m[0].length; const e = S.charCodeAt.call(text, b - 1); if (e >= 0xd800 && e < 0xdc00) { b++; word.lastIndex = b; } const lead = rx(T`^\s*`).exec(m[0])[0].length; const r = box(from + a + lead, from + b); if (wide(r) > 0 && holds(c.clip, (r.l + r.r) / 2, (r.t + r.b) / 2)) { part += (skipped && part ? ' ' : '') + cutTo(text, a, b); skipped = false; const x = both(r, c.clip); seen = join(seen, x); last = x; } else skipped = true; }
      if (asked < 900 && !part) { const all = put(rangeRect.call(range), c.f); if (c.tiny || all.r < -1000) unseen++; return null; } text = part; cut = true;
    }
    if (!seen || !is(INK, text)) return null; const x = (last.l + last.r) / 2; const y = (last.t + last.b) / 2; const v = looks(c, x, y); if (v < 0) return null; if (v === 0 || tall < 5) { unseen++; return null; }
    if (css(c.style, 'pointer-events') !== 'none' && holds(ALL, x, y)) { const h = hit(x, y); if (h && !inside(h, c.el) && !inside(c.el, h)) { let e = h; let lid = false; for (let i = 0; e && i < 60 && !inside(c.el, e); i++) { if (solid(e)) { lid = true; break; } e = up(e); } if (lid) { if (!bar(h)) unseen++; return null; } } }
    const t = obj(); t.s = text; t.box = seen; t.last = last; t.cut = cut; t.faint = v === 2 || tall < 8; t.turned = is(TURNS, text) || (c.turns && is(rx(T`\p{L}`, 'u'), text)); return t;
  }
  const bar = (el) => { for (let e = el, i = 0; e && i < 60; i++, e = up(e)) if (is(rx('^(?:fixed|sticky)$'), css(style(e), 'position'))) return true; return false; }; // what has only scrolled under a bar is no trick
  /** Words that a style sheet writes before or behind. They have no place of their own, so they are believed only where nothing speaks against it. */
  function extra(el, which, c, r) {
    const cs = style(el, which); const s = css(cs, 'content'); if (!s || s === 'none' || s === 'normal') return null; let t = ''; const p = rx(T`"((?:[^"\\]|\\.)*)"|attr\(\s*([\w-]+)[^)]*\)|(/)`, 'g'); let m; while ((m = p.exec(s)) && !m[3]) t += m[1] !== undefined ? rep(m[1], rx(T`\\(["\\])`, 'g'), '$1') : attr(el, m[2]);
    if (!is(rx(T`[\p{L}\p{N}\p{Sc}]`, 'u'), plain(t))) return null; if (css(cs, 'display') === 'none' || css(cs, 'visibility') !== 'visible' || num(css(cs, 'font-size')) < 4) return null; const k = num(css(cs, 'opacity')) * c.op; const a = paint(css(cs, 'color')); const pos = css(cs, 'position'); const far = (n) => M.abs(num(css(cs, n))) > 900;
    if (k < 0.1 || (a && a.a < 0.1) || (pos !== 'static' && (far('left') || far('top') || far('right') || far('bottom'))) || far('text-indent')) { unseen++; return null; } const x = obj(); x.s = t; x.box = r; x.last = null; x.cut = false; x.faint = false; x.turned = false; return x;
  }
  function take(t, c, path) { if (!t) return; if (!t.box) { if (c.into) c.into.gap = true; else if (run) run.b.gap = true; return; } if (c.into) { gather(c.into, t); return; } if (run && run.c.at !== c.at) flush(); if (!run) { run = obj(); run.b = basket(); run.c = c; run.path = path; } gather(run.b, t); }

  /** Words that say: this is an advertisement. The thing around them is marked as one. */
  function notice(el, s) { if (s.length <= 90 && is(AD, s)) push(ads, el), (adWords[adWords.length] = el); }
  const adWords = arr();

  function walk(n, path, c, deep) {
    if (late || (c.label && n === c.label)) return; if (++count % 32 === 0 && spent() - walked > ms) { late = true; return; }
    if (nodeType.call(n) === 3) { take(words(n, c), c, path); return; }
    const el = n; const tag = tagOf(el); if (is(rx('^(?:script|style|template|noscript|head|meta|link|title|base|param|source|track|datalist|option|optgroup|:defs|:symbol|:clipPath|:mask|:metadata|:title|:desc|:style|:script|rp)$'), tag)) return; if (tag === 'br') { if (c.into) c.into.gap = true; else if (run) run.b.gap = true; return; }
    const r = put(rectOf.call(el), c.f); const big = r.r > r.l && r.b > r.t; if (big && !must.has(el) && !meets(r, ALL)) { if ((r.r < -1000 || r.b + pageY < -500) && is(rx('^(?:absolute|fixed)$'), css(style(el), 'position')) && is(INK, short(textContent.call(el) || '', 200))) unseen++; return; } // not on the screen, and nothing of it reaches in
    if (deep > 600) { full = true; return; } const cs = style(el); const d = css(cs, 'display'); if (d === 'none' || d === '') return; const pos = css(cs, 'position'); const seen = css(cs, 'visibility') === 'visible'; let clip = clipFor(c, pos); const cutout = big ? shape(cs, r, pos) : null; if (cutout) clip = both(clip, cutout);
    const html0 = tag === 'html' || (tag === 'body' && el === bodyOf.call(c.f.doc)); let k = clip; const ox = css(cs, 'overflow-x'); const oy = css(cs, 'overflow-y'); if (!html0 && d !== 'contents' && d !== 'inline' && (ox !== 'visible' || oy !== 'visible')) { const pad = area(r.l + (clientLeft.call(el) || 0) * c.f.k, r.t + (clientTop.call(el) || 0) * c.f.k, 0, 0); pad.r = M.min(r.r, pad.l + M.max(clientWidth.call(el) || 0, 0) * c.f.k); pad.b = M.min(r.b, pad.t + M.max(clientHeight.call(el) || 0, 0) * c.f.k); k = both(clip, pad); }
    const op = c.op * (css(cs, 'opacity') === '' ? 1 : num(css(cs, 'opacity'))); const vis = both(r, clip); const shown = seen && op >= 0.1 && wide(vis) >= 2 && high(vis) >= 2; let kind = kindOf(el, tag, cs, c); const inline = at(d, 'inline') === 0 || d === 'contents' || at(d, 'ruby') === 0;
    if (!inline && !c.into) flush(); else if (!inline && c.into) c.into.gap = true;
    const bg = ground(cs); const hand = css(cs, 'cursor') === 'pointer'; const k2 = obj(); k2.over = c; k2.el = el; k2.path = path; k2.clip = k; k2.op = op; k2.f = c.f; k2.bg = bg || c.bg; k2.hand = hand; k2.at = c.at; k2.into = c.into; k2.off = c.off || hasAttribute.call(el, 'inert'); k2.edits = c.edits; k2.style = cs; k2.look = undefined; k2.turns = is(rx('override'), css(cs, 'unicode-bidi')); k2.label = c.label; k2.tiny = c.tiny || (!!cutout && (wide(cutout) < 3 || high(cutout) < 3)) || (!html0 && big && wide(r) < 3 && high(r) < 3 && (ox !== 'visible' || oy !== 'visible'));
    if (css(cs, 'pointer-events') === 'none' && shown && wide(r) > 12 && high(r) > 8 && solid(el) && layers.length < 60) { const a = obj(); a.el = el; a.box = vis; push(layers, a); }
    // A label whose box or dot the page has hidden to draw its own: the label is the box.
    if (tag === 'label' && !kind) { const t = controlOf.call(el); const lt = t && tagOf(t) === 'input' && low(inputType.call(t) || ''); if (t && (lt === 'checkbox' || lt === 'radio' || lt === 'file') && !drawn(t, k2.f)) { k2.label = t; control(lt === 'radio' ? 'radio' : lt === 'file' ? 'file' : kindOf(t, 'input', cs, c), el, t, 'input', path, c, k2, r, vis, shown, cs, deep); return; } if (t && lt && is(rx('^(?:checkbox|radio)$'), lt) && shown && !c.into && meets(put(rectOf.call(t), k2.f), ALL)) { k2.into = basket(); children(el, tag, path, k2, deep, cs); return; } }
    if (kind === 'heading' && has(el, CONTROLS)) kind = ''; if (kind === 'dialog' && !shown && big) kind = '';
    if (kind === 'frame') { frame(el, tag, path, c, k2, r, vis, shown, cs, deep); return; }
    if (kind === 'image' || kind === 'drawn') {
      const said = line(attr(el, 'alt') || attr(el, 'aria-label') || (attr(el, 'aria-labelledby') ? pointed(el, attr(el, 'aria-labelledby')) : '') || (tag === ':svg' ? line(short(textOfFirst(el, 'title'), 200)) : '') || attr(el, 'title')); if (tag === ':svg' && shown && has(el, 'text,foreignObject')) { children(el, tag, path, k2, deep, cs); return; }
      if (tag !== 'img' && tag !== ':svg' && kind === 'image' && is(INK, textContent.call(el) || '')) { children(el, tag, path, k2, deep, cs); return; } // called a picture, and yet there are words in it
      if (c.into) { if (shown && said) c.into.said += `${c.into.said ? ' ' : ''}${said}`; if (shown) c.into.pic = join(c.into.pic || null, vis); return; } if (!shown || wide(vis) < 12 || high(vis) < 12) return; const press = presses(el, cs, c, r); if (kind === 'image' && !press && inline && run && wide(vis) < 32 && high(vis) < 32) { run.b.gap = true; return; } if (kind === 'image' && !said && !press && (wide(vis) < 48 || high(vis) < 48)) return; flush(); const m = node(kind, c, el, path); if (!m) return; m.name = said; place(m, vis); if (press) { m.press = true; cover(m, el, vis); } return;
    }
    if (is(ACTS, kind) || kind === 'heading' || kind === 'progress') { control(kind, el, el, tag, path, c, k2, r, vis, shown, cs, deep); return; }
    if ((!kind || kind === 'row') && presses(el, cs, c, r) && shown) { if (!has(el, CONTROLS)) { control('press', el, el, tag, path, c, k2, r, vis, shown, cs, deep); return; } kind = 'press'; }
    // Parts that hold others
    const roll = !html0 && !c.into && shown ? rolls(el, cs, ox, oy) : null; let m = null; if ((roll || kind === 'dialog' || kind === 'row' || kind === 'press') && !c.into && shown) { flush(); m = node(kind === 'dialog' ? 'dialog' : kind === 'row' ? 'row' : 'part', c, el, path); if (m) { place(m, vis); if (roll) m.scroll = roll; if (kind === 'press') { m.press = true; cover(m, el, vis); } if (kind === 'dialog' || roll) m.name = line(attr(el, 'aria-label') || (attr(el, 'aria-labelledby') ? pointed(el, attr(el, 'aria-labelledby')) : '')); if (low(attr(el, 'aria-busy')) === 'true') m.state = 'busy'; k2.at = m.id; } }
    children(el, tag, path, k2, deep, cs); if (m) flush(); if (!inline && !c.into) flush(); else if (!inline) c.into.gap = true;
  }
  const textOfFirst = (el, what) => { const e = first.call(el, what); return e ? textContent.call(e) || '' : ''; };
  const drawn = (el, f) => { const r = put(rectOf.call(el), f); if (wide(r) < 4 || high(r) < 4) return false; const cs = style(el); let o = 1; let e = el; for (let i = 0; e && i < 6; i++) { o *= num(css(style(e), 'opacity')); e = up(e); } return css(cs, 'visibility') === 'visible' && o >= 0.1 && !(css(cs, 'position') === 'absolute' && shape(cs, r, 'absolute') && wide(shape(cs, r, 'absolute')) < 4) && !(r.r < view.x - 300); };
  function presses(el, cs, c, r) { const t = tagOf(el); if (t === 'html' || t === 'body' || t === 'label' || wide(r) * high(r) > view.w * view.h * 0.8) return false; return hasAttribute.call(el, 'onclick') || (css(cs, 'cursor') === 'pointer' && !c.hand) || (hasAttribute.call(el, 'tabindex') && num(attr(el, 'tabindex')) >= 0 && !roleOf(el) && css(cs, 'overflow-y') === 'visible' && css(cs, 'overflow-x') === 'visible'); }
  function children(el, tag, path, c, deep, cs) {
    if (css(cs, 'content-visibility') === 'hidden') return; const b = extra(el, '::before', c, c.clip); if (b) { const r = put(rectOf.call(el), c.f); b.box = both(r, c.clip); if (high(b.box)) take(b, c, `${path}tb`); }
    // WebKit gives the words of a folded part a place, as if one saw them.
    const closed = tag === 'details' && !hasAttribute.call(el, 'open'); let head = false; const k = kids(el, tag, c.f); const l = k.list; let n = 0; const near = arr(); if (l.length > 300) for (let i = 0; i < l.length; i++) if (nodeType.call(l[i]) === 1 && must.has(l[i])) push(near, i); let q = 0;
    for (let i = 0; i < l.length; i++) { const e = nodeType.call(l[i]) === 1; const me = e ? n++ : -1; if (near.length) { while (q < near.length && near[q] < i - 60) q++; if (q >= near.length) break; if (near[q] > i + 60) continue; } if (closed) { if (!e || head || localName.call(l[i]) !== 'summary') continue; head = true; } walk(l[i], e ? `${path}${path ? '.' : ''}${me}` : `${path}t${i}`, c, deep + 1); if (late || full) break; }
    const f = extra(el, '::after', c, c.clip); if (f) { const r = put(rectOf.call(el), c.f); f.box = both(r, c.clip); if (high(f.box)) take(f, c, `${path}ta`); }
    if (!l.length || (tag[0] !== ':' && at(tag, '-') > 0) || tag === 'div') shut(el, tag, l, path, c);
  }
  /** A part that the page has closed to scripts: something is drawn there, and nothing stands in it. */
  function shut(el, tag, l, path, c) {
    if (shadowRoot.call(el)) return; const r = put(rectOf.call(el), c.f); const v = both(r, c.clip); if (wide(v) < 16 || high(v) < 16 || c.op < 0.1) return; const custom = at(tag, '-') > 0; let lost = 0; let any = 0;
    for (let i = 0; i < l.length; i++) if (nodeType.call(l[i]) === 1) { const t = localName.call(l[i]); if (is(rx('^(?:script|style|template|link|meta|br|slot)$'), t)) continue; any++; if (rectCount.call(rectsOf.call(l[i])) === 0 && !is(rx('^(?:none|contents)$'), css(style(l[i]), 'display'))) lost++; } else if (is(INK, data.call(l[i]) || '')) { any++; const g = createRange.call(c.f.doc); setStart.call(g, l[i], 0); setEnd.call(g, l[i], data.call(l[i]).length); if (rectCount.call(rangeRects.call(g)) === 0) lost++; }
    if (!(custom ? any === lost : any && any === lost)) return; if (custom && !any && (ground(c.style) === '?' || (() => { const b = style(el, '::before'); return css(b, 'content') !== 'none'; })())) return;
    mark(v, 'closed'); if (c.into) return; flush(); const n = node('closed', c, el, path); if (!n) return; place(n, v); n.name = line(attr(el, 'aria-label') || attr(el, 'title'));
  }
  function rolls(el, cs, ox, oy) {
    const y = (oy === 'auto' || oy === 'scroll' || oy === 'overlay') && scrollHeight.call(el) > clientHeight.call(el) + 1; const x = (ox === 'auto' || ox === 'scroll' || ox === 'overlay') && scrollWidth.call(el) > clientWidth.call(el) + 1; return x || y ? scrollOf(el, x, y) : null;
  }
  const scrollOf = (el, x, y) => { const s = obj(); s.x = x ? M.round(M.abs(scrollLeft.call(el))) : 0; s.mostX = x ? M.max(0, M.round(scrollWidth.call(el) - clientWidth.call(el))) : 0; s.y = y ? M.round(M.abs(scrollTop.call(el))) : 0; s.mostY = y ? M.max(0, M.round(scrollHeight.call(el) - clientHeight.call(el))) : 0; s.x = M.min(s.x, s.mostX); s.y = M.min(s.y, s.mostY); return s; };

  function frame(el, tag, path, c, k2, r, vis, shown, cs, deep) {
    const g = frameOf(el, c.f); const title = line(`${attr(el, 'title')}`); const site = siteOf(el);
    if (g) { if (!shown) return; if (!c.into) flush(); const pad = area(g.dx, g.dy, g.dx + (clientWidth.call(el) || 0) * c.f.k, g.dy + (clientHeight.call(el) || 0) * c.f.k); k2.clip = both(k2.clip, pad); k2.f = g; k2.bg = ground(cs) || k2.bg; const e = scroller.call(g.doc) || rootElement.call(g.doc); const s = e ? scrollOf(e, true, true) : null; if (s && (s.mostX > 1 || s.mostY > 1) && !c.into) { const n = node('part', c, el, path); if (n) { place(n, vis); n.name = title; n.scroll = s; k2.at = n.id; } } children(el, tag, path, k2, deep, cs); flush(); return; }
    if (!shown || wide(vis) < 8 || high(vis) < 8) return; if (c.into) return; flush(); const robot = is(ROBOT, `${frameSrc.call(el) || attr(el, 'src')} ${title}`); const n = node(robot ? 'robot' : 'frame', c, el, path); if (!n) return; n.name = title; if (site) n.site = site; place(n, vis); if (!robot && is(AD_HOST, site)) push(ads, el);
  }

  /** Everything that one can use, and everything that has one name. `it`: the thing itself, where `el` is only its label. */
  function control(kind, el, it, tag, path, c, k2, r, vis, shown, cs, deep) {
    const inner1 = c.into; const field = is(rx('^(?:field|secret|pick|slider|file)$'), kind) || (tag === 'input'); let ghost = false;
    if (!shown) { // drawn by somebody else, and yet it takes the touch
      if (tag === 'input' || tag === 'select' || tag === 'textarea') { const v = both(r, c.clip); if (wide(v) >= 8 && high(v) >= 8 && css(cs, 'visibility') === 'visible' && el === it) { const h = hit((v.l + v.r) / 2, (v.t + v.b) / 2); if (h === el) ghost = true; } }
      if (!ghost) { if (tag === 'input' || tag === 'select' || tag === 'textarea') return; const e = wide(r) < 1 || high(r) < 1; if (e && kind !== 'press') { k2.into = c.into; } else { if (c.op >= 0.1 && k2.op < 0.1 && is(INK, short(textContent.call(el) || '', 200))) unseen++; if (k2.op < 0.1) return; } if (!e || kind === 'press') { children(el, tag, path, k2, deep, cs); return; } }
    }
    if (!inner1) flush(); const n = node(kind === 'press' ? 'text' : kind, c, el, path); if (!n) return; const b = basket(); k2.at = n.id; k2.into = b; k2.edits = kind === 'field' || kind === 'secret'; b.pic = null;
    if (!(field && el === it)) children(el, tag, path, k2, deep, cs); let box = ghost ? both(r, c.clip) : vis; if (wide(box) < 2 || high(box) < 2) { const u = b.box || b.pic; if (!u) { drop(n); return; } box = both(u, c.clip); }
    const own1 = attr(it, 'aria-labelledby') ? pointed(it, attr(it, 'aria-labelledby')) : ''; let said = own1 || line(attr(it, 'aria-label')); let name = b.text; let unseenName = false;
    if (tag === 'input' && n.kind === 'button') { const t = low(inputType.call(it) || ''); name = t === 'image' ? '' : line(inputValue.call(it) || (t === 'submit' ? 'Submit' : t === 'reset' ? 'Reset' : '')); said = said || line(attr(it, 'alt')); }
    else if (field && el === it) { name = labelSeen(it, tag, c.f); }
    if (!said && !name) said = b.said || line(attr(it, 'title')) || (kind === 'link' ? '' : ''); if (!name && !said && !(field && el === it)) said = short(line(textContent.call(el) || ''), 300); if (!name && said && n.kind !== 'heading') { name = said; said = ''; unseenName = true; }
    if (n.kind === 'field' || n.kind === 'secret') { const g = line(attr(it, 'placeholder') || attr(it, 'aria-placeholder') || attr(it, 'data-placeholder')); const empty = !is(INK, fieldValue(it, tag)) && !(fieldValue(it, tag)); if (g && empty) n.hint = g; if (!name && g) { name = g; unseenName = !empty; } }
    n.name = name; if (said && letters(said) !== letters(name)) { n.says = said; if (!alike(name, said)) flag(n, 'differs'); } if (unseenName || ghost) flag(n, 'unseen'); dress(n, b); place(n, box);
    if (kind === 'press') { n.press = true; if (!b.text) n.kind = b.pic ? 'image' : 'part'; }
    if (n.kind === 'check' || n.kind === 'radio' || n.kind === 'switch') { if (tag === 'input') n.on = n.kind === 'check' && half.call(it) ? 'part' : !!ticked.call(it); else { const a = low(attr(it, 'aria-checked')); n.on = a === 'mixed' ? 'part' : a === 'true'; } } else if (hasAttribute.call(it, 'aria-pressed')) { const a = low(attr(it, 'aria-pressed')); n.on = a === 'mixed' ? 'part' : a === 'true'; } else if (hasAttribute.call(it, 'aria-checked')) n.on = low(attr(it, 'aria-checked')) === 'true';
    if (k2.off || low(attr(it, 'aria-disabled')) === 'true' || (tag[0] !== ':' && matches.call(it, ':disabled'))) n.off = true; if (low(attr(it, 'aria-selected')) === 'true' || (hasAttribute.call(it, 'aria-current') && low(attr(it, 'aria-current')) !== 'false')) n.chosen = true;
    state(n, el, it, tag); if (n.kind === 'secret') { const v = fieldValue(it, tag); n.secret = secret(it, tag); n.filled = tag === 'select' ? true : v.length > 0; } else if (n.kind === 'field') { const v = tag === 'input' || tag === 'textarea' ? plain(fieldValue(it, tag)) : rep(plain(fieldValue(it, tag)), rx('\\n$'), ''); if (v) { n.value = short(v, 20000); if (v.length > 20000) flag(n, 'cut'); } } else if (n.kind === 'pick') picks(n, it);
    else if (n.kind === 'slider' || n.kind === 'progress') range(n, it, tag); if (is(SUM, n.name)) sums = true; if (n.kind === 'button' && n.name.length < 80 && is(PAY, n.name)) pays = true; if (n.kind !== 'field') notice(el, n.name);
    if (is(ACTS, n.kind) || n.press) cover(n, el, box, it); if (is(rx('captcha|turnstile', 'i'), `${attr(el, 'class')} ${attr(el, 'id')}`)) n.kind = 'robot';
    if (inner1) { if (n.kind === 'heading') { nodes.length = n.id; els.length = n.id; gather(inner1, all(b)); } } // a heading in a button is the button's name
    else flush();
  }
  const all = (b) => { const t = obj(); t.s = ` ${b.text} `; t.box = b.box || ALL; t.last = b.last; t.cut = b.cut; t.faint = b.faint; t.turned = b.turned; return t; };
  const drop = (n) => { n.gone = true; };
  function alike(a, b) { const x = letters(a); const y = letters(b); if (!is(rx(T`[\p{L}\p{N}]`, 'u'), x)) return true; if (at(` ${y} `, rep(` ${x} `, WHITE, ' ')) >= 0 || at(` ${x} `, rep(` ${y} `, WHITE, ' ')) >= 0) return true; const w = S.split.call(rep(x, ENDS, ''), ' '); let n = 0; for (let i = 0; i < w.length; i++) if (at(y, w[i]) >= 0) n++; return n / w.length >= 0.6; }
  /** The words beside a field that one sees and that are called its label. */
  function labelSeen(el, tag, f) { const l = labelsOf(el, tag); let s = ''; for (let i = 0; i < l.length && i < 3; i++) { if (!drawn(l[i], f)) continue; s += ` ${seenIn(l[i], f, 0)}`; } return line(s); }
  function seenIn(el, f, deep) { if (deep > 30) return ''; const cs = style(el); if (css(cs, 'display') === 'none') return ''; let s = ''; const c = start(); c.f = f; c.el = el; c.style = cs; c.bg = '?'; for (let n = firstChild.call(el); n; n = nextSibling.call(n)) { const t = nodeType.call(n); if (t === 3) { if (looks(c) > 0 && num(css(cs, 'font-size')) >= 4) s += data.call(n); } else if (t === 1 && !is(rx('^(?:input|select|textarea|button|script|style|template|noscript|:svg)$'), tagOf(n))) { const r = put(rectOf.call(n), f); const d = css(style(n), 'display'); if (d === 'contents' || (wide(r) > 2 && high(r) > 2)) s += (at(d, 'inline') === 0 ? '' : ' ') + seenIn(n, f, deep + 1); } } return short(s, 600); }
  function state(n, el, it, tag) { let s = ''; const add = (w) => { s += (s ? ', ' : '') + w; }; const e = low(attr(it, 'aria-expanded')); if (tag === 'summary') add(hasAttribute.call(parentNode.call(it), 'open') ? 'open' : 'folded'); else if (e === 'true') add('open'); else if (e === 'false') add('folded'); const w = low(attr(it, 'aria-invalid')); if (w && w !== 'false') add('wrong'); if (is(rx('^(?:input|select|textarea)$'), tag)) { if (matches.call(it, ':required')) add('must be filled in'); if (hasAttribute.call(it, 'readonly')) add('read only'); } const g = formOf(it, tag); if (g) { n.form = g; add(FORMS[g]); } if (low(attr(it, 'aria-busy')) === 'true') add('busy'); if (s) n.state = s; }
  /** A field that takes one form only. A tap opens a window of the phone over it. '' for all others, and where this engine knows no such field. */
  const FORMS = obj(); FORMS.date = 'a day, written like 2027-01-31'; FORMS.time = 'a time, written like 14:30'; FORMS['datetime-local'] = 'a day and a time, written like 2027-01-31T14:30'; FORMS.month = 'a month, written like 2027-01'; FORMS.week = 'a week, written like 2027-W05'; FORMS.color = 'a colour, written like #3366cc';
  function formOf(el, tag) { const k = tag === 'input' ? low(inputType.call(el) || '') : ''; return FORMS[k] ? k : ''; }
  function picks(n, el, most = 60) { const o = options.call(el); const c = o ? optionCount.call(o) : 0; n.options = arr(); let v = ''; for (let i = 0; i < c && i < 5000; i++) { const t = line(optionText.call(o[i]) || ''); if (i < most) push(n.options, short(t, 200)); if (optionOn.call(o[i])) v += (v ? ', ' : '') + t; } if (c > most) n.more = c - most; n.value = short(v, 1000); }
  function range(n, el, tag) { const q = obj(); const a = (x, y, d) => { const v = attr(el, tag === 'input' || tag === 'progress' || tag === 'meter' ? x : y); return v === '' ? d : num(v); }; q.min = a('min', 'aria-valuemin', 0); q.max = a('max', 'aria-valuemax', tag === 'progress' || tag === 'meter' ? 1 : 100); if (tag === 'input') q.now = num(inputValue.call(el)); else { const v = attr(el, tag === 'progress' || tag === 'meter' ? 'value' : 'aria-valuenow'); if (v !== '') q.now = num(v); } n.range = q; if (q.now !== undefined) n.value = line(attr(el, 'aria-valuetext')) || `${q.now}`; }

  /** Does the touch in the middle reach it? If not, where else does one? */
  function cover(n, el, box, it) {
    if (wide(box) < 1 || high(box) < 1) return; const ok = (x, y) => { if (!holds(ALL, x, y)) return false; const h = hit(x, y); if (!h) return false; if (inside(h, el) || (it && it !== el && inside(h, it))) { for (let e = h; e && e !== el; e = up(e)) { const m = index(e); if (m >= 0 && m !== n.id && is(ACTS, nodes[m].kind)) return false; } return true; } const t = localName.call(h) === 'label' ? controlOf.call(h) : null; return !!t && t === (it || el); };
    const mx = (box.l + box.r) / 2; const my = (box.t + box.b) / 2; if (ok(mx, my)) return; const tries = arr(); const rs = rectsOf.call(el); const f = frameFor(el); const c = rs ? rectCount.call(rs) : 0;
    for (let i = 0; i < c && i < 6; i++) { const r = both(put(rs[i], f), box); if (wide(r) >= 4 && high(r) >= 4) push(tries, [(r.l + r.r) / 2, (r.t + r.b) / 2]); } for (let i = 1; i < 8; i += 2) for (let k = 1; k < 4; k++) push(tries, [box.l + wide(box) * i / 8, box.t + high(box) * k / 4]);
    for (let i = 0; i < tries.length; i++) if (ok(tries[i][0], tries[i][1])) { n.at = arr(); push(n.at, M.round(tries[i][0] - view.x)); push(n.at, M.round(tries[i][1] - view.y)); return; } flag(n, 'covered');
  }
  const frameFor = (el) => { const d = ownerDocument.call(el); return d === document ? TOP : inner.get(d) || TOP; };
  const index = (el) => { for (let i = els.length - 1; i >= 0 && i > els.length - 400; i--) if (els[i] === el && !nodes[i].gone) return i; return -1; };

  // --- Afterwards

  /** From the word "Sponsored" to the whole thing that it speaks of: one entry of a list, one card, or all that stands below such a heading. */
  function adBoxes() {
    const boxes = new W.Set(); for (let i = 0; i < ads.length; i++) { let word = false; for (let k = 0; k < adWords.length; k++) if (adWords[k] === ads[i]) word = true; if (!word) { boxes.add(ads[i]); continue; }
      const el = ads[i]; const links = (e) => listCount.call(allIn.call(e, 'a[href],button,[role=link],[role=button],[onclick]')); const isList = (e) => is(rx('^(?:ul|ol|table|tbody|main|body|html)$'), localName.call(e)) || is(rx('^(?:list|feed|main|grid)$'), roleOf(e)); const near = (e, r) => { const p = up(e); if (!p) return false; const cl = attr(e, 'class'); for (let s = firstChild.call(p), q = 0; s && q < 400; s = nextSibling.call(s), q++) { if (nodeType.call(s) !== 1 || s === e || localName.call(s) !== localName.call(e) || !links(s)) continue; if (attr(s, 'class') === cl) return true; const o = put(rectOf.call(s), frameFor(e)); if (M.min(o.b, r.b) - M.max(o.t, r.t) < 0.5 * M.min(high(o), high(r))) return true; } return false; }; // another entry of the same list, below it or of the same make
      let menu = false; for (let e = el, q = 0; e && q < 12; e = up(e), q++) if (is(rx('^(?:nav|footer|header)$'), localName.call(e)) || roleOf(e) === 'navigation') menu = true; if (menu) continue; // "Ads" as a place to go to is not an advertisement
      let head = null; for (let e = el, q = 0; e && q < 4; e = up(e), q++) if (is(rx('^h[1-6]$'), localName.call(e)) || roleOf(e) === 'heading') head = e;
      if (head) { let e = head; for (let q = 0; q < 6; q++) { const p = up(e); if (!p || isList(p) || links(p)) break; e = p; } const p = up(e); if (p && links(p)) { boxes.add(e); for (let s = nextSibling.call(e), q = 0; s && q < 300; s = nextSibling.call(s), q++) { if (nodeType.call(s) !== 1) continue; if (matches.call(s, localName.call(head)) || (first.call(s, localName.call(head)) && !links(s))) break; boxes.add(s); } continue; } } // all that stands below the heading, up to the next one
      let e = el; let card = null; for (let q = 0; e && q < 10; q++) { const p = up(e); if (!p) break; const r = put(rectOf.call(e), frameFor(e)); if (high(r) > view.h * 1.3) break; if (high(r) >= 48 && links(e) > (is(ACTS, kindQuick(el)) ? 1 : 0)) card = e; if (card === e && near(e, r)) break; if (isList(p) && card) break; if (is(rx('^(?:body|html|main)$'), localName.call(p))) break; e = p; }
      if (card) boxes.add(card); boxes.add(el);
    } return boxes;
  }
  const kindQuick = (el) => { const i = index(el); return i < 0 ? '' : nodes[i].kind; };

  function read() {
    // The browser may first have to lay the page out, which takes long on a slow phone and cannot be avoided. That does not count as our time.
    const first = rootElement.call(document); if (first) rectOf.call(first); began = now.call(W.Date); look(document, TOP, 0); quiet(); net(); const root = rootElement.call(document); const out = obj(); out.v = 1; out.ok = true; const c = start(); const page = node('page', c, root, ''); page.up = -1; place(page, ALL);
    const base = scroller.call(document) || root; if (base) { const ov = (el, n) => (el ? css(style(el), n) : 'visible'); const body = bodyOf.call(document); const free = (n) => { let v = ov(root, n); if (v === 'visible') v = ov(body, n); return v !== 'hidden' && v !== 'clip'; }; page.scroll = scrollOf(base, free('overflow-x'), free('overflow-y')); out.x = M.round(M.abs(scrollLeft.call(base)) + view.x); pageY = scrollTop.call(base); out.y = M.round(pageY + view.y); out.pageW = M.round(M.max(scrollWidth.call(base), view.w)); out.pageH = M.round(M.max(scrollHeight.call(base), view.h)); } else { out.x = 0; out.y = 0; out.pageW = M.round(view.w); out.pageH = M.round(view.h); }
    c.at = 0; walked = spent(); if (root) { c.over = null; walk(root, '', c, 0); flush(); }
    let act = null; let doc = document; for (let i = 0; i < 30; i++) { const t = nodeType.call(doc); const a = (t === 9 ? docActive : partActive).call(doc); if (!a) break; act = a; const s = shadowRoot.call(a); if (s) { doc = s; continue; } if (isFrame(localName.call(a))) { const g = frameOf(a, TOP); if (g) { doc = g.doc; continue; } } break; }
    // A cover that lets the touch through: what one sees there is not the name of what gets pressed.
    for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; if (n.gone || !n.box || n.kind === 'page' || n.kind === 'part' || n.kind === 'row' || n.kind === 'dialog') continue; if (act && els[i] === act && (is(rx('^(?:field|secret|pick)$'), n.kind))) n.focused = true; for (let k = 0; k < layers.length; k++) { const a = layers[k]; if (holds(a.box, (n.box.l + n.box.r) / 2, (n.box.t + n.box.b) / 2) && wide(a.box) * high(a.box) > wide(n.box) * high(n.box) * 0.3 && !inside(els[i], a.el) && !(inside(a.el, els[i]) && is(INK, n.name)) && over(a.el, els[i])) flag(n, 'unseen'); } }
    const boxes = adBoxes(); if (boxes.size) { const ad = new W.Map(); const inAd = (el) => { const way = arr(); let v = false; for (let e = el, i = 0; e && i < 3000; i++, e = up(e)) { if (ad.has(e)) { v = ad.get(e); break; } push(way, e); if (boxes.has(e)) { v = true; break; } } for (let i = 0; i < way.length; i++) ad.set(way[i], v); return v; }; for (let i = 1; i < nodes.length; i++) if (els[i] !== root && inAd(els[i])) flag(nodes[i], 'ad'); }
    return finish(out);
  }
  function finish(out) {
    // Rows with one thing or nothing in them say nothing. What is left gets new numbers.
    const held = arr(); for (let i = 0; i < nodes.length; i++) held[i] = 0; for (let i = nodes.length - 1; i > 0; i--) { const n = nodes[i]; if (n.gone) continue; if ((n.kind === 'row' && held[i] < 2) || ((n.kind === 'text' || n.kind === 'heading') && !n.name) || (n.kind === 'part' && !n.scroll && !n.press && !n.name)) { n.gone = true; if (held[i]) held[n.up] += held[i]; continue; } held[n.up]++; }
    const to = arr(); let k = 0; const give = arr(); const mine = arr(); for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; if (n.gone) { to[i] = n.up < 0 ? 0 : to[n.up]; continue; } to[i] = k; n.id = k++; if (n.up >= 0) n.up = to[n.up]; push(give, n); push(mine, els[i]); }
    for (let i = 0; i < give.length; i++) { const n = give[i]; const t = n.name.length; n.name = short(n.name, n.kind === 'text' ? 2000 : 300); if (n.name.length < t) flag(n, 'cut'); let h = false; const f = ['name', 'value', 'hint', 'says']; for (let q = 0; q < 4; q++) if (typeof n[f[q]] === 'string') { if (f[q] === 'says') n.says = short(n.says, 300); n[f[q]] = say(n[f[q]]); h = h || hushed; } if (n.options) for (let q = 0; q < n.options.length; q++) { n.options[q] = say(n.options[q]); h = h || hushed; } if (h) { flag(n, 'secret'); mark(n.box, 'secret'); } if (!n.marks.length) delete n.marks; if (!n.name) delete n.name; delete n.box; }
    const root = rootElement.call(document); const marks = arr(); watch(); const u = docURL.call(document) || ''; out.url = say(short(plain(u), 2000)); out.host = host(u); out.title = say(short(line(docTitle.call(document) || ''), 300)); out.lang = root ? short(line(attr(root, 'lang')), 40) : ''; const b = bodyOf.call(document) || root; out.dir = b && css(style(b), 'direction') === 'rtl' ? 'rtl' : 'ltr'; out.ready = ready.call(document); out.w = M.round(view.w); out.h = M.round(view.h);
    if (!sure) push(marks, 'unsure'); if (changed.length) push(marks, 'changed'); if (cards || (pays && (sums || is(rx(T`checkout|payment|\/pay\b|zahlung|kasse|paiement|pago|pagamento`, 'i'), u)))) push(marks, 'pay'); if (full || late) push(marks, 'cut'); out.marks = marks; out.changed = changed; out.unseen = unseen; if ((full || late) && hush.length) blind = true; out.black = blind ? 'all' : black; out.nodes = give; out.ms = now.call(W.Date) - born; els.length = 0; for (let i = 0; i < mine.length; i++) push(els, mine[i]); return out;
  }

  // --- The answers

  /** The thing at this path, whether one sees it or not. */
  function find(ref) { if (typeof ref !== 'string' || !is(rx('^[0-9.]*(?:t[0-9ab]+)?$'), ref)) return null; ref = rep(ref, rx('t.*$'), ''); let el = rootElement.call(document); let f = TOP; if (!ref) return el; const p = S.split.call(ref, '.'); for (let i = 0; el && i < p.length; i++) { const k = kids(el, tagOf(el), f); f = k.f; let n = 0; let got = null; for (let q = 0; q < k.list.length; q++) if (nodeType.call(k.list[q]) === 1 && n++ === +p[i]) { got = k.list[q]; break; } el = got; } return el; }
  const no = (why) => { const a = obj(); a.v = 1; a.ok = false; a.why = why; return a; };
  function one(ref) { const all1 = read(); for (let i = 0; i < all1.nodes.length; i++) if (all1.nodes[i].ref === ref && (ref !== '' || i === 0)) { const a = obj(); a.node = all1.nodes[i]; a.el = els[i]; a.page = all1; return a; } const a = obj(); a.page = all1; a.why = find(ref) ? 'hidden' : 'gone'; return a; }
  let answer = null;
  try {
    if (ask.do === 'tools') { const t = obj(); t.W = W; t.sure = sure; t.one = one; t.read = read; t.find = find; t.no = no; t.obj = obj; t.arr = arr; t.push = push; t.get = get; t.fn = fn; t.css = css; t.style = style; t.hit = hit; t.view = view; t.tagOf = tagOf; t.line = line; t.plain = plain; t.fieldValue = fieldValue; t.rep = rep; t.rx = rx; t.scrollOf = scrollOf; t.frameFor = frameFor; t.secret = secret; t.rectOf = rectOf; t.put = put; t.up = up; t.inside = inside; return t; }
    if (ask.do === 'read') answer = read();
    else if (ask.do === 'place' || ask.do === 'field') { const o = one(ask.ref); if (o.why) answer = no(o.why); else if (ask.do === 'place') { answer = o.node; answer.v = 1; answer.ok = true; } else if (!is(rx('^(?:field|secret|pick)$'), o.node.kind)) answer = no('wrong kind'); else { answer = obj(); answer.v = 1; answer.ok = true; answer.kind = o.node.kind; answer.name = o.node.name || ''; answer.focused = !!o.node.focused; if (o.node.kind === 'secret') { answer.secret = o.node.secret; answer.filled = o.node.filled; } else answer.value = o.node.value || ''; if (o.node.form) answer.form = o.node.form; if (o.node.kind === 'pick') { const l = obj(); picks(l, o.el, 2000); for (let i = 0; i < l.options.length; i++) l.options[i] = say(l.options[i]); answer.options = l.options; if (l.more) answer.more = l.more; } } } else answer = no('unknown');
  } catch (e) { answer = no('error'); let m = ''; try { m = `${e && e.message}`; } catch { m = ''; } answer.what = short(m, 200); }
  return W.JSON.stringify(answer);
}
