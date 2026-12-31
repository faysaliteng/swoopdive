'use strict';
/**
 * A made-up program for calls, for the test of a whole call on Windows (win-try.js, part `call`): a page in Edge with one contact, Anna. She answers after a few seconds, speaks with a real spoken voice through the loudspeaker of the
 * computer, listens to the microphone the page was given, and says her next sentence when the caller has finished. What came in through that microphone is written down as a sound file, and when everything happened. Nobody is really called.
 */
const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn, execFileSync } = require('child_process');
const SAYS = ['Hello, this is Anna.', 'Yes, I will be there at seven o\'clock.', 'Thank you, goodbye.'];
const PAGE = `<!doctype html><html lang=en><meta charset=utf-8><title>Test phone</title><style>body{font:18px system-ui;margin:40px}button{font:inherit;padding:14px 26px;margin:14px 0}</style><h1>Anna</h1><p id=state>Not in a call</p><button id=go>Start voice call</button><button id=end hidden>End call</button><script>
const tell=(kind,x={})=>fetch('/told',{method:'POST',body:JSON.stringify({kind,at:Date.now(),...x})}).catch(()=>{});
const el=(i)=>document.getElementById(i); let ctx,stream,node,pcm=[],on=false,turn=0,clock=0,began=0,loud=0,quiet=0,speaks=false; const voices=[0,1,2].map((i)=>{const a=new Audio('/voice-'+i+'.wav');a.preload='auto';return a;});
const say=(i)=>{ if(!on||i>2) return; speaks=true; loud=0; quiet=0; const a=voices[i]; a.onended=()=>{ speaks=false; loud=0; quiet=0; tell('anna has said',{i}); }; tell('anna says',{i}); a.play().catch((e)=>tell('error',{what:'her voice: '+e})); };
el('go').onclick=async()=>{ turn=0; loud=0; quiet=0; speaks=false; el('go').hidden=true; el('end').hidden=false; el('state').textContent='Ringing…'; tell('rings');
 try{ stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}); }catch(e){ tell('error',{what:'no microphone: '+e}); return; } const t=stream.getAudioTracks()[0]; tell('microphone',{label:t.label});
 ctx=new AudioContext({sampleRate:16000}); const src=ctx.createMediaStreamSource(stream); node=ctx.createScriptProcessor(1024,1,1); src.connect(node); node.connect(ctx.destination); on=true;
 node.onaudioprocess=(e)=>{ const d=e.inputBuffer.getChannelData(0); let s=0; const o=new Int16Array(d.length); for(let i=0;i<d.length;i++){ s+=d[i]*d[i]; o[i]=Math.max(-1,Math.min(1,d[i]))*32767; } pcm.push(o); const r=Math.sqrt(s/d.length); const ms=d.length/16;
  if(!began||speaks) return; if(r>0.01){ if(!loud) tell('hears the caller',{turn,rms:r}); loud+=ms; quiet=0; } else if(loud){ quiet+=ms; if(quiet>1100){ if(loud>400){ tell('the caller has finished',{turn,ms:Math.round(loud)}); turn++; loud=0; quiet=0; say(turn); } else { loud=0; quiet=0; } } } };
 setTimeout(()=>{ if(!on) return; began=Date.now(); const show=()=>{ const s=Math.floor((Date.now()-began)/1000); el('state').textContent='0'+Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }; show(); clock=setInterval(show,500); tell('answers'); say(0); },3500); };
el('end').onclick=async()=>{ if(!on) return; on=false; clearInterval(clock); began=0; voices.forEach((a)=>a.pause()); stream.getTracks().forEach((t)=>t.stop()); node.disconnect(); el('state').textContent='Not in a call'; el('go').hidden=false; el('end').hidden=true; tell('ended',{turn}); const n=pcm.reduce((a,b)=>a+b.length,0); const all=new Int16Array(n); let i=0; for(const p of pcm){ all.set(p,i); i+=p.length; } pcm=[]; await fetch('/sound',{method:'POST',body:all.buffer}).catch(()=>{}); tell('sound kept'); };
tell('here');</script></html>`;
const wavOf = (pcm, rate) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); };

/** → { url, told: [], close() }; its page stands open in Edge. */
async function openPhone(dir) {
  const told = []; const file = (i) => path.join(dir, `anna-${i}.wav`); const words = SAYS.map((t, i) => `$s.SetOutputToWaveFile('${file(i).replace(/'/g, "''")}', $f); $s.Speak('${t.replace(/'/g, "''")}');`).join(' ');
  execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 22050, ([System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen), ([System.Speech.AudioFormat.AudioChannel]::Mono); $s.SelectVoiceByHints('Female'); ${words} $s.Dispose()`], { timeout: 60000, windowsHide: true });
  const server = http.createServer((q, r) => {
    const v = /^\/voice-(\d)\.wav/.exec(q.url); if (v) { const b = fs.readFileSync(file(v[1])); r.writeHead(200, { 'content-type': 'audio/wav', 'content-length': b.length }); r.end(b); return; }
    if (q.url === '/all') { r.end(JSON.stringify(told)); return; } if (q.method === 'POST') { const all = []; q.on('data', (d) => all.push(d)); q.on('end', () => { const b = Buffer.concat(all); if (q.url === '/sound') fs.writeFileSync(path.join(dir, 'what-anna-heard.wav'), wavOf(b, 16000)); else try { told.push(JSON.parse(b.toString())); } catch (_) { /* half a line */ } r.end('{}'); }); return; }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(PAGE);
  }); await new Promise((r) => { server.listen(0, '127.0.0.1', r); }); const url = `http://127.0.0.1:${server.address().port}`;
  const exe = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find((f) => fs.existsSync(f)); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-phone-'));
  const edge = spawn(exe, [`--user-data-dir=${data}`, '--no-first-run', '--no-default-browser-check', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--window-position=60,40', '--window-size=900,640', '--new-window', url], { stdio: 'ignore' });
  for (const t = Date.now(); !told.some((x) => x.kind === 'here');) { if (Date.now() - t > 40000) throw new Error('the page of the phone did not come'); await new Promise((r) => { setTimeout(r, 100); }); }
  return { url, told, close() { server.close(); try { execFileSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) { /* gone */ } } };
}
/** What the stand-in AI says in the call: it answers what Anna has said, as the rules for the talk ask for it. */
function inCall(asked) {
  if (/happy new year/i.test(asked)) { if (/already said goodbye/.test(asked)) return 'GOODBYE'; return /They have just answered/.test(asked) ? 'Hello Anna, this is SwoopDive, a digital assistant. I am calling to wish you a very happy new year!' : 'Thank you, all the best to you. Goodbye! GOODBYE'; }
  if (/They have just answered/.test(asked)) return 'Hello Anna, this is SwoopDive, a digital assistant. Are you coming to dinner tonight?'; if (/already said goodbye/.test(asked)) return 'GOODBYE'; if (/The time for this call is over/.test(asked)) return 'I have to go now, goodbye.';
  const last = asked.slice(asked.lastIndexOf('So far:')); if (/seven|7/i.test(last)) return 'Wonderful, then we see you at seven. Goodbye! GOODBYE'; if (/\(silence\)/.test(last)) return 'Are you still there?'; return 'And at what time will you be there?';
}
module.exports = { openPhone, inCall, SAYS };
