"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Maximize2, Minimize2 } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface PdfViewerProps {
    originalPdf: Uint8Array | null;
    translatedPdf: Uint8Array | null;
}

export function PdfViewer({ originalPdf, translatedPdf }: PdfViewerProps) {
    const [originalUrl, setOriginalUrl] = useState<string | null>(null);
    const [translatedUrl, setTranslatedUrl] = useState<string | null>(null);
    const [isFullScreen, setIsFullScreen] = useState(false);

    const originalRef = useRef<HTMLIFrameElement>(null);
    const translatedRef = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        if (originalPdf) {
            const blob = new Blob([originalPdf as any], { type: "application/pdf" });
            const url = URL.createObjectURL(blob);
            setOriginalUrl(url);
            return () => URL.revokeObjectURL(url);
        }
    }, [originalPdf]);

    useEffect(() => {
        if (translatedPdf) {
            const blob = new Blob([translatedPdf as any], { type: "application/pdf" });
            const url = URL.createObjectURL(blob);
            setTranslatedUrl(url);
            return () => URL.revokeObjectURL(url);
        }
    }, [translatedPdf]);

    if (!originalPdf) return null;

    const hasBoth = !!originalPdf && !!translatedPdf;

    return (
        <div className={cn(
            "w-full transition-all duration-500 ease-in-out",
            isFullScreen ? "fixed inset-0 z-50 bg-background p-4" : "relative mt-8"
        )}>
            <div className="flex items-center justify-between mb-4 glass p-3 rounded-xl">
                <h3 className="font-bold flex items-center gap-2">
                    <div className={cn("w-2 h-2 rounded-full", hasBoth ? "bg-primary animate-pulse" : "bg-muted-foreground")} />
                    {hasBoth ? "Side-by-Side Comparison" : "Document Preview"}
                </h3>
                <button
                    onClick={() => setIsFullScreen(!isFullScreen)}
                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                    title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
                >
                    {isFullScreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                </button>
            </div>

            <div className={cn(
                "grid gap-4",
                hasBoth ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1",
                isFullScreen ? "h-[calc(100vh-100px)]" : "h-[600px]"
            )}>
                <div className="flex flex-col gap-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground ml-2">Original</div>
                    <div className="flex-1 glass overflow-hidden rounded-2xl border border-white/10">
                        {originalUrl ? (
                            <iframe
                                ref={originalRef}
                                src={`${originalUrl}#toolbar=0&navpanes=0&scrollbar=0`}
                                className="w-full h-full border-none"
                            />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center">
                                <Loader2 className="w-8 h-8 animate-spin text-primary/30" />
                            </div>
                        )}
                    </div>
                </div>

                {hasBoth && (
                    <div className="flex flex-col gap-2">
                        <div className="text-xs font-semibold uppercase tracking-wider text-accent ml-2">Translated</div>
                        <div className="flex-1 glass overflow-hidden rounded-2xl border border-accent/20">
                            {translatedUrl ? (
                                <iframe
                                    ref={translatedRef}
                                    src={`${translatedUrl}#toolbar=0&navpanes=0&scrollbar=0`}
                                    className="w-full h-full border-none"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                    <Loader2 className="w-8 h-8 animate-spin text-accent/30" />
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
