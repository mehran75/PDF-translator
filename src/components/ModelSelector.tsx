"use client";

import { useState, useEffect } from "react";
import { Cpu, ChevronDown, Check, Loader2 } from "lucide-react";
import { GeminiService } from "@/lib/GeminiService";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface ModelSelectorProps {
    apiKey: string;
    selectedModel: string;
    onModelChange: (model: string) => void;
}

export function ModelSelector({ apiKey, selectedModel, onModelChange }: ModelSelectorProps) {
    const [models, setModels] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        if (apiKey) {
            fetchModels();
        } else {
            setModels(["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash"]);
        }
    }, [apiKey]);

    const fetchModels = async () => {
        setIsLoading(true);
        try {
            const fetchedModels = await GeminiService.listModels(apiKey);
            setModels(fetchedModels);

            // If selected model is not in fetched models, pick a random one from preferred defaults
            if (!fetchedModels.includes(selectedModel)) {
                const defaults = ["gemini-2.0-flash", "gemini-1.5-flash"].filter(m => fetchedModels.includes(m));
                if (defaults.length > 0) {
                    onModelChange(defaults[Math.floor(Math.random() * defaults.length)]);
                } else if (fetchedModels.length > 0) {
                    onModelChange(fetchedModels[0]);
                }
            }
        } catch (error) {
            console.error("Failed to fetch models", error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="relative w-full">
            <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-lg bg-primary/10">
                    <Cpu className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold">Gemini Model</h3>
            </div>

            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-full bg-background/50 border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm flex items-center justify-between group"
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
    );
}
