import type { Card, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['espadas', 'copas', 'ouros', 'paus'];

/** Sem 8, 9, 10 nem jokers: 10 valores × 4 naipes = 40 cartas. */
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', 'J', 'Q', 'K'];

export const DECK_SIZE = SUITS.length * RANKS.length; // 40

/** Limite em meios pontos (7,5). */
export const LIMIT_HALVES = 15;

export function rankHalves(rank: Rank): number {
  switch (rank) {
    case 'A':
      return 2; // o Ás vale sempre 1 ponto
    case 'J':
    case 'Q':
    case 'K':
      return 1; // figuras valem 0,5
    default:
      return Number(rank) * 2;
  }
}

export function makeCard(rank: Rank, suit: Suit): Card {
  return { id: `${rank}-${suit}`, rank, suit, halves: rankHalves(rank) };
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push(makeCard(rank, suit));
  }
  return deck;
}

/** Gerador aleatório injetável: devolve [0, 1). Permite testes determinísticos. */
export type Rng = () => number;

/** Fisher–Yates: baralhamento sem enviesamento. Não altera o array original. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Gerador com semente (mulberry32), útil para testes e reprodução de bugs. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
