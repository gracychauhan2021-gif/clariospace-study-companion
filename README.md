<div align="center">

# ✦ ClarioSpace

### Cognitive Offload Study Companion

*A calmer way to turn study materials into clear, manageable next steps.*

Built for learners who benefit from structure, shorter steps, and control over sensory input.

</div>

---

## 🌸 About

ClarioSpace is a responsive, local-first study companion built with **React, TypeScript, and Vite**. It helps learners transform PDFs into visual maps, short quizzes, guided study segments, and manageable plans.

- **No account required**
- **No AI key or backend required**
- **Study data stays in browser storage on the current device**

> Data stored in the browser is not encrypted or synced. Export your data before clearing browser storage or switching devices.

---

## ✨ What’s inside

| Feature | What you can do |
| --- | --- |
| 📚 **PDF Library** | Add PDFs, search their content, organize them with tags and folders, preview them, and optionally run OCR on scanned files. |
| 🧠 **Mind Maps** | Turn document ideas into editable mind maps or flowcharts. Focus on a branch, change layouts, and export or import diagrams. |
| 🎧 **Study Video** | Follow document text in short segments with captions, playback controls, and adjustable pace. You can also use local media, dictate, or type a transcript. |
| ✅ **Quick Quiz** | Practice with rule-based questions generated from extracted sentences and key terms. Use hints, skip questions, and review scores. |
| 🗓️ **My Plan** | Organize study tasks by duration and energy level. Break remaining work into steps of up to 10 minutes. |
| 🎨 **Sensory Settings** | Choose a sensory preset and adjust reading, contrast, captions, sound, and supported-device haptics. |

---

## 🌱 Designed around learner choice

ClarioSpace is designed to make study feel more manageable—not to add pressure. Learners can:

- Choose **Quiet**, **Balanced**, or **Full** sensory presets.
- Adjust font, text size, line spacing, and reading width.
- Enable reduced-sensory mode, high contrast, captions, ambient sound, or haptics.
- Use keyboard and on-screen controls instead of optional camera gestures.
- Skip or replay onboarding.

Camera and microphone permissions are requested only after the learner activates a related feature.

---

## 🔐 Privacy & browser support

Documents, extracted text, maps, tasks, preferences, and quiz scores are stored in **IndexedDB on the current device**. Documents are not sent to an AI service.

- PDF text extraction and optional OCR run in the browser.
- OCR and its language data load only when OCR is requested.
- Optional hand tracking downloads MediaPipe runtime and model files from public CDNs when enabled.
- Browser speech recognition may use a browser or vendor speech service. The app explains this before dictation starts.
- Camera, microphone, vibration, speech, and Web Audio support varies by browser.

Use ClarioSpace over **HTTPS or localhost**. Some website-builder sandboxes may restrict IndexedDB, camera, or microphone access.

---

## 🚀 Get started

