export const PROVIDERS = ["OpenAI", "Anthropic", "Google", "Meta", "Mistral", "xAI", "Qwen"] as const;
export type Provider = (typeof PROVIDERS)[number];

type Rates = readonly [input: number, output: number];

export interface Model {
    id: string;
    rates: Rates;
    longContext?: { from: number; rates: Rates };
    note?: string;
}

interface ProviderConfig {
    defaultModel: string;
    models: readonly Model[];
}

// Standard, uncached USD per million tokens before promotions. Qwen uses Singapore International pricing.
// Sources and model review date are in the README.
export const CATALOG: Record<Provider, ProviderConfig> = {
    OpenAI: {
        defaultModel: "gpt-6.3-astra",
        models: [
            { id: "gpt-6.3-astra", rates: [8, 40], longContext: { from: 272001, rates: [16, 60] } },
            { id: "gpt-6.2-astra", rates: [8, 40], longContext: { from: 272001, rates: [16, 60] } },
            { id: "gpt-6.2-sol", rates: [2, 10], longContext: { from: 272001, rates: [4, 15] } },
            { id: "gpt-6.1-sol", rates: [2, 10], longContext: { from: 272001, rates: [4, 15] } },
            { id: "gpt-6.1-terra", rates: [1, 5], longContext: { from: 272001, rates: [2, 7.50] } },
            { id: "gpt-6-luna", rates: [0.10, 0.50], longContext: { from: 272001, rates: [0.20, 0.75] } },
            { id: "gpt-5.6-sol", rates: [5, 30], longContext: { from: 272001, rates: [10, 45] } },
            { id: "gpt-5.6-terra", rates: [2, 12], longContext: { from: 272001, rates: [4, 18] } },
            { id: "gpt-5.6-luna", rates: [0.20, 1.20], longContext: { from: 272001, rates: [0.40, 1.80] } },
            { id: "gpt-5.5", rates: [5, 30], longContext: { from: 272001, rates: [10, 45] } },
            { id: "gpt-5.4", rates: [2.50, 15], longContext: { from: 272001, rates: [5, 22.50] } },
            { id: "gpt-5.4-mini", rates: [0.75, 4.50] },
            { id: "gpt-5.2", rates: [1.75, 14] },
        ],
    },
    Anthropic: {
        defaultModel: "claude-fable-5-2",
        models: [
            { id: "claude-fable-5-2", rates: [8, 40] },
            { id: "claude-opus-5-5", rates: [4, 20] },
            { id: "claude-sonnet-5-5", rates: [2, 10] },
            { id: "claude-haiku-5-5", rates: [0.10, 0.50], longContext: { from: 100001, rates: [0.50, 2.50] } },
            { id: "claude-fable-5-1", rates: [10, 50] },
            { id: "claude-fable-5", rates: [10, 50] },
            { id: "claude-opus-5", rates: [5, 25] },
            { id: "claude-sonnet-5", rates: [2, 10] },
            { id: "claude-opus-4-8", rates: [5, 25] },
            { id: "claude-sonnet-4-6", rates: [3, 15] },
            { id: "claude-haiku-4-5-20251001", rates: [1, 5] },
        ],
    },
    Google: {
        defaultModel: "gemini-4-neon",
        models: [
            { id: "gemini-4-neon", rates: [3, 15] },
            { id: "gemini-4-carbon", rates: [4, 20] },
            { id: "gemini-4-hydrogen", rates: [1.50, 7.50] },
            { id: "gemini-3.8-flash", rates: [1.50, 7.50] },
            { id: "gemini-3.6-flash", rates: [1.50, 7.50] },
            { id: "gemini-3.5-flash-lite", rates: [0.30, 2.50] },
            { id: "gemini-3.1-pro-preview", rates: [2, 12], longContext: { from: 200001, rates: [4, 18] } },
        ],
    },
    Meta: {
        defaultModel: "muse-ember-1.1",
        models: [
            { id: "muse-ember-1.1", rates: [0.07, 0.35] },
            { id: "muse-wonder-1.0", rates: [4, 20] },
            { id: "muse-spark-1.3", rates: [1.25, 4.25] },
            { id: "muse-spark-1.2", rates: [1.25, 4.25] },
            { id: "muse-spark-1.1", rates: [1.25, 4.25] },
            { id: "muse-ember-1.0", rates: [0.10, 0.50], longContext: { from: 200001, rates: [0.30, 1.50] } },
        ],
    },
    Mistral: {
        defaultModel: "mistral-large-4-0",
        models: [
            { id: "mistral-large-4-0", rates: [0.70, 2.10] },
            { id: "mistral-small-2603", rates: [0.15, 0.60] },
            { id: "mistral-medium-3-5", rates: [1.50, 7.50], note: "Scheduled to retire April 30, 2027." },
            { id: "mistral-large-2512", rates: [0.50, 1.50], note: "Scheduled to retire April 30, 2027." },
            { id: "ministral-14b-2512", rates: [0.20, 0.20] },
            { id: "ministral-8b-2512", rates: [0.15, 0.15] },
            { id: "ministral-3b-2512", rates: [0.10, 0.10] },
        ],
    },
    xAI: {
        defaultModel: "grok-4.7",
        models: [
            { id: "grok-4.7", rates: [2, 6], longContext: { from: 200000, rates: [4, 12] } },
            { id: "grok-4.6", rates: [2, 6], longContext: { from: 200000, rates: [4, 12] } },
            { id: "grok-4.5", rates: [2, 6], longContext: { from: 200000, rates: [4, 12] } },
            { id: "grok-4.3", rates: [1.25, 2.50], longContext: { from: 200000, rates: [2.50, 5] } },
        ],
    },
    Qwen: {
        defaultModel: "qwen4-max",
        models: [
            { id: "qwen4-max", rates: [1.50, 4.50] },
            { id: "qwen4-35b-a3b", rates: [0.06, 0.36] },
            { id: "qwen3.8-max", rates: [2, 6] },
            { id: "qwen3.8-flash", rates: [0.15, 0.47] },
            { id: "qwen3.8-27b", rates: [0.50, 3] },
            { id: "qwen3.7-plus", rates: [0.40, 1.60], longContext: { from: 256001, rates: [1.20, 4.80] } },
        ],
    },
};

export function modelRates(model: Model, inputTokens: number): Rates {
    return model.longContext && inputTokens >= model.longContext.from
        ? model.longContext.rates
        : model.rates;
}

export function estimateOpenAIImageTokens(model: string, width: number, height: number): number {
    // The GPT-6 estimate uses the published GPT-6 Astra high-detail rule.
    // The provider API is authoritative for the exact selected model.
    const maxDimension = model.startsWith("gpt-6") ? 65535 : 2048;
    const patchBudget = model === "gpt-5.2" ? 6144 : 2500;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    const patches = (size: number) => Math.ceil(size / 32);

    if (patches(width) * patches(height) > patchBudget) {
        const shrink = Math.sqrt(32 ** 2 * patchBudget / (width * height));
        const snapToGrid = (size: number) => {
            const scaled = size * shrink / 32;
            return Math.max(1, Math.floor(scaled)) / scaled;
        };
        const adjusted = shrink * Math.min(snapToGrid(width), snapToGrid(height));
        width = Math.max(1, Math.floor(width * adjusted));
        height = Math.max(1, Math.floor(height * adjusted));
    }

    return Math.ceil(Math.min(patchBudget, patches(width) * patches(height)) * 1.2);
}
