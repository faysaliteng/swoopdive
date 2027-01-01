'use strict';
// What the user has switched off while SwoopDive heard them stays off, also after a restart; what it says about the microphone is so; and it listens to a microphone, never to the computer's own sound. Everything here is made up: no device, no volume, no window.
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const { createMic } = require('../app/ui/mic'); const { createMicCare } = require('../app/lib/mic-care'); const rest = (ms = 5) => new Promise((r) => { setTimeout(r, ms); }); const err = (n) => Object.assign(new Error(n), { name: n });
/**
 * A computer with these inputs: { name: { state: 'on' | 'off' | 'unplugged', loud, muted, dumb } }; `dumb`: it has a switch of its own, which nobody can see. Page and care are wired to each other as in app.js and main.js.
 * `kept`: what stands in the settings, the same object after a restart.
 */
function pc({ platform = 'win32', devs, usual = Object.keys(devs)[0], kept = {}, self = true, standby = true, opens = true, listen = null, voiced = true }) {
  const w = { devs, usual, told: [], events: [], sent: [], sys: [], envs: [], opened: '', opens: 0, kept, standby, off: [], settings: 0, chosen: kept.name || '' }; const on = () => Object.keys(devs).filter((n) => devs[n].state === 'on'); const gives = (n) => !!devs[n] && devs[n].state === 'on' && !devs[n].muted && devs[n].loud > 0 && !devs[n].dumb;
  const open1 = (n) => { const d = devs[n]; if (!d || d.state !== 'on') throw err('NotFoundError'); return { name: n, getTracks: () => [{ stop() {} }], getAudioTracks: () => [{ label: n, stop() {} }] }; };
  const media = { enumerateDevices: async () => on().map((n) => ({ kind: 'audioinput', deviceId: `id ${n}`, label: n })), getUserMedia: async ({ audio }) => { if (w.slow) await rest(w.slow); if (w.off.length) throw err('NotAllowedError'); return open1(audio.deviceId ? audio.deviceId.exact.slice(3) : on().includes(w.usual) ? w.usual : on()[0]); } };
  const mic = createMic({ media, listen: async (s) => gives(s.name) }); let now = 1e6; w.mic = mic; w.piece = () => w.c.sound(w.opened && gives(w.opened) ? new Float32Array([0.01]) : new Float32Array(160));
  w.start = async () => { if (!w.standby || !opens || w.opens++ > 40) return; try { const g = await mic.open({ audio: { echoCancellation: true }, wish: w.chosen }); w.opened = g.name; if (platform !== 'linux') w.c.opened({ name: g.name, other: g.other, names: await mic.names() }); w.piece(); } catch (e) { w.opened = ''; w.c.failed({ why: e.why, names: e.names, phone: e.phone }); } };
  const volume = async (file, a, env = {}) => {
    w.sys.push(a.join(' ')); w.envs.push(env); const d = devs[w.usual] || {}; if (/input volume of/.test(a[1])) return String(d.muted ? 0 : d.loud); if (/^set volume input volume/.test(a[1])) { if (!d.fixed) { d.loud = 80; d.muted = false; } return ''; }
    if (a[0] === 'get-source-mute') return env.LC_ALL === 'C' ? `Mute: ${d.muted ? 'yes' : 'no'}` : `Muto: ${d.muted ? 'sì' : 'no'}`; if (a[0] === 'get-source-volume') return `Volume: front-left: 19661 /  ${d.loud}% / -31 dB`; if (a[0] === 'set-source-mute') d.muted = false; if (a[0] === 'set-source-volume') d.loud = parseInt(a[2], 10); return '';
  };
  w.c = createMicCare({ platform, every: 1e6, proof: 40, self: () => self, clock: () => now, wanted: () => w.standby, voiced: () => voiced, reopen: () => { w.start(); }, settings: () => { w.settings++; }, run: volume, listen: listen ? () => listen(w) : null, choose: async (n) => { w.chosen = n; kept.name = n; return { ok: true }; }, chosen: () => w.chosen,
    hushed: (x) => { if (x !== undefined) kept.hushed = x; return kept.hushed || ''; }, agreed: (x) => { if (x !== undefined) kept.agreed = x; return !!kept.agreed; }, stays: (x) => { if (x !== undefined) kept.stays = JSON.parse(JSON.stringify(x)); return kept.stays || []; },
    emit: (e) => { w.events.push(e); if (e.text) w.told.push(e.text); }, page: (e) => { w.events.push(e); if (platform === 'linux') return; if (e.kind === 'mic_look') mic.look({ name: e.name, stay: e.stay }).then((r) => w.c.looked(r)); else mic.forget(); },
    native: async (x) => { w.sent.push(x); if (x.do === 'state') return { ok: true, mic: w.usual }; if (x.do === 'mics') return platform === 'linux' ? null : { ok: true, off: w.off, mics: Object.entries(devs).map(([n, d]) => ({ id: n, name: n, state: d.state, usual: n === w.usual && d.state === 'on', muted: !!d.muted, loud: d.loud, ...(d.form === undefined ? {} : { form: d.form }) })) }; if (x.do === 'mend') { const d = devs[x.mic]; d.state = 'on'; d.muted = false; d.loud = d.loud || 80; return { ok: true }; } if (x.do === 'flip') return w.flip ? w.flip() : { ok: true }; return { ok: false }; } });
  w.still = async (s = 61) => { now += 20000; if (w.opened && gives(w.opened)) { w.piece(); return; } w.c.sound(new Float32Array(16000 * s)); await rest(30); }; w.mends = () => w.sent.filter((x) => ['mend', 'flip'].includes(x.do)).length + w.sys.filter((x) => /^(?:-e )?set/.test(x)).length; w.last = () => w.events.filter((e) => e.kind === 'mic_trouble').pop() || { on: false }; return w;
}
const MACMIC = 'MacBook Pro Microphone'; const fresh = (loud = 80) => ({ state: 'on', loud });

test('muted by the user while it heard them: after a restart it stays muted and is said, on all three systems, until they want it back or sound comes again', async () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const devs = { [MACMIC]: fresh() }; const kept = {}; let w = pc({ platform, devs, kept }); await w.start(); await rest(); devs[MACMIC].muted = true; await w.still(); await w.still(); assert.equal(w.mends(), 0, `${platform}: the same run`); assert.match(w.last().text || '', /is muted|turned down/, platform); w.c.close();
    w = pc({ platform, devs, kept }); await w.start(); await rest(); await w.still(); await w.still(); assert.equal(w.mends(), 0, `${platform}: after a restart`); assert.equal(devs[MACMIC].muted, true, platform); assert.equal(w.last().on, true); assert.equal(w.last().button, 'Unmute it');
    const r = await w.c.fix(); assert.equal(r.ok, true); assert.equal(devs[MACMIC].muted, false, `${platform}: they said otherwise`); assert.match(r.why, /I hear you now/); assert.deepEqual(kept.stays, []); w.c.close();
    devs[MACMIC].muted = true; w = pc({ platform, devs, kept }); await w.start(); await rest(); await w.still(); await rest(60); assert.equal(devs[MACMIC].muted, false, `${platform}: found muted, it is turned up again`); w.c.close();
  }
});
test('unmuted by the user themselves between two starts: what was kept is over, and the next mute that is found is none of theirs', async () => {
  const devs = { Headset: fresh() }; const kept = {}; let w = pc({ devs, kept }); await w.start(); await rest(); devs.Headset.muted = true; await w.still(); w.c.close(); assert.equal((kept.stays || []).length, 1); devs.Headset.muted = false; w = pc({ devs, kept }); await w.start(); await rest(); assert.deepEqual(kept.stays, []); w.c.close();
});
test('switched off in Windows, or the switch for privacy, while it heard them: both stay off after a restart; what was never heard is still switched on', async () => {
  const devs = { 'Microphone (USB)': fresh() }; const kept = { agreed: true }; let w = pc({ devs, kept }); await w.start(); await rest(); devs['Microphone (USB)'].state = 'off'; await w.start(); await rest(20); assert.equal(w.mends(), 0); w.c.close(); w = pc({ devs, kept }); await w.start(); await rest(20); assert.equal(w.mends(), 0, 'after a restart'); assert.equal(w.last().button, 'Switch it on'); w.c.close();
  const one = { 'Microphone (USB)': fresh() }; const k2 = { agreed: true }; w = pc({ devs: one, kept: k2 }); await w.start(); await rest(); w.off = ['all']; await w.start(); await rest(20); assert.equal(w.mends(), 0); w.c.close(); w = pc({ devs: one, kept: k2 }); w.off = ['all']; await w.start(); await rest(20); assert.equal(w.mends(), 0, 'the switch for privacy, after a restart'); w.c.close();
  const two = { 'Headset Microphone': { state: 'off', loud: 80 } }; w = pc({ devs: two }); await w.start(); await rest(60); assert.equal(two['Headset Microphone'].state, 'on', 'found switched off'); w.c.close();
});
test('the one that the user has muted is not left for a webcam after the restart either; one with a switch of its own neither', async () => {
  for (const how of ['muted', 'dumb']) { const devs = { Headset: fresh(), 'Webcam C920': fresh() }; const kept = {}; let w = pc({ devs, kept }); await w.start(); await rest(); devs.Headset[how] = true; await w.still(); w.c.close(); w = pc({ devs, kept }); await w.start(); await rest(); await w.still(); await rest(60); assert.equal(w.opened, 'Headset', how); assert.equal(w.last().on, true, how); await w.c.fix(); await w.still(); await rest(60); assert.equal(w.opened, how === 'muted' ? 'Headset' : 'Webcam C920', `${how}: they want to be heard again`); w.c.close(); }
});

test('“It works” and “I hear you now” are said only when sound has come out of it', async () => {
  let w = pc({ devs: { Headset: fresh() } }); await w.start(); await rest(); assert.equal((await w.c.fix()).why, 'I listen through “Headset”. It works.'); w.devs.Headset.dumb = true; let r = await w.c.fix(); assert.equal(r.ok, false); assert.match(r.error, /“Headset” is open, but no sound/); w.c.close();
  w = pc({ devs: { Headset: fresh() }, standby: false }); r = await w.c.fix(); assert.equal(w.opens, 0); assert.doesNotMatch(r.why, /It works|hear you now|have opened/); assert.match(r.why, /only while you press the button.*turn on your microphone/); w.c.close(); w = pc({ devs: { Headset: fresh() }, standby: false, voiced: false }); assert.match((await w.c.fix()).why, /^Talking to me is turned off\..*turn on your microphone/); w.c.close();
  w = pc({ devs: { Headset: { state: 'on', loud: 80, muted: true, dumb: true } }, self: false }); await w.start(); await w.still(6); r = await w.c.fix(); assert.equal(w.devs.Headset.muted, false); assert.match(r.why, /^I have turned the microphone up\. But no sound/); await rest(30); assert.match(w.last().text, /gives no sound at all/, 'it is not muted any more: that must not stand there'); w.c.close();
  w = pc({ devs: {} }); w.devs['Microphone (USB)'] = { state: 'off', loud: 80 }; w.c.failed({ why: 'none' }); w.standby = false; await rest(20); r = await w.c.fix(); assert.doesNotMatch(r.why, /hear you now/, 'nobody listens'); w.c.close();
});
test('a Mac whose volume does not move: that is said, and not that it was turned up', async () => {
  const devs = { [MACMIC]: { state: 'on', loud: 0, fixed: true } }; const w = pc({ platform: 'darwin', devs }); await w.start(); await rest(); await w.still(6); await rest(60); assert.ok(!w.told.some((t) => /I have turned it up/.test(t)), w.told.join(' | ')); assert.equal(w.last().on, true); const r = await w.c.fix(); assert.equal(r.ok, false); w.c.close();
});
test('“Turn on your microphone” turns the listening on where the user had turned it off, and then tells the truth about it', async () => {
  const turnsOn = async (x) => { if (x.standby) return null; x.standby = true; x.start(); return { ok: true, why: '' }; }; let w = pc({ devs: { Headset: fresh() }, standby: false, listen: turnsOn }); let r = await w.c.want('on'); assert.equal(w.opened, 'Headset'); assert.match(r.why, /^I listen for my name now\. I listen through “Headset”\. It works\.$/); assert.match((await w.c.want('on')).why, /^I listen through “Headset”\. It works\.$/, 'it was on already'); w.c.close();
  w = pc({ devs: { Headset: fresh() }, standby: false, listen: async () => ({ ok: true, why: 'I am downloading the listening part “Precise” now, 560 MB, once.' }) }); r = await w.c.want('on'); assert.match(r.why, /downloading/); assert.doesNotMatch(r.why, /works|listen for/); w.c.close();
  w = pc({ devs: { Headset: fresh() }, standby: false, listen: async () => ({ ok: false, error: 'not now' }) }); assert.deepEqual(await w.c.want('on'), { ok: false, error: 'not now' }); w.c.close();
  w = pc({ devs: { Headset: { state: 'on', loud: 80, muted: true } }, self: false, listen: async () => { throw new Error('something is wrong with it: that comes first'); } }); await w.start(); await w.still(6); r = await w.c.want('on'); assert.match(r.why, /turned the microphone up\. I hear you now/); w.c.close();
});
test('“I listen through …” is said of the one that is really open', async () => {
  const w = pc({ devs: { Headset: fresh(), 'USB Webcam': fresh() } }); await w.start(); await rest(); const old = setInterval(() => { w.c.sound(new Float32Array([0.01])); }, 1); w.slow = 12; assert.equal((await w.c.want('use', 'webcam')).why, 'I listen through “USB Webcam” now.', 'the last sound of the one before does not count'); clearInterval(old); w.slow = 0; w.devs.Headset.dumb = true; assert.match((await w.c.want('use', 'headset')).why, /but no sound comes out/); await w.c.want('use', 'webcam'); const r = await w.c.want('pick', 'Gone'); assert.equal(r.ok, false); assert.match(r.error, /“Gone” cannot be used now\. I listen through/); w.c.close();
});

test('the message goes without “I hear you again” when it is put away or the voice is turned off, and with it at the first sound', async () => {
  const w = pc({ devs: { Headset: fresh() } }); await w.start(); await rest(); w.devs.Headset.muted = true; await w.still(); assert.equal(w.last().on, true); w.c.hide(); assert.equal(w.last().on, false); assert.ok(!w.last().works, 'put away'); w.devs.Headset.muted = false; await w.still(); assert.ok(!w.last().works, 'nobody reads it any more'); w.devs.Headset.muted = true; await w.still(); assert.equal(w.last().on, true); w.devs.Headset.muted = false; await w.still(); assert.deepEqual(w.last(), { kind: 'mic_trouble', on: false, works: true }); w.c.close();
  const v = pc({ devs: { Headset: { state: 'on', loud: 80, dumb: true } } }); v.off = ['all']; await v.start(); await rest(20); assert.equal(v.last().on, true); v.off = []; await v.start(); await rest(); assert.equal(v.last().on, false); assert.ok(!v.last().works, 'it is open, but nothing was heard yet'); v.devs.Headset.dumb = false; await v.still(); assert.equal(v.last().works, true); v.c.close();
});
test('the voice is turned off: the message goes; while somebody still listens it stays', async () => {
  const w = pc({ devs: { Headset: fresh() } }); w.off = ['all']; await w.start(); await rest(20); assert.equal(w.last().on, true); w.c.off(); assert.equal(w.c.state().on, true, 'it is still to listen'); w.standby = false; assert.equal(w.c.state().on, true, 'a talk by button that has failed is over, and they still have to read why'); w.c.off(); assert.equal(w.c.state().on, false); assert.deepEqual(w.last(), { kind: 'mic_trouble', on: false }); w.c.close();
});
test('something changes while nobody is to be heard: the message goes only when that is what was wrong', async () => {
  const w = pc({ devs: { Headset: fresh() }, standby: true }); const c = createMicCare({ platform: 'win32', every: 10, proof: 20, wanted: () => false, emit: (e) => w.events.push(e), native: async (x) => (x.do === 'mics' ? { ok: true, off: w.off, mics: Object.keys(w.devs).map((n) => ({ id: n, name: n, state: 'on', loud: 80 })) } : { ok: true }) });
  w.off = ['all']; c.failed({ why: 'off' }); await rest(40); w.devs.Other = fresh(); await rest(60); assert.equal(c.state().on, true, 'another one was plugged in, and the switch is still off'); w.off = []; await rest(60); assert.equal(c.state().on, false); c.close(); w.c.close();
});

const REAL = 'Microphone (Realtek(R) Audio)'; const MIX = ['Stereo Mix (Realtek(R) Audio)', 'Stereomix (Realtek High Definition Audio)', 'Mixage stéréo (Realtek(R) Audio)', 'Mezcla estéreo (Realtek(R) Audio)', 'Missaggio stereo (Realtek(R) Audio)', 'Mixagem estéreo (Realtek(R) Audio)', 'Miks stereo (Realtek(R) Audio)', 'Стерео микшер (Realtek(R) Audio)', 'Stereo Karışımı (Realtek(R) Audio)', '立体声混音 (Realtek(R) Audio)', 'ステレオ ミキサー (Realtek(R) Audio)', '스테레오 믹스(Realtek(R) Audio)', 'What U Hear (Sound Blaster)', 'Wave Out Mix (Conexant)', 'Mono Mix (IDT)', 'Loopback L + R (Scarlett)', 'Monitor of Built-in Audio Analog Stereo'];
test('the computer’s own sound is no microphone: never switched on, never opened, never offered, in any language', async () => {
  for (const n of MIX) {
    let w = pc({ devs: { [REAL]: { state: 'unplugged', loud: 80 }, [n]: { state: 'off', loud: 80 } }, usual: '' }); await w.start(); await rest(15); assert.equal(w.mends(), 0, n); assert.match(w.last().text, /“Microphone \(Realtek\(R\) Audio\)” is not plugged in/, n); w.c.close();
    w = pc({ devs: { [n]: fresh() }, usual: n }); await w.start(); await rest(15); assert.equal(w.opened, '', n); assert.match(w.last().text, /I find no microphone on this computer/, n); w.c.close();
    w = pc({ devs: { [n]: fresh(), Headset: fresh() }, usual: n }); await w.start(); await rest(15); assert.equal(w.opened, 'Headset', n); assert.deepEqual(w.c.state().names, ['Headset'], n); w.c.close();
  }
  const w = pc({ devs: { Headset: { state: 'on', loud: 80, dumb: true }, [MIX[0]]: fresh() } }); await w.start(); await w.still(6); await rest(20); assert.equal(w.opened, 'Headset', 'it gives sound, but not that of the user'); w.c.close();
});
test('a real microphone whose name sounds alike is one: the same names never leave one out', async () => {
  for (const n of ['Stereo Mixer Mic (USB)', 'Yeti Stereo Microphone', 'Microphone (Mixer USB)', 'Loopback Audio', 'RØDE Wave Mic', 'Monitor Mic (LG)', 'Headset (Mono)', 'USB Mixer', 'Analogue 1 + 2 (Focusrite USB Audio)', 'Line (Focusrite USB Audio)', 'Mikrofonarray', 'Mixcder E9', 'What a Mic', 'Microfono', 'মাইক্রোফোন']) { const w = pc({ devs: { [n]: fresh() } }); await w.start(); await rest(); assert.equal(w.opened, n, n); w.c.close(); }
});
test('by itself only what is clearly a microphone is switched on; a line is offered with a button', async () => {
  for (const [n, form, by] of [['Microphone (USB)', undefined, true], ['Mikrofon (Realtek)', undefined, true], ['Micrófono (Realtek)', undefined, true], ['Headset Earphone', undefined, true], ['麦克风 (Realtek)', undefined, true], ['HD Webcam C270', undefined, true], ['Hljóðnemi (Realtek)', 4, true], ['Hljóðnemi (Realtek)', undefined, false], ['Line In (Realtek(R) Audio)', undefined, false], ['Line In (Headset Mic Adapter)', 2, false], ['Digital Audio (S/PDIF)', undefined, false], ['Microphone digital', 8, false], ['Aux (Realtek)', undefined, false]]) {
    const w = pc({ devs: { [n]: { state: 'off', loud: 80, form } }, usual: '' }); await w.start(); await rest(15); assert.equal(w.mends() > 0, by, `${n} ${form}`); if (!by) { assert.equal(w.last().button, 'Switch it on', n); assert.ok(w.last().text.includes(n), n); await w.c.fix(); assert.equal(w.devs[n].state, 'on', n); } w.c.close();
  }
  const w = pc({ devs: { 'Line In (Realtek(R) Audio)': { state: 'off', loud: 80 }, [REAL]: { state: 'unplugged', loud: 80 }, 'Stereo Mix (Realtek(R) Audio)': { state: 'off', loud: 80 } }, usual: '' }); await w.start(); await rest(15); assert.match(w.last().text, /Microphone.*not plugged in/, 'the real one goes first'); w.c.close();
});

test('the volume is touched only where it is that of the open microphone', async () => {
  const two = (loud) => ({ [MACMIC]: { state: 'on', loud }, 'Yeti Stereo Microphone': { state: 'on', loud: 80, dumb: true } }); let w = pc({ platform: 'darwin', devs: two(0), kept: { name: 'Yeti Stereo Microphone' } }); await w.start(); await w.still(6); await rest(60); assert.equal(w.devs[MACMIC].loud, 0, 'turned down on purpose, and not the one that is listened to'); assert.equal(w.mends(), 0); assert.match(w.last().text, /“Yeti Stereo Microphone” gives no sound/); w.c.close();
  w = pc({ platform: 'win32', usual: 'Built-in Microphone', devs: { 'Built-in Microphone': { state: 'on', loud: 0 }, 'Yeti (other name)': { state: 'on', loud: 80, dumb: true } }, kept: { name: 'Yeti (other name)' } }); w.c.opened({ name: 'Yeti as the page calls it' }); await w.still(6); await rest(20); assert.equal(w.mends(), 0); w.c.close();
});
test('the chosen one is silent and another one hears: that one is taken for now and said once, and not opened again and again', async () => {
  const w = pc({ platform: 'darwin', devs: { [MACMIC]: fresh(60), 'Yeti Stereo Microphone': { state: 'on', loud: 80, dumb: true } }, kept: { name: 'Yeti Stereo Microphone' } }); await w.start(); for (let i = 0; i < 6; i++) { await w.still(6); await rest(10); }
  assert.equal(w.opened, MACMIC); assert.ok(w.opens <= 3, `${w.opens} times`); assert.deepEqual(w.told, [`I listen through “${MACMIC}”, because the microphone that you have chosen gives no sound.`]); assert.equal(w.chosen, 'Yeti Stereo Microphone', 'the choice stays'); assert.equal(await w.mic.better(w.chosen), false, 'something else was plugged in');
  const yeti = w.devs['Yeti Stereo Microphone']; yeti.state = 'unplugged'; assert.equal(await w.mic.better(w.chosen), false); yeti.state = 'on'; yeti.dumb = false; assert.equal(await w.mic.better(w.chosen), true, 'plugged in anew'); await w.start(); await rest(); assert.equal(w.opened, 'Yeti Stereo Microphone'); w.c.close();
  const v = pc({ platform: 'darwin', devs: { [MACMIC]: fresh(60), Yeti: { state: 'on', loud: 80, dumb: true } }, kept: { name: 'Yeti' } }); await v.start(); await v.still(6); await rest(20); assert.equal(v.opened, MACMIC); v.devs.Yeti.dumb = false; assert.match((await v.c.want('use', 'yeti')).why, /“Yeti” now/, 'said once more, it counts at once'); v.c.close();
});
test('Linux: the mute is read in any language, and a volume that the user has set is left as it is', async () => {
  let w = pc({ platform: 'linux', devs: { Built: { state: 'on', loud: 30, muted: true } } }); await w.start(); await w.still(6); await rest(60); assert.ok(w.envs.every((e) => e.LC_ALL === 'C')); assert.equal(w.devs.Built.muted, false); assert.equal(w.devs.Built.loud, 30); assert.match(w.told[0], /was muted or turned down/); w.c.close();
  w = pc({ platform: 'linux', devs: { Built: { state: 'on', loud: 0, muted: false } } }); await w.start(); w.c.sound(new Float32Array(16000 * 6)); await rest(60); assert.equal(w.devs.Built.loud, 80); w.c.close();
});

test('muted before the start, with a webcam beside it: it is made audible, or asked about, before another one is taken', async () => {
  const two = () => ({ Headset: { state: 'on', loud: 90, muted: true }, 'Webcam C920': fresh(90) }); let w = pc({ devs: two() }); await w.start(); await w.still(6); await rest(60); assert.equal(w.opened, 'Headset'); assert.deepEqual(w.told, ['The microphone “Headset” was muted or turned down. I have turned it up.']); w.c.close();
  w = pc({ devs: two(), self: false }); await w.start(); await w.still(6); await rest(60); assert.equal(w.opened, 'Headset'); assert.equal(w.last().button, 'Unmute it'); assert.ok(!w.events.some((e) => e.kind === 'mic_look')); w.c.close();
  w = pc({ devs: { Headset: { state: 'on', loud: 90, dumb: true }, 'Webcam C920': fresh(90) } }); await w.start(); await w.still(6); await rest(20); assert.equal(w.opened, 'Webcam C920', 'not muted, and still nothing: the other one'); w.c.close();
});
test('a microphone that cannot be made audible by itself gives way to one that hears', async () => {
  const w = pc({ platform: 'darwin', devs: { [MACMIC]: { state: 'on', loud: 0, fixed: true }, 'Webcam C920': fresh(90) } }); await w.start(); await w.still(6); await rest(80); assert.equal(w.opened, 'Webcam C920'); w.c.close();
});

test('the switch of Windows takes its time: the answer that comes late, or is lost, is looked up, and the name of the one that stays off is told', async () => {
  let w = pc({ devs: { Headset: fresh() } }); w.off = ['desktop']; await w.start(); await rest(20); w.flip = () => { w.off = []; return { ok: false, error: 'helper timed out' }; }; let r = await w.c.fix(); assert.equal(r.ok, true, 'it is on'); assert.equal(w.settings, 0); assert.match(r.why, /I hear you now/); w.c.close();
  w = pc({ devs: { Headset: fresh() } }); w.off = ['desktop']; await w.start(); await rest(20); w.flip = () => ({ ok: false, left: ['Let desktop apps access your microphone'] }); r = await w.c.fix(); assert.match(r.error, /“Let desktop apps access your microphone”/); w.flip = () => ({ ok: false, error: 'helper timed out' }); r = await w.c.fix(); assert.equal(r.ok, false); assert.doesNotMatch(r.error, /did not let me/, 'nobody knows that'); w.c.close();
});
test('the same words tell the computer’s own sound in the window and in the program', () => {
  const at = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); const of = (f) => (/const OWN = (\/.+?\/i);/.exec(at(f)) || [])[1]; assert.ok(of('app/ui/mic.js')); assert.equal(of('app/ui/mic.js'), of('app/lib/mic-care.js'));
});
