import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  extractFromHtml,
  isBotChallengeHtml,
  parseDuckDuckGoHtml,
  type ParsedSearchResult,
} from './src/lib/htmlExtractor.ts';
import { parseMarkdownResponse } from './src/lib/markdownParser.ts';
import { validatePublicHttpUrl } from './src/lib/urlSafety.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function fetchWithTimeout(
  targetUrl: string,
  timeoutMs = 10000,
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': BROWSER_UA,
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,video/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Upgrade-Insecure-Requests': '1',
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function queryWikipediaFallback(
  query: string
): Promise<ParsedSearchResult[]> {
  const apiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
    query
  )}&limit=8&namespace=0&format=json`;
  const resp = await fetchWithTimeout(apiUrl, 7000);
  if (!resp.ok) return [];
  const data = (await resp.json()) as [string, string[], string[], string[]];
  const titles = data[1] || [];
  const snippets = data[2] || [];
  const urls = data[3] || [];

  return titles
    .map((title, idx) => {
      const url = urls[idx] || '';
      if (!url) return null;
      return {
        title,
        url,
        displayUrl: url.replace(/^https?:\/\//, '').slice(0, 72),
        snippet:
          snippets[idx] ||
          `Reference article for ${title}. Click Extract Page to inspect full text and media.`,
      };
    })
    .filter((item): item is ParsedSearchResult => Boolean(item));
}

function extractGroundingSources(
  response: unknown
): Array<{ title: string; url: string }> {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: chunk.web?.title || uri,
        url: uri,
      });
    }
  }
  return sources;
}

async function runLiveWebSearch(
  query: string,
  limit = 10
): Promise<{ engine: string; results: ParsedSearchResult[] }> {
  let results: ParsedSearchResult[] = [];
  let engine = 'DuckDuckGo Web Index';

  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const ddgResp = await fetchWithTimeout(ddgUrl, 9000);
    if (ddgResp.ok) {
      const html = await ddgResp.text();
      results = parseDuckDuckGoHtml(html, limit);
    }
  } catch {
    // Fallback below if DuckDuckGo times out or throttles
  }

  if (results.length === 0) {
    engine = 'Wikipedia OpenSearch Fallback';
    results = (await queryWikipediaFallback(query)).slice(0, limit);
  }

  return { engine, results };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(ai) });
  });

  // Real Web Search (DuckDuckGo HTML with Wikipedia OpenSearch fallback)
  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.status(400).json({ error: 'Search query (q) is required.' });
      return;
    }

    try {
      const { engine, results } = await runLiveWebSearch(q, 10);
      res.json({ query: q, engine, results });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Search request failed.',
      });
    }
  });

  // Real Page Content, Code, Image & Video Extractor
  app.post('/api/extract', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const check = validatePublicHttpUrl(rawUrl);
    if (!check.valid || !check.url) {
      res.status(400).json({ error: check.error || 'Invalid URL.' });
      return;
    }

    const targetStr = check.url.toString();

    try {
      const targetResp = await fetchWithTimeout(targetStr, 11000, {
        Referer: `${check.url.protocol}//${check.url.host}/`,
      });

      if (targetResp.ok) {
        const contentType = targetResp.headers.get('content-type') || '';
        if (
          !contentType.includes('text/html') &&
          !contentType.includes('application/xhtml')
        ) {
          res.status(400).json({
            error: `Expected HTML webpage, got "${contentType || 'unknown'}".`,
          });
          return;
        }

        const html = await targetResp.text();
        if (!isBotChallengeHtml(html)) {
          const limitedHtml = html.slice(0, 2_000_000);
          const extracted = extractFromHtml(
            limitedHtml,
            targetResp.url || targetStr
          );
          res.json(extracted);
          return;
        }
      }

      // If direct HTML fetch returned 403/429 or bot-verification page,
      // try server-side URL Context / Search grounding if available, with honest notice.
      if (ai) {
        try {
          const aiResp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Summarize the public contents, key facts, and code or documentation available at ${targetStr}.`,
            config: {
              tools: [{ urlContext: {} }, { googleSearch: {} }],
            },
          });
          const parsed = parseMarkdownResponse(aiResp.text || '');
          const paragraphs = parsed.narrativeText
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter((p) => p.length > 0);

          res.json({
            url: targetStr,
            title: check.url.hostname,
            description:
              'Direct HTML scraping was blocked by anti-bot protection on this site; loaded public web summary instead.',
            paragraphs,
            codeBlocks: parsed.codeBlocks,
            images: [],
            videos: [],
            blockedNotice: `Target site (${check.url.hostname}) blocked direct HTTP scraping (HTTP ${targetResp.status}). Showing grounded web summary instead.`,
          });
          return;
        } catch {
          // Fall through to structured notice
        }
      }

      res.status(502).json({
        error: `Target site (${check.url.hostname}) blocked direct HTML extraction with HTTP ${targetResp.status}.`,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Could not reach target URL for extraction.',
      });
    }
  });

  // CORS-safe Media Proxy for Extracted Images & Videos (with Range support for video seeking)
  app.get('/api/proxy-media', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const check = validatePublicHttpUrl(rawUrl);
    if (!check.valid || !check.url) {
      res.status(400).send(check.error || 'Invalid media URL.');
      return;
    }

    try {
      const rangeHeader =
        typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const upstream = await fetchWithTimeout(
        check.url.toString(),
        12000,
        rangeHeader ? { Range: rangeHeader } : {}
      );
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send('Media upstream error.');
        return;
      }

      const contentType =
        upstream.headers.get('content-type') || 'application/octet-stream';
      if (
        !contentType.startsWith('image/') &&
        !contentType.startsWith('video/') &&
        !contentType.startsWith('application/octet-stream')
      ) {
        res.status(415).send('Unsupported media content type.');
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as NodeReadableStream<Uint8Array>
      );
      res.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).send('Media stream failed.');
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Failed to proxy media.');
      }
    }
  });

  // Real Multi-AI Parallel Execution Endpoint (dispatches all prompts concurrently via Promise.allSettled)
  app.post('/api/multi-ai', async (req, res) => {
    if (!ai) {
      res.status(503).json({
        error:
          'Server AI key is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    interface ParallelLanePayload {
      id: string;
      name: string;
      roleInstruction?: string;
      useWebSearch?: boolean;
      prompt: string;
    }

    const rawLanes: unknown[] = Array.isArray(req.body?.lanes)
      ? req.body.lanes
      : [];
    const lanes: ParallelLanePayload[] = rawLanes
      .filter(
        (l): l is ParallelLanePayload =>
          Boolean(l) &&
          typeof (l as { prompt?: unknown }).prompt === 'string' &&
          (l as { prompt: string }).prompt.trim().length > 0
      )
      .slice(0, 5);

    if (lanes.length === 0) {
      res.status(400).json({ error: 'Enter at least one non-empty prompt.' });
      return;
    }

    const callLaneWithRetry = async (lane: ParallelLanePayload, idx: number) => {
      if (idx > 0) {
        await new Promise((r) => setTimeout(r, idx * 450));
      }
      const primaryModel =
        lane.id === 'analyst' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

      if (lane.useWebSearch) {
        try {
          const resp = await ai.models.generateContent({
            model: primaryModel,
            contents: lane.prompt.trim(),
            config: {
              systemInstruction:
                lane.roleInstruction ||
                'Provide a complete, clear response with verified facts and sources.',
              tools: [{ googleSearch: {} }],
            },
          });
          return {
            response: resp,
            extraSources: [] as Array<{ title: string; url: string }>,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isSearchQuota =
            msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
          if (!isSearchQuota) {
            throw err;
          }
          // Grounding fallback using real DuckDuckGo/Wikipedia search + Gemini synthesis
          const { results: liveResults } = await runLiveWebSearch(
            lane.prompt.trim(),
            5
          );
          const contextLines = liveResults
            .map(
              (r, i) => `[${i + 1}] ${r.title} (${r.url})\n${r.snippet}`
            )
            .join('\n\n');
          const groundedPrompt = liveResults.length
            ? `User Question: ${lane.prompt.trim()}\n\nLive Web Search Results:\n${contextLines}\n\nSynthesize a clear, accurate answer using these live web sources and cite key takeaways cleanly.`
            : lane.prompt.trim();

          const resp = await ai.models.generateContent({
            model: primaryModel,
            contents: groundedPrompt,
            config: {
              systemInstruction:
                lane.roleInstruction ||
                'Provide a complete, clear response grounded in the provided live web search results.',
            },
          });
          return {
            response: resp,
            extraSources: liveResults.map((r) => ({
              title: r.title,
              url: r.url,
            })),
          };
        }
      }

      let lastErr: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const resp = await ai.models.generateContent({
            model: primaryModel,
            contents: lane.prompt.trim(),
            config: {
              systemInstruction:
                lane.roleInstruction ||
                'Provide a complete, clear response with full un-truncated code blocks where appropriate.',
            },
          });
          return {
            response: resp,
            extraSources: [] as Array<{ title: string; url: string }>,
          };
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isRetryable =
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('503');
          if (!isRetryable || attempt === 2) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, attempt === 0 ? 1800 : 3500));
        }
      }
      throw lastErr;
    };

    const formatLaneError = (reason: unknown): string => {
      const raw = reason instanceof Error ? reason.message : String(reason);
      if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
        return 'Quota rate limit reached for this lane right now. Wait a few seconds and retry.';
      }
      if (raw.includes('403') || raw.includes('API_KEY_INVALID')) {
        return 'Server AI key needs verification in Settings > Secrets.';
      }
      return raw.length > 220 ? `${raw.slice(0, 220)}...` : raw;
    };

    const settled = await Promise.allSettled(
      lanes.map(async (lane: ParallelLanePayload, idx: number) => {
        const { response, extraSources } = await callLaneWithRetry(lane, idx);

        const rawText = (response.text || '').trim();
        const parsed = parseMarkdownResponse(rawText);
        const grounded = extractGroundingSources(response);
        const sources = grounded.length > 0 ? grounded : extraSources;
        const now = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return {
          id: `lane-${lane.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          laneId: lane.id,
          laneName: lane.name,
          promptSent: lane.prompt.trim(),
          narrativeText: parsed.narrativeText,
          codeBlocks: parsed.codeBlocks,
          sources,
          capturedAt: now,
        };
      })
    );

    const results = settled.map((item, idx) => {
      const lane = lanes[idx];
      const now = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      if (item.status === 'fulfilled') {
        return item.value;
      }
      return {
        id: `lane-err-${lane.id}-${Date.now()}-${idx}`,
        laneId: lane.id,
        laneName: lane.name,
        promptSent: lane.prompt.trim(),
        narrativeText: '',
        codeBlocks: [],
        sources: [],
        error: formatLaneError(item.reason),
        capturedAt: now,
      };
    });

    res.json({ results });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OmniBridge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
