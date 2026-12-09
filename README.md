ClarioSpace: Cognitive Offload Study Companion
A calm, local-first study companion for learners who benefit from clear structure, short steps, and control over sensory input.

React TypeScript Vite Local-first

Built with React, TypeScript, and Vite. Host it as a static site or embed it in a website-builder page. No backend and no API keys.

Table of Contents
Highlights 
Project Structure 
Data Model 
Local Setup 
Build and Publish 
Feature Guide 
Privacy and Browser Support 
Testing 
Highlights



Feature	What it does
PDF Library	Drag-and-drop, search, tag, and organize into nested folders
Mind Maps	Editable orbit and flowchart diagrams with multiple export formats
Study Video	Text turned into short captioned visual segments
Quick Quiz	Rule-based fill-in-the-blank and multiple-choice practice
My Plan	Tasks that shrink into steps of 10 minutes or less
Sensory Controls	Quiet, Balanced, and Full presets with fine-grained tuning
Project Structure
text


src/
├── App.tsx                Main accessible application and feature views
├── main.tsx               React entry point
├── styles.css             Berry Bloom theme, responsive UI, contrast, reduced motion
├── types.ts               Persisted data model
├── services/
│   ├── storage.ts         IndexedDB persistence
│   ├── pdf.ts             Lazy PDF.js text extraction and key-term parsing
│   └── ocr.ts             Optional Tesseract.js OCR
└── features/
    ├── pdf/README.md
    ├── mindmap/README.md
    ├── video/README.md
    ├── quiz/README.md
    ├── schedule/README.md
    ├── sensory/README.md
    ├── onboarding/README.md
    └── tests/README.md    Manual accessibility and browser checklist
Data Model



Entity	Contents
StudyDocument	id, original PDF Blob, name, folder id, tags, file size, timestamps, extracted text, per-page text, headings, keywords
StudyFolder	id, name, optional parent folder id (nested folders)
StudyMap	id, source document id, title, diagram kind, editable nodes (id, label, parentId, color, optional flow shape)
QuizProgress	source document, topic, correct/total score, completion time
StudyTask	title, duration, energy level, completion state, optional source document
SensorySettings	reduced-sensory mode, contrast, reading font/size/spacing, captions, haptics, ambient sound
Storage note: Data lives in your browser's IndexedDB on the current device. It is not encrypted by the app and is not synced to any server. Export a ZIP before clearing browser storage or switching devices.

Local Setup
Requirements: Node.js 20+ and npm

powershell


npm.cmd install
npm.cmd run dev
Open the local URL printed by Vite.

PDF parsing runs entirely in the browser.
OCR and its language data load only when requested.
The hand-tracking model loads only when camera gestures are enabled.
No environment variables or API keys are needed.
Build and Publish
powershell


npm.cmd run build
npm.cmd run preview
Publish the generated dist/ folder to any HTTPS static host.

For Wix, Webflow, Bubble, or similar: publish the static app, then place it in an iframe or custom-code component that points to that HTTPS URL.

Camera, microphone, and local storage need a secure context. Test permissions on the published domain, since builder sandboxes may restrict IndexedDB, camera, or microphone access.

Feature Guide
Startup
A full-screen starfield with shooting-star trails opens ClarioSpace. A CS monogram flies in from opposite directions and settles inside glowing orbital rings. The intro respects reduced-motion preferences and holds briefly while local data loads.

Visual Theme
The Berry Bloom palette brings deep berry, vivid rose, and soft blush tones to navigation, controls, cards, diagrams, feedback, and settings. A high-contrast option is always available.

Library
Add PDFs by file picker or drag-and-drop (25 MB max)
Search extracted text, tags, and names
Sort by name, date, size, or last opened
Tag, create nested folders, move, rename, preview, and delete (with undo)
Run OCR on scanned PDFs on request
Mind Maps
Edit, add, remove, and reorder ideas
Focus on a single branch
Switch between orbit and left-to-right layouts
Flowcharts use numbered or sequential text when available, with start, process, decision, and end shapes
Export PNG, SVG, print-to-PDF, or JSON; import JSON diagrams
Study Video
Document text becomes short visual segments with captions
Controls for play/pause, scrub, pace, speed, and keyboard shortcuts
Play a local audio/video file, dictate a transcript (browser support varies), or type one
Uploaded recordings are not auto-transcribed in this build.
Quick Quiz
Fill-in-the-blank and multiple-choice questions from extracted sentences and key terms
Hints, skip, read-aloud, voice answers (where supported), and score review
My Plan
Add tasks with duration, energy level, and optional source document
Completed tasks stay visible
"Make things smaller" replans remaining work into steps of up to 10 minutes
Settings
Presets: Quiet · Balanced · Full
Reduced-sensory mode, font, text size, line spacing, contrast, captions
Ambient soundscape with per-track and master volume
Haptics on supported devices
Onboarding
Replayable and skippable. Camera and microphone permissions are requested only after you activate the related control.

Privacy and Browser Support
Documents, parsed text, maps, tasks, preferences, and quiz scores stay in IndexedDB.
OCR runs in the browser after an explicit action.
Optional hand tracking downloads MediaPipe runtime and model files from public CDNs when enabled.
Browser speech recognition may use a browser or vendor speech service; the app explains this before dictation starts.
No document is sent to an AI API.
Use the app over HTTPS (or localhost). If PDF.js, OCR, camera, speech, vibration, or Web Audio is unavailable, the app shows a message or disables that feature. Core navigation always works with buttons and keyboard.

Camera Gestures



Gesture	Action
Swipe left	Previous
Swipe right	Next
Open palm	Pause
On-screen previous, play, and next controls are always available.

Testing
See  src/features/tests/README.md  for the manual keyboard, screen-reader, sensory, and browser matrix.
