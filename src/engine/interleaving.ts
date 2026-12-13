import type { GameMode, SessionItem, VocabCard } from '../types/vocab';
import { levenshteinDistance } from './grading';

function normalizeWord(w: string): string {
  return w.trim().toLowerCase();
}

function areSimilarWords(a: VocabCard, b: VocabCard): boolean {
  const wa = normalizeWord(a.word);
  const wb = normalizeWord(b.word);
  if (wa === wb) return true;

  // Synonym or confusable check
  const aRelated = new Set([...a.synonyms, ...a.confusables].map(normalizeWord));
  const bRelated = new Set([...b.synonyms, ...b.confusables].map(normalizeWord));
  if (aRelated.has(wb) || bRelated.has(wa)) return true;

  // Same 3-char prefix (when both >= 4 chars) or small edit distance
  if (wa.length >= 4 && wb.length >= 4 && wa.slice(0, 3) === wb.slice(0, 3)) {
    return true;
  }
  if (Math.min(wa.length, wb.length) >= 4 && levenshteinDistance(wa, wb) <= 2) {
    return true;
  }

  return false;
}

/**
 * Interleaving ordering:
 * - Mixes old & new words, alternates parts of speech (noun/verb/adj...),
 * - Heavy penalty (+10/+8) for placing synonyms or visually similar words adjacent.
 */
export function interleaveCards(cards: VocabCard[]): VocabCard[] {
  if (cards.length <= 2) return [...cards];

  const remaining = [...cards];
  // Start with a card that has high urgency (low stability / new / earliest due)
  remaining.sort((a, b) => a.srs.nextReviewAt - b.srs.nextReviewAt);

  const ordered: VocabCard[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    const prev2 = ordered.length >= 2 ? ordered[ordered.length - 2] : null;

    let bestIdx = 0;
    let bestPenalty = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      let penalty = 0;

      // Avoid synonyms / confusables / look-alikes back-to-back
      if (areSimilarWords(prev, candidate)) {
        penalty += 12;
      }
      if (prev2 && areSimilarWords(prev2, candidate)) {
        penalty += 4;
      }

      // Alternate parts of speech
      if (candidate.pos === prev.pos) {
        penalty += 3;
      }

      // Alternate SRS phases (mix new & reviewing cards)
      if (prev2 && prev.srs.phase === prev2.srs.phase && candidate.srs.phase === prev.srs.phase) {
        penalty += 2;
      }

      // Slight preference for more overdue cards when penalties tie
      penalty += i * 0.01;

      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestIdx = i;
      }
    }

    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  return ordered;
}

export function mapLevelToSingleMode(level: number): Exclude<GameMode, 'speed_match'> {
  if (level <= 1) return 'flashcard';
  if (level === 3) return 'cloze';
  if (level === 4) return 'dictation';
  if (level >= 5) return 'sentence';
  return 'flashcard';
}

/**
 * Builds a Smart Mixed Session:
 * - Interleaves all cards first
 * - Groups Lv 2 cards into Speed Match blocks of 4–6 cards (borrowing safe distractors from allCards if < 4)
 * - Maps Lv 1 -> flashcard, Lv 3 -> cloze, Lv 4 -> dictation, Lv 5 -> sentence
 * - Intersperses Speed Match blocks smoothly among single-card items
 */
export function buildSmartMixedSession(
  dueCards: VocabCard[],
  allLibraryCards: VocabCard[]
): SessionItem[] {
  const ordered = interleaveCards(dueCards);
  const lv2Cards: VocabCard[] = [];
  const singles: Extract<SessionItem, { kind: 'single' }>[] = [];

  for (const card of ordered) {
    if (card.masteryLevel === 2) {
      lv2Cards.push(card);
    } else {
      singles.push({
        id: `item-${card.id}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'single',
        mode: mapLevelToSingleMode(card.masteryLevel),
        card,
      });
    }
  }

  // Group Lv 2 into batches of 4..6
  const matchBlocks: Extract<SessionItem, { kind: 'speed_match' }>[] = [];
  const BATCH_SIZE = 5;
  for (let i = 0; i < lv2Cards.length; i += BATCH_SIZE) {
    const chunk = lv2Cards.slice(i, i + BATCH_SIZE);
    const chunkIds = new Set(chunk.map((c) => c.id));
    const distractors: VocabCard[] = [];

    if (chunk.length < 4) {
      const needed = 4 - chunk.length;
      const pool = allLibraryCards.filter(
        (c) => !chunkIds.has(c.id) && !chunk.some((target) => areSimilarWords(target, c))
      );
      for (const candidate of pool.slice(0, needed)) {
        distractors.push(candidate);
      }
    }

    // If library overall has < 4 cards total, fall back to flashcard instead of broken match
    if (chunk.length + distractors.length < 2) {
      for (const card of chunk) {
        singles.push({
          id: `item-${card.id}-fb`,
          kind: 'single',
          mode: 'flashcard',
          card,
        });
      }
    } else {
      matchBlocks.push({
        id: `match-${i}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'speed_match',
        cards: chunk,
        distractors,
      });
    }
  }

  if (matchBlocks.length === 0) return singles;
  if (singles.length === 0) return matchBlocks;

  // Intersperse Speed Match blocks evenly inside singles
  const combined: SessionItem[] = [];
  const stride = Math.max(1, Math.floor(singles.length / (matchBlocks.length + 1)));
  let blockIdx = 0;

  for (let i = 0; i < singles.length; i++) {
    combined.push(singles[i]);
    if ((i + 1) % stride === 0 && blockIdx < matchBlocks.length) {
      combined.push(matchBlocks[blockIdx++]);
    }
  }
  while (blockIdx < matchBlocks.length) {
    combined.push(matchBlocks[blockIdx++]);
  }

  return combined;
}
