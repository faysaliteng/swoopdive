//! One connection that follows no redirect by itself. No cookie goes along, no language and no version, only the name SwoopDive; the system's proxy is used.
use crate::updates::{Ask, Body, Cut, Reply, Wait};
use std::future::Future;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::runtime::Runtime;

pub struct Net { client: reqwest::Client, rt: Arc<Runtime> }
impl Net {
    pub fn new() -> Result<Self, String> {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().map_err(|e| e.to_string())?;
        let client = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).user_agent(crate::NAME).referer(false).build().map_err(|e| e.to_string())?; Ok(Net { client, rt: Arc::new(rt) })
    }
}
/// Waits for something, looks four times a second whether the user has stopped it, and gives up when nothing comes for too long.
fn wait<T>(rt: &Runtime, w: &Wait, f: impl Future<Output = Result<T, reqwest::Error>>) -> Result<T, Cut> {
    rt.block_on(async { tokio::pin!(f); let end = Instant::now() + w.silent; loop { if (w.stopped)() { return Err(Cut::Stopped); } match tokio::time::timeout(Duration::from_millis(250), &mut f).await { Ok(Ok(v)) => return Ok(v), Ok(Err(_)) => return Err(Cut::Gone), Err(_) if Instant::now() >= end => return Err(Cut::Late), Err(_) => {} } } })
}
struct Stream { r: reqwest::Response, rt: Arc<Runtime> }
impl Body for Stream { fn next(&mut self, w: &Wait) -> Result<Option<Vec<u8>>, Cut> { let rt = self.rt.clone(); wait(&rt, w, self.r.chunk()).map(|c| c.map(|b| b.to_vec())) } }
impl Ask for Net {
    fn ask(&self, url: &str, headers: &[(&str, String)], w: &Wait) -> Result<Reply, Cut> {
        let mut q = self.client.get(url).header("accept-language", "en"); for (k, v) in headers { q = q.header(*k, v); } let r = wait(&self.rt, w, q.send())?;
        let headers = r.headers().iter().map(|(k, v)| (k.as_str().to_string(), String::from_utf8_lossy(v.as_bytes()).into_owned())).collect(); Ok(Reply { status: r.status().as_u16(), headers, body: Box::new(Stream { r, rt: self.rt.clone() }) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    /// A small server that answers each question with the next of `answers` and keeps what it was asked.
    fn server(answers: Vec<(&'static str, u64)>) -> (String, std::thread::JoinHandle<Vec<String>>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap(); let at = format!("http://{}", l.local_addr().unwrap());
        (at, std::thread::spawn(move || answers.into_iter().map(|(a, hold)| { let (mut c, _) = l.accept().unwrap(); let mut b = [0; 4096]; let n = c.read(&mut b).unwrap(); c.write_all(a.as_bytes()).unwrap(); c.flush().unwrap(); std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(hold)); drop(c); }); String::from_utf8_lossy(&b[..n]).to_lowercase() }).collect()))
    }
    #[test]
    fn it_says_its_name_and_nothing_more_and_hands_a_redirect_back() {
        let (at, asked) = server(vec![("HTTP/1.1 302 Found\r\nlocation: http://elsewhere.example/\r\nset-cookie: a=b\r\ncontent-length: 0\r\nconnection: close\r\n\r\n", 0), ("HTTP/1.1 200 OK\r\ncontent-length: 5\r\nconnection: close\r\n\r\nhello", 0)]); let net = Net::new().unwrap(); let no = || false; let w = Wait { silent: Duration::from_secs(9), stopped: &no };
        let r = net.ask(&at, &[("range", "bytes=5-".into())], &w).unwrap(); assert_eq!((r.status, r.header("Location")), (302, "http://elsewhere.example/")); let mut r = net.ask(&at, &[], &w).unwrap(); assert_eq!(r.body.next(&w).unwrap().unwrap(), b"hello"); assert!(r.body.next(&w).unwrap().is_none());
        let asked = asked.join().unwrap(); let mut names: Vec<_> = asked[0].lines().skip(1).filter_map(|l| l.split_once(": ")).filter(|(k, _)| *k != "host").collect(); names.sort(); assert_eq!(names, [("accept", "*/*"), ("accept-language", "en"), ("range", "bytes=5-"), ("user-agent", "swoopdive")]); assert!(!asked[1].contains("cookie"));
    }
    #[test]
    fn a_silent_or_broken_connection_is_told_apart_from_a_stopped_one() {
        let (at, _t) = server(vec![("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhello", 1500), ("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhello", 0), ("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhello", 1500)]); let net = Net::new().unwrap(); let no = || false; let yes = || true; let w = Wait { silent: Duration::from_millis(500), stopped: &no };
        for want in [Cut::Late, Cut::Gone] { let mut r = net.ask(&at, &[], &w).unwrap(); assert_eq!(r.body.next(&w).unwrap().unwrap(), b"hello"); assert_eq!(r.body.next(&w).unwrap_err(), want); }
        let mut r = net.ask(&at, &[], &w).unwrap(); assert_eq!(r.body.next(&Wait { silent: w.silent, stopped: &yes }).unwrap_err(), Cut::Stopped); assert!(net.ask("http://127.0.0.1:9/", &[], &w).is_err());
    }
}
