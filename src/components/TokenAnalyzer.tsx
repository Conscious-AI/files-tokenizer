import React, { useState, useEffect, useMemo, useCallback, useRef, type ChangeEvent, type ClipboardEvent } from "react";
import { FixedSizeList as List } from "react-window";
import { toast } from "sonner";
import { ModeToggle } from "@/components/mode-toggle";
import { Loader } from "@/components/Loader";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectLabel,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    BarChart as ReBarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as ReTooltip,
    ResponsiveContainer,
} from "recharts";
import * as openAITextTokenizer from "gpt-tokenizer/encoding/o200k_base";
import { CATALOG, PROVIDERS, estimateOpenAIImageTokens, modelRates, type Provider } from "@/lib/tokenizer-models";
import { BILLABLE_COUNTS, countProviderInput, type ImageInput } from "@/lib/provider-token-counts";
import { ACCEPT_FILES, readAttachment, type Attachment } from "@/lib/tokenizer-files";
import LogoSvg from "@/assets/logo.svg?react";

openAITextTokenizer.setMergeCacheSize(1000000);

const TEXT_ENCODINGS = ["o200k_base", "cl100k_base"] as const;
const encodeOptions = { disallowedSpecial: new Set<string>() };
type TextTokenizer = Pick<typeof openAITextTokenizer, "encode" | "decode">;

const pastelColors = [
    "rgba(107,64,216,.3)",
    "rgba(76, 244, 101, 0.4)",
    "rgba(244,172,54,.4)",
    "rgba(239,65,70,.4)",
    "rgba(39,181,234,.4)",
];

// --- Utility functions ----------------------------------------------------

const formatNumber = (value: number) => value.toLocaleString();

// --- Components ----------------------------------------------------------

function WordFrequencyChart({ data }: { data: { item: string; count: number }[] }) {
    if (!data || data.length === 0)
        return (
            <div className="flex items-center justify-center h-full text-muted-foreground">
                Word frequency data unavailable.
            </div>
        );
    const chartData = data.map((d) => ({ name: d.item, count: d.count }));
    return (
        <ResponsiveContainer width="100%" height="100%">
            <ReBarChart data={chartData} layout="vertical" margin={{ left: 24, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fill: "currentColor" }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "currentColor" }} width={100} />
                <ReTooltip wrapperClassName="text-sm" cursor={{ fill: "var(--accent)" }} />
                <Bar dataKey="count" fill="rgba(88,166,255,0.8)" />
            </ReBarChart>
        </ResponsiveContainer>
    );
}

function TokenFrequencyChart({ data }: { data: { item: string; count: number }[] }) {
    if (!data || data.length === 0)
        return (
            <div className="flex items-center justify-center h-full text-muted-foreground">
                Token frequency data not available.
            </div>
        );
    const chartData = data.map((d) => ({ name: d.item, count: d.count }));
    return (
        <ResponsiveContainer width="100%" height="100%">
            <ReBarChart data={chartData} layout="vertical" margin={{ left: 24, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fill: "currentColor" }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "currentColor" }} width={120} />
                <ReTooltip wrapperClassName="text-sm" cursor={{ fill: "var(--accent)" }} />
                <Bar dataKey="count" fill="rgba(255,99,132,0.8)" />
            </ReBarChart>
        </ResponsiveContainer>
    );
}

const monospace = `"Roboto Mono",sfmono-regular,consolas,liberation mono,menlo,courier,monospace`;

// Line-based virtualization to avoid overlapping and keep structure ---------------------------------

interface LineRowProps {
    index: number;
    style: React.CSSProperties;
    data: {
        lines: string[][];
        showIds: boolean;
    };
}

const LineRow = React.memo(({ index, style, data }: LineRowProps) => {
    const { lines, showIds } = data;
    const line = lines[index];
    if (!line) return null;

    return (
        <div style={style} className="flex items-center px-2 whitespace-nowrap">
            {line.map((token, idx) => {
                const tokenStr = String(token);
                const isNewline = tokenStr === "↵";
                return (
                    <span
                        key={idx}
                        className="inline-block"
                        style={{
                            backgroundColor: isNewline ? "#ff6b6b40" : pastelColors[(index + idx) % pastelColors.length],
                            border: isNewline ? "1px dashed #ff6b6b" : "none",
                            padding: "0",
                            marginRight: "1px",
                            height: "1.5em",
                            minWidth: isNewline ? "20px" : "auto",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: isNewline ? "center" : "flex-start",
                        }}
                    >
                        <pre className="text-xs px-0.5" style={{ margin: 0 }}>
                            {isNewline
                                ? "↵"
                                : showIds
                                ? tokenStr
                                : tokenStr.replace(/ /g, "\u00A0")}
                        </pre>
                    </span>
                );
            })}
        </div>
    );
});

function TokenizedText({
    tokenIds,
    decodedTokens,
    showIds,
}: {
    tokenIds: number[];
    decodedTokens: string[];
    showIds: boolean;
}) {
    // Split tokens into lines preserving newlines
    const lines = useMemo(() => {
        const result: string[][] = [[]];
        decodedTokens.forEach((decoded, tokenIndex) => {
            const tokenId = tokenIds[tokenIndex];
            const parts = decoded.split('\n');
            parts.forEach((part, idx) => {
                if (part || (idx > 0 && parts.length > 1)) { // Push even if empty for continued lines
                    const toPush = showIds
                        ? (idx === 0 ? String(tokenId) : `[cont ${tokenId}]`)
                        : part;
                    result[result.length - 1].push(toPush);
                }
                if (idx < parts.length - 1) {
                    result[result.length - 1].push('↵');
                    result.push([]);
                }
            });
        });
        return result;
    }, [decodedTokens, showIds, tokenIds]);

    const itemData = useMemo(() => ({ lines, showIds }), [lines, showIds]);

    if (tokenIds.length === 0) {
        return (
            <div className="flex items-center justify-center h-full text-muted-foreground">
                No tokens to display
            </div>
        );
    }

    return (
        <div className="h-full overflow-auto" style={{ fontFamily: monospace }}>
            <List
                height={400}
                width={9999}
                itemCount={lines.length}
                itemSize={24} // height per line
                itemData={itemData}
            >
                {LineRow}
            </List>
        </div>
    );
}

// --- Main Component ------------------------------------------------------

interface CountSnapshot {
    total: number;
    files: Record<string, number>;
}

function removeAttachedText(text: string, content: string) {
    if (!content) return text;
    const index = text.lastIndexOf(content);
    if (index < 0) return text;
    const before = text.slice(0, index);
    const after = text.slice(index + content.length);
    return before.endsWith("\n\n") ? before.slice(0, -2) + after : before + after.replace(/^\n\n/, "");
}

function getTextSuggestions(text: string) {
    const lines = text.split(/\r?\n/);
    const seen = new Set<string>();
    let repeatedLines = 0;
    for (const line of lines) {
        const normalized = line.trim();
        if (normalized.length < 24) continue;
        if (seen.has(normalized)) repeatedLines++;
        seen.add(normalized);
    }
    const trimmed = text.replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, "");
    return { repeatedLines, trimmed };
}

export default function TokenAnalyzer() {
    const [text, setText] = useState("");
    const [provider, setProvider] = useState<Provider>("OpenAI");
    const [model, setModel] = useState<string>(CATALOG.OpenAI.defaultModel);
    const [legacyTokenizer, setLegacyTokenizer] = useState<TextTokenizer | "error" | null>(null);
    const [currency, setCurrency] = useState<"USD" | "INR">("USD");
    const [apiKeys, setApiKeys] = useState<Partial<Record<Provider, string>>>(() =>
        Object.fromEntries(PROVIDERS.map(name => [name, localStorage.getItem(name.toLowerCase() + "_apiKey") || ""]))
    );
    const [remoteCount, setRemoteCount] = useState<CountSnapshot | null>(null);
    const [isCalculating, setIsCalculating] = useState(false);
    const [outputBudget, setOutputBudget] = useState("");
    const [outputMode, setOutputMode] = useState<"tokens" | "ids">("tokens");
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [isDraggingFiles, setIsDraggingFiles] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const requestRef = useRef<AbortController | null>(null);
    const [usdToInr, setUsdToInr] = useState(Number(localStorage.getItem("usdToInr")) || 83);

    useEffect(() => {
        textareaRef.current?.focus();
        return () => requestRef.current?.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        fetch("https://api.exchangerate-api.com/v4/latest/USD", { signal: controller.signal })
            .then(response => response.json())
            .then(data => {
                const rate = data.rates?.INR;
                if (typeof rate === "number" && rate > 0) {
                    setUsdToInr(rate);
                    localStorage.setItem("usdToInr", String(rate));
                }
            })
            .catch(() => { /* Keep the last available rate. */ });
        return () => controller.abort();
    }, []);

    const isOpenAI = provider === "OpenAI";
    const localEncoding = isOpenAI ? TEXT_ENCODINGS.find(encoding => encoding === model) : undefined;
    const selectedModel = CATALOG[provider].models.find(entry => entry.id === model);
    const encoderName = localEncoding ?? TEXT_ENCODINGS[0];
    const activeTokenizer = encoderName === "cl100k_base"
        ? (legacyTokenizer === "error" ? null : legacyTokenizer)
        : openAITextTokenizer;
    const apiKey = selectedModel ? apiKeys[provider]?.trim() || "" : "";

    useEffect(() => {
        if (encoderName !== "cl100k_base" || legacyTokenizer) return;
        let active = true;
        import("gpt-tokenizer/encoding/cl100k_base")
            .then(tokenizer => {
                if (active) setLegacyTokenizer(tokenizer);
            })
            .catch(() => {
                if (active) setLegacyTokenizer("error");
            });
        return () => {
            active = false;
        };
    }, [encoderName, legacyTokenizer]);

    const displayTokens = useMemo(
        () => isOpenAI && activeTokenizer && text ? activeTokenizer.encode(text, encodeOptions) : [],
        [activeTokenizer, isOpenAI, text],
    );
    const decodedTokens = useMemo(
        () => activeTokenizer ? displayTokens.map(token => activeTokenizer.decode([token])) : [],
        [activeTokenizer, displayTokens],
    );
    const wordStats = useMemo(() => {
        const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
        const counts = new Map<string, number>();
        for (const word of words) counts.set(word, (counts.get(word) || 0) + 1);
        const frequency = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10)
            .map(([item, count]) => ({ item, count }));
        return { count: words.length, frequency };
    }, [text]);
    const tokenFreqData = useMemo(() => {
        const counts = new Map<string, number>();
        for (const token of decodedTokens) {
            const item = token.trim();
            if (item && item !== "." && item !== "-") counts.set(item, (counts.get(item) || 0) + 1);
        }
        return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([item, count]) => ({ item, count }));
    }, [decodedTokens]);
    const suggestions = useMemo(() => getTextSuggestions(text), [text]);

    const localCount = useMemo(() => {
        if (!isOpenAI || !activeTokenizer) return null;
        const files: Record<string, number> = {};
        let total = displayTokens.length;
        for (const file of attachments) {
            if (file.kind === "image") {
                if (localEncoding) continue;
                const { width, height } = file.image;
                files[file.id] = estimateOpenAIImageTokens(model, width, height);
                total += files[file.id];
            } else {
                files[file.id] = activeTokenizer.encode(file.text, encodeOptions).length;
            }
        }
        return { total, files };
    }, [activeTokenizer, attachments, displayTokens.length, isOpenAI, localEncoding, model]);
    const count = remoteCount ?? localCount;
    const hasInput = Boolean(text.trim() || (!localEncoding && attachments.some(file => file.kind === "image")));
    const tokenCount = count?.total ?? (hasInput ? null : 0);
    const rates = selectedModel ? modelRates(selectedModel, tokenCount ?? 0) : null;
    const tokenLabel = remoteCount ? "Provider input tokens"
        : localEncoding ? "Text tokens"
        : localCount ? "Estimated input tokens"
        : "Input tokens";
    const currencyMark = currency === "INR" ? "₹" : "$";
    const conversion = currency === "INR" ? usdToInr : 1;
    const formatCost = (tokens: number, rate: number) => {
        const amount = tokens * rate * conversion / 1_000_000;
        if (amount > 0 && amount < 0.000001) return "< " + currencyMark + "0.000001";
        return currencyMark + amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    };

    const invalidateCount = useCallback(() => {
        requestRef.current?.abort();
        requestRef.current = null;
        setIsCalculating(false);
        setRemoteCount(null);
    }, []);

    const calculateTokens = useCallback(async () => {
        if (requestRef.current || !apiKey || !hasInput) return;

        const controller = new AbortController();
        requestRef.current = controller;
        setIsCalculating(true);
        const countInput = (value: string, images: ImageInput[]) =>
            countProviderInput(provider, model, apiKey, value, images, controller.signal);

        try {
            const images = attachments.flatMap(file => file.kind === "image" ? [file.image] : []);
            const total = await countInput(text, images);
            const files: Record<string, number> = {};
            for (const file of attachments) {
                if (file.kind === "text" && !file.text) {
                    files[file.id] = 0;
                    continue;
                }
                if (file.kind === "text" && images.length === 0 && file.text === text) {
                    files[file.id] = total.total;
                    continue;
                }
                if (file.kind === "image" && images.length === 1 && (total.imageTokens !== undefined || !text)) {
                    files[file.id] = total.imageTokens ?? total.total;
                    continue;
                }

                const result = file.kind === "image"
                    ? await countInput("", [file.image])
                    : await countInput(file.text, []);
                files[file.id] = file.kind === "image" ? result.imageTokens ?? result.total : result.total;
            }
            if (requestRef.current === controller) setRemoteCount({ total: total.total, files });
        } catch (error) {
            if (!controller.signal.aborted) {
                toast.error(error instanceof Error ? error.message : "Token counting failed.");
            }
        } finally {
            if (requestRef.current === controller) {
                requestRef.current = null;
                setIsCalculating(false);
            }
        }
    }, [apiKey, hasInput, provider, model, text, attachments]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !remoteCount && apiKey && hasInput) {
                event.preventDefault();
                void calculateTokens();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [calculateTokens, remoteCount, apiKey, hasInput]);

    const updateText = (value: string) => {
        invalidateCount();
        setText(value);
    };

    const handleProviderChange = (value: string) => {
        const nextProvider = value as Provider;
        invalidateCount();
        setProvider(nextProvider);
        setModel(CATALOG[nextProvider].defaultModel);
    };

    const handleModelChange = (value: string) => {
        invalidateCount();
        if (value === "cl100k_base" && legacyTokenizer === "error") setLegacyTokenizer(null);
        setModel(value);
    };

    const handleKeyChange = (value: string) => {
        invalidateCount();
        setApiKeys(previous => ({ ...previous, [provider]: value }));
        const storageKey = provider.toLowerCase() + "_apiKey";
        if (value) localStorage.setItem(storageKey, value);
        else localStorage.removeItem(storageKey);
    };

    const addFiles = useCallback(async (files: File[]) => {
        const added: Attachment[] = [];
        for (const file of files) {
            try {
                added.push(await readAttachment(file));
            } catch (error) {
                toast.error(file.name + " — " + (error instanceof Error ? error.message : "Cannot read the file."));
            }
        }
        if (!added.length) return;
        invalidateCount();
        setAttachments(previous => [...previous, ...added]);
        setText(previous => [previous, ...added.flatMap(file => file.kind === "text" ? [file.text] : [])]
            .filter(Boolean).join("\n\n"));
    }, [invalidateCount]);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        void addFiles(files);
    };

    useEffect(() => {
        let dragDepth = 0;
        const isFileDrag = (event: DragEvent) => event.dataTransfer?.types.includes("Files");

        const handleDragEnter = (event: DragEvent) => {
            if (!isFileDrag(event)) return;
            event.preventDefault();
            dragDepth++;
            setIsDraggingFiles(true);
        };

        const handleDragOver = (event: DragEvent) => {
            if (!isFileDrag(event)) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
            setIsDraggingFiles(true);
        };

        const resetDrag = () => {
            dragDepth = 0;
            setIsDraggingFiles(false);
        };

        const handleDragLeave = () => {
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) resetDrag();
        };

        const handleDrop = (event: DragEvent) => {
            const files = Array.from(event.dataTransfer?.files ?? []);
            if (!files.length && !isFileDrag(event)) return;
            event.preventDefault();
            resetDrag();
            void addFiles(files);
        };

        window.addEventListener("dragenter", handleDragEnter, true);
        window.addEventListener("dragover", handleDragOver, true);
        window.addEventListener("dragleave", handleDragLeave, true);
        window.addEventListener("drop", handleDrop, true);
        return () => {
            window.removeEventListener("dragenter", handleDragEnter, true);
            window.removeEventListener("dragover", handleDragOver, true);
            window.removeEventListener("dragleave", handleDragLeave, true);
            window.removeEventListener("drop", handleDrop, true);
        };
    }, [addFiles]);

    const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
        const images = Array.from(event.clipboardData.files).filter(file => file.type.startsWith("image/"));
        if (!images.length) return;
        if (!event.clipboardData.getData("text/plain")) event.preventDefault();
        void addFiles(images);
    };

    const removeFile = (file: Attachment) => {
        invalidateCount();
        setAttachments(previous => previous.filter(attachment => attachment.id !== file.id));
        if (file.kind === "text") setText(previous => removeAttachedText(previous, file.text));
    };

    // --- UI/Layout ---------------------------------------------------------------

    return (
        <div className="flex flex-col min-h-screen xl:h-screen bg-background text-foreground">
            {isDraggingFiles && (
                <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/85">
                    <span className="rounded-md border bg-background px-6 py-4 text-lg font-semibold shadow-sm">
                        Drop files anywhere to upload
                    </span>
                </div>
            )}
            {/* Header */}
            <header className="flex items-center justify-between gap-2 px-4 py-2 border-b">
                <div className="flex items-center gap-2">
                    <LogoSvg className="w-12 h-12 max-w-12 max-h-12" />
                    <h1 className="text-lg font-semibold">Tokens Analyzer</h1>
                </div>
                <ModeToggle />
            </header>

            <div className="flex flex-1 flex-col xl:flex-row xl:overflow-hidden">
                {/* Left Sidebar */}
                <aside className="flex flex-col gap-4 border-b p-4 xl:w-64 xl:border-b-0 xl:border-r xl:overflow-y-auto">
                    {/* Count */}
                    <Card className="bg-transparent rounded-none">
                        <CardHeader>
                            <CardTitle>Count</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                {/* Tokens */}
                                <div className="flex flex-col items-center justify-center h-24 rounded-none border bg-gradient-to-br from-background to-muted p-2 relative">
                                    {isCalculating && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-background/70">
                                            <Loader />
                                        </div>
                                    )}
                                    <div aria-live="polite" className="text-2xl font-semibold font-mono">
                                        {tokenCount === null ? "—" : formatNumber(tokenCount)}
                                    </div>
                                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                                        {tokenLabel}
                                    </div>
                                </div>
                                {/* Words */}
                                <div className="flex flex-col items-center justify-center h-24 rounded-none border bg-gradient-to-br from-background to-muted p-2">
                                    <div className="text-2xl font-semibold font-mono">
                                        {wordStats.count.toLocaleString()}
                                    </div>
                                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                                        Words
                                    </div>
                                </div>
                                {/* Characters */}
                                <div className="flex flex-col items-center justify-center h-24 rounded-none border bg-gradient-to-br from-background to-muted p-2">
                                    <div className="text-2xl font-semibold font-mono">
                                        {text.length.toLocaleString()}
                                    </div>
                                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                                        Characters
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {rates && (<>
                        <Card className="bg-transparent rounded-none">
                            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                                <CardTitle className="text-base">Cost</CardTitle>
                                <div className="flex gap-1">
                                    <Button
                                        size="sm"
                                        variant={currency === "USD" ? "default" : "outline"}
                                        onClick={() => setCurrency("USD")}
                                        className="h-7 px-2 text-xs"
                                    >
                                        $
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={currency === "INR" ? "default" : "outline"}
                                        onClick={() => setCurrency("INR")}
                                        className="h-7 px-2 text-xs"
                                    >
                                        ₹
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="-mt-4.5 p-3">
                                <div className="space-y-3">
                                    {/* Input Cost */}
                                    <div className="flex flex-col items-center justify-center h-20 rounded-none border bg-gradient-to-br from-background to-muted p-2">
                                        <div className="text-lg font-semibold font-mono">
                                            {tokenCount === null ? "—" : formatCost(tokenCount, rates[0])}
                                        </div>
                                        <div className="text-xs uppercase tracking-wide text-muted-foreground">
                                            Estimated input cost
                                        </div>
                                    </div>
                                    <div className="space-y-2 border p-2">
                                        <label htmlFor="output-budget" className="text-sm">Expected output tokens</label>
                                        <Input
                                            id="output-budget"
                                            type="number"
                                            min={0}
                                            step={1}
                                            value={outputBudget}
                                            onChange={event => setOutputBudget(event.target.value)}
                                            placeholder="0"
                                        />
                                        <div className="text-sm text-muted-foreground">
                                            Estimated output cost {formatCost(Math.max(0, Math.floor(Number(outputBudget) || 0)), rates[1])}
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Button
                            onClick={calculateTokens}
                            disabled={isCalculating || !apiKey || !hasInput || Boolean(remoteCount)}
                            className="w-full"
                        >
                            {isCalculating ? "Counting…" : "Count with API"}
                        </Button>
                    </>)}
                    {BILLABLE_COUNTS.has(provider) && (
                        <p className="text-xs text-muted-foreground">
                            Counts use billable requests with short outputs. File counts can use one additional request per file.
                        </p>
                    )}
                </aside>

                {/* Center Area */}
                <main className="flex flex-1 flex-col xl:overflow-y-auto">
                    {/* Graphs */}
                    <div className="grid gap-4 p-4 sm:grid-cols-2">
                        <Card className="flex-1 flex flex-col overflow-hidden bg-transparent rounded-none">
                            <CardHeader>
                                <CardTitle>Word Frequency</CardTitle>
                            </CardHeader>
                            <CardContent className="h-52 overflow-hidden">
                                <WordFrequencyChart data={wordStats.frequency} />
                            </CardContent>
                        </Card>
                        <Card className="flex-1 flex flex-col overflow-hidden bg-transparent rounded-none">
                            <CardHeader>
                                <CardTitle>Token Frequency</CardTitle>
                            </CardHeader>
                            <CardContent className="h-52 overflow-hidden">
                                {provider === "OpenAI" ? (
                                    <TokenFrequencyChart data={tokenFreqData} />
                                ) : (
                                    <div className="flex items-center justify-center h-full text-muted-foreground">
                                        Choose OpenAI to view token frequency.
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    {/* IO Row */}
                    <div className="grid gap-4 p-4 sm:grid-cols-2">
                        {/* Input */}
                        <Card className="flex-1 flex flex-col bg-transparent rounded-none">
                            <CardHeader>
                                <CardTitle>Input</CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 flex flex-col gap-2">
                                <Textarea
                                    ref={textareaRef}
                                    aria-label="Input text"
                                    value={text}
                                    onChange={event => updateText(event.target.value)}
                                    onPaste={handlePaste}
                                    placeholder="Type text or paste a screenshot…"
                                    className="flex-1 min-h-64 overflow-y-auto resize-none !field-sizing-fixed"
                                />
                                {suggestions.repeatedLines > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        Review {suggestions.repeatedLines} repeated {suggestions.repeatedLines === 1 ? "line" : "lines"} for possible removal.
                                    </p>
                                )}
                                {suggestions.trimmed !== text && suggestions.trimmed.trim() && (
                                    <Button size="sm" variant="outline" className="self-start" onClick={() => updateText(suggestions.trimmed)}>
                                        Remove outer blank lines
                                    </Button>
                                )}
                            </CardContent>
                        </Card>

                        {/* Output */}
                        <Card className="flex-1 flex flex-col bg-transparent rounded-none overflow-hidden">
                            <CardHeader className="flex flex-row items-center justify-between gap-2 flex-shrink-0 pb-3">
                                <div>
                                    <CardTitle className="text-base">Output</CardTitle>
                                    {isOpenAI && <p className="mt-1 text-xs text-muted-foreground">Local encoding <code>{encoderName}</code></p>}
                                </div>
                                {provider === "OpenAI" && (
                                    <div className="flex gap-1">
                                        <Button
                                            size="sm"
                                            variant={outputMode === "tokens" ? "default" : "outline"}
                                            onClick={() => setOutputMode("tokens")}
                                            className="h-7 px-2 text-xs"
                                        >
                                            Tokens
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant={outputMode === "ids" ? "default" : "outline"}
                                            onClick={() => setOutputMode("ids")}
                                            className="h-7 px-2 text-xs"
                                        >
                                            IDs
                                        </Button>
                                    </div>
                                )}
                            </CardHeader>
                            <CardContent className="h-72 overflow-hidden">
                                {provider === "OpenAI" && (
                                    <div className="h-full overflow-hidden border rounded-md">
                                        {activeTokenizer ? (
                                            <TokenizedText
                                                tokenIds={displayTokens}
                                                decodedTokens={decodedTokens}
                                                showIds={outputMode === "ids"}
                                            />
                                        ) : (
                                            <p className="p-3 text-sm text-muted-foreground">
                                                {legacyTokenizer === "error" ? "Could not load the local encoding." : "Loading local encoding…"}
                                            </p>
                                        )}
                                    </div>
                                )}
                                {!isOpenAI && (
                                    <div className="h-full flex items-center justify-center border rounded-md">
                                        <div className="text-muted-foreground text-sm text-center">
                                            Choose OpenAI to view tokens and IDs.
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </main>

                {/* Right Sidebar */}
                <aside className="order-first flex flex-col gap-4 border-b p-4 xl:order-none xl:w-72 xl:border-b-0 xl:border-l xl:overflow-y-auto">
                    {/* Provider */}
                    <Card className="bg-transparent rounded-none">
                        <CardHeader>
                            <CardTitle>Provider</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Select value={provider} onValueChange={handleProviderChange}>
                                <SelectTrigger className="w-full" aria-label="Provider">
                                    <SelectValue placeholder="Select provider" />
                                </SelectTrigger>
                                <SelectContent>
                                    {PROVIDERS.map((p) => (
                                        <SelectItem value={p} key={p}>
                                            {p}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </CardContent>
                    </Card>

                    {selectedModel && (
                        <Card className="bg-transparent rounded-none">
                            <CardHeader>
                                <CardTitle>
                                    <label htmlFor="provider-key">{provider === "xAI" ? "OpenRouter API key" : provider + " API key"}</label>
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <Input
                                    id="provider-key"
                                    type="password"
                                    autoComplete="off"
                                    value={apiKeys[provider] ?? ""}
                                    onChange={event => handleKeyChange(event.target.value)}
                                    placeholder={isOpenAI ? "Optional for local estimates" : "API key"}
                                />
                                <p className="text-xs text-muted-foreground">
                                    API counting sends the text and images to {provider === "xAI" ? "OpenRouter and the model host" : provider}.
                                    {provider === "Qwen" && " Use a Singapore pay-as-you-go key."}
                                </p>
                            </CardContent>
                        </Card>
                    )}

                    {/* Model */}
                    <Card className="bg-transparent rounded-none">
                        <CardHeader>
                            <CardTitle>Model</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Select value={model} onValueChange={handleModelChange}>
                                <SelectTrigger className="w-full" aria-label="Model">
                                    <SelectValue placeholder="Select model" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        {isOpenAI && <SelectLabel>API models</SelectLabel>}
                                        {CATALOG[provider].models.map(entry => (
                                            <SelectItem value={entry.id} key={entry.id}>
                                                {entry.id}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                    {isOpenAI && (
                                        <SelectGroup>
                                            <SelectLabel>Local text encodings</SelectLabel>
                                            {TEXT_ENCODINGS.map(encoding => (
                                                <SelectItem value={encoding} key={encoding}>{encoding}</SelectItem>
                                            ))}
                                        </SelectGroup>
                                    )}
                                </SelectContent>
                            </Select>
                            {(localEncoding || selectedModel?.note) && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {localEncoding ? "Local encodings count text. Select an API model to count images or estimate cost." : selectedModel?.note}
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Files Attached */}
                    <Card className="bg-transparent rounded-none">
                        <CardHeader>
                            <CardTitle>Files Attached</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="mb-3">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={ACCEPT_FILES}
                                    multiple
                                    className="hidden"
                                    onChange={handleFileChange}
                                    id="file-upload-hidden"
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full"
                                >
                                    Attach files
                                </Button>
                            </div>
                            <div className="space-y-2">
                                {attachments.map(file => {
                                    const tokens = count?.files[file.id];
                                    return (
                                        <div key={file.id} className="flex items-center gap-2 border p-2">
                                            {file.kind === "image" && (
                                                <img
                                                    src={file.image.dataUrl}
                                                    alt=""
                                                    className="h-10 w-10 shrink-0 rounded border object-cover"
                                                />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-sm font-medium" title={file.name}>{file.name}</div>
                                                <div className="text-xs text-muted-foreground">
                                                    {file.kind === "image" && (
                                                        <span className="mr-1">{file.image.width}×{file.image.height}</span>
                                                    )}
                                                    {tokens === undefined
                                                        ? file.kind === "image" && localEncoding ? "Select an API model to count" : "Pending count"
                                                        : `${remoteCount || localEncoding ? "" : "≈ "}${formatNumber(tokens)} tokens`}
                                                </div>
                                            </div>
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                aria-label={"Remove " + file.name}
                                                onClick={() => removeFile(file)}
                                                className="h-6 w-6 shrink-0"
                                            >
                                                ×
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                </aside>
            </div>
        </div>
    );
} 