# PDF library and parsing

PDF.js is dynamically loaded when a PDF is added and uses a Vite-managed module worker so the worker is bundled for both development and deployment. Text is collected per page; simple heading and term-frequency extraction is saved with the original file in IndexedDB. The UI supports drag-and-drop, a 25 MB file limit, search, tags, nested folders, sort, preview, rename, move, delete/undo, and a ZIP data export. Image-only PDFs can be sent to optional, in-browser Tesseract OCR after user confirmation.

No uploaded file is sent to a server. OCR can be slow on large files and requires a network connection to download the library/language model on first use.
