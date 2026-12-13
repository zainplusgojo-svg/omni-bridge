import * as cheerio from 'cheerio';

export interface ParsedSearchResult {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
}

export interface ExtractedWebPayload {
  url: string;
  title: string;
  description: string;
  paragraphs: string[];
  codeBlocks: Array<{ language: string; code: string }>;
  images: Array<{ originalUrl: string; proxyUrl: string; alt: string }>;
  videos: Array<{ originalUrl: string; proxyUrl: string; mimeType: string }>;
}

export function resolveAbsoluteUrl(baseUrl: string, maybeRelative: string): string | null {
  const clean = maybeRelative.trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('javascript:')) {
    return null;
  }
  try {
    const resolved = new URL(clean, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

export function decodeDuckDuckGoHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed) return '';
  try {
    const full = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
    const parsed = new URL(full, 'https://html.duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) return uddg;
    if (full.startsWith('http://') || full.startsWith('https://')) {
      return full;
    }
  } catch {
    // fallback below
  }
  return trimmed;
}

export function parseDuckDuckGoHtml(html: string, limit = 10): ParsedSearchResult[] {
  const $ = cheerio.load(html);
  const results: ParsedSearchResult[] = [];

  $('.result, .web-result').each((_idx, el) => {
    if (results.length >= limit) return;
    const anchor = $(el).find('a.result__a').first();
    const title = anchor.text().replace(/\s+/g, ' ').trim();
    const rawHref = anchor.attr('href') || '';
    const targetUrl = decodeDuckDuckGoHref(rawHref);
    const snippet = $(el).find('.result__snippet').first().text().replace(/\s+/g, ' ').trim();

    if (title && targetUrl.startsWith('http')) {
      results.push({
        title,
        url: targetUrl,
        displayUrl: targetUrl.replace(/^https?:\/\//, '').slice(0, 72),
        snippet: snippet || 'Web search result ready for full text, code, and media extraction.',
      });
    }
  });

  return results;
}

export function isBotChallengeHtml(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    lower.includes('__rd_verify_') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('<title>just a moment...</title>') ||
    lower.includes('enable javascript and cookies to continue')
  );
}

export function extractFromHtml(html: string, pageUrl: string): ExtractedWebPayload {
  const $ = cheerio.load(html);

  const title =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').first().text().trim() ||
    pageUrl;

  const description =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';

  const paragraphs: string[] = [];
  const seenText = new Set<string>();
  $('article p, main p, p').each((_idx, el) => {
    if (paragraphs.length >= 20) return;
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length >= 35 && !seenText.has(txt)) {
      seenText.add(txt);
      paragraphs.push(txt);
    }
  });

  const codeBlocks: Array<{ language: string; code: string }> = [];
  const seenCode = new Set<string>();
  $('pre').each((_idx, el) => {
    if (codeBlocks.length >= 20) return;
    const codeEl = $(el).find('code').first();
    const rawCode = (codeEl.length ? codeEl.text() : $(el).text()).replace(/\r\n/g, '\n').trim();
    if (rawCode.length >= 10 && !seenCode.has(rawCode)) {
      seenCode.add(rawCode);
      const className = codeEl.attr('class') || $(el).attr('class') || '';
      const langMatch = className.match(/language-([a-z0-9_+-]+)/i);
      codeBlocks.push({
        language: langMatch ? langMatch[1].toLowerCase() : 'code',
        code: rawCode,
      });
    }
  });

  const images: Array<{ originalUrl: string; proxyUrl: string; alt: string }> = [];
  const seenImgs = new Set<string>();
  const addImage = (rawSrc: string | undefined, alt: string) => {
    if (!rawSrc || images.length >= 16) return;
    const abs = resolveAbsoluteUrl(pageUrl, rawSrc);
    if (!abs || seenImgs.has(abs)) return;
    if (abs.includes('1x1') || abs.includes('pixel')) return;
    seenImgs.add(abs);
    images.push({
      originalUrl: abs,
      proxyUrl: `/api/proxy-media?url=${encodeURIComponent(abs)}`,
      alt: alt.trim() || title,
    });
  };

  addImage($('meta[property="og:image"]').attr('content'), title);
  $('img').each((_idx, el) => {
    const w = Number($(el).attr('width'));
    const h = Number($(el).attr('height'));
    if ((w > 0 && w < 32) || (h > 0 && h < 32)) return;
    const src = $(el).attr('src') || $(el).attr('data-src');
    const alt = $(el).attr('alt') || title;
    addImage(src, alt);
  });

  const videos: Array<{ originalUrl: string; proxyUrl: string; mimeType: string }> = [];
  const seenVideos = new Set<string>();
  const isPlayableVideoUrl = (url: string, mime = ''): boolean => {
    const lowerUrl = url.toLowerCase();
    const lowerMime = mime.toLowerCase();
    if (
      lowerUrl.includes('.mpd') ||
      lowerUrl.includes('.m3u8') ||
      lowerMime.includes('dash') ||
      lowerMime.includes('mpegurl')
    ) {
      return false;
    }
    return true;
  };

  const scoreVideoCandidate = (url: string, mime = ''): number => {
    const lower = url.toLowerCase();
    let score = 0;
    if (lower.endsWith('.mp4') || mime.includes('mp4')) score += 40;
    else if (lower.endsWith('.webm') || mime.includes('webm')) score += 30;
    else if (lower.endsWith('.mov')) score += 10;

    if (lower.includes('480p')) score += 20;
    else if (lower.includes('360p')) score += 18;
    else if (lower.includes('240p')) score += 14;
    else if (lower.includes('720p')) score += 10;
    else if (lower.includes('1080p')) score -= 10; // avoid multi-10MB streams when smaller exist
    return score;
  };

  const addVideo = (rawSrc: string | undefined, mimeType = 'video/mp4') => {
    if (!rawSrc || videos.length >= 6) return;
    const abs = resolveAbsoluteUrl(pageUrl, rawSrc);
    if (!abs || seenVideos.has(abs) || !isPlayableVideoUrl(abs, mimeType)) return;
    seenVideos.add(abs);
    videos.push({
      originalUrl: abs,
      proxyUrl: `/api/proxy-media?url=${encodeURIComponent(abs)}`,
      mimeType,
    });
  };

  addVideo($('meta[property="og:video"]').attr('content'));
  addVideo($('meta[property="og:video:secure_url"]').attr('content'));
  $('video').each((_idx, el) => {
    if (videos.length >= 6) return;
    const directSrc = $(el).attr('src');
    if (directSrc) {
      addVideo(directSrc);
      return;
    }

    const candidates: Array<{ src: string; mime: string; score: number }> = [];
    $(el)
      .find('source')
      .each((_sIdx, sEl) => {
        const src = $(sEl).attr('src');
        const mime = $(sEl).attr('type') || 'video/mp4';
        if (!src) return;
        const abs = resolveAbsoluteUrl(pageUrl, src);
        if (!abs || !isPlayableVideoUrl(abs, mime)) return;
        candidates.push({ src: abs, mime, score: scoreVideoCandidate(abs, mime) });
      });

    candidates.sort((a, b) => b.score - a.score);
    if (candidates[0]) {
      addVideo(candidates[0].src, candidates[0].mime);
    }
  });

  return {
    url: pageUrl,
    title,
    description,
    paragraphs,
    codeBlocks,
    images,
    videos,
  };
}
