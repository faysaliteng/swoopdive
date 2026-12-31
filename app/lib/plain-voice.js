'use strict';
/**
 * The computer's own voice as a piece of sound, for a call: when no natural voice is there for a language, what is said has to go into the call all the same, and the loudspeaker is not heard there
 * while SwoopDive's microphone is the one of the computer. The Mac and Windows can write their voice into a file; null where that is not so, or where there is no voice for the language.
 */
const cp = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const WIN = `$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; $t=[Console]::In.ReadToEnd(); Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $v=$s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $env:SWOOPDIVE_LANG } | Select-Object -First 1; if (-not $v) { exit 4 }; $s.SelectVoice($v.VoiceInfo.Name); $s.SetOutputToWaveFile($env:SWOOPDIVE_WAV, (New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 22050, ([System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen), ([System.Speech.AudioFormat.AudioChannel]::Mono))); $s.Speak($t); $s.Dispose()`;
/** 16 bit, one voice; the parts of the file may come in any order. */
function sound(b) {
  if (b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF') return null; let rate = 0; let data = null; for (let i = 12; i + 8 <= b.length;) { const n = b.readUInt32LE(i + 4); const id = b.toString('latin1', i, i + 4); if (id === 'fmt ') { if (b.readUInt16LE(i + 10) !== 1 || b.readUInt16LE(i + 22) !== 16) return null; rate = b.readUInt32LE(i + 12); } if (id === 'data') { data = b.subarray(i + 8, Math.min(b.length, i + 8 + n)); break; } i += 8 + n + (n % 2); }
  if (!rate || !data || data.length < 2) return null; const samples = new Float32Array(data.length >> 1); for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2) / 32768; return { samples, rate };
}
const runs = (file, args, { input, env }) => new Promise((yes) => { const c = cp.execFile(file, args, { timeout: 20000, windowsHide: true, env: { ...process.env, ...env }, maxBuffer: 1 << 20 }, (e, out) => yes({ ok: !e, out: String(out || '') })); c.stdin.on('error', () => {}); c.stdin.end(input || ''); });
function createPlainVoice({ platform = process.platform, run = runs, dir = os.tmpdir() } = {}) {
  let names = null; let n = 0;
  /** The first voice of the Mac for a language; `say -v ?` has one in each line: its name, then en_US. */
  const voice = async (lang) => { names = names || run('/usr/bin/say', ['-v', '?'], {}).then((r) => r.out.split('\n').map((l) => /^(.+?)\s+([a-z]{2,3})[_-]\w+\s+#/.exec(l)).filter(Boolean).map((m) => ({ name: m[1].trim(), lang: m[2] }))); return ((await names).find((v) => v.lang === lang) || {}).name || ''; };
  return async function plain({ text, lang = 'en' }) {
    const l = String(lang || 'en').toLowerCase().split(/[-_]/)[0]; const t = String(text || '').trim(); if (!t || !/^[a-z]{2,3}$/.test(l) || !['darwin', 'win32'].includes(platform)) return null; const f = path.join(dir, `swoopdive-plain-${process.pid}-${++n}.wav`);
    try {
      if (platform === 'darwin') { const v = await voice(l); if (!v) return null; const r = await run('/usr/bin/say', ['-v', v, '-o', f, '--file-format=WAVE', '--data-format=LEI16@22050', '-f', '-'], { input: t }); if (!r.ok) return null; } else { const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WIN], { input: t, env: { SWOOPDIVE_LANG: l, SWOOPDIVE_WAV: f } }); if (!r.ok) return null; }
      return sound(fs.readFileSync(f));
    } catch (_) { return null; } finally { try { fs.unlinkSync(f); } catch (_) { /* was not written */ } }
  };
}
module.exports = { createPlainVoice, sound };
