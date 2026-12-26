//! JavaScript's ways in Rust. Everything a port needs comes with `use crate::js::*;`.
#[macro_use]
mod macros;
pub mod date;
pub mod events;
pub mod far;
pub mod fs;
pub mod host;
pub mod json;
pub mod num;
pub mod os;
pub mod programs;
pub mod promise;
pub mod re;
pub mod s;
mod value;

pub use date::Date;
pub use events::Emitter;
pub use host::{Alone, Host, HostKind, HostObj, builtin, clear, global, host, module, now, random, set_host, set_interval, set_timeout};
pub use promise::{Promise, all, aw, race, sleep, spawn, tick};
pub use re::{Caps, Re};
pub use std::cell::{Cell, RefCell};
pub use std::rc::Rc;
pub use value::Value::{Bool, Null, Undefined};
pub use value::{Args, Arr, Func, Obj, Prop, R, Value, type_error};

/// `TABLE[key]` of an object whose values are texts
pub fn pick(table: &'static [(&'static str, &'static str)], key: &str) -> Option<&'static str> {
    table.iter().find(|x| x.0 == key).map(|x| x.1)
}
