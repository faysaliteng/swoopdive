'use strict';
/** What a model is called for people. The id itself, which is what is sent to the AI, stays as it is everywhere. Shared by the window, the bar and app/lib/ai-switch.js. */
const modelName = (() => {
  /** Some programs put the options of a model behind its id: "composer-2.5[fast=true]", "gpt-5.6[reasoning=high,fast=false]" → { base, words: what is switched on, in words }; null for an id without any. */
  function options(id) {
    const m = /^(.*[^\s[\]])\s*\[([^[\]]*)\]$/.exec(String(id || '').trim()); if (!m) return null; const say = (s) => s.trim().replace(/([a-z])(?=[A-Z])/g, '$1 ').replace(/[_-]+/g, ' ').toLowerCase().replace(/^(\d+)([km])$/, (_a, n, u) => n + u.toUpperCase());
    const words = m[2].split(/[,;&]/).map((x) => { const [k, ...v] = x.split(/[=:]/); const key = say(k); const is = say(v.join('=')); if (!v.length || /^(?:true|on|yes)$/.test(is)) return key; return !is || /^(?:false|off|no)$/.test(is) ? '' : /effort|reasoning|thinking|verbosity/.test(key) ? `${is} ${key}` : `${key} ${is}`; }).filter(Boolean);
    return { base: m[1], words };
  }
  const BRANDS = { composer: 'Composer', gpt: 'GPT', chatgpt: 'ChatGPT', deepseek: 'DeepSeek', openai: 'OpenAI', glm: 'GLM', minimax: 'MiniMax', llama: 'Llama', qwen: 'Qwen', gemini: 'Gemini', gemma: 'Gemma', grok: 'Grok', kimi: 'Kimi', mistral: 'Mistral', sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku', fable: 'Fable' };
  /** "anthropic/claude-sonnet-5-6-20261001" → "Sonnet 5.6", "gpt-5.6-mini" → "GPT-5.6 mini", "llama3.2:3b" → "Llama 3.2 3b". What is not known stays as it is written. */
  function short(id) {
    const o = options(id); if (o) return [short(o.base), ...o.words].join(', '); const last = String(id || '').split('/').pop().trim(); let t = last.replace(/^[^:/]{2,24}: (?=\S)/, '').replace(/[-_:@](?:latest|20\d{6}|20\d\d-\d\d-\d\d)$/i, '').replace(/^claude[-_ ](?=\w)/i, ''); const old = /^(\d+(?:[-.]\d+)?)[-_ ](sonnet|opus|haiku)(.*)$/i.exec(t); if (old) t = `${old[2]}-${old[1]}${old[3]}`;
    const w = t.replace(/(\d)-(?=\d(?:\D|$))/g, '$1.').split(/[-_: ]+/).filter(Boolean); if (!w.length) return last; const m = /^([a-z]+)(\d.*)$/i.exec(w[0]); if (m && BRANDS[m[1].toLowerCase()]) w.splice(0, 1, m[1], m[2]); const brand = BRANDS[w[0].toLowerCase()]; if (!brand) return last;
    const rest = w.slice(1).map((x) => BRANDS[x.toLowerCase()] || (/^(?:mini|nano|\d|[a-z]$)/.test(x) ? x : x.replace(/^[a-z]/, (c) => c.toUpperCase()))); return /^(?:GPT|GLM)$/.test(brand) && /^\d/.test(rest[0] || '') ? [`${brand}-${rest[0]}`, ...rest.slice(1)].join(' ') : [brand, ...rest].join(' ');
  }
  /** For a place where the id itself is shown: only what nobody can read, its options, becomes words. */
  const shown = (id) => (options(id) ? short(id) : String(id || ''));
  /** Its words alone, to find it by what was said. */
  const plain = (id) => { const o = options(id); return o ? [o.base, ...o.words].join(' ') : String(id || ''); };
  return { short, shown, plain };
})();
if (typeof module !== 'undefined') module.exports = modelName;
