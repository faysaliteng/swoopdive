//! What the app keeps sealed, and the folder of the Electron version: crates/seal does the work, this only hands it on. The operations stand at `swoopdive_seal::call`.
use crate::wire::{Answer, Fault};
use serde_json::Value;

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer { swoopdive_seal::call(op, a, body).map_err(|f| Fault::new(f.code, f.message)) }
