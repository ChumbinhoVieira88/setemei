import type { PlayerStatus, Rank, Suit } from '../game/types';

/** Todos os textos da app em português de Portugal (ponto único para traduzir no futuro). */
export const statusLabel: Record<PlayerStatus, string> = {
  waiting: 'À espera',
  playing: 'A jogar',
  stood: 'Parou',
  max: '7,5 — pontuação máxima',
  bust: 'Eliminado',
  quit: 'Desistiu',
  away: 'Sem tempo',
};

export const statusShort: Record<PlayerStatus, string> = {
  waiting: 'À espera',
  playing: 'A jogar',
  stood: 'Parou',
  max: '7,5!',
  bust: 'Rebentou',
  quit: 'Desistiu',
  away: 'Sem tempo',
};

export const suitName: Record<Suit, string> = {
  espadas: 'Espadas',
  copas: 'Copas',
  ouros: 'Ouros',
  paus: 'Paus',
};

export const rankName: Record<Rank, string> = {
  A: 'Ás',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  J: 'Valete',
  Q: 'Dama',
  K: 'Rei',
};

/** Desafios sem álcool para a penalização opcional. */
export const softChallenges = [
  'Conta uma piada (tem de ter graça).',
  'Faz 10 agachamentos.',
  'Imita um animal à escolha da mesa.',
  'Elogia o jogador à tua esquerda.',
  'Canta o refrão de uma música.',
  'Fala com sotaque do Norte até à próxima ronda.',
  'Bebe um copo de água.',
  'Conta uma história embaraçosa (curta!).',
];

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export function formatPercent(p: number): string {
  return `${Math.round(p * 100)}%`;
}
