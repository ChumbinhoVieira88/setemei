import { makeCard } from '../../game/deck';
import type { RoundResult } from '../../game/types';
import { madeiraPhrases } from '../madeiraPhrases';
import { orderPhrases, phraseOrder, roundPhrase, roundPhrases } from '../roundPhrases';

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
const list = (kind: keyof typeof roundPhrases): readonly string[] => [...roundPhrases[kind], ...madeiraPhrases[kind]];

describe('frases do fim da ronda', () => {
  it('cada um recebe a frase do que lhe aconteceu', () => {
    const r = result(1);
    expect(list('lost')).toContain(roundPhrase({ id: 'm', history: [r] }, 'a')!.text);
    expect(list('bust')).toContain(roundPhrase({ id: 'm', history: [r] }, 'b')!.text);
    expect(list('won')).toContain(roundPhrase({ id: 'm', history: [r] }, 'c')!.text);
    expect([roundPhrase({ id: 'm', history: [r] }, 'a')!.shots, roundPhrase({ id: 'm', history: [r] }, 'c')!.shots]).toEqual([1, 0]);
  });

  it('ronda dupla vale 2 shots e quem ganha sem jogar tem frase própria', () => {
    const double = roundPhrase({ id: 'm', history: [result(2, { double: true })] }, 'a')!;
    expect(double.shots).toBe(2);
    expect(list('double')).toContain(double.text);
    const r = result(2);
    r.ranking[0] = { ...r.ranking[0], halves: 0, cards: [] };
    expect(list('walkover')).toContain(roundPhrase({ id: 'm', history: [r] }, 'c')!.text);
  });

  it('não repete frases na mesma partida, nem entre jogadores, até a lista dar a volta', () => {
    const history: RoundResult[] = [];
    const seen: string[] = [];
    for (let n = 1; n <= list('bust').length; n++) {
      history.push(result(n));
      const texts = ['a', 'b', 'c'].map((id) => roundPhrase({ id: 'm', history }, id)!.text);
      expect(['a', 'b', 'c'].map((id) => roundPhrase({ id: 'm', history }, id)!.text)).toEqual(texts);
      seen.push(...texts);
    }
    expect(new Set(seen).size).toBe(seen.length);
    history.push(result(999));
    expect(list('bust')).toContain(roundPhrase({ id: 'm', history }, 'b')!.text);
  });

  it('dois jogadores que perdem na mesma ronda recebem frases diferentes', () => {
    const r = result(1, { busted: [] });
    expect(roundPhrase({ id: 'm', history: [r] }, 'a')!.text).not.toBe(roundPhrase({ id: 'm', history: [r] }, 'b')!.text);
  });

  it('cada partida tem a sua ordem e quem não jogou a ronda não recebe frase', () => {
    const first = Array.from({ length: 12 }, (_, i) => roundPhrase({ id: `m${i}`, history: [result(1)] }, 'a')!.text);
    expect(new Set(first).size).toBeGreaterThan(6);
    expect(roundPhrase({ id: 'm', history: [result(1)] }, 'z')).toBeNull();
    expect(roundPhrase({ id: 'm', history: [] }, 'a')).toBeNull();
  });

  it('alterna frases madeirenses com as outras e não perde nenhuma', () => {
    const order = phraseOrder('lost');
    expect(madeiraPhrases.lost).toContain(order[0]);
    expect(roundPhrases.lost).toContain(order[1]);
    expect(madeiraPhrases.lost).toContain(order[2]);
    expect([...order].sort()).toEqual([...list('lost')].sort());
  });

  it('as frases do grupo saem uma em cada três, sem repetir até acabarem', () => {
    const groupPhrases = { lost: ['uma', 'duas', 'três'], won: ['boa'] };
    const history: RoundResult[] = [];
    const seen: string[] = [];
    for (let n = 1; n <= 9; n++) {
      history.push(result(n));
      for (const id of ['a', 'b']) seen.push(roundPhrase({ id: 'm', history, groupPhrases }, id)!.text);
      if (n === 1) expect(roundPhrase({ id: 'm', history, groupPhrases }, 'c')!.text).toBe('boa');
    }
    const own = seen.filter((t) => groupPhrases.lost.includes(t));
    expect([...own].sort()).toEqual([...groupPhrases.lost].sort());
    expect(groupPhrases.lost).toContain(seen[0]);
    expect(groupPhrases.lost).toContain(seen[3]);
  });

  it('a ronda da morte tem frases próprias, mesmo havendo frases do grupo', () => {
    const p = roundPhrase({ id: 'm', history: [result(2, { death: true })], groupPhrases: { lost: ['uma'], won: [] } }, 'a')!;
    expect(list('death')).toContain(p.text);
    expect(p).toMatchObject({ shots: 1, death: true });
  });

  it('na ronda da água a frase é de água e não há shots', () => {
    const water = roundPhrase({ id: 'm', history: [result(1, { water: true })], groupPhrases: { lost: ['uma'], won: [] } }, 'a')!;
    expect(list('water')).toContain(water.text);
    expect(water.shots).toBe(0);
  });

  it('não há frases repetidas nas listas', () => {
    const all = [...Object.values(roundPhrases), ...Object.values(madeiraPhrases), orderPhrases].flat();
    expect(new Set(all).size).toBe(all.length);
  });
});
