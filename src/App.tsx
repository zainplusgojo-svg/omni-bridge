/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { Columns2, Menu, PanelLeftOpen } from 'lucide-react';
import { ChatWorkspace } from './components/ChatWorkspace';
import { Sidebar } from './components/Sidebar';
import {
  AppSection,
  CapturedArtifact,
  ComposerMode,
  ExtractedPageData,
  ParallelLaneResult,
  WorkspaceMessage,
  WorkspaceSession,
} from './lib/types';
import {
  DEFAULT_PARALLEL_LANES,
  buildArtifactFromPageElement,
  buildArtifactFromParallelResult,
  transferArtifactToCanvas,
} from './lib/workspaceLogic';

const STORAGE_KEYS = {
  sessions: 'omnibridge:sessions:v3',
  activeSessionId: 'omnibridge:activeSessionId:v3',
  canvas: 'omnibridge:pageA:canvas:v2',
};

const DEFAULT_MULTI_PROMPTS: Record<string, string> = {
  research: 'Latest features of Web Fetch API and streaming responses',
  coder: 'Write a complete TypeScript fetch wrapper with timeout and retry',
  analyst: 'Compare Fetch API vs Axios for browser and Node.js apps',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createEmptySession(): WorkspaceSession {
  return {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New session',
    updatedAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    messages: [],
  };
}

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<AppSection>('workspace');
  const [composerMode, setComposerMode] = useState<ComposerMode>('search');
  const [singleInput, setSingleInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [multiPrompts, setMultiPrompts] = useState<Record<string, string>>(
    DEFAULT_MULTI_PROMPTS
  );

  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => {
    const stored = readStorage<WorkspaceSession[]>(STORAGE_KEYS.sessions, []);
    return stored.length > 0 ? stored : [createEmptySession()];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const storedId = readStorage<string>(STORAGE_KEYS.activeSessionId, '');
    return storedId || '';
  });

  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  const [pageACanvas, setPageACanvas] = useState<CapturedArtifact[]>(() =>
    readStorage<CapturedArtifact[]>(STORAGE_KEYS.canvas, [])
  );

  useEffect(() => {
    if (!sessions.some((s) => s.id === activeSessionId) && sessions[0]) {
      setActiveSessionId(sessions[0].id);
    }
  }, [sessions, activeSessionId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions));
      window.localStorage.setItem(
        STORAGE_KEYS.activeSessionId,
        JSON.stringify(activeSession?.id || '')
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [sessions, activeSession?.id]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.canvas, JSON.stringify(pageACanvas));
    } catch {
      // Ignore storage quota errors
    }
  }, [pageACanvas]);

  const appendMessagesToActiveSession = (
    newMsgs: WorkspaceMessage[],
    nextTitle?: string
  ) => {
    const targetId = activeSession.id;
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== targetId) return session;
        const shouldRename =
          session.title === 'New session' && Boolean(nextTitle);
        return {
          ...session,
          title: shouldRename ? nextTitle!.slice(0, 42) : session.title,
          updatedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          messages: [...session.messages, ...newMsgs],
        };
      })
    );
  };

  const handleNewSession = () => {
    const created = createEmptySession();
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
    setSingleInput('');
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== sessionId);
      if (remaining.length === 0) {
        const fresh = createEmptySession();
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (sessionId === activeSession.id) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleSubmitSearch = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSingleInput('');
    setIsLoading(true);

    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: WorkspaceMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      mode: 'search',
      promptText: `Search: ${trimmed}`,
      createdAt: now,
    };

    try {
      const resp = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Web search request failed.');
      }

      const assistantMsg: WorkspaceMessage = {
        id: `msg-a-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'search',
        promptText: trimmed,
        createdAt: now,
        searchEngine: data.engine,
        searchResults: data.results || [],
      };
      appendMessagesToActiveSession([userMsg, assistantMsg], trimmed);
    } catch (err) {
      const errorMsg: WorkspaceMessage = {
        id: `msg-err-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'search',
        promptText: trimmed,
        createdAt: now,
        error: err instanceof Error ? err.message : 'Search failed.',
      };
      appendMessagesToActiveSession([userMsg, errorMsg], trimmed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitExtractUrl = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) return;
    setSingleInput('');
    setIsLoading(true);

    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: WorkspaceMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      mode: 'extract',
      promptText: `Extract: ${trimmed}`,
      createdAt: now,
    };

    try {
      const resp = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not extract target page.');
      }

      const assistantMsg: WorkspaceMessage = {
        id: `msg-a-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'extract',
        promptText: trimmed,
        createdAt: now,
        extractedPage: data as ExtractedPageData,
      };
      appendMessagesToActiveSession(
        [userMsg, assistantMsg],
        data.title || trimmed
      );
    } catch (err) {
      const errorMsg: WorkspaceMessage = {
        id: `msg-err-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'extract',
        promptText: trimmed,
        createdAt: now,
        error: err instanceof Error ? err.message : 'Extraction failed.',
      };
      appendMessagesToActiveSession([userMsg, errorMsg], trimmed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitMultiAi = async () => {
    const activeLanes = DEFAULT_PARALLEL_LANES.map((lane) => ({
      ...lane,
      prompt: (multiPrompts[lane.id] || '').trim(),
    })).filter((lane) => lane.prompt.length > 0);

    if (activeLanes.length === 0) return;

    setIsLoading(true);
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const summaryPrompt = activeLanes
      .map((l) => `${l.name}: ${l.prompt}`)
      .join(' | ');

    const userMsg: WorkspaceMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      mode: 'multi-ai',
      promptText: `Parallel -> ${summaryPrompt}`,
      createdAt: now,
    };

    try {
      const resp = await fetch('/api/multi-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lanes: activeLanes }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Parallel AI request failed.');
      }

      const assistantMsg: WorkspaceMessage = {
        id: `msg-a-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'multi-ai',
        promptText: summaryPrompt,
        createdAt: now,
        multiAiOutputs: (data.results || []) as ParallelLaneResult[],
      };
      appendMessagesToActiveSession(
        [userMsg, assistantMsg],
        activeLanes[0].prompt
      );
    } catch (err) {
      const errorMsg: WorkspaceMessage = {
        id: `msg-err-${Date.now() + 1}`,
        role: 'assistant',
        mode: 'multi-ai',
        promptText: summaryPrompt,
        createdAt: now,
        error: err instanceof Error ? err.message : 'Parallel AI failed.',
      };
      appendMessagesToActiveSession([userMsg, errorMsg], activeLanes[0].prompt);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncAllMultiPrompts = () => {
    const primary = (multiPrompts[DEFAULT_PARALLEL_LANES[0].id] || '').trim();
    if (!primary) return;
    setMultiPrompts((prev) => {
      const next = { ...prev };
      for (const lane of DEFAULT_PARALLEL_LANES) {
        next[lane.id] = primary;
      }
      return next;
    });
  };

  const handlePinArtifact = (artifact: CapturedArtifact) => {
    setPageACanvas((prev) => transferArtifactToCanvas(prev, artifact));
  };

  const handlePinPageElement = (params: {
    page: ExtractedPageData;
    kind: 'page' | 'text' | 'code' | 'image' | 'video';
    itemKey: string;
    text?: string;
    codeBlock?: { language: string; code: string };
    image?: { originalUrl: string; proxyUrl: string; alt: string };
    video?: { originalUrl: string; proxyUrl: string; mimeType: string };
  }) => {
    const artifact = buildArtifactFromPageElement(params);
    handlePinArtifact(artifact);
  };

  const handlePinParallelResult = (
    result: ParallelLaneResult,
    codeIndex?: number
  ) => {
    const artifact = buildArtifactFromParallelResult(result, codeIndex);
    handlePinArtifact(artifact);
  };

  const handleAddNoteToPageA = (noteText: string) => {
    const now = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    handlePinArtifact({
      id: `note-${Date.now()}`,
      sourceId: 'user-note',
      sourceName: 'Saved Note',
      kind: 'note',
      promptSent: 'Page A Note',
      summaryText: noteText,
      capturedAt: now,
    });
  };

  const handleRemoveCanvasItem = (id: string) => {
    setPageACanvas((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCanvas = () => {
    setPageACanvas([]);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        isOpen={sidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onToggleDesktop={() => setSidebarOpen(false)}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        sessions={sessions}
        activeSessionId={activeSession.id}
        onSelectSession={setActiveSessionId}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        canvasCount={pageACanvas.length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Expand sidebar"
                className="hidden lg:inline-flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
              >
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <span className="font-display text-base font-bold tracking-tight text-slate-900 truncate">
              OmniBridge
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setActiveSection((prev) =>
                  prev === 'split' ? 'workspace' : 'split'
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'split'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sm:hidden">
                {activeSection === 'split' ? 'Chat' : 'Split A|B'}
              </span>
              <span className="hidden sm:inline">
                {activeSection === 'split'
                  ? 'Chat View'
                  : `Split Page A | B (${pageACanvas.length})`}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1">
          <ChatWorkspace
            messages={activeSession.messages}
            composerMode={composerMode}
            onChangeComposerMode={setComposerMode}
            singleInput={singleInput}
            onChangeSingleInput={setSingleInput}
            multiPrompts={multiPrompts}
            onChangeMultiPrompt={(id, val) =>
              setMultiPrompts((prev) => ({ ...prev, [id]: val }))
            }
            onSyncAllMultiPrompts={handleSyncAllMultiPrompts}
            lanes={DEFAULT_PARALLEL_LANES}
            isLoading={isLoading}
            onSubmitSearch={handleSubmitSearch}
            onSubmitExtractUrl={handleSubmitExtractUrl}
            onSubmitMultiAi={handleSubmitMultiAi}
            pageACanvas={pageACanvas}
            onPinArtifact={handlePinArtifact}
            onPinPageElement={handlePinPageElement}
            onPinParallelResult={handlePinParallelResult}
            onAddNoteToPageA={handleAddNoteToPageA}
            onRemoveCanvasItem={handleRemoveCanvasItem}
            onClearCanvas={handleClearCanvas}
            splitMode={activeSection === 'split'}
          />
        </main>
      </div>
    </div>
  );
}
