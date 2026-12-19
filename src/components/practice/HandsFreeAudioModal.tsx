import { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { speakEnglish, speakSmart, stopAllSpeech } from '../../services/audio';
import { LevelBadge } from '../common/LevelBadge';

export function HandsFreeAudioModal({ onClose }: { onClose: () => void }) {
  const { cards, criticalCards, dueCards, settings } = useApp();
  const [source, setSource] = useState<'critical' | 'due' | 'all'>(() =>
    criticalCards.length > 0 ? 'critical' : dueCards.length > 0 ? 'due' : 'all'
  );
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [stepLabel, setStepLabel] = useState('Sẵn sàng phát');

  const playlist = useMemo(() => {
    if (source === 'critical' && criticalCards.length > 0) return criticalCards;
    if (source === 'due' && dueCards.length > 0) return dueCards;
    return cards;
  }, [source, criticalCards, dueCards, cards]);

  const current = playlist[index] ?? playlist[0];
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => {
    return () => {
      stopAllSpeech();
    };
  }, []);

  useEffect(() => {
    if (!playing || !current) {
      stopAllSpeech();
      return;
    }

    let cancelled = false;
    const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const runSequence = async () => {
      setStepLabel('Đang đọc từ tiếng Anh (Lần 1)...');
      await speakSmart(current.word, {
        accent: settings.audio.accent,
        rate: settings.audio.rate,
        aiTtsEnabled: settings.audio.aiTtsEnabled,
        apiKey: settings.geminiApiKey,
      });
      if (cancelled || !playingRef.current) return;
      await sleepMs(450);

      setStepLabel('Đang đọc lại từ (Lần 2)...');
      await speakSmart(current.word, {
        accent: settings.audio.accent,
        rate: Math.max(0.75, settings.audio.rate - 0.15),
        aiTtsEnabled: settings.audio.aiTtsEnabled,
        apiKey: settings.geminiApiKey,
      });
      if (cancelled || !playingRef.current) return;
      await sleepMs(450);

      setStepLabel('Đang đọc nghĩa tiếng Việt...');
      await speakEnglish(current.meaningVi, { lang: 'vi-VN', rate: 1.0 });
      if (cancelled || !playingRef.current) return;
      await sleepMs(450);

      if (current.exampleEn) {
        setStepLabel('Đang đọc câu ví dụ...');
        await speakSmart(current.exampleEn, {
          accent: settings.audio.accent,
          rate: settings.audio.rate,
          aiTtsEnabled: settings.audio.aiTtsEnabled,
          apiKey: settings.geminiApiKey,
        });
        if (cancelled || !playingRef.current) return;
        await sleepMs(900);
      }

      if (!cancelled && playingRef.current) {
        setIndex((i) => (i + 1 >= playlist.length ? 0 : i + 1));
      }
    };

    runSequence();
    return () => {
      cancelled = true;
      stopAllSpeech();
    };
  }, [playing, index, current, playlist.length, settings.audio, settings.geminiApiKey]);

  const handleClose = () => {
    setPlaying(false);
    stopAllSpeech();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-6 text-white shadow-2xl md:p-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-cyan-400">
            <Headphones className="h-5 w-5" />
            <span className="text-sm font-extrabold">Nghe thụ động (Hands-free)</span>
          </div>
          <button
            onClick={handleClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Source selector */}
        <div className="mt-4 flex gap-2">
          {(
            [
              { id: 'critical', label: `Sắp quên (${criticalCards.length})`, disabled: criticalCards.length === 0 },
              { id: 'due', label: `Đến hạn (${dueCards.length})`, disabled: dueCards.length === 0 },
              { id: 'all', label: `Tất cả (${cards.length})`, disabled: cards.length === 0 },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              disabled={opt.disabled}
              onClick={() => {
                setSource(opt.id);
                setIndex(0);
              }}
              className={`flex-1 rounded-xl px-2.5 py-2 text-xs font-bold transition disabled:opacity-35 ${
                source === opt.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {current ? (
          <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-6 text-center">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <LevelBadge level={current.masteryLevel} compact />
              <span className="font-mono">
                {index + 1} / {playlist.length}
              </span>
            </div>

            <h3 className="mt-4 text-3xl font-extrabold tracking-tight">{current.word}</h3>
            <p className="mt-1 font-mono text-xs text-slate-400">
              {current.ipaUS} · {current.pos}
            </p>
            <p className="mt-4 text-base font-bold text-cyan-300">{current.meaningVi}</p>
            <p className="mt-2 text-xs text-slate-400">“{current.exampleEn}”</p>
            <div className="mt-4 flex flex-col items-center gap-2">
              {playing && (
                <div className="flex h-6 items-end justify-center gap-1.5" aria-hidden="true">
                  <span className="eq-bar-1 h-full w-1 rounded-full bg-cyan-400" />
                  <span className="eq-bar-2 h-full w-1 rounded-full bg-indigo-400" />
                  <span className="eq-bar-3 h-full w-1 rounded-full bg-cyan-300" />
                  <span className="eq-bar-4 h-full w-1 rounded-full bg-indigo-300" />
                  <span className="eq-bar-2 h-full w-1 rounded-full bg-cyan-400" />
                  <span className="eq-bar-1 h-full w-1 rounded-full bg-violet-400" />
                </div>
              )}
              <p className="text-[11px] font-semibold text-indigo-400">{stepLabel}</p>
            </div>
          </div>
        ) : (
          <p className="mt-6 text-center text-sm text-slate-400">Chưa có từ vựng để phát.</p>
        )}

        {/* Controls */}
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            disabled={playlist.length === 0}
            onClick={() => setIndex((i) => (i - 1 + playlist.length) % playlist.length)}
            className="rounded-2xl bg-slate-800 p-3 text-slate-200 hover:bg-slate-700"
            title="Từ trước"
          >
            <SkipBack className="h-5 w-5" />
          </button>

          <button
            disabled={playlist.length === 0}
            onClick={() => setPlaying((p) => !p)}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-500"
          >
            {playing ? <Pause className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6" />}
          </button>

          <button
            disabled={playlist.length === 0}
            onClick={() => setIndex((i) => (i + 1) % playlist.length)}
            className="rounded-2xl bg-slate-800 p-3 text-slate-200 hover:bg-slate-700"
            title="Từ tiếp theo"
          >
            <SkipForward className="h-5 w-5" />
          </button>

          <button
            disabled={playlist.length === 0}
            onClick={() => {
              setPlaying(false);
              setTimeout(() => setPlaying(true), 60);
            }}
            className="rounded-2xl bg-slate-800 p-3 text-slate-200 hover:bg-slate-700"
            title="Đọc lại từ này"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
