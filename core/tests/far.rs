//! What a thread of its own sends comes back in order, on the thread of the logic, also while nobody calls.
use std::cell::RefCell;
use std::rc::Rc;
use std::time::Duration;
use swoopdive_core::{arr, js::*};

#[test]
fn from_another_thread() {
    let host = Rc::new(Alone::default());
    set_host(host.clone());
    let (seen, end) = (Rc::new(RefCell::new(vec![])), Promise::new());
    let port = far::port({
        let (seen, end) = (seen.clone(), end.clone());
        move |t: String| {
            seen.borrow_mut().push(t.clone());
            if t == "end" {
                end.resolve(seen.borrow().len());
            }
        }
    });
    std::thread::spawn(move || {
        for i in 0..100 {
            port.send(i.to_string());
        }
        std::thread::sleep(Duration::from_millis(20));
        port.send("end".into());
    });
    assert_eq!(host.run_until(&end.into()).unwrap(), 101.0);
    assert!(seen.borrow().iter().take(100).enumerate().all(|(i, t)| *t == i.to_string()));
    assert!(host.run_until(&far::work(|| panic!("in the thread"), |_: ()| Ok(Null))).is_err());
}
#[test]
fn turns_as_in_javascript() {
    let host = Rc::new(Alone::default());
    set_host(host.clone());
    let log = arr![];
    let say = |t: &'static str, n: usize| {
        let log = log.clone();
        spawn(async move {
            for i in 0..n {
                log.push(format!("{t}{i}"));
                aw(Undefined).await?;
            }
            Ok(Undefined)
        })
    };
    let both = all(vec![say("a", 3), say("b", 2)]);
    log.push("now");
    host.run_until(&both).unwrap();
    assert_eq!(log.string(), "a0,b0,now,a1,b1,a2".into());
}
