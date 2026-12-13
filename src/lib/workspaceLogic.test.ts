import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PARALLEL_LANES,
  buildArtifactFromPageElement,
  buildArtifactFromParallelResult,
  transferArtifactToCanvas,
} from './workspaceLogic';
import { validatePublicHttpUrl, normalizeInputUrl } from './urlSafety';
import {
  extractFromHtml,
  isBotChallengeHtml,
  parseDuckDuckGoHtml,
} from './htmlExtractor';
import { parseMarkdownResponse } from './markdownParser';

test('normalizeInputUrl prepends https:// for bare domains and leaves full URLs untouched', () => {
  assert.equal(normalizeInputUrl('en.wikipedia.org/wiki/AI'), 'https://en.wikipedia.org/wiki/AI');
  assert.equal(normalizeInputUrl('https://chatgpt.com'), 'https://chatgpt.com');
  assert.equal(normalizeInputUrl('http://example.com'), 'http://example.com');
});

test('validatePublicHttpUrl blocks private/loopback/metadata IPs and allows public domains & URLs', () => {
  assert.equal(validatePublicHttpUrl('https://en.wikipedia.org/wiki/AI').valid, true);
  assert.equal(validatePublicHttpUrl('developer.mozilla.org/en-US/').valid, true);
  assert.equal(validatePublicHttpUrl('http://127.0.0.1:3000').valid, false);
  assert.equal(validatePublicHttpUrl('http://localhost/admin').valid, false);
  assert.equal(validatePublicHttpUrl('http://169.254.169.254/latest').valid, false);
  assert.equal(validatePublicHttpUrl('http://192.168.1.10').valid, false);
  assert.equal(validatePublicHttpUrl('file:///etc/passwd').valid, false);
});

test('parseDuckDuckGoHtml extracts real links and decodes uddg targets', () => {
  const sampleHtml = `
    <div class="result">
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fdocs">Example Docs</a>
      <a class="result__snippet">Complete documentation snippet here.</a>
    </div>
  `;
  const parsed = parseDuckDuckGoHtml(sampleHtml);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].url, 'https://example.com/docs');
  assert.equal(parsed[0].title, 'Example Docs');
});

test('extractFromHtml pulls full code blocks, paragraphs, proxied images, and videos', () => {
  const samplePage = `
    <html>
      <head>
        <title>Sample Engineering Page</title>
        <meta name="description" content="Sample description" />
      </head>
      <body>
        <main>
          <p>This is a full paragraph explaining how cross-page media extraction works in OmniBridge.</p>
          <pre><code class="language-typescript">const x = 1;\nconsole.log(x);</code></pre>
          <img src="/assets/photo.png" alt="Diagram" />
          <video>
            <source src="https://cdn.example.com/demo.1080p.webm" type="video/webm" />
            <source src="https://cdn.example.com/demo.480p.webm" type="video/webm" />
            <source src="https://cdn.example.com/demo.mpd" type="application/dash+xml" />
          </video>
        </main>
      </body>
    </html>
  `;
  const result = extractFromHtml(samplePage, 'https://example.com/article');
  assert.equal(result.title, 'Sample Engineering Page');
  assert.equal(result.paragraphs.length, 1);
  assert.equal(result.codeBlocks[0].language, 'typescript');
  assert.ok(result.codeBlocks[0].code.includes('console.log(x);'));
  assert.equal(
    result.images[0].proxyUrl,
    '/api/proxy-media?url=https%3A%2F%2Fexample.com%2Fassets%2Fphoto.png'
  );
  assert.equal(result.videos.length, 1);
  assert.equal(result.videos[0].originalUrl, 'https://cdn.example.com/demo.480p.webm');
});

test('isBotChallengeHtml detects Cloudflare and JS challenge interstitials', () => {
  assert.equal(
    isBotChallengeHtml('<html><title>Just a moment...</title></html>'),
    true
  );
  assert.equal(
    isBotChallengeHtml('<html><script>fetch("/__rd_verify_abc")</script></html>'),
    true
  );
  assert.equal(
    isBotChallengeHtml('<html><body><p>Normal article content</p></body></html>'),
    false
  );
});

test('parseMarkdownResponse separates narrative prose and complete fenced code blocks', () => {
  const md = [
    'Here is the complete solution:',
    '```typescript',
    'export function add(a: number, b: number) {',
    '  return a + b;',
    '}',
    '```',
    'Use this helper across your app.',
  ].join('\n');

  const parsed = parseMarkdownResponse(md);
  assert.equal(parsed.codeBlocks.length, 1);
  assert.equal(parsed.codeBlocks[0].language, 'typescript');
  assert.ok(parsed.codeBlocks[0].code.includes('return a + b;'));
  assert.ok(parsed.narrativeText.includes('Here is the complete solution:'));
  assert.ok(parsed.narrativeText.includes('Use this helper across your app.'));
});

test('granular Page B to Page A transfer helpers and canvas deduplication work properly', () => {
  const page = extractFromHtml(
    '<html><head><title>MDN Fetch</title></head><body><p>Fetch provides a generic definition of Request and Response objects for modern browsers.</p><pre><code class="language-js">fetch("/api/data");</code></pre><img src="https://example.com/chart.png" alt="Flow" /></body></html>',
    'https://developer.mozilla.org/fetch'
  );

  const textItem = buildArtifactFromPageElement({
    page,
    kind: 'text',
    itemKey: 't1',
    text: page.paragraphs[0],
  });
  const codeItem = buildArtifactFromPageElement({
    page,
    kind: 'code',
    itemKey: 'c1',
    codeBlock: page.codeBlocks[0],
  });
  const aiItem = buildArtifactFromParallelResult({
    id: 'lane-res-1',
    laneId: DEFAULT_PARALLEL_LANES[0].id,
    laneName: DEFAULT_PARALLEL_LANES[0].name,
    promptSent: 'Explain Fetch API',
    narrativeText: 'Fetch API uses Promises.',
    codeBlocks: [],
    sources: [{ title: 'MDN', url: 'https://developer.mozilla.org' }],
    capturedAt: '12:00 PM',
  });

  let canvas = transferArtifactToCanvas([], textItem);
  canvas = transferArtifactToCanvas(canvas, codeItem);
  canvas = transferArtifactToCanvas(canvas, aiItem);
  canvas = transferArtifactToCanvas(canvas, textItem);

  assert.equal(canvas.length, 3);
  assert.equal(canvas[0].id, textItem.id);
  assert.equal(canvas[1].kind, 'ai-response');
  assert.equal(canvas[2].kind, 'code');
});
