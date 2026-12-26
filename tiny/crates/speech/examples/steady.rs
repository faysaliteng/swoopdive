//! The worker with a clock that only counts how often it is asked. app/lib/ears.js looks at a sentence more seldom when the last look took long, so what it sees depends on how busy the computer is; without that, test/fixed.js can hold two
//! workers side by side. test/port.js does the same for the one in Node (STEADY=1).
fn main() { let _ = swoopdive_speech::worker::BEFORE.set("{ let n = 1; Date.now = () => ++n; }"); swoopdive_speech::worker::main(std::env::args_os().skip(1)) }
