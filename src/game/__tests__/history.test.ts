import { addToArchive, allTimeRanking, archiveMatch, type ArchivedMatch } from '../history';
import { createMatch } from '../engine';
import { seededRng } from '../deck';
import type { Match, RoundResult } from '../types';

const players = [
  { id: 'a', name: 'Márcio', colorIndex: 0, avatar: '🐒' },
  { id: 'b', name: 'Bea', colorIndex: 1, avatar: '🍌' },
];
const win = (n: number, winner: string, double = false): RoundResult => ({
  number: n,
  order: ['a', 'b'],
  ranking: [],
  winners: [winner],
  busted: [],
  ...(double ? { double: true } : {}),
});

function finished(id: string, results: RoundResult[]): Match {
  return { ...createMatch(players, ['a', 'b'], seededRng(1)), id, history: results };
}

describe('Histórico entre noites', () => {
  it('não guarda partidas sem rondas e não duplica a mesma partida', () => {
    expect(archiveMatch(finished('x', []))).toBeNull();
    const e = archiveMatch(finished('m1', [win(1, 'a')]), 10)!;
    let arc: ArchivedMatch[] = addToArchive([], e);
    arc = addToArchive(arc, e);
    expect(arc).toHaveLength(1);
  });

  it('soma noites, reis, vitórias e shots por nome (ignora maiúsculas e espaços)', () => {
    const n1 = archiveMatch(finished('m1', [win(1, 'a'), win(2, 'a'), win(3, 'b', true)]), 1)!;
    const m2 = finished('m2', [win(1, 'b')]);
    m2.players = [
      { ...players[0], name: ' márcio ' },
      { ...players[1], avatar: '🦌' },
    ];
    const n2 = archiveMatch(m2, 2)!;
    const rank = allTimeRanking([n2, n1]);
    expect(rank.map((r) => [r.name, r.nights, r.kings, r.wins, r.shots])).toEqual([
      ['Bea', 2, 1, 2, 2],
      ['márcio', 2, 1, 2, 3], // ronda dupla perdida conta 2
    ]);
    expect(rank[0].avatar).toBe('🦌'); // avatar da noite mais recente
  });
});
