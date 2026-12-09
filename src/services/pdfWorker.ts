import PdfJsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import type * as pdfjs from "pdfjs-dist";

export function configurePdfWorker(pdfjsModule: typeof pdfjs): void {
  if (!pdfjsModule.GlobalWorkerOptions.workerPort) {
    pdfjsModule.GlobalWorkerOptions.workerPort = new PdfJsWorker();
  }
}
