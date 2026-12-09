import type { StudyDocument } from "../types";
import { configurePdfWorker } from "./pdfWorker";

export async function parseScannedPdf(
  file: File,
  onProgress: (progress: number) => void,
): Promise<StudyDocument> {
  const [pdfjs, tesseract] = await Promise.all([import("pdfjs-dist"), import("tesseract.js")]);
  configurePdfWorker(pdfjs);
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const worker = await tesseract.createWorker("eng");
  const pages: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare a page for OCR.");
      await page.render({ canvasContext: context, viewport }).promise;
      const result = await worker.recognize(canvas);
      pages.push(result.data.text.trim());
      onProgress(Math.round((pageNumber / pdf.numPages) * 100));
    }
  } finally {
    await worker.terminate();
  }

  const text = pages.join("\n\n");
  const words = text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? [];
  const counts = new Map<string, number>();
  const stop = new Set("about after again all also and are because been before being but by can did for from had has have her him his how in into is it its more most not of on one or other our out she some than that the their them then there these they this those through to too was were what when where which who with would you".split(" "));
  for (const word of words) if (!stop.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  const keywords = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([word]) => word);
  return {
    id: crypto.randomUUID(),
    name: file.name,
    folderId: null,
    tags: [],
    addedAt: Date.now(),
    lastOpenedAt: 0,
    size: file.size,
    text,
    pages,
    headings: [],
    keywords,
    blob: file,
  };
}
