# Cognitive Offload Study Companion

A responsive, local-first study companion for learners who benefit from clear structure, short steps, and control over sensory input. Built with React, TypeScript, and Vite. The interface is designed to be hosted as a static site or embedded in a website-builder page; it does not require an AI key or backend.

## Project structure

```text
src/
  App.tsx                 Main accessible application and feature views
  main.tsx                React entry point
  styles.css              Berry Bloom theme, responsive UI, contrast, and reduced-motion styles
  types.ts                Persisted data model
  services/
    storage.ts            IndexedDB persistence
    pdf.ts                Lazy PDF.js text extraction and key-term parsing
    ocr.ts                Optional Tesseract.js OCR
  features/
    pdf/README.md
    mindmap/README.md
    video/README.md
    quiz/README.md
    schedule/README.md
    sensory/README.md
    onboarding/README.md
    tests/README.md       Manual accessibility and browser checklist
```

### Data model

- **StudyDocument**: id, original PDF `Blob`, name, folder id, tags, file size, timestamps, extracted text, per-page text, headings, and keywords.
- **StudyFolder**: id, name, optional parent folder id (nested folders).
- **StudyMap**: id, source document id, title, diagram kind, and editable nodes (`id`, `label`, `parentId`, color, and optional flow shape).
- **QuizProgress**: source document, topic, correct/total score, and completion time.
- **StudyTask**: title, duration, energy level, completion state, optional source document.
- **SensorySettings**: reduced-sensory mode, contrast, reading font/size/spacing, captions, haptics, and ambient sound.

Data is saved in browser IndexedDB on the current device. It is not encrypted by this app and is not synced to a server. Export a ZIP before clearing browser storage or changing devices.

## Local setup

Requirements: Node.js 20+ and npm.

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite. PDF parsing is performed in the browser. The optional OCR library and language data are loaded only if OCR is requested; the optional hand-tracking model is loaded only when camera gestures are enabled. The app has no environment variables or API keys.

## Build and publish

```powershell
npm.cmd run build
npm.cmd run preview
```

Publish the generated `dist/` folder to any HTTPS static host. For Wix, Webflow, Bubble, or a similar builder, publish the static app and place it in an iframe/custom-code component pointing at that HTTPS URL. Camera, microphone, and local browser storage features require a secure context; test permissions on the published domain. A website-builder sandbox may restrict IndexedDB, camera, or microphone access.

## Feature guide

- **Startup**: ClarioSpace opens with a full-screen starfield, shooting-star trails, and a CS monogram whose letters fly in from opposite directions and settle into place, framed by glowing orbital rings. The intro respects reduced-motion preferences and holds briefly while local data is prepared.
- **Visual theme**: The Berry Bloom palette carries the reference image’s deep berry, vivid rose, and soft blush tones through navigation, controls, cards, diagrams, feedback, and settings. The existing high-contrast setting remains available.
- **Library**: Add PDFs by file picker or drag-and-drop (25 MB maximum). Search extracted text, tags, and names; sort by name, date, size, or last opened. Add tags, create nested folders, move, rename, preview, and delete with undo. Scanned PDFs can be OCR-processed on request.
- **Mind maps**: Select a document, edit/add/remove/reorder ideas, focus on one branch, and switch between orbit and left-to-right layouts. Flowcharts use numbered or sequential text when available and support start, process, decision, and end shapes. Export PNG, SVG, print-to-PDF, or JSON; JSON diagrams can be imported.
- **Study video**: A document’s text is presented as short visual segments with captions, play/pause, scrub, pace, speed, and keyboard controls. You can play a local audio/video file, dictate a transcript (browser support varies), or type one. Uploaded recordings are not automatically transcribed in this build.
- **Quick quiz**: Rule-based fill-in-the-blank/multiple-choice practice is generated from extracted sentences and key terms. Use hints, skip, read-aloud, supported voice answers, and review scores.
- **My plan**: Add tasks with duration, energy level, and optional source document. Completed tasks stay visible. “Make things smaller” replans remaining work into up-to-10-minute steps.
- **Settings**: Quiet, Balanced, and Full presets; reduced-sensory mode; font, text-size, line-spacing, contrast, captions, ambient soundscape and per-track/master volume, and supported-device haptics.
- **Onboarding**: Replayable and skippable; camera/microphone permissions are only requested after the related control is activated.

## Privacy and browser support

Documents, parsed text, maps, tasks, preferences, and quiz scores stay in IndexedDB. OCR runs in-browser after an explicit action. Optional hand tracking downloads MediaPipe runtime/model files from public CDNs when enabled. Browser speech recognition can use a browser/vendor speech service; the app explains this before starting dictation. No document is sent to an AI API.

Use the app over HTTPS (or localhost). If PDF.js, OCR, camera, speech, vibration, or Web Audio is unavailable, the app provides a message or keeps the corresponding feature disabled; core navigation is available through buttons and keyboard. Camera gestures use swipe-left/right to navigate and open palm to pause. The on-screen previous/play/next controls remain available.

## Test checklist

See [src/features/tests/README.md](./src/features/tests/README.md) for the manual keyboard, screen-reader, sensory, and browser matrix.
