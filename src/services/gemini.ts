import { GoogleGenAI } from '@google/genai';
import type {
  ClozeItem,
  LearningContext,
  PartOfSpeech,
  VocabCard,
} from '../types/vocab';
import { createInitialSRS } from '../engine/srs';

const PACKAGER_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;
const EXTRACTOR_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
const TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;

const TRANSIENT_STATUS_CODES = new Set([503, 429, 500, 502, 504]);
const TRANSIENT_ERROR_PATTERN =
  /\b(503|429|500|502|504)\b|high demand|overloaded|unavailable|resource_exhausted|resource exhausted|rate limit|temporarily|try again/i;

export function isTransientCapacityError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const rec = err as { status?: unknown; code?: unknown; message?: unknown };
    if (typeof rec.status === 'number' && TRANSIENT_STATUS_CODES.has(rec.status)) {
      return true;
    }
    if (typeof rec.code === 'number' && TRANSIENT_STATUS_CODES.has(rec.code)) {
      return true;
    }
    if (typeof rec.message === 'string' && TRANSIENT_ERROR_PATTERN.test(rec.message)) {
      return true;
    }
  }
  const text = err instanceof Error ? err.message : String(err);
  return TRANSIENT_ERROR_PATTERN.test(text);
}

export async function runWithModelFallback<T>(
  models: readonly string[],
  invoke: (model: string) => Promise<T>,
  options: { retryDelayMs?: number } = {}
): Promise<T> {
  const retryDelayMs = options.retryDelayMs ?? 800;
  let lastTransientError: unknown = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await invoke(model);
      } catch (err) {
        if (!isTransientCapacityError(err)) {
          throw err;
        }
        lastTransientError = err;
        if (attempt === 0 && maxAttempts > 1 && retryDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
      }
    }
  }

  if (lastTransientError) {
    throw new Error(
      'Máy chủ Gemini đang quá tải tạm thời (503/429) trên cả model chính và model dự phòng. Bạn vui lòng chờ 15–30 giây rồi thử lại nhé.'
    );
  }
  throw new Error('Không có model Gemini khả dụng để xử lý yêu cầu.');
}

export interface ExtractedWordCandidate {
  word: string;
  pos: PartOfSpeech;
  reasonVi: string;
  levelTag: string;
}

export interface PackagedWordDraft {
  word: string;
  ipaUS: string;
  ipaUK: string;
  pos: PartOfSpeech;
  meaningVi: string;
  definitionEn: string;
  collocations: string[];
  exampleEn: string;
  exampleVi: string;
  mnemonic: {
    roots: string;
    story: string;
  };
  synonyms: string[];
  confusables: string[];
  clozeSentences: ClozeItem[];
}

export interface SentenceGradeResult {
  score: number; // 0..100
  isNatural: boolean;
  correctedSentence: string;
  feedbackVi: string;
  grammarNotes: string[];
}

export interface AIStoryResult {
  title: string;
  storyEn: string;
  storyVi: string;
  usedWords: string[];
  question: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

function getEffectiveApiKey(overrideKey?: string): string {
  const k = (overrideKey ?? import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
  return k;
}

function createClient(apiKey?: string): GoogleGenAI {
  const key = getEffectiveApiKey(apiKey);
  if (!key) {
    throw new Error(
      'Chưa có Gemini API Key. Hãy nhập key tại mục Cài đặt (hoặc cấu hình VITE_GEMINI_API_KEY).'
    );
  }
  return new GoogleGenAI({ apiKey: key });
}

function contextInstruction(context: LearningContext): string {
  if (context === 'ielts') {
    return 'IELTS Academic (ưu tiên văn phong học thuật, collocations band 7.5+, ví dụ sát đề thi Writing/Reading IELTS)';
  }
  if (context === 'thptqg') {
    return 'Ôn thi THPT Quốc Gia Việt Nam (ưu tiên nghĩa chuẩn chương trình phổ thông, cụm từ cố định, bẫy ngữ pháp/từ dễ nhầm)';
  }
  return 'Giao tiếp thực tế & Công sở (ưu tiên tự nhiên, ngắn gọn, dễ áp dụng nói chuyện hàng ngày)';
}

function parseJsonSafe<T>(text: string | null | undefined): T {
  if (!text) throw new Error('Gemini không trả về nội dung JSON.');
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function testGeminiConnection(apiKey: string): Promise<string> {
  const ai = createClient(apiKey);
  const res = await runWithModelFallback(EXTRACTOR_MODELS, (model) =>
    ai.interactions.create({
      model,
      input: 'Reply with OK',
      store: false,
    })
  );
  return res.output_text?.trim() || 'OK';
}

export async function extractWordsFromText(params: {
  text: string;
  context: LearningContext;
  maxWords?: number;
  apiKey?: string;
}): Promise<ExtractedWordCandidate[]> {
  const ai = createClient(params.apiKey);
  const limit = params.maxWords ?? 15;

  const response = await runWithModelFallback(EXTRACTOR_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Bạn là chuyên gia biên soạn từ vựng tiếng Anh cho người Việt. Hãy lọc ra các từ vựng hoặc cụm từ thực sự đáng học nhất từ đoạn văn bản đầu vào (bỏ qua từ quá cơ bản như the, is, and, good, make trừ khi nằm trong cụm thành ngữ đắt giá). Đưa từ về dạng nguyên thể (lemma) chuẩn.',
      input: `Ngữ cảnh học: ${contextInstruction(params.context)}.\nHãy chọn tối đa ${limit} từ/cụm từ đáng học nhất từ văn bản sau:\n\n${params.text.slice(0, 8000)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            candidates: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string' },
                  pos: {
                    type: 'string',
                    enum: ['noun', 'verb', 'adj', 'adv', 'phrase', 'prep', 'conj', 'other'],
                  },
                  reasonVi: { type: 'string' },
                  levelTag: { type: 'string' },
                },
                required: ['word', 'pos', 'reasonVi', 'levelTag'],
              },
            },
          },
          required: ['candidates'],
        },
      },
    })
  );

  const parsed = parseJsonSafe<{ candidates: ExtractedWordCandidate[] }>(response.output_text);
  return parsed.candidates ?? [];
}

export async function packageVocabBatch(params: {
  words: string[];
  context: LearningContext;
  deckId: string;
  apiKey?: string;
}): Promise<VocabCard[]> {
  const ai = createClient(params.apiKey);
  const wordList = params.words.map((w) => w.trim()).filter(Boolean);
  if (wordList.length === 0) return [];

  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction: `Bạn là AI đóng gói thẻ từ vựng tiếng Anh chuyên sâu cho người Việt.
Với mỗi từ được giao:
1. Nghĩa tiếng Việt sát ngữ cảnh (${contextInstruction(params.context)}).
2. Phiên âm IPA chuẩn Anh-Mỹ (ipaUS) và Anh-Anh (ipaUK).
3. 2–3 Collocations đắt giá.
4. 1 câu ví dụ tự nhiên kèm bản dịch tiếng Việt mượt.
5. Mẹo ghi nhớ (Mnemonic): tách tiền tố/gốc từ/hậu tố nếu có (roots) + câu chuyện liên tưởng hoặc hình ảnh hài hước dễ nhớ (story).
6. 2–3 từ đồng nghĩa (synonyms) và 1–2 từ dễ nhầm mặt chữ/nghĩa (confusables) để phục vụ thuật toán học xen kẽ.
7. Đúng 2 câu Cloze Deletion hoàn toàn mới (dùng ký hiệu ___ cho chỗ trống, và trường answer là dạng từ chia đúng ngữ pháp trong câu đó, ví dụ số nhiều hoặc quá khứ).`,
      input: `Đóng gói danh sách từ sau thành thẻ từ vựng JSON: ${JSON.stringify(wordList)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            cards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string' },
                  ipaUS: { type: 'string' },
                  ipaUK: { type: 'string' },
                  pos: {
                    type: 'string',
                    enum: ['noun', 'verb', 'adj', 'adv', 'phrase', 'prep', 'conj', 'other'],
                  },
                  meaningVi: { type: 'string' },
                  definitionEn: { type: 'string' },
                  collocations: { type: 'array', items: { type: 'string' } },
                  exampleEn: { type: 'string' },
                  exampleVi: { type: 'string' },
                  mnemonic: {
                    type: 'object',
                    properties: {
                      roots: { type: 'string' },
                      story: { type: 'string' },
                    },
                    required: ['roots', 'story'],
                  },
                  synonyms: { type: 'array', items: { type: 'string' } },
                  confusables: { type: 'array', items: { type: 'string' } },
                  clozeSentences: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        sentence: { type: 'string' },
                        answer: { type: 'string' },
                        hint: { type: 'string' },
                      },
                      required: ['sentence', 'answer'],
                    },
                  },
                },
                required: [
                  'word',
                  'ipaUS',
                  'ipaUK',
                  'pos',
                  'meaningVi',
                  'definitionEn',
                  'collocations',
                  'exampleEn',
                  'exampleVi',
                  'mnemonic',
                  'synonyms',
                  'confusables',
                  'clozeSentences',
                ],
              },
            },
          },
          required: ['cards'],
        },
      },
    })
  );

  const parsed = parseJsonSafe<{ cards: PackagedWordDraft[] }>(response.output_text);
  const now = Date.now();

  return (parsed.cards ?? []).map((draft, idx) => ({
    id: `card-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    deckId: params.deckId,
    word: draft.word.trim(),
    ipaUS: draft.ipaUS,
    ipaUK: draft.ipaUK,
    pos: draft.pos,
    meaningVi: draft.meaningVi,
    definitionEn: draft.definitionEn,
    context: params.context,
    collocations: draft.collocations ?? [],
    exampleEn: draft.exampleEn,
    exampleVi: draft.exampleVi,
    mnemonic: draft.mnemonic ?? { roots: '', story: '' },
    synonyms: draft.synonyms ?? [],
    confusables: draft.confusables ?? [],
    clozeSentences: (draft.clozeSentences ?? []).map((c, cIdx) => ({
      id: `cloze-${now}-${idx}-${cIdx}`,
      sentence: c.sentence.includes('___') ? c.sentence : `${c.sentence} (___)`,
      answer: c.answer || draft.word,
      hint: c.hint,
    })),
    tags: [params.context.toUpperCase()],
    srs: createInitialSRS(now),
    masteryLevel: 1,
    createdAt: now,
    updatedAt: now,
  }));
}

export async function generateExtraCloze(params: {
  card: VocabCard;
  apiKey?: string;
}): Promise<ClozeItem> {
  const ai = createClient(params.apiKey);
  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Tạo đúng 1 câu điền khuyết (Cloze) hoàn toàn mới bằng tiếng Anh cho từ mục tiêu. Dùng ___ cho vị trí cần điền và cung cấp đáp án chia đúng thì/số nhiều.',
      input: `Từ mục tiêu: "${params.card.word}" (${params.card.pos} - ${params.card.meaningVi}). Ngữ cảnh: ${contextInstruction(params.card.context)}.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sentence: { type: 'string' },
            answer: { type: 'string' },
            hint: { type: 'string' },
          },
          required: ['sentence', 'answer'],
        },
      },
    })
  );

  const parsed = parseJsonSafe<{ sentence: string; answer: string; hint?: string }>(
    response.output_text
  );
  return {
    id: `cloze-${Date.now()}`,
    sentence: parsed.sentence.includes('___') ? parsed.sentence : `${parsed.sentence} (___)`,
    answer: parsed.answer || params.card.word,
    hint: parsed.hint,
  };
}

export async function gradeUserSentence(params: {
  word: string;
  meaningVi: string;
  pos: PartOfSpeech;
  userSentence: string;
  apiKey?: string;
}): Promise<SentenceGradeResult> {
  const key = getEffectiveApiKey(params.apiKey);
  if (!key) {
    // Graceful offline heuristic fallback so Lv 5 still stays playable without API key
    const containsWord = params.userSentence
      .toLowerCase()
      .includes(params.word.toLowerCase().slice(0, Math.max(3, params.word.length - 2)));
    const wordsCount = params.userSentence.trim().split(/\s+/).length;
    const score = containsWord && wordsCount >= 5 ? 78 : 40;
    return {
      score,
      isNatural: containsWord && wordsCount >= 5,
      correctedSentence: params.userSentence.trim(),
      feedbackVi: containsWord
        ? 'Chế độ Offline (chưa nhập Gemini API Key): Câu có chứa từ mục tiêu và đủ độ dài cơ bản. Nhập Gemini Key trong Cài đặt để AI sửa ngữ pháp chi tiết!'
        : `Chế độ Offline: Chưa thấy bạn sử dụng từ "${params.word}" trong câu.`,
      grammarNotes: ['Gắn Gemini API Key để nhận phân tích ngữ pháp & độ tự nhiên chuẩn bản xứ.'],
    };
  }

  const ai = new GoogleGenAI({ apiKey: key });
  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Bạn là giám khảo IELTS & giáo viên tiếng Anh chấm câu tự đặt của học viên Việt Nam. Hãy chấm điểm 0–100 dựa trên: (1) dùng đúng từ mục tiêu về ngữ nghĩa và từ loại, (2) ngữ pháp chuẩn, (3) tự nhiên. Giải thích ngắn gọn, dễ hiểu bằng tiếng Việt.',
      input: `Từ mục tiêu: "${params.word}" (${params.pos} — ${params.meaningVi}).\nCâu học viên đặt: "${params.userSentence}"`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'number' },
            isNatural: { type: 'boolean' },
            correctedSentence: { type: 'string' },
            feedbackVi: { type: 'string' },
            grammarNotes: { type: 'array', items: { type: 'string' } },
          },
          required: ['score', 'isNatural', 'correctedSentence', 'feedbackVi', 'grammarNotes'],
        },
      },
    })
  );

  return parseJsonSafe<SentenceGradeResult>(response.output_text);
}

export async function generateAIStory(params: {
  cards: VocabCard[];
  apiKey?: string;
}): Promise<AIStoryResult> {
  const targetCards = params.cards.slice(0, 5);
  const words = targetCards.map((c) => c.word);
  const key = getEffectiveApiKey(params.apiKey);

  if (!key) {
    // Offline fallback mini-story weaving the reviewed words
    const joined = targetCards
      .map((c) => `**${c.word}** (${c.meaningVi})`)
      .join(', ');
    return {
      title: 'Mini Story (Chế độ Offline)',
      storyEn: `During a busy morning project review, our team decided to apply ${words.join(', ')} in real life. Every member practiced using **${words[0] || 'vocabulary'}** clearly so that communication stayed sharp and memorable.`,
      storyVi: `Trong buổi họp tổng kết dự án buổi sáng, cả nhóm quyết định vận dụng các từ ${joined} vào thực tế. Mọi người đều luyện sử dụng **${words[0] || 'từ vựng'}** thật rõ ràng để nhớ lâu hơn. (Nhập Gemini API Key trong Cài đặt để AI sáng tác truyện ngắn hấp dẫn & câu hỏi đọc hiểu riêng!)`,
      usedWords: words,
      question: `Từ "${words[0] || ''}" trong thẻ vừa học có nghĩa tiếng Việt là gì?`,
      options: [
        targetCards[0]?.meaningVi || 'Nghĩa chính xác',
        targetCards[1]?.meaningVi || 'Phương án gây nhiễu A',
        'Không liên quan đến ngữ cảnh',
        'Một danh từ chỉ thời tiết',
      ],
      correctIndex: 0,
      explanationVi: `"${words[0] || ''}" có nghĩa là "${targetCards[0]?.meaningVi || ''}".`,
    };
  }

  const ai = new GoogleGenAI({ apiKey: key });
  const vocabBrief = targetCards
    .map((c) => `${c.word} (${c.pos}: ${c.meaningVi})`)
    .join('; ');

  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Bạn là nhà văn viết truyện ngắn song ngữ giúp học viên ghi nhớ từ vựng tiếng Anh. Hãy dệt tất cả các từ mục tiêu vào 1 đoạn truyện ngắn thú vị (90–130 từ tiếng Anh), in đậm các từ mục tiêu bằng dấu **word** trong storyEn, kèm bản dịch tiếng Việt tự nhiên (storyVi) và 1 câu hỏi trắc nghiệm đọc hiểu 4 lựa chọn.',
      input: `Hãy dệt các từ sau thành 1 truyện ngắn: ${vocabBrief}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            storyEn: { type: 'string' },
            storyVi: { type: 'string' },
            usedWords: { type: 'array', items: { type: 'string' } },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctIndex: { type: 'number' },
            explanationVi: { type: 'string' },
          },
          required: [
            'title',
            'storyEn',
            'storyVi',
            'usedWords',
            'question',
            'options',
            'correctIndex',
            'explanationVi',
          ],
        },
      },
    })
  );

  return parseJsonSafe<AIStoryResult>(response.output_text);
}

export async function extractWordsFromImage(params: {
  base64Data: string;
  mimeType: string;
  context: LearningContext;
  maxWords?: number;
  apiKey?: string;
}): Promise<ExtractedWordCandidate[]> {
  const ai = createClient(params.apiKey);
  const limit = params.maxWords ?? 15;

  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Bạn là chuyên gia biên soạn từ vựng tiếng Anh cho người Việt. Hãy đọc văn bản trong ảnh chụp (trang sách, bài báo, đề thi hoặc ghi chú) và lọc ra các từ/cụm từ tiếng Anh đáng học nhất (đưa về dạng nguyên thể chuẩn).',
      input: [
        {
          type: 'text',
          text: `Ngữ cảnh học: ${contextInstruction(params.context)}. Hãy trích xuất và chọn tối đa ${limit} từ/cụm từ đáng học nhất trong ảnh này.`,
        },
        {
          type: 'image',
          data: params.base64Data,
          mime_type: params.mimeType,
        },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            candidates: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string' },
                  pos: {
                    type: 'string',
                    enum: ['noun', 'verb', 'adj', 'adv', 'phrase', 'prep', 'conj', 'other'],
                  },
                  reasonVi: { type: 'string' },
                  levelTag: { type: 'string' },
                },
                required: ['word', 'pos', 'reasonVi', 'levelTag'],
              },
            },
          },
          required: ['candidates'],
        },
      },
    })
  );

  const parsed = parseJsonSafe<{ candidates: ExtractedWordCandidate[] }>(response.output_text);
  return parsed.candidates ?? [];
}

export async function synthesizeSpeechGemini(params: {
  text: string;
  accent: 'en-US' | 'en-GB';
  apiKey?: string;
}): Promise<{ dataBase64: string; mimeType: string } | null> {
  const key = getEffectiveApiKey(params.apiKey);
  if (!key) return null;

  const ai = new GoogleGenAI({ apiKey: key });
  const voice = params.accent === 'en-GB' ? 'algenib' : 'achernar';

  const interaction = await runWithModelFallback(TTS_MODELS, (model) =>
    ai.interactions.create({
      model,
      input: params.text,
      store: false,
      response_modalities: ['audio'],
      generation_config: {
        speech_config: [{ voice, language: params.accent }],
      },
    })
  );

  if (interaction.output_audio?.data) {
    return {
      dataBase64: interaction.output_audio.data,
      mimeType: interaction.output_audio.mime_type || 'audio/wav',
    };
  }

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (part.type === 'audio' && part.data) {
          return {
            dataBase64: part.data,
            mimeType: part.mime_type || 'audio/wav',
          };
        }
      }
    }
  }

  return null;
}

export async function regenerateMnemonicForLeech(params: {
  card: VocabCard;
  apiKey?: string;
}): Promise<{ roots: string; story: string }> {
  const key = getEffectiveApiKey(params.apiKey);
  if (!key) {
    return {
      roots: params.card.mnemonic.roots || `Tách âm: ${params.card.word.toUpperCase()}`,
      story: `Mẹo tự tạo (Offline): Gắn "${params.card.word}" với câu chuyện quen thuộc của riêng bạn cho nghĩa "${params.card.meaningVi}".`,
    };
  }

  const ai = new GoogleGenAI({ apiKey: key });
  const response = await runWithModelFallback(PACKAGER_MODELS, (model) =>
    ai.interactions.create({
      model,
      system_instruction:
        'Học viên đã quên từ vựng này nhiều lần (Leech word). Hãy sáng tạo một mẹo ghi nhớ (Mnemonic) HOÀN TOÀN MỚI, cực kỳ hài hước, giàu hình ảnh hoặc liên tưởng âm thanh tiếng Việt sắc bén hơn để não nhớ ngay lập tức.',
      input: `Từ: "${params.card.word}" (${params.card.pos}) — Nghĩa: "${params.card.meaningVi}".\nMẹo cũ chưa hiệu quả: "${params.card.mnemonic.story}"`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            roots: { type: 'string' },
            story: { type: 'string' },
          },
          required: ['roots', 'story'],
        },
      },
    })
  );

  return parseJsonSafe<{ roots: string; story: string }>(response.output_text);
}
