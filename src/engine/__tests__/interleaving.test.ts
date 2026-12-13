import { describe, expect, it } from 'vitest';
import { buildSmartMixedSession, interleaveCards } from '../interleaving';
import { createInitialSRS } from '../srs';
import type { PartOfSpeech, VocabCard } from '../../types/vocab';

function makeCard(
  id: string,
  word: string,
  pos: PartOfSpeech,
  masteryLevel: 1 | 2 | 3 | 4 | 5 = 1,
  synonyms: string[] = []
): VocabCard {
  const now = Date.now();
  return {
    id,
    deckId: 'd1',
    word,
    ipaUS: '',
    ipaUK: '',
    pos,
    meaningVi: `nghĩa ${word}`,
    definitionEn: `def ${word}`,
    context: 'ielts',
    collocations: [],
    exampleEn: `Example ${word}`,
    exampleVi: `Ví dụ ${word}`,
    mnemonic: { roots: '', story: '' },
    synonyms,
    confusables: [],
    clozeSentences: [{ id: 'c1', sentence: `Test ___ here.`, answer: word }],
    tags: [],
    srs: createInitialSRS(now),
    masteryLevel,
    createdAt: now,
    updatedAt: now,
  };
}

describe('Interleaving & Smart Mixed Session', () => {
  it('separates synonyms and look-alikes so they do not appear back-to-back', () => {
    const cards = [
      makeCard('1', 'ubiquitous', 'adj', 1, ['omnipresent']),
      makeCard('2', 'omnipresent', 'adj', 1, ['ubiquitous']),
      makeCard('3', 'mitigate', 'verb', 1),
      makeCard('4', 'resilience', 'noun', 1),
    ];

    const ordered = interleaveCards(cards);
    for (let i = 0; i < ordered.length - 1; i++) {
      const pair = [ordered[i].word, ordered[i + 1].word];
      expect(pair).not.toEqual(['ubiquitous', 'omnipresent']);
      expect(pair).not.toEqual(['omnipresent', 'ubiquitous']);
    }
  });

  it('groups Lv 2 cards into Speed Match blocks and maps Lv 1/3/4/5 to their modes', () => {
    const c1 = makeCard('1', 'ephemeral', 'adj', 1);
    const c2 = makeCard('2', 'pragmatic', 'adj', 2);
    const c3 = makeCard('3', 'alleviate', 'verb', 2);
    const c4 = makeCard('4', 'catalyst', 'noun', 3);
    const c5 = makeCard('5', 'scrutinize', 'verb', 4);
    const c6 = makeCard('6', 'ambiguous', 'adj', 5);
    const extra1 = makeCard('7', 'eloquent', 'adj', 3);
    const extra2 = makeCard('8', 'paradigm', 'noun', 4);

    const session = buildSmartMixedSession(
      [c1, c2, c3, c4, c5, c6],
      [c1, c2, c3, c4, c5, c6, extra1, extra2]
    );

    const matchBlock = session.find((s) => s.kind === 'speed_match');
    expect(matchBlock).toBeDefined();
    if (matchBlock && matchBlock.kind === 'speed_match') {
      expect(matchBlock.cards.map((c) => c.id).sort()).toEqual(['2', '3']);
      expect(matchBlock.cards.length + matchBlock.distractors.length).toBe(4);
    }

    const singles = session.filter((s) => s.kind === 'single');
    expect(singles.map((s) => s.mode).sort()).toEqual([
      'cloze',
      'dictation',
      'flashcard',
      'sentence',
    ]);
  });
});
