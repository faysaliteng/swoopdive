//! Hearing and speaking for SwoopDive, without Electron: the process that does it (`worker`), and what the app needs to start it and to fetch the speech library (`app`).
pub mod pipe;
#[cfg(feature = "worker")]
pub mod c_api;
#[cfg(feature = "worker")]
mod engines;
#[cfg(feature = "worker")]
mod sounds;
#[cfg(feature = "worker")]
pub mod unsigned;
#[cfg(feature = "worker")]
pub mod worker;
#[cfg(feature = "app")]
pub mod app;
#[cfg(feature = "app")]
pub mod library;
