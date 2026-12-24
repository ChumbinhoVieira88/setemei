/**
 * Motor de regras do Setemei. Funções puras: recebem estado, devolvem estado novo.
 * Nenhuma dependência de React/React Native, para poder ser testado e,
 * no futuro, corrido num servidor (modo online) sem alterações.
 */
import { createDeck, LIMIT_HALVES, shuffle, type Rng } from './deck';
import { handHalves } from './scoring';
import type {
  Card,
  Match,
  Player,
  PlayerStatus,
  RankingEntry,
  Round,
  RoundResult,
} from './types';

export const MIN_PLAYERS = 2;
/** Basta mudar este valor para permitir mais jogadores. */
export const MAX_PLAYERS = 10;

export class GameRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameRuleError';
  }
}

// ---------------------------------------------------------------------------
// Ronda
// ---------------------------------------------------------------------------

export function createRound(number: number, order: string[], rng: Rng = Math.random, tiebreak = 0): Round {
  if (order.length < MIN_PLAYERS) {
    throw new GameRuleError(`São precisos pelo menos ${MIN_PLAYERS} jogadores.`);
  }
  if (new Set(order).size !== order.length) {
    throw new GameRuleError('A ordem tem jogadores repetidos.');
  }
  const hands: Record<string, Card[]> = {};
  const status: Record<string, PlayerStatus> = {};
  order.forEach((id, i) => {
    hands[id] = [];
    status[id] = i === 0 ? 'playing' : 'waiting';
  });
  const round: Round = { number, order, deck: shuffle(createDeck(), rng), hands, status, currentIndex: 0 };
  return tiebreak > 0 ? { ...round, tiebreak } : round;
}

/** Fora da ronda: rebentou ou desistiu. */
/** Saiu da ronda sem rebentar: desistiu ou deixou acabar o tempo. */
export function hasLeft(status: PlayerStatus): boolean {
  return status === 'quit' || status === 'away';
}

export function isOut(status: PlayerStatus): boolean {
  return status === 'bust' || hasLeft(status);
}

/** Posição do próximo a jogar, saltando quem desistiu antes da sua vez. Igual a order.length se não houver. */
function nextIndex(round: Round): number {
  let i = round.currentIndex + 1;
  while (i < round.order.length && hasLeft(round.status[round.order[i]])) i++;
  return i;
}

/** Próximo jogador que ainda vai jogar nesta ronda (null se for o último ou se o próximo já ganhou sem jogar). */
export function nextPlayerId(round: Round): string | null {
  return nextIsWalkover(round) ? null : round.order[nextIndex(round)] ?? null;
}

export function currentPlayerId(round: Round): string | null {
  return round.order[round.currentIndex] ?? null;
}

export function isRoundOver(round: Round): boolean {
  return round.currentIndex >= round.order.length;
}

/** O jogador ativo já fechou o turno (parou, 7,5 ou rebentou) mas ainda não passou a vez. */
export function isTurnClosed(round: Round): boolean {
  const id = currentPlayerId(round);
  return id !== null && round.status[id] !== 'playing';
}

export function canDraw(round: Round): boolean {
  const id = currentPlayerId(round);
  return id !== null && round.status[id] === 'playing' && round.deck.length > 0;
}

/** Tira a carta do topo do baralho para o jogador ativo. */
export function drawCard(round: Round): Round {
  const id = currentPlayerId(round);
  if (id === null) throw new GameRuleError('A ronda já terminou.');
  if (round.status[id] !== 'playing') {
    throw new GameRuleError('Este jogador já não pode pedir cartas.');
  }
  if (round.deck.length === 0) throw new GameRuleError('O baralho está vazio.');

  const deck = round.deck.slice(0, -1);
  const card = round.deck[round.deck.length - 1];
  const hand = [...round.hands[id], card];
  const total = handHalves(hand);

  let next: PlayerStatus = 'playing';
  const best = scoreToBeat(round)?.halves ?? null;
  const isLast = nextIndex(round) >= round.order.length;
  if (total > LIMIT_HALVES) next = 'bust';
  else if (total === LIMIT_HALVES) next = 'max';
  // Baralho esgotado: o jogador fica com o que tem (decisão documentada no README).
  else if (deck.length === 0) next = 'stood';
  // O último já passou toda a gente: ganhou, não faz sentido arriscar mais.
  else if (isLast && best !== null && total > best) next = 'stood';

  return {
    ...round,
    deck,
    hands: { ...round.hands, [id]: hand },
    status: { ...round.status, [id]: next },
  };
}

/** O jogador ativo decide parar. */
export function stand(round: Round): Round {
  const id = currentPlayerId(round);
  if (id === null) throw new GameRuleError('A ronda já terminou.');
  if (round.status[id] !== 'playing') throw new GameRuleError('Este jogador já não está a jogar.');
  if (round.hands[id].length === 0) {
    throw new GameRuleError('Tens de pedir pelo menos uma carta antes de parar.');
  }
  const need = minToStand(round);
  if (need !== null && handHalves(round.hands[id]) < need) {
    throw new GameRuleError('Parar abaixo da melhor pontuação é perder de certeza: tens de pedir carta.');
  }
  return { ...round, status: { ...round.status, [id]: 'stood' } };
}

/**
 * Pontuação mínima para poder parar: a melhor pontuação válida de quem já jogou.
 * Abaixo disso parar é perder de certeza; igual dá empate (desempate), por isso é permitido.
 */
export function minToStand(round: Round): number | null {
  return scoreToBeat(round)?.halves ?? null;
}

export function canStand(round: Round): boolean {
  const id = currentPlayerId(round);
  if (id === null || round.status[id] !== 'playing' || round.hands[id].length === 0) return false;
  const need = minToStand(round);
  return need === null || handHalves(round.hands[id]) >= need;
}

/** Passa a vez ao jogador seguinte. Só é possível quando o turno atual está fechado. */
export function advance(round: Round): Round {
  if (isRoundOver(round)) throw new GameRuleError('A ronda já terminou.');
  if (!isTurnClosed(round)) throw new GameRuleError('O jogador ainda está a jogar.');
  const currentIndex = nextIndex(round);
  const nextId = round.order[currentIndex];
  if (nextId && nextIsWalkover(round)) {
    // Todos os anteriores rebentaram e só falta um: já ganhou, não precisa de jogar.
    return { ...round, currentIndex: round.order.length, status: { ...round.status, [nextId]: 'stood' } };
  }
  const status = nextId ? { ...round.status, [nextId]: 'playing' as const } : round.status;
  return { ...round, currentIndex, status };
}

/** Corrige rondas guardadas por versões antigas: o último ainda "a jogar" quando já tinha ganho. */
export function settleWalkover(round: Round): Round {
  const id = currentPlayerId(round);
  const last = round.currentIndex === round.order.length - 1;
  if (!id || !last || round.status[id] !== 'playing' || round.hands[id].length > 0) return round;
  if (!round.order.slice(0, -1).every((p) => isOut(round.status[p]))) return round;
  return { ...round, currentIndex: round.order.length, status: { ...round.status, [id]: 'stood' } };
}

/**
 * O próximo é o último a jogar e todos os anteriores rebentaram?
 * Nesse caso já ganhou (qualquer pontuação válida, mesmo 0, bate quem rebentou) e não joga.
 * Regra da casa pedida pelo Márcio; consequência: uma ronda só fica sem vencedor se o
 * último também já tiver rebentado, o que deixa de poder acontecer.
 */
export function nextIsWalkover(round: Round): boolean {
  const next = round.order[nextIndex(round)];
  return next !== undefined && round.order.every((id) => id === next || isOut(round.status[id]));
}

/**
 * Um jogador desiste desta ronda, seja a sua vez ou não: perde, mesmo que já tivesse parado.
 * Se só sobrar um, a ronda acaba logo e esse ganha.
 */
export function forfeit(round: Round, playerId: string, as: 'quit' | 'away' = 'quit'): Round {
  if (isRoundOver(round) || !round.order.includes(playerId) || hasLeft(round.status[playerId])) return round;
  const quitted: Round = { ...round, status: { ...round.status, [playerId]: as } };
  const alive = round.order.filter((id) => !isOut(quitted.status[id]));
  if (alive.length <= 1) {
    const status = { ...quitted.status };
    for (const id of alive) if (status[id] === 'waiting' || status[id] === 'playing') status[id] = 'stood';
    return { ...quitted, status, currentIndex: round.order.length };
  }
  return currentPlayerId(round) === playerId ? advance(quitted) : quitted;
}

// ---------------------------------------------------------------------------
// Resultados e ordem
// ---------------------------------------------------------------------------

type Special = Pick<Round, 'double' | 'water' | 'death'>;

/** Só a marca da ronda especial, para passar da ronda ao resultado e ao desempate. */
export function specialOf({ double, water, death }: Special): Special {
  return death ? { death } : double ? { double } : water ? { water } : {};
}

export function computeResult(round: Round): RoundResult {
  if (!isRoundOver(round)) {
    throw new GameRuleError('Ainda há jogadores com turnos por concluir.');
  }
  const entries: RankingEntry[] = round.order.map((playerId) => ({
    playerId,
    halves: handHalves(round.hands[playerId]),
    status: round.status[playerId],
    cards: round.hands[playerId],
  }));
  const position = (id: string) => round.order.indexOf(id);

  const valid = entries
    .filter((e) => !isOut(e.status))
    .sort((a, b) => b.halves - a.halves || position(a.playerId) - position(b.playerId));
  const busted = entries
    .filter((e) => e.status === 'bust')
    .sort((a, b) => a.halves - b.halves || position(a.playerId) - position(b.playerId));
  const quitters = entries.filter((e) => hasLeft(e.status));

  const best = valid.length > 0 ? valid[0].halves : null;
  const winners = best === null ? [] : valid.filter((e) => e.halves === best).map((e) => e.playerId);

  return {
    number: round.number,
    order: round.order,
    ranking: [...valid, ...busted, ...quitters],
    winners,
    busted: busted.map((e) => e.playerId),
    ...specialOf(round),
  };
}

/**
 * Ordem da ronda seguinte. Os lugares são uma roda fixa: começa quem está a seguir a quem ganhou e
 * dá-se a volta, por isso o vencedor joga em último. Sem vencedor, começa a mesma pessoa.
 */
export function nextOrder(seats: readonly string[], result: Pick<RoundResult, 'order' | 'winners'>): string[] {
  const { order, winners } = result;
  const start = winners.length > 0 ? seats.indexOf(winners[winners.length - 1]) + 1 : Math.max(0, seats.indexOf(order[0]));
  return [...seats.slice(start), ...seats.slice(0, start)];
}

// ---------------------------------------------------------------------------
// Partida
// ---------------------------------------------------------------------------

export function createMatch(
  players: Player[],
  firstOrder: string[],
  rng: Rng = Math.random,
  now: number = Date.now(),
): Match {
  if (players.length < MIN_PLAYERS) {
    throw new GameRuleError(`São precisos pelo menos ${MIN_PLAYERS} jogadores.`);
  }
  if (players.length > MAX_PLAYERS) {
    throw new GameRuleError(`O máximo é ${MAX_PLAYERS} jogadores.`);
  }
  if (players.some((p) => p.name.trim() === '')) {
    throw new GameRuleError('Há jogadores sem nome.');
  }
  const ids = new Set(players.map((p) => p.id));
  if (firstOrder.length !== players.length || firstOrder.some((id) => !ids.has(id))) {
    throw new GameRuleError('A ordem inicial não corresponde aos jogadores.');
  }
  return {
    id: `m${now.toString(36)}`,
    createdAt: now,
    players,
    round: createRound(1, firstOrder, rng),
    history: [],
    seats: firstOrder,
  };
}

/**
 * Regista o resultado da ronda atual (idempotente).
 *
 * Empate na pontuação máxima → não há vencedor ainda: fica um `pendingTie` e os empatados
 * jogam um desempate (mesmas regras, baralho novo, só eles). Se voltarem a empatar, novo
 * desempate entre esses. Se no desempate todos rebentarem, repete-se com os mesmos.
 * Quando há um vencedor único, o resultado final (ronda principal + desempates) vai para o histórico.
 */
export function recordResult(match: Match): Match {
  if (isRecorded(match)) return match;
  const { round } = match;
  const level = round.tiebreak ?? 0;
  const stage: RoundResult = { ...computeResult(round), tiebreak: level };
  const stages = [...(match.pendingTie?.stages ?? []), stage];

  if (stage.winners.length > 1) {
    return { ...match, pendingTie: { stages, contenders: stage.winners } };
  }
  if (stage.winners.length === 0 && level > 0) {
    const left = round.order.filter((id) => !hasLeft(round.status[id]));
    if (left.length > 1) return { ...match, pendingTie: { stages, contenders: left } };
    // Os outros desistiram: ganha quem ficou, mesmo tendo rebentado.
    stage.winners = left;
  }
  const main = stages[0];
  const final: RoundResult = { ...main, winners: stage.winners };
  if (stages.length > 1) {
    final.tiebreaks = stages.slice(1);
    final.ranking = rankAfterTiebreaks(stages);
  }
  return { ...match, history: [...match.history, final], pendingTie: null };
}

/**
 * Classificação final de uma ronda com desempates: os empatados são ordenados pelo
 * desempate mais avançado a que chegaram e, dentro dele, pela posição que tiveram.
 * O vencedor fica em 1.º; quem não empatou mantém a posição da ronda principal.
 */
function rankAfterTiebreaks(stages: RoundResult[]): RankingEntry[] {
  const reach = new Map<string, { stage: number; pos: number }>();
  stages.slice(1).forEach((st, i) => st.ranking.forEach((e, pos) => reach.set(e.playerId, { stage: i + 1, pos })));
  const mainPos = new Map(stages[0].ranking.map((e, i) => [e.playerId, i]));
  return stages[0].ranking.slice().sort((a, b) => {
    const ra = reach.get(a.playerId);
    const rb = reach.get(b.playerId);
    if (ra && rb) return rb.stage - ra.stage || ra.pos - rb.pos;
    return mainPos.get(a.playerId)! - mainPos.get(b.playerId)!;
  });
}

/** Começa o desempate pendente. */
export function startTiebreak(match: Match, rng: Rng = Math.random): Match {
  const tie = match.pendingTie;
  if (!tie) throw new GameRuleError('Não há nenhum empate por resolver.');
  const round = createRound(match.round.number, tie.contenders, rng, tie.stages.length);
  return { ...match, round: { ...round, ...specialOf(tie.stages[0]) } };
}

/** Probabilidade de uma ronda (a partir da 2.ª) ser dupla, quando a opção está ligada. */
export const DOUBLE_CHANCE = 0.2;
/** Probabilidade de uma ronda que não saiu dupla ser da água (só nas salas online). */
export const WATER_CHANCE = 0.12;
/** Probabilidade de uma ronda ser da morte, a partir da 10.ª. É a mais rara e sorteia-se primeiro. */
export const DEATH_CHANCE = 0.05;
export const DEATH_FROM_ROUND = 10;

/** Probabilidade de cada ronda especial. Sem valor = desligada. */
export interface SpecialChances {
  death?: number;
  double?: number;
  water?: number;
}

/** Sorteia no máximo uma ronda especial, nunca igual à anterior: perde a graça e pesa demasiado. */
function drawSpecial(chances: SpecialChances, number: number, last: Special, rng: Rng): Special {
  for (const kind of ['death', 'double', 'water'] as const) {
    if (kind === 'death' && number < DEATH_FROM_ROUND) continue;
    const chance = chances[kind] ?? 0;
    if (chance > 0 && !last[kind] && rng() < chance) return { [kind]: true };
  }
  return {};
}

/** A roda com quem já tem lugar, mais quem chega agora, no fim. Partidas antigas não a tinham: usa-se a última ordem. */
function seatsWith(match: Match, result: RoundResult, lineup: readonly string[]): string[] {
  const seats = match.seats ?? [...new Set([...result.order, ...match.players.map((p) => p.id)])];
  return [...seats, ...lineup.filter((id) => !seats.includes(id))];
}

/** Ordem da ronda seguinte a um resultado. `lineup` diz quem joga (por omissão, os mesmos); quem volta de uma pausa retoma o seu lugar. */
export function upcomingOrder(match: Match, result: RoundResult, lineup: readonly string[] = result.order): string[] {
  return nextOrder(seatsWith(match, result, lineup), result).filter((id) => lineup.includes(id));
}

/** Quem jogou a ronda atual. Num desempate, `round.order` só tem os empatados. */
export function roundPlayers(match: Match): string[] {
  if (match.pendingTie) return match.pendingTie.stages[0].order;
  const last = match.history[match.history.length - 1];
  return last?.number === match.round.number ? last.order : match.round.order;
}

/** Começa a ronda seguinte com a nova ordem (vencedor em último). `lineup` diz quem a joga; por omissão, os mesmos. */
export function startNextRound(match: Match, rng: Rng = Math.random, chances: SpecialChances = {}, lineup?: Player[]): Match {
  const known = new Set(match.players.map((p) => p.id));
  const newcomers = (lineup ?? []).filter((p) => !known.has(p.id));
  if (match.players.length + newcomers.length > MAX_PLAYERS) {
    throw new GameRuleError(`O máximo é ${MAX_PLAYERS} jogadores.`);
  }
  const recorded = recordResult(match);
  if (recorded.pendingTie) throw new GameRuleError('Há um empate por resolver: joga primeiro o desempate.');
  const result = recorded.history[recorded.history.length - 1];
  // A ordem base é a da ronda principal (o desempate só tem os empatados).
  const ids = lineup?.map((p) => p.id) ?? result.order;
  const order = upcomingOrder(recorded, result, ids);
  const round = createRound(match.round.number + 1, order, rng);
  return {
    ...recorded,
    players: [...recorded.players, ...newcomers],
    seats: seatsWith(recorded, result, ids),
    round: { ...round, ...drawSpecial(chances, round.number, result, rng) },
  };
}

/** O resultado da ronda/desempate atual já foi registado? */
export function isRecorded(match: Match): boolean {
  const { round } = match;
  const level = round.tiebreak ?? 0;
  if (match.pendingTie) {
    const last = match.pendingTie.stages[match.pendingTie.stages.length - 1];
    return last.number === round.number && (last.tiebreak ?? 0) === level;
  }
  const last = match.history[match.history.length - 1];
  return !!last && last.number === round.number;
}

/** Resultado a mostrar agora: o último desempate pendente ou o resultado final da ronda. */
export function currentResult(match: Match): RoundResult | undefined {
  if (match.pendingTie) return match.pendingTie.stages[match.pendingTie.stages.length - 1];
  const last = match.history[match.history.length - 1];
  return last && last.number === match.round.number ? last : undefined;
}

/** Vitórias por jogador na partida (os empates são decididos por desempate). */
export function winsByPlayer(match: Match): Record<string, number> {
  const wins: Record<string, number> = {};
  for (const p of match.players) wins[p.id] = 0;
  for (const r of match.history) for (const id of r.winners) wins[id] = (wins[id] ?? 0) + 1;
  return wins;
}

/**
 * Fecha o turno do jogador ativo à força (ex.: o anfitrião de uma sala online
 * salta alguém que perdeu a ligação). Fica "Parou" com o que tiver, mesmo 0.
 */
export function skipTurn(round: Round): Round {
  const id = currentPlayerId(round);
  if (id === null) throw new GameRuleError('A ronda já terminou.');
  const status = round.status[id] === 'playing' ? { ...round.status, [id]: 'stood' as const } : round.status;
  return advance({ ...round, status });
}

/**
 * Cartas que ainda não saíram, deduzidas das mãos (que são públicas).
 * Permite calcular probabilidades sem conhecer a ordem do baralho,
 * que no modo online fica só no telemóvel do anfitrião.
 */
export function unseenCards(round: Pick<Round, 'hands'>): Card[] {
  const dealt = new Set(Object.values(round.hands).flat().map((c) => c.id));
  return createDeck().filter((c) => !dealt.has(c.id));
}

/**
 * Shots por jogador: 1 por derrota (2 nas duplas, 0 nas da água, 1 dos fortes nas da morte) mais os que lhe mandaram beber.
 * Rondas sem vencedor contam como derrota para todos; quem ganha a ronda não bebe. Quem entrou a meio não paga as rondas em que não estava.
 */
export function lossesByPlayer(match: Match): Record<string, number> {
  const wins = winsByPlayer(match);
  const losses: Record<string, number> = {};
  for (const p of match.players) losses[p.id] = 0;
  for (const { to } of match.orders ?? []) if (to in losses) losses[to]++;
  for (const r of match.history) {
    if (r.water) continue;
    for (const id of r.order) if (id in losses && !r.winners.includes(id)) losses[id] += r.double ? 2 : 1;
  }
  return losses;
}

/** Quantas vezes alguém ainda pode mandar beber: uma por cada 7,5 certo (desempates incluídos), menos as já usadas. */
export function ordersLeft(match: Match, playerId: string): number {
  if (!match.orders) return 0;
  const results = [...match.history.flatMap((r) => [r, ...(r.tiebreaks ?? [])]), ...(match.pendingTie?.stages ?? [])];
  let earned = results.filter((r) => r.ranking.some((e) => e.playerId === playerId && e.status === 'max')).length;
  if (!isRecorded(match) && match.round.status[playerId] === 'max') earned++;
  return Math.max(0, earned - ordersBy(match, playerId));
}

export function ordersBy(match: Match, playerId: string): number {
  return (match.orders ?? []).filter((o) => o.from === playerId).length;
}

/** Melhor pontuação válida de quem já jogou nesta ronda (para mostrar "a bater"). */
export function scoreToBeat(round: Round): { halves: number; playerIds: string[] } | null {
  let best = -1;
  let ids: string[] = [];
  for (const id of round.order.slice(0, round.currentIndex)) {
    if (isOut(round.status[id])) continue;
    const h = round.hands[id].reduce((s, c) => s + c.halves, 0);
    if (h > best) {
      best = h;
      ids = [id];
    } else if (h === best) ids.push(id);
  }
  return best < 0 ? null : { halves: best, playerIds: ids };
}

export interface MatchStats {
  /** Vezes que cada um fez 7,5 certinho (inclui desempates). */
  perfects: Record<string, number>;
  /** Vezes que cada um rebentou (inclui desempates). */
  busts: Record<string, number>;
  /** Maior sequência de rondas seguidas ganhas. */
  streaks: Record<string, number>;
  /** Vitórias sem precisar de jogar (todos os anteriores rebentaram). */
  walkovers: Record<string, number>;
}

/** Estatísticas da noite para o resumo final. */
export function matchStats(match: Match): MatchStats {
  const zero = () => Object.fromEntries(match.players.map((p) => [p.id, 0])) as Record<string, number>;
  const perfects = zero();
  const busts = zero();
  const streaks = zero();
  const walkovers = zero();
  const run = zero();
  for (const result of match.history) {
    for (const stage of [result, ...(result.tiebreaks ?? [])]) {
      for (const e of stage.ranking) {
        if (!(e.playerId in perfects)) continue;
        if (e.status === 'max') perfects[e.playerId]++;
        if (e.status === 'bust') busts[e.playerId]++;
      }
    }
    const last = result.tiebreaks?.length ? result.tiebreaks[result.tiebreaks.length - 1] : result;
    for (const id of result.winners) {
      const entry = last.ranking.find((e) => e.playerId === id);
      if (entry && entry.cards.length === 0 && id in walkovers) walkovers[id]++;
    }
    for (const p of match.players) {
      // Uma pausa não interrompe a sequência.
      if (!result.order.includes(p.id)) continue;
      run[p.id] = result.winners.includes(p.id) ? run[p.id] + 1 : 0;
      streaks[p.id] = Math.max(streaks[p.id], run[p.id]);
    }
  }
  return { perfects, busts, streaks, walkovers };
}
