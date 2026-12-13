import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CapturedArtifact,
  ComposerMode,
  ExtractedPageData,
  ParallelLaneConfig,
  ParallelLaneResult,
  WorkspaceMessage,
} from '../lib/types';
import { MarkdownContent } from './MarkdownContent';

interface ChatWorkspaceProps {
  messages: WorkspaceMessage[];
  composerMode: ComposerMode;
  onChangeComposerMode: (mode: ComposerMode) => void;
  singleInput: string;
  onChangeSingleInput: (value: string) => void;
  multiPrompts: Record<string, string>;
  onChangeMultiPrompt: (laneId: string, value: string) => void;
  onSyncAllMultiPrompts: () => void;
  lanes: ParallelLaneConfig[];
  isLoading: boolean;
  onSubmitSearch: (query: string) => void;
  onSubmitExtractUrl: (url: string) => void;
  onSubmitMultiAi: () => void;
  pageACanvas: CapturedArtifact[];
  onPinArtifact: (artifact: CapturedArtifact) => void;
  onPinPageElement: (params: {
    page: ExtractedPageData;
    kind: 'page' | 'text' | 'code' | 'image' | 'video';
    itemKey: string;
    text?: string;
    codeBlock?: { language: string; code: string };
    image?: { originalUrl: string; proxyUrl: string; alt: string };
    video?: { originalUrl: string; proxyUrl: string; mimeType: string };
  }) => void;
  onPinParallelResult: (result: ParallelLaneResult, codeIndex?: number) => void;
  onAddNoteToPageA: (noteText: string) => void;
  onRemoveCanvasItem: (id: string) => void;
  onClearCanvas: () => void;
  splitMode: boolean;
}

export function ChatWorkspace({
  messages,
  composerMode,
  onChangeComposerMode,
  singleInput,
  onChangeSingleInput,
  multiPrompts,
  onChangeMultiPrompt,
  onSyncAllMultiPrompts,
  lanes,
  isLoading,
  onSubmitSearch,
  onSubmitExtractUrl,
  onSubmitMultiAi,
  pageACanvas,
  onPinPageElement,
  onPinParallelResult,
  onAddNoteToPageA,
  onRemoveCanvasItem,
  onClearCanvas,
  splitMode,
}: ChatWorkspaceProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fallbackImages, setFallbackImages] = useState<Record<string, boolean>>({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [pinnedConfirmId, setPinnedConfirmId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const streamEndRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(messages.length);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current || isLoading) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, isLoading]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handlePinWithFeedback = (id: string, action: () => void) => {
    action();
    setPinnedConfirmId(id);
    setTimeout(() => setPinnedConfirmId(null), 1500);
  };

  const handleSingleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = singleInput.trim();
    if (!val || isLoading) return;
    if (composerMode === 'search') {
      onSubmitSearch(val);
    } else if (composerMode === 'extract') {
      onSubmitExtractUrl(val);
    }
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    onAddNoteToPageA(trimmed);
    setNoteInput('');
  };

  const hasAnyMultiPrompt = lanes.some(
    (lane) => (multiPrompts[lane.id] || '').trim().length > 0
  );

  const streamPane = (
    <div className="flex flex-col h-full min-h-[calc(100vh-3.5rem)]">
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
        <div
          className={`${splitMode ? 'max-w-2xl' : 'max-w-3xl'} mx-auto space-y-8`}
        >
          {messages.length === 0 ? (
            <div className="pt-10 md:pt-16 pb-6 text-center space-y-8">
              <div className="space-y-2.5 max-w-xl mx-auto">
                <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
                  Search, extract pages, or run parallel AI
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Search the live web like Google, pull text, full code, images
                  &amp; videos from any page onto Page A, or send multiple
                  prompts in parallel at once.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                <button
                  type="button"
                  onClick={() => {
                    onChangeComposerMode('search');
                    onSubmitSearch('TypeScript Fetch API MDN');
                  }}
                  className="p-4 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-xl transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Live Web Search</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Search Google-style results and extract any page
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChangeComposerMode('extract');
                    onSubmitExtractUrl(
                      'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch'
                    );
                  }}
                  className="p-4 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-xl transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Extract Real Webpage</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Pull text, full code &amp; images from MDN Fetch Docs
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChangeComposerMode('multi-ai');
                    onSubmitMultiAi();
                  }}
                  className="p-4 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-xl transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Multi-AI Parallel</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Run {lanes.length} distinct prompts simultaneously
                  </p>
                </button>
              </div>
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-slate-100 text-slate-900 px-4 py-2.5 rounded-2xl max-w-[85%] text-sm leading-relaxed">
                    {msg.promptText}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-4">
                  {msg.error && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800"
                    >
                      {msg.error}
                    </div>
                  )}

                  {msg.searchResults && (
                    <div className="space-y-3">
                      <p className="text-xs font-mono text-slate-500">
                        {msg.searchEngine || 'Web Search'} ·{' '}
                        {msg.searchResults.length} results
                      </p>
                      {msg.searchResults.length === 0 ? (
                        <p className="text-sm text-slate-600">
                          No public results returned for this query. Try another
                          search phrase or paste a direct URL in Extract URL mode.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                          {msg.searchResults.map((res, idx) => (
                            <div
                              key={`${res.url}-${idx}`}
                              className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono mb-1">
                                  <Globe
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {res.displayUrl}
                                  </span>
                                </div>
                                <a
                                  href={res.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sm font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                                >
                                  <span>{res.title}</span>
                                  <ExternalLink
                                    className="w-3 h-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                </a>
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                  {res.snippet}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onSubmitExtractUrl(res.url)}
                                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start"
                              >
                                Extract Page
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {msg.extractedPage && (
                    <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200">
                        <div className="min-w-0">
                          <a
                            href={msg.extractedPage.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-mono text-blue-600 hover:underline inline-flex items-center gap-1 max-w-full"
                          >
                            <span className="truncate">
                              {msg.extractedPage.url}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                          <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                            {msg.extractedPage.title}
                          </h2>
                          {msg.extractedPage.description && (
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {msg.extractedPage.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handlePinWithFeedback(msg.id, () =>
                              onPinPageElement({
                                page: msg.extractedPage!,
                                kind: 'page',
                                itemKey: msg.id,
                              })
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {pinnedConfirmId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Sent to Page A</span>
                            </>
                          ) : (
                            <>
                              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Send Page to A</span>
                            </>
                          )}
                        </button>
                      </div>

                      {msg.extractedPage.blockedNotice && (
                        <div
                          role="status"
                          className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
                        >
                          {msg.extractedPage.blockedNotice}
                        </div>
                      )}

                      {msg.extractedPage.paragraphs.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Extracted Text ({msg.extractedPage.paragraphs.length}{' '}
                            blocks)
                          </p>
                          <div className="space-y-2">
                            {msg.extractedPage.paragraphs
                              .slice(0, 8)
                              .map((p, pIdx) => {
                                const pKey = `${msg.id}-p-${pIdx}`;
                                return (
                                  <div
                                    key={pKey}
                                    className="group flex items-start justify-between gap-3 p-2.5 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors"
                                  >
                                    <p className="text-sm text-slate-700 leading-relaxed flex-1">
                                      {p}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePinWithFeedback(pKey, () =>
                                          onPinPageElement({
                                            page: msg.extractedPage!,
                                            kind: 'text',
                                            itemKey: pKey,
                                            text: p,
                                          })
                                        )
                                      }
                                      aria-label={`Send paragraph ${pIdx + 1} to Page A`}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap shrink-0"
                                    >
                                      {pinnedConfirmId === pKey ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-600" />
                                          <span>Added</span>
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="w-3 h-3" />
                                          <span>Page A</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {msg.extractedPage.codeBlocks.length > 0 && (
                        <div className="space-y-3">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Full Code Blocks ({msg.extractedPage.codeBlocks.length})
                          </p>
                          {msg.extractedPage.codeBlocks.map((block, cIdx) => {
                            const key = `${msg.id}-code-${cIdx}`;
                            return (
                              <div
                                key={key}
                                className="border border-slate-200 rounded-lg overflow-hidden"
                              >
                                <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-mono text-slate-600">
                                    {block.language} · Complete Code
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(key, block.code)}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 hover:text-slate-900"
                                    >
                                      {copiedId === key ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-600" />
                                          <span>Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3" />
                                          <span>Copy</span>
                                        </>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePinWithFeedback(key, () =>
                                          onPinPageElement({
                                            page: msg.extractedPage!,
                                            kind: 'code',
                                            itemKey: key,
                                            codeBlock: block,
                                          })
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded"
                                    >
                                      {pinnedConfirmId === key ? (
                                        <span>Added</span>
                                      ) : (
                                        <span>+ Page A</span>
                                      )}
                                    </button>
                                  </div>
                                </div>
                                <pre className="p-3.5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                                  <code>{block.code}</code>
                                </pre>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {msg.extractedPage.images.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Extracted Images ({msg.extractedPage.images.length})
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {msg.extractedPage.images
                              .slice(0, 9)
                              .map((img, iIdx) => {
                                const imgKey = `${msg.id}-img-${iIdx}`;
                                return (
                                  <div
                                    key={imgKey}
                                    className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col"
                                  >
                                    {brokenImages[imgKey] ? (
                                      <div className="h-28 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 p-2 text-center">
                                        <ImageIcon
                                          className="w-4 h-4 shrink-0"
                                          aria-hidden="true"
                                        />
                                        <span className="truncate">
                                          {img.alt}
                                        </span>
                                      </div>
                                    ) : (
                                      <img
                                        src={
                                          fallbackImages[imgKey]
                                            ? img.originalUrl
                                            : img.proxyUrl
                                        }
                                        alt={img.alt}
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        onError={() => {
                                          if (!fallbackImages[imgKey]) {
                                            setFallbackImages((prev) => ({
                                              ...prev,
                                              [imgKey]: true,
                                            }));
                                          } else {
                                            setBrokenImages((prev) => ({
                                              ...prev,
                                              [imgKey]: true,
                                            }));
                                          }
                                        }}
                                        className="w-full h-28 object-contain p-1.5 bg-slate-50 block"
                                      />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePinWithFeedback(imgKey, () =>
                                          onPinPageElement({
                                            page: msg.extractedPage!,
                                            kind: 'image',
                                            itemKey: imgKey,
                                            image: img,
                                          })
                                        )
                                      }
                                      className="w-full py-1.5 px-2 text-[11px] font-semibold text-blue-700 bg-white border-t border-slate-200 hover:bg-blue-50 transition-colors"
                                    >
                                      {pinnedConfirmId === imgKey
                                        ? 'Sent to Page A'
                                        : '+ Send Image to A'}
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {msg.extractedPage.videos.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Extracted Videos ({msg.extractedPage.videos.length})
                          </p>
                          <div className="space-y-3">
                            {msg.extractedPage.videos.map((vid, vIdx) => {
                              const vidKey = `${msg.id}-vid-${vIdx}`;
                              return (
                                <div
                                  key={vidKey}
                                  className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                                >
                                  <video
                                    controls
                                    preload="none"
                                    className="w-full max-h-64 bg-slate-950 block"
                                    src={vid.proxyUrl}
                                  />
                                  <div className="px-3 py-2 bg-white border-t border-slate-200 flex items-center justify-between">
                                    <span className="text-[11px] font-mono text-slate-500 truncate max-w-[70%]">
                                      {vid.originalUrl}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePinWithFeedback(vidKey, () =>
                                          onPinPageElement({
                                            page: msg.extractedPage!,
                                            kind: 'video',
                                            itemKey: vidKey,
                                            video: vid,
                                          })
                                        )
                                      }
                                      className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                                    >
                                      {pinnedConfirmId === vidKey
                                        ? 'Sent to Page A'
                                        : '+ Send Video to A'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {msg.multiAiOutputs && (
                    <div className="space-y-4">
                      <p className="text-xs font-mono text-slate-500">
                        Multi-AI Parallel Dispatch · {msg.multiAiOutputs.length}{' '}
                        concurrent responses
                      </p>
                      <div className="space-y-4">
                        {msg.multiAiOutputs.map((out) => (
                          <div
                            key={out.id}
                            className="border border-slate-200 rounded-xl bg-white p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="font-display text-sm font-semibold text-slate-900">
                                  {out.laneName}
                                </h3>
                                <p className="text-xs text-slate-500 truncate">
                                  Prompt: &ldquo;{out.promptSent}&rdquo;
                                </p>
                              </div>
                              {!out.error && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePinWithFeedback(out.id, () =>
                                      onPinParallelResult(out)
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                                >
                                  {pinnedConfirmId === out.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Sent to Page A</span>
                                    </>
                                  ) : (
                                    <>
                                      <Pin
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                      <span>Pin to Page A</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {out.error ? (
                              <div
                                role="alert"
                                className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800"
                              >
                                {out.error}
                              </div>
                            ) : (
                              <>
                                {out.narrativeText && (
                                  <MarkdownContent text={out.narrativeText} />
                                )}

                                {out.codeBlocks.map((block, cIdx) => {
                                  const codeKey = `${out.id}-code-${cIdx}`;
                                  return (
                                    <div
                                      key={codeKey}
                                      className="border border-slate-200 rounded-lg overflow-hidden"
                                    >
                                      <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-mono text-slate-600">
                                          {block.language} · Complete Code
                                        </span>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCopy(codeKey, block.code)
                                            }
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 hover:text-slate-900"
                                          >
                                            {copiedId === codeKey ? (
                                              <>
                                                <Check className="w-3 h-3 text-emerald-600" />
                                                <span>Copied</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-3 h-3" />
                                                <span>Copy</span>
                                              </>
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handlePinWithFeedback(codeKey, () =>
                                                onPinParallelResult(out, cIdx)
                                              )
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded"
                                          >
                                            {pinnedConfirmId === codeKey
                                              ? 'Added'
                                              : '+ Page A'}
                                          </button>
                                        </div>
                                      </div>
                                      <pre className="p-3 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                                        <code>{block.code}</code>
                                      </pre>
                                    </div>
                                  );
                                })}

                                {out.sources.length > 0 && (
                                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                                    {out.sources.slice(0, 5).map((src, sIdx) => (
                                      <a
                                        key={`${src.url}-${sIdx}`}
                                        href={src.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md max-w-[220px]"
                                      >
                                        <span className="truncate">
                                          {src.title}
                                        </span>
                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )
          )}

          {isLoading && (
            <div className="border border-slate-200 rounded-xl bg-white p-5 space-y-2.5 animate-pulse">
              <div className="h-3 bg-slate-200 rounded w-1/4" />
              <div className="h-3 bg-slate-200 rounded w-3/4" />
              <div className="h-12 bg-slate-100 rounded w-full" />
            </div>
          )}
          <div ref={streamEndRef} />
        </div>
      </div>

      {/* Bottom ChatGPT-style Sticky Composer */}
      <div className="sticky bottom-0 bg-gradient-to-t from-slate-50 via-slate-50 to-slate-50/80 pt-2 pb-5 px-4 md:px-6">
        <div className={`${splitMode ? 'max-w-2xl' : 'max-w-3xl'} mx-auto`}>
          <div className="bg-white border border-slate-300 rounded-2xl shadow-sm p-3 space-y-2.5 focus-within:border-blue-600 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div
                role="group"
                aria-label="Input action mode"
                className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => onChangeComposerMode('search')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    composerMode === 'search'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Web Search
                </button>
                <button
                  type="button"
                  onClick={() => onChangeComposerMode('extract')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    composerMode === 'extract'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Extract URL
                </button>
                <button
                  type="button"
                  onClick={() => onChangeComposerMode('multi-ai')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    composerMode === 'multi-ai'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Multi-AI Parallel
                </button>
              </div>

              <span className="text-[11px] font-mono text-slate-500">
                {composerMode === 'search'
                  ? 'Live DuckDuckGo + Wiki index'
                  : composerMode === 'extract'
                    ? 'Full text, code, images & video'
                    : `${lanes.length} parallel AI lanes`}
              </span>
            </div>

            {composerMode === 'multi-ai' ? (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {lanes.map((lane) => (
                    <div key={lane.id}>
                      <label
                        htmlFor={`composer-${lane.id}`}
                        className="block text-[11px] font-semibold text-slate-700 mb-1 px-1 truncate"
                      >
                        {lane.name}
                      </label>
                      <input
                        id={`composer-${lane.id}`}
                        type="text"
                        value={multiPrompts[lane.id] ?? ''}
                        onChange={(e) =>
                          onChangeMultiPrompt(lane.id, e.target.value)
                        }
                        placeholder={`Prompt for ${lane.name}...`}
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onSyncAllMultiPrompts}
                    className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline"
                  >
                    Copy 1st prompt to all
                  </button>
                  <button
                    type="button"
                    onClick={onSubmitMultiAi}
                    disabled={!hasAnyMultiPrompt || isLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-xl transition-colors"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Send All Parallel</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSingleSubmit}
                className="flex items-center gap-2"
              >
                <label htmlFor="main-composer-input" className="sr-only">
                  {composerMode === 'search'
                    ? 'Search the web'
                    : 'Enter webpage URL to extract'}
                </label>
                <input
                  id="main-composer-input"
                  type="text"
                  value={singleInput}
                  onChange={(e) => onChangeSingleInput(e.target.value)}
                  placeholder={
                    composerMode === 'search'
                      ? 'Search the web like Google (e.g. TypeScript docs, React)...'
                      : 'Enter any website URL (e.g. developer.mozilla.org or https://...)'
                  }
                  className="flex-1 px-2 py-1.5 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!singleInput.trim() || isLoading}
                  aria-label="Submit"
                  className="p-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-35 transition-colors shrink-0"
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (!splitMode) {
    return streamPane;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 h-[calc(100vh-3.5rem)]">
      {/* Page A: Target Collection Canvas */}
      <div
        data-testid="split-page-a"
        className="xl:col-span-5 border-b xl:border-b-0 xl:border-r border-slate-200 bg-white overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Page A · Collected Text, Code &amp; Media
            </h2>
            <p className="text-xs text-slate-500">
              Items transferred from Search, URL Extraction &amp; Parallel AI
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {pageACanvas.length} saved
            </span>
            {pageACanvas.length > 0 && (
              <button
                type="button"
                onClick={onClearCanvas}
                className="text-[11px] font-medium text-red-600 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleAddNoteSubmit} className="flex gap-2">
          <label htmlFor="page-a-note-input" className="sr-only">
            Add custom note to Page A
          </label>
          <input
            id="page-a-note-input"
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Write a note or paste text directly onto Page A..."
            className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={!noteInput.trim()}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
          >
            Add
          </button>
        </form>

        {pageACanvas.length === 0 ? (
          <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/60">
            <p className="text-sm font-medium text-slate-700">
              Page A Canvas is empty
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;+ Page A&rdquo; on any paragraph, code block, image,
              video, or AI response on the right to transfer it here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pageACanvas.map((item) => (
              <article
                key={item.id}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 font-mono">
                      {item.sourceName} · {item.capturedAt}
                    </p>
                    <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                      {item.promptSent}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveCanvasItem(item.id)}
                    aria-label={`Remove ${item.sourceName} item`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-200/60"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {item.summaryText && (
                  <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                    <MarkdownContent text={item.summaryText} compact />
                  </div>
                )}

                {item.codeBlock && (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3 py-1 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-600">
                        {item.codeLanguage || 'code'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(`canvas-${item.id}`, item.codeBlock!)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 hover:text-slate-900"
                      >
                        {copiedId === `canvas-${item.id}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="p-3 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                      <code>{item.codeBlock}</code>
                    </pre>
                  </div>
                )}

                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.imageCaption || item.sourceName}
                    referrerPolicy="no-referrer"
                    className="w-full h-40 object-contain bg-white p-1.5 rounded-lg border border-slate-200"
                  />
                )}

                {item.videoUrl && (
                  <video
                    controls
                    preload="metadata"
                    className="w-full max-h-48 rounded-lg border border-slate-200 bg-slate-950"
                    src={item.videoUrl}
                  />
                )}

                {item.sourcePageUrl && (
                  <a
                    href={item.sourcePageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-600 hover:underline max-w-full"
                  >
                    <span className="truncate">{item.sourcePageUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Page B: Search, Browser Extract & Multi-AI Stream */}
      <div className="xl:col-span-7 overflow-y-auto bg-slate-50">
        {streamPane}
      </div>
    </div>
  );
}
