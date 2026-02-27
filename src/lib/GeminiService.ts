import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";

const translationCache = new Map<string, string>();

export const GeminiService = {
    async translateChunks(chunks: string[], targetLanguage: string, apiKey: string, modelName: string = "gemini-2.5-flash", signal?: AbortSignal): Promise<string[]> {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: modelName,
            systemInstruction: `You are a professional translator. You will receive a JSON array of text segments. You must return a JSON array of the exact same length containing the translations to ${targetLanguage}. Do NOT translate proper nouns, brand names, or formatting characters.`,
            generationConfig: {
                responseMimeType: "application/json",
            },
            safetySettings: [
                { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },

                { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ]
        });

        const translatedResults: string[] = new Array(chunks.length);
        const chunksToQueue: { originalIndex: number, text: string }[] = [];

        chunks.forEach((chunk, index) => {
            const cacheKey = `${targetLanguage}:${modelName}:${chunk.trim()}`;
            if (!chunk.trim()) {
                translatedResults[index] = "";
            } else if (translationCache.has(cacheKey)) {
                translatedResults[index] = translationCache.get(cacheKey)!;
            } else {
                chunksToQueue.push({ originalIndex: index, text: chunk });
            }
        });

        if (chunksToQueue.length === 0) {
            return translatedResults; // All chunks were cached!
        }

        // If we have too many chunks or too much text, process in smaller batches to avoid token limits
        const MAX_CHARS_PER_BATCH = 30000;
        const batches: { originalIndex: number, text: string }[][] = [];
        let currentBatch: { originalIndex: number, text: string }[] = [];
        let currentBatchLength = 0;

        for (const item of chunksToQueue) {
            if (currentBatchLength + item.text.length > MAX_CHARS_PER_BATCH && currentBatch.length > 0) {
                batches.push(currentBatch);
                currentBatch = [];
                currentBatchLength = 0;
            }
            currentBatch.push(item);
            currentBatchLength += item.text.length;
        }
        if (currentBatch.length > 0) batches.push(currentBatch);

        for (const batch of batches) {
            const batchTexts = batch.map(b => b.text);
            const prompt = JSON.stringify(batchTexts);

            if (signal?.aborted) {
                throw new Error("AbortError");
            }
            try {
                const result = await model.generateContent(prompt);
                const response = await result.response;
                const translatedText = response.text();

                let translatedChunks: string[];
                try {
                    translatedChunks = JSON.parse(translatedText);
                    if (!Array.isArray(translatedChunks)) {
                        throw new Error("Response was not a JSON array");
                    }
                } catch (parseError) {
                    console.error("Failed to parse JSON response from Gemini:", translatedText);
                    throw parseError;
                }

                if (translatedChunks.length !== batch.length) {
                    console.error(`CRITICAL ERROR: JSON Batch mismatch: expected ${batch.length}, got ${translatedChunks.length}.`);
                    throw new Error("JSON Batch mismatch");
                } else {
                    batch.forEach((b, i) => {
                        translatedResults[b.originalIndex] = translatedChunks[i];
                        translationCache.set(`${targetLanguage}:${modelName}:${b.text.trim()}`, translatedChunks[i]);
                    });
                }
            } catch (error: any) {
                console.error("Gemini Translation Error in batch:", error);
                throw error;
            }
        }

        return translatedResults;
    },

    async translateIndividually(chunks: string[], targetLanguage: string, apiKey: string, modelName: string = "gemini-1.5-flash", signal?: AbortSignal): Promise<string[]> {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: modelName,
            safetySettings: [
                { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ]
        });
        const translated: string[] = new Array(chunks.length);

        for (let i = 0; i < chunks.length; i++) {
            const chunk = chunks[i];
            if (!chunk.trim()) {
                translated[i] = "";
                continue;
            }
            const cacheKey = `${targetLanguage}:${modelName}:${chunk.trim()}`;
            if (translationCache.has(cacheKey)) {
                translated[i] = translationCache.get(cacheKey)!;
                continue;
            }

            const prompt = `Translate this text into ${targetLanguage}. If the text is a famous quote, provide a natural translation. Only return the translated text: ${chunk}`;
            if (signal?.aborted) throw new Error("AbortError");

            try {
                const result = await model.generateContent(prompt);
                const text = (await result.response).text().trim();
                translated[i] = text;
                translationCache.set(cacheKey, text);
            } catch (error: any) {
                if (error.message?.includes("RECITATION")) {
                    const fallback = `[Translation blocked due to recitation: ${chunk.substring(0, 20)}...]`;
                    translated[i] = fallback;
                    translationCache.set(cacheKey, fallback);
                } else {
                    throw error;
                }
            }
        }

        return translated;
    },

    async listModels(apiKey: string): Promise<string[]> {
        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error?.message || "Failed to fetch models");
            }

            // Filter for models that support natural language generation
            return data.models
                .filter((m: any) => m.supportedGenerationMethods.includes("generateContent"))
                .map((m: any) => m.name.replace("models/", ""));
        } catch (error) {
            console.error("Error listing models:", error);
            // Fallback to some common models if listing fails
            return ["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash"];
        }
    }
};
