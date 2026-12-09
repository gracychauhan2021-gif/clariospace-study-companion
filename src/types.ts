export type AppView = "home" | "library" | "maps" | "video" | "quiz" | "plan" | "settings";

export interface StudyDocument {
  id: string;
  name: string;
  folderId: string | null;
  tags: string[];
  addedAt: number;
  size: number;
  lastOpenedAt: number;
  text: string;
  pages: string[];
  headings: string[];
  keywords: string[];
  blob: Blob;
}

export interface StudyFolder {
  id: string;
  name: string;
  parentId: string | null;
}

export interface StudyTask {
  id: string;
  title: string;
  minutes: number;
  energy: "Low" | "Medium" | "High";
  done: boolean;
  documentId?: string;
}

export interface QuizProgress {
  id: string;
  documentId: string;
  topic: string;
  correct: number;
  total: number;
  updatedAt: number;
}

export type MapColor = "lavender" | "mint" | "peach" | "sky" | "butter" | "rose";
export type FlowShape = "start" | "process" | "decision" | "end";

export interface MapNode {
  id: string;
  label: string;
  parentId: string | null;
  color?: MapColor;
  shape?: FlowShape;
}

export interface StudyMap {
  id: string;
  documentId: string;
  title: string;
  kind?: "mindmap" | "flowchart";
  nodes: MapNode[];
}

export interface SensorySettings {
  reduced: boolean;
  highContrast: boolean;
  font: "system" | "dyslexia";
  textSize: number;
  lineSpacing: number;
  textWidth: "narrow" | "comfortable" | "wide";
  captions: boolean;
  captionSize: "medium" | "large" | "xlarge";
  captionContrast: "dark" | "light" | "high";
  haptics: boolean;
  sound: boolean;
}
