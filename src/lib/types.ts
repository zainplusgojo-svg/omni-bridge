export type AppSection = 'workspace' | 'split';

export type ComposerMode = 'search' | 'extract' | 'multi-ai';

export interface ParallelLaneConfig {
  id: string;
  name: string;
  roleInstruction: string;
  useWebSearch: boolean;
}

export interface GroundedSource {
  title: string;
  url: string;
}

export interface CapturedArtifact {
  id: string;
  sourceId: string;
  sourceName: string;
  kind?: 'page' | 'text' | 'code' | 'image' | 'video' | 'ai-response' | 'note';
  promptSent: string;
  summaryText: string;
  codeLanguage?: string;
  codeBlock?: string;
  imageUrl?: string;
  imageCaption?: string;
  videoUrl?: string;
  sourcePageUrl?: string;
  sources?: GroundedSource[];
  capturedAt: string;
}

export interface ExtractedPageData {
  url: string;
  title: string;
  description: string;
  paragraphs: string[];
  codeBlocks: Array<{ language: string; code: string }>;
  images: Array<{ originalUrl: string; proxyUrl: string; alt: string }>;
  videos: Array<{ originalUrl: string; proxyUrl: string; mimeType: string }>;
  blockedNotice?: string;
}

export interface ParallelLaneResult {
  id: string;
  laneId: string;
  laneName: string;
  promptSent: string;
  narrativeText: string;
  codeBlocks: Array<{ language: string; code: string }>;
  sources: GroundedSource[];
  error?: string;
  capturedAt: string;
}

export interface WorkspaceMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: ComposerMode;
  promptText: string;
  createdAt: string;
  error?: string;
  searchEngine?: string;
  searchResults?: Array<{
    title: string;
    url: string;
    displayUrl: string;
    snippet: string;
  }>;
  extractedPage?: ExtractedPageData;
  multiAiOutputs?: ParallelLaneResult[];
}

export interface WorkspaceSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: WorkspaceMessage[];
}
