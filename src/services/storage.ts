import type { QuizProgress, SensorySettings, StudyDocument, StudyFolder, StudyMap, StudyTask } from "../types";

const DATABASE = "mindful-study-companion";
const VERSION = 3;
const DEFAULT_SETTINGS: SensorySettings = {
  reduced: false,
  highContrast: false,
  font: "system",
  textSize: 16,
  lineSpacing: 1.65,
  textWidth: "comfortable",
  captions: true,
  captionSize: "medium",
  captionContrast: "dark",
  haptics: true,
  sound: false,
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("documents")) database.createObjectStore("documents", { keyPath: "id" });
      if (!database.objectStoreNames.contains("tasks")) database.createObjectStore("tasks", { keyPath: "id" });
      if (!database.objectStoreNames.contains("settings")) database.createObjectStore("settings", { keyPath: "key" });
      if (!database.objectStoreNames.contains("folders")) database.createObjectStore("folders", { keyPath: "id" });
      if (!database.objectStoreNames.contains("progress")) database.createObjectStore("progress", { keyPath: "id" });
      if (!database.objectStoreNames.contains("maps")) database.createObjectStore("maps", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local study storage."));
  });
}

async function request<T>(storeName: string, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    const result = operation(transaction.objectStore(storeName));
    result.onsuccess = () => resolve(result.result);
    result.onerror = () => reject(result.error ?? new Error("Could not access local study storage."));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save local study data."));
  });
}

export const storage = {
  async documents(): Promise<StudyDocument[]> {
    return (await request<StudyDocument[]>("documents", (store) => store.getAll())) ?? [];
  },
  saveDocument(document: StudyDocument): Promise<IDBValidKey> {
    return request("documents", (store) => store.put(document));
  },
  deleteDocument(id: string): Promise<undefined> {
    return request("documents", (store) => store.delete(id));
  },
  async folders(): Promise<StudyFolder[]> {
    return (await request<StudyFolder[]>("folders", (store) => store.getAll())) ?? [];
  },
  saveFolder(folder: StudyFolder): Promise<IDBValidKey> {
    return request("folders", (store) => store.put(folder));
  },
  deleteFolder(id: string): Promise<undefined> {
    return request("folders", (store) => store.delete(id));
  },
  async maps(): Promise<StudyMap[]> {
    return (await request<StudyMap[]>("maps", (store) => store.getAll())) ?? [];
  },
  saveMap(map: StudyMap): Promise<IDBValidKey> {
    return request("maps", (store) => store.put(map));
  },
  async tasks(): Promise<StudyTask[]> {
    return (await request<StudyTask[]>("tasks", (store) => store.getAll())) ?? [];
  },
  saveTask(task: StudyTask): Promise<IDBValidKey> {
    return request("tasks", (store) => store.put(task));
  },
  async progress(): Promise<QuizProgress[]> {
    return (await request<QuizProgress[]>("progress", (store) => store.getAll())) ?? [];
  },
  saveProgress(progress: QuizProgress): Promise<IDBValidKey> {
    return request("progress", (store) => store.put(progress));
  },
  async settings(): Promise<SensorySettings> {
    const record = await request<{ key: string; value: SensorySettings } | undefined>("settings", (store) => store.get("preferences"));
    return { ...DEFAULT_SETTINGS, ...record?.value };
  },
  saveSettings(settings: SensorySettings): Promise<IDBValidKey> {
    return request("settings", (store) => store.put({ key: "preferences", value: settings }));
  },
  async clear(): Promise<void> {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(["documents", "tasks", "settings", "folders", "progress", "maps"], "readwrite");
      for (const name of ["documents", "tasks", "settings", "folders", "progress", "maps"]) transaction.objectStore(name).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not delete local study data."));
    });
    database.close();
  },
};

export const defaultSettings = DEFAULT_SETTINGS;
