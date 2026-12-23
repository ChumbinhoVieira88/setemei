import { LIMIT_HALVES } from './deck';
import type { Card } from './types';

export function handHalves(cards: readonly Card[]): number {
  return cards.reduce((sum, c) => sum + c.halves, 0);
}

/** Formata meios pontos em pt-PT: 15 → "7,5", 14 → "7". */
export function formatHalves(halves: number): string {
  const whole = Math.floor(halves / 2);
  return halves % 2 === 0 ? String(whole) : `${whole},5`;
}

export function isBust(halves: number): boolean {
  return halves > LIMIT_HALVES;
}

export function isMax(halves: number): boolean {
  return halves === LIMIT_HALVES;
}

/**
 * Probabilidade de a próxima carta rebentar o jogador, dado o baralho restante.
 * Só usa cartas que ainda não saíram, logo não revela nada escondido:
 * é o mesmo cálculo que um jogador atento faria de cabeça.
 */
export function bustProbability(currentHalves: number, deck: readonly Card[]): number {
  if (deck.length === 0) return 0;
  const room = LIMIT_HALVES - currentHalves;
  const busting = deck.filter((c) => c.halves > room).length;
  return busting / deck.length;
}

/** Probabilidade de a próxima carta dar exatamente 7,5. */
export function perfectProbability(currentHalves: number, deck: readonly Card[]): number {
  if (deck.length === 0) return 0;
  const need = LIMIT_HALVES - currentHalves;
  return deck.filter((c) => c.halves === need).length / deck.length;
}
