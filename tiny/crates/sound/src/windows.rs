//! Windows: WASAPI. From Windows 10 2004 on it gives the sound of all programs but one and its children, so our own voice is left out (WebView2 is a child of ours); it follows the loudspeakers by itself.
//! Before that: what the usual loudspeakers play, all of it. No permission is needed.
use crate::pipe::{mono, Form};
use crate::{Fail, Feed, Open, System};
use std::mem::{size_of, ManuallyDrop};
use std::sync::{atomic::{AtomicBool, Ordering::SeqCst}, mpsc, Arc};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Media::Audio::*;
use windows::Win32::Media::KernelStreaming::WAVE_FORMAT_EXTENSIBLE;
use windows::Win32::Media::Multimedia::{KSDATAFORMAT_SUBTYPE_IEEE_FLOAT, WAVE_FORMAT_IEEE_FLOAT};
use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, BLOB, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject};
use windows::Win32::System::Variant::VT_BLOB;
use windows_core::{implement, Interface, IUnknown, Ref, Result as Win, HRESULT};

pub struct Windows;
impl System for Windows {
    fn open(&self, feed: Feed) -> Result<Open, Fail> {
        let stop = Arc::new(AtomicBool::new(false)); let (tell, told) = mpsc::channel(); let mine = stop.clone();
        let thread = std::thread::Builder::new().name("swoopdive-wasapi".into()).spawn(move || run(feed, &mine, tell)).map_err(|e| Fail::Other(e.to_string()))?; let held = Held { stop, thread: Some(thread) };
        match told.recv_timeout(Duration::from_secs(15)) { Ok(Ok(own_out)) => Ok(Open { way: if own_out { "WASAPI without SwoopDive" } else { "WASAPI" }, own_out, hold: Box::new(held) }), Ok(Err(e)) => Err(Fail::Other(e)), Err(_) => { held.leave(); Err(Fail::Other("Windows did not answer".into())) } }
    }
}
struct Held { stop: Arc<AtomicBool>, thread: Option<JoinHandle<()>> }
impl Held { /// It hangs in a call of Windows: it ends by itself when that comes back.
    fn leave(mut self) { self.stop.store(true, SeqCst); self.thread.take(); } }
impl Drop for Held { fn drop(&mut self) { self.stop.store(true, SeqCst); if let Some(t) = self.thread.take() { let _ = t.join(); } } }

struct Event(HANDLE);
impl Drop for Event { fn drop(&mut self) { unsafe { let _ = CloseHandle(self.0); } } }
struct Com;
impl Drop for Com { fn drop(&mut self) { unsafe { CoUninitialize(); } } }

/// One open sound. `device`: the loudspeakers it belongs to, when it belongs to some.
struct Sound { client: IAudioClient, take: IAudioCaptureClient, event: Option<Event>, rate: u32, channels: usize, form: Form, device: Option<String> }

fn run(feed: Feed, stop: &AtomicBool, tell: mpsc::Sender<Result<bool, String>>) {
    if let Err(e) = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.ok() { let _ = tell.send(Err(e.to_string())); return; } let _com = Com;
    let s = match without_us().or_else(|_| all()) { Ok(s) => s, Err(e) => { let _ = tell.send(Err(e.message())); return; } };
    if tell.send(Ok(s.device.is_none())).is_err() { return; } // nobody waits any more
    if let Err(e) = hear(&s, &feed, stop) { if e.code() == AUDCLNT_E_DEVICE_INVALIDATED || e.code() == AUDCLNT_E_SERVICE_NOT_RUNNING { feed.changed(); } else { feed.ended(format!("{} ({:#x})", e.message(), e.code().0)); } }
    unsafe { let _ = s.client.Stop(); }
}

/// Without a sound that is played Windows says nothing at all here; the silence is made in pipe.rs.
fn hear(s: &Sound, feed: &Feed, stop: &AtomicBool) -> Win<()> {
    unsafe { s.client.Start()?; } let mut looked = Instant::now();
    while !stop.load(SeqCst) {
        match &s.event { Some(e) => unsafe { WaitForSingleObject(e.0, 50); }, None => std::thread::sleep(Duration::from_millis(15)) }
        loop {
            let n = unsafe { s.take.GetNextPacketSize()? }; if n == 0 || stop.load(SeqCst) { break; } let (mut data, mut frames, mut flags) = (std::ptr::null_mut(), 0u32, 0u32); unsafe { s.take.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?; }
            let n = frames as usize; let x = if data.is_null() || flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 { vec![0.0; n] } else { let b = unsafe { std::slice::from_raw_parts(data, n * s.channels * s.form.size()) }; mono(s.channels, n, |f, c| s.form.at(b, f * s.channels + c)) };
            unsafe { s.take.ReleaseBuffer(frames)?; } if n > 0 { feed.sound(s.rate, x); }
        }
        if let Some(d) = &s.device { if looked.elapsed() >= Duration::from_secs(1) { looked = Instant::now(); if usual().and_then(|u| name(&u)).is_ok_and(|now| now != *d) { feed.changed(); return Ok(()); } } } // headphones were plugged in, or the user chose others
    }
    Ok(())
}

#[implement(IActivateAudioInterfaceCompletionHandler)]
struct Done(mpsc::Sender<()>);
impl IActivateAudioInterfaceCompletionHandler_Impl for Done_Impl { fn ActivateCompleted(&self, _: Ref<IActivateAudioInterfaceAsyncOperation>) -> Win<()> { let _ = self.0.send(()); Ok(()) } }

fn without_us() -> Win<Sound> {
    let mut wish = AUDIOCLIENT_ACTIVATION_PARAMS { ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK, Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 { ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS { TargetProcessId: std::process::id(), ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE } } };
    let mut say = ManuallyDrop::new(PROPVARIANT::default()); // it points to `wish`, which is ours: nobody else may free it
    unsafe { let v = &mut *say.Anonymous.Anonymous; v.vt = VT_BLOB; v.Anonymous.blob = BLOB { cbSize: size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32, pBlobData: (&mut wish as *mut AUDIOCLIENT_ACTIVATION_PARAMS).cast() }; }
    let (tell, told) = mpsc::channel(); let done: IActivateAudioInterfaceCompletionHandler = Done(tell).into();
    let client: IAudioClient = unsafe {
        let op = ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, &IAudioClient::IID, Some(&*say as *const PROPVARIANT), &done)?; if told.recv_timeout(Duration::from_secs(5)).is_err() { std::mem::forget(op); return Err(HRESULT(0x800705B4u32 as i32).into()); } // no answer in time
        let (mut r, mut got) = (HRESULT(0), None::<IUnknown>); op.GetActivateResult(&mut r, &mut got)?; r.ok()?; got.ok_or_else(|| windows_core::Error::from(HRESULT(0x80004003u32 as i32)))?.cast()?
    };
    let f = WAVEFORMATEX { wFormatTag: WAVE_FORMAT_IEEE_FLOAT as u16, nChannels: 2, nSamplesPerSec: 48000, nAvgBytesPerSec: 384000, nBlockAlign: 8, wBitsPerSample: 32, cbSize: 0 };
    unsafe { client.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_EVENTCALLBACK, 2_000_000, 0, &f, None)?; let event = Event(CreateEventW(None, false, false, None)?); client.SetEventHandle(event.0)?; Ok(Sound { take: client.GetService()?, client, event: Some(event), rate: 48000, channels: 2, form: Form::F32, device: None }) }
}

fn usual() -> Win<IMMDevice> { unsafe { let all: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?; all.GetDefaultAudioEndpoint(eRender, eConsole) } }
fn name(d: &IMMDevice) -> Win<String> { unsafe { let n = d.GetId()?; let s = n.to_string().unwrap_or_default(); CoTaskMemFree(Some(n.0.cast())); Ok(s) } }
struct Given(*mut WAVEFORMATEX);
impl Drop for Given { fn drop(&mut self) { unsafe { CoTaskMemFree(Some(self.0.cast())); } } }
fn all() -> Win<Sound> {
    let device = usual()?; let id = name(&device)?;
    unsafe {
        let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?; let given = Given(client.GetMixFormat()?); let f = given.0.read_unaligned(); let (tag, bits, extra) = (f.wFormatTag as u32, f.wBitsPerSample, f.cbSize);
        let float = tag == WAVE_FORMAT_IEEE_FLOAT || (tag == WAVE_FORMAT_EXTENSIBLE && extra >= 22 && std::ptr::addr_of!((*given.0.cast::<WAVEFORMATEXTENSIBLE>()).SubFormat).read_unaligned() == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT);
        let form = match (float, bits) { (true, 32) => Form::F32, (false, 16) => Form::I16, (false, 32) => Form::I32, _ => return Err(AUDCLNT_E_UNSUPPORTED_FORMAT.into()) }; let (rate, channels) = (f.nSamplesPerSec, f.nChannels as usize);
        client.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, 2_000_000, 0, given.0, None)?; Ok(Sound { take: client.GetService()?, client, event: None, rate, channels, form, device: Some(id) })
    }
}
