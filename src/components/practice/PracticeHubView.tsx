import { useState } from 'react';
import {
  BookOpen,
  Flame,
  Gamepad2,
  Headphones,
  HeartPulse,
  Layers,
  PenTool,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildSmartMixedSession, interleaveCards } from '../../engine/interleaving';
import type { GameMode, SessionItem, VocabCard } from '../../types/vocab';

export function PracticeHubView() {
  const { decks, cards, dueCards, criticalCards, startSession, setActiveTab, setHandsFreeOpen } = useApp();
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');

  const scopedCards =
    selectedDeckId === 'all' ? cards : cards.filter((c) => c.deckId === selectedDeckId);

  const launchSingleMode = (mode: GameMode | 'ai_story', title: string) => {
    if (scopedCards.length === 0) return;
    const pool = interleaveCards(scopedCards).slice(0, 8);

    if (mode === 'speed_match') {
      const blocks: SessionItem[] = [];
      for (let i = 0; i < pool.length; i += 5) {
        const chunk = pool.slice(i, i + 5);
        const ids = new Set(chunk.map((c) => c.id));
        const distractors =
          chunk.length < 4
            ? cards.filter((c) => !ids.has(c.id)).slice(0, 4 - chunk.length)
            : [];
        blocks.push({
          id: `practice-sm-${i}`,
          kind: 'speed_match',
          cards: chunk,
          distractors,
        });
      }
      startSession({ title, items: blocks });
      return;
    }

    if (mode === 'ai_story') {
      // Launch a light review ending directly with AI Story (use sentence/flashcard + story)
      const subset = pool.slice(0, 5);
      const items: SessionItem[] = subset.map((c) => ({
        id: `practice-story-${c.id}`,
        kind: 'single',
        mode: 'flashcard',
        card: c,
      }));
      startSession({ title, items });
      return;
    }

    const items: SessionItem[] = pool.map((card: VocabCard) => ({
      id: `practice-${mode}-${card.id}`,
      kind: 'single',
      mode,
      card,
    }));
    startSession({ title, items });
  };

  if (cards.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <Gamepad2 className="mx-auto h-10 w-10 text-slate-400" />
        <h3 className="mt-3 text-lg font-bold">Chưa có từ vựng để luyện tập</h3>
        <p className="mt-1 text-sm text-slate-500">
          Hãy nạp bộ từ mẫu ở Tổng quan hoặc dán từ mới ở mục Nhập từ AI.
        </p>
        <button
          onClick={() => setActiveTab('dashboard')}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
        >
          Về Tổng quan
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Trung tâm Luyện tập</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Chơi theo phiên thông minh hỗn hợp hoặc chọn riêng từng chế độ Lv 1–Lv 5.
          </p>
        </div>

        <select
          value={selectedDeckId}
          onChange={(e) => setSelectedDeckId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">Tất cả Bộ từ ({cards.length} từ)</option>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({cards.filter((c) => c.deckId === d.id).length} từ)
            </option>
          ))}
        </select>
      </div>

      {/* Quick Smart Launchers */}
      <div className="grid gap-4 md:grid-cols-3">
        <button
          disabled={scopedCards.length === 0}
          onClick={() => {
            const target =
              dueCards.filter((c) => selectedDeckId === 'all' || c.deckId === selectedDeckId);
            const pool = target.length > 0 ? target : scopedCards.slice(0, 8);
            startSession({
              title: 'Smart Mixed Session',
              items: buildSmartMixedSession(pool, cards),
            });
          }}
          className="flex items-center justify-between rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-600 to-violet-600 p-5 text-left text-white shadow-lg transition hover:brightness-105 active:scale-[0.99]"
        >
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
              <Sparkles className="h-3 w-3" /> Đề xuất
            </span>
            <h3 className="mt-2 text-lg font-extrabold">Phiên Hỗn Hợp Thông Minh</h3>
            <p className="mt-0.5 text-xs text-indigo-100">
              Tự trộn Lv 1–5 + Interleaving chống nhiễu + AI Story cuối phiên
            </p>
          </div>
          <Flame className="h-9 w-9 shrink-0 opacity-90" />
        </button>

        <button
          disabled={criticalCards.length === 0}
          onClick={() =>
            startSession({
              title: `Cứu Từ Sắp Quên (${criticalCards.length} từ)`,
              items: buildSmartMixedSession(criticalCards, cards),
              isRescue: true,
            })
          }
          className="flex items-center justify-between rounded-3xl border border-rose-200 bg-rose-50 p-5 text-left transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40"
        >
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <HeartPulse className="h-3 w-3" /> {criticalCards.length} từ &lt;30% máu
            </span>
            <h3 className="mt-2 text-lg font-extrabold text-rose-950 dark:text-rose-100">
              Cứu Từ Sắp Quên
            </h3>
            <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
              Gom khẩn cấp các từ cạn năng lượng xuyên suốt mọi Deck
            </p>
          </div>
          <HeartPulse className="h-9 w-9 shrink-0 text-rose-600" />
        </button>

        <button
          disabled={scopedCards.length === 0}
          onClick={() => setHandsFreeOpen(true)}
          className="flex items-center justify-between rounded-3xl border border-cyan-200 bg-cyan-50 p-5 text-left transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cyan-900/60 dark:bg-cyan-950/40"
        >
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-cyan-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              <Headphones className="h-3 w-3" /> Podcast Mode
            </span>
            <h3 className="mt-2 text-lg font-extrabold text-cyan-950 dark:text-cyan-100">
              Nghe thụ động
            </h3>
            <p className="mt-0.5 text-xs text-cyan-800 dark:text-cyan-300">
              Đọc tự động Từ → Nghĩa → Ví dụ rảnh tay khi di chuyển
            </p>
          </div>
          <Headphones className="h-9 w-9 shrink-0 text-cyan-600" />
        </button>
      </div>

      {/* Individual 5 Modes */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            mode: 'flashcard' as const,
            lv: 'Lv 1 · Mới gặp',
            name: 'Smart Flashcard',
            desc: 'Lật thẻ 3D, nghe phát âm US/UK, xem mẹo nhớ Mnemonic & đánh giá 4 mức.',
            icon: Layers,
            color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60',
          },
          {
            mode: 'speed_match' as const,
            lv: 'Lv 2 · Quen mặt',
            name: 'Speed Match',
            desc: 'Ghép cặp Từ – Nghĩa dưới áp lực đếm ngược tăng phản xạ bỏ dịch thầm.',
            icon: Zap,
            color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60',
          },
          {
            mode: 'cloze' as const,
            lv: 'Lv 3 · Củng cố',
            name: 'Cloze Deletion',
            desc: 'Điền khuyết từ mục tiêu trong câu mới, kiểm tra chia thì & chính tả.',
            icon: PenTool,
            color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60',
          },
          {
            mode: 'dictation' as const,
            lv: 'Lv 4 · Khắc sâu',
            name: 'Dictation (Nghe & Viết)',
            desc: 'Chỉ nghe audio + nghĩa tiếng Việt, gõ chính tả & soi từng ký tự sai.',
            icon: Headphones,
            color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/60',
          },
          {
            mode: 'sentence' as const,
            lv: 'Lv 5 · Thành thạo',
            name: 'Đặt câu AI chấm',
            desc: 'Tự đặt câu giao tiếp/học thuật và nhận điểm 0–100 + sửa ngữ pháp từ Gemini.',
            icon: Sparkles,
            color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
          },
          {
            mode: 'ai_story' as const,
            lv: 'Lv 5 · Tổng kết',
            name: 'AI Story Ngữ Cảnh',
            desc: 'Ôn nhanh rồi để AI dệt 5 từ thành truyện ngắn song ngữ & câu hỏi đọc hiểu.',
            icon: BookOpen,
            color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60',
          },
        ].map((g) => {
          const Icon = g.icon;
          return (
            <button
              key={g.mode}
              disabled={scopedCards.length === 0}
              onClick={() => launchSingleMode(g.mode, `${g.lv}: ${g.name}`)}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-indigo-400 hover:shadow-md active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className={`rounded-xl p-2.5 ${g.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-400">{g.lv}</span>
                </div>
                <h4 className="mt-4 text-base font-extrabold">{g.name}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {g.desc}
                </p>
              </div>
              <span className="mt-4 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                Luyện chế độ này →
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
