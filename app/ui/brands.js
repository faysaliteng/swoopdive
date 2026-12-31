'use strict';
/**
 * The small marks beside the names of the AIs, the same ones in the window and in the bar. What each of them is, and where it comes from: brands/LICENSE.md. They stand beside the plain name and never
 * instead of it, so for a screen reader they are not there. An AI without a mark gets its first letter in a quiet round; nothing is drawn for it, and nothing is ever loaded from the internet.
 */
const brands = (() => {
  /** Marks of one colour are drawn in the colour of the words beside them (brands.css); the others are pictures. */
  const ONE = ['copilot', 'cursor', 'glm', 'grok', 'kimi', 'lmstudio', 'ollama', 'openai', 'openrouter']; const MANY = ['claude', 'codex', 'cohere', 'deepseek', 'gemini', 'huggingface', 'meta', 'microsoft', 'minimax', 'mistral', 'nvidia', 'perplexity', 'qwen'];
  /** The programs with a plan, and the services of src/services.js by their names. */
  const NAMED = { 'Claude Code': 'claude', Claude: 'claude', Codex: 'codex', Grok: 'grok', Kimi: 'kimi', 'GitHub Copilot': 'copilot', Cursor: 'cursor', OpenAI: 'openai', 'OpenAI (chat models)': 'openai', 'Google Gemini': 'gemini', 'Google Gemini (chat models)': 'gemini', Anthropic: 'claude', OpenRouter: 'openrouter', Perplexity: 'perplexity', xAI: 'grok', Mistral: 'mistral', DeepSeek: 'deepseek', 'Hugging Face': 'huggingface', NVIDIA: 'nvidia', 'Moonshot (Kimi)': 'kimi', 'Alibaba (Qwen)': 'qwen', 'Z.ai (GLM)': 'glm', MiniMax: 'minimax', Cohere: 'cohere', Ollama: 'ollama', 'LM Studio': 'lmstudio' };
  /** Whose a model is, by its own name: a service like OpenRouter has those of many makers. Of "nvidia/llama-3.3-nemotron" the last word decides, so the order counts. */
  const MODELS = [['deepseek', /deepseek/], ['claude', /claude|\b(?:opus|sonnet|haiku|fable)\b/], ['openai', /\b(?:chat)?gpt|codex|\bo[134](?:-|\b)/], ['nvidia', /nemotron/], ['gemini', /gemini|gemma/], ['grok', /grok/], ['qwen', /qwen|\bqwq|\bqvq/], ['mistral', /mistral|mixtral|codestral|pixtral|ministral|magistral|devstral/], ['meta', /llama/], ['cohere', /\bcommand-|\baya\b|c4ai/], ['kimi', /kimi|moonshot/], ['glm', /\bglm|chatglm/], ['minimax', /minimax/], ['microsoft', /\bphi[-\d]|\bmai-/], ['perplexity', /sonar|perplexity/]];
  const of = (name) => NAMED[name] || ''; const model = (id) => { const t = String(id || '').toLowerCase().replace(/^ollama\//, ''); const m = t && MODELS.find(([, re]) => re.test(t)); return m ? m[0] : ''; };
  /** Codex is a program of OpenAI: its models are no other maker's. */
  const maker = (b) => (b === 'codex' ? 'openai' : b);
  /** In the list of one AI a mark says something only where models of other makers are among them: then each has one. */
  const mixed = (name, ids) => ids.some((id) => model(id) && maker(model(id)) !== maker(of(name)));
  const letter = (name) => (/[\p{L}\p{N}]/u.exec(String(name || '').split('/').pop()) || ['?'])[0].toUpperCase();
  function mark(b, name = '') {
    if (MANY.includes(b)) { const i = document.createElement('img'); i.src = `brands/${b}.svg`; i.alt = ''; i.draggable = false; i.className = `maker b-${b}`; return i; }
    const s = document.createElement('span'); s.className = ONE.includes(b) ? `maker one b-${b}` : 'maker letter'; s.setAttribute('aria-hidden', 'true'); if (!ONE.includes(b)) s.dataset.letter = letter(name); return s;
  }
  return { ONE, MANY, of, model, mixed, letter, mark, forName: (name) => mark(of(name), name), forModel: (id, name = '') => mark(model(id) || of(name), name || id) };
})();
if (typeof module !== 'undefined') module.exports = brands;
