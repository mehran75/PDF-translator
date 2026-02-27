let pdfjs: any = null;
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

export interface TextItem {
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    fontName: string;
    isTranslated?: boolean;
}

export interface PageData {
    items: TextItem[];
    width: number;
    height: number;
    isPageTranslated?: boolean;
}

export const PdfService = {
    async init() {
        if (typeof window === 'undefined') return;
        if (!pdfjs) {
            pdfjs = await import('pdfjs-dist');
            pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        }
    },

    async extractTextWithLayout(file: File): Promise<PageData[]> {
        await this.init();
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
        const pages: PageData[] = [];

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.0 });
            const textContent = await page.getTextContent();

            const items: TextItem[] = textContent.items.map((item: any) => {
                // pdf.js uses a different coordinate system (y-axis is inverted)
                // item.transform: [a, b, c, d, e, f] -> [scaleX, skewY, skewX, scaleY, tx, ty]
                const transform = item.transform;
                return {
                    text: item.str,
                    x: transform[4],
                    y: transform[5],
                    width: item.width,
                    height: item.height,
                    fontSize: Math.sqrt(transform[0] * transform[0] + transform[1] * transform[1]),
                    fontName: item.fontName
                };
            });

            pages.push({
                items,
                width: viewport.width,
                height: viewport.height
            });
        }

        return pages;
    },

    async createTranslatedPdf(originalBytes: ArrayBuffer, translatedPages: PageData[]): Promise<Uint8Array> {
        const pdfDoc = await PDFDocument.load(originalBytes);
        pdfDoc.registerFontkit(fontkit);

        // Fetch a Unicode-supportive font (Liberation Sans)
        const fontUrl = '/fonts/LiberationSans-Regular.ttf';
        const fontBytes = await fetch(fontUrl).then(res => res.arrayBuffer());
        const customFont = await pdfDoc.embedFont(fontBytes);

        const pages = pdfDoc.getPages();

        for (let i = 0; i < pages.length; i++) {
            const page = pages[i];
            const pageData = translatedPages[i];
            const { items, isPageTranslated } = pageData;

            for (const item of items) {
                if (!item.text.trim()) continue;

                const originalWidth = item.width || (item.text.length * item.fontSize * 0.5);
                const originalHeight = item.height || item.fontSize;

                // 1. Mask original text (regardless of translation status to hide untranslated text)
                page.drawRectangle({
                    x: item.x,
                    y: item.y - (item.fontSize * 0.2),
                    width: originalWidth * 1.05,
                    height: originalHeight * 1.2,
                    color: rgb(1, 1, 1),
                });

                // If page is translated, draw the new text
                if (isPageTranslated) {
                    let currentFontSize = item.fontSize;
                    let textWidth = customFont.widthOfTextAtSize(item.text, currentFontSize);

                    while (textWidth > originalWidth && currentFontSize > 4) {
                        currentFontSize -= 0.5;
                        textWidth = customFont.widthOfTextAtSize(item.text, currentFontSize);
                    }

                    // 3. Draw translated text
                    page.drawText(item.text, {
                        x: item.x,
                        y: item.y,
                        size: currentFontSize,
                        font: customFont,
                        color: rgb(0, 0, 0),
                    });
                }
            }
        }

        return await pdfDoc.save();
    }
};
