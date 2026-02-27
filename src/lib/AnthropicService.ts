import Anthropic from "@anthropic-ai/sdk";

const translationCache = new Map<string, string>();

export const AnthropicService = {
    async translateChunks(chunks: string[], targetLanguage: string, apiKey: string, modelName: string = "claude-3-5-sonnet-latest", signal?: AbortSignal): Promise<string[]> {
        const anthropic = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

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
                const response = await anthropic.messages.create({
                    model: modelName,
                    max_tokens: 8192,
                    system: `You are a professional translator. You will receive a JSON array of text segments. You must return a JSON array containing the exact translations to ${targetLanguage}. Do NOT translate proper nouns, brand names, or formatting characters. Your generated output MUST correspond 1:1 with the input array length and order. You must only output the JSON array, no other text.`,
                    messages: [
                        {
                            role: "user",
                            content: JSON.stringify(batchTexts)
                        }
                    ],
                    // We use an explicit pre-fill technique for Claude to guarantee JSON output
                    // since Anthropic doesn't have a rigid response_format json_schema yet like OpenAI.
                });

                // Anthropic returns an array of content blocks. Since we asked for JSON, the text block should contain it.
                if (response.content[0].type !== 'text') {
                    throw new Error("Anthropic did not return a text block.");
                }

                const content = response.content[0].text;
                let parsed;
                let translatedChunks: string[];
                try {
                    // Sometime Claude wraps in markdown blocks despite instructions
                    const cleanContent = content.replace(/```json\n?|\`\`\`\n?/g, '').trim();
                    parsed = JSON.parse(cleanContent);
                    translatedChunks = Array.isArray(parsed) ? parsed : (parsed.translations || []);

                    if (!Array.isArray(translatedChunks)) {
                        throw new Error("Response was not a JSON array");
                    }
                } catch (parseError) {
                    console.error("Failed to parse JSON response from Anthropic:", content);
                    throw parseError;
                }

                if (translatedChunks.length !== batch.length) {
                    console.error(`CRITICAL ERROR: JSON Batch mismatch: expected ${batch.length}, got ${translatedChunks?.length}.`);
                    throw new Error("JSON Batch mismatch");
                } else {
                    batch.forEach((b, i) => {
                        translatedResults[b.originalIndex] = translatedChunks[i];
                        translationCache.set(`${targetLanguage}:${modelName}:${b.text.trim()}`, translatedChunks[i]);
                    });
                }
            } catch (error: any) {
                console.error("Anthropic Translation Error in batch:", error);
                throw error;
            }
        }

        return translatedResults;
    }
};
