// SwoopDive Voice: a microphone made of software (an AudioServerPlugIn, macOS 13 and newer).
// What SwoopDive says comes out of it as the sound of a microphone, for every program that makes calls. It takes up no sound of the room and stores none.
// One device with one input, one channel, 48 kHz. It has no output on purpose: the echo cancelling of the Mac takes out of a microphone whatever any program plays,
// so the voice is not played, but handed over as data, in the property SAY: 32-bit float samples in a CFData are said after what is still to be said, an empty one is silence at once.
// Read, the same property tells as a CFNumber how many frames are still to be said.
// Some programs leave microphones made of software out of their list. KIND is what it says of itself (a CFNumber: 0 for "not told", or the usual kinds of the system).
#include <CoreAudio/AudioServerPlugIn.h>
#include <mach/mach_time.h>
#include <pthread.h>
#include <stdatomic.h>
#include <string.h>
#include <math.h>

enum { PLUG = kAudioObjectPlugInObject, DEVICE = 2, MIC = 3, SAY = 'swsy', KIND = 'swkd' };
#define RATE 48000.0
#define PERIOD 16384u               /* the distance of the time stamps */
#define RING (1u << 21)             /* 43 seconds, a power of two */
#define LEAD 960u                   /* what is said now is heard in 20 ms, so that no reader has passed it yet */
#define NAME CFSTR("SwoopDive Voice")
#define UID CFSTR("com.swoopdive.voice.device")

static AudioServerPlugInHostRef host;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static _Atomic UInt32 refs = 1;
static _Atomic UInt32 kind = kAudioDeviceTransportTypeVirtual;
static UInt64 running;              /* how many clients have it open */
static UInt64 start;                /* host time of frame 0: it stays, so what was said before a program began to listen is over by then */
static Float64 ticks;               /* host ticks of one frame */
static _Atomic UInt32 ring[RING];   /* the bits of the samples, each at its frame */
static _Atomic UInt64 end;          /* the frame after the last one that is to be said */
static UInt64 frameNow(void) { const UInt64 now = mach_absolute_time(); return now > start ? (UInt64)((Float64)(now - start) / ticks) : 0; }

static AudioStreamBasicDescription form(void) { AudioStreamBasicDescription f = { RATE, kAudioFormatLinearPCM, kAudioFormatFlagIsFloat | kAudioFormatFlagsNativeEndian | kAudioFormatFlagIsPacked, 4, 1, 4, 1, 32, 0 }; return f; }

static HRESULT query(void *me, REFIID uuid, LPVOID *out);
static ULONG add(void *me) { return ++refs; }
static ULONG drop(void *me) { UInt32 n = refs; return n ? --refs : 0; }
static OSStatus initialize(AudioServerPlugInDriverRef me, AudioServerPlugInHostRef h) { host = h; mach_timebase_info_data_t t; mach_timebase_info(&t); ticks = 1e9 * t.denom / t.numer / RATE; start = mach_absolute_time(); return 0; }
static OSStatus noMake(AudioServerPlugInDriverRef me, CFDictionaryRef d, const AudioServerPlugInClientInfo *c, AudioObjectID *o) { return kAudioHardwareUnsupportedOperationError; }
static OSStatus noEnd(AudioServerPlugInDriverRef me, AudioObjectID o) { return kAudioHardwareUnsupportedOperationError; }
static OSStatus client(AudioServerPlugInDriverRef me, AudioObjectID o, const AudioServerPlugInClientInfo *c) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }
static OSStatus change(AudioServerPlugInDriverRef me, AudioObjectID o, UInt64 a, void *i) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }

/* Every property in one place. With out == NULL only the size is told. */
#define GIVE(T, V) do { *size = sizeof(T); if (out) { if (room < sizeof(T)) return kAudioHardwareBadPropertySizeError; *(T *)out = (V); } return 0; } while (0)
static OSStatus list(const AudioObjectID *l, UInt32 n, UInt32 room, UInt32 *size, void *out) { if (out && room / sizeof(AudioObjectID) < n) n = room / sizeof(AudioObjectID); *size = n * sizeof(AudioObjectID); if (out) memcpy(out, l, *size); return 0; }
static OSStatus tell(AudioObjectID o, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 room, UInt32 *size, void *out) {
  const AudioObjectPropertyScope sc = a->mScope; const Boolean in = sc != kAudioObjectPropertyScopeOutput;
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
    case kAudioDevicePropertyTransportType: GIVE(UInt32, kind);
    case KIND: { *size = sizeof(CFPropertyListRef); if (!out) return 0; if (room < sizeof(CFPropertyListRef)) return kAudioHardwareBadPropertySizeError; const SInt64 k = kind; *(CFPropertyListRef *)out = CFNumberCreate(NULL, kCFNumberSInt64Type, &k); return 0; }
    case kAudioDevicePropertyRelatedDevices: { AudioObjectID l[] = { DEVICE }; return list(l, 1, room, size, out); }
    case kAudioDevicePropertyClockDomain: GIVE(UInt32, 0);
    case kAudioDevicePropertyDeviceIsAlive: GIVE(UInt32, 1);
    case kAudioDevicePropertyDeviceIsRunning: { pthread_mutex_lock(&lock); UInt32 r = running > 0; pthread_mutex_unlock(&lock); GIVE(UInt32, r); }
    case kAudioDevicePropertyDeviceCanBeDefaultDevice: GIVE(UInt32, sc == kAudioObjectPropertyScopeInput); /* a microphone and nothing else */
    case kAudioDevicePropertyDeviceCanBeDefaultSystemDevice: GIVE(UInt32, 0);
    case kAudioDevicePropertyLatency: GIVE(UInt32, 0);
    case kAudioDevicePropertySafetyOffset: GIVE(UInt32, 0);
    case kAudioDevicePropertyIsHidden: GIVE(UInt32, 0);
    case kAudioDevicePropertyZeroTimeStampPeriod: GIVE(UInt32, PERIOD);
    case kAudioObjectPropertyCustomPropertyInfoList: { const AudioServerPlugInCustomPropertyInfo l[2] = { { SAY, kAudioServerPlugInCustomPropertyDataTypeCFPropertyList, kAudioServerPlugInCustomPropertyDataTypeNone }, { KIND, kAudioServerPlugInCustomPropertyDataTypeCFPropertyList, kAudioServerPlugInCustomPropertyDataTypeNone } }; UInt32 n = 2; if (out) { n = room / sizeof l[0]; if (n > 2) n = 2; memcpy(out, l, n * sizeof l[0]); } *size = n * sizeof l[0]; return 0; }
    case SAY: { *size = sizeof(CFPropertyListRef); if (!out) return 0; if (room < sizeof(CFPropertyListRef)) return kAudioHardwareBadPropertySizeError; const UInt64 now = frameNow(), e = end; const SInt64 left = e > now ? (SInt64)(e - now) : 0; *(CFPropertyListRef *)out = CFNumberCreate(NULL, kCFNumberSInt64Type, &left); return 0; }
    case kAudioObjectPropertyControlList: *size = 0; return 0;
    case kAudioObjectPropertyOwnedObjects: case kAudioDevicePropertyStreams: { AudioObjectID l[] = { MIC }; return list(l, in ? 1 : 0, room, size, out); }
    case kAudioDevicePropertyNominalSampleRate: GIVE(Float64, RATE);
    case kAudioDevicePropertyAvailableNominalSampleRates: { AudioValueRange r = { RATE, RATE }; GIVE(AudioValueRange, r); }
    case kAudioDevicePropertyPreferredChannelsForStereo: { typedef struct { UInt32 l, r; } Two; Two t = { 1, 1 }; GIVE(Two, t); }
    case kAudioDevicePropertyPreferredChannelLayout: { AudioChannelLayout l; memset(&l, 0, sizeof l); l.mChannelLayoutTag = kAudioChannelLayoutTag_Mono; GIVE(AudioChannelLayout, l); }
    default: return kAudioHardwareUnknownPropertyError; }
  if (o == MIC) switch (a->mSelector) {
    case kAudioObjectPropertyBaseClass: GIVE(AudioClassID, kAudioObjectClassID);
    case kAudioObjectPropertyClass: GIVE(AudioClassID, kAudioStreamClassID);
    case kAudioObjectPropertyOwner: GIVE(AudioObjectID, DEVICE);
    case kAudioObjectPropertyName: GIVE(CFStringRef, NAME);
    case kAudioObjectPropertyOwnedObjects: *size = 0; return 0;
    case kAudioStreamPropertyIsActive: GIVE(UInt32, 1);
    case kAudioStreamPropertyDirection: GIVE(UInt32, 1);
    case kAudioStreamPropertyTerminalType: GIVE(UInt32, kAudioStreamTerminalTypeMicrophone);
    case kAudioStreamPropertyStartingChannel: GIVE(UInt32, 1);
    case kAudioStreamPropertyLatency: GIVE(UInt32, 0);
    case kAudioStreamPropertyVirtualFormat: case kAudioStreamPropertyPhysicalFormat: GIVE(AudioStreamBasicDescription, form());
    case kAudioStreamPropertyAvailableVirtualFormats: case kAudioStreamPropertyAvailablePhysicalFormats: { AudioStreamRangedDescription r = { form(), { RATE, RATE } }; GIVE(AudioStreamRangedDescription, r); }
    default: return kAudioHardwareUnknownPropertyError; }
  return kAudioHardwareBadObjectError;
}
static Boolean has(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a) { UInt32 n; if (!a) return false; CFStringRef any = CFSTR(""); return tell(o, a, sizeof any, &any, 0, &n, NULL) == 0; }
static OSStatus settable(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, Boolean *yes) { if (!a || !yes) return kAudioHardwareIllegalOperationError; if (!has(me, o, p, a)) return kAudioHardwareUnknownPropertyError; *yes = (o == DEVICE && (a->mSelector == kAudioDevicePropertyNominalSampleRate || a->mSelector == SAY || a->mSelector == KIND)) || (o == MIC && (a->mSelector == kAudioStreamPropertyVirtualFormat || a->mSelector == kAudioStreamPropertyPhysicalFormat || a->mSelector == kAudioStreamPropertyIsActive)); return 0; }
static OSStatus sizeOf(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 *size) { if (!a || !size) return kAudioHardwareIllegalOperationError; CFStringRef any = CFSTR(""); return tell(o, a, q ? qn : sizeof any, q ? q : &any, 0, size, NULL); }
static OSStatus getIt(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 room, UInt32 *size, void *out) { if (!a || !size || !out) return kAudioHardwareIllegalOperationError; return tell(o, a, qn, q, room, size, out); }
/* Behind what is still to be said, or from now on. A gap before it is made silent, for old words may lie there from 43 seconds ago. */
static OSStatus sayIt(CFTypeRef x) {
  if (!x || CFGetTypeID(x) != CFDataGetTypeID()) return kAudioHardwareIllegalOperationError; const UInt64 n = (UInt64)CFDataGetLength(x) / 4; const UInt8 *p = CFDataGetBytePtr(x); pthread_mutex_lock(&lock); const UInt64 now = frameNow() + LEAD, was = end;
  if (!n) { if (was > now) end = now; pthread_mutex_unlock(&lock); return 0; } const UInt64 at = was > now ? was : now; if (at + n - now > RING - PERIOD) { pthread_mutex_unlock(&lock); return kAudioHardwareIllegalOperationError; } /* more than fits: nothing of it is taken */
  if (at > was) { const UInt64 gap = at - was < RING ? at - was : RING; for (UInt64 k = at - gap; k < at; k++) atomic_store_explicit(&ring[k & (RING - 1)], 0, memory_order_relaxed); }
  for (UInt64 k = 0; k < n; k++) { Float32 v; memcpy(&v, p + k * 4, 4); if (!(v >= -1 && v <= 1)) v = v > 1 ? 1 : v < -1 ? -1 : 0; UInt32 b; memcpy(&b, &v, 4); atomic_store_explicit(&ring[(at + k) & (RING - 1)], b, memory_order_relaxed); } end = at + n; pthread_mutex_unlock(&lock); return 0; }
static OSStatus beKind(CFTypeRef x) { SInt64 k = 0; if (!x || CFGetTypeID(x) != CFNumberGetTypeID() || !CFNumberGetValue(x, kCFNumberSInt64Type, &k)) return kAudioHardwareIllegalOperationError; if (k != 0 && k != kAudioDeviceTransportTypeVirtual && k != kAudioDeviceTransportTypeUSB && k != kAudioDeviceTransportTypeBuiltIn) return kAudioHardwareIllegalOperationError;
  if (kind != (UInt32)k) { kind = (UInt32)k; const AudioObjectPropertyAddress c[2] = { { kAudioDevicePropertyTransportType, kAudioObjectPropertyScopeGlobal, 0 }, { KIND, kAudioObjectPropertyScopeGlobal, 0 } }; if (host && host->PropertiesChanged) host->PropertiesChanged(host, DEVICE, 2, c); } return 0; }
/* There is one rate and one form: setting it to what it is works, anything else is refused. */
static OSStatus setIt(AudioServerPlugInDriverRef me, AudioObjectID o, pid_t p, const AudioObjectPropertyAddress *a, UInt32 qn, const void *q, UInt32 n, const void *data) {
  Boolean yes = false; OSStatus r = settable(me, o, p, a, &yes); if (r) return r; if (!yes) return kAudioHardwareUnsupportedOperationError; if (!data) return kAudioHardwareIllegalOperationError;
  if (a->mSelector == KIND) return n != sizeof(CFPropertyListRef) ? kAudioHardwareBadPropertySizeError : beKind(*(const CFPropertyListRef *)data);
  if (a->mSelector == SAY) return n != sizeof(CFPropertyListRef) ? kAudioHardwareBadPropertySizeError : sayIt(*(const CFPropertyListRef *)data);
  if (a->mSelector == kAudioDevicePropertyNominalSampleRate) return n != sizeof(Float64) ? kAudioHardwareBadPropertySizeError : *(const Float64 *)data == RATE ? 0 : kAudioHardwareIllegalOperationError;
  if (a->mSelector == kAudioStreamPropertyIsActive) return n == sizeof(UInt32) ? 0 : kAudioHardwareBadPropertySizeError;
  if (n != sizeof(AudioStreamBasicDescription)) return kAudioHardwareBadPropertySizeError; const AudioStreamBasicDescription *f = data; return f->mSampleRate == RATE && f->mFormatID == kAudioFormatLinearPCM && f->mChannelsPerFrame == 1 && f->mBitsPerChannel == 32 ? 0 : kAudioDeviceUnsupportedFormatError;
}

static OSStatus startIO(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c) { if (o != DEVICE) return kAudioHardwareBadObjectError; pthread_mutex_lock(&lock); running++; pthread_mutex_unlock(&lock); return 0; }
static OSStatus stopIO(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c) { if (o != DEVICE) return kAudioHardwareBadObjectError; pthread_mutex_lock(&lock); if (running) running--; pthread_mutex_unlock(&lock); return 0; }
static OSStatus stamp(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, Float64 *frame, UInt64 *time, UInt64 *seed) {
  if (o != DEVICE) return kAudioHardwareBadObjectError; const Float64 step = ticks * PERIOD; const UInt64 n = frameNow() / PERIOD; *frame = (Float64)n * PERIOD; *time = start + (UInt64)((Float64)n * step); *seed = 1; return 0; }
static OSStatus will(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, UInt32 op, Boolean *yes, Boolean *inPlace) { if (o != DEVICE) return kAudioHardwareBadObjectError; if (yes) *yes = op == kAudioServerPlugInIOOperationReadInput; if (inPlace) *inPlace = true; return 0; }
static OSStatus around(AudioServerPlugInDriverRef me, AudioObjectID o, UInt32 c, UInt32 op, UInt32 n, const AudioServerPlugInIOCycleInfo *i) { return o == DEVICE ? 0 : kAudioHardwareBadObjectError; }
static OSStatus io(AudioServerPlugInDriverRef me, AudioObjectID o, AudioObjectID s, UInt32 c, UInt32 op, UInt32 n, const AudioServerPlugInIOCycleInfo *i, void *main, void *second) {
  if (o != DEVICE) return kAudioHardwareBadObjectError; if (!main || n > RING) return 0;
  if (op == kAudioServerPlugInIOOperationReadInput && s == MIC) { const UInt64 at = (UInt64)fmax(0, i->mInputTime.mSampleTime), e = end; UInt32 *x = main; /* what nobody has said, or what is older than the ring, is silence */
    for (UInt32 k = 0; k < n; k++) { const UInt64 f = at + k; x[k] = f < e && e - f <= RING ? atomic_load_explicit(&ring[f & (RING - 1)], memory_order_relaxed) : 0; } }
  return 0; }

static AudioServerPlugInDriverInterface table = { NULL, query, add, drop, initialize, noMake, noEnd, client, client, change, change, has, settable, sizeOf, getIt, setIt, startIO, stopIO, stamp, will, around, io, around };
static AudioServerPlugInDriverInterface *driver = &table;
static HRESULT query(void *me, REFIID uuid, LPVOID *out) { if (!out) return kAudioHardwareIllegalOperationError; CFUUIDRef u = CFUUIDCreateFromUUIDBytes(NULL, uuid); const Boolean ok = CFEqual(u, IUnknownUUID) || CFEqual(u, kAudioServerPlugInDriverInterfaceUUID); CFRelease(u); if (!ok) { *out = NULL; return E_NOINTERFACE; } refs++; *out = &driver; return 0; }
__attribute__((visibility("default"))) void *SwoopDiveVoice(CFAllocatorRef a, CFUUIDRef type) { return CFEqual(type, kAudioServerPlugInTypeUUID) ? &driver : NULL; }
