/**
 * Protocolo das salas online.
 *
 * Modelo "anfitrião autoritário" (como o Kahoot): o telemóvel de quem cria a sala
 * corre o motor de regras e é a única fonte de verdade. Os outros telemóveis só
 * enviam intenções ("pedir carta", "parar") e desenham o estado que recebem.
 * Vantagens: zero lógica no servidor, o mesmo motor testado do modo local,
 * e a ordem do baralho nunca sai do telemóvel do anfitrião.
 */
import type { Match, Player } from '../game/types';
import type { Reaction } from './reactions';

/** Sem 0/O, 1/I/L: códigos fáceis de ditar em voz alta. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}

export function isValidRoomCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((ch) => CODE_ALPHABET.includes(ch));
}

export function randomId(rng: () => number = Math.random): string {
  return Array.from({ length: 16 }, () => Math.floor(rng() * 36).toString(36)).join('');
}

// ---------------------------------------------------------------------------

export type RoomPhase = 'lobby' | 'playing' | 'results' | 'closed';

export interface RoomPlayer extends Player {
  /** O id do jogador é o clientId do telemóvel dele. */
  connected: boolean;
  isHost: boolean;
}

/** Estado que o anfitrião difunde a todos. Não inclui a ordem do baralho. */
export interface PublicRoom {
  code: string;
  phase: RoomPhase;
  players: RoomPlayer[];
  match: Match | null;
  /** Número de sequência: os clientes ignoram estados mais antigos do que o último que viram. */
  seq: number;
}

export type TurnAction = 'draw' | 'stand' | 'advance';

export interface Profile {
  name: string;
  avatar: string;
  colorIndex: number;
}

/** Mensagens dos jogadores para o anfitrião. */
export type ClientMessage =
  | { t: 'hello'; clientId: string; secret: string; profile: Profile }
  | { t: 'act'; clientId: string; secret: string; action: TurnAction; turnKey: string }
  | { t: 'bye'; clientId: string; secret: string };

/** Mensagens do anfitrião para os jogadores. */
export type HostMessage =
  | { t: 'state'; room: PublicRoom }
  | { t: 'reject'; clientId: string; reason: string };

/** De qualquer telemóvel para todos os outros, sem passar pelo anfitrião. */
export type PeerMessage = { t: 'react' } & Reaction;

export type WireMessage = ClientMessage | HostMessage | PeerMessage;

/** Quem entrou com a partida a decorrer e ainda não joga: entra na ronda seguinte. */
export function newcomersOf<P extends Player>(room: { players: P[]; match: Match | null }): P[] {
  if (!room.match) return [];
  const playing = new Set(room.match.players.map((p) => p.id));
  return room.players.filter((p) => !playing.has(p.id));
}

/** Identifica um turno concreto: ações de turnos antigos (duplo toque, rede lenta) são ignoradas. */
export function turnKeyOf(match: Match): string {
  return `${match.round.number}.${match.round.tiebreak ?? 0}:${match.round.currentIndex}`;
}
