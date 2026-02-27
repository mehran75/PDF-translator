"use client";

import { useState, useEffect } from "react";
import { Cpu, ChevronDown, Check, Loader2, Globe } from "lucide-react";
import { GeminiService } from "@/lib/GeminiService";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export type LLMProvider = "google" | "openai" | "anthropic";

export const PROVIDER_MODELS: Record<LLMProvider, string[]> = {
    google: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.5-pro"],
    openai: ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"],
    anthropic: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest", "claude-3-opus-latest"]
};

interface ProviderModelSelectorProps {
    apiKeys: Record<LLMProvider, string>;
    selectedProvider: LLMProvider;
    selectedModel: string;
    onProviderChange: (provider: LLMProvider) => void;
    onModelChange: (model: string) => void;
}

export function ProviderModelSelector({ apiKeys, selectedProvider, selectedModel, onProviderChange, onModelChange }: ProviderModelSelectorProps) {
    const [models, setModels] = useState<string[]>(PROVIDER_MODELS[selectedProvider]);
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [isProviderOpen, setIsProviderOpen] = useState(false);

    useEffect(() => {
        if (selectedProvider === "google" && apiKeys.google) {
            fetchGoogleModels();
        } else {
            // For OpenAI and Anthropic, or if no API key yet, use hardcoded list
            const defaults = PROVIDER_MODELS[selectedProvider];
            setModels(defaults);
            if (!defaults.includes(selectedModel)) {
                onModelChange(defaults[0]);
            }
        }
    }, [selectedProvider, apiKeys.google]);

    const fetchGoogleModels = async () => {
        setIsLoading(true);
        try {
            const fetchedModels = await GeminiService.listModels(apiKeys.google);
            setModels(fetchedModels);

            if (!fetchedModels.includes(selectedModel)) {
                const defaults = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter(m => fetchedModels.includes(m));
                if (defaults.length > 0) {
                    onModelChange(defaults[Math.floor(Math.random() * defaults.length)]);
                } else if (fetchedModels.length > 0) {
                    onModelChange(fetchedModels[0]);
                }
            }
        } catch (error) {
            console.error("Failed to fetch Google models", error);
            setModels(PROVIDER_MODELS.google);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="relative w-full flex flex-col gap-4">
            {/* Provider Selector */}
            <div>
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                        <Globe className="w-5 h-5 text-primary" />
                    </div>
                    <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">AI Provider</h3>
                </div>

                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setIsProviderOpen(!isProviderOpen)}
                        className="w-full bg-background/50 border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm flex items-center justify-between group shadow-sm"
                    >
                        <span className="font-bold capitalize">{selectedProvider}</span>
                        <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", isProviderOpen && "rotate-180")} />
                    </button>

                    {isProviderOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setIsProviderOpen(false)} />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-background/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl z-20 overflow-hidden py-1">
                                {(["google", "openai", "anthropic"] as LLMProvider[]).map((provider) => (
                                    <button
                                        key={provider}
                                        onClick={() => {
                                            onProviderChange(provider);
                                            setIsProviderOpen(false);
                                        }}
                                        className="w-full px-4 py-3 text-left hover:bg-primary/10 transition-colors flex items-center justify-between group"
                                    >
                                        <span className={cn("capitalize text-sm", selectedProvider === provider ? "text-primary font-bold" : "text-foreground/80")}>
                                            {provider}
                                        </span>
                                        {selectedProvider === provider && <Check className="w-4 h-4 text-primary" />}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Model Selector */}
            <div>
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                        <Cpu className="w-5 h-5 text-primary" />
                    </div>
                    <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">Language Model</h3>
                </div>

                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setIsOpen(!isOpen)}
                        className="w-full bg-background/50 border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm flex items-center justify-between group shadow-sm"
                    >
                        <div className="flex items-center gap-2">
                            {isLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                            ) : (
                                <span className="font-medium">{selectedModel}</span>
                            )}
                        </div>
                        <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                    </button>

                    {isOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-background/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl z-20 overflow-hidden py-1 max-h-60 overflow-y-auto">
                                {models.map((model) => (
                                    <button
                                        key={model}
                                        onClick={() => {
                                            onModelChange(model);
                                            setIsOpen(false);
                                        }}
                                        className="w-full px-4 py-2.5 text-left text-sm hover:bg-primary/10 transition-colors flex items-center justify-between group"
                                    >
                                        <span className={cn(selectedModel === model ? "text-primary font-bold" : "text-foreground/80")}>
                                            {model}
                                        </span>
                                        {selectedModel === model && <Check className="w-4 h-4 text-primary" />}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
