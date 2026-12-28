// Tries the driver inside this program, the way the sound system of the Mac does it, without installing it: every property, the clock, and a tone that goes in and must come out.
#include <CoreAudio/AudioServerPlugIn.h>
#include <CoreFoundation/CFPlugInCOM.h>
#include <mach/mach_time.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
#include <unistd.h>
static int bad; static void ok(int yes, const char *what) { if (!yes) { bad++; printf("NOT RIGHT  %s\n", what); } }
static AudioServerPlugInDriverRef d; static OSStatus changed(AudioServerPlugInHostRef h, AudioObjectID o, UInt32 n, const AudioObjectPropertyAddress *a) { return 0; }
static AudioServerPlugInHostInterface hostt = { changed, NULL, NULL, NULL, NULL };
static AudioObjectPropertyAddress at(UInt32 s, UInt32 sc) { AudioObjectPropertyAddress a = { s, sc, 0 }; return a; }
static UInt32 num(AudioObjectID o, UInt32 s, UInt32 sc) { UInt32 v = 77, n = 0; AudioObjectPropertyAddress a = at(s, sc); OSStatus r = (*d)->GetPropertyData(d, o, 0, &a, 0, NULL, 4, &n, &v); return r || n != 4 ? 0xffff : v; }
static volatile int go = 1; static void *asks(void *x) { while (go) { AudioObjectPropertyAddress a = at(kAudioDevicePropertyDeviceIsRunning, kAudioObjectPropertyScopeGlobal); UInt32 v, n; (*d)->GetPropertyData(d, 2, 0, &a, 0, NULL, 4, &n, &v); (*d)->StartIO(d, 2, 9); (*d)->StopIO(d, 2, 9); } return NULL; }
int main(int c, char **v) {
  CFStringRef p = CFStringCreateWithCString(NULL, v[1], kCFStringEncodingUTF8); CFURLRef u = CFURLCreateWithFileSystemPath(NULL, p, kCFURLPOSIXPathStyle, true); CFBundleRef b = CFBundleCreate(NULL, u); ok(b != NULL, "the bundle opens"); if (!b) return 1;
  CFArrayRef f = CFPlugInFindFactoriesForPlugInTypeInPlugIn(kAudioServerPlugInTypeUUID, CFBundleGetPlugIn(b)); ok(f && CFArrayGetCount(f) == 1, "one factory for a sound driver"); if (!f || !CFArrayGetCount(f)) return 1;
  IUnknownVTbl **i = CFPlugInInstanceCreate(NULL, CFArrayGetValueAtIndex(f, 0), kAudioServerPlugInTypeUUID); ok(i != NULL, "it can be made"); if (!i) return 1; (*i)->QueryInterface(i, CFUUIDGetUUIDBytes(kAudioServerPlugInDriverInterfaceUUID), (LPVOID *)&d); ok(d != NULL, "it is a sound driver"); if (!d) return 1;
  void *no = d; ok((*i)->QueryInterface(i, CFUUIDGetUUIDBytes(kCFPlugInDynamicRegistrationKey ? CFUUIDGetConstantUUIDWithBytes(NULL, 1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16) : NULL), &no) == E_NOINTERFACE && !no, "something else is refused");
  ok((*d)->Initialize(d, &hostt) == 0, "it starts");
  const UInt32 G = kAudioObjectPropertyScopeGlobal, I = kAudioObjectPropertyScopeInput, O = kAudioObjectPropertyScopeOutput; int seen = 0;
  /* every four-letter property that the headers know: size and data agree, one byte too few is refused and nothing is written beyond the room */
  UInt32 all[] = { 'bcls','clas','stdv','ownd','lnam','lmak','lmod','rsrc','dev#','uidd','uid ','muid','tran','akin','clkd','livn','goin','dflt','sflt','ltnc','stm#','ctrl','saft','nsrt','nsr#','hidn','dch2','srnd','ring','sact','sdir','term','schn','sfmt','sfma','pft ','pfta','icon','zzzz' };
  for (AudioObjectID o = 0; o < 7; o++) for (unsigned k = 0; k < sizeof all / 4; k++) for (int s = 0; s < 3; s++) { AudioObjectPropertyAddress a = at(all[k], (UInt32[]){ G, I, O }[s]); const Boolean has = (*d)->HasProperty(d, o, 0, &a); UInt32 n = 0, m = 0; CFStringRef q = CFSTR("com.swoopdive.voice.device"); const OSStatus r = (*d)->GetPropertyDataSize(d, o, 0, &a, 8, &q, &n); ok((r == 0) == has, "it knows a property or not, both times"); if (!has) continue; seen++;
    unsigned char x[256]; memset(x, 0xAB, 256); const OSStatus g = (*d)->GetPropertyData(d, o, 0, &a, 8, &q, n, &m, x); ok(g == 0 && m == n, "size and data agree"); ok(x[n] == 0xAB, "nothing is written beyond the room"); if (n) { memset(x, 0xAB, 256); const OSStatus g2 = (*d)->GetPropertyData(d, o, 0, &a, 8, &q, n - 1, &m, x); ok((g2 || m < n) && x[n - 1] == 0xAB, "too little room is noticed"); } Boolean y; ok((*d)->IsPropertySettable(d, o, 0, &a, &y) == 0, "whether it can be set"); }
  ok(num(2, 'dflt', I) == 1, "it may be the microphone of the computer"); ok(num(2, 'dflt', O) == 0, "it is never the loudspeaker of the computer"); ok(num(2, 'sflt', O) == 0, "no sounds of the system go there"); ok(num(3, 'sdir', G) == 1 && num(4, 'sdir', G) == 0, "one way in, one way out");
  Float64 r = 48000; AudioObjectPropertyAddress a = at('nsrt', G); ok((*d)->SetPropertyData(d, 2, 0, &a, 0, NULL, 8, &r) == 0, "its own rate is taken"); r = 44100; ok((*d)->SetPropertyData(d, 2, 0, &a, 0, NULL, 8, &r) != 0, "another rate is refused"); a = at('lnam', G); ok((*d)->SetPropertyData(d, 2, 0, &a, 0, NULL, 8, &r) != 0, "its name cannot be changed");
  /* a tone goes in for a second and must come out exactly; before and after it there is silence */
  ok((*d)->StartIO(d, 2, 1) == 0 && num(2, 'goin', G) == 1, "it runs"); pthread_t t; pthread_create(&t, NULL, asks, NULL); AudioServerPlugInIOCycleInfo ci; memset(&ci, 0, sizeof ci); float in[512], out[512]; double off = 0, loud = 0, rest = 0; const double t0 = 1000;
  for (int k = 0; k < 400; k++) { const double f0 = t0 + k * 512; const int plays = k >= 50 && k < 150; for (int j = 0; j < 512; j++) in[j] = 0.5f * (float)sin((f0 + j) * 0.05); ci.mOutputTime.mSampleTime = f0 + 1024; ci.mInputTime.mSampleTime = f0; if (plays) (*d)->DoIOOperation(d, 2, 4, 1, kAudioServerPlugInIOOperationWriteMix, 512, &ci, in, NULL); memset(out, 0x7f, sizeof out); (*d)->DoIOOperation(d, 2, 3, 1, kAudioServerPlugInIOOperationReadInput, 512, &ci, out, NULL);
    for (int j = 0; j < 512; j++) { const int on = k >= 52 && k < 152; const double w = on ? 0.5 * sin((f0 - 1024 + j) * 0.05) : 0; off = fmax(off, fabs(out[j] - (float)w)); if (on) loud = fmax(loud, fabs(out[j])); else rest = fmax(rest, fabs(out[j])); } }
  ok(off < 1e-6, "what goes in comes out, sample for sample"); ok(loud > 0.49, "as loud as it went in"); ok(rest == 0, "silence before and after, no old sound again");
  Float64 fr = 0, fr2 = 0; UInt64 h = 0, h2 = 0, se = 0; (*d)->GetZeroTimeStamp(d, 2, 1, &fr, &h, &se); go = 0; pthread_join(t, NULL); usleep(800000); (*d)->GetZeroTimeStamp(d, 2, 1, &fr2, &h2, &se); mach_timebase_info_data_t tb; mach_timebase_info(&tb); const double sec = (double)(h2 - h) * tb.numer / tb.denom / 1e9; ok(fr2 > fr && fabs((fr2 - fr) / sec - 48000) < 1, "its clock goes at 48,000 a second");
  ok((*d)->StopIO(d, 2, 1) == 0 && num(2, 'goin', G) == 0, "it stops"); ok((*d)->StartIO(d, 5, 1) != 0, "a device that is not there is refused");
  printf("%d properties looked at, %d not right\n", seen, bad); return bad ? 1 : 0; }
