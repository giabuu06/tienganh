import type { AudioSettings } from '../types/vocab';
import { getCachedAudio, saveCachedAudio } from './storage';
import { synthesizeSpeechGemini } from './gemini';

let cachedVoices: SpeechSynthesisVoice[] = [];
let audioCtx: AudioContext | null = null;
let currentHtmlAudio: HTMLAudioElement | null = null;
let currentSpeakingText: string | null = null;
let speechSeq = 0;
const speakingListeners = new Set<(text: string | null) => void>();

function setSpeakingText(text: string | null): void {
  if (currentSpeakingText === text) return;
  currentSpeakingText = text;
  speakingListeners.forEach((listener) => listener(text));
}

export function subscribeSpeakingText(listener: (text: string | null) => void): () => void {
  speakingListeners.add(listener);
  listener(currentSpeakingText);
  return () => {
    speakingListeners.delete(listener);
  };
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  cachedVoices = window.speechSynthesis.getVoices();
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    refreshVoices();
  };
}

export function stopAllSpeech(): void {
  speechSeq += 1;
  if (currentHtmlAudio) {
    currentHtmlAudio.pause();
    currentHtmlAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  setSpeakingText(null);
}

export function speakEnglish(
  text: string,
  options: { accent?: 'en-US' | 'en-GB'; rate?: number; lang?: string } = {}
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    const mySeq = ++speechSeq;
    if (currentHtmlAudio) {
      currentHtmlAudio.pause();
      currentHtmlAudio = null;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const trimmed = text.trim();
    const utter = new SpeechSynthesisUtterance(trimmed);
    const targetLang = options.lang ?? options.accent ?? 'en-US';
    utter.lang = targetLang;
    utter.rate = options.rate ?? 1.0;

    const voices = cachedVoices.length > 0 ? cachedVoices : refreshVoices();
    const preferred =
      voices.find((v) => v.lang === targetLang) ||
      voices.find((v) => v.lang.startsWith(targetLang.split('-')[0])) ||
      null;
    if (preferred) utter.voice = preferred;

    setSpeakingText(trimmed);
    const finish = () => {
      if (speechSeq === mySeq) {
        setSpeakingText(null);
      }
      resolve();
    };
    utter.onend = finish;
    utter.onerror = finish;
    synth.speak(utter);
  });
}

function playBase64Audio(
  dataBase64: string,
  mimeType: string,
  rate: number,
  speakingLabel: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const mySeq = ++speechSeq;
    if (currentHtmlAudio) {
      currentHtmlAudio.pause();
      currentHtmlAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const audio = new Audio(`data:${mimeType};base64,${dataBase64}`);
    audio.playbackRate = rate;
    currentHtmlAudio = audio;
    setSpeakingText(speakingLabel);
    audio.onended = () => {
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      if (speechSeq === mySeq) setSpeakingText(null);
      resolve();
    };
    audio.onerror = () => {
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      if (speechSeq === mySeq) setSpeakingText(null);
      reject(new Error('Audio playback failed'));
    };
    audio.play().catch((err) => {
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      if (speechSeq === mySeq) setSpeakingText(null);
      reject(err);
    });
  });
}

/**
 * Smart pronunciation:
 * 1) Checks IndexedDB audioCache first (0 cost, instant offline playback).
 * 2) If aiTtsEnabled + apiKey present, generates via gemini-3.8-flash-tts and caches it.
 * 3) Falls back seamlessly to Web Speech API whenever offline, disabled, or no key.
 */
export async function speakSmart(
  text: string,
  options: {
    accent?: 'en-US' | 'en-GB';
    rate?: number;
    aiTtsEnabled?: boolean;
    apiKey?: string;
  } = {}
): Promise<void> {
  const accent = options.accent ?? 'en-US';
  const rate = options.rate ?? 1.0;
  const trimmed = text.trim();
  if (!trimmed) return;

  const effectiveKey = (options.apiKey ?? import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();

  if (options.aiTtsEnabled) {
    const cacheKey = `${accent}::${trimmed.toLowerCase()}`;
    try {
      const cached = await getCachedAudio(cacheKey);
      if (cached) {
        await playBase64Audio(cached.dataBase64, cached.mimeType, rate, trimmed);
        return;
      }

      if (effectiveKey && trimmed.length <= 280) {
        const synthesized = await synthesizeSpeechGemini({
          text: trimmed,
          accent,
          apiKey: effectiveKey,
        });
        if (synthesized) {
          await saveCachedAudio({
            key: cacheKey,
            dataBase64: synthesized.dataBase64,
            mimeType: synthesized.mimeType,
            createdAt: Date.now(),
          });
          await playBase64Audio(synthesized.dataBase64, synthesized.mimeType, rate, trimmed);
          return;
        }
      }
    } catch {
      // Fallback transparently to Web Speech API
    }
  }

  await speakEnglish(trimmed, { accent, rate });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export type SfxKind = 'correct' | 'wrong' | 'combo' | 'flip' | 'chest';

export function playSfx(kind: SfxKind, settings?: Pick<AudioSettings, 'sfxEnabled'>): void {
  if (settings && !settings.sfxEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(gainVal, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration);
  };

  if (kind === 'flip') {
    playTone(420, 0, 0.06, 'triangle', 0.04);
  } else if (kind === 'correct') {
    playTone(523.25, 0, 0.12, 'sine', 0.08);
    playTone(659.25, 0.07, 0.16, 'sine', 0.08);
  } else if (kind === 'combo') {
    playTone(587.33, 0, 0.1, 'triangle', 0.08);
    playTone(783.99, 0.07, 0.1, 'triangle', 0.08);
    playTone(1046.5, 0.14, 0.2, 'triangle', 0.09);
  } else if (kind === 'wrong') {
    playTone(220, 0, 0.14, 'sawtooth', 0.06);
    playTone(185, 0.09, 0.18, 'sawtooth', 0.05);
  } else if (kind === 'chest') {
    playTone(523.25, 0, 0.12, 'triangle', 0.09);
    playTone(659.25, 0.09, 0.12, 'triangle', 0.09);
    playTone(783.99, 0.18, 0.14, 'triangle', 0.09);
    playTone(1046.5, 0.28, 0.35, 'sine', 0.11);
  }
}
