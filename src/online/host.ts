/**
 * Lógica do anfitrião: função pura (estado, evento) → estado.
 * Toda a validação de quem pode fazer o quê está aqui e é testada.
 */
import { shuffle, type Rng } from '../game/deck';
import {
  advance,
  createMatch,
  currentPlayerId,
  drawCard,
  forfeit,
  GameRuleError,
  isRoundOver,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ordersBy,
  recordResult,
  skipTurn,
  stand,
  DOUBLE_CHANCE,
  startNextRound,
  startTiebreak,
  WATER_CHANCE,
} from '../game/engine';
import type { GroupPhrases, Match, Player } from '../game/types';
import { cleanGroupPhrases } from '../i18n/groupPhrases';
import { avatars, playerColors } from '../ui/theme';
import { lineupOf, newcomersOf, orderTargets, turnKeyOf, type SeatWish, type ClientMessage, type Profile, type PublicRoom, type RoomPhase, type RoomPlayer } from './protocol';

/** Sem mensagens de um jogador durante este tempo, aparece como desligado. */
export const PRESENCE_TIMEOUT_MS = 12_000;

export interface HostRoom {
  code: string;
  hostId: string;
  phase: RoomPhase;
  players: RoomPlayer[];
  /** Segredo de cada jogador: impede que alguém jogue em nome de outro. Nunca é difundido. */
  secrets: Record<string, string>;
  lastSeen: Record<string, number>;
  /** Quem o anfitrião expulsou: sem isto, o "sinal de vida" seguinte voltava a pô-lo na sala. */
  kicked?: string[];
  match: Match | null;
  seq: number;
}

export type HostEvent =
  | ClientMessage
  | { t: 'host:start'; orders?: boolean; teaseSlow?: boolean; phrases?: GroupPhrases }
  | { t: 'host:order'; to: string; nth: number }
  | { t: 'host:act'; action: 'draw' | 'stand' | 'advance' }
  | { t: 'host:seat'; want: SeatWish }
  | { t: 'host:skip' }
  | { t: 'host:kick'; clientId: string }
  /** Rondas especiais: ligadas por omissão. */
  | { t: 'host:nextRound'; doubles?: boolean; water?: boolean }
  | { t: 'host:tiebreak' }
  | { t: 'host:close' }
  | { t: 'host:profile'; profile: Profile; plays: boolean }
  | { t: 'host:tick' };

export interface HostResult {
  room: HostRoom;
  /** Mensagem de recusa para um cliente (sala cheia, partida já começou…). */
  reject?: { clientId: string; reason: string };
}

export function createHostRoom(code: string, hostId: string, profile: Profile | null): HostRoom {
  const players: RoomPlayer[] = profile ? [{ id: hostId, ...profile, connected: true, isHost: true }] : [];
  return { code, hostId, phase: 'lobby', players, secrets: {}, lastSeen: {}, match: null, seq: 1 };
}

export function toPublic(room: HostRoom): PublicRoom {
  const match = room.match ? { ...room.match, round: { ...room.match.round, deck: [] } } : null;
  return { code: room.code, phase: room.phase, players: room.players, match, seq: room.seq };
}

function uniqueName(name: string, players: RoomPlayer[], selfId: string): string {
  const base = name.trim().slice(0, 18);
  const taken = new Set(players.filter((p) => p.id !== selfId).map((p) => p.name.toLocaleLowerCase('pt-PT')));
  if (!taken.has(base.toLocaleLowerCase('pt-PT'))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 15)} ${n}`;
    if (!taken.has(candidate.toLocaleLowerCase('pt-PT'))) return candidate;
  }
}

/** Tira da sala alguém que ainda não está a jogar. */
function removePlayer(room: HostRoom, id: string): HostRoom {
  const { [id]: _s, ...secrets } = room.secrets;
  return bump(room, { players: room.players.filter((p) => p.id !== id), secrets });
}

function toPlayer({ connected: _c, isHost: _h, seat: _s, quitRound: _q, ...player }: RoomPlayer): Player {
  return player;
}

function bump(room: HostRoom, patch: Partial<HostRoom>): HostRoom {
  return { ...room, ...patch, seq: room.seq + 1 };
}

/** Depois de cada jogada: se a ronda acabou, regista o resultado e passa a "results". */
function settle(room: HostRoom, match: Match): HostRoom {
  if (isRoundOver(match.round)) return bump(room, { match: recordResult(match), phase: 'results' });
  return bump(room, { match });
}

function applyTurn(room: HostRoom, playerId: string, action: 'draw' | 'stand' | 'advance', turnKey?: string): HostRoom {
  const m = room.match;
  if (room.phase !== 'playing' || !m) return room;
  if (currentPlayerId(m.round) !== playerId) return room;
  if (turnKey !== undefined && turnKey !== turnKeyOf(m)) return room;
  const round =
    action === 'draw' ? drawCard(m.round) : action === 'stand' ? advance(stand(m.round)) : advance(m.round);
  return settle(room, { ...m, round });
}

/** Pausar vale a partir da ronda seguinte; desistir tem efeito já; voltar é na ronda seguinte. */
function takeSeat(room: HostRoom, playerId: string, want: SeatWish, rng: Rng): HostRoom {
  const m = room.match;
  const me = room.players.find((p) => p.id === playerId);
  if (!m || !me || (room.phase !== 'playing' && room.phase !== 'results')) return room;
  if ((me.seat ?? 'play') === want || (me.seat === 'quit' && want === 'pause')) return room;
  const { seat: _seat, ...active } = me;
  const next: RoomPlayer =
    want === 'play' ? active : want === 'pause' ? { ...active, seat: 'pause' } : { ...active, seat: 'quit', quitRound: m.round.number };
  const seated = bump(room, { players: room.players.map((p) => (p.id === playerId ? next : p)) });
  if (want !== 'quit') return seated;

  if (room.phase === 'playing') return settle(seated, { ...m, round: forfeit(m.round, playerId) });
  const tie = m.pendingTie;
  if (!tie?.contenders.includes(playerId)) return seated;
  if (tie.contenders.length > 2) {
    return { ...seated, match: { ...m, pendingTie: { ...tie, contenders: tie.contenders.filter((id) => id !== playerId) } } };
  }
  // Desistiu antes de um desempate a dois: o outro ganha-o sem jogar.
  const tiebreak = startTiebreak(m, rng);
  return settle(seated, { ...tiebreak, round: forfeit(tiebreak.round, playerId) });
}

/** `nth` é quantas ordens a pessoa já tinha dado: um duplo toque ou mensagem repetida não manda beber duas vezes. */
function giveOrder(room: HostRoom, from: string, to: string, nth: number): HostRoom {
  const m = room.match;
  if (!m || (room.phase !== 'playing' && room.phase !== 'results')) return room;
  if (ordersBy(m, from) !== nth || !orderTargets(room, from).some((p) => p.id === to)) return room;
  return bump(room, { match: { ...m, orders: [...(m.orders ?? []), { from, to, round: m.round.number }] } });
}

function withPresence(room: HostRoom, now: number): HostRoom {
  let changed = false;
  const players = room.players.map((p) => {
    const connected = p.isHost || now - (room.lastSeen[p.id] ?? 0) < PRESENCE_TIMEOUT_MS;
    if (connected !== p.connected) changed = true;
    return connected === p.connected ? p : { ...p, connected };
  });
  return changed ? bump(room, { players }) : room;
}

export function hostReducer(room: HostRoom, event: HostEvent, now: number = Date.now(), rng: Rng = Math.random): HostResult {
  try {
    return reduce(room, event, now, rng);
  } catch (e) {
    // Jogada inválida (ex.: carta pedida depois de rebentar): ignora em segurança.
    if (e instanceof GameRuleError) return { room };
    throw e;
  }
}

function reduce(room: HostRoom, event: HostEvent, now: number, rng: Rng): HostResult {
  if (room.phase === 'closed') return { room };

  // Mensagens de clientes: autenticar primeiro.
  if (event.t === 'hello' || event.t === 'act' || event.t === 'seat' || event.t === 'order' || event.t === 'bye') {
    const known = room.secrets[event.clientId];
    if (known !== undefined && known !== event.secret) return { room };
  }

  switch (event.t) {
    case 'hello': {
      const existing = room.players.find((p) => p.id === event.clientId);
      const lastSeen = { ...room.lastSeen, [event.clientId]: now };
      if (existing) {
        // Reentrada ou "ping" periódico: só atualiza a presença. O perfil fica
        // como o anfitrião o registou (avatar/cor podem ter sido trocados para não repetir).
        const players = existing.connected
          ? room.players
          : room.players.map((p) => (p.id === existing.id ? { ...p, connected: true } : p));
        const changed = players !== room.players;
        return { room: changed ? bump(room, { players, lastSeen }) : { ...room, lastSeen } };
      }
      if (room.kicked?.includes(event.clientId)) return { room, reject: { clientId: event.clientId, reason: 'O anfitrião tirou-te da sala.' } };
      if (room.players.length >= MAX_PLAYERS) return { room, reject: { clientId: event.clientId, reason: 'A sala está cheia.' } };
      if (!event.profile.name.trim()) return { room, reject: { clientId: event.clientId, reason: 'Escreve o teu nome.' } };
      // Telemóveis novos trazem todos o mesmo avatar/cor: o anfitrião troca para um livre.
      const usedAvatars = new Set(room.players.map((p) => p.avatar));
      const usedColors = new Set(room.players.map((p) => p.colorIndex));
      const avatar = usedAvatars.has(event.profile.avatar) ? avatars.find((a) => !usedAvatars.has(a)) ?? event.profile.avatar : event.profile.avatar;
      const freeColor = playerColors.findIndex((_, i) => !usedColors.has(i));
      const colorIndex = usedColors.has(event.profile.colorIndex) && freeColor >= 0 ? freeColor : event.profile.colorIndex;
      const player: RoomPlayer = {
        id: event.clientId,
        name: uniqueName(event.profile.name, room.players, event.clientId),
        avatar,
        colorIndex,
        connected: true,
        isHost: false,
      };
      return {
        room: bump(room, {
          players: [...room.players, player],
          secrets: { ...room.secrets, [event.clientId]: event.secret },
          lastSeen,
        }),
      };
    }

    case 'bye': {
      if (!room.players.some((p) => p.id === event.clientId)) return { room };
      const waiting = room.phase === 'lobby' || newcomersOf(room).some((p) => p.id === event.clientId);
      if (waiting) return { room: removePlayer(room, event.clientId) };
      const players = room.players.map((p) => (p.id === event.clientId ? { ...p, connected: false } : p));
      return { room: bump(room, { players, lastSeen: { ...room.lastSeen, [event.clientId]: 0 } }) };
    }

    case 'act': {
      const lastSeen = { ...room.lastSeen, [event.clientId]: now };
      return { room: applyTurn({ ...room, lastSeen }, event.clientId, event.action, event.turnKey) };
    }

    case 'seat':
      return { room: takeSeat({ ...room, lastSeen: { ...room.lastSeen, [event.clientId]: now } }, event.clientId, event.want, rng) };

    case 'order':
      return { room: giveOrder({ ...room, lastSeen: { ...room.lastSeen, [event.clientId]: now } }, event.clientId, event.to, event.nth) };

    case 'host:order':
      return { room: giveOrder(room, room.hostId, event.to, event.nth) };

    case 'host:seat':
      return { room: takeSeat(room, room.hostId, event.want, rng) };

    case 'host:act':
      return { room: applyTurn(room, room.hostId, event.action) };

    case 'host:skip': {
      if (room.phase !== 'playing' || !room.match) return { room };
      return { room: settle(room, { ...room.match, round: skipTurn(room.match.round) }) };
    }

    case 'host:profile': {
      if (room.phase !== 'lobby') return { room };
      const others = room.players.filter((p) => p.id !== room.hostId);
      if (!event.plays) return { room: bump(room, { players: others }) };
      const me: RoomPlayer = {
        id: room.hostId,
        ...event.profile,
        name: uniqueName(event.profile.name || 'Anfitrião', others, room.hostId),
        connected: true,
        isHost: true,
      };
      return { room: bump(room, { players: [me, ...others] }) };
    }

    case 'host:kick': {
      if (room.phase !== 'lobby' || event.clientId === room.hostId) return { room };
      return { room: { ...removePlayer(room, event.clientId), kicked: [...(room.kicked ?? []), event.clientId] } };
    }

    case 'host:start': {
      if (room.phase !== 'lobby') return { room };
      if (room.players.length < MIN_PLAYERS) return { room };
      const players = room.players.map(toPlayer);
      const order = shuffle(players.map((p) => p.id), rng);
      const match: Match = {
        ...createMatch(players, order, rng, now),
        ...(event.orders ? { orders: [] } : {}),
        ...(event.teaseSlow ? { teaseSlow: true } : {}),
        ...(event.phrases ? { groupPhrases: cleanGroupPhrases(event.phrases) } : {}),
      };
      return { room: bump(room, { phase: 'playing', match }) };
    }

    case 'host:nextRound': {
      if (room.phase !== 'results' || !room.match) return { room };
      return { room: bump(room, { phase: 'playing', match: startNextRound(room.match, rng, event.doubles === false ? 0 : DOUBLE_CHANCE, lineupOf(room).map(toPlayer), event.water === false ? 0 : WATER_CHANCE) }) };
    }

    case 'host:tiebreak': {
      if (room.phase !== 'results' || !room.match?.pendingTie) return { room };
      return { room: bump(room, { phase: 'playing', match: startTiebreak(room.match, rng) }) };
    }

    case 'host:close':
      return { room: bump(room, { phase: 'closed' }) };

    case 'host:tick':
      return { room: withPresence(room, now) };

    default:
      return { room };
  }
}
