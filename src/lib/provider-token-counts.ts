import type { Provider } from "./tokenizer-models";

export interface ImageInput {
    mimeType: "image/jpeg" | "image/png";
    dataUrl: string;
    width: number;
    height: number;
}

interface Usage {
    prompt_tokens?: number;
    prompt_tokens_details?: { image_tokens?: number };
}

interface CountResponse {
    input_tokens?: number;
    totalTokens?: number;
    promptTokensDetails?: { modality: string; tokenCount: number }[];
    usage?: Usage;
    error?: { message?: string } | string;
    message?: string;
}

interface CountResult {
    total: number;
    imageTokens?: number;
}

export const BILLABLE_COUNTS: ReadonlySet<Provider> = new Set(["Mistral", "xAI", "Qwen"]);

const ROUTES: Record<Provider, string> = {
    OpenAI: "https://api.openai.com/v1/responses/input_tokens",
    Anthropic: "https://api.anthropic.com/v1/messages/count_tokens",
    Google: "https://generativelanguage.googleapis.com/v1beta/models/",
    Meta: "https://api.meta.ai/v1/responses/input_tokens",
    Mistral: "https://api.mistral.ai/v1/chat/completions",
    xAI: "https://openrouter.ai/api/v1/chat/completions",
    Qwen: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
};

function base64(image: ImageInput): string {
    return image.dataUrl.slice(image.dataUrl.indexOf(",") + 1);
}

function buildRequest(
    provider: Provider, model: string, key: string, text: string, images: ImageInput[],
): { url: string; headers: Record<string, string>; body: object } {
    const url = ROUTES[provider];

    if (provider === "Google") {
        const parts = [
            ...(text ? [{ text }] : []),
            ...images.map(image => ({ inlineData: { mimeType: image.mimeType, data: base64(image) } })),
        ];
        return {
            url: url + encodeURIComponent(model) + ":countTokens",
            headers: { "x-goog-api-key": key },
            body: { contents: [{ role: "user", parts }] },
        };
    }

    if (provider === "Anthropic") {
        const content = [
            ...(text ? [{ type: "text", text }] : []),
            ...images.map(image => ({
                type: "image",
                source: { type: "base64", media_type: image.mimeType, data: base64(image) },
            })),
        ];
        return {
            url,
            headers: {
                "x-api-key": key,
                "anthropic-version": "2023-06-01",
                "anthropic-dangerous-direct-browser-access": "true",
            },
            body: { model, messages: [{ role: "user", content }] },
        };
    }

    const headers = { Authorization: "Bearer " + key };

    if (provider === "OpenAI" || provider === "Meta") {
        const content = [
            ...(text ? [{ type: "input_text", text }] : []),
            ...images.map(image => ({
                type: "input_image",
                image_url: image.dataUrl,
                ...(provider === "OpenAI" ? { detail: "high" } : {}),
            })),
        ];
        return { url, headers, body: { model, input: [{ role: "user", content }] } };
    }

    const content = [
        ...(text ? [{ type: "text", text }] : []),
        ...images.map(image => ({ type: "image_url", image_url: { url: image.dataUrl } })),
    ];
    const messages = [{ role: "user", content: images.length ? content : text }];

    switch (provider) {
        case "Mistral": {
            const reasoningEffort = {
                "mistral-large-4-0": "low",
                "mistral-medium-3-5": "none",
                "mistral-small-2603": "none",
            }[model];
            return {
                url,
                headers,
                body: {
                    model,
                    messages,
                    max_tokens: 1,
                    ...(reasoningEffort && { reasoning_effort: reasoningEffort }),
                },
            };
        }
        case "Qwen":
            return { url, headers, body: { model, messages, max_tokens: 1, enable_thinking: false } };
        case "xAI":
            return {
                url,
                headers,
                body: {
                    model: "x-ai/" + model,
                    messages,
                    max_tokens: 16,
                    reasoning: { effort: "low" },
                    usage: { include: true },
                },
            };
    }
}

export async function countProviderInput(
    provider: Provider,
    model: string,
    key: string,
    text: string,
    images: ImageInput[],
    signal: AbortSignal,
): Promise<CountResult> {
    const request = buildRequest(provider, model, key, text, images);
    const response = await fetch(request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...request.headers },
        body: JSON.stringify(request.body),
        signal,
    });
    const result: CountResponse | null = await response.json().catch(() => null);
    if (!response.ok || result?.error) {
        const error = result?.error;
        const message = typeof error === "string" ? error : error?.message;
        throw new Error(message || result?.message || `${provider} returned HTTP ${response.status}.`);
    }
    const total = result?.input_tokens ?? result?.totalTokens ?? result?.usage?.prompt_tokens;
    if (total === undefined || !Number.isInteger(total) || total < 0) {
        throw new Error(`${provider} did not return a valid input token count.`);
    }
    const imageTokens = result?.usage?.prompt_tokens_details?.image_tokens
        ?? result?.promptTokensDetails?.find(detail => detail.modality === "IMAGE")?.tokenCount;
    return { total, imageTokens };
}
