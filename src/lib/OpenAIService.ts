import OpenAI from "openai";

const translationCache = new Map<string, string>();

export const OpenAIService = {
    async translateChunks(chunks: string[], targetLanguage: string, apiKey: string, modelName: string = "gpt-4o-mini", signal?: AbortSignal): Promise<string[]> {
        const openai = new OpenAI({ apiKey, dangerouslyAllowBrowser: true });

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
            return translatedResults;
        }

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

            if (signal?.aborted) {
                throw new Error("AbortError");
            }
            try {
                const response = await openai.chat.completions.create({
                    model: modelName,
                    messages: [
                        {
                            role: "system",
                            content: `You are a professional translator. You will receive a JSON array of text segments. You must return a JSON array containing the exact translations to ${targetLanguage}. Do NOT translate proper nouns, brand names, or formatting characters. Your generated output MUST correspond 1:1 with the input array length and order.`
                        },
                        {
                            role: "user",
                            content: JSON.stringify(batchTexts)
                        }
                    ],
                    response_format: {
                        type: "json_schema",
                        json_schema: {
                            name: "translation_array",
                            strict: true,
                            schema: {
                                type: "object",
                                properties: {
                                    translations: {
                                        type: "array",
                                        description: `The translated text segments in ${targetLanguage}.`,
                                        items: { type: "string" }
                                    }
                                },
                                required: ["translations"],
                                additionalProperties: false
                            }
                        }
                    }
                });

                const content = response.choices[0].message.content;
                if (!content) throw new Error("No content received from OpenAI");

                const parsed = JSON.parse(content);
                const translatedChunks = parsed.translations;

                if (!Array.isArray(translatedChunks) || translatedChunks.length !== batch.length) {
                    console.error(`CRITICAL ERROR: JSON Batch mismatch: expected ${batch.length}, got ${translatedChunks?.length}.`);
                    throw new Error("JSON Batch mismatch");
                } else {
                    batch.forEach((b, i) => {
                        translatedResults[b.originalIndex] = translatedChunks[i];
                        translationCache.set(`${targetLanguage}:${modelName}:${b.text.trim()}`, translatedChunks[i]);
                    });
                }
            } catch (error: any) {
                console.error("OpenAI Translation Error in batch:", error);
                throw error;
            }
        }

        return translatedResults;
    }
};
