export interface ParsedCodeBlock {
  language: string;
  code: string;
}

export interface ParsedMarkdownOutput {
  narrativeText: string;
  codeBlocks: ParsedCodeBlock[];
}

export function parseMarkdownResponse(rawText: string): ParsedMarkdownOutput {
  const codeBlocks: ParsedCodeBlock[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;

  const narrativeParts: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(rawText)) !== null) {
    const before = rawText.slice(lastIndex, match.index).trim();
    if (before) narrativeParts.push(before);

    const language = (match[1] || 'plaintext').trim().toLowerCase();
    const code = match[2].replace(/\r\n/g, '\n').trim();
    if (code) {
      codeBlocks.push({ language, code });
    }
    lastIndex = fenceRegex.lastIndex;
  }

  const tail = rawText.slice(lastIndex).trim();
  if (tail) narrativeParts.push(tail);

  return {
    narrativeText: narrativeParts.join('\n\n').trim() || rawText.trim(),
    codeBlocks,
  };
}
