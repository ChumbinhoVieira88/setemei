/**
 * Protocolo das salas online.
 *
 * Modelo "anfitrião autoritário" (como o Kahoot): o telemóvel de quem cria a sala
 * corre o motor de regras e é a única fonte de verdade. Os outros telemóveis só
 * enviam intenções ("pedir carta", "parar") e desenham o estado que recebem.
 * Vantagens: zero lógica no servidor, o mesmo motor testado do modo local,
 * e a ordem do baralho nunca sai do telemóvel do anfitrião.
 */
import { currentPlayerId, ordersLeft, roundPlayers } from '../game/engine';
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
  /** Fora das próximas rondas até querer voltar. Sem valor = a jogar. */
  seat?: 'pause' | 'quit';
  /** Está em pausa porque deixou acabar o tempo. */
  timedOut?: boolean;
  /** Ronda em que desistiu pela última vez: quando muda, todos os telemóveis gozam com a pessoa. */
  quitRound?: number;
}

/** Estado que o anfitrião difunde a todos. Não inclui a ordem do baralho. */
export interface PublicRoom {
  code: string;
  phase: RoomPhase;
  players: RoomPlayer[];
  match: Match | null;
  /** Há quanto tempo (ms) se espera por esta jogada. Negativo: há frases em ecrã inteiro e a contagem ainda não começou. */
  waited?: number;
  /** Número de sequência: os clientes ignoram estados mais antigos do que o último que viram. */
  seq: number;
}

/** Tempo para cada decisão. A contagem só se vê nos últimos segundos. */
export const TURN_MS = 10_000;
export const COUNTDOWN_MS = 5000;
/** Tempo de cada frase em ecrã inteiro. */
export const MOMENT_MS = 5000;

export type TurnAction = 'draw' | 'stand' | 'advance';

/** O que um jogador quer fazer: voltar a jogar, ficar em pausa ou desistir. */
export type SeatWish = 'play' | 'pause' | 'quit';

export interface Profile {
  name: string;
  avatar: string;
  colorIndex: number;
}

/** Mensagens dos jogadores para o anfitrião. */
export type ClientMessage =
  | { t: 'hello'; clientId: string; secret: string; profile: Profile }
  | { t: 'act'; clientId: string; secret: string; action: TurnAction; turnKey: string }
  | { t: 'seat'; clientId: string; secret: string; want: SeatWish }
  | { t: 'order'; clientId: string; secret: string; to: string; nth: number }
  | { t: 'bye'; clientId: string; secret: string };

/** Mensagens do anfitrião para os jogadores. */
export type HostMessage =
  | { t: 'state'; room: PublicRoom }
  | { t: 'reject'; clientId: string; reason: string };

/** De qualquer telemóvel para todos os outros, sem passar pelo anfitrião. */
export type PeerMessage = { t: 'react' } & Reaction;

export type WireMessage = ClientMessage | HostMessage | PeerMessage;

/** Quem joga a próxima ronda: todos menos quem está em pausa, desistiu ou caiu antes de começar a jogar. */
export function lineupOf(room: { players: RoomPlayer[]; match: Match | null }): RoomPlayer[] {
  const known = new Set(room.match?.players.map((p) => p.id));
  return room.players.filter((p) => !p.seat && (known.has(p.id) || p.connected));
}

/** A quem se pode mandar beber: quem já jogou nesta partida e não está em pausa nem desistiu. */
export function orderTargets(room: { players: RoomPlayer[]; match: Match | null }, from: string): RoomPlayer[] {
  if (!room.match || ordersLeft(room.match, from) === 0) return [];
  const known = new Set(room.match.players.map((p) => p.id));
  return room.players.filter((p) => p.id !== from && !p.seat && known.has(p.id));
}

/** Quem não joga a ronda atual mas entra na próxima (chegou agora ou volta de uma pausa). */
export function joiningOf(room: { players: RoomPlayer[]; match: Match | null }): RoomPlayer[] {
  if (!room.match) return [];
  const now = roundPlayers(room.match);
  return lineupOf(room).filter((p) => !now.includes(p.id));
}

/** Quem entrou com a partida a decorrer e ainda não jogou nenhuma ronda. */
export function newcomersOf<P extends Player>(room: { players: P[]; match: Match | null }): P[] {
  if (!room.match) return [];
  const playing = new Set(room.match.players.map((p) => p.id));
  return room.players.filter((p) => !playing.has(p.id));
}

/** Número da ronda da morte a decorrer, ou null. É anunciada em todos os telemóveis (o desempate não repete o anúncio). */
export function deathRoundOf(match: Match | null): number | null {
  return match?.round.death ? match.round.number : null;
}

/** Identifica uma decisão dentro do turno: muda a cada carta, e o tempo recomeça. */
export function decisionKeyOf(room: { phase: RoomPhase; match: Match | null }): string | null {
  if (room.phase !== 'playing' || !room.match) return null;
  const { round } = room.match;
  const id = currentPlayerId(round);
  return id && `${turnKeyOf(room.match)}:${round.hands[id].length}:${round.status[id]}`;
}

/** Identifica um turno concreto: ações de turnos antigos (duplo toque, rede lenta) são ignoradas. */
export function turnKeyOf(match: Match): string {
  return `${match.round.number}.${match.round.tiebreak ?? 0}:${match.round.currentIndex}`;
}
