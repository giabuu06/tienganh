import { useMemo, useState } from 'react';
import {
  Edit3,
  FolderPlus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { LearningContext, MasteryLevel, VocabCard } from '../../types/vocab';
import { createInitialSRS } from '../../engine/srs';
import { AudioButton } from '../common/AudioButton';
import { LevelBadge } from '../common/LevelBadge';
import { MemoryBar } from '../common/MemoryBar';

export function LibraryView() {
  const {
    decks,
    cards,
    getCardHealth,
    createDeck,
    deleteDeck,
    updateCard,
    deleteCard,
    pushToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [deckFilter, setDeckFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [onlyCritical, setOnlyCritical] = useState(false);

  const [editingCard, setEditingCard] = useState<VocabCard | null>(null);
  const [showNewDeck, setShowNewDeck] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');
  const [newDeckCtx, setNewDeckCtx] = useState<LearningContext>('ielts');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards
      .filter((c) => {
        if (deckFilter !== 'all' && c.deckId !== deckFilter) return false;
        if (levelFilter !== 'all' && c.masteryLevel !== Number(levelFilter)) return false;
        if (onlyCritical && (c.srs.phase === 'new' || getCardHealth(c) >= 30)) return false;
        if (
          q &&
          !c.word.toLowerCase().includes(q) &&
          !c.meaningVi.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => getCardHealth(a) - getCardHealth(b));
  }, [cards, deckFilter, levelFilter, onlyCritical, search, getCardHealth]);

  const handleCreateDeck = async () => {
    if (!newDeckName.trim()) return;
    await createDeck(newDeckName.trim(), newDeckCtx);
    setNewDeckName('');
    setShowNewDeck(false);
    pushToast({ title: 'Đã tạo bộ từ mới', message: newDeckName.trim(), icon: '📚' });
  };

  const handleSaveEdit = async () => {
    if (!editingCard) return;
    await updateCard(editingCard);
    setEditingCard(null);
    pushToast({ title: 'Đã cập nhật thẻ từ', message: editingCard.word, icon: '✅' });
  };

  const handleResetSrs = async (card: VocabCard) => {
    await updateCard({
      ...card,
      srs: createInitialSRS(Date.now()),
      masteryLevel: 1,
    });
    pushToast({
      title: 'Đã đặt lại tiến độ SRS',
      message: `"${card.word}" quay về Lv 1 (Mới gặp).`,
      icon: '🔄',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Kho từ vựng & Bộ từ</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Quản lý {cards.length} từ vựng xuyên suốt {decks.length} bộ từ (Decks).
          </p>
        </div>

        <button
          onClick={() => setShowNewDeck((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
        >
          <FolderPlus className="h-4 w-4" />
          Tạo Deck mới
        </button>
      </div>

      {showNewDeck && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
          <input
            type="text"
            value={newDeckName}
            onChange={(e) => setNewDeckName(e.target.value)}
            placeholder="Tên bộ từ mới..."
            className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-900"
          />
          <select
            value={newDeckCtx}
            onChange={(e) => setNewDeckCtx(e.target.value as LearningContext)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ielts">IELTS</option>
            <option value="communication">Giao tiếp</option>
            <option value="thptqg">THPTQG</option>
          </select>
          <button
            onClick={handleCreateDeck}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            Lưu Deck
          </button>
        </div>
      )}

      {/* Deck Pills with delete option */}
      {decks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setDeckFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              deckFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Tất cả ({cards.length})
          </button>
          {decks.map((d) => {
            const count = cards.filter((c) => c.deckId === d.id).length;
            const active = deckFilter === d.id;
            return (
              <div key={d.id} className="inline-flex items-center">
                <button
                  onClick={() => setDeckFilter(d.id)}
                  className={`rounded-l-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'border border-r-0 border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {d.name} ({count})
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`Xóa bộ từ "${d.name}" và toàn bộ ${count} từ bên trong?`)) {
                      deleteDeck(d.id);
                      if (deckFilter === d.id) setDeckFilter('all');
                    }
                  }}
                  title="Xóa Deck"
                  className={`rounded-r-full border px-2 py-1.5 text-xs transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-700 text-indigo-100 hover:bg-rose-600'
                      : 'border-slate-200 bg-white text-slate-400 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900"
          />
        </div>

        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">Mọi cấp độ</option>
          {([1, 2, 3, 4, 5] as MasteryLevel[]).map((lv) => (
            <option key={lv} value={lv}>
              Lv {lv}
            </option>
          ))}
        </select>

        <button
          onClick={() => setOnlyCritical((v) => !v)}
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
            onlyCritical
              ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          Chỉ từ &lt;30% máu
        </button>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
          Không có từ vựng nào khớp bộ lọc.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((card) => {
            const health = getCardHealth(card);
            return (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-lg font-extrabold">{card.word}</h4>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {card.pos}
                        </span>
                        <LevelBadge level={card.masteryLevel} />
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-400">
                        {card.ipaUS || card.ipaUK}
                      </p>
                    </div>
                    <AudioButton text={card.word} size="sm" />
                  </div>

                  <p className="mt-2.5 text-sm font-bold text-indigo-700 dark:text-indigo-300">
                    {card.meaningVi}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {card.exampleEn}
                  </p>
                  {card.mnemonic.story && (
                    <p className="mt-2 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                      💡 {card.mnemonic.story}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex-1">
                    <MemoryBar health={health} isNew={card.srs.phase === 'new'} />
                    {card.srs.phase === 'long_term' && (
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        FSRS Stability: {card.srs.stability} ngày · Độ khó: {card.srs.difficulty}/10
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setEditingCard(card)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                      title="Chỉnh sửa thẻ"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleResetSrs(card)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                      title="Đặt lại SRS về Lv 1"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Xóa từ "${card.word}"?`)) deleteCard(card.id);
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                      title="Xóa từ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Chỉnh sửa thẻ: {editingCard.word}</h3>
              <button
                onClick={() => setEditingCard(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div>
                <label className="text-xs font-bold text-slate-500">Nghĩa tiếng Việt</label>
                <input
                  value={editingCard.meaningVi}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, meaningVi: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">Câu ví dụ (EN)</label>
                <input
                  value={editingCard.exampleEn}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, exampleEn: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">Mẹo ghi nhớ (Mnemonic)</label>
                <textarea
                  rows={2}
                  value={editingCard.mnemonic.story}
                  onChange={(e) =>
                    setEditingCard({
                      ...editingCard,
                      mnemonic: { ...editingCard.mnemonic, story: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">
                  Collocations (cách nhau bằng dấu phẩy)
                </label>
                <input
                  value={editingCard.collocations.join(', ')}
                  onChange={(e) =>
                    setEditingCard({
                      ...editingCard,
                      collocations: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {/* Cloze editor */}
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-500">
                    Câu Cloze Deletion (Lv 3 — dùng ___ cho chỗ trống)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingCard({
                        ...editingCard,
                        clozeSentences: [
                          ...editingCard.clozeSentences,
                          {
                            id: `clz-${Date.now()}`,
                            sentence: `New example with ___ here.`,
                            answer: editingCard.word,
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                  >
                    <Plus className="h-3 w-3" />
                    Thêm câu
                  </button>
                </div>

                {editingCard.clozeSentences.map((clz, idx) => (
                  <div
                    key={clz.id}
                    className="space-y-1.5 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={clz.sentence}
                        onChange={(e) => {
                          const copy = [...editingCard.clozeSentences];
                          copy[idx] = { ...copy[idx], sentence: e.target.value };
                          setEditingCard({ ...editingCard, clozeSentences: copy });
                        }}
                        placeholder="Câu có ___"
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCard({
                            ...editingCard,
                            clozeSentences: editingCard.clozeSentences.filter(
                              (_, i) => i !== idx
                            ),
                          })
                        }
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                        title="Xóa câu"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={clz.answer}
                        onChange={(e) => {
                          const copy = [...editingCard.clozeSentences];
                          copy[idx] = { ...copy[idx], answer: e.target.value };
                          setEditingCard({ ...editingCard, clozeSentences: copy });
                        }}
                        placeholder="Đáp án chia dạng"
                        className="rounded-lg border border-slate-200 px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <input
                        value={clz.hint ?? ''}
                        onChange={(e) => {
                          const copy = [...editingCard.clozeSentences];
                          copy[idx] = { ...copy[idx], hint: e.target.value };
                          setEditingCard({ ...editingCard, clozeSentences: copy });
                        }}
                        placeholder="Gợi ý (VD: quá khứ đơn)"
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setEditingCard(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-slate-700"
              >
                Hủy
              </button>
              <button
                onClick={handleSaveEdit}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
