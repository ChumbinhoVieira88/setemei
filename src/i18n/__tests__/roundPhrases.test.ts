import { makeCard } from '../../game/deck';
import type { RoundResult } from '../../game/types';
import { roundPhrase, roundPhrases } from '../roundPhrases';

const result = (number: number, extra: Partial<RoundResult> = {}): RoundResult => ({
  number,
  order: ['a', 'b', 'c'],
  ranking: [
    { playerId: 'c', halves: 14, status: 'stood', cards: [makeCard('7', 'copas')] },
    { playerId: 'a', halves: 10, status: 'stood', cards: [makeCard('5', 'copas')] },
    { playerId: 'b', halves: 26, status: 'bust', cards: [makeCard('7', 'paus'), makeCard('6', 'paus')] },
  ],
  winners: ['c'],
  busted: ['b'],
  ...extra,
});
const list = (kind: keyof typeof roundPhrases): readonly string[] => roundPhrases[kind];

describe('frases do fim da ronda', () => {
  it('cada um recebe a frase do que lhe aconteceu', () => {
    const r = result(1);
    expect(list('lost')).toContain(roundPhrase('m', r, 'a')!.text);
    expect(list('bust')).toContain(roundPhrase('m', r, 'b')!.text);
    expect(list('won')).toContain(roundPhrase('m', r, 'c')!.text);
    expect([roundPhrase('m', r, 'a')!.shots, roundPhrase('m', r, 'c')!.shots]).toEqual([1, 0]);
  });

  it('ronda dupla vale 2 shots e quem ganha sem jogar tem frase própria', () => {
    const double = roundPhrase('m', result(2, { double: true }), 'a')!;
    expect(double.shots).toBe(2);
    expect(list('double')).toContain(double.text);
    const r = result(2);
    r.ranking[0] = { ...r.ranking[0], halves: 0, cards: [] };
    expect(list('walkover')).toContain(roundPhrase('m', r, 'c')!.text);
  });

  it('não muda na mesma ronda, não se repete na seguinte e ignora quem não jogou', () => {
    for (let n = 1; n < 20; n++) {
      const now = roundPhrase('m', result(n), 'a')!.text;
      expect(roundPhrase('m', result(n), 'a')!.text).toBe(now);
      expect(roundPhrase('m', result(n + 1), 'a')!.text).not.toBe(now);
    }
    expect(roundPhrase('m', result(1), 'z')).toBeNull();
  });
});
