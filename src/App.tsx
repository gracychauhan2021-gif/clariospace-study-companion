import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import {
  ArrowDown, ArrowRight, ArrowUp, AudioLines, BookOpen, Check, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, Clock3, CloudUpload, Download, FileAudio, FileText, Folder,
  FolderPlus, Headphones, Heart, Home, Library, Lightbulb, ListChecks, LoaderCircle,
  Map, Menu, Mic, MoreHorizontal, Pause, Play, Plus, Search, Settings, Shield, SkipForward,
  Sparkles, Square, Trash2, Upload, Volume2, VolumeX, WandSparkles, X, Zap,
} from "lucide-react";
import { parsePdf } from "./services/pdf";
import { parseScannedPdf } from "./services/ocr";
import { defaultSettings, storage } from "./services/storage";
import { DiagramWorkspace as MapsView } from "./features/mindmap/DiagramWorkspace";
import type {
  AppView, MapNode, QuizProgress, SensorySettings, StudyDocument, StudyFolder, StudyMap, StudyTask,
} from "./types";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const NAV_ITEMS: { id: AppView; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "library", label: "My library", icon: Library },
  { id: "maps", label: "Mind maps", icon: Map },
  { id: "video", label: "Study video", icon: Play },
  { id: "quiz", label: "Quick quiz", icon: ListChecks },
  { id: "plan", label: "My plan", icon: Clock3 },
];

type QuizItem = { question: string; answer: string; options: string[]; source: string };
type UploadStatus = { name: string; progress: number; stage: string };

function SpaceLoader({ reducedMotion }: { reducedMotion: boolean }) {
  const stars = Array.from({ length: 64 }, (_, index) => {
    const style = {
      left: `${(index * 37 + 7) % 100}%`,
      top: `${(index * 61 + 13) % 100}%`,
      "--star-size": `${index % 9 === 0 ? 3 : index % 4 === 0 ? 2 : 1}px`,
      "--star-delay": `${-((index * 7) % 19) / 3}s`,
      "--star-duration": `${2.2 + ((index * 13) % 24) / 10}s`,
    } as CSSProperties;
    return <span className="space-star" style={style} key={index} />;
  });

  return <main className={`space-loader ${reducedMotion ? "reduced-motion" : ""}`} role="status" aria-label="Loading ClarioSpace">
    <div className="space-sky" aria-hidden="true">
      <div className="space-nebula" />
      <div className="space-starfield">{stars}</div>
      <div className="space-planet" />
      <i className="space-shooting-star shooting-star-one" />
      <i className="space-shooting-star shooting-star-two" />
      <i className="space-shooting-star shooting-star-three" />
    </div>
    <section className="splash-content" aria-label="ClarioSpace is getting ready">
      <div className="splash-mark" aria-hidden="true">
        <div className="splash-orbit splash-orbit-one"><span /></div>
        <div className="splash-orbit splash-orbit-two"><span /></div>
        <div className="splash-mark-core"><span className="splash-letter splash-letter-c">C</span><span className="splash-letter splash-letter-s">S</span></div>
        <span className="splash-mark-flare" />
      </div>
      <div className="splash-copy">
        <p className="splash-wordmark" aria-label="ClarioSpace"><span>CLARIO</span><strong>SPACE</strong></p>
        <p className="splash-tagline">Make space for your next big idea.</p>
        <div className="splash-progress" role="progressbar" aria-label="Preparing your study space"><span /></div>
        <p className="splash-loading-copy"><span className="splash-loading-star" aria-hidden="true">✦</span> Charting your quiet space</p>
      </div>
    </section>
    <p className="space-loader-footer" aria-hidden="true">A little more room for wonder <span>✦</span></p>
  </main>;
}

function makeQuestions(document: StudyDocument): QuizItem[] {
  const sentences = document.text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter((part) => part.length > 35);
  const choices = document.keywords.length ? document.keywords : ["learning", "ideas", "review", "practice"];
  if (!sentences.length) return [];
  const questionCount = Math.min(7, Math.max(3, sentences.length));
  return Array.from({ length: questionCount }, (_, index) => {
    const sentence = sentences[index % sentences.length];
    const sentenceChoices = choices.filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(sentence));
    const answer = (sentenceChoices.length ? sentenceChoices : choices)[index % (sentenceChoices.length || choices.length)];
    const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const hasAnswer = new RegExp(`\\b${escaped}\\b`, "i").test(sentence);
    const question = hasAnswer
      ? sentence.replace(new RegExp(`\\b${escaped}\\b`, "i"), "_____")
      : `Which key idea from “${document.name}” is worth remembering?`;
    const distractors = choices.filter((item) => item !== answer).slice(0, 3);
    const options = [answer, ...distractors].sort((a, b) => a.localeCompare(b));
    return { question: hasAnswer ? question : `${question} (for example: ${sentence.slice(0, 90)}…)`, answer, options, source: sentence };
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function useLocalData() {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [folders, setFolders] = useState<StudyFolder[]>([]);
  const [maps, setMaps] = useState<StudyMap[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [progress, setProgress] = useState<QuizProgress[]>([]);
  const [settings, setSettings] = useState<SensorySettings>(defaultSettings);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startedAt = performance.now();
    Promise.all([storage.documents(), storage.folders(), storage.maps(), storage.tasks(), storage.progress(), storage.settings()])
      .then(([docs, savedFolders, savedMaps, savedTasks, savedProgress, preferences]) => {
        if (cancelled) return;
        reducedMotion = reducedMotion || preferences.reduced;
        setDocuments(docs);
        setFolders(savedFolders);
        setMaps(savedMaps);
        setTasks(savedTasks);
        setProgress(savedProgress);
        setSettings(preferences);
      })
      .catch((error: unknown) => {
        if (!cancelled) window.alert(`Your local study data could not be loaded: ${String(error)}`);
      })
      .finally(() => {
        if (cancelled) return;
        const minimumDuration = reducedMotion ? 450 : 2600;
        const remaining = Math.max(0, minimumDuration - (performance.now() - startedAt));
        timer = window.setTimeout(() => {
          if (!cancelled) setReady(true);
        }, remaining);
      });
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return { documents, setDocuments, folders, setFolders, maps, setMaps, tasks, setTasks, progress, setProgress, settings, setSettings, ready };
}

function GestureControls({ onGesture }: { onGesture: (gesture: "next" | "previous" | "pause" | "select") => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number>(0);
  const landmarkerRef = useRef<{ detectForVideo: (video: HTMLVideoElement, timestamp: number) => { landmarks?: { x: number; y: number }[][] } } | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [notice, setNotice] = useState("");

  const stop = useCallback(() => {
    cancelAnimationFrame(animationRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    landmarkerRef.current = null;
    setEnabled(false);
  }, []);

  useEffect(() => stop, [stop]);

  const enable = async () => {
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice("Camera gestures are not supported here. Use the on-screen controls instead.");
      return;
    }
    try {
      setNotice("Camera access is used only for on-device gesture navigation. Nothing is recorded or uploaded.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const { FilesetResolver, HandLandmarker } = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/+esm");
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm");
      landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 1,
      });
      setEnabled(true);
      setNotice("Ready: swipe to navigate, open palm to pause, pinch to play/pause, or thumbs up for next.");
      let movementOrigin: number | null = null;
      let movementStarted = performance.now();
      let lastTrigger = 0;
      const detect = () => {
        const video = videoRef.current;
        if (video && landmarkerRef.current && video.readyState >= 2) {
          const landmarks = landmarkerRef.current.detectForVideo(video, performance.now()).landmarks?.[0];
          if (landmarks) {
            const x = landmarks[8].x;
            const now = performance.now();
            if (movementOrigin === null) movementOrigin = x;
            if (now - movementStarted > 250 && now - lastTrigger > 900 && Math.abs(x - movementOrigin) > 0.15) {
              const gesture = x < movementOrigin ? "next" : "previous";
              onGesture(gesture);
              setNotice(`Swipe detected — ${gesture} segment.`);
              lastTrigger = now;
              movementOrigin = x;
              movementStarted = now;
            }
            const openFingers = [8, 12, 16, 20].filter((tip, index) => landmarks[tip].y < landmarks[[6, 10, 14, 18][index]].y).length;
            if (openFingers === 4 && now - lastTrigger > 1800) {
              onGesture("pause");
              setNotice("Open palm detected — playback paused.");
              lastTrigger = now;
            } else {
              const pinchDistance = Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y);
              if (pinchDistance < 0.045 && now - lastTrigger > 1200) {
                onGesture("select");
                setNotice("Pinch detected — play/pause toggled.");
                lastTrigger = now;
              } else {
                const curled = [8, 12, 16, 20].filter((tip, index) => landmarks[tip].y > landmarks[[6, 10, 14, 18][index]].y).length;
                if (landmarks[4].y < landmarks[3].y - 0.08 && curled >= 3 && now - lastTrigger > 1600) {
                  onGesture("next");
                  setNotice("Thumbs up detected — next segment.");
                  lastTrigger = now;
                }
              }
            }
          }
        }
        animationRef.current = requestAnimationFrame(detect);
      };
      animationRef.current = requestAnimationFrame(detect);
    } catch (error) {
      stop();
      setNotice(`Gesture controls could not start (${error instanceof Error ? error.message : "camera or model unavailable"}). On-screen controls still work.`);
    }
  };

  return (
    <div className="gesture-control">
      <video className={`camera-preview ${enabled ? "" : "camera-hidden"}`} ref={videoRef} muted playsInline aria-label="Local camera gesture preview" />
      <button className={`button ${enabled ? "button-soft" : "button-outline"}`} onClick={enabled ? stop : enable}>
        {enabled ? <><Square size={16} /> Turn gestures off</> : <><Zap size={16} /> Try camera gestures</>}
      </button>
      {notice ? <p className="small-note" role="status">{notice}</p> : null}
    </div>
  );
}

export default function App() {
  const data = useLocalData();
  const [view, setView] = useState<AppView>("home");
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("recent");
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadStatus | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<StudyDocument | null>(null);
  const [undoItem, setUndoItem] = useState<StudyDocument | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const selectedDoc = data.documents.find((document) => document.id === selectedId) ?? data.documents[0] ?? null;

  useEffect(() => {
    const font = data.settings.font === "dyslexia" ? "Arial, Helvetica, sans-serif" : "Segoe UI, Arial, sans-serif";
    document.documentElement.style.setProperty("--app-font", font);
    document.documentElement.style.setProperty("--text-scale", `${data.settings.textSize / 16}`);
    document.documentElement.style.setProperty("--line-height", String(data.settings.lineSpacing));
    document.documentElement.dataset.width = data.settings.textWidth;
    document.documentElement.dataset.contrast = data.settings.highContrast ? "high" : "normal";
    document.documentElement.dataset.reduced = data.settings.reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "true" : "false";
  }, [data.settings]);

  useEffect(() => {
    if (!window.localStorage.getItem("mindful-onboarded")) setOnboarding(true);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3200);
  };

  const updateDocument = async (document: StudyDocument) => {
    await storage.saveDocument(document);
    data.setDocuments((current) => current.map((item) => item.id === document.id ? document : item));
  };

  const processFiles = async (files: FileList | File[]) => {
    setError("");
    const selectedFiles = Array.from(files);
    if (!selectedFiles.length) return;
    for (const file of selectedFiles) {
      if (!file.name.toLowerCase().endsWith(".pdf") || file.type && file.type !== "application/pdf") {
        setError(`${file.name}: please choose a PDF file.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setError(`${file.name} is larger than the 25 MB per-file limit.`);
        continue;
      }
      try {
        setUpload({ name: file.name, progress: 0, stage: "Reading PDF" });
        const document = await parsePdf(file, (progress) => setUpload({ name: file.name, progress, stage: "Extracting text" }));
        if (document.text.replace(/\s/g, "").length < 20) {
          setUpload({ name: file.name, progress: 0, stage: "Scanned PDF detected" });
          const useOcr = window.confirm("This PDF has little or no selectable text. Run optional on-device OCR? It may take a little while to process each page.");
          if (useOcr) {
            const scanned = await parseScannedPdf(file, (progress) => setUpload({ name: file.name, progress, stage: "Running on-device OCR" }));
            await storage.saveDocument(scanned);
            data.setDocuments((current) => [scanned, ...current]);
            setSelectedId(scanned.id);
            notify("OCR complete — your PDF is ready to explore.");
            continue;
          }
        }
        await storage.saveDocument(document);
        data.setDocuments((current) => [document, ...current]);
        setSelectedId(document.id);
        notify("PDF added to your library.");
      } catch (caught) {
        setError(`${file.name}: ${caught instanceof Error ? caught.message : "Could not read this PDF."}`);
      } finally {
        setUpload(null);
      }
    }
  };

  const pickDocument = async (document: StudyDocument) => {
    setSelectedId(document.id);
    await updateDocument({ ...document, lastOpenedAt: Date.now() });
  };

  const createFolder = async () => {
    const name = window.prompt("Name your folder");
    if (!name?.trim()) return;
    const folder: StudyFolder = { id: crypto.randomUUID(), name: name.trim(), parentId: activeFolder };
    await storage.saveFolder(folder);
    data.setFolders((current) => [...current, folder]);
    notify(`Folder “${folder.name}” created.`);
  };

  const deleteDocument = async (document: StudyDocument) => {
    await storage.deleteDocument(document.id);
    data.setDocuments((current) => current.filter((item) => item.id !== document.id));
    setUndoItem(document);
    window.setTimeout(() => setUndoItem((current) => current?.id === document.id ? null : current), 8000);
    if (selectedId === document.id) setSelectedId("");
    notify("Document removed. You can undo this for a few seconds.");
  };

  const undoDelete = async () => {
    if (!undoItem) return;
    await storage.saveDocument(undoItem);
    data.setDocuments((current) => [undoItem, ...current]);
    setUndoItem(null);
    notify("Document restored.");
  };

  const filteredDocuments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.documents.filter((document) => {
      const inFolder = activeFolder === null || document.folderId === activeFolder;
      const matches = !query || `${document.name} ${document.tags.join(" ")} ${document.text}`.toLowerCase().includes(query);
      return inFolder && matches;
    }).sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "size") return b.size - a.size;
      if (sortBy === "opened") return b.lastOpenedAt - a.lastOpenedAt;
      return b.addedAt - a.addedAt;
    });
  }, [data.documents, search, activeFolder, sortBy]);

  const chooseView = (nextView: AppView) => {
    setView(nextView);
    setMobileNav(false);
  };

  const changeSettings = async (settings: SensorySettings) => {
    data.setSettings(settings);
    await storage.saveSettings(settings);
  };

  const exportAll = async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    zip.file("study-data.json", JSON.stringify({
      exportedAt: new Date().toISOString(),
      documents: data.documents.map(({ blob, ...document }) => document),
      folders: data.folders,
      maps: data.maps,
      tasks: data.tasks,
      quizProgress: data.progress,
      sensorySettings: data.settings,
    }, null, 2));
    data.documents.forEach((document) => zip.file(`originals/${document.name}`, document.blob));
    const archive = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(archive);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clariospace-study-export.zip";
    link.click();
    URL.revokeObjectURL(url);
    notify("Your study archive is ready.");
  };

  const deleteAll = async () => {
    if (!window.confirm("Delete all locally stored documents, folders, maps, tasks, quiz progress, and preferences? This cannot be undone.")) return;
    await storage.clear();
    data.setDocuments([]);
    data.setFolders([]);
    data.setMaps([]);
    data.setTasks([]);
    data.setProgress([]);
    data.setSettings(defaultSettings);
    setSelectedId("");
    notify("All local study data has been deleted.");
  };

  if (!data.ready) return <SpaceLoader reducedMotion={data.settings.reduced} />;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark brand-monogram">CS</div>
          <span>CLARIO<span className="brand-period">SPACE</span></span>
          <button className="icon-button mobile-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><X size={20} /></button>
        </div>
        <div className="workspace-label">YOUR STUDY SPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${view === id ? "active" : ""}`} onClick={() => chooseView(id)}>
              <Icon size={19} strokeWidth={1.8} /><span>{label}</span>
              {id === "library" && data.documents.length > 0 ? <span className="nav-count">{data.documents.length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="gentle-card">
            <div className="gentle-icon"><Heart size={16} /></div>
            <strong>At your own pace.</strong>
            <p>Small steps count. Take the time you need.</p>
          </div>
          <button className={`nav-item ${view === "settings" ? "active" : ""}`} onClick={() => chooseView("settings")}>
            <Settings size={19} strokeWidth={1.8} /><span>Settings</span>
          </button>
          <div className="profile-chip"><div className="avatar">S</div><div><strong>My space</strong><small>Just for you</small></div><MoreHorizontal size={19} className="profile-more" /></div>
        </div>
      </aside>

      {mobileNav ? <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} /> : null}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>My space</span><ChevronRight size={14} /><strong>{NAV_ITEMS.find((item) => item.id === view)?.label ?? "Settings"}</strong></div>
          <div className="topbar-right">
            <span className="focus-status"><span className="status-dot" /> Your space is private</span>
            <button className="avatar top-avatar" aria-label="My profile">S</button>
          </div>
        </header>

        <div className="page-content">
          {view === "home" ? <HomeView
            documents={data.documents}
            tasks={data.tasks}
            onNavigate={chooseView}
            onUpload={() => fileInput.current?.click()}
            onSelect={(document) => { void pickDocument(document); setPreview(document); }}
            onDrop={processFiles}
            isDragging={isDragging}
            setDragging={setIsDragging}
          /> : null}
          {view === "library" ? <LibraryView
            documents={filteredDocuments}
            allDocuments={data.documents}
            folders={data.folders}
            activeFolder={activeFolder}
            search={search}
            sortBy={sortBy}
            upload={upload}
            error={error}
            onSearch={setSearch}
            onSort={setSortBy}
            onFolder={setActiveFolder}
            onCreateFolder={createFolder}
            onUpload={() => fileInput.current?.click()}
            onSelect={(document) => { void pickDocument(document); setPreview(document); }}
            onRename={async (document) => {
              const name = window.prompt("Rename document", document.name);
              if (!name?.trim()) return;
              await updateDocument({ ...document, name: name.trim() });
            }}
            onMove={async (document, folderId) => updateDocument({ ...document, folderId })}
            onTags={async (document) => {
              const tags = window.prompt("Add tags, separated by commas", document.tags.join(", "));
              if (tags === null) return;
              await updateDocument({ ...document, tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
            }}
            onDelete={deleteDocument}
            onDrop={processFiles}
            isDragging={isDragging}
            setDragging={setIsDragging}
          /> : null}
          {view === "maps" ? <MapsView
            document={selectedDoc}
            documents={data.documents}
            maps={data.maps}
            onSelectDocument={(id) => setSelectedId(id)}
            onOpenLibrary={() => chooseView("library")}
            onSave={async (map) => {
              await storage.saveMap(map);
              data.setMaps((current) => [...current.filter((item) => item.documentId !== map.documentId || (item.kind ?? "mindmap") !== (map.kind ?? "mindmap")), map]);
            }}
            onToast={notify}
          /> : null}
          {view === "video" ? <VideoView documents={data.documents} selectedDocument={selectedDoc} onSelectDocument={setSelectedId} settings={data.settings} onSettings={changeSettings} /> : null}
          {view === "quiz" ? <QuizView documents={data.documents} selectedDocument={selectedDoc} onSelectDocument={setSelectedId} progress={data.progress} onSaveProgress={async (record) => {
            await storage.saveProgress(record);
            data.setProgress((current) => [...current.filter((item) => item.id !== record.id), record]);
          }} settings={data.settings} onHaptic={haptic} /> : null}
          {view === "plan" ? <PlanView tasks={data.tasks} documents={data.documents} onTasks={async (next) => {
            data.setTasks(next);
            for (const task of next) await storage.saveTask(task);
          }} onToast={notify} /> : null}
          {view === "settings" ? <SettingsView settings={data.settings} onChange={changeSettings} onExport={exportAll} onDeleteAll={deleteAll} onReplay={() => setOnboarding(true)} /> : null}
        </div>
      </main>

      <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,application/pdf" multiple onChange={(event) => {
        if (event.currentTarget.files) void processFiles(event.currentTarget.files);
        event.currentTarget.value = "";
      }} />
      {preview ? <PreviewModal document={preview} folders={data.folders} onClose={() => setPreview(null)} onOcr={async (document) => {
        try {
          setUpload({ name: document.name, progress: 0, stage: "Running on-device OCR" });
          const file = new File([document.blob], document.name, { type: "application/pdf" });
          const scanned = await parseScannedPdf(file, (progress) => setUpload({ name: file.name, progress, stage: "Running on-device OCR" }));
          await storage.deleteDocument(document.id);
          await storage.saveDocument(scanned);
          data.setDocuments((current) => [scanned, ...current.filter((item) => item.id !== document.id)]);
          setPreview(scanned);
          notify("OCR complete — text is ready to explore.");
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : "OCR could not read this PDF.");
          notify("OCR could not be completed. Your original PDF is still safe.");
        } finally {
          setUpload(null);
        }
      }} onOpenMap={() => { setSelectedId(preview.id); setPreview(null); chooseView("maps"); }} /> : null}
      {onboarding ? <Onboarding onClose={() => { setOnboarding(false); window.localStorage.setItem("mindful-onboarded", "yes"); }} onPreset={(preset) => { void changeSettings(preset); }} /> : null}
      {undoItem ? <div className="undo-banner" role="status"><span>“{undoItem.name}” removed</span><button onClick={() => void undoDelete()}>Undo</button><button className="icon-button" aria-label="Dismiss undo" onClick={() => setUndoItem(null)}><X size={16} /></button></div> : null}
      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
  );
}

function haptic(pattern: number | number[]) {
  if ("vibrate" in navigator && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}<h1>{title}</h1>{description ? <p>{description}</p> : null}</div>{action ? <div className="heading-action">{action}</div> : null}</div>;
}

function HomeView({
  documents, tasks, onNavigate, onUpload, onSelect, onDrop, isDragging, setDragging,
}: {
  documents: StudyDocument[]; tasks: StudyTask[]; onNavigate: (view: AppView) => void; onUpload: () => void;
  onSelect: (document: StudyDocument) => void; onDrop: (files: FileList) => void; isDragging: boolean; setDragging: (value: boolean) => void;
}) {
  const recent = [...documents].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt || b.addedAt - a.addedAt).slice(0, 3);
  const openTasks = tasks.filter((task) => !task.done);
  return (
    <>
      <div className="welcome-row">
        <div><div className="eyebrow">{new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase()}</div><h1>Good morning, <span>Sam</span> <span className="wave">✦</span></h1><p>Let’s make learning feel a little lighter today.</p></div>
        <div className="daily-note"><div className="note-sparkle"><Sparkles size={17} /></div><div><strong>A gentle reminder</strong><p>You don’t have to do it all at once.</p></div></div>
      </div>
      <section className="hero-card">
        <div className="hero-copy"><div className="hero-kicker"><span className="hero-sparkle"><Sparkles size={13} /></span> YOUR STUDY SPACE</div><h2>Make room for<br />the <em>“aha”</em> moments.</h2><p>Drop in a reading or lecture. We’ll help you turn the big stuff into smaller, clearer steps.</p>
          <button className="button button-primary" onClick={onUpload}><Upload size={17} /> Add a document <ArrowRight size={16} /></button>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="art-sun"><Sparkles size={31} /></div><div className="art-card art-card-one"><div className="mini-line short" /><div className="mini-line" /><div className="mini-line small" /></div><div className="art-card art-card-two"><div className="map-dot" /><div className="map-stroke" /><div className="map-dot lilac" /></div><div className="art-leaf">✳</div></div>
      </section>
      <section className="quick-stats">
        <button className="stat-card" onClick={() => onNavigate("library")}><span className="stat-icon peach"><FileText size={18} /></span><span className="stat-main"><strong>{documents.length}</strong><small>things in your library</small></span><ChevronRight size={17} className="stat-arrow" /></button>
        <button className="stat-card" onClick={() => onNavigate("plan")}><span className="stat-icon mint"><CheckCircle2 size={18} /></span><span className="stat-main"><strong>{openTasks.length}</strong><small>little steps on your plan</small></span><ChevronRight size={17} className="stat-arrow" /></button>
        <button className="stat-card" onClick={() => onNavigate("quiz")}><span className="stat-icon lilac-bg"><Lightbulb size={18} /></span><span className="stat-main"><strong>{tasks.filter((task) => task.done).length}</strong><small>quiet wins this week</small></span><ChevronRight size={17} className="stat-arrow" /></button>
      </section>
      <section className="home-section">
        <div className="section-title-row"><div><div className="eyebrow">A GOOD PLACE TO BEGIN</div><h2>Pick up where you left off</h2></div><button className="text-button" onClick={() => onNavigate("library")}>See your library <ArrowRight size={15} /></button></div>
        {recent.length ? <div className="recent-grid">{recent.map((document, index) => <DocumentCard key={document.id} document={document} variant={index} onClick={() => onSelect(document)} />)}</div> : <div className={`upload-empty ${isDragging ? "drag-active" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); onDrop(event.dataTransfer.files); }}><div className="empty-art"><CloudUpload size={25} /></div><h3>Your next big idea can start small.</h3><p>Drop a PDF here, or choose one from your device.</p><button className="button button-outline" onClick={onUpload}><Plus size={16} /> Choose a PDF</button><span>PDF files up to 25 MB · Stored on this device</span></div>}
      </section>
      <section className="tool-section"><div className="section-title-row"><div><div className="eyebrow">YOUR TOOLS, YOUR PACE</div><h2>How would you like to learn?</h2></div></div><div className="tool-grid"><ToolCard color="lavender" icon={<Map size={19} />} title="See the big picture" body="Turn notes into a map that makes sense." action="Make a mind map" onClick={() => onNavigate("maps")} /><ToolCard color="peach" icon={<Headphones size={19} />} title="Hear it differently" body="Listen, pause, and follow each idea." action="Start a study video" onClick={() => onNavigate("video")} /><ToolCard color="mint" icon={<ListChecks size={19} />} title="Try a tiny quiz" body="A few gentle questions, just for practice." action="Take a quick quiz" onClick={() => onNavigate("quiz")} /></div></section>
    </>
  );
}

function ToolCard({ color, icon, title, body, action, onClick }: { color: string; icon: ReactNode; title: string; body: string; action: string; onClick: () => void }) {
  return <article className="tool-card"><div className={`tool-icon ${color}`}>{icon}</div><h3>{title}</h3><p>{body}</p><button className="text-button" onClick={onClick}>{action}<ArrowRight size={15} /></button></article>;
}

function DocumentCard({ document, variant, onClick }: { document: StudyDocument; variant: number; onClick: () => void }) {
  const styles = ["doc-cover sage", "doc-cover lilac-cover", "doc-cover peach-cover"];
  return <button className="document-card" onClick={onClick}><div className={styles[variant % styles.length]}><div className="cover-mark"><FileText size={21} /></div><span className="cover-label">YOUR NOTES</span><div className="cover-lines"><i /><i /><i /></div><span className="cover-leaf">✳</span></div><div className="document-info"><strong>{document.name}</strong><span>{document.lastOpenedAt ? `Opened ${relativeDate(document.lastOpenedAt)}` : `Added ${relativeDate(document.addedAt)}`}</span></div></button>;
}

function relativeDate(timestamp: number): string {
  const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function LibraryView(props: {
  documents: StudyDocument[]; allDocuments: StudyDocument[]; folders: StudyFolder[]; activeFolder: string | null;
  search: string; sortBy: string; upload: UploadStatus | null; error: string;
  onSearch: (value: string) => void; onSort: (value: string) => void; onFolder: (id: string | null) => void;
  onCreateFolder: () => void; onUpload: () => void; onSelect: (document: StudyDocument) => void;
  onRename: (document: StudyDocument) => void; onMove: (document: StudyDocument, folderId: string | null) => void;
  onTags: (document: StudyDocument) => void; onDelete: (document: StudyDocument) => void;
  onDrop: (files: FileList) => void; isDragging: boolean; setDragging: (value: boolean) => void;
}) {
  const currentFolder = props.folders.find((folder) => folder.id === props.activeFolder);
  return <>
    <PageHeading eyebrow="YOUR COLLECTION" title={currentFolder?.name ?? "My library"} description={`${props.allDocuments.length} ${props.allDocuments.length === 1 ? "document" : "documents"} to explore, whenever you're ready.`} action={<><button className="button button-outline" onClick={props.onCreateFolder}><FolderPlus size={17} /> New folder</button><button className="button button-primary" onClick={props.onUpload}><Upload size={17} /> Add PDF</button></>} />
    <div className="library-toolbar"><label className="search-box"><Search size={17} /><input value={props.search} onChange={(event) => props.onSearch(event.target.value)} placeholder="Search titles, tags, or text…" aria-label="Search your library" /><kbd>⌘ K</kbd></label><label className="sort-control"><span>Sort by</span><select value={props.sortBy} onChange={(event) => props.onSort(event.target.value)}><option value="recent">Date added</option><option value="opened">Last opened</option><option value="name">Name</option><option value="size">File size</option></select><ChevronDown size={15} /></label></div>
    <div className="folder-strip"><button className={`folder-pill ${props.activeFolder === null ? "selected" : ""}`} onClick={() => props.onFolder(null)}><Library size={15} /> All documents <span>{props.allDocuments.length}</span></button>{props.folders.map((folder) => <button key={folder.id} className={`folder-pill ${props.activeFolder === folder.id ? "selected" : ""}`} onClick={() => props.onFolder(folder.id)}><Folder size={15} /> {folder.name}<span>{props.allDocuments.filter((document) => document.folderId === folder.id).length}</span></button>)}{currentFolder?.parentId ? <button className="text-button" onClick={() => props.onFolder(currentFolder.parentId)}>Open parent folder</button> : null}</div>
    {props.error ? <div className="notice error-notice" role="alert">{props.error}</div> : null}
    {props.upload ? <div className="upload-progress"><div className="progress-top"><span><LoaderCircle size={16} className="spin" /> {props.upload.stage}: {props.upload.name}</span><strong>{props.upload.progress}%</strong></div><div className="progress-track"><span style={{ width: `${props.upload.progress}%` }} /></div></div> : null}
    {props.documents.length ? <div className={`library-list ${props.isDragging ? "drop-highlight" : ""}`} onDragOver={(event) => { event.preventDefault(); props.setDragging(true); }} onDragLeave={() => props.setDragging(false)} onDrop={(event) => { event.preventDefault(); props.setDragging(false); props.onDrop(event.dataTransfer.files); }}>{props.documents.map((document) => <LibraryRow key={document.id} document={document} folders={props.folders} onSelect={() => props.onSelect(document)} onRename={() => props.onRename(document)} onMove={(id) => props.onMove(document, id)} onTags={() => props.onTags(document)} onDelete={() => props.onDelete(document)} />)}</div> : <div className="empty-state"><div className="empty-art"><FileText size={24} /></div><h3>{props.search ? "Nothing matches just yet." : "A little space for your materials."}</h3><p>{props.search ? "Try another word, or clear your search." : "Add a PDF and turn it into something easier to explore."}</p>{!props.search ? <button className="button button-primary" onClick={props.onUpload}><Upload size={16} /> Add your first PDF</button> : null}</div>}
    <p className="storage-note"><Shield size={15} /> Your PDFs stay on this device. Nothing is uploaded.</p>
  </>;
}

function LibraryRow({ document, folders, onSelect, onRename, onMove, onTags, onDelete }: { document: StudyDocument; folders: StudyFolder[]; onSelect: () => void; onRename: () => void; onMove: (id: string | null) => void; onTags: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false);
  return <article className="library-row"><button className="row-file-icon" onClick={onSelect} aria-label={`Preview ${document.name}`}><FileText size={19} /></button><button className="row-document" onClick={onSelect}><strong>{document.name}</strong><span>{formatSize(document.size)} <i /> {document.pages.length} {document.pages.length === 1 ? "page" : "pages"} <i /> Added {relativeDate(document.addedAt)}</span></button><div className="row-tags">{document.tags.length ? document.tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>) : <button className="add-tag" onClick={onTags}>+ add tag</button>}</div><label className="move-select"><Folder size={15} /><select aria-label={`Move ${document.name} to folder`} value={document.folderId ?? ""} onChange={(event) => onMove(event.target.value || null)}><option value="">No folder</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></label><div className="row-menu-wrap"><button className="icon-button" onClick={() => setMenu(!menu)} aria-label={`More options for ${document.name}`} aria-expanded={menu}><MoreHorizontal size={20} /></button>{menu ? <div className="row-menu"><button onClick={() => { onRename(); setMenu(false); }}>Rename</button><button onClick={() => { onTags(); setMenu(false); }}>Edit tags</button><button className="danger-text" onClick={() => { onDelete(); setMenu(false); }}><Trash2 size={14} /> Delete</button></div> : null}</div></article>;
}

export function LegacyMapsView({ document, documents, maps, onSelectDocument, onOpenLibrary, onSave, onToast }: { document: StudyDocument | null; documents: StudyDocument[]; maps: StudyMap[]; onSelectDocument: (id: string) => void; onOpenLibrary: () => void; onSave: (map: StudyMap) => void; onToast: (message: string) => void }) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [layout, setLayout] = useState<"tree" | "left">("tree");
  const [flow, setFlow] = useState(false);
  const [changed, setChanged] = useState(false);
  const [flowEdits, setFlowEdits] = useState<Record<string, string>>({});
  const importInput = useRef<HTMLInputElement>(null);
  const saved = document ? maps.find((map) => map.documentId === document.id) : undefined;
  const initialNodes = useMemo(() => {
    if (!document) return [];
    if (saved?.nodes.length) return saved.nodes;
    const main = document.headings.length ? document.headings.slice(0, 8) : document.keywords.slice(0, 8);
    return [{ id: "root", label: document.name.replace(/\.pdf$/i, ""), parentId: null }, ...main.map((label, index) => ({ id: `branch-${index}`, label, parentId: "root" }))];
  }, [document, saved]);
  const [nodes, setNodes] = useState<MapNode[]>(initialNodes);
  useEffect(() => { setNodes(initialNodes); setChanged(false); setFocusId(null); }, [initialNodes]);

  if (!document) return <><PageHeading eyebrow="MAKE IT MAKE SENSE" title="Mind maps" description="A visual way to connect the ideas in your reading." /><EmptyDocs onLibrary={onOpenLibrary} /></>;

  const root = nodes.find((node) => !node.parentId);
  const branches = nodes.filter((node) => node.parentId === root?.id);
  const visibleBranches = focusId ? branches.filter((node) => node.id === focusId) : branches;
  const flowSteps = document.text.split(/(?<=[.!?])\s+/).filter((line) => /\b(first|then|next|after that|finally|step\s+\d+)\b|\b\d+[.)]/i.test(line)).slice(0, 7);
  const diagramOutline = flow && flowSteps.length ? flowSteps.map((line, index) => flowEdits[`step-${index}`] ?? line) : nodes.map((node) => `${node.parentId ? "  " : ""}${node.label}`);
  const addNode = () => {
    const label = window.prompt("Name this new idea");
    if (!label?.trim()) return;
    setNodes((current) => [...current, { id: crypto.randomUUID(), label: label.trim(), parentId: root?.id ?? null }]);
    setChanged(true);
  };
  const updateNode = (node: MapNode) => {
    const label = window.prompt("Edit this idea", node.label);
    if (!label?.trim()) return;
    setNodes((current) => current.map((item) => item.id === node.id ? { ...item, label: label.trim() } : item));
    setChanged(true);
  };
  const reorderNode = (node: MapNode, direction: -1 | 1) => {
    const indexes = branches.map((branch, index) => branch.id === node.id ? index : -1).filter((index) => index >= 0);
    if (!indexes.length) return;
    const index = indexes[0];
    const target = index + direction;
    if (target < 0 || target >= branches.length) return;
    const reordered = [...branches];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setNodes(root ? [root, ...reordered] : reordered);
    setChanged(true);
  };
  const saveMap = () => {
    if (!document) return;
    onSave({ id: saved?.id ?? crypto.randomUUID(), documentId: document.id, title: document.name, nodes });
    setChanged(false);
    onToast("Your map has been saved on this device.");
  };
  const exportMap = (format: "json" | "svg" | "png" | "pdf") => {
    const outline = { document: document.name, layout, nodes };
    if (format === "json") downloadBlob(JSON.stringify(outline, null, 2), `${document.name}-map.json`, "application/json");
    else if (format === "pdf") window.print();
    else {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${Math.max(240, nodes.length * 96)}" role="img"><rect width="100%" height="100%" fill="#f8f6ff"/><text x="40" y="46" font-family="Arial" font-size="22" font-weight="700" fill="#26223a">${xmlEscape(document.name)}</text>${nodes.map((node, index) => `<g><rect x="${node.parentId ? 340 : 40}" y="${82 + index * 75}" width="300" height="48" rx="14" fill="${node.parentId ? "#ffffff" : "#ebe4ff"}" stroke="#ded8ee"/><text x="${node.parentId ? 360 : 60}" y="${112 + index * 75}" font-family="Arial" font-size="16" fill="#26223a">${xmlEscape(node.label)}</text></g>`).join("")}</svg>`;
      if (format === "svg") downloadBlob(svg, `${document.name}-map.svg`, "image/svg+xml");
      else {
        const image = new Image();
        image.onload = () => {
          const canvas = window.document.createElement("canvas");
          canvas.width = 1000;
          canvas.height = Math.max(240, nodes.length * 96);
          canvas.getContext("2d")?.drawImage(image, 0, 0);
          canvas.toBlob((blob) => { if (blob) downloadBlob(blob, `${document.name}-map.png`, "image/png"); });
        };
        image.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      }
    }
  };

  return <>
    <PageHeading eyebrow="MAKE IT MAKE SENSE" title="Mind maps" description="One idea at a time. Make the connections your own." action={<select className="doc-picker" value={document.id} onChange={(event) => onSelectDocument(event.target.value)} aria-label="Choose a document">{documents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>} />
    <div className="workspace-toolbar"><div className="segmented-control"><button className={!flow ? "selected" : ""} onClick={() => setFlow(false)}>Mind map</button><button className={flow ? "selected" : ""} onClick={() => setFlow(true)}>Flowchart</button></div><div className="toolbar-actions"><label className="focus-toggle"><input type="checkbox" checked={Boolean(focusId)} onChange={(event) => setFocusId(event.target.checked ? branches[0]?.id ?? null : null)} /> Focus view</label><select className="layout-select" value={layout} onChange={(event) => setLayout(event.target.value as "tree" | "left")} aria-label="Map layout"><option value="tree">Tree layout</option><option value="left">Left to right</option></select></div></div>
    {focusId ? <div className="focus-banner"><Lightbulb size={16} /> Focus view shows one branch at a time. <button onClick={() => setFocusId(null)}>Show the whole map</button></div> : null}
    <section className={`map-canvas ${layout === "left" ? "left-layout" : ""}`} aria-label={`Diagram for ${document.name}`}><p className="sr-only">Text outline: {diagramOutline.join(". ")}</p>{flow ? <div className="flowchart-view">{(flowSteps.length ? flowSteps.map((label, index) => ({ id: `step-${index}`, label: flowEdits[`step-${index}`] ?? label, parentId: index ? `step-${index - 1}` : null })) : [root, ...visibleBranches].filter(Boolean) as MapNode[]).map((node, index, list) => <div className="flow-step" key={node.id}><button className={`map-node ${index ? "branch-node" : "root-node"}`} onClick={() => { const match = nodes.find((item) => item.id === node.id); if (match) updateNode(match); else { const edited = window.prompt("Edit this flow step", node.label); if (edited?.trim()) setFlowEdits((current) => ({ ...current, [node.id]: edited.trim() })); } }}>{node.label}</button>{index < list.length - 1 ? <ArrowDown className="flow-arrow" size={18} /> : null}</div>)}</div> : <div className="mindmap-view"><div className="map-root-wrap"><button className="map-node root-node" onClick={() => root && updateNode(root)}>{root?.label ?? "Your map"}</button></div><div className="map-branches">{visibleBranches.map((node, index) => <article key={node.id} className={`branch-card branch-${index % 4}`}><span className="branch-connector" aria-hidden="true" /><div className="branch-card-head"><span className="branch-number">{String(index + 1).padStart(2, "0")}</span><button className="map-node branch-node" onClick={() => updateNode(node)}>{node.label}</button></div><div className="branch-actions"><button className="icon-button" aria-label={`Move ${node.label} earlier`} onClick={() => reorderNode(node, -1)}><ArrowUp size={14} /></button><button className="icon-button" aria-label={`Move ${node.label} later`} onClick={() => reorderNode(node, 1)}><ArrowDown size={14} /></button><button className="icon-button" aria-label={`Delete ${node.label}`} onClick={() => { setNodes((current) => current.filter((item) => item.id !== node.id)); setChanged(true); }}><Trash2 size={14} /></button></div></article>)}</div></div>}</section>
    <div className="diagram-outline"><strong><ListChecks size={16} /> Accessible outline</strong><span>{diagramOutline.map((label) => label.trim()).join(" · ")}</span></div>
    <div className="map-footer"><span>{nodes.length - 1} ideas <i /> Click an idea to edit it</span><div><button className="button button-outline" onClick={addNode}><Plus size={16} /> Add idea</button><button className="button button-outline" onClick={() => importInput.current?.click()}><Upload size={15} /> Import JSON</button><input ref={importInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={async (event) => {
      const file = event.currentTarget.files?.[0];
      if (!file) return;
      try {
        const parsed: unknown = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== "object" || !("nodes" in parsed) || !Array.isArray(parsed.nodes)) throw new Error("This file is not a map export.");
        const importedNodes = parsed.nodes.filter((node): node is MapNode => Boolean(node) && typeof node === "object" && "id" in node && "label" in node && "parentId" in node && typeof node.id === "string" && typeof node.label === "string" && (typeof node.parentId === "string" || node.parentId === null));
        if (!importedNodes.length) throw new Error("This map has no valid nodes.");
        const imported = { id: crypto.randomUUID(), documentId: document.id, title: document.name, nodes: importedNodes };
        setNodes(importedNodes);
        onSave(imported);
        setChanged(false);
        onToast("Map imported and saved.");
      } catch (caught) {
        window.alert(caught instanceof Error ? caught.message : "Could not import this map.");
      }
      event.currentTarget.value = "";
    }} /><div className="export-menu"><select aria-label="Export diagram" defaultValue="" onChange={(event) => { if (event.target.value) exportMap(event.target.value as "json" | "svg" | "png" | "pdf"); event.target.value = ""; }}><option value="" disabled>Export…</option><option value="png">PNG image</option><option value="svg">SVG image</option><option value="pdf">PDF / print</option><option value="json">JSON data</option></select><Download size={15} /></div><button className="button button-primary" onClick={saveMap}><Check size={16} /> {changed ? "Save changes" : "Save map"}</button></div></div>
    <div className="map-source-note"><WandSparkles size={15} /> Created from {document.headings.length ? "headings" : "key terms"} in <strong>{document.name}</strong>. You can edit, add, remove, and rearrange any idea.</div>
  </>;
}

function EmptyDocs({ onLibrary }: { onLibrary: () => void }) {
  return <div className="empty-state"><div className="empty-art"><Map size={24} /></div><h3>Add a reading to start a map.</h3><p>Your headings and key terms will become a simple visual outline.</p><button className="button button-primary" onClick={onLibrary}>Go to your library</button></div>;
}

function VideoView({ documents, selectedDocument, onSelectDocument, settings, onSettings }: { documents: StudyDocument[]; selectedDocument: StudyDocument | null; onSelectDocument: (id: string) => void; settings: SensorySettings; onSettings: (settings: SensorySettings) => Promise<void> }) {
  const [playing, setPlaying] = useState(false);
  const [segment, setSegment] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [uploadedMedia, setUploadedMedia] = useState<string | null>(null);
  const [mediaIsAudio, setMediaIsAudio] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [duration, setDuration] = useState(9);
  const [theme, setTheme] = useState("Calm");
  const [speechNotice, setSpeechNotice] = useState("");
  const mediaRef = useRef<HTMLInputElement>(null);
  const segments = useMemo(() => {
    if (!selectedDocument) return [];
    const fromPages = selectedDocument.pages.map((page) => page.slice(0, 230)).filter(Boolean);
    return fromPages.length ? fromPages : selectedDocument.text.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 8);
  }, [selectedDocument]);
  const current = segments[Math.min(segment, Math.max(segments.length - 1, 0))] ?? "Add a document to create a visual explanation.";

  useEffect(() => {
    if (!playing || !segments.length) return;
    const timer = window.setInterval(() => setSegment((index) => {
      if (index >= segments.length - 1) { setPlaying(false); return 0; }
      return index + 1;
    }), Math.max(3000, (duration * 1000) / speed));
    return () => window.clearInterval(timer);
  }, [playing, segments.length, duration, speed]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.code === "Space") { event.preventDefault(); setPlaying((value) => !value); }
      if (event.key === "ArrowRight") setSegment((value) => Math.min(value + 1, segments.length - 1));
      if (event.key === "ArrowLeft") setSegment((value) => Math.max(0, value - 1));
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [segments.length]);

  const startSpeech = () => {
    const Recognition = (window as unknown as { SpeechRecognition?: new () => { lang: string; continuous: boolean; onresult: ((event: { results: { length: number; [key: number]: { [key: number]: { transcript: string } } } }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void } }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; continuous: boolean; onresult: ((event: { results: { length: number; [key: number]: { [key: number]: { transcript: string } } } }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void } }).webkitSpeechRecognition;
    if (!Recognition) { setSpeechNotice("Live speech-to-text is not supported in this browser. You can still add a transcript below."); return; }
    const recognition = new Recognition();
    recognition.lang = navigator.language;
    recognition.continuous = true;
    recognition.onresult = (event) => setTranscript((value) => `${value} ${event.results[event.results.length - 1][0].transcript}`.trim());
    recognition.onerror = () => setSpeechNotice("Microphone access or speech recognition is unavailable. Try typing a transcript instead.");
    recognition.onend = () => setSpeechNotice("Transcription paused.");
    setSpeechNotice("Listening now. Your browser may process voice data according to its own speech-service policy.");
    recognition.start();
    window.setTimeout(() => recognition.stop(), 60000);
  };

  return <>
    <PageHeading eyebrow="LEARN BY SEEING & HEARING" title="Study video" description="Turn your reading into a calm, captioned walkthrough." action={documents.length ? <select className="doc-picker" value={selectedDocument?.id ?? ""} onChange={(event) => onSelectDocument(event.target.value)} aria-label="Choose a document">{documents.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}</select> : undefined} />
    <div className="video-workspace"><section className={`video-stage theme-${theme.toLowerCase().replace(/\s/g, "-")}`}><div className="stage-topline"><span><span className="live-dot" /> YOUR WALKTHROUGH</span><span>SEGMENT {segments.length ? segment + 1 : 0} / {segments.length}</span></div>{uploadedMedia ? mediaIsAudio ? <audio src={uploadedMedia} controls className="uploaded-media" aria-label="Uploaded lecture audio" /> : <video src={uploadedMedia} controls className="uploaded-media" aria-label="Uploaded lecture video" /> : <div className={`animated-concept ${playing && !settings.reduced ? "is-playing" : ""}`}><div className="concept-orbit orbit-a" /><div className="concept-orbit orbit-b" /><div className="concept-center"><Sparkles size={29} /></div><div className="concept-pill pill-a">{selectedDocument?.keywords[segment % (selectedDocument.keywords.length || 1)] ?? "Start here"}</div><div className="concept-pill pill-b">{selectedDocument?.keywords[(segment + 1) % (selectedDocument.keywords.length || 1)] ?? "One idea"}</div><div className="concept-pill pill-c">{selectedDocument?.keywords[(segment + 2) % (selectedDocument.keywords.length || 1)] ?? "At a time"}</div></div>}{settings.captions && <div className={`caption-box caption-${settings.captionSize} contrast-${settings.captionContrast}`} aria-live="polite">{current}</div>}</section>
      <div className="video-controls"><div className="timeline-row"><span>{segments.length ? `Part ${segment + 1}` : "Ready when you are"}</span><input aria-label="Walkthrough progress" type="range" min="0" max={Math.max(segments.length - 1, 0)} value={segment} onChange={(event) => setSegment(Number(event.target.value))} /><span>{segments.length} parts</span></div>      <div className="control-row"><div className="transport"><button className="icon-button control-button" aria-label="Previous segment" onClick={() => setSegment((value) => Math.max(0, value - 1))}><ChevronLeft size={20} /></button><button className="play-control" aria-label={playing ? "Pause walkthrough" : "Play walkthrough"} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button><button className="icon-button control-button" aria-label="Next segment" onClick={() => setSegment((value) => Math.min(value + 1, segments.length - 1))}><ChevronRight size={20} /></button></div><label className="speed-control">Speed <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><label className="speed-control">Pace <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}><option value="14">Slow</option><option value="9">Medium</option><option value="5">Quick</option></select></label><button className="captions-toggle" onClick={() => void onSettings({ ...settings, captions: !settings.captions })}><span className={`toggle ${settings.captions ? "on" : ""}`} /> Captions</button></div></div></div>
    <div className="video-lower"><section className="panel-card"><div className="panel-heading"><div><div className="eyebrow">YOUR TRANSCRIPT</div><h2>Follow along, your way.</h2></div><button className="text-button" onClick={startSpeech}><Mic size={15} /> Speak a transcript</button></div>{speechNotice ? <p className="small-note" role="status">{speechNotice}</p> : null}<textarea className="transcript-input" value={transcript || segments.join("\n\n")} onChange={(event) => setTranscript(event.target.value)} placeholder="Speak a transcript or add your own notes here…" aria-label="Transcript text" />{uploadedMedia ? <button className="text-button" onClick={() => { URL.revokeObjectURL(uploadedMedia); setUploadedMedia(null); }}>Remove uploaded media</button> : null}</section>
      <section className="panel-card customization"><div className="eyebrow">MAKE IT FEEL RIGHT</div><h2>Adjust your space</h2><label className="setting-inline"><span>Visual style</span><select value={theme} onChange={(event) => setTheme(event.target.value)}><option>Calm</option><option>Bright</option><option>High Contrast</option><option>Minimal</option></select></label><label className="setting-inline"><span>Caption size</span><select value={settings.captionSize} onChange={(event) => void onSettings({ ...settings, captionSize: event.target.value as SensorySettings["captionSize"] })}><option value="medium">Comfortable</option><option value="large">Large</option><option value="xlarge">Extra large</option></select></label><label className="setting-inline"><span>Caption contrast</span><select value={settings.captionContrast} onChange={(event) => void onSettings({ ...settings, captionContrast: event.target.value as SensorySettings["captionContrast"] })}><option value="dark">Dark background</option><option value="light">Light background</option><option value="high">High contrast</option></select></label><button className="upload-media-button" onClick={() => mediaRef.current?.click()}><FileAudio size={17} /> Add a lecture recording <Plus size={15} /></button><p className="small-note">Upload plays locally. For transcription, use “Speak a transcript” or type in the transcript panel.</p><input ref={mediaRef} className="visually-hidden" type="file" accept="audio/*,video/*" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) { if (uploadedMedia) URL.revokeObjectURL(uploadedMedia); setMediaIsAudio(file.type.startsWith("audio/")); setUploadedMedia(URL.createObjectURL(file)); } event.currentTarget.value = ""; }} /></section></div>
    <div className="gesture-row"><div><strong><Zap size={16} /> Optional gesture controls</strong><p>Swipe to move, open palm to pause, pinch to play/pause, thumbs up for next. Your camera stays on this device.</p></div><GestureControls onGesture={(gesture) => { if (gesture === "next") setSegment((value) => Math.min(value + 1, segments.length - 1)); if (gesture === "previous") setSegment((value) => Math.max(value - 1, 0)); if (gesture === "pause") setPlaying(false); if (gesture === "select") setPlaying((value) => !value); }} /></div>
    <div className="keyboard-hint"><span><kbd>Space</kbd> play / pause</span><span><kbd>←</kbd> previous</span><span><kbd>→</kbd> next segment</span><span>Audio recording transcription may require a configured browser speech service.</span></div>
  </>;
}

function QuizView({ documents, selectedDocument, onSelectDocument, progress, onSaveProgress, settings, onHaptic }: { documents: StudyDocument[]; selectedDocument: StudyDocument | null; onSelectDocument: (id: string) => void; progress: QuizProgress[]; onSaveProgress: (progress: QuizProgress) => void; settings: SensorySettings; onHaptic: (pattern: number | number[]) => void }) {
  const questions = useMemo(() => selectedDocument ? makeQuestions(selectedDocument) : [], [selectedDocument]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [voice, setVoice] = useState("");
  useEffect(() => { setIndex(0); setAnswer(""); setScore(0); setStarted(false); setFeedback(""); }, [selectedDocument?.id]);

  const current = questions[index];
  const submit = () => {
    if (!current || !answer || feedback) return;
    const correct = answer.toLowerCase() === current.answer.toLowerCase();
    setFeedback(correct ? `That’s right. “${current.answer}” is in the source text.` : `That’s okay. The answer is “${current.answer}”.`);
    if (correct) { setScore((value) => value + 1); if (settings.haptics) onHaptic([40, 35, 40]); }
    else if (settings.haptics) onHaptic([130]);
  };
  const next = () => {
    const correct = answer.toLowerCase() === current?.answer.toLowerCase();
    const nextScore = score;
    if (index === questions.length - 1) {
      const record: QuizProgress = { id: `${selectedDocument?.id ?? "none"}-${Date.now()}`, documentId: selectedDocument?.id ?? "", topic: selectedDocument?.name ?? "Quick quiz", correct: nextScore, total: questions.length, updatedAt: Date.now() };
      onSaveProgress(record);
      setStarted(false);
      setIndex(questions.length);
      setFeedback(`You finished with ${nextScore} out of ${questions.length}. Nice work showing up.`);
      if (settings.haptics) onHaptic([45, 50, 45, 50, 110]);
      return;
    }
    setIndex((value) => value + 1);
    setAnswer("");
    setFeedback("");
    setShowHint(false);
    void correct;
  };
  const speak = () => {
    if (!("speechSynthesis" in window)) { setVoice("Read-aloud is not supported in this browser."); return; }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(current?.question ?? "Choose a document to begin."));
    setVoice("Reading the question aloud.");
  };
  const past = progress.filter((item) => item.documentId === selectedDocument?.id);

  return <>
    <PageHeading eyebrow="A LITTLE PRACTICE" title="Quick quiz" description="No pressure, no grades. Just a chance to see what stuck." action={documents.length ? <select className="doc-picker" value={selectedDocument?.id ?? ""} onChange={(event) => onSelectDocument(event.target.value)} aria-label="Choose a document">{documents.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}</select> : undefined} />
    {!selectedDocument ? <div className="empty-state"><div className="empty-art"><ListChecks size={24} /></div><h3>Choose a reading to get started.</h3><p>We’ll create a few short questions from the key ideas.</p></div> : !questions.length ? <div className="empty-state"><div className="empty-art"><CircleHelp size={24} /></div><h3>There isn’t enough text for a quiz yet.</h3><p>Try a text-based PDF, or use OCR with a scanned document.</p></div> : <div className="quiz-layout"><section className="quiz-card"><div className="quiz-progress-head"><span className="quiz-label"><Sparkles size={15} /> A QUICK CHECK-IN</span><span>QUESTION {Math.min(index + 1, questions.length)} OF {questions.length}</span></div><div className="quiz-progress-track"><span style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>{!started && !feedback ? <div className="quiz-start"><div className="quiz-illustration"><Lightbulb size={27} /></div><div className="eyebrow">A FEW QUESTIONS, NOTHING MORE</div><h2>Ready for a little<br />knowledge check?</h2><p>We made {questions.length} short questions from <strong>{selectedDocument.name}</strong>. Skip any that don’t feel right.</p><button className="button button-primary" onClick={() => setStarted(true)}>Let’s try it <ArrowRight size={16} /></button><div className="quiz-start-foot"><span>One question at a time</span><span>No timer</span><span>Your pace</span></div></div> : feedback && !started && !current ? <div className="quiz-end"><CheckCircle2 size={37} /><h2>That was enough for today.</h2><p>{feedback}</p><button className="button button-primary" onClick={() => { setIndex(0); setScore(0); setFeedback(""); setStarted(true); }}>Try again</button></div> : <><div className="question-count">QUESTION {index + 1} <span>·</span> {questions.length} total</div><h2 className="quiz-question">{current?.question}</h2><button className="read-aloud" onClick={speak}><Volume2 size={16} /> Read question aloud</button>{voice ? <span className="sr-only" aria-live="polite">{voice}</span> : null}<div className="answer-list" role="group" aria-label="Answer choices">{current?.options.map((option, optionIndex) => <button key={option} className={`answer-option ${answer === option ? "chosen" : ""} ${feedback && option === current.answer ? "correct-answer" : ""}`} onClick={() => setAnswer(option)}><span className="option-key">{String.fromCharCode(65 + optionIndex)}</span>{option}<span className="option-check">{answer === option ? <Check size={16} /> : null}</span></button>)}</div>{feedback ? <div className={`quiz-feedback ${answer.toLowerCase() === current?.answer.toLowerCase() ? "good" : "gentle"}`} role="status"><Lightbulb size={17} /><div>{feedback}<small>From: “{current?.source}”</small></div></div> : showHint ? <div className="hint-box" role="status"><Lightbulb size={16} /> Look for a word that appears in the source sentence.</div> : null}<div className="quiz-actions">{!feedback ? <><button className="text-button" onClick={() => setShowHint(true)}><Lightbulb size={15} /> Hint</button><button className="text-button" onClick={next}>Skip <SkipForward size={15} /></button><button className="button button-primary" disabled={!answer} onClick={submit}>Check answer <ArrowRight size={15} /></button></> : <><span className="score-pill"><CheckCircle2 size={15} /> {score} correct so far</span><button className="button button-primary" onClick={next}>{index === questions.length - 1 ? "Finish" : "Next question"} <ArrowRight size={15} /></button></>}</div></>}</section><aside className="quiz-side"><div className="quiz-side-card"><div className="side-icon"><Zap size={17} /></div><h3>Your practice, your way.</h3><p>Try one question, skip one, or stop when you’re ready. It all counts.</p><span><Check size={14} /> {questions.length} short questions</span><span><Check size={14} /> No time limit</span></div><div className="quiz-side-card progress-card"><div className="eyebrow">YOUR PRACTICE</div><h3>{past.length ? `${past.length} ${past.length === 1 ? "check-in" : "check-ins"}` : "Your first try"}</h3><p>{past.length ? `Best score: ${Math.max(...past.map((item) => item.correct))} / ${Math.max(...past.map((item) => item.total))}` : "Your progress stays on this device."}</p></div><VoiceAnswer onAnswer={(value) => setAnswer(value)} onNotice={setVoice} /></aside></div>}
  </>;
}

function VoiceAnswer({ onAnswer, onNotice }: { onAnswer: (value: string) => void; onNotice: (value: string) => void }) {
  const [listening, setListening] = useState(false);
  const start = () => {
    const api = window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: ((event: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: ((event: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void } };
    const Recognition = api.SpeechRecognition ?? api.webkitSpeechRecognition;
    if (!Recognition) { onNotice("Voice answers aren’t supported in this browser. You can tap an answer instead."); return; }
    const recognition = new Recognition();
    recognition.lang = navigator.language;
    recognition.onresult = (event) => onAnswer(event.results[0][0].transcript.trim());
    recognition.onerror = () => { setListening(false); onNotice("Microphone or voice recognition unavailable. Tap an answer to continue."); };
    recognition.onend = () => setListening(false);
    setListening(true);
    onNotice("Listening for your answer.");
    recognition.start();
    window.setTimeout(() => setListening(false), 12000);
  };
  return <div className="voice-answer"><button className="button button-outline" onClick={start} disabled={listening}><Mic size={16} /> {listening ? "Listening…" : "Answer with voice"}</button></div>;
}

function PlanView({ tasks, documents, onTasks, onToast }: { tasks: StudyTask[]; documents: StudyDocument[]; onTasks: (tasks: StudyTask[]) => void; onToast: (message: string) => void }) {
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(15);
  const [energy, setEnergy] = useState<StudyTask["energy"]>("Medium");
  const [documentId, setDocumentId] = useState("");
  const [lowMode, setLowMode] = useState(false);
  const ordered = [...tasks].sort((a, b) => Number(a.done) - Number(b.done));
  const addTask = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    onTasks([...tasks, { id: crypto.randomUUID(), title: title.trim(), minutes, energy, done: false, ...(documentId ? { documentId } : {}) }]);
    setTitle("");
    onToast("A small step was added to your plan.");
  };
  const toggleTask = (task: StudyTask) => onTasks(tasks.map((item) => item.id === task.id ? { ...item, done: !item.done } : item));
  const runningLow = () => {
    const next: StudyTask[] = [];
    for (const task of tasks.filter((item) => !item.done)) {
      const chunks = Math.ceil(task.minutes / 10);
      for (let index = 0; index < chunks; index += 1) next.push({ ...task, id: crypto.randomUUID(), title: chunks > 1 ? `${task.title} · tiny step ${index + 1}` : task.title, minutes: Math.min(10, task.minutes - index * 10), energy: "Low" });
    }
    onTasks([...tasks.filter((task) => task.done), ...next]);
    setLowMode(true);
    onToast("Your remaining plan is now in smaller, gentler steps.");
  };
  const remainingMinutes = tasks.filter((task) => !task.done).reduce((sum, task) => sum + task.minutes, 0);
  return <>
    <PageHeading eyebrow="FLEXIBLE, NOT FIXED" title="A plan that moves with you." description="Shape the day around your energy, not the other way around." action={<span className="energy-chip"><span /> Energy-aware planning</span>} />
    <div className="plan-summary"><div className="plan-summary-icon"><Clock3 size={20} /></div><div><strong>{remainingMinutes ? `${remainingMinutes} minutes of focus time` : "There’s room for what matters."}</strong><p>{tasks.filter((task) => !task.done).length ? "Short blocks, with breaks built in. You can change anything." : "Add one small thing you’d like to work on."}</p></div><div className="break-pill"><span>☕</span> Rest counts, too</div></div>
    <div className="plan-grid"><section className="plan-main"><div className="section-title-row compact"><div><div className="eyebrow">YOUR GENTLE PLAN</div><h2>Today, one step at a time</h2></div><span className="date-chip">Today</span></div>
      {ordered.length ? <div className="timeline">{ordered.map((task, index) => <div className={`timeline-item ${task.done ? "is-done" : ""}`} key={task.id}><div className={`timeline-marker ${task.energy.toLowerCase()}`}>{task.done ? <Check size={14} /> : index % 2 ? <CoffeeIcon /> : <span>{index + 1}</span>}</div><div className="timeline-content"><div className="timeline-meta"><span>{task.done ? "Done, nicely done" : `STEP ${index + 1}`}</span><span>{task.minutes} min <i /> {task.energy.toLowerCase()} energy</span></div><button className="task-title" onClick={() => toggleTask(task)}>{task.title}</button><div className="task-subtitle">{task.documentId ? `Linked to ${documents.find((doc) => doc.id === task.documentId)?.name ?? "a document"}` : "A little focus, then a breather"}</div>{index < ordered.length - 1 && !task.done ? <div className="break-note">☕ &nbsp; Take a 5-minute stretch break</div> : null}</div><button className={`task-check ${task.done ? "checked" : ""}`} aria-label={`${task.done ? "Mark incomplete" : "Complete"} ${task.title}`} onClick={() => toggleTask(task)}>{task.done ? <Check size={16} /> : null}</button></div>)}</div> : <div className="empty-plan"><div className="empty-art"><Heart size={23} /></div><h3>Start with one small thing.</h3><p>This isn’t a test of productivity. Just a little support for your day.</p></div>}
      <form className="add-task-form" onSubmit={addTask}><div className="eyebrow">ADD A SMALL STEP</div><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What would you like to work on?" aria-label="Task name" /><div className="task-form-row"><label>Time<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="25">25 minutes</option></select></label><label>Energy<select value={energy} onChange={(event) => setEnergy(event.target.value as StudyTask["energy"])}><option>Low</option><option>Medium</option><option>High</option></select></label>{documents.length ? <label>Connect to<select value={documentId} onChange={(event) => setDocumentId(event.target.value)}><option value="">No document</option>{documents.map((doc) => <option value={doc.id} key={doc.id}>{doc.name}</option>)}</select></label> : null}<button className="button button-primary" type="submit"><Plus size={16} /> Add step</button></div></form></section>
      <aside className="plan-aside"><div className="low-energy-card"><div className="low-energy-icon"><Heart size={19} /></div><div className="eyebrow">IT’S OKAY TO ADJUST</div><h3>Running a little low?</h3><p>We can make the rest of your plan smaller. No guilt, just a softer landing.</p><button className="button button-outline" onClick={runningLow} disabled={!tasks.some((task) => !task.done)}><Sparkles size={16} /> Make things smaller</button>{lowMode ? <span className="success-note"><Check size={14} /> Your plan has been softened.</span> : null}</div><div className="energy-key"><div className="eyebrow">ENERGY IS PERSONAL</div><p><span className="energy-dot low" /> Low energy</p><p><span className="energy-dot medium" /> Medium energy</p><p><span className="energy-dot high" /> High energy</p></div></aside></div>
  </>;
}

function CoffeeIcon() { return <span aria-hidden="true">☕</span>; }

function SettingsView({ settings, onChange, onExport, onDeleteAll, onReplay }: { settings: SensorySettings; onChange: (settings: SensorySettings) => void; onExport: () => void; onDeleteAll: () => void; onReplay: () => void }) {
  const supportsVibration = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  const patch = (value: Partial<SensorySettings>) => onChange({ ...settings, ...value });
  const preset = (name: "Quiet" | "Balanced" | "Full") => {
    if (name === "Quiet") patch({ reduced: true, sound: false, haptics: false, captions: true, highContrast: false });
    if (name === "Balanced") patch({ reduced: false, sound: false, haptics: true, captions: true, highContrast: false });
    if (name === "Full") patch({ reduced: false, sound: true, haptics: true, captions: true, highContrast: false });
  };
  return <>
    <PageHeading eyebrow="MAKE IT YOURS" title="Settings" description="A few small adjustments can make this space feel more comfortable." />
    <div className="settings-layout"><div className="settings-main">
      <section className="settings-card"><div className="settings-card-head"><div className="setting-icon lavender"><Heart size={19} /></div><div><h2>Your sensory preset</h2><p>Start with a setting that feels right. Change anything, anytime.</p></div></div><div className="preset-row">{(["Quiet", "Balanced", "Full"] as const).map((name) => <button key={name} className={`preset-card ${((name === "Quiet" && settings.reduced) || (name === "Balanced" && !settings.reduced && !settings.sound) || (name === "Full" && settings.sound)) ? "preset-selected" : ""}`} onClick={() => preset(name)}><span className={`preset-glyph ${name.toLowerCase()}`}>{name === "Quiet" ? <VolumeX size={17} /> : name === "Balanced" ? <AudioLines size={17} /> : <Volume2 size={17} />}</span><strong>{name}</strong><small>{name === "Quiet" ? "Less motion and sound" : name === "Balanced" ? "A gentle starting point" : "More sensory feedback"}</small></button>)}</div><label className="setting-row"><div><strong>Reduced-sensory mode</strong><p>Turn down non-essential motion, sound, and haptics.</p></div><Toggle checked={settings.reduced} onChange={(checked) => patch({ reduced: checked, sound: checked ? false : settings.sound, haptics: checked ? false : settings.haptics })} label="Reduced-sensory mode" /></label></section>
      <section className="settings-card"><div className="settings-card-head"><div className="setting-icon peach"><BookOpen size={19} /></div><div><h2>Reading comfort</h2><p>Choose the size, spacing, and style that work for you.</p></div></div><label className="setting-row"><div><strong>Font style</strong><p>A familiar sans-serif option with roomier reading settings.</p></div><select className="setting-select" value={settings.font} onChange={(event) => patch({ font: event.target.value as SensorySettings["font"] })}><option value="system">System default</option><option value="dyslexia">Arial sans-serif</option></select></label><label className="setting-row"><div><strong>Text size</strong><p>{settings.textSize}px</p></div><input className="setting-range" type="range" min="14" max="22" value={settings.textSize} onChange={(event) => patch({ textSize: Number(event.target.value) })} aria-label="Text size" /></label><label className="setting-row"><div><strong>Line spacing</strong><p>{settings.lineSpacing.toFixed(2)}×</p></div><input className="setting-range" type="range" min="1.3" max="2" step="0.05" value={settings.lineSpacing} onChange={(event) => patch({ lineSpacing: Number(event.target.value) })} aria-label="Line spacing" /></label><label className="setting-row"><div><strong>Text width</strong><p>Choose a comfortable reading line length.</p></div><select className="setting-select" value={settings.textWidth} onChange={(event) => patch({ textWidth: event.target.value as SensorySettings["textWidth"] })}><option value="narrow">Narrow</option><option value="comfortable">Comfortable</option><option value="wide">Wide</option></select></label><label className="setting-row"><div><strong>High contrast</strong><p>Increase contrast for text and controls.</p></div><Toggle checked={settings.highContrast} onChange={(checked) => patch({ highContrast: checked })} label="High contrast" /></label></section>
      <section className="settings-card"><div className="settings-card-head"><div className="setting-icon mint"><Headphones size={19} /></div><div><h2>Sensory channels</h2><p>Every extra is optional. Your controls always come first.</p></div></div><label className="setting-row"><div><strong>Captions</strong><p>Show text alongside audio and video.</p></div><Toggle checked={settings.captions} onChange={(checked) => patch({ captions: checked })} label="Captions" /></label><label className="setting-row"><div><strong>Caption size</strong><p>Use a more comfortable caption size.</p></div><select className="setting-select" value={settings.captionSize} onChange={(event) => patch({ captionSize: event.target.value as SensorySettings["captionSize"] })}><option value="medium">Comfortable</option><option value="large">Large</option><option value="xlarge">Extra large</option></select></label><label className="setting-row"><div><strong>Caption contrast</strong><p>Choose a caption background.</p></div><select className="setting-select" value={settings.captionContrast} onChange={(event) => patch({ captionContrast: event.target.value as SensorySettings["captionContrast"] })}><option value="dark">Dark</option><option value="light">Light</option><option value="high">High contrast</option></select></label><label className="setting-row"><div><strong>Ambient sound</strong><p>Soundscapes are off by default. Choose to play them yourself.</p></div><Toggle checked={settings.sound && !settings.reduced} onChange={(checked) => patch({ sound: checked, reduced: checked ? false : settings.reduced })} label="Ambient sound" /></label><AmbientAudio enabled={settings.sound && !settings.reduced} />{supportsVibration ? <label className="setting-row"><div><strong>Haptic feedback</strong><p>Short vibration cues. Never the only way information is conveyed.</p></div><Toggle checked={settings.haptics && !settings.reduced} onChange={(checked) => patch({ haptics: checked, reduced: checked ? false : settings.reduced })} label="Haptic feedback" /></label> : null}<p className="settings-note"><Shield size={15} /> Your browser’s reduced-motion preference is respected automatically. Gestures and microphone access are requested only when you choose to use those features.</p></section>
      <section className="settings-card privacy-card"><div className="settings-card-head"><div className="setting-icon lilac-bg"><Shield size={19} /></div><div><h2>Your data stays yours.</h2><p>Documents and study data are stored on this device in your browser’s IndexedDB. There is no account or cloud upload in this version. Optional OCR runs in your browser; live speech recognition may use your browser’s speech provider.</p></div></div><div className="privacy-actions"><button className="button button-outline" onClick={onExport}><Download size={16} /> Export all data</button><button className="button button-outline" onClick={onReplay}><CircleHelp size={16} /> Replay onboarding</button><button className="button button-danger" onClick={onDeleteAll}><Trash2 size={15} /> Delete all data</button></div><details className="privacy-policy"><summary>Privacy & third-party services</summary><p>PDF text extraction and OCR are initiated by you and run locally in your browser. The optional OCR library and the on-device gesture model are downloaded from their public CDNs when you enable those features. Live speech recognition uses your browser’s speech implementation and may send audio to the browser provider; it is off until you start it. Original PDFs are never sent to an AI service by this application. Use a trusted device, and delete your data before sharing it.</p></details></section>
    </div><aside className="settings-aside"><div className="settings-aside-art"><div className="settings-aside-star"><Sparkles size={23} /></div><div className="eyebrow">A NOTE TO YOURSELF</div><h3>You get to choose<br />how you learn.</h3><p>There is no one right way. These settings are here to make the space feel a little more like yours.</p><div className="aside-signature">You’ve got this <Heart size={14} /></div></div><div className="settings-version"><span>ClarioSpace Study Companion</span><span>Local-first · No account required</span></div></aside></div>
  </>;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button className={`toggle ${checked ? "on" : ""}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>;
}

function AmbientAudio({ enabled }: { enabled: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [track, setTrack] = useState<"Rain" | "Brown noise" | "Lo-fi">("Rain");
  const [master, setMaster] = useState(0.35);
  const [trackVolumes, setTrackVolumes] = useState({ Rain: 0.45, "Brown noise": 0.5, "Lo-fi": 0.25 });
  const [notice, setNotice] = useState("");

  useEffect(() => { if (!enabled) setPlaying(false); }, [enabled]);

  useEffect(() => {
    if (!playing || !enabled) return;
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) {
      setPlaying(false);
      setNotice("Background audio is not supported in this browser.");
      return;
    }

    const context = new AudioContextClass();
    const source = context.createBufferSource();
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const channel = buffer.getChannelData(0);
    let brown = 0;
    for (let index = 0; index < channel.length; index += 1) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      channel[index] = (track === "Brown noise" ? brown * 3.5 : white * 0.35);
    }
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = track === "Rain" ? "highpass" : track === "Lo-fi" ? "bandpass" : "lowpass";
    filter.frequency.value = track === "Rain" ? 550 : track === "Lo-fi" ? 420 : 260;
    const gain = context.createGain();
    gain.gain.value = master * trackVolumes[track];
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    void context.resume();
    source.start();
    return () => {
      source.stop();
      void context.close();
    };
  }, [enabled, playing, track, master, trackVolumes]);

  return <div className="ambient-panel"><div className="ambient-controls"><label>Soundscape<select value={track} onChange={(event) => setTrack(event.target.value as typeof track)} disabled={!enabled}><option>Rain</option><option>Brown noise</option><option>Lo-fi</option></select></label><button className="button button-outline" disabled={!enabled} onClick={() => { setPlaying((value) => !value); setNotice(""); }}>{playing ? <><VolumeX size={15} /> Stop sound</> : <><Volume2 size={15} /> Play sound</>}</button></div><label className="volume-range">Master volume<input type="range" min="0" max="1" step="0.05" value={master} onChange={(event) => setMaster(Number(event.target.value))} aria-label="Master volume" /></label><label className="volume-range">This sound’s volume<input type="range" min="0" max="1" step="0.05" value={trackVolumes[track]} onChange={(event) => setTrackVolumes((values) => ({ ...values, [track]: Number(event.target.value) }))} aria-label={`${track} volume`} /></label>{!enabled ? <p className="small-note">Turn on ambient sound above to enable these controls.</p> : null}{notice ? <p className="small-note" role="status">{notice}</p> : null}</div>;
}

function PreviewModal({ document, folders, onClose, onOpenMap, onOcr }: { document: StudyDocument; folders: StudyFolder[]; onClose: () => void; onOpenMap: () => void; onOcr: (document: StudyDocument) => void }) {
  const [tab, setTab] = useState<"preview" | "text">("preview");
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(document.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [document.blob]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="preview-modal" role="dialog" aria-modal="true" aria-labelledby="preview-title"><div className="modal-head"><div><div className="eyebrow">DOCUMENT PREVIEW</div><h2 id="preview-title">{document.name}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close preview"><X size={20} /></button></div><div className="preview-tabs"><button className={tab === "preview" ? "selected" : ""} onClick={() => setTab("preview")}><FileText size={15} /> PDF preview</button><button className={tab === "text" ? "selected" : ""} onClick={() => setTab("text")}><BookOpen size={15} /> Extracted text</button></div>{tab === "preview" ? <iframe className="pdf-preview" src={url} title={`PDF preview of ${document.name}`} /> : <div className="extracted-preview"><p>{document.text || "No selectable text was found in this file. You can try optional OCR."}</p>{document.text ? <button className="button button-outline" onClick={() => { if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(document.text)); }}> <Volume2 size={15} /> Read text aloud</button> : <button className="button button-outline" onClick={() => onOcr(document)}><WandSparkles size={15} /> Run optional OCR</button>}</div>}<div className="preview-bottom"><div><span>{document.pages.length} pages</span><i />{formatSize(document.size)}{document.folderId ? <><i />{folders.find((folder) => folder.id === document.folderId)?.name}</> : null}</div><button className="button button-primary" onClick={onOpenMap}><Map size={16} /> Explore as a map</button></div></section></div>;
}

function Onboarding({ onClose, onPreset }: { onClose: () => void; onPreset: (settings: SensorySettings) => void }) {
  const [step, setStep] = useState(0);
  const [practice, setPractice] = useState("");
  const steps = [
    { eyebrow: "A GENTLER WAY TO STUDY", title: "Welcome to your space.", body: "Turn PDFs into visual maps, little quizzes, and a plan that respects your energy. Go at your pace — there’s no wrong way to use this.", icon: <Sparkles size={24} /> },
    { eyebrow: "YOUR SETTINGS, YOUR WAY", title: "Choose how it feels.", body: "Pick a starting point for sound, movement, captions, and feedback. You can change every setting later.", icon: <AudioLines size={24} /> },
    { eyebrow: "YOU’RE IN CONTROL", title: "Your data stays close.", body: "Your PDFs stay on this device. Camera and microphone access are only requested if you choose those features. On-device OCR and optional gesture model files are downloaded only when you turn them on.", icon: <Shield size={24} /> },
    { eyebrow: "OPTIONAL, NEVER REQUIRED", title: "Try a hands-free gesture.", body: "Swipe to move, show an open palm to pause, pinch to play/pause, or give a thumbs up for next. Camera access is optional and used only on this device. Buttons and keyboard controls always work as alternatives.", icon: <Zap size={24} /> },
  ];
  return <div className="modal-backdrop onboarding-backdrop"><section className="onboarding-card" role="dialog" aria-modal="true" aria-labelledby="onboard-title"><div className="onboard-top"><span className="brand-mark"><Sparkles size={19} /></span><button className="text-button" onClick={onClose}>Skip for now <X size={15} /></button></div><div className="onboard-illustration">{steps[step].icon}</div><div className="eyebrow">{steps[step].eyebrow}</div><h2 id="onboard-title">{steps[step].title}</h2><p>{steps[step].body}</p>{step === 1 ? <div className="onboard-presets">{(["Quiet", "Balanced", "Full"] as const).map((name) => <button key={name} className="preset-card" onClick={() => onPreset(name === "Quiet" ? { ...defaultSettings, reduced: true, sound: false, haptics: false } : name === "Balanced" ? { ...defaultSettings, sound: false } : { ...defaultSettings, sound: true })}><strong>{name}</strong><small>{name === "Quiet" ? "Less stimulation" : name === "Balanced" ? "A calm start" : "More sensory options"}</small></button>)}</div> : null}{step === 3 ? <div className="onboard-practice"><GestureControls onGesture={(gesture) => setPractice(`Practice detected: ${gesture}. You can always use the buttons instead.`)} /><div className="practice-buttons"><button className="icon-button" aria-label="Practice previous segment" onClick={() => setPractice("Previous segment button works without a camera.")}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Practice play and pause" onClick={() => setPractice("Play and pause buttons work without a camera.")}><Play size={16} /></button><button className="icon-button" aria-label="Practice next segment" onClick={() => setPractice("Next segment button works without a camera.")}><ChevronRight size={18} /></button><span>or use ← · Space · →</span></div>{practice ? <p role="status">{practice}</p> : null}</div> : null}<div className="onboard-footer"><div className="onboard-dots">{steps.map((_, index) => <span key={index} className={index === step ? "active" : ""} />)}</div><button className="button button-primary" onClick={() => step === steps.length - 1 ? onClose() : setStep(step + 1)}>{step === steps.length - 1 ? "Let’s begin" : "Continue"} <ArrowRight size={16} /></button></div></section></div>;
}

function downloadBlob(content: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function xmlEscape(value: string) {
  return value.replace(/[<>&"']/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[character] ?? character);
}
