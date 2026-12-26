//! The Mac: ScreenCaptureKit (macOS 13 and newer). It needs the permission "Screen & System Audio Recording", which SwoopDive has for its work anyway, so nobody is asked a second time. A tap of Core Audio
//! (macOS 14.4 and newer) would need a permission of its own, "System Audio Recording Only", and gives silence without a word when it is missing.
//! The sound is taken before it goes to the loudspeakers: headphones, another device or a volume of nothing change nothing in it.
use crate::pipe::{mono, Form};
use crate::{Fail, Feed, Open, System};
use block2::RcBlock;
use dispatch2::{DispatchQueue, DispatchRetained};
use objc2::rc::{autoreleasepool, Retained};
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, sel, AnyThread, ClassType, DefinedClass};
use objc2_core_audio_types::{kAudioFormatFlagIsBigEndian, kAudioFormatFlagIsFloat, kAudioFormatFlagIsNonInterleaved, kAudioFormatLinearPCM, AudioBufferList};
use objc2_core_media::{CMAudioFormatDescriptionGetStreamBasicDescription, CMBlockBuffer, CMSampleBuffer, CMTime, CMTimeFlags};
use objc2_foundation::{NSArray, NSError};
use objc2_screen_capture_kit::*;
use std::ptr::{null_mut, NonNull};
use std::sync::mpsc;
use std::time::Duration;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" { fn CGPreflightScreenCaptureAccess() -> bool; }

pub struct Mac;
impl System for Mac {
    /// What `systemPreferences.getMediaAccessStatus('screen')` asks too. It only looks.
    fn allowed(&self) -> bool { unsafe { CGPreflightScreenCaptureAccess() } }
    fn open(&self, feed: Feed) -> Result<Open, Fail> { if !self.allowed() { return Err(Fail::Access); } autoreleasepool(|_| open(feed)).map(|h| Open { way: "ScreenCaptureKit", own_out: true, hold: Box::new(h) }) } // without the permission the calls below would open the question of macOS
}

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "SwoopDiveSoundOfTheComputer"]
    #[ivars = Feed]
    pub(crate) struct Ear;
    unsafe impl NSObjectProtocol for Ear {}
    unsafe impl SCStreamOutput for Ear {
        #[unsafe(method(stream:didOutputSampleBuffer:ofType:))]
        fn sound(&self, _stream: &SCStream, buffer: &CMSampleBuffer, kind: SCStreamOutputType) { if kind == SCStreamOutputType::Audio { if let Some((rate, x)) = samples(buffer) { self.ivars().sound(rate, x); } } }
    }
    unsafe impl SCStreamDelegate for Ear {
        #[unsafe(method(stream:didStopWithError:))]
        fn stopped(&self, _stream: &SCStream, error: &NSError) { self.ivars().ended(words(error)); }
    }
);
impl Ear { pub(crate) fn new(feed: Feed) -> Retained<Self> { let this = Self::alloc().set_ivars(feed); unsafe { msg_send![super(this), init] } } }
fn words(e: &NSError) -> String { format!("{} ({} {})", e.localizedDescription(), e.domain(), e.code()) }

/// One channel out of what macOS gives: f32 with each channel by itself, as a rule; whole numbers and mixed channels are read too.
pub(crate) fn samples(buffer: &CMSampleBuffer) -> Option<(u32, Vec<f32>)> {
    unsafe {
        let about = buffer.format_description()?; let a = CMAudioFormatDescriptionGetStreamBasicDescription(&about).as_ref()?; let frames = usize::try_from(buffer.num_samples()).ok()?;
        if a.mFormatID != kAudioFormatLinearPCM || a.mFormatFlags & kAudioFormatFlagIsBigEndian != 0 || !(1.0..=768000.0).contains(&a.mSampleRate) { return None; }
        let form = match (a.mFormatFlags & kAudioFormatFlagIsFloat != 0, a.mBitsPerChannel) { (true, 32) => Form::F32, (false, 16) => Form::I16, (false, 32) => Form::I32, _ => return None };
        let mut size = 0; if buffer.audio_buffer_list_with_retained_block_buffer(&mut size, null_mut(), 0, None, None, 0, null_mut()) != 0 || size < std::mem::size_of::<AudioBufferList>() { return None; }
        let mut room = vec![0u64; size.div_ceil(8)]; let list = room.as_mut_ptr().cast::<AudioBufferList>(); let mut block: *mut CMBlockBuffer = null_mut();
        if buffer.audio_buffer_list_with_retained_block_buffer(null_mut(), list, size, None, None, 0, &mut block) != 0 { return None; } let _kept = NonNull::new(block).map(|b| objc2_core_foundation::CFRetained::from_raw(b)); // the samples live as long as this
        let n = (*list).mNumberBuffers as usize; let first = std::ptr::addr_of!((*list).mBuffers).cast::<objc2_core_audio_types::AudioBuffer>(); if std::mem::offset_of!(AudioBufferList, mBuffers) + n * std::mem::size_of::<objc2_core_audio_types::AudioBuffer>() > size { return None; }
        let all: Vec<&[u8]> = (0..n).map(|i| { let b = &*first.add(i); if b.mData.is_null() { &[][..] } else { std::slice::from_raw_parts(b.mData.cast::<u8>(), b.mDataByteSize as usize) } }).collect(); let channels = a.mChannelsPerFrame as usize; if channels == 0 || channels > 64 || all.is_empty() { return None; }
        let x = if a.mFormatFlags & kAudioFormatFlagIsNonInterleaved != 0 { mono(channels.min(all.len()), frames, |f, c| form.at(all[c], f)) } else { mono(channels, frames, |f, c| form.at(all[0], f * channels + c)) };
        Some((a.mSampleRate.round() as u32, x))
    }
}

/// What macOS wants to know: all sound of the computer without our own, and the smallest and slowest picture there is, which nobody takes.
pub(crate) fn wish() -> Option<Retained<SCStreamConfiguration>> {
    if !SCStreamConfiguration::class().responds_to_instance(sel!(setCapturesAudio:)) { return None; }
    unsafe { let c = SCStreamConfiguration::new(); c.setCapturesAudio(true); c.setExcludesCurrentProcessAudio(true); c.setSampleRate(48000); c.setChannelCount(2); c.setWidth(2); c.setHeight(2); c.setShowsCursor(false); c.setMinimumFrameInterval(CMTime { value: 10, timescale: 1, flags: CMTimeFlags::Valid, epoch: 0 }); Some(c) }
}
trait Has { fn responds_to_instance(&self, s: objc2::runtime::Sel) -> bool; }
impl Has for objc2::runtime::AnyClass { fn responds_to_instance(&self, s: objc2::runtime::Sel) -> bool { self.instance_method(s).is_some() } }

/// Is it us, or a program that we have started?
pub(crate) fn ours(pid: libc::pid_t) -> bool {
    let (me, mut p) = (std::process::id() as libc::pid_t, pid);
    for _ in 0..16 { if p == me { return true; } if p <= 1 { return false; } let mut i: libc::proc_bsdinfo = unsafe { std::mem::zeroed() }; let n = std::mem::size_of::<libc::proc_bsdinfo>() as i32; if unsafe { libc::proc_pidinfo(p, libc::PROC_PIDTBSDINFO, 0, (&mut i as *mut libc::proc_bsdinfo).cast(), n) } != n { return false; } p = i.pbi_ppid as libc::pid_t; } false
}

struct Sent<T>(T);
unsafe impl<T> Send for Sent<T> {} // an object of ScreenCaptureKit that goes from its thread to ours once, and is used only there
/// Waits for one answer of macOS, but not for ever.
fn answer<T>(from: mpsc::Receiver<Result<Sent<T>, Fail>>, secs: u64) -> Result<T, Fail> { from.recv_timeout(Duration::from_secs(secs)).unwrap_or_else(|_| Err(Fail::Other("macOS did not answer".into()))).map(|s| s.0) }
fn fault(e: *mut NSError) -> Option<Fail> { unsafe { e.as_ref() }.map(|e| if e.code() == SCStreamErrorCode::UserDeclined.0 { Fail::Access } else { Fail::Other(words(e)) }) }

struct Held { stream: Retained<SCStream>, ear: Retained<Ear>, _queue: DispatchRetained<DispatchQueue> }
impl Drop for Held {
    fn drop(&mut self) {
        autoreleasepool(|_| { let (tell, told) = mpsc::channel(); let done = RcBlock::new(move |_: *mut NSError| { let _ = tell.send(()); }); unsafe { let _ = self.stream.removeStreamOutput_type_error(ProtocolObject::from_ref(&*self.ear), SCStreamOutputType::Audio); self.stream.stopCaptureWithCompletionHandler(Some(&done)); } let _ = told.recv_timeout(Duration::from_secs(2)); });
    }
}
fn open(feed: Feed) -> Result<Held, Fail> {
    let config = wish().ok_or_else(|| Fail::Other("macOS 13 or newer is needed for it".into()))?;
    let (tell, told) = mpsc::channel(); let got = RcBlock::new(move |c: *mut SCShareableContent, e: *mut NSError| { let _ = tell.send(unsafe { Retained::retain(c) }.map(Sent).ok_or_else(|| fault(e).unwrap_or_else(|| Fail::Other("no screen".into())))); });
    unsafe { SCShareableContent::getShareableContentExcludingDesktopWindows_onScreenWindowsOnly_completionHandler(false, false, &got); } let there = answer(told, 10)?;
    unsafe {
        let screen = there.displays().firstObject().ok_or_else(|| Fail::Other("no screen".into()))?; let us: Vec<_> = there.applications().iter().filter(|a| ours(a.processID())).collect();
        let what = SCContentFilter::initWithDisplay_excludingApplications_exceptingWindows(SCContentFilter::alloc(), &screen, &NSArray::from_retained_slice(&us), &NSArray::new());
        let ear = Ear::new(feed); let stream = SCStream::initWithFilter_configuration_delegate(SCStream::alloc(), &what, &config, Some(ProtocolObject::from_ref(&*ear))); let queue = DispatchQueue::new("com.akronlogic.swoopdive.sound", None);
        stream.addStreamOutput_type_sampleHandlerQueue_error(ProtocolObject::from_ref(&*ear), SCStreamOutputType::Audio, Some(&queue)).map_err(|e| Fail::Other(words(&e)))?;
        let (tell, told) = mpsc::channel(); let on = RcBlock::new(move |e: *mut NSError| { let _ = tell.send(match fault(e) { Some(f) => Err(f), None => Ok(Sent(())) }); }); stream.startCaptureWithCompletionHandler(Some(&on));
        let held = Held { stream, ear, _queue: queue }; answer(told, 10)?; Ok(held) // when it does not begin, `held` is dropped, and with it all of it ends
    }
}
