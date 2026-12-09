# Manual test checklist

## Core flows

- [ ] Add a normal text PDF, observe progress, preview it, search extracted text, rename, tag, move into a nested folder, and delete/undo.
- [ ] Add an image-only PDF; decline OCR, then reopen and run OCR. Confirm progress and extracted text are saved.
- [ ] Edit a map, focus a branch, reorder nodes, switch layout/flowchart, export SVG/PNG/JSON, then import the JSON.
- [ ] Start, pause, scrub, and change speed/pacing in a walkthrough. Test arrow keys and Space. Upload a local audio/video file.
- [ ] Complete a quiz with correct and incorrect answers; try hint, skip, read-aloud, supported voice answer, finish, and retry.
- [ ] Add, complete, and replan schedule tasks in “running low” mode. Export all data and verify the ZIP includes JSON and original PDFs.
- [ ] Delete all data only after the confirmation; reload and check the library is empty.

## Accessibility and sensory

- [ ] Complete all views with keyboard only; confirm visible focus and no keyboard trap. Test Escape on the PDF preview.
- [ ] Check heading hierarchy, labels, live quiz feedback, diagram text outline, and status messages with a screen reader.
- [ ] Test 200% zoom, small mobile viewport, high contrast, each reading preference, and `prefers-reduced-motion`.
- [ ] Confirm reduced-sensory mode stops optional ambient sound and disables haptics/motion; check cues are not conveyed by color/vibration alone.
- [ ] Confirm camera and microphone are requested only after explicit user action; deny each permission and verify button/keyboard fallbacks.

## Browser matrix

- [ ] iOS Safari: PDF selection/preview, touch targets, audio playback, unsupported-vibration fallback, and permission denial.
- [ ] Android Chrome: PDF parsing, optional OCR, vibration if supported, voice features, touch targets, and camera gestures.
- [ ] Desktop Chrome/Edge/Firefox/Safari: keyboard and screen-reader checks, IndexedDB persistence, export, and unsupported-feature notices.
- [ ] Test a secure HTTPS deployment and the intended website-builder iframe/embed; verify its permission and storage policies.
