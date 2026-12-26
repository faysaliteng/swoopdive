//! How long the logic takes when Rust calls it, as in the app. Only by hand, beside JavaScript with the same texts: `node core/speed.js`
use std::hint::black_box;
use std::time::Instant;
use swoopdive_core::js::Undefined;
use swoopdive_core::modules::{amounts, hand_lines, language, sending};

#[test]
#[ignore = "a measurement"]
fn speed() {
    let Ok(file) = std::env::var("SPEED") else { return };
    let all: Vec<String> = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
    let texts: Vec<&String> = all.iter().collect();
    let t = |name: &str, texts: &[&String], f: &dyn Fn(&str)| {
        let best = (0..7).map(|_| {
            let t0 = Instant::now();
            texts.iter().for_each(|x| f(x));
            t0.elapsed().as_nanos() as f64 / 1000.0 / texts.len() as f64
        });
        println!("SPEED {name} {:.3}", best.fold(f64::INFINITY, f64::min));
    };
    t("sending.lets", &texts, &|x| drop(black_box(sending::lets(x, &Undefined))));
    t("sending.fine", &texts, &|x| drop(black_box(sending::fine(x))));
    t("sending.asks", &texts, &|x| drop(black_box(sending::asks(x))));
    t("amounts.pricesIn", &texts, &|x| drop(black_box(amounts::prices_in(x))));
    t("language.langOf", &texts, &|x| drop(black_box(language::lang_of(x, "en"))));
    // what needs a module that is not ported yet has nobody to ask here
    std::panic::set_hook(Box::new(|_| {}));
    let texts: Vec<&String> = all.iter().filter(|x| std::panic::catch_unwind(|| drop(hand_lines::read_line(x))).is_ok()).collect();
    t("hand-lines.readLine", &texts, &|x| drop(black_box(hand_lines::read_line(x))));
}
