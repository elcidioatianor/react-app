/**
 * Fornecedores de IA. As chaves vêm SÓ de variáveis de ambiente do servidor (nunca do frontend nem do git).
 *  AI_PROVIDER = anthropic | openrouter | gemini   (vazio: escolhe o primeiro com chave; sem chave → modo simulado)
 *  AI_MODEL    = modelo (por omissão: claude-opus-5-5 / anthropic/claude-haiku-5.5 / gemini-2.5-flash)
 *
 * chat({ system, messages: [{ role: 'user'|'assistant', content }], maxTokens }) →
 *   { text, refused, usage: { input, output, cached }, provider, model }
 */
const TIMEOUT_MS = 30000;

function provider() {
    const p = (process.env.AI_PROVIDER || '').toLowerCase();
    if (p === 'none' || p === 'simulated') return 'simulated';
    if (p && keyFor(p)) return p;
    for (const name of ['anthropic', 'openrouter', 'gemini']) if (keyFor(name)) return name;
    return 'simulated';
}

function keyFor(name) {
    return { anthropic: process.env.ANTHROPIC_API_KEY, openrouter: process.env.OPENROUTER_API_KEY, gemini: process.env.GEMINI_API_KEY }[name] || '';
}

const DEFAULT_MODEL = { anthropic: 'claude-opus-5-5', openrouter: 'anthropic/claude-haiku-5.5', gemini: 'gemini-2.5-flash' };
const model = (p = provider()) => process.env.AI_MODEL || DEFAULT_MODEL[p] || null;

let anthropicClient = null;
async function anthropic({ system, messages, maxTokens }) {
    const Anthropic = require('@anthropic-ai/sdk');
    anthropicClient ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 2 });
    const m = model('anthropic');
    const params = {
        model: m,
        max_tokens: maxTokens,
        // Instruções + conhecimento da loja em cache: só pagamos o texto novo de cada pergunta
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages,
        output_config: { effort: 'low' }, // respostas de apoio ao cliente: rápidas e baratas
    };
    // Se o modelo recusar por política, a API tenta automaticamente o modelo de reserva recomendado
    const useFallbacks = !/haiku/i.test(m) && process.env.AI_FALLBACKS !== 'off';
    let res;
    try {
        res = useFallbacks
            ? await anthropicClient.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
            : await anthropicClient.messages.create(params);
    } catch (e) {
        if (useFallbacks && e instanceof Anthropic.BadRequestError && /fallback/i.test(e.message)) res = await anthropicClient.messages.create(params);
        else throw e;
    }
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    return {
        text, refused: res.stop_reason === 'refusal', truncated: res.stop_reason === 'max_tokens',
        usage: { input: res.usage?.input_tokens || 0, output: res.usage?.output_tokens || 0, cached: res.usage?.cache_read_input_tokens || 0 },
        provider: 'anthropic', model: res.model || m,
    };
}

async function postJson(url, body, headers) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error(j?.error?.message || `HTTP ${r.status}`); e.status = r.status; throw e; }
        return j;
    } finally { clearTimeout(timer); }
}

async function openrouter({ system, messages, maxTokens }) {
    const m = model('openrouter');
    const j = await postJson('https://openrouter.ai/api/v1/chat/completions', {
        model: m, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages],
    }, { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'X-Title': 'DUBANING' });
    return {
        text: (j.choices?.[0]?.message?.content || '').trim(), refused: false,
        usage: { input: j.usage?.prompt_tokens || 0, output: j.usage?.completion_tokens || 0, cached: 0 },
        provider: 'openrouter', model: j.model || m,
    };
}

async function gemini({ system, messages, maxTokens }) {
    const m = model('gemini');
    const j = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((x) => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] })),
        generationConfig: { maxOutputTokens: maxTokens },
    }, { 'x-goog-api-key': process.env.GEMINI_API_KEY });
    return {
        text: (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim(),
        refused: j.candidates?.[0]?.finishReason === 'SAFETY',
        usage: { input: j.usageMetadata?.promptTokenCount || 0, output: j.usageMetadata?.candidatesTokenCount || 0, cached: j.usageMetadata?.cachedContentTokenCount || 0 },
        provider: 'gemini', model: m,
    };
}

async function chat(input) {
    const p = provider();
    const args = { maxTokens: 700, ...input };
    if (p === 'anthropic') return anthropic(args);
    if (p === 'openrouter') return openrouter(args);
    if (p === 'gemini') return gemini(args);
    return null; // simulado: quem chama usa as respostas por palavras-chave
}

module.exports = { chat, provider, model };
