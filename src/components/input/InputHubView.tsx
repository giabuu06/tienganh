import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { LearningContext, PartOfSpeech, VocabCard } from '../../types/vocab';
import { createInitialSRS } from '../../engine/srs';
import {
  detectInputKind,
  extractCandidateWordsOffline,
  readUploadedTextFile,
} from '../../services/fileParser';
import {
  extractWordsFromImage,
  extractWordsFromText,
  packageVocabBatch,
  type ExtractedWordCandidate,
} from '../../services/gemini';
import { AudioButton } from '../common/AudioButton';

interface CandidateRow {
  word: string;
  selected: boolean;
  isDuplicate: boolean;
  mergeMode: 'skip' | 'merge';
  reasonVi?: string;
  levelTag?: string;
}

export function InputHubView() {
  const { decks, cards, settings, createDeck, addCards, updateCard, pushToast, setActiveTab } =
    useApp();

  const [inputMode, setInputMode] = useState<'ai' | 'manual'>('ai');
  const [rawInput, setRawInput] = useState('');
  const [imagePreview, setImagePreview] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    name: string;
  } | null>(null);

  const [selectedDeckId, setSelectedDeckId] = useState<string>(() => decks[0]?.id || '__new__');
  const [newDeckName, setNewDeckName] = useState('');
  const [context, setContext] = useState<LearningContext>('ielts');

  const [step, setStep] = useState<'input' | 'select_candidates' | 'done'>('input');
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [createdCards, setCreatedCards] = useState<VocabCard[]>([]);

  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual Offline Form state
  const [manualWord, setManualWord] = useState('');
  const [manualPos, setManualPos] = useState<PartOfSpeech>('noun');
  const [manualIpa, setManualIpa] = useState('');
  const [manualMeaning, setManualMeaning] = useState('');
  const [manualExampleEn, setManualExampleEn] = useState('');
  const [manualExampleVi, setManualExampleVi] = useState('');
  const [manualMnemonic, setManualMnemonic] = useState('');
  const [manualCloze, setManualCloze] = useState('');

  const existingMap = useMemo(() => {
    const m = new Map<string, VocabCard>();
    for (const c of cards) m.set(c.word.toLowerCase(), c);
    return m;
  }, [cards]);

  const detected = useMemo(() => detectInputKind(rawInput), [rawInput]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const content = await readUploadedTextFile(file);
      setRawInput(content);
      setImagePreview(null);
      pushToast({
        title: `Đã đọc file ${file.name}`,
        message: 'Hệ thống đã tự động nhận diện định dạng văn bản.',
        icon: '📄',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc tệp đã chọn.');
    }
    e.target.value = '';
  };

  const loadImageFile = (file: File) => {
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx < 0) return;
      const base64 = dataUrl.slice(commaIdx + 1);
      setImagePreview({
        base64,
        mimeType: file.type || 'image/jpeg',
        dataUrl,
        name: file.name || 'clipboard-image.png',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImageFile(file);
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          loadImageFile(file);
          pushToast({
            title: 'Đã dán ảnh từ Clipboard!',
            message: 'Bấm "Quét từ trong ảnh bằng AI" để trích xuất từ vựng.',
            icon: '🖼️',
          });
          return;
        }
      }
    }
  };

  const ensureDeckId = async (): Promise<string> => {
    if (selectedDeckId && selectedDeckId !== '__new__' && decks.some((d) => d.id === selectedDeckId)) {
      return selectedDeckId;
    }
    const title =
      newDeckName.trim() ||
      `Bộ từ ${context.toUpperCase()} (${new Date().toLocaleDateString('vi-VN')})`;
    const created = await createDeck(title, context, 'Tạo từ mục Nhập từ');
    setSelectedDeckId(created.id);
    return created.id;
  };

  const handleSaveManualCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const w = manualWord.trim();
    const m = manualMeaning.trim();
    if (!w || !m) {
      setErrorMsg('Vui lòng nhập ít nhất Từ tiếng Anh và Nghĩa tiếng Việt.');
      return;
    }

    const deckId = await ensureDeckId();
    const now = Date.now();
    const exEn = manualExampleEn.trim() || `We often use "${w}" in daily contexts.`;
    const clzSentence =
      manualCloze.trim() && manualCloze.includes('___')
        ? manualCloze.trim()
        : exEn.replace(new RegExp(`\\b${w}\\b`, 'i'), '___');

    const newCard: VocabCard = {
      id: `card-${now}-${Math.random().toString(36).slice(2, 7)}`,
      deckId,
      word: w,
      ipaUS: manualIpa.trim(),
      ipaUK: manualIpa.trim(),
      pos: manualPos,
      meaningVi: m,
      definitionEn: '',
      context,
      collocations: [],
      exampleEn: exEn,
      exampleVi: manualExampleVi.trim(),
      mnemonic: { roots: '', story: manualMnemonic.trim() },
      synonyms: [],
      confusables: [],
      clozeSentences: [
        {
          id: `cloze-${now}`,
          sentence: clzSentence.includes('___') ? clzSentence : `${clzSentence} (___)`,
          answer: w,
        },
      ],
      tags: [context.toUpperCase(), 'MANUAL'],
      srs: createInitialSRS(now),
      masteryLevel: 1,
      createdAt: now,
      updatedAt: now,
    };

    await addCards([newCard]);
    setManualWord('');
    setManualIpa('');
    setManualMeaning('');
    setManualExampleEn('');
    setManualExampleVi('');
    setManualMnemonic('');
    setManualCloze('');
    pushToast({
      title: `Đã thêm từ "${w}" (Offline)!`,
      message: 'Thẻ mới đã vào danh sách Lv 1 sẵn sàng ôn tập.',
      icon: '✅',
    });
  };

  const packageWordsInBatches = async (wordsToBuild: CandidateRow[]) => {
    const toCreate = wordsToBuild.filter((r) => r.selected && (!r.isDuplicate || r.mergeMode === 'merge'));
    if (toCreate.length === 0) {
      setErrorMsg('Không có từ mới nào được chọn để đóng gói.');
      return;
    }

    setErrorMsg(null);
    const deckId = await ensureDeckId();
    const BATCH_SIZE = 6;
    const total = toCreate.length;
    setProgress({ current: 0, total });
    setBusyMessage(`AI đang đóng gói 0/${total} thẻ từ đầy đủ...`);

    const allResultCards: VocabCard[] = [];
    const brandNewCards: VocabCard[] = [];

    try {
      for (let i = 0; i < toCreate.length; i += BATCH_SIZE) {
        const chunk = toCreate.slice(i, i + BATCH_SIZE);
        setBusyMessage(
          `AI đang phân tích IPA, Collocations, Mẹo nhớ & Cloze (${Math.min(
            i + chunk.length,
            total
          )}/${total})...`
        );
        const packaged = await packageVocabBatch({
          words: chunk.map((c) => c.word),
          context,
          deckId,
          apiKey: settings.geminiApiKey,
        });

        for (const card of packaged) {
          const existing = existingMap.get(card.word.toLowerCase());
          if (existing) {
            const merged: VocabCard = {
              ...existing,
              collocations: Array.from(new Set([...existing.collocations, ...card.collocations])),
              clozeSentences: [...existing.clozeSentences, ...card.clozeSentences].slice(0, 6),
              meaningVi: existing.meaningVi.includes(card.meaningVi)
                ? existing.meaningVi
                : `${existing.meaningVi}; ${card.meaningVi}`,
              updatedAt: Date.now(),
            };
            await updateCard(merged);
            allResultCards.push(merged);
          } else {
            brandNewCards.push(card);
            allResultCards.push(card);
          }
        }

        setProgress({ current: Math.min(i + chunk.length, total), total });
      }

      if (brandNewCards.length > 0) {
        await addCards(brandNewCards);
      }

      setCreatedCards(allResultCards);
      setStep('done');
      pushToast({
        title: `Đóng gói hoàn tất ${allResultCards.length} từ!`,
        message: 'Mỗi thẻ đã sẵn sàng IPA, Mẹo nhớ và câu Cloze.',
        icon: '✨',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini API.');
    } finally {
      setBusyMessage(null);
      setProgress(null);
    }
  };

  const handleAnalyzeInput = async () => {
    setErrorMsg(null);

    if (imagePreview) {
      setBusyMessage('Gemini Vision đang đọc ảnh và lọc từ vựng đáng học...');
      try {
        const extracted = await extractWordsFromImage({
          base64Data: imagePreview.base64,
          mimeType: imagePreview.mimeType,
          context,
          maxWords: 15,
          apiKey: settings.geminiApiKey,
        });
        const rows: CandidateRow[] = extracted.map((item) => {
          const dup = existingMap.has(item.word.toLowerCase());
          return {
            word: item.word,
            selected: !dup,
            isDuplicate: dup,
            mergeMode: 'skip',
            reasonVi: item.reasonVi,
            levelTag: item.levelTag,
          };
        });
        if (rows.length === 0) {
          setErrorMsg('Không tìm thấy từ vựng tiếng Anh nổi bật nào trong ảnh.');
          return;
        }
        setCandidates(rows);
        setStep('select_candidates');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi quét ảnh OCR.');
      } finally {
        setBusyMessage(null);
      }
      return;
    }

    if (!rawInput.trim()) {
      setErrorMsg('Hãy dán danh sách từ, đoạn văn, ảnh (Ctrl+V) hoặc tải file .txt/.docx.');
      return;
    }

    if (detected.type === 'word_list' && detected.words.length > 0) {
      const rows: CandidateRow[] = detected.words.map((w) => {
        const dup = existingMap.has(w.toLowerCase());
        return {
          word: w,
          selected: !dup,
          isDuplicate: dup,
          mergeMode: 'skip',
        };
      });

      const hasDups = rows.some((r) => r.isDuplicate);
      if (!hasDups) {
        await packageWordsInBatches(rows);
        return;
      }

      setCandidates(rows);
      setStep('select_candidates');
      return;
    }

    setBusyMessage('AI đang lọc các từ vựng đắt giá nhất trong văn bản...');
    try {
      const key = (settings.geminiApiKey || import.meta.env.VITE_GEMINI_API_KEY || '').trim();
      let extracted: ExtractedWordCandidate[] = [];

      if (key) {
        extracted = await extractWordsFromText({
          text: rawInput,
          context,
          maxWords: 15,
          apiKey: key,
        });
      } else {
        const offline = extractCandidateWordsOffline(rawInput, 12);
        extracted = offline.map((w) => ({
          word: w,
          pos: 'other',
          reasonVi: 'Lọc nhanh theo tần suất & độ dài (Offline)',
          levelTag: 'Auto',
        }));
      }

      const rows: CandidateRow[] = extracted.map((item) => {
        const dup = existingMap.has(item.word.toLowerCase());
        return {
          word: item.word,
          selected: !dup,
          isDuplicate: dup,
          mergeMode: 'skip',
          reasonVi: item.reasonVi,
          levelTag: item.levelTag,
        };
      });

      if (rows.length === 0) {
        setErrorMsg('Không tìm thấy từ vựng nổi bật nào trong đoạn văn vừa nhập.');
        return;
      }

      setCandidates(rows);
      setStep('select_candidates');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi trích xuất từ từ văn bản.');
    } finally {
      setBusyMessage(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">
            Nhập từ không ma sát (Zero-Friction Input)
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Dán danh sách từ, tải <code className="font-mono">.txt/.docx</code>, chụp/dán ảnh sách
            hoặc thêm nhanh thủ công không cần API Key.
          </p>
        </div>

        {/* Switch AI vs Manual Offline */}
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            onClick={() => {
              setInputMode('ai');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              inputMode === 'ai'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Nhập thông minh AI
          </button>
          <button
            onClick={() => {
              setInputMode('manual');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              inputMode === 'manual'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            Thêm thủ công (Offline)
          </button>
        </div>
      </div>

      {/* Config Bar: Deck + Learning Context */}
      <div className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-5 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Lưu vào Bộ từ (Deck)
          </label>
          <div className="mt-2 flex flex-col gap-2">
            <select
              value={selectedDeckId}
              onChange={(e) => setSelectedDeckId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.context.toUpperCase()})
                </option>
              ))}
              <option value="__new__">+ Tạo bộ từ mới...</option>
            </select>
            {(selectedDeckId === '__new__' || decks.length === 0) && (
              <input
                type="text"
                value={newDeckName}
                onChange={(e) => setNewDeckName(e.target.value)}
                placeholder="Tên bộ từ mới (VD: IELTS Reading Tuần 1)..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            )}
          </div>
        </div>

        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Ngữ cảnh học tập
          </label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'ielts', label: 'IELTS', sub: 'Học thuật 7.5+' },
                { id: 'communication', label: 'Giao tiếp', sub: 'Tự nhiên, công sở' },
                { id: 'thptqg', label: 'THPTQG', sub: 'Chuẩn đề thi' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setContext(opt.id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  context === opt.id
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950'
                }`}
              >
                <p className="text-sm font-bold">{opt.label}</p>
                <p className="text-[11px] opacity-75">{opt.sub}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* MANUAL MODE */}
      {inputMode === 'manual' && (
        <form
          onSubmit={handleSaveManualCard}
          className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="text-base font-bold">Thêm thẻ từ thủ công (Không cần Gemini Key)</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-500">Từ / Cụm từ tiếng Anh *</label>
              <input
                required
                value={manualWord}
                onChange={(e) => setManualWord(e.target.value)}
                placeholder="VD: resilient"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">Từ loại</label>
              <select
                value={manualPos}
                onChange={(e) => setManualPos(e.target.value as PartOfSpeech)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="noun">noun</option>
                <option value="verb">verb</option>
                <option value="adj">adj</option>
                <option value="adv">adv</option>
                <option value="phrase">phrase</option>
                <option value="other">other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500">Nghĩa tiếng Việt *</label>
              <input
                required
                value={manualMeaning}
                onChange={(e) => setManualMeaning(e.target.value)}
                placeholder="VD: kiên cường, mau hồi phục"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">Phiên âm IPA (tùy chọn)</label>
              <input
                value={manualIpa}
                onChange={(e) => setManualIpa(e.target.value)}
                placeholder="VD: /rɪˈzɪl.jənt/"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500">Câu ví dụ (EN)</label>
              <input
                value={manualExampleEn}
                onChange={(e) => setManualExampleEn(e.target.value)}
                placeholder="She remained resilient after the setback."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">Nghĩa ví dụ (VI)</label>
              <input
                value={manualExampleVi}
                onChange={(e) => setManualExampleVi(e.target.value)}
                placeholder="Cô ấy vẫn kiên cường sau biến cố."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500">Mẹo ghi nhớ</label>
              <input
                value={manualMnemonic}
                onChange={(e) => setManualMnemonic(e.target.value)}
                placeholder="Câu chuyện hoặc gốc từ..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">
                Câu Cloze điền khuyết (dùng ___)
              </label>
              <input
                value={manualCloze}
                onChange={(e) => setManualCloze(e.target.value)}
                placeholder="Teams must stay ___ under pressure."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Lưu thẻ vào Deck
            </button>
          </div>
        </form>
      )}

      {/* AI MODE STEP 1 */}
      {inputMode === 'ai' && step === 'input' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs md:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              <Wand2 className="h-3.5 w-3.5" />
              {imagePreview
                ? `Đã chọn ảnh OCR: ${imagePreview.name}`
                : rawInput.trim()
                ? detected.type === 'word_list'
                  ? `Nhận diện: Danh sách (${detected.words.length} từ)`
                  : 'Nhận diện: Đoạn văn / Bài báo (AI sẽ lọc từ)'
                : 'Tự nhận diện List từ, Bài báo hoặc Ảnh chụp (Ctrl+V)'}
            </span>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                File .txt/.docx
                <input
                  type="file"
                  accept=".txt,.md,.csv,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Camera className="h-3.5 w-3.5" />
                Quét ảnh / Camera
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {imagePreview ? (
            <div className="mt-4 rounded-2xl border border-indigo-200 bg-slate-50 p-4 dark:border-indigo-900 dark:bg-slate-950">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  <ImageIcon className="h-4 w-4" />
                  Ảnh trang sách / đề thi sẵn sàng quét OCR bằng Gemini Vision
                </span>
                <button
                  onClick={() => setImagePreview(null)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                >
                  <X className="h-3.5 w-3.5" />
                  Bỏ ảnh
                </button>
              </div>
              <img
                src={imagePreview.dataUrl}
                alt="OCR Preview"
                className="mt-3 max-h-64 w-auto rounded-xl border border-slate-200 object-contain dark:border-slate-800"
              />
            </div>
          ) : (
            <textarea
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              onPaste={handlePaste}
              rows={8}
              placeholder={`Ví dụ dán danh sách từ:\nexacerbate\ninevitable\ntake into account\n\nHoặc dán bài báo tiếng Anh, hoặc bấm Ctrl+V để dán thẳng ảnh chụp màn hình / trang sách!`}
              className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-4 font-sans text-sm leading-relaxed outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:bg-slate-950"
            />
          )}

          {busyMessage && (
            <div className="mt-4 space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{busyMessage}</span>
              </div>
              {progress && (
                <div className="h-2 overflow-hidden rounded-full bg-indigo-200 dark:bg-indigo-900">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{
                      width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setImagePreview(null);
                setRawInput('exacerbate\ninevitable\nfoster\nrepercussion\nviable');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400"
            >
              <FileText className="h-3.5 w-3.5" />
              Điền thử 5 từ mẫu IELTS
            </button>

            <button
              disabled={Boolean(busyMessage) || (!rawInput.trim() && !imagePreview)}
              onClick={handleAnalyzeInput}
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {imagePreview
                ? 'Quét từ trong ảnh bằng AI'
                : detected.type === 'article_passage'
                ? 'Lọc từ đáng học bằng AI'
                : 'Đóng gói thẻ ngay'}
            </button>
          </div>
        </div>
      )}

      {/* AI MODE STEP 2 */}
      {inputMode === 'ai' && step === 'select_candidates' && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                Chọn từ vựng để AI đóng gói ({candidates.filter((c) => c.selected).length}/
                {candidates.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Các từ đã có trong kho được đánh dấu sẵn &amp; mặc định bỏ qua (có thể chọn gộp thêm ví
                dụ mới).
              </p>
            </div>
            <button
              onClick={() => setStep('input')}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              ← Quay lại chỉnh đầu vào
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {candidates.map((row, idx) => (
              <div
                key={row.word}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 transition ${
                  row.selected
                    ? 'border-indigo-300 bg-indigo-50/50 dark:border-indigo-800 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-slate-50/50 opacity-75 dark:border-slate-800 dark:bg-slate-950/50'
                }`}
              >
                <label className="flex flex-1 cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setCandidates((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                selected: checked,
                                mergeMode: checked && item.isDuplicate ? 'merge' : item.mergeMode,
                              }
                            : item
                        )
                      );
                    }}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{row.word}</span>
                      {row.levelTag && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {row.levelTag}
                        </span>
                      )}
                      {row.isDuplicate && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Đã có trong kho
                        </span>
                      )}
                    </div>
                    {row.reasonVi && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {row.reasonVi}
                      </p>
                    )}
                  </div>
                </label>

                {row.isDuplicate && row.selected && (
                  <span className="rounded-lg bg-indigo-100 px-2 py-1 text-[10px] font-bold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                    Gộp ví dụ mới
                  </span>
                )}
              </div>
            ))}
          </div>

          {busyMessage && (
            <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{busyMessage}</span>
              </div>
              {progress && (
                <div className="h-2 overflow-hidden rounded-full bg-indigo-200 dark:bg-indigo-900">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{
                      width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              disabled={Boolean(busyMessage) || candidates.filter((c) => c.selected).length === 0}
              onClick={() => packageWordsInBatches(candidates)}
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Layers className="h-4 w-4" />
              Đóng gói {candidates.filter((c) => c.selected).length} thẻ bằng Gemini
            </button>
          </div>
        </div>
      )}

      {/* AI MODE STEP 3 */}
      {inputMode === 'ai' && step === 'done' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              <div>
                <h3 className="text-lg font-extrabold text-emerald-950 dark:text-emerald-100">
                  Đã đóng gói &amp; lưu {createdCards.length} thẻ từ thành công!
                </h3>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  Mỗi thẻ đã kèm IPA, Collocations, Mẹo nhớ Mnemonic và câu Cloze sẵn sàng ôn.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setRawInput('');
                  setImagePreview(null);
                  setCandidates([]);
                  setCreatedCards([]);
                  setStep('input');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Nhập thêm
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Check className="h-3.5 w-3.5" />
                Về Tổng quan
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {createdCards.map((card) => (
              <div
                key={card.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-lg font-extrabold">{card.word}</h4>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {card.pos}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">
                      US {card.ipaUS} · UK {card.ipaUK}
                    </p>
                  </div>
                  <AudioButton text={card.word} size="sm" label="Nghe" />
                </div>

                <p className="mt-3 text-sm font-bold text-indigo-700 dark:text-indigo-300">
                  {card.meaningVi}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  “{card.exampleEn}” — {card.exampleVi}
                </p>

                {card.mnemonic.story && (
                  <div className="mt-3 rounded-xl bg-amber-50/80 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <p className="font-bold">💡 Mẹo nhớ:</p>
                    {card.mnemonic.roots && (
                      <p className="mt-0.5 font-mono text-[11px] opacity-85">
                        Gốc từ: {card.mnemonic.roots}
                      </p>
                    )}
                    <p className="mt-1">{card.mnemonic.story}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
