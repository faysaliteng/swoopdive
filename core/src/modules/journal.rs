//! SwoopDive audit journal: one JSON line per look or action, under the host's data folder
//! (AUTOBOT_HOME, default ~/.autobot/swoopdive). It records what was seen (app, element count) and
//! what was done (element, how, where), never typed text or screen pixels. 0700 folder, 0600 file,
//! rotated once at `maxBytes`.
//!
//! Privacy: entries expire — anything older than `ttlDays`
//! is dropped the first time the journal is touched in a process, and once an hour from then on (`ttlDays` may be a function,
//! when the user can change it) — and a host may pass a `cipher`
//! (`{ encrypt(text) → text, decrypt(text) → text }`, e.g. the OS keychain-backed string encryption) so the
//! lines rest encrypted on disk. Without a cipher the lines are plain JSON.
use crate::js::*;

pub fn default_dir() -> R {
    module("home").call("folder", &[])
}

struct Journal {
    folder: Rc<str>,
    file: String,
    max: f64,
    ttl: Value,
    cipher: Value,
    now: Value,
    looked: Cell<f64>,
}
impl Journal {
    fn new(o: &Value) -> R<Self> {
        let folder = o.get("dir");
        let folder = if folder.truthy() { folder } else { default_dir()? }.string();
        Ok(Journal { file: fs::join(&folder, "journal.jsonl"), folder, max: o.get("maxBytes").un(5 * 1024 * 1024).num(), ttl: o.get("ttlDays").un(7), cipher: o.get("cipher"), now: o.get("now"), looked: Cell::new(f64::NEG_INFINITY) })
    }
    fn now(&self) -> R<f64> {
        if self.now.is_undefined() { Ok(now()) } else { self.now.invoke(&[]).map(|v| v.num()) }
    }
    fn lasts(&self) -> R<f64> {
        let d = if self.ttl.is_func() { self.ttl.invoke(&[])? } else { self.ttl.clone() }.num();
        Ok(if d.is_nan() { 0.0 } else { d })
    }
    fn encrypts(&self) -> bool {
        self.cipher.get("encrypt").is_func()
    }
    fn enc(&self, t: Value) -> R<String> {
        if self.encrypts() { Ok(format!("enc:{}", self.cipher.call("encrypt", &[t])?)) } else { Ok(t.string().to_string()) }
    }
    fn dec(&self, line: &str) -> Rc<str> {
        match line.strip_prefix("enc:") {
            None => line.into(),
            Some(x) if self.cipher.get("decrypt").is_func() => self.cipher.call("decrypt", &[x.into()]).map_or("".into(), |v| v.string()),
            Some(_) => "".into(),
        }
    }
    /// Drop entries older than the TTL, and lines before them that cannot be read. They stand in the order of their time, so the first one that stays ends it: a long journal costs nothing.
    fn expire(&self, due: bool) -> R<()> {
        if !due && self.now()? - self.looked.get() < 3600000.0 {
            return Ok(());
        }
        let first = self.looked.get() == f64::NEG_INFINITY;
        self.looked.set(self.now()?);
        let days = self.lasts()?;
        if !(days > 0.0) {
            return Ok(());
        }
        let half = format!("{}.1", self.file);
        if first {
            let _ = fs::rm(&half); // the rotated half is old by definition
        }
        self.drop(&self.file, self.now()? - days * 86400000.0);
        if !first {
            self.drop(&half, self.now()? - days * 86400000.0);
        }
        Ok(())
    }
    fn drop(&self, file: &str, cutoff: f64) {
        let Ok(text) = fs::read(file) else { return };
        let (mut keep, mut dropped) = (String::new(), 0);
        let mut lines = text.split('\n').filter(|l| !l.is_empty());
        while let Some(line) = lines.next() {
            let at = json::parse(&self.dec(line)).map(|e| e.get("at").or(e.get("t")).num());
            if at.is_err() || at.is_ok_and(|at| at != 0.0 && at < cutoff) {
                dropped += 1;
                continue;
            }
            for l in std::iter::once(line).chain(lines.by_ref()) {
                keep.push_str(l);
                keep.push('\n');
            }
        }
        if dropped > 0 {
            let _ = fs::write(file, keep, 0o600, fs::Flag::New);
        }
    }
    fn append(&self, entry: &Value) -> R {
        let Ok(line) = self.enc(json::stringify(entry, 0).into()) else { return Ok(Undefined) }; // the user refused the Keychain: nothing is kept, rather than in the open
        fs::mkdir(&self.folder, 0o700)?;
        self.expire(false)?;
        if fs::stat(&self.file).is_ok_and(|st| st.size > self.max) {
            let _ = fs::rename(&self.file, &format!("{}.1", self.file));
        }
        fs::write(&self.file, format!("{line}\n"), 0o600, fs::Flag::Append)?;
        Ok(Undefined)
    }
    fn tail(&self, limit: f64) -> Vec<Value> {
        let Ok(text) = fs::read(&self.file) else { return vec![] };
        let lines: Vec<&str> = text.split('\n').filter(|l| !l.is_empty()).collect();
        let from = if limit.is_nan() { 0 } else { lines.len().saturating_sub(limit.max(1.0) as usize) };
        lines[from..].iter().filter_map(|l| json::parse(&self.dec(l)).ok().filter(|v| v.truthy())).collect()
    }
}

pub fn create_journal(o: &Value) -> R {
    let j = Rc::new(Journal::new(o)?);
    let out = Obj::new();
    out.set("file", &*j.file);
    out.set("append", func!([j] |a| j.append(&a[0])));
    out.set("tail", func!([j] |a| Ok(j.tail(a[0].un(100).num()).into())));
    out.set("expire", func!([j] |a| j.expire(a[0].un(true).truthy()).map(|_| Undefined)));
    out.set("encrypted", j.encrypts());
    out.getter("ttlDays", func!([j] |_a| Ok(j.lasts()?.into())));
    Ok(out.into())
}

pub fn exports() -> Value {
    obj! {
        "createJournal" => func!(|a| create_journal(&a[0])),
        "defaultDir" => func!(|_a| default_dir()),
    }
}
