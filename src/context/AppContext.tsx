import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type {
  AppSettings,
  Badge,
  ChestReward,
  Deck,
  LearningContext,
  Rating,
  SessionItem,
  UserProfile,
  VocabCard,
} from '../types/vocab';
import {
  computeMemoryHealth,
  isCardDue,
  scheduleNextReview,
} from '../engine/srs';
import { deriveMasteryLevel } from '../engine/mastery';
import { buildSmartMixedSession } from '../engine/interleaving';
import {
  calculateReviewXp,
  evaluateNewBadges,
  getLocalDateString,
  updateStreakForToday,
} from '../engine/gamification';
import { getFirebaseBundle } from '../services/firebase';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  deleteCardFromCloud,
  deleteDeckFromCloud,
  deleteLocalCard,
  deleteLocalDeck,
  loadLocalState,
  pullAndMergeCloudState,
  saveLocalCards,
  saveLocalDeck,
  saveLocalProfile,
  saveLocalSettings,
  syncCardsToCloud,
  syncDeckToCloud,
  syncProfileToCloud,
} from '../services/storage';
import { checkAndNotifyDueCards } from '../services/notifications';
import { buildSeedData } from '../data/seedData';
import { playSfx, speakSmart, subscribeSpeakingText } from '../services/audio';

export type ActiveTab = 'dashboard' | 'input' | 'practice' | 'library' | 'settings';

export interface ActiveSessionConfig {
  title: string;
  items: SessionItem[];
  isRescue?: boolean;
}

interface ToastItem {
  id: string;
  title: string;
  message: string;
  icon?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppContextValue {
  ready: boolean;
  nowMs: number;
  decks: Deck[];
  cards: VocabCard[];
  settings: AppSettings;
  profile: UserProfile;
  user: User | null;
  firebaseEnabled: boolean;
  syncing: boolean;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  activeSession: ActiveSessionConfig | null;
  startSession: (config: ActiveSessionConfig) => void;
  endSession: () => void;
  handsFreeOpen: boolean;
  setHandsFreeOpen: (open: boolean) => void;
  canInstallPwa: boolean;
  installPwa: () => Promise<void>;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;

  dueCards: VocabCard[];
  criticalCards: VocabCard[];
  todayReviewCount: number;
  getCardHealth: (card: VocabCard) => number;

  createDeck: (name: string, context: LearningContext, description?: string, color?: string) => Promise<Deck>;
  deleteDeck: (deckId: string) => Promise<void>;
  addCards: (newCards: VocabCard[]) => Promise<void>;
  updateCard: (card: VocabCard) => Promise<void>;
  deleteCard: (cardId: string) => Promise<void>;
  recordReview: (cardId: string, rating: Rating, combo: number) => Promise<{ updatedCard: VocabCard; xpEarned: number } | null>;
  claimChestReward: (reward: ChestReward) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  loadSampleData: () => Promise<number>;
  exportBackupJson: () => string;
  importBackupJson: (jsonStr: string) => Promise<number>;
  signInGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  speak: (text: string, overrideAccent?: 'en-US' | 'en-GB') => void;
  speakingText: string | null;
  triggerSfx: (kind: 'correct' | 'wrong' | 'combo' | 'flip' | 'chest') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<VocabCard[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);
  const [handsFreeOpen, setHandsFreeOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  const deepLinkHandledRef = useRef(false);
  const firebaseBundle = useMemo(() => getFirebaseBundle(), []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load initial IndexedDB state
  useEffect(() => {
    let mounted = true;
    loadLocalState().then((data) => {
      if (!mounted) return;
      setDecks(data.decks);
      setCards(data.cards);
      setSettings(data.settings);
      setProfile(data.profile);
      setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Apply Dark/Light theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Apply Reduced Motion preference class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
  }, [settings.reducedMotion]);

  // Subscribe to currently speaking audio text for live Equalizer UI
  useEffect(() => {
    return subscribeSpeakingText(setSpeakingText);
  }, []);

  // Real-time 60s ticker for Memory Decay Bar & notification reminders
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen for PWA install prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const installPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const getCardHealth = useCallback(
    (card: VocabCard) => computeMemoryHealth(card, nowMs, settings.sleep),
    [nowMs, settings.sleep]
  );

  const dueCards = useMemo(
    () => cards.filter((c) => isCardDue(c, nowMs)),
    [cards, nowMs]
  );

  const criticalCards = useMemo(
    () =>
      cards
        .filter((c) => c.srs.phase !== 'new' && computeMemoryHealth(c, nowMs, settings.sleep) < 30)
        .sort(
          (a, b) =>
            computeMemoryHealth(a, nowMs, settings.sleep) -
            computeMemoryHealth(b, nowMs, settings.sleep)
        ),
    [cards, nowMs, settings.sleep]
  );

  const todayReviewCount = useMemo(() => {
    const key = getLocalDateString(new Date(nowMs));
    return profile.dailyReviewCounts[key] ?? 0;
  }, [profile.dailyReviewCounts, nowMs]);

  // Handle PWA notification deep-links (?action=rescue | ?action=review) and SW OPEN_REVIEW messages
  const handleDeepAction = useCallback(
    (action: string | null) => {
      if (!action || cards.length === 0) return;
      if (action === 'rescue') {
        const pool = criticalCards.length > 0 ? criticalCards : dueCards;
        if (pool.length > 0) {
          setActiveSession({
            title:
              criticalCards.length > 0
                ? `Cứu Từ Sắp Quên (${criticalCards.length} từ <30% máu)`
                : 'Phiên Ôn Tập Thông Minh',
            items: buildSmartMixedSession(pool, cards),
            isRescue: criticalCards.length > 0,
          });
        }
      } else if (action === 'review') {
        const pool = dueCards.length > 0 ? dueCards : cards.slice(0, 8);
        setActiveSession({
          title: 'Phiên Ôn Tập Thông Minh',
          items: buildSmartMixedSession(pool, cards),
        });
      }
    },
    [cards, criticalCards, dueCards]
  );

  useEffect(() => {
    if (!ready || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action) {
      handleDeepAction(action);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [ready, handleDeepAction]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onSwMsg = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_REVIEW') {
        const urlStr = String(event.data.url || '');
        const idx = urlStr.indexOf('?');
        const params = new URLSearchParams(idx >= 0 ? urlStr.slice(idx) : '');
        handleDeepAction(params.get('action') || 'review');
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMsg);
  }, [handleDeepAction]);

  useEffect(() => {
    if (!ready) return;
    checkAndNotifyDueCards({
      cards,
      sleep: settings.sleep,
      enabled: settings.notifications.enabled,
      lastNotifiedAt: settings.notifications.lastNotifiedAt,
      onNotified: (ts) => {
        setSettings((prev) => {
          const next = {
            ...prev,
            notifications: { ...prev.notifications, lastNotifiedAt: ts },
          };
          saveLocalSettings(next);
          return next;
        });
      },
    });
  }, [ready, nowMs, cards, settings.sleep, settings.notifications.enabled, settings.notifications.lastNotifiedAt]);

  // Firebase Auth listener + cloud merge (including profile!)
  useEffect(() => {
    if (!firebaseBundle || !ready) return;
    const unsub = onAuthStateChanged(firebaseBundle.auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        setSyncing(true);
        try {
          const merged = await pullAndMergeCloudState(fbUser.uid, {
            decks,
            cards,
            profile,
          });
          setDecks(merged.decks);
          setCards(merged.cards);
          setProfile(merged.profile);
          pushToast({
            title: 'Đã đồng bộ Cloud',
            message: `Xin chào ${fbUser.displayName || fbUser.email}!`,
            icon: '☁️',
          });
        } catch {
          pushToast({
            title: 'Đồng bộ tạm gián đoạn',
            message: 'Dữ liệu vẫn được lưu an toàn trên thiết bị.',
            icon: '⚠️',
          });
        } finally {
          setSyncing(false);
        }
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseBundle, ready]);

  const createDeck = useCallback(
    async (
      name: string,
      context: LearningContext,
      description: string = '',
      color: string = '#4f46e5'
    ): Promise<Deck> => {
      const now = Date.now();
      const deck: Deck = {
        id: `deck-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        description: description.trim(),
        context,
        color,
        createdAt: now,
        updatedAt: now,
      };
      setDecks((prev) => [...prev, deck]);
      await saveLocalDeck(deck);
      if (user) await syncDeckToCloud(user.uid, deck);
      return deck;
    },
    [user]
  );

  const deleteDeck = useCallback(
    async (deckId: string) => {
      const toRemove = cards.filter((c) => c.deckId === deckId);
      setDecks((prev) => prev.filter((d) => d.id !== deckId));
      setCards((prev) => prev.filter((c) => c.deckId !== deckId));
      await deleteLocalDeck(deckId);
      for (const c of toRemove) await deleteLocalCard(c.id);
      if (user) {
        await deleteDeckFromCloud(user.uid, deckId);
        for (const c of toRemove) await deleteCardFromCloud(user.uid, c.id);
      }
    },
    [cards, user]
  );

  const addCards = useCallback(
    async (newCards: VocabCard[]) => {
      if (newCards.length === 0) return;
      setCards((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const c of newCards) map.set(c.id, c);
        return Array.from(map.values());
      });
      await saveLocalCards(newCards);
      if (user) await syncCardsToCloud(user.uid, newCards);
    },
    [user]
  );

  const updateCard = useCallback(
    async (card: VocabCard) => {
      const updated = { ...card, updatedAt: Date.now() };
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      await saveLocalCards([updated]);
      if (user) await syncCardsToCloud(user.uid, [updated]);
    },
    [user]
  );

  const deleteCard = useCallback(
    async (cardId: string) => {
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      await deleteLocalCard(cardId);
      if (user) await deleteCardFromCloud(user.uid, cardId);
    },
    [user]
  );

  const recordReview = useCallback(
    async (cardId: string, rating: Rating, combo: number) => {
      const target = cards.find((c) => c.id === cardId);
      if (!target) return null;

      const now = Date.now();
      const prevHealth = computeMemoryHealth(target, now, settings.sleep);
      const wasCritical = target.srs.phase !== 'new' && prevHealth < 30;

      const nextSrs = scheduleNextReview(target.srs, rating, now, settings.sleep);
      const nextLevel = deriveMasteryLevel(nextSrs, rating);

      const updatedCard: VocabCard = {
        ...target,
        srs: nextSrs,
        masteryLevel: nextLevel,
        updatedAt: now,
      };

      setCards((prev) => prev.map((c) => (c.id === cardId ? updatedCard : c)));
      await saveLocalCards([updatedCard]);
      if (user) await syncCardsToCloud(user.uid, [updatedCard]);

      const xpEarned = calculateReviewXp(rating, combo);
      const todayKey = getLocalDateString(new Date(now));
      let unlockedList: Badge[] = [];

      setProfile((prev) => {
        let next = updateStreakForToday(prev, todayKey);
        next = {
          ...next,
          xp: next.xp + xpEarned,
          totalReviews: next.totalReviews + 1,
          totalCorrect: next.totalCorrect + (rating >= 2 ? 1 : 0),
          totalRescued: (next.totalRescued ?? 0) + (wasCritical && rating >= 2 ? 1 : 0),
          bestCombo: Math.max(next.bestCombo, combo),
          dailyReviewCounts: {
            ...(next.dailyReviewCounts ?? {}),
            [todayKey]: (next.dailyReviewCounts?.[todayKey] ?? 0) + 1,
          },
        };
        unlockedList = evaluateNewBadges(next);
        if (unlockedList.length > 0) {
          const map = { ...next.unlockedBadges };
          for (const b of unlockedList) map[b.id] = b.unlockedAt || now;
          next = { ...next, unlockedBadges: map };
        }
        saveLocalProfile(next);
        if (user) syncProfileToCloud(user.uid, next);
        return next;
      });

      for (const b of unlockedList) {
        pushToast({
          title: `Mở khóa huy hiệu: ${b.title}`,
          message: b.description,
          icon: b.icon,
        });
      }

      setNowMs(now);
      return { updatedCard, xpEarned };
    },
    [cards, settings.sleep, user, pushToast]
  );

  const claimChestReward = useCallback(
    async (reward: ChestReward) => {
      const now = Date.now();
      let unlockedList: Badge[] = [];

      setProfile((prev) => {
        let next: UserProfile = {
          ...prev,
          xp: prev.xp + (reward.type === 'xp_bonus' ? reward.amount : 0),
          streakFreezes:
            prev.streakFreezes + (reward.type === 'streak_freeze' ? reward.amount : 0),
          chestsOpened: prev.chestsOpened + 1,
        };
        unlockedList = evaluateNewBadges(next);
        if (unlockedList.length > 0) {
          const map = { ...next.unlockedBadges };
          for (const b of unlockedList) map[b.id] = b.unlockedAt || now;
          next = { ...next, unlockedBadges: map };
        }
        saveLocalProfile(next);
        if (user) syncProfileToCloud(user.uid, next);
        return next;
      });

      for (const b of unlockedList) {
        pushToast({
          title: `Mở khóa huy hiệu: ${b.title}`,
          message: b.description,
          icon: b.icon,
        });
      }
    },
    [user, pushToast]
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...partial,
        reducedMotion: partial.reducedMotion ?? prev.reducedMotion ?? false,
        sleep: { ...prev.sleep, ...(partial.sleep ?? {}) },
        audio: { ...prev.audio, ...(partial.audio ?? {}) },
        notifications: { ...prev.notifications, ...(partial.notifications ?? {}) },
      };
      saveLocalSettings(next);
      return next;
    });
  }, []);

  const loadSampleData = useCallback(async () => {
    const seed = buildSeedData(Date.now());
    const existingDeckIds = new Set(decks.map((d) => d.id));
    const newDecks = seed.decks.filter((d) => !existingDeckIds.has(d.id));

    const existingWords = new Set(cards.map((c) => c.word.toLowerCase()));
    const newCards = seed.cards.filter((c) => !existingWords.has(c.word.toLowerCase()));

    for (const d of newDecks) {
      await saveLocalDeck(d);
      if (user) await syncDeckToCloud(user.uid, d);
    }
    if (newCards.length > 0) {
      await saveLocalCards(newCards);
      if (user) await syncCardsToCloud(user.uid, newCards);
    }

    setDecks((prev) => [...prev, ...newDecks]);
    setCards((prev) => [...prev, ...newCards]);

    pushToast({
      title: 'Đã nạp bộ từ mẫu!',
      message: `Thêm ${newCards.length} từ vựng chuẩn IELTS & Giao tiếp đủ Lv 1–5.`,
      icon: '✨',
    });
    return newCards.length;
  }, [decks, cards, user, pushToast]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify({ decks, cards, profile, exportedAt: Date.now() }, null, 2);
  }, [decks, cards, profile]);

  const importBackupJson = useCallback(async (jsonStr: string) => {
    const parsed = JSON.parse(jsonStr) as {
      decks?: Deck[];
      cards?: VocabCard[];
    };
    const incomingDecks = parsed.decks ?? [];
    const incomingCards = parsed.cards ?? [];

    for (const d of incomingDecks) await saveLocalDeck(d);
    if (incomingCards.length > 0) await saveLocalCards(incomingCards);

    setDecks((prev) => {
      const m = new Map(prev.map((d) => [d.id, d]));
      for (const d of incomingDecks) m.set(d.id, d);
      return Array.from(m.values());
    });
    setCards((prev) => {
      const m = new Map(prev.map((c) => [c.id, c]));
      for (const c of incomingCards) m.set(c.id, c);
      return Array.from(m.values());
    });

    return incomingCards.length;
  }, []);

  const signInGoogle = useCallback(async () => {
    if (!firebaseBundle) {
      pushToast({
        title: 'Chưa cấu hình Firebase',
        message: 'Ứng dụng đang chạy chế độ Local/Guest. Thêm VITE_FIREBASE_* vào .env để bật Cloud Sync.',
        icon: 'ℹ️',
      });
      return;
    }
    await signInWithPopup(firebaseBundle.auth, firebaseBundle.googleProvider);
  }, [firebaseBundle, pushToast]);

  const signOutGoogle = useCallback(async () => {
    if (!firebaseBundle) return;
    await signOut(firebaseBundle.auth);
  }, [firebaseBundle]);

  const speak = useCallback(
    (text: string, overrideAccent?: 'en-US' | 'en-GB') => {
      speakSmart(text, {
        accent: overrideAccent ?? settings.audio.accent,
        rate: settings.audio.rate,
        aiTtsEnabled: settings.audio.aiTtsEnabled,
        apiKey: settings.geminiApiKey,
      });
    },
    [settings.audio.accent, settings.audio.rate, settings.audio.aiTtsEnabled, settings.geminiApiKey]
  );

  const triggerSfx = useCallback(
    (kind: 'correct' | 'wrong' | 'combo' | 'flip' | 'chest') => {
      playSfx(kind, settings.audio);
    },
    [settings.audio]
  );

  const value: AppContextValue = {
    ready,
    nowMs,
    decks,
    cards,
    settings,
    profile,
    user,
    firebaseEnabled: Boolean(firebaseBundle),
    syncing,
    activeTab,
    setActiveTab,
    activeSession,
    startSession: (cfg) => setActiveSession(cfg),
    endSession: () => setActiveSession(null),
    handsFreeOpen,
    setHandsFreeOpen,
    canInstallPwa: Boolean(installPrompt),
    installPwa,
    toasts,
    dismissToast,
    pushToast,
    dueCards,
    criticalCards,
    todayReviewCount,
    getCardHealth,
    createDeck,
    deleteDeck,
    addCards,
    updateCard,
    deleteCard,
    recordReview,
    claimChestReward,
    updateSettings,
    loadSampleData,
    exportBackupJson,
    importBackupJson,
    signInGoogle,
    signOutGoogle,
    speak,
    speakingText,
    triggerSfx,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
