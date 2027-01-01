//! The engines of sherpa-onnx behind plain functions: configurations come as the JSON that app/lib/models.js makes, sound as floats.
use crate::c_api::*;
use serde_json::Value;
use std::ffi::{c_char, CStr, CString};
use std::ptr::null;

/// Text for C, kept alive as long as the structure that points to it.
#[derive(Default)]
struct Words(Vec<CString>);
impl Words {
    fn put(&mut self, s: &str) -> *const c_char { self.0.push(CString::new(s.replace('\0', "")).unwrap_or_default()); self.0[self.0.len() - 1].as_ptr() }
    /// A text of the configuration; what is not there stays a null pointer, as in the binding for Node.
    fn of(&mut self, v: &Value, k: &str) -> *const c_char { match v.get(k).and_then(Value::as_str) { Some(s) => self.put(s), None => null() } }
}
fn int(v: &Value, k: &str) -> i32 { v.get(k).and_then(Value::as_f64).unwrap_or(0.0) as i32 }
fn num(v: &Value, k: &str) -> f32 { v.get(k).and_then(Value::as_f64).unwrap_or(0.0) as f32 }
fn text(p: *const c_char) -> String { if p.is_null() { String::new() } else { unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned() } }
fn features(v: &Value) -> FeatureConfig { let f = &v["featConfig"]; FeatureConfig { sample_rate: int(f, "sampleRate"), feature_dim: int(f, "featureDim") } }

/// An engine of the library, given back when it is dropped.
struct Held { at: Handle, drop: unsafe extern "C" fn(Handle) }
unsafe impl Send for Held {} // the library's objects may move between threads; each is used by one at a time
impl Held { fn new(at: Handle, drop: unsafe extern "C" fn(Handle), what: &str) -> Result<Held, String> { if at.is_null() { Err(format!("{what} does not start: its files are missing or damaged.")) } else { Ok(Held { at, drop }) } } }
impl Drop for Held { fn drop(&mut self) { unsafe { (self.drop)(self.at) } } }

/// A file that is missing would end the whole process inside the library; here it is only an error.
pub fn there(v: &Value) -> Result<(), String> {
    match v {
        Value::Object(o) => o.values().try_for_each(there),
        Value::String(s) if s.starts_with('/') || s.get(1..3) == Some(":\\") || s.starts_with("\\\\") => if std::fs::metadata(s).is_ok_and(|m| m.is_dir() || m.len() > 0) { Ok(()) } else { Err(format!("A file of the model is missing: {}", s.rsplit(['/', '\\']).next().unwrap_or(""))) },
        _ => Ok(()),
    }
}

pub struct Recogniser { s: &'static Sherpa, it: Held }
impl Recogniser {
    pub fn new(s: &'static Sherpa, v: &Value) -> Result<Self, String> {
        let m = &v["modelConfig"]; there(m)?; let mut w = Words::default(); let mut c: OfflineRecognizerConfig = unsafe { std::mem::zeroed() };
        c.feat_config = features(v); c.decoding_method = w.of(v, "decodingMethod"); let k = &mut c.model_config;
        k.tokens = w.of(m, "tokens"); k.num_threads = int(m, "numThreads"); k.debug = int(m, "debug"); k.provider = w.of(m, "provider"); k.model_type = w.of(m, "modelType");
        if let Some(t) = m.get("transducer") { k.transducer = OfflineTransducerModelConfig { encoder: w.of(t, "encoder"), decoder: w.of(t, "decoder"), joiner: w.of(t, "joiner") }; }
        if let Some(q) = m.get("qwen3Asr") { if crate::unsigned::needed() { for f in ["encoder", "decoder"] { if let Some(f) = q[f].as_str() { crate::unsigned::ready(f).map_err(|e| format!("The speech model could not be made ready for this processor: {e}"))?; } } } let x = &mut k.qwen3_asr; x.conv_frontend = w.of(q, "convFrontend"); x.encoder = w.of(q, "encoder"); x.decoder = w.of(q, "decoder"); x.tokenizer = w.of(q, "tokenizer"); x.hotwords = w.of(q, "hotwords"); }
        if let Some(o) = m.get("omnilingual") { k.omnilingual.model = w.of(o, "model"); }
        Ok(Recogniser { s, it: Held::new(unsafe { (s.recogniser)(&c) }, s.recogniser_drop, "The speech model")? })
    }
    pub fn write(&self, options: &Value, samples: &[f32]) -> Result<String, String> {
        let s = self.s; let one = Held::new(unsafe { (s.offline_stream)(self.it.at) }, s.offline_stream_drop, "The speech model")?; let mut w = Words::default();
        for (k, v) in options.as_object().into_iter().flatten() { if let Some(v) = v.as_str() { let (k, v) = (w.put(k), w.put(v)); unsafe { (s.offline_option)(one.at, k, v) } } }
        unsafe {
            (s.offline_accept)(one.at, 16000, samples.as_ptr(), samples.len() as i32); (s.offline_decode)(self.it.at, one.at);
            let r = (s.offline_result)(one.at); if r.is_null() { return Err("The speech model gave no answer.".into()); } let t = text((*r).text); (s.offline_result_drop)(r); Ok(t)
        }
    }
}

pub struct Vad { s: &'static Sherpa, it: Held }
impl Vad {
    pub fn new(s: &'static Sherpa, v: &Value, seconds: f32) -> Result<Self, String> {
        let m = &v["sileroVad"]; there(m)?; let mut w = Words::default(); let mut c: VadModelConfig = unsafe { std::mem::zeroed() };
        c.silero_vad = SileroVadModelConfig { model: w.of(m, "model"), threshold: num(m, "threshold"), min_silence_duration: num(m, "minSilenceDuration"), min_speech_duration: num(m, "minSpeechDuration"), window_size: int(m, "windowSize"), max_speech_duration: num(m, "maxSpeechDuration") };
        c.sample_rate = int(v, "sampleRate"); c.num_threads = int(v, "numThreads"); c.provider = w.of(v, "provider"); c.debug = int(v, "debug");
        Ok(Vad { s, it: Held::new(unsafe { (s.vad)(&c, seconds) }, s.vad_drop, "The part that hears whether somebody speaks")? })
    }
    pub fn accept(&self, x: &[f32]) { unsafe { (self.s.vad_accept)(self.it.at, x.as_ptr(), x.len() as i32) } }
    pub fn empty(&self) -> bool { unsafe { (self.s.vad_empty)(self.it.at) != 0 } }
    pub fn detected(&self) -> bool { unsafe { (self.s.vad_detected)(self.it.at) != 0 } }
    pub fn pop(&self) { unsafe { (self.s.vad_pop)(self.it.at) } }
    pub fn reset(&self) { unsafe { (self.s.vad_reset)(self.it.at) } }
}

/// Hears one name. It has two streams: [0] is what the microphone hears, and it runs on while the last moments are looked at once more in [1]. Both go before the engine that made them.
pub struct Spotter { s: &'static Sherpa, streams: [Option<Held>; 2], it: Held }
impl Spotter {
    /// `names`: the lines that would stand in the file of names; they stay in memory.
    pub fn new(s: &'static Sherpa, v: &Value, names: &str) -> Result<Self, String> {
        let m = &v["modelConfig"]; there(m)?; let mut w = Words::default(); let mut c: KeywordSpotterConfig = unsafe { std::mem::zeroed() };
        c.feat_config = features(v); let t = &m["transducer"]; let k = &mut c.model_config; k.transducer = OnlineTransducerModelConfig { encoder: w.of(t, "encoder"), decoder: w.of(t, "decoder"), joiner: w.of(t, "joiner") };
        k.tokens = w.of(m, "tokens"); k.num_threads = int(m, "numThreads"); k.provider = w.of(m, "provider"); k.debug = int(m, "debug");
        c.max_active_paths = int(v, "maxActivePaths"); c.num_trailing_blanks = int(v, "numTrailingBlanks"); c.keywords_score = num(v, "keywordsScore"); c.keywords_threshold = num(v, "keywordsThreshold");
        c.keywords_buf = w.put(names); c.keywords_buf_size = names.len() as i32;
        Ok(Spotter { s, streams: [None, None], it: Held::new(unsafe { (s.spotter)(&c) }, s.spotter_drop, "The part that hears the name")? })
    }
    pub fn begin(&mut self, n: usize) -> Result<(), String> { self.streams[n] = None; self.streams[n] = Some(Held::new(unsafe { (self.s.spotter_stream)(self.it.at) }, self.s.online_drop, "The part that hears the name")?); Ok(()) }
    fn at(&self, n: usize) -> Handle { self.streams[n].as_ref().map_or(null(), |x| x.at) }
    pub fn accept(&self, n: usize, x: &[f32]) { if self.streams[n].is_some() { unsafe { (self.s.online_accept)(self.at(n), 16000, x.as_ptr(), x.len() as i32) } } }
    pub fn ready(&self, n: usize) -> bool { self.streams[n].is_some() && unsafe { (self.s.spotter_ready)(self.it.at, self.at(n)) != 0 } }
    pub fn decode(&self, n: usize) { if self.streams[n].is_some() { unsafe { (self.s.spotter_decode)(self.it.at, self.at(n)) } } }
    pub fn result(&self, n: usize) -> String { if self.streams[n].is_none() { return "{}".into(); } unsafe { let r = (self.s.spotter_result)(self.it.at, self.at(n)); if r.is_null() { return "{}".into(); } let t = text((*r).json); (self.s.spotter_result_drop)(r); if t.is_empty() { "{}".into() } else { t } } }
}

/// Tells voices apart.
pub struct Voices { s: &'static Sherpa, it: Held }
impl Voices {
    pub fn new(s: &'static Sherpa, v: &Value) -> Result<Self, String> {
        there(v)?; let mut w = Words::default(); let c = SpeakerEmbeddingExtractorConfig { model: w.of(v, "model"), num_threads: int(v, "numThreads"), debug: int(v, "debug"), provider: w.of(v, "provider") };
        Ok(Voices { s, it: Held::new(unsafe { (s.voices)(&c) }, s.voices_drop, "The part that tells voices apart")? })
    }
    pub fn compute(&self, x: &[f32]) -> Result<Vec<f32>, String> {
        let s = self.s; let one = Held::new(unsafe { (s.voices_stream)(self.it.at) }, s.online_drop, "The part that tells voices apart")?;
        unsafe {
            (s.online_accept)(one.at, 16000, x.as_ptr(), x.len() as i32); (s.online_finished)(one.at); let v = (s.voices_compute)(self.it.at, one.at); if v.is_null() { return Err("The voice could not be compared.".into()); }
            let out = std::slice::from_raw_parts(v, (s.voices_size)(self.it.at).max(0) as usize).to_vec(); (s.voices_result_drop)(v); Ok(out)
        }
    }
}

pub struct Mouth { s: &'static Sherpa, it: Held }
impl Mouth {
    pub fn new(s: &'static Sherpa, v: &Value) -> Result<Self, String> {
        let m = &v["model"]; there(m)?; let mut w = Words::default(); let mut c: OfflineTtsConfig = unsafe { std::mem::zeroed() }; let t = &m["supertonic"];
        c.model.supertonic = OfflineTtsSupertonicModelConfig { duration_predictor: w.of(t, "durationPredictor"), text_encoder: w.of(t, "textEncoder"), vector_estimator: w.of(t, "vectorEstimator"), vocoder: w.of(t, "vocoder"), tts_json: w.of(t, "ttsJson"), unicode_indexer: w.of(t, "unicodeIndexer"), voice_style: w.of(t, "voiceStyle") };
        let i = &m["vits"]; c.model.vits = OfflineTtsVitsModelConfig { model: w.of(i, "model"), lexicon: w.of(i, "lexicon"), tokens: w.of(i, "tokens"), data_dir: w.of(i, "dataDir"), noise_scale: num(i, "noiseScale"), noise_scale_w: num(i, "noiseScaleW"), length_scale: num(i, "lengthScale"), dict_dir: null() };
        c.model.num_threads = int(m, "numThreads"); c.model.debug = int(m, "debug"); c.model.provider = w.of(m, "provider"); c.max_num_sentences = int(v, "maxNumSentences");
        Ok(Mouth { s, it: Held::new(unsafe { (s.tts)(&c) }, s.tts_drop, "The natural voice")? })
    }
    /// One piece of text as sound, and its rate.
    pub fn say(&self, v: &Value) -> Result<(Vec<f32>, i32), String> {
        let mut w = Words::default(); let mut c: GenerationConfig = unsafe { std::mem::zeroed() }; let t = w.of(v, "text"); if t.is_null() { return Err("There is nothing to say.".into()); }
        c.sid = int(v, "sid"); c.speed = num(v, "speed"); c.num_steps = int(v, "numSteps"); c.silence_scale = num(v, "silenceScale"); if let Some(x) = v.get("extra") { c.extra = w.put(&x.to_string()); }
        unsafe {
            let a = (self.s.tts_make)(self.it.at, t, &c, null(), null()); if a.is_null() { return Err("The natural voice could not say it.".into()); }
            let out = if (*a).samples.is_null() || (*a).n <= 0 { Vec::new() } else { std::slice::from_raw_parts((*a).samples, (*a).n as usize).to_vec() }; let rate = (*a).sample_rate; (self.s.tts_audio_drop)(a); Ok((out, rate))
        }
    }
}
