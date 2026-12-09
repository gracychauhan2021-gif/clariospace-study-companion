import type { StudyDocument } from "../types";
import { configurePdfWorker } from "./pdfWorker";

const STOP_WORDS = new Set(
  "about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves".split(" "),
);

function extractKeywords(text: string): string[] {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []) {
    if (!STOP_WORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([word]) => word);
}

function extractHeadings(pages: string[]): string[] {
  const candidates = pages.flatMap((page) => page.split(/\n+/).map((line) => line.trim()));
  return [...new Set(candidates.filter((line) => {
    const wordCount = line.split(/\s+/).length;
    return line.length > 3 && line.length < 90 && wordCount < 12 &&
      (/^(chapter|section|unit|part|[0-9]+[.)]?\s)/i.test(line) || line === line.toUpperCase());
  }))].slice(0, 18);
}

export async function parsePdf(file: File, onProgress: (progress: number) => void): Promise<StudyDocument> {
  const pdfjs = await import("pdfjs-dist");
  configurePdfWorker(pdfjs);
  const data = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim());
    onProgress(Math.round((pageNumber / pdf.numPages) * 100));
  }

  const text = pages.join("\n\n");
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
    headings: extractHeadings(pages),
    keywords: extractKeywords(text),
    blob: file,
  };
}
