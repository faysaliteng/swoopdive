// SwoopDive Voice: a microphone made of software (an AudioServerPlugIn, macOS 13 and newer).
// What SwoopDive plays into it comes out of it as the sound of a microphone, for every program that makes calls. It takes up no sound of the room and stores none.
// One device, one channel, 48 kHz: an output for SwoopDive (never the default loudspeaker), an input for the program that makes the call.
#include <CoreAudio/AudioServerPlugIn.h>
#include <mach/mach_time.h>
#include <pthread.h>
#include <stdatomic.h>
#include <string.h>
#include <math.h>

enum { PLUG = kAudioObjectPlugInObject, DEVICE = 2, MIC = 3, SPEAKER = 4 };
#define RATE 48000.0
#define RING 16384u                 /* a power of two; also the distance of the time stamps */
#define NAME CFSTR("SwoopDive Voice")
#define UID CFSTR("com.swoopdive.voice.device")

static AudioServerPlugInHostRef host;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static _Atomic UInt32 refs = 1;
static UInt64 running;              /* how many clients have it open */
static _Atomic UInt64 start, zero;  /* host time of the first stamp; how many stamps have gone by */
static _Atomic UInt64 epoch = 1;
static Float64 ticks;               /* host ticks of one frame */
static _Atomic UInt32 ring[RING];   /* the bits of the samples: written and read by different threads */
static _Atomic UInt64 written;      /* the frame after the last one that was played into it */

static AudioStreamBasicDescription form(void) { AudioStreamBasicDescription f = { RATE, kAudioFormatLinearPCM, kAudioFormatFlagIsFloat | kAudioFormatFlagsNativeEndian | kAudioFormatFlagIsPacked, 4, 1, 4, 1, 32, 0 }; return f; }

static HRESULT query(void *me, REFIID uuid, LPVOID *out);
static ULONG add(void *me) { return ++refs; }
static ULONG drop(void *me) { UInt32 n = refs; return n ? --refs : 0; }
static OSStatus initialize(AudioServerPlugInDriverRef me, AudioServerPlugInHostRef h) { host = h; mach_timebase_info_data_t t; mach_timebase_info(&t); ticks = 1e9 * t.denom / t.numer / RATE; return 0; }
static OSStatus noMake(AudioServerPlugInDriverRef me, CFDictionaryRef d, const AudioServerPlugInClientInfo *c, AudioObjectID *o) { return kAudioHardwareUnsupportedOperationError; }
static OSStatus noEnd(AudioServerPlugInDriverRef me, AudioObjectID o) { return kAudioHardwareUnsupportedOperationError; }
static OSStatus client(AudioServerPlugInDriverRef me, AudioObjectID o, const AudioServerPlugInClientInfo *c) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }
static OSStatus change(AudioServerPlugInDriverRef me, AudioObjectID o, UInt64 a, void *i) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }

/* Every property in one place. With out == NULL only the size is told. */
#define GIVE(T, V) do { *size = sizeof(T); if (out) { if (room < sizeof(T)) return kAudioHardwareBadPropertySizeError; *(T *)out = (V); } return 0; } while (0)
static OSStatus list(const AudioObjectID *l, UInt32 n, UInt32 room, UInt32 *size, void *out) { if (out && room / sizeof(AudioObjectID) < n) n = room / sizeof(AudioObjectID); *size = n * sizeof(AudioObjectID); if (out) memcpy(out, l, *size); return 0; }
static OSStatus tell(AudioObjectID o, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 room, UInt32 *size, void *out) {
  const AudioObjectPropertyScope sc = a->mScope; const Boolean in = sc != kAudioObjectPropertyScopeOutput, ou = sc != kAudioObjectPropertyScopeInput;
  if (o == PLUG) switch (a->mSelector) {
    case kAudioObjectPropertyBaseClass: GIVE(AudioClassID, kAudioObjectClassID);
    case kAudioObjectPropertyClass: GIVE(AudioClassID, kAudioPlugInClassID);
    case kAudioObjectPropertyOwner: GIVE(AudioObjectID, kAudioObjectUnknown);
    case kAudioObjectPropertyManufacturer: GIVE(CFStringRef, CFSTR("SwoopDive"));
    case kAudioPlugInPropertyResourceBundle: GIVE(CFStringRef, CFSTR(""));
    case kAudioObjectPropertyOwnedObjects: case kAudioPlugInPropertyDeviceList: { AudioObjectID l[] = { DEVICE }; return list(l, 1, room, size, out); }
    case kAudioPlugInPropertyTranslateUIDToDevice: { if (qn != sizeof(CFStringRef) || !q) return kAudioHardwareBadPropertySizeError; GIVE(AudioObjectID, CFEqual(*(const CFStringRef *)q, UID) ? DEVICE : kAudioObjectUnknown); }
    default: return kAudioHardwareUnknownPropertyError; }
  if (o == DEVICE) switch (a->mSelector) {
    case kAudioObjectPropertyBaseClass: GIVE(AudioClassID, kAudioObjectClassID);
    case kAudioObjectPropertyClass: GIVE(AudioClassID, kAudioDeviceClassID);
    case kAudioObjectPropertyOwner: GIVE(AudioObjectID, PLUG);
    case kAudioObjectPropertyName: GIVE(CFStringRef, NAME);
    case kAudioObjectPropertyManufacturer: GIVE(CFStringRef, CFSTR("SwoopDive"));
    case kAudioDevicePropertyDeviceUID: GIVE(CFStringRef, UID);
    case kAudioDevicePropertyModelUID: GIVE(CFStringRef, CFSTR("com.swoopdive.voice"));
    case kAudioDevicePropertyTransportType: GIVE(UInt32, kAudioDeviceTransportTypeVirtual);
    case kAudioDevicePropertyRelatedDevices: { AudioObjectID l[] = { DEVICE }; return list(l, 1, room, size, out); }
    case kAudioDevicePropertyClockDomain: GIVE(UInt32, 0);
    case kAudioDevicePropertyDeviceIsAlive: GIVE(UInt32, 1);
    case kAudioDevicePropertyDeviceIsRunning: { pthread_mutex_lock(&lock); UInt32 r = running > 0; pthread_mutex_unlock(&lock); GIVE(UInt32, r); }
    case kAudioDevicePropertyDeviceCanBeDefaultDevice: GIVE(UInt32, sc == kAudioObjectPropertyScopeInput); /* a microphone, never the loudspeaker of the computer */
    case kAudioDevicePropertyDeviceCanBeDefaultSystemDevice: GIVE(UInt32, 0);
    case kAudioDevicePropertyLatency: GIVE(UInt32, 0);
    case kAudioDevicePropertySafetyOffset: GIVE(UInt32, 0);
    case kAudioDevicePropertyIsHidden: GIVE(UInt32, 0);
    case kAudioDevicePropertyZeroTimeStampPeriod: GIVE(UInt32, RING);
    case kAudioObjectPropertyControlList: *size = 0; return 0;
    case kAudioObjectPropertyOwnedObjects: case kAudioDevicePropertyStreams: { AudioObjectID l[2]; UInt32 n = 0; if (in) l[n++] = MIC; if (ou) l[n++] = SPEAKER; return list(l, n, room, size, out); }
    case kAudioDevicePropertyNominalSampleRate: GIVE(Float64, RATE);
    case kAudioDevicePropertyAvailableNominalSampleRates: { AudioValueRange r = { RATE, RATE }; GIVE(AudioValueRange, r); }
    case kAudioDevicePropertyPreferredChannelsForStereo: { typedef struct { UInt32 l, r; } Two; Two t = { 1, 1 }; GIVE(Two, t); }
    case kAudioDevicePropertyPreferredChannelLayout: { AudioChannelLayout l; memset(&l, 0, sizeof l); l.mChannelLayoutTag = kAudioChannelLayoutTag_Mono; GIVE(AudioChannelLayout, l); }
    default: return kAudioHardwareUnknownPropertyError; }
  if (o == MIC || o == SPEAKER) switch (a->mSelector) {
    case kAudioObjectPropertyBaseClass: GIVE(AudioClassID, kAudioObjectClassID);
    case kAudioObjectPropertyClass: GIVE(AudioClassID, kAudioStreamClassID);
    case kAudioObjectPropertyOwner: GIVE(AudioObjectID, DEVICE);
    case kAudioObjectPropertyName: GIVE(CFStringRef, NAME);
    case kAudioObjectPropertyOwnedObjects: *size = 0; return 0;
    case kAudioStreamPropertyIsActive: GIVE(UInt32, 1);
    case kAudioStreamPropertyDirection: GIVE(UInt32, o == MIC);
    case kAudioStreamPropertyTerminalType: GIVE(UInt32, o == MIC ? kAudioStreamTerminalTypeMicrophone : kAudioStreamTerminalTypeSpeaker);
    case kAudioStreamPropertyStartingChannel: GIVE(UInt32, 1);
    case kAudioStreamPropertyLatency: GIVE(UInt32, 0);
    case kAudioStreamPropertyVirtualFormat: case kAudioStreamPropertyPhysicalFormat: GIVE(AudioStreamBasicDescription, form());
    case kAudioStreamPropertyAvailableVirtualFormats: case kAudioStreamPropertyAvailablePhysicalFormats: { AudioStreamRangedDescription r = { form(), { RATE, RATE } }; GIVE(AudioStreamRangedDescription, r); }
    default: return kAudioHardwareUnknownPropertyError; }
  return kAudioHardwareBadObjectError;
}
static Boolean has(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a) { UInt32 n; if (!a) return false; CFStringRef any = CFSTR(""); return tell(o, a, sizeof any, &any, 0, &n, NULL) == 0; }
static OSStatus settable(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, Boolean *yes) { if (!a || !yes) return kAudioHardwareIllegalOperationError; if (!has(me, o, p, a)) return kAudioHardwareUnknownPropertyError; *yes = (o == DEVICE && a->mSelector == kAudioDevicePropertyNominalSampleRate) || ((o == MIC || o == SPEAKER) && (a->mSelector == kAudioStreamPropertyVirtualFormat || a->mSelector == kAudioStreamPropertyPhysicalFormat || a->mSelector == kAudioStreamPropertyIsActive)); return 0; }
static OSStatus sizeOf(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 *size) { if (!a || !size) return kAudioHardwareIllegalOperationError; CFStringRef any = CFSTR(""); return tell(o, a, q ? qn : sizeof any, q ? q : &any, 0, size, NULL); }
static OSStatus getIt(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 room, UInt32 *size, void *out) { if (!a || !size || !out) return kAudioHardwareIllegalOperationError; return tell(o, a, qn, q, room, size, out); }
/* There is one rate and one form: setting it to what it is works, anything else is refused. */
static OSStatus setIt(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 n, const void *data) {
  Boolean yes = false; OSStatus r = settable(me, o, p, a, &yes); if (r) return r; if (!yes) return kAudioHardwareUnsupportedOperationError; if (!data) return kAudioHardwareIllegalOperationError;
  if (a->mSelector == kAudioDevicePropertyNominalSampleRate) return n != sizeof(Float64) ? kAudioHardwareBadPropertySizeError : *(const Float64 *)data == RATE ? 0 : kAudioHardwareIllegalOperationError;
  if (a->mSelector == kAudioStreamPropertyIsActive) return n == sizeof(UInt32) ? 0 : kAudioHardwareBadPropertySizeError;
  if (n != sizeof(AudioStreamBasicDescription)) return kAudioHardwareBadPropertySizeError; const AudioStreamBasicDescription *f = data; return f->mSampleRate == RATE && f->mFormatID == kAudioFormatLinearPCM && f->mChannelsPerFrame == 1 && f->mBitsPerChannel == 32 ? 0 : kAudioDeviceUnsupportedFormatError;
}

static OSStatus startIO(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c) { if (o != DEVICE) return kAudioHardwareBadObjectError; pthread_mutex_lock(&lock); if (running++ == 0) { for (UInt32 i = 0; i < RING; i++) atomic_store_explicit(&ring[i], 0, memory_order_relaxed); written = 0; zero = 0; start = mach_absolute_time(); epoch++; } pthread_mutex_unlock(&lock); return 0; }
static OSStatus stopIO(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c) { if (o != DEVICE) return kAudioHardwareBadObjectError; pthread_mutex_lock(&lock); if (running) running--; pthread_mutex_unlock(&lock); return 0; }
static OSStatus stamp(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, Float64 *frame, UInt64 *time, UInt64 *seed) {
  if (o != DEVICE) return kAudioHardwareBadObjectError; const Float64 step = ticks * RING; const UInt64 t0 = start, now = mach_absolute_time(); const UInt64 n = now > t0 ? (UInt64)((Float64)(now - t0) / step) : 0; zero = n; *frame = (Float64)n * RING; *time = t0 + (UInt64)((Float64)n * step); *seed = epoch; return 0; }
static OSStatus will(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, UInt32 op, Boolean *yes, Boolean *inPlace) { if (o != DEVICE) return kAudioHardwareBadObjectError; if (yes) *yes = op == kAudioServerPlugInIOOperationReadInput || op == kAudioServerPlugInIOOperationWriteMix; if (inPlace) *inPlace = true; return 0; }
static OSStatus around(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, UInt32 op, UInt32 n, const AudioServerPlugInIOCycleInfo *i) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }
static OSStatus io(AudioServerPlugInDriverRef me, AudioObjectID o, AudioObjectID s, UInt32 c, UInt32 op, UInt32 n, const AudioServerPlugInIOCycleInfo *i, void *main, void *second) {
  if (o != DEVICE) return kAudioHardwareBadObjectError; if (!main || n > RING) return 0;
  if (op == kAudioServerPlugInIOOperationWriteMix && s == SPEAKER) { const UInt64 at = (UInt64)fmax(0, i->mOutputTime.mSampleTime); const UInt32 *x = main; for (UInt32 k = 0; k < n; k++) atomic_store_explicit(&ring[(at + k) & (RING - 1)], x[k], memory_order_relaxed); written = at + n; }
  else if (op == kAudioServerPlugInIOOperationReadInput && s == MIC) { const UInt64 at = (UInt64)fmax(0, i->mInputTime.mSampleTime), end = written; UInt32 *x = main; /* what nobody has played, or what is older than the ring, is silence */
    for (UInt32 k = 0; k < n; k++) { const UInt64 f = at + k; x[k] = f < end && end - f <= RING ? atomic_load_explicit(&ring[f & (RING - 1)], memory_order_relaxed) : 0; } }
  return 0; }

static AudioServerPlugInDriverInterface table = { NULL, query, add, drop, initialize, noMake, noEnd, client, client, change, change, has, settable, sizeOf, getIt, setIt, startIO, stopIO, stamp, will, around, io, around };
static AudioServerPlugInDriverInterface *driver = &table;
static HRESULT query(void *me, REFIID uuid, LPVOID *out) { if (!out) return kAudioHardwareIllegalOperationError; CFUUIDRef u = CFUUIDCreateFromUUIDBytes(NULL, uuid); const Boolean ok = CFEqual(u, IUnknownUUID) || CFEqual(u, kAudioServerPlugInDriverInterfaceUUID); CFRelease(u); if (!ok) { *out = NULL; return E_NOINTERFACE; } refs++; *out = &driver; return 0; }
__attribute__((visibility("default"))) void *SwoopDiveVoice(CFAllocatorRef a, CFUUIDRef type) { return CFEqual(type, kAudioServerPlugInTypeUUID) ? &driver : NULL; }
