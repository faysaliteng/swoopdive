/// `obj! { "a" => 1, "b" => x }`: an object with these keys, in this order.
#[macro_export]
macro_rules! obj {
    ($($k:expr => $v:expr),* $(,)?) => {{ #[allow(unused_mut)] let o = $crate::js::Obj::new(); $( o.set($k, $crate::js::Value::from($v)); )* $crate::js::Value::Obj(o) }};
}
/// `arr![1, "b"]`
#[macro_export]
macro_rules! arr {
    ($($v:expr),* $(,)?) => { $crate::js::Value::Arr($crate::js::Arr::from_vec(vec![$( $crate::js::Value::from($v) ),*])) };
}
/// `re!(r"^a\b", "iu")`: the regular expression literal of JavaScript, the source copied letter by letter. Made at its first use, once.
#[macro_export]
macro_rules! re {
    ($p:expr) => {
        $crate::re!($p, "")
    };
    ($p:expr, $f:expr) => {{
        static R: ::std::sync::LazyLock<$crate::js::Re> = ::std::sync::LazyLock::new(|| $crate::js::Re::new(&$p, $f));
        &*R
    }};
}
/// `throw!("no such {}", x)`: `throw new Error(...)`
#[macro_export]
macro_rules! throw {
    ($($t:tt)*) => { return Err($crate::js::Value::error("Error", format!($($t)*))) };
}
/// A function as a value: `func!(|a| Ok(Value::from(a[0].num() + 1.0)))`. What it takes along from outside is cloned with `[x, y]` in front: `func!([state] |a| ...)`.
#[macro_export]
macro_rules! func {
    ([$($c:ident),* $(,)?] |$a:pat_param| $b:expr) => {{ $( let $c = $c.clone(); )* $crate::js::Func::new(move |$a: &$crate::js::Args| -> $crate::js::R { $b }) }};
    (|$a:pat_param| $b:expr) => { $crate::js::Func::new(move |$a: &$crate::js::Args| -> $crate::js::R { $b }) };
}
/// An async function as a value: `async_func!([state] |a| { let x = aw(a[0].call("go", &[])?).await?; Ok(x) })`. It runs at once up to its first `await`, as in JavaScript.
#[macro_export]
macro_rules! async_func {
    ([$($c:ident),* $(,)?] |$a:ident| $b:expr) => {{ $( let $c = $c.clone(); )* $crate::js::Func::new(move |a: &$crate::js::Args| -> $crate::js::R { #[allow(unused_variables)] let $a = a.clone(); $( #[allow(unused_variables)] let $c = $c.clone(); )* Ok($crate::js::spawn(async move { $b })) }) }};
    (|$a:ident| $b:expr) => { $crate::async_func!([] |$a| $b) };
}
/// Expressions with a name, for the top of a file: `regexes! { GOES = r"^go", "iu"; }`, then `GOES.test(t)`
#[macro_export]
macro_rules! regexes {
    ($($n:ident = $p:expr, $f:expr;)*) => { $( pub static $n: ::std::sync::LazyLock<$crate::js::Re> = ::std::sync::LazyLock::new(|| $crate::js::Re::new(&$p, $f)); )* };
}
/// Tables that are no plain list, as JSON: `tables! { LINES = r#"{"en":…}"#; }`, then `LINES.with(|t| t.path("en.go"))`. Read, never changed.
#[macro_export]
macro_rules! tables {
    ($($n:ident = $j:expr;)*) => { ::std::thread_local! { $( pub static $n: $crate::js::Value = $crate::js::json::parse(&$j).expect("a table of our own"); )* } };
}
