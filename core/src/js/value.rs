//! A value as JavaScript has it. Where a function of the core is clear about what it takes, it should take `&str`, `f64` and so on; `Value` is for what comes in many shapes, and for the edge.
use super::{HostObj, Promise, Re, num, s};
use indexmap::IndexMap;
use std::cell::{Cell, OnceCell, RefCell};
use std::ops::Index;
use std::rc::Rc;

/// What a function gives back; the error is the value that was thrown.
pub type R<T = Value> = Result<T, Value>;

#[derive(Clone, Default)]
pub enum Value {
    #[default]
    Undefined,
    Null,
    Bool(bool),
    Num(f64),
    Str(Rc<str>),
    Arr(Arr),
    Obj(Obj),
    Func(Func),
    Promise(Promise),
    Regex(Rc<Re>),
    Bytes(Rc<[u8]>),
    /// Something that lives in the host: under Node a real object of JavaScript (an array, a Map, a signal, a function of a test). It is not copied: what is read is what stands there now, and what is set is seen there.
    Host(Rc<dyn HostObj>),
}

/// An array. Shared, as in JavaScript: a clone is the same array.
#[derive(Clone, Default)]
pub struct Arr(pub(crate) Rc<ArrData>);
#[derive(Default)]
pub struct ArrData {
    items: RefCell<Vec<Value>>,
    pub twin: OnceCell<Rc<dyn HostObj>>,
}
/// An object with its keys in order. Shared, as in JavaScript: a clone is the same object.
#[derive(Clone, Default)]
pub struct Obj(pub(crate) Rc<ObjData>);
#[derive(Default)]
pub struct ObjData {
    map: RefCell<IndexMap<Rc<str>, Prop>>,
    /// "" for a plain one, "Error", "TypeError" …
    class: RefCell<Rc<str>>,
    frozen: Cell<bool>,
    /// Once the host has seen this object, it lives there and this one only points to it: both sides always see the same.
    pub twin: OnceCell<Rc<dyn HostObj>>,
}
#[derive(Clone)]
pub enum Prop {
    Val(Value),
    Get(Func),
}
/// A function. A clone is the same function.
#[derive(Clone)]
pub struct Func(pub(crate) Rc<FuncData>);
pub struct FuncData {
    pub f: Box<dyn Fn(&Args) -> R>,
    pub twin: RefCell<Option<Rc<dyn std::any::Any>>>,
}

/// What a function was called with. `a[2]` is undefined when it was called with two.
#[derive(Clone, Default)]
pub struct Args {
    pub this: Value,
    pub args: Rc<[Value]>,
}
static UNDEF: Undef = Undef(Value::Undefined);
struct Undef(Value);
unsafe impl Sync for Undef {} // it holds nothing but `Undefined`
impl Args {
    pub fn new(this: Value, args: &[Value]) -> Self {
        Args { this, args: args.into() }
    }
    pub fn len(&self) -> usize {
        self.args.len()
    }
    pub fn is_empty(&self) -> bool {
        self.args.is_empty()
    }
    /// `...rest` from the i-th on
    pub fn rest(&self, i: usize) -> Vec<Value> {
        self.args.iter().skip(i).cloned().collect()
    }
}
impl Index<usize> for Args {
    type Output = Value;
    fn index(&self, i: usize) -> &Value {
        self.args.get(i).unwrap_or(&UNDEF.0)
    }
}

impl Func {
    pub fn new(f: impl Fn(&Args) -> R + 'static) -> Self {
        Func(Rc::new(FuncData { f: Box::new(f), twin: RefCell::new(None) }))
    }
    pub fn call(&self, args: &Args) -> R {
        (self.0.f)(args)
    }
    pub fn twin(&self) -> &RefCell<Option<Rc<dyn std::any::Any>>> {
        &self.0.twin
    }
}

impl Arr {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn from_vec(v: Vec<Value>) -> Self {
        Arr(Rc::new(ArrData { items: RefCell::new(v), twin: OnceCell::new() }))
    }
    pub fn push(&self, v: impl Into<Value>) {
        let v = v.into();
        match self.0.twin.get() {
            Some(t) => {
                let _ = t.set(&t.len().to_string(), v);
            }
            None => self.0.items.borrow_mut().push(v),
        }
    }
    pub fn len(&self) -> usize {
        self.0.twin.get().map_or_else(|| self.0.items.borrow().len(), |t| t.len())
    }
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
    pub fn at(&self, i: usize) -> Value {
        match self.0.twin.get() {
            Some(t) => t.at(i),
            None => self.0.items.borrow().get(i).cloned().unwrap_or_default(),
        }
    }
    pub fn set(&self, i: usize, v: impl Into<Value>) {
        let v = v.into();
        match self.0.twin.get() {
            Some(t) => {
                let _ = t.set(&i.to_string(), v);
            }
            None => {
                let mut items = self.0.items.borrow_mut();
                if i >= items.len() {
                    items.resize(i + 1, Value::Undefined);
                }
                items[i] = v;
            }
        }
    }
    pub fn to_vec(&self) -> Vec<Value> {
        match self.0.twin.get() {
            Some(t) => (0..t.len()).map(|i| t.at(i)).collect(),
            None => self.0.items.borrow().clone(),
        }
    }
    /// Changes the array itself, as `splice`, `sort`, `shift`, `pop` do: `a.edit(|v| v.remove(0))`.
    pub fn edit<T>(&self, f: impl FnOnce(&mut Vec<Value>) -> T) -> T {
        match self.0.twin.get() {
            Some(t) => {
                let mut v = self.to_vec();
                let r = f(&mut v);
                for (i, x) in v.iter().enumerate() {
                    let _ = t.set(&i.to_string(), x.clone());
                }
                let _ = t.set("length", Value::Num(v.len() as f64));
                r
            }
            None => {
                let mut v = std::mem::take(&mut *self.0.items.borrow_mut());
                let r = f(&mut v);
                *self.0.items.borrow_mut() = v;
                r
            }
        }
    }
    pub fn same(&self, o: &Arr) -> bool {
        Rc::ptr_eq(&self.0, &o.0)
    }
    pub fn data(&self) -> &Rc<ArrData> {
        &self.0
    }
    pub fn moved(&self) {
        self.0.items.borrow_mut().clear();
    }
}

/// "0", "17": such keys stand in front, in the order of their numbers
fn array_index(k: &str) -> Option<u32> {
    if k.is_empty() || k.len() > 10 || (k.len() > 1 && k.starts_with('0')) || !k.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    k.parse::<u32>().ok().filter(|n| *n != u32::MAX)
}

impl Obj {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn with_class(class: &str) -> Self {
        let o = Self::default();
        *o.0.class.borrow_mut() = class.into();
        o
    }
    pub fn class(&self) -> Rc<str> {
        self.0.class.borrow().clone()
    }
    /// The property; a getter is called. What a getter throws is lost here: `try_get` keeps it.
    pub fn get(&self, k: &str) -> Value {
        self.try_get(k).unwrap_or_default()
    }
    pub fn try_get(&self, k: &str) -> R {
        if let Some(t) = self.0.twin.get() {
            return t.get(k);
        }
        let p = self.0.map.borrow().get(k).cloned();
        match p {
            Some(Prop::Val(v)) => Ok(v),
            Some(Prop::Get(f)) => f.call(&Args::new(Value::Obj(self.clone()), &[])),
            None => Ok(Value::Undefined),
        }
    }
    pub fn set(&self, k: &str, v: impl Into<Value>) {
        let v = v.into();
        if let Some(t) = self.0.twin.get() {
            let _ = t.set(k, v);
            return;
        }
        if self.0.frozen.get() {
            return;
        }
        let mut m = self.0.map.borrow_mut();
        match m.get_mut(k) {
            Some(p) => *p = Prop::Val(v),
            None => {
                m.insert(k.into(), Prop::Val(v));
            }
        }
    }
    /// `get name() { … }`
    pub fn getter(&self, k: &str, f: Func) {
        self.0.map.borrow_mut().insert(k.into(), Prop::Get(f));
    }
    pub fn has(&self, k: &str) -> bool {
        self.0.twin.get().map_or_else(|| self.0.map.borrow().contains_key(k), |t| t.has(k))
    }
    pub fn delete(&self, k: &str) {
        match self.0.twin.get() {
            Some(t) => t.delete(k),
            None => {
                self.0.map.borrow_mut().shift_remove(k);
            }
        }
    }
    pub fn keys(&self) -> Vec<Rc<str>> {
        if let Some(t) = self.0.twin.get() {
            return t.keys();
        }
        let m = self.0.map.borrow();
        if !m.keys().any(|k| array_index(k).is_some()) {
            return m.keys().cloned().collect();
        }
        let mut n: Vec<(u32, Rc<str>)> = m.keys().filter_map(|k| Some((array_index(k)?, k.clone()))).collect();
        n.sort_by_key(|x| x.0);
        n.into_iter().map(|x| x.1).chain(m.keys().filter(|k| array_index(k).is_none()).cloned()).collect()
    }
    /// Object.freeze
    pub fn freeze(&self) {
        self.0.frozen.set(true);
    }
    pub fn is_frozen(&self) -> bool {
        self.0.frozen.get()
    }
    /// For the host only: what stands in it, getters as they are. The host sorts the keys itself.
    pub fn props(&self) -> Vec<(Rc<str>, Prop)> {
        self.0.map.borrow().iter().map(|(k, p)| (k.clone(), p.clone())).collect()
    }
    pub fn same(&self, o: &Obj) -> bool {
        Rc::ptr_eq(&self.0, &o.0)
    }
    pub fn data(&self) -> &Rc<ObjData> {
        &self.0
    }
    pub fn moved(&self) {
        self.0.map.borrow_mut().clear();
    }
}

pub fn type_error(m: impl AsRef<str>) -> Value {
    Value::error("TypeError", m)
}

impl Value {
    /// `new Error(message)`; `kind` is "Error", "TypeError", "RangeError", "SyntaxError" or a name of your own
    pub fn error(kind: &str, message: impl AsRef<str>) -> Value {
        let o = Obj::with_class(kind);
        o.set("message", message.as_ref());
        Value::Obj(o)
    }
    pub fn str(t: impl AsRef<str>) -> Value {
        Value::Str(t.as_ref().into())
    }
    pub fn is_undefined(&self) -> bool {
        matches!(self, Value::Undefined)
    }
    pub fn is_null(&self) -> bool {
        matches!(self, Value::Null)
    }
    /// `v == null`
    pub fn is_nullish(&self) -> bool {
        matches!(self, Value::Undefined | Value::Null)
    }
    /// `if (v)`
    pub fn truthy(&self) -> bool {
        match self {
            Value::Undefined | Value::Null => false,
            Value::Bool(b) => *b,
            Value::Num(n) => *n != 0.0 && !n.is_nan(),
            Value::Str(t) => !t.is_empty(),
            _ => true,
        }
    }
    /// `v || other`
    pub fn or(&self, other: impl Into<Value>) -> Value {
        if self.truthy() { self.clone() } else { other.into() }
    }
    /// `v ?? other`
    pub fn nn(&self, other: impl Into<Value>) -> Value {
        if self.is_nullish() { other.into() } else { self.clone() }
    }
    /// The default of a parameter or of `{ a = 1 } = {}`: only for undefined, not for null
    pub fn un(&self, other: impl Into<Value>) -> Value {
        if self.is_undefined() { other.into() } else { self.clone() }
    }
    pub fn type_of(&self) -> &'static str {
        match self {
            Value::Undefined => "undefined",
            Value::Bool(_) => "boolean",
            Value::Num(_) => "number",
            Value::Str(_) => "string",
            Value::Func(_) => "function",
            Value::Host(h) => h.kind().type_of(),
            _ => "object",
        }
    }
    pub fn is_func(&self) -> bool {
        self.type_of() == "function"
    }
    pub fn is_array(&self) -> bool {
        match self {
            Value::Arr(_) => true,
            Value::Host(h) => h.kind() == super::HostKind::Array,
            _ => false,
        }
    }
    /// not null and `typeof v === 'object'`
    pub fn is_object(&self) -> bool {
        !self.is_null() && self.type_of() == "object"
    }
    /// The text when it is one (`typeof v === 'string'`)
    pub fn as_str(&self) -> Option<Rc<str>> {
        match self {
            Value::Str(t) => Some(t.clone()),
            _ => None,
        }
    }
    pub fn as_num(&self) -> Option<f64> {
        match self {
            Value::Num(n) => Some(*n),
            _ => None,
        }
    }
    /// `String(v)`
    pub fn string(&self) -> Rc<str> {
        match self {
            Value::Undefined => "undefined".into(),
            Value::Null => "null".into(),
            Value::Bool(b) => if *b { "true" } else { "false" }.into(),
            Value::Num(n) => num::to_str(*n).into(),
            Value::Str(t) => t.clone(),
            Value::Arr(_) => self.iter().iter().map(|v| if v.is_nullish() { "".into() } else { v.string() }).collect::<Vec<_>>().join(",").into(),
            Value::Obj(o) if !o.class().is_empty() => {
                let n = o.get("name").un(&*o.class()).string();
                let m = o.get("message").un("").string();
                if m.is_empty() { n } else { format!("{n}: {m}").into() }
            }
            Value::Obj(_) => "[object Object]".into(),
            Value::Func(_) => "function () { [native code] }".into(),
            Value::Promise(_) => "[object Promise]".into(),
            Value::Regex(r) => format!("/{}/{}", r.source, r.flags).into(),
            Value::Bytes(b) => String::from_utf8_lossy(b).into(),
            Value::Host(h) => h.string(),
        }
    }
    /// `String(v || '')`, which this code writes everywhere
    pub fn text(&self) -> Rc<str> {
        if self.truthy() { self.string() } else { "".into() }
    }
    /// `Number(v)`
    pub fn num(&self) -> f64 {
        match self {
            Value::Undefined => f64::NAN,
            Value::Null => 0.0,
            Value::Bool(b) => *b as u8 as f64,
            Value::Num(n) => *n,
            Value::Str(t) => num::parse(t),
            Value::Host(h) => h.num(),
            Value::Arr(_) | Value::Regex(_) => num::parse(&self.string()),
            _ => f64::NAN,
        }
    }
    /// `v.key`, `v?.key`: undefined where there is none, also on null and undefined. Where JavaScript would throw and a test wants that, `need`.
    pub fn get(&self, k: &str) -> Value {
        self.try_get(k).unwrap_or_default()
    }
    pub fn try_get(&self, k: &str) -> R {
        Ok(match self {
            Value::Obj(o) => {
                if &*o.class() != "" && k == "name" && !o.has("name") {
                    return Ok(Value::Str(o.class()));
                }
                o.try_get(k)?
            }
            Value::Host(h) => h.get(k)?,
            Value::Arr(a) => match (k, array_index(k)) {
                ("length", _) => Value::Num(a.len() as f64),
                (_, Some(i)) => a.at(i as usize),
                _ => Value::Undefined,
            },
            Value::Str(t) => match (k, array_index(k)) {
                ("length", _) => Value::Num(s::len(t) as f64),
                (_, Some(i)) => s::at(t, i as i64).map_or(Value::Undefined, Value::from),
                _ => Value::Undefined,
            },
            Value::Bytes(b) if k == "length" => Value::Num(b.len() as f64),
            _ => Value::Undefined,
        })
    }
    /// `v.key`, with the TypeError of JavaScript when v is null or undefined
    pub fn need(&self, k: &str) -> R {
        if self.is_nullish() { Err(type_error(format!("Cannot read properties of {} (reading '{k}')", self.string()))) } else { self.try_get(k) }
    }
    /// `v.a.b.c` without a throw: `v.path("a.b.c")`
    pub fn path(&self, p: &str) -> Value {
        p.split('.').fold(self.clone(), |v, k| v.get(k))
    }
    pub fn set(&self, k: &str, v: impl Into<Value>) {
        match self {
            Value::Obj(o) => o.set(k, v),
            Value::Arr(a) => {
                if let Some(i) = array_index(k) {
                    a.set(i as usize, v)
                }
            }
            Value::Host(h) => {
                let _ = h.set(k, v.into());
            }
            _ => {}
        }
    }
    /// `k in v` for an object of one's own (Object.hasOwn)
    pub fn has(&self, k: &str) -> bool {
        match self {
            Value::Obj(o) => o.has(k),
            Value::Host(h) => h.has(k),
            Value::Arr(a) => array_index(k).is_some_and(|i| (i as usize) < a.len()),
            _ => false,
        }
    }
    pub fn delete(&self, k: &str) {
        match self {
            Value::Obj(o) => o.delete(k),
            Value::Host(h) => h.delete(k),
            _ => {}
        }
    }
    /// Object.keys
    pub fn keys(&self) -> Vec<Rc<str>> {
        match self {
            Value::Obj(o) if o.class().is_empty() => o.keys(),
            Value::Obj(o) => o.keys().into_iter().filter(|k| &**k != "message").collect(),
            Value::Host(h) => h.keys(),
            Value::Arr(a) => (0..a.len()).map(|i| i.to_string().into()).collect(),
            Value::Str(t) => (0..s::len(t)).map(|i| i.to_string().into()).collect(),
            _ => vec![],
        }
    }
    /// Object.entries
    pub fn entries(&self) -> Vec<(Rc<str>, Value)> {
        self.keys().into_iter().map(|k| (k.clone(), self.get(&k))).collect()
    }
    /// `{ ...v }`, with more keys behind it: `v.spread(&[&other])`
    pub fn spread(&self, more: &[&Value]) -> Value {
        let o = Obj::new();
        for v in std::iter::once(self).chain(more.iter().copied()) {
            for (k, x) in v.entries() {
                o.set(&k, x);
            }
        }
        Value::Obj(o)
    }
    /// `.length` of an array or a text; 0 where there is none
    pub fn len(&self) -> usize {
        match self {
            Value::Arr(a) => a.len(),
            Value::Str(t) => s::len(t),
            Value::Host(h) => h.len(),
            Value::Bytes(b) => b.len(),
            _ => 0,
        }
    }
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
    /// `v[i]`
    pub fn at(&self, i: usize) -> Value {
        match self {
            Value::Arr(a) => a.at(i),
            Value::Host(h) => h.at(i),
            Value::Str(t) => s::at(t, i as i64).map_or(Value::Undefined, Value::from),
            _ => Value::Undefined,
        }
    }
    /// The items of an array as they stand now (also `v || []`: nothing for what is no array). A text gives its characters, a Set or Map of the host what `for … of` gives.
    pub fn iter(&self) -> Vec<Value> {
        match self {
            Value::Arr(a) => a.to_vec(),
            Value::Host(h) => h.iter(),
            Value::Str(t) => t.chars().map(|c| Value::from(c.to_string())).collect(),
            _ => vec![],
        }
    }
    pub fn push(&self, v: impl Into<Value>) {
        match self {
            Value::Arr(a) => a.push(v),
            Value::Host(h) => {
                let _ = h.set(&h.len().to_string(), v.into());
            }
            _ => {}
        }
    }
    /// `v(...args)`
    pub fn invoke(&self, args: &[Value]) -> R {
        self.apply(Value::Undefined, args)
    }
    pub fn apply(&self, this: Value, args: &[Value]) -> R {
        match self {
            Value::Func(f) => f.call(&Args::new(this, args)),
            Value::Host(h) => h.call(this, args),
            v => Err(type_error(format!("{} is not a function", v.string()))),
        }
    }
    /// `v.key(...args)`, with v as `this`
    pub fn call(&self, k: &str, args: &[Value]) -> R {
        let f = self.need(k)?;
        if !f.is_func() {
            return Err(type_error(format!("{k} is not a function")));
        }
        f.apply(self.clone(), args)
    }
    /// `v?.key?.(...args)`: undefined when there is no such function
    pub fn call_if(&self, k: &str, args: &[Value]) -> R {
        let f = self.get(k);
        if f.is_func() { f.apply(self.clone(), args) } else { Ok(Value::Undefined) }
    }
    /// The bytes of a Buffer, wherever it lives
    pub fn bytes(&self) -> Option<Rc<[u8]>> {
        match self {
            Value::Bytes(b) => Some(b.clone()),
            Value::Host(h) => h.bytes(),
            _ => None,
        }
    }
    /// A copy that belongs to this side alone, down to the leaves: for data that is read very often (every step into an object of the host costs). Functions, promises and what is no plain data stay as they are.
    pub fn plain(&self) -> Value {
        match self {
            Value::Host(h) => match h.kind() {
                super::HostKind::Array => Value::Arr(Arr::from_vec(h.iter().iter().map(Value::plain).collect())),
                super::HostKind::Object => {
                    let o = Obj::new();
                    for k in h.keys() {
                        let v = h.get(&k).unwrap_or_default().plain();
                        o.set(&k, v);
                    }
                    Value::Obj(o)
                }
                _ => self.clone(),
            },
            Value::Arr(a) => Value::Arr(Arr::from_vec(a.to_vec().iter().map(Value::plain).collect())),
            Value::Obj(o) if o.class().is_empty() => {
                let c = Obj::new();
                for k in o.keys() {
                    c.set(&k, o.get(&k).plain());
                }
                Value::Obj(c)
            }
            v => v.clone(),
        }
    }
}

/// `===`
impl PartialEq for Value {
    fn eq(&self, o: &Value) -> bool {
        match (self, o) {
            (Value::Undefined, Value::Undefined) | (Value::Null, Value::Null) => true,
            (Value::Bool(a), Value::Bool(b)) => a == b,
            (Value::Num(a), Value::Num(b)) => a == b,
            (Value::Str(a), Value::Str(b)) => a == b,
            (Value::Arr(a), Value::Arr(b)) => a.same(b),
            (Value::Obj(a), Value::Obj(b)) => a.same(b),
            (Value::Func(a), Value::Func(b)) => Rc::ptr_eq(&a.0, &b.0),
            (Value::Regex(a), Value::Regex(b)) => Rc::ptr_eq(a, b),
            (Value::Bytes(a), Value::Bytes(b)) => Rc::ptr_eq(a, b),
            (Value::Promise(a), Value::Promise(b)) => a.same(b),
            (Value::Host(a), Value::Host(b)) => a.same(&**b),
            (Value::Obj(a), Value::Host(b)) | (Value::Host(b), Value::Obj(a)) => a.0.twin.get().is_some_and(|t| t.same(&**b)),
            (Value::Arr(a), Value::Host(b)) | (Value::Host(b), Value::Arr(a)) => a.0.twin.get().is_some_and(|t| t.same(&**b)),
            _ => false,
        }
    }
}
impl PartialEq<str> for Value {
    fn eq(&self, o: &str) -> bool {
        matches!(self, Value::Str(t) if &**t == o)
    }
}
impl PartialEq<&str> for Value {
    fn eq(&self, o: &&str) -> bool {
        self == *o
    }
}
impl PartialEq<f64> for Value {
    fn eq(&self, o: &f64) -> bool {
        matches!(self, Value::Num(n) if n == o)
    }
}
impl PartialEq<bool> for Value {
    fn eq(&self, o: &bool) -> bool {
        matches!(self, Value::Bool(b) if b == o)
    }
}

macro_rules! from {
    ($($t:ty: $v:ident => $e:expr),* $(,)?) => { $( impl From<$t> for Value { fn from($v: $t) -> Value { $e } } )* };
}
from! {
    &str: v => Value::Str(v.into()), String: v => Value::Str(v.into()), &String: v => Value::Str(v.as_str().into()), Rc<str>: v => Value::Str(v), std::borrow::Cow<'_, str>: v => Value::Str(v.as_ref().into()), char: v => Value::Str(v.to_string().into()),
    bool: v => Value::Bool(v), f64: v => Value::Num(v), i32: v => Value::Num(v as f64), i64: v => Value::Num(v as f64), u32: v => Value::Num(v as f64), u64: v => Value::Num(v as f64), usize: v => Value::Num(v as f64),
    Arr: v => Value::Arr(v), Obj: v => Value::Obj(v), Func: v => Value::Func(v), Promise: v => Value::Promise(v), &Value: v => v.clone(), (): _v => Value::Undefined,
}
impl<T: Into<Value>> From<Vec<T>> for Value {
    fn from(v: Vec<T>) -> Value {
        Value::Arr(Arr::from_vec(v.into_iter().map(Into::into).collect()))
    }
}
/// None is undefined; where JavaScript has null, write it: `x.map_or(Null, Value::from)`
impl<T: Into<Value>> From<Option<T>> for Value {
    fn from(v: Option<T>) -> Value {
        v.map_or(Value::Undefined, Into::into)
    }
}
impl std::fmt::Debug for Value {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Value::Str(t) => write!(f, "{t:?}"),
            v if v.is_object() => write!(f, "{}", super::json::stringify(v, 0).unwrap_or_else(|| v.string().to_string())),
            v => write!(f, "{}", v.string()),
        }
    }
}
impl std::fmt::Display for Value {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.string())
    }
}
