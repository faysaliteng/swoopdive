//! The tools of `js` themselves as a module, for `core/compare.js traps`: each is held against what JavaScript itself does.
use crate::js::{re, *};

pub fn exports() -> Value {
    obj! {
        "len" => func!(|a| Ok(s::len(&a[0].string()).into())),
        "slice" => func!(|a| Ok(s::slice(&a[0].string(), a[1].num() as i64, a[2].num() as i64).into())),
        "lower" => func!(|a| Ok(s::lower(&a[0].string()).into())),
        "upper" => func!(|a| Ok(s::upper(&a[0].string()).into())),
        "trim" => func!(|a| Ok(s::trim(&a[0].string()).into())),
        "nfc" => func!(|a| Ok(s::nfc(&a[0].string()).into())),
        "nfd" => func!(|a| Ok(s::nfd(&a[0].string()).into())),
        "nfkc" => func!(|a| Ok(s::nfkc(&a[0].string()).into())),
        "nfkd" => func!(|a| Ok(s::nfkd(&a[0].string()).into())),
        "padStart" => func!(|a| Ok(s::pad_start(&a[0].string(), a[1].num() as usize, &a[2].string()).into())),
        "indexOf" => func!(|a| Ok(s::index_of(&a[0].string(), &a[1].string()).into())),
        "sort" => func!(|a| { let mut v = a[0].iter(); v.sort_by(|x, y| s::cmp(&x.string(), &y.string())); Ok(v.into()) }),
        "encodeURIComponent" => func!(|a| Ok(s::encode_uri_component(&a[0].string()).into())),
        "string" => func!(|a| Ok(a[0].string().into())),
        "number" => func!(|a| Ok(a[0].num().into())),
        "parseInt" => func!(|a| Ok(num::parse_int(&a[0].string(), a[1].num() as u32).into())),
        "parseFloat" => func!(|a| Ok(num::parse_float(&a[0].string()).into())),
        "round" => func!(|a| Ok(num::round(a[0].num()).into())),
        "toFixed" => func!(|a| Ok(num::to_fixed(a[0].num(), a[1].num() as usize).into())),
        "int32" => func!(|a| Ok(num::int32(a[0].num()).into())),
        "hypot" => func!(|a| Ok(num::hypot(&[a[0].num(), a[1].num()]).into())),
        "truthy" => func!(|a| Ok(a[0].truthy().into())),
        "stringify" => func!(|a| Ok(json::stringify(&a[0], a[1].un(0).num() as usize).into())),
        "parse" => func!(|a| json::parse(&a[0].string())),
        "dateParts" => func!(|a| { let p = Date(a[0].num()).parts(); Ok(arr![p.year, p.month, p.day, p.hours, p.minutes, p.seconds, p.ms, p.weekday]) }),
        "dateLocal" => func!(|a| { let n = |i: usize| a[i].num() as i64; Ok(Date::local(n(0), n(1), n(2), n(3), n(4), n(5), 0).0.into()) }),
        "dateParse" => func!(|a| Ok(Date::parse(&a[0].string()).0.into())),
        "dateIso" => func!(|a| Ok(Date(a[0].num()).iso().into())),
        // one expression, one text: whether it matches, all matches with their groups and places, replaced, split
        "regex" => func!(|a| {
            let (r, t) = (Re::try_new(a[0].string(), &a[1].string())?, a[2].string());
            let g = Re::try_new(a[0].string(), &format!("g{}", a[1].string().replace(['g', 'y'], "")))?;
            let all: Vec<Value> = g.iter(&t).iter().map(|m| arr![m.index16(), m.value()]).collect();
            Ok(obj! { "test" => r.test(&t), "all" => all, "replaced" => g.replace(&t, "<$1|$&>"), "split" => g.split(&t).into_iter().map(Value::from).collect::<Vec<_>>() })
        }),
        "escape" => func!(|a| Ok(re::escape(&a[0].string()).into())),
        // callbacks, promises, order of the turns
        "each" => func!(|a| { for (i, x) in a[0].iter().iter().enumerate() { a[1].invoke(&[x.clone(), i.into()])?; } Ok(Undefined) }),
        "relay" => async_func!(|a| {
            let log = a[0].clone();
            log.push("in");
            let x = aw(a[1].call("ask", &["one".into()])?).await?;
            log.push(x);
            match aw(a[1].call("fail", &[])?).await { Ok(_) => log.push("no error"), Err(e) => log.push(e.get("message")) }
            aw(5).await?;
            log.push("after a value");
            aw(a[2].invoke(&[20.into()])?).await?;
            log.push("slept");
            aw(race(vec![sleep(30.0), a[1].call("ask", &["two".into()])?])).await
        }),
        // so many numbers from a thread of its own, one after the other, then what `work` makes of the last one
        "far" => async_func!(|a| {
            let (n, seen) = (a[0].num() as u32, a[1].clone());
            let end = Promise::new();
            let port = far::port({
                let end = end.clone();
                move |i: u32| {
                    if let Err(e) = seen.invoke(&[i.into()]) {
                        end.reject(e);
                    } else if i + 1 == n {
                        end.resolve(i);
                    }
                }
            });
            std::thread::spawn(move || (0..n).for_each(|i| port.send(i)));
            let last = aw(end).await?.num();
            aw(far::work(move || last * 2.0, |x| if x > 100.0 { Err(Value::error("Error", "too much")) } else { Ok(x.into()) })).await
        }),
        "panics" => func!(|_a| panic!("on purpose")),
        "counter" => func!(|_a| {
            let o = Obj::new();
            o.set("count", 0);
            o.set("add", func!([o] |a| { o.set("count", o.get("count").num() + a[0].un(1).num()); Ok(o.get("count")) }));
            o.getter("double", func!([o] |_a| Ok((o.get("count").num() * 2.0).into())));
            Ok(o.into())
        }),
    }
}
