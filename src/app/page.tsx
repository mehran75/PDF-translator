"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Languages, FileText, Key, Sparkles, Download, Loader2, XCircle } from "lucide-react";
import { PdfService, PageData } from "@/lib/PdfService";
import { GeminiService } from "@/lib/GeminiService";
import { OpenAIService } from "@/lib/OpenAIService";
import { AnthropicService } from "@/lib/AnthropicService";
import { ProviderModelSelector, LLMProvider, PROVIDER_MODELS } from "@/components/ProviderModelSelector";
import { PdfViewer } from "@/components/PdfViewer";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [apiKeys, setApiKeys] = useState<Record<LLMProvider, string>>({
    google: "",
    openai: "",
    anthropic: ""
  });
  const [selectedProvider, setSelectedProvider] = useState<LLMProvider>("google");
  const [selectedModel, setSelectedModel] = useState<string>("gemini-2.5-flash");

  const [targetLanguage, setTargetLanguage] = useState("Finnish");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [resultPdf, setResultPdf] = useState<Uint8Array | null>(null);
  const [originalPdf, setOriginalPdf] = useState<Uint8Array | null>(null);
  const [showSideBySide, setShowSideBySide] = useState(false);
  const [targetPagesToTranslate, setTargetPagesToTranslate] = useState<number[] | 'all'>('all');
  const [retranslatePageNum, setRetranslatePageNum] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  // We need to keep track of the *current* translated layout so re-translating one page doesn't wipe out others.
  const [currentTranslatedPages, setCurrentTranslatedPages] = useState<PageData[] | null>(null);

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setStatus("Translation stopped by user.");
      setIsProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setResultPdf(null);
    setCurrentTranslatedPages(null);
    setShowSideBySide(false);
    setTargetPagesToTranslate('all');

    try {
      const bytes = await selectedFile.arrayBuffer();
      setOriginalPdf(new Uint8Array(bytes));
    } catch (error) {
      console.error("Error reading PDF:", error);
    }
  };

  const handleTranslate = async () => {
    const activeKey = apiKeys[selectedProvider];
    if (!file || !activeKey) return;

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    try {
      if (!originalPdf) return;
      setIsProcessing(true);
      setShowSideBySide(true); // Instant preview Trigger
      setResultPdf(originalPdf);
      setProgress(0);
      setStatus("Analyzing PDF layout...");

      const originalBytes = originalPdf.buffer as ArrayBuffer;

      const pageData = await PdfService.extractTextWithLayout(file);
      const totalPages = pageData.length;

      // If we are doing 'all', start fresh. Otherwise, use existing.
      const translatedPages = targetPagesToTranslate === 'all' || !currentTranslatedPages
        ? [...pageData]
        : [...currentTranslatedPages];

      let completedPages = 0;
      const pagesToProcess = targetPagesToTranslate === 'all'
        ? pageData.map((_, i) => i)
        : targetPagesToTranslate;

      setStatus(`Translating ${pagesToProcess.length} page(s)...`);

      const translationPromises = pagesToProcess.map(async (index) => {
        const page = pageData[index];
        if (signal.aborted) return;

        const translatableIndices: number[] = [];
        const textChunksToTranslate: string[] = [];

        page.items.forEach((item, i) => {
          // If it contains letters, it might need translation
          if (/\p{L}/u.test(item.text.trim())) {
            translatableIndices.push(i);
            textChunksToTranslate.push(item.text);
          }
        });

        // Batch translate chunks for this page
        let translatedChunks: string[] = [];
        if (textChunksToTranslate.length > 0) {
          const activeKey = apiKeys[selectedProvider];
          if (selectedProvider === "google") {
            translatedChunks = await GeminiService.translateChunks(textChunksToTranslate, targetLanguage, activeKey, selectedModel, signal);
          } else if (selectedProvider === "openai") {
            translatedChunks = await OpenAIService.translateChunks(textChunksToTranslate, targetLanguage, activeKey, selectedModel, signal);
          } else if (selectedProvider === "anthropic") {
            translatedChunks = await AnthropicService.translateChunks(textChunksToTranslate, targetLanguage, activeKey, selectedModel, signal);
          }
        }

        if (signal.aborted) return;

        const finalChunks = [...page.items.map(i => i.text)];
        translatableIndices.forEach((originalIndex, tIndex) => {
          finalChunks[originalIndex] = translatedChunks[tIndex] || finalChunks[originalIndex];
        });

        const translatedPage = {
          ...page,
          isPageTranslated: true,
          items: page.items.map((item, i) => ({
            ...item,
            text: finalChunks[i],
            isTranslated: translatableIndices.includes(i) // Only mask and render if it was meant to be translated
          }))
        };

        translatedPages[index] = translatedPage;
        completedPages++;

        // Incremental update
        const partialPdf = await PdfService.createTranslatedPdf(originalBytes, translatedPages);
        setResultPdf(partialPdf);
        setCurrentTranslatedPages([...translatedPages]);

        setProgress(Math.round((completedPages / pagesToProcess.length) * 100));
        setStatus(`Translated ${completedPages}/${pagesToProcess.length} pages...`);
      });

      await Promise.all(translationPromises);

      if (!signal.aborted) {
        setStatus("Translation complete!");
      }
    } catch (error) {
      if (abortControllerRef.current?.signal.aborted) return;
      console.error(error);
      setStatus("An error occurred during translation.");
    } finally {
      if (!abortControllerRef.current?.signal.aborted) {
        setIsProcessing(false);
      }
      setTargetPagesToTranslate('all'); // Reset after translation attempt
    }
  };

  const handleRetranslate = () => {
    const pageNum = parseInt(retranslatePageNum);
    if (isNaN(pageNum) || pageNum < 1 || !currentTranslatedPages || pageNum > currentTranslatedPages.length) {
      alert("Invalid page number");
      return;
    }

    // Convert 1-indexed UI page number to 0-indexed array index
    setTargetPagesToTranslate([pageNum - 1]);
    setTimeout(() => {
      handleTranslate();
    }, 0);
  };

  const downloadPdf = () => {
    if (!resultPdf) return;
    const blob = new Blob([resultPdf as any], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `translated_${file?.name}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <main className={cn(
      "min-h-screen transition-all duration-700 ease-in-out",
      originalPdf ? "p-4 md:p-8" : "p-8 md:p-24 flex flex-col items-center"
    )}>
      {/* Background Orbs */}
      <div className="fixed inset-0 overflow-hidden -z-10">
        <div className="absolute top-1/4 -left-20 w-80 h-80 bg-primary/20 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-accent/20 rounded-full blur-[120px] animate-pulse" />
      </div>

      <div className={cn(
        "w-full transition-all duration-700 ease-in-out",
        originalPdf ? "grid grid-cols-1 lg:grid-cols-[400px,1fr] gap-12 items-start h-full" : "flex flex-col items-center"
      )}>
        {/* Left Side: Header & Controls */}
        <div className={cn(
          "flex flex-col gap-8 w-full",
          !originalPdf && "max-w-2xl"
        )}>
          <header className={cn(
            "transition-all duration-500",
            originalPdf ? "text-left" : "text-center mb-16"
          )}>
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass mb-4"
            >
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium tracking-wider uppercase">AI-Powered Precision</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className={cn(
                "font-black mb-6 gradient-text",
                originalPdf ? "text-4xl" : "text-6xl md:text-8xl"
              )}
            >
              Exo-Helix
            </motion.h1>

            {!originalPdf && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-muted text-lg max-w-xl mx-auto"
              >
                Structural PDF translation that feels like magic. Keep your layout, images, and formatting intact.
              </motion.p>
            )}
          </header>

          <section className="w-full flex flex-col gap-6">
            {/* API Key Input */}
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="glass p-6 rounded-2xl flex flex-col gap-4"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Key className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold capitalize">{selectedProvider} API Key</h3>
              </div>
              <input
                type="password"
                placeholder={`Paste your ${selectedProvider} API Key here...`}
                className="w-full bg-background/50 border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm font-mono"
                value={apiKeys[selectedProvider] || ""}
                onChange={(e) => setApiKeys({ ...apiKeys, [selectedProvider]: e.target.value })}
              />
              <p className="text-[10px] text-muted-foreground">
                Your key is never stored on our servers. It stays in your browser.
              </p>
            </motion.div>

            {/* Model Selection */}
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.35 }}
              className="glass p-6 rounded-2xl"
            >
              <ProviderModelSelector
                apiKeys={apiKeys}
                selectedProvider={selectedProvider}
                selectedModel={selectedModel}
                onProviderChange={(p) => setSelectedProvider(p)}
                onModelChange={setSelectedModel}
              />
            </motion.div>

            {/* Translation Options */}
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4 }}
              className="glass p-6 rounded-2xl flex flex-col gap-4"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-lg bg-accent/10">
                  <Languages className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-semibold">Target Language</h3>
              </div>
              <select
                className="w-full bg-background/50 border border-border rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all text-sm appearance-none"
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
              >
                <option>Spanish</option>
                <option>French</option>
                <option>German</option>
                <option>Italian</option>
                <option>Chinese</option>
                <option>Japanese</option>
                <option>Finnish</option>
                <option>Arabic</option>
              </select>
            </motion.div>

            {/* File Uploader */}
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5 }}
              className={cn(
                "glass p-12 rounded-3xl flex flex-col items-center justify-center border-dashed border-2 transition-colors",
                file ? "border-primary/50" : "border-border/50 hover:border-primary/30"
              )}
            >
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                id="pdf-upload"
                onChange={handleFileChange}
              />
              <label htmlFor="pdf-upload" className="cursor-pointer flex flex-col items-center gap-4">
                <div className={cn(
                  "w-16 h-16 rounded-2xl flex items-center justify-center transition-all",
                  file ? "bg-primary text-white scale-110" : "bg-primary/10 text-primary"
                )}>
                  <FileText className="w-8 h-8" />
                </div>
                <div className="text-center">
                  <p className="font-medium">{file ? file.name : "Choose a PDF file"}</p>
                </div>
              </label>
            </motion.div>

            {/* Action Buttons */}
            <div className="flex gap-4">
              <motion.button
                layout
                disabled={!file || !apiKeys[selectedProvider] || isProcessing}
                onClick={handleTranslate}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={cn(
                  "flex-1 py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2",
                  isProcessing ? "bg-accent/50 cursor-not-allowed hidden" : "bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20"
                )}
              >
                <Languages className="w-5 h-5" />
                Translate Now
              </motion.button>

              {isProcessing && (
                <motion.button
                  layout
                  onClick={handleStop}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex-1 py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/20"
                >
                  <XCircle className="w-5 h-5" />
                  Stop Processing
                </motion.button>
              )}
            </div>
            {/* Progress & Status */}
            <AnimatePresence>
              {(isProcessing || status) && (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  className="glass p-6 rounded-2xl"
                >
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-sm font-medium text-wrap break-words">{status}</span>
                    {isProcessing && <span className="text-sm font-bold">{progress}%</span>}
                  </div>

                  {isProcessing && (
                    <div className="w-full h-2 bg-background/50 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        className="h-full bg-primary"
                      />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        {/* Right Side: Document Viewer / Comparison */}
        <div className="w-full h-full lg:sticky lg:top-8">
          <AnimatePresence>
            {originalPdf && (
              <motion.section
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                className="w-full"
              >
                <PdfViewer originalPdf={originalPdf} translatedPdf={resultPdf} />

                {resultPdf && (
                  <div className="flex flex-col md:flex-row justify-between items-center mt-8 gap-4 bg-background/50 p-4 rounded-2xl border border-border/50 shadow-sm">

                    {/* Re-translate Tool */}
                    <div className="flex items-center gap-3 w-full md:w-auto">
                      <div className="bg-background border border-border rounded-xl px-4 py-2 flex items-center gap-3">
                        <span className="text-sm text-muted-foreground whitespace-nowrap font-medium">Fix Translated Page:</span>
                        <input
                          type="number"
                          min="1"
                          max={currentTranslatedPages?.length || 1}
                          value={retranslatePageNum}
                          onChange={(e) => setRetranslatePageNum(e.target.value)}
                          className="bg-accent/10 border-none outline-none w-14 rounded text-center font-bold placeholder:text-muted focus:ring-1 focus:ring-accent"
                          placeholder="#"
                        />
                      </div>
                      <button
                        onClick={handleRetranslate}
                        disabled={!retranslatePageNum || isProcessing}
                        className="px-5 py-2.5 bg-accent text-white rounded-xl font-semibold text-sm hover:bg-accent/90 transition-all shadow-md shadow-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Re-translate Page
                      </button>
                    </div>

                    {/* Download Button */}
                    <button
                      onClick={downloadPdf}
                      className="w-full md:w-auto px-6 py-3 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-primary/90 transition-all shadow-md shadow-primary/20"
                    >
                      <Download className="w-4 h-4" />
                      Download PDF
                    </button>
                  </div>
                )}
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </div>

      <footer className="mt-24 text-muted text-xs opacity-50">
        © 2026 Exo-Helix AI • Built for structural integrity.
      </footer>
    </main >
  );
}
