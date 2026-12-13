export type DetectedInputType = 'word_list' | 'article_passage';

export interface ParsedInputDetection {
  type: DetectedInputType;
  words: string[];
  rawText: string;
}

/**
 * Splits a pasted word list cleanly (newlines, commas, semicolons, bullet points, numbered lists).
 */
export function parseWordList(raw: string): string[] {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((line) =>
      line
        .replace(/^[-*•\d.)\]]+\s*/, '')
        .replace(/\s*\(.*?\)\s*/g, ' ')
        .trim()
    )
    .filter((w) => w.length >= 2 && w.length <= 45 && /[a-zA-Z]/.test(w));

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const t of tokens) {
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(t);
    }
  }
  return unique;
}

/**
 * Auto-detects whether the user pasted a discrete list of words/phrases
 * or a full paragraph/article that requires AI extraction first.
 */
export function detectInputKind(raw: string): ParsedInputDetection {
  const trimmed = raw.trim();
  const lines = trimmed
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  // If multiple lines and average words per line <= 3.5, treat as word list
  const avgWordsPerLine =
    lines.length > 0
      ? lines.reduce((acc, l) => acc + l.split(/\s+/).length, 0) / lines.length
      : 0;

  const hasSentencePunctuation = /[.!?]\s+[A-Z]/.test(trimmed) || trimmed.split(/[.!?]/).length > 3;

  if (
    (lines.length >= 2 && avgWordsPerLine <= 3.5 && !hasSentencePunctuation) ||
    (lines.length === 1 && trimmed.includes(',') && avgWordsPerLine <= 25 && !/[.!?]/.test(trimmed)) ||
    (lines.length === 1 && trimmed.split(/\s+/).length <= 4)
  ) {
    return {
      type: 'word_list',
      words: parseWordList(trimmed),
      rawText: trimmed,
    };
  }

  return {
    type: 'article_passage',
    words: [],
    rawText: trimmed,
  };
}

/**
 * Fallback local keyword extractor when user parses a long passage without a Gemini key yet.
 */
export function extractCandidateWordsOffline(text: string, maxWords: number = 15): string[] {
  const stopWords = new Set([
    'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along', 'already', 'always',
    'among', 'another', 'around', 'because', 'before', 'being', 'below', 'between', 'could', 'doing',
    'during', 'every', 'first', 'found', 'great', 'having', 'however', 'important', 'large', 'might',
    'never', 'other', 'people', 'place', 'point', 'right', 'should', 'since', 'small', 'still',
    'study', 'their', 'there', 'these', 'thing', 'think', 'those', 'three', 'through', 'today',
    'under', 'until', 'using', 'where', 'which', 'while', 'without', 'world', 'would', 'years',
  ]);

  const matches = text.toLowerCase().match(/\b[a-z]{6,18}\b/g) ?? [];
  const freq = new Map<string, number>();
  for (const w of matches) {
    if (!stopWords.has(w)) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, maxWords)
    .map(([w]) => w);
}

export async function readUploadedTextFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
    return await file.text();
  }
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.default.extractRawText({ arrayBuffer });
    return result.value;
  }
  throw new Error('Định dạng không hỗ trợ. Vui lòng chọn tệp .txt hoặc .docx.');
}
