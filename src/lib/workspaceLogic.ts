import {
  CapturedArtifact,
  ExtractedPageData,
  ParallelLaneConfig,
  ParallelLaneResult,
} from './types';

export const DEFAULT_PARALLEL_LANES: ParallelLaneConfig[] = [
  {
    id: 'research',
    name: 'Live Web Research',
    roleInstruction:
      'You are a precision web research assistant. Answer clearly with verified facts, key takeaways, and structured bullet points.',
    useWebSearch: true,
  },
  {
    id: 'coder',
    name: 'Full Code Engineer',
    roleInstruction:
      'You are a senior software engineer. Always provide complete, runnable, un-truncated code inside fenced markdown blocks (```language) with concise explanation.',
    useWebSearch: false,
  },
  {
    id: 'analyst',
    name: 'Strategy & Summary',
    roleInstruction:
      'You are a clear analyst. Compare pros/cons, edge cases, and practical steps in clean plain language.',
    useWebSearch: false,
  },
];

export function transferArtifactToCanvas(
  existing: CapturedArtifact[],
  artifact: CapturedArtifact
): CapturedArtifact[] {
  const deduped = existing.filter((item) => item.id !== artifact.id);
  return [artifact, ...deduped];
}

export function buildArtifactFromPageElement(params: {
  page: ExtractedPageData;
  kind: 'page' | 'text' | 'code' | 'image' | 'video';
  itemKey: string;
  text?: string;
  codeBlock?: { language: string; code: string };
  image?: { originalUrl: string; proxyUrl: string; alt: string };
  video?: { originalUrl: string; proxyUrl: string; mimeType: string };
}): CapturedArtifact {
  const { page, kind, itemKey, text, codeBlock, image, video } = params;
  const now = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (kind === 'text' && text) {
    return {
      id: `extract-text-${itemKey}`,
      sourceId: 'web-extract',
      sourceName: 'Page Text',
      kind: 'text',
      promptSent: page.title,
      summaryText: text,
      sourcePageUrl: page.url,
      capturedAt: now,
    };
  }

  if (kind === 'code' && codeBlock) {
    return {
      id: `extract-code-${itemKey}`,
      sourceId: 'web-extract',
      sourceName: 'Page Code',
      kind: 'code',
      promptSent: `${page.title} (${codeBlock.language})`,
      summaryText: `Extracted full ${codeBlock.language} snippet from ${page.url}`,
      codeLanguage: codeBlock.language,
      codeBlock: codeBlock.code,
      sourcePageUrl: page.url,
      capturedAt: now,
    };
  }

  if (kind === 'image' && image) {
    return {
      id: `extract-img-${itemKey}`,
      sourceId: 'web-extract',
      sourceName: 'Page Image',
      kind: 'image',
      promptSent: image.alt || page.title,
      summaryText: `Image captured from ${page.url}`,
      imageUrl: image.proxyUrl,
      imageCaption: image.alt,
      sourcePageUrl: page.url,
      capturedAt: now,
    };
  }

  if (kind === 'video' && video) {
    return {
      id: `extract-vid-${itemKey}`,
      sourceId: 'web-extract',
      sourceName: 'Page Video',
      kind: 'video',
      promptSent: page.title,
      summaryText: `Video stream captured from ${page.url}`,
      videoUrl: video.proxyUrl,
      sourcePageUrl: page.url,
      capturedAt: now,
    };
  }

  const firstCode = page.codeBlocks[0];
  const firstImg = page.images[0];
  const firstVid = page.videos[0];

  return {
    id: `extract-page-${itemKey}`,
    sourceId: 'web-extract',
    sourceName: 'Extracted Page',
    kind: 'page',
    promptSent: page.title,
    summaryText:
      page.paragraphs.slice(0, 2).join(' ') || page.description || page.url,
    codeLanguage: firstCode?.language,
    codeBlock: firstCode?.code,
    imageUrl: firstImg?.proxyUrl,
    imageCaption: firstImg?.alt,
    videoUrl: firstVid?.proxyUrl,
    sourcePageUrl: page.url,
    capturedAt: now,
  };
}

export function buildArtifactFromParallelResult(
  result: ParallelLaneResult,
  codeIndex?: number
): CapturedArtifact {
  const selectedCode =
    typeof codeIndex === 'number'
      ? result.codeBlocks[codeIndex]
      : result.codeBlocks[0];

  return {
    id:
      typeof codeIndex === 'number'
        ? `${result.id}-code-${codeIndex}`
        : result.id,
    sourceId: result.laneId,
    sourceName: result.laneName,
    kind: typeof codeIndex === 'number' ? 'code' : 'ai-response',
    promptSent: result.promptSent,
    summaryText:
      typeof codeIndex === 'number'
        ? `Code block from ${result.laneName} for "${result.promptSent}"`
        : result.narrativeText,
    codeLanguage: selectedCode?.language,
    codeBlock: selectedCode?.code,
    sources: result.sources,
    capturedAt: result.capturedAt,
  };
}
