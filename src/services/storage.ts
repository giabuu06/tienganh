import { openDB, type IDBPDatabase } from 'idb';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type { AppSettings, Deck, UserProfile, VocabCard } from '../types/vocab';
import { DEFAULT_SLEEP_CONFIG } from '../engine/srs';
import { getFirebaseBundle } from './firebase';

const DB_NAME = 'vocabpulse-db';
const DB_VERSION = 2;

export interface CachedAudioEntry {
  key: string;
  dataBase64: string;
  mimeType: string;
  createdAt: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  theme: 'light',
  dailyGoal: 20,
  reducedMotion: false,
  sleep: DEFAULT_SLEEP_CONFIG,
  audio: {
    accent: 'en-US',
    rate: 1.0,
    sfxEnabled: true,
    aiTtsEnabled: true,
  },
  notifications: {
    enabled: false,
  },
};

export const DEFAULT_PROFILE: UserProfile = {
  xp: 0,
  streakDays: 0,
  streakFreezes: 1,
  lastStudyDate: null,
  totalReviews: 0,
  totalCorrect: 0,
  totalRescued: 0,
  bestCombo: 0,
  chestsOpened: 0,
  unlockedBadges: {},
  dailyReviewCounts: {},
};

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('decks')) {
          db.createObjectStore('decks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cards')) {
          db.createObjectStore('cards', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
        if (!db.objectStoreNames.contains('audioCache')) {
          db.createObjectStore('audioCache', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function loadLocalState(): Promise<{
  decks: Deck[];
  cards: VocabCard[];
  settings: AppSettings;
  profile: UserProfile;
}> {
  const db = await getDb();
  const [decks, cards, savedSettings, savedProfile] = await Promise.all([
    db.getAll('decks') as Promise<Deck[]>,
    db.getAll('cards') as Promise<VocabCard[]>,
    db.get('meta', 'settings') as Promise<AppSettings | undefined>,
    db.get('meta', 'profile') as Promise<UserProfile | undefined>,
  ]);

  return {
    decks: decks ?? [],
    cards: cards ?? [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...savedSettings,
      dailyGoal: savedSettings?.dailyGoal ?? DEFAULT_SETTINGS.dailyGoal,
      reducedMotion: savedSettings?.reducedMotion ?? false,
      sleep: { ...DEFAULT_SETTINGS.sleep, ...(savedSettings?.sleep ?? {}) },
      audio: { ...DEFAULT_SETTINGS.audio, ...(savedSettings?.audio ?? {}) },
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...(savedSettings?.notifications ?? {}),
      },
    },
    profile: {
      ...DEFAULT_PROFILE,
      ...savedProfile,
      totalRescued: savedProfile?.totalRescued ?? 0,
      unlockedBadges: savedProfile?.unlockedBadges ?? {},
      dailyReviewCounts: savedProfile?.dailyReviewCounts ?? {},
    },
  };
}

export async function getCachedAudio(key: string): Promise<CachedAudioEntry | undefined> {
  const db = await getDb();
  return (await db.get('audioCache', key)) as CachedAudioEntry | undefined;
}

export async function saveCachedAudio(entry: CachedAudioEntry): Promise<void> {
  const db = await getDb();
  await db.put('audioCache', entry);
}

export async function saveLocalDeck(deck: Deck): Promise<void> {
  const db = await getDb();
  await db.put('decks', deck);
}

export async function deleteLocalDeck(deckId: string): Promise<void> {
  const db = await getDb();
  await db.delete('decks', deckId);
}

export async function saveLocalCards(cards: VocabCard[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('cards', 'readwrite');
  for (const c of cards) {
    await tx.store.put(c);
  }
  await tx.done;
}

export async function deleteLocalCard(cardId: string): Promise<void> {
  const db = await getDb();
  await db.delete('cards', cardId);
}

export async function saveLocalSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', settings, 'settings');
}

export async function saveLocalProfile(profile: UserProfile): Promise<void> {
  const db = await getDb();
  await db.put('meta', profile, 'profile');
}

/* ==================== Cloud Sync (Firestore when signed in) ==================== */

export async function syncDeckToCloud(uid: string, deck: Deck): Promise<void> {
  const fb = getFirebaseBundle();
  if (!fb) return;
  await setDoc(doc(fb.db, 'users', uid, 'decks', deck.id), deck, { merge: true });
}

export async function deleteDeckFromCloud(uid: string, deckId: string): Promise<void> {
  const fb = getFirebaseBundle();
  if (!fb) return;
  await deleteDoc(doc(fb.db, 'users', uid, 'decks', deckId));
}

export async function syncCardsToCloud(uid: string, cards: VocabCard[]): Promise<void> {
  const fb = getFirebaseBundle();
  if (!fb || cards.length === 0) return;
  const batch = writeBatch(fb.db);
  for (const c of cards) {
    batch.set(doc(fb.db, 'users', uid, 'cards', c.id), c, { merge: true });
  }
  await batch.commit();
}

export async function deleteCardFromCloud(uid: string, cardId: string): Promise<void> {
  const fb = getFirebaseBundle();
  if (!fb) return;
  await deleteDoc(doc(fb.db, 'users', uid, 'cards', cardId));
}

export async function syncProfileToCloud(uid: string, profile: UserProfile): Promise<void> {
  const fb = getFirebaseBundle();
  if (!fb) return;
  await setDoc(doc(fb.db, 'users', uid, 'meta', 'profile'), profile, { merge: true });
}

function mergeProfiles(local: UserProfile, cloud: Partial<UserProfile> | undefined): UserProfile {
  if (!cloud) return local;
  const mergedBadges: Record<string, number> = {
    ...(cloud.unlockedBadges ?? {}),
    ...(local.unlockedBadges ?? {}),
  };
  for (const [k, v] of Object.entries(cloud.unlockedBadges ?? {})) {
    if (mergedBadges[k] !== undefined) {
      mergedBadges[k] = Math.min(mergedBadges[k], v);
    }
  }

  const mergedDaily: Record<string, number> = { ...(cloud.dailyReviewCounts ?? {}) };
  for (const [day, count] of Object.entries(local.dailyReviewCounts ?? {})) {
    mergedDaily[day] = Math.max(mergedDaily[day] ?? 0, count);
  }

  const latestDate =
    !local.lastStudyDate
      ? cloud.lastStudyDate ?? null
      : !cloud.lastStudyDate
      ? local.lastStudyDate
      : local.lastStudyDate >= cloud.lastStudyDate
      ? local.lastStudyDate
      : cloud.lastStudyDate;

  return {
    xp: Math.max(local.xp, cloud.xp ?? 0),
    streakDays: Math.max(local.streakDays, cloud.streakDays ?? 0),
    streakFreezes: Math.max(local.streakFreezes, cloud.streakFreezes ?? 1),
    lastStudyDate: latestDate,
    totalReviews: Math.max(local.totalReviews, cloud.totalReviews ?? 0),
    totalCorrect: Math.max(local.totalCorrect, cloud.totalCorrect ?? 0),
    totalRescued: Math.max(local.totalRescued, cloud.totalRescued ?? 0),
    bestCombo: Math.max(local.bestCombo, cloud.bestCombo ?? 0),
    chestsOpened: Math.max(local.chestsOpened, cloud.chestsOpened ?? 0),
    unlockedBadges: mergedBadges,
    dailyReviewCounts: mergedDaily,
  };
}

export async function pullAndMergeCloudState(
  uid: string,
  local: { decks: Deck[]; cards: VocabCard[]; profile: UserProfile }
): Promise<{ decks: Deck[]; cards: VocabCard[]; profile: UserProfile }> {
  const fb = getFirebaseBundle();
  if (!fb) return local;

  const [decksSnap, cardsSnap, profileSnap] = await Promise.all([
    getDocs(collection(fb.db, 'users', uid, 'decks')),
    getDocs(collection(fb.db, 'users', uid, 'cards')),
    getDoc(doc(fb.db, 'users', uid, 'meta', 'profile')),
  ]);

  const deckMap = new Map<string, Deck>();
  for (const d of local.decks) deckMap.set(d.id, d);
  decksSnap.forEach((docSnap) => {
    const cloud = docSnap.data() as Deck;
    const existing = deckMap.get(cloud.id);
    if (!existing || cloud.updatedAt >= existing.updatedAt) {
      deckMap.set(cloud.id, cloud);
    }
  });

  const cardMap = new Map<string, VocabCard>();
  for (const c of local.cards) cardMap.set(c.id, c);
  cardsSnap.forEach((docSnap) => {
    const cloud = docSnap.data() as VocabCard;
    const existing = cardMap.get(cloud.id);
    if (!existing || cloud.updatedAt >= existing.updatedAt) {
      cardMap.set(cloud.id, cloud);
    }
  });

  const mergedDecks = Array.from(deckMap.values());
  const mergedCards = Array.from(cardMap.values());
  const cloudProfile = profileSnap.exists()
    ? (profileSnap.data() as Partial<UserProfile>)
    : undefined;
  const mergedProfile = mergeProfiles(local.profile, cloudProfile);

  const db = await getDb();
  const txD = db.transaction('decks', 'readwrite');
  for (const d of mergedDecks) await txD.store.put(d);
  await txD.done;

  await saveLocalCards(mergedCards);
  await saveLocalProfile(mergedProfile);

  await syncCardsToCloud(uid, local.cards);
  for (const d of local.decks) await syncDeckToCloud(uid, d);
  await syncProfileToCloud(uid, mergedProfile);

  return {
    decks: mergedDecks,
    cards: mergedCards,
    profile: mergedProfile,
  };
}
