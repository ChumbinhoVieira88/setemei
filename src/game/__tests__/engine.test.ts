/**
 * Casos de teste obrigatórios do Prompt Mestre (secção 8) + regras de segurança.
 */
import { createDeck, DECK_SIZE, makeCard, rankHalves, seededRng, shuffle } from '../deck';
import {
  advance,
  canDraw,
  computeResult,
  createMatch,
  createRound,
  DEATH_CHANCE,
  drawCard,
  GameRuleError,
  isRoundOver,
  nextOrder,
  recordResult,
  stand as standChecked,
  canStand,
  currentPlayerId,
  startNextRound,
  startTiebreak,
  lossesByPlayer,
  matchStats,
  winsByPlayer,
} from '../engine';
import { bustProbability, formatHalves, handHalves } from '../scoring';
import type { Card, Match, Player, PlayerStatus, Rank, Round, RoundResult, Suit } from '../types';

const c = (rank: Rank, suit: Suit = 'copas'): Card => makeCard(rank, suit);

/**
 * Nos testes de classificação/ordem precisamos de jogadores que param abaixo do melhor
 * (no jogo real isso está bloqueado — ver "Parar abaixo do melhor"). Este atalho só monta o cenário.
 */
function stand(round: Round): Round {
  const id = currentPlayerId(round)!;
  return round.status[id] === 'playing' ? { ...round, status: { ...round.status, [id]: 'stood' } } : round;
}

/**
 * Cria uma ronda em que o baralho está "viciado": as cartas saem pela ordem dada.
 * (drawCard tira do fim do array, por isso invertemos.)
 */
function riggedRound(order: string[], cardsInDrawOrder: Card[]): Round {
  const round = createRound(1, order, seededRng(1));
  const used = new Set(cardsInDrawOrder.map((x) => x.id));
  const rest = round.deck.filter((x) => !used.has(x.id));
  return { ...round, deck: [...rest, ...cardsInDrawOrder.slice().reverse()] };
}

const players = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Jogador ${i + 1}`,
    colorIndex: i,
    avatar: '🂡',
  }));

describe('Baralho', () => {
  it('tem exatamente as 40 cartas definidas, sem 8/9/10 nem jokers', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(40);
    expect(DECK_SIZE).toBe(40);
    expect(new Set(deck.map((x) => x.id)).size).toBe(40);
    const ranks = new Set(deck.map((x) => x.rank));
    expect([...ranks].sort()).toEqual(['2', '3', '4', '5', '6', '7', 'A', 'J', 'K', 'Q']);
  });

  it('baralhar não perde nem duplica cartas', () => {
    const deck = createDeck();
    const s = shuffle(deck, seededRng(42));
    expect(s).toHaveLength(40);
    expect(new Set(s.map((x) => x.id))).toEqual(new Set(deck.map((x) => x.id)));
    expect(s.map((x) => x.id)).not.toEqual(deck.map((x) => x.id));
  });

  it('nenhuma carta sai duas vezes na mesma ronda (40 tiragens)', () => {
    let round = createRound(1, ['a', 'b'], seededRng(7));
    const seen: string[] = [];
    // Forçamos o jogador a continuar a jogar para tirar o baralho todo.
    while (round.deck.length > 0) {
      round = { ...round, status: { ...round.status, a: 'playing' }, hands: { ...round.hands, a: [] } };
      round = drawCard(round);
      seen.push(round.hands.a[0].id);
    }
    expect(seen).toHaveLength(40);
    expect(new Set(seen).size).toBe(40);
  });
});

describe('Cartas especiais', () => {
  it('Valete, Dama e Rei valem 0,5; Ás vale 1; 2–7 valem o número', () => {
    expect(rankHalves('J')).toBe(1);
    expect(rankHalves('Q')).toBe(1);
    expect(rankHalves('K')).toBe(1);
    expect(rankHalves('A')).toBe(2);
    expect(rankHalves('7')).toBe(14);
    expect(formatHalves(handHalves([c('J'), c('Q'), c('K')]))).toBe('1,5');
    expect(formatHalves(handHalves([c('A'), c('2')]))).toBe('3');
  });

  it('a soma não tem erros de precisão', () => {
    const hand = [c('K', 'copas'), c('K', 'paus'), c('K', 'ouros'), c('K', 'espadas'), c('J'), c('Q')];
    expect(formatHalves(handHalves(hand))).toBe('3');
  });
});

describe('Turnos', () => {
  it('pontuação exata: 7,5 bloqueia novas cartas e continua elegível para vencer', () => {
    let r = riggedRound(['a', 'b'], [c('7'), c('J'), c('5', 'paus')]);
    r = drawCard(drawCard(r));
    expect(r.status.a).toBe('max');
    expect(canDraw(r)).toBe(false);
    expect(() => drawCard(r)).toThrow(GameRuleError);
    r = advance(r);
    r = stand(drawCard(r)); // b fica com 5
    r = advance(r);
    const res = computeResult(r);
    expect(res.winners).toEqual(['a']);
  });

  it('ultrapassar o limite: com 7 e recebe 1 (Ás) é eliminado imediatamente', () => {
    let r = riggedRound(['a', 'b'], [c('7'), c('A')]);
    r = drawCard(r);
    expect(r.status.a).toBe('playing');
    r = drawCard(r);
    expect(handHalves(r.hands.a)).toBe(16);
    expect(r.status.a).toBe('bust');
    expect(() => drawCard(r)).toThrow(GameRuleError);
    expect(() => standChecked(r)).toThrow(GameRuleError);
  });

  it('parar voluntariamente com 6,5 fecha a pontuação e avança', () => {
    let r = riggedRound(['a', 'b'], [c('6'), c('Q')]);
    r = stand(drawCard(drawCard(r)));
    expect(r.status.a).toBe('stood');
    expect(formatHalves(handHalves(r.hands.a))).toBe('6,5');
    expect(() => drawCard(r)).toThrow(GameRuleError);
    r = advance(r);
    expect(r.currentIndex).toBe(1);
    expect(r.status.b).toBe('playing');
  });

  it('não deixa passar a vez enquanto o jogador está a jogar', () => {
    const r = riggedRound(['a', 'b'], [c('3')]);
    expect(() => advance(drawCard(r))).toThrow(GameRuleError);
  });

  it('não deixa parar sem ter pelo menos uma carta', () => {
    expect(() => standChecked(createRound(1, ['a', 'b']))).toThrow(GameRuleError);
  });

  it('as cartas de quem parou ou rebentou continuam fora do baralho', () => {
    let r = riggedRound(['a', 'b'], [c('7'), c('6')]);
    r = advance(drawCard(drawCard(r))); // a rebenta com 13
    expect(r.deck).toHaveLength(38);
    expect(r.deck.some((x) => x.id === '7-copas' || x.id === '6-copas')).toBe(false);
  });
});

describe('Resultados', () => {
  it('empate: dois jogadores com 7 ficam ambos empatados no topo (vão a desempate)', () => {
    let r = riggedRound(['a', 'b', 'c'], [c('7', 'copas'), c('7', 'paus'), c('3')]);
    r = advance(stand(drawCard(r)));
    r = advance(stand(drawCard(r)));
    r = advance(stand(drawCard(r)));
    const res = computeResult(r);
    expect(res.winners).toEqual(['a', 'b']);
    expect(res.ranking.map((e) => e.playerId)).toEqual(['a', 'b', 'c']);
  });

  /** Ronda terminada em que todos rebentaram (hoje só acontece se o anfitrião online saltar alguém). */
  function allBustRound(): Round {
    const r = riggedRound(['a', 'b'], []);
    return {
      ...r,
      hands: { a: [c('7', 'copas'), c('7', 'paus')], b: [c('6', 'copas'), c('6', 'paus')] },
      status: { a: 'bust', b: 'bust' },
      currentIndex: 2,
    };
  }

  it('sem vencedor quando todos rebentam', () => {
    const res = computeResult(allBustRound());
    expect(res.winners).toEqual([]);
    expect(res.busted).toEqual(['b', 'a']); // eliminados ordenados por menor excesso
  });

  it('não calcula resultados com turnos por concluir', () => {
    const r = riggedRound(['a', 'b'], [c('3')]);
    expect(() => computeResult(r)).toThrow(GameRuleError);
  });

  it('eliminados aparecem depois dos válidos, mesmo com mais pontos', () => {
    let r = riggedRound(['a', 'b', 'c'], [c('7'), c('2'), c('J'), c('3')]);
    r = advance(drawCard(drawCard(r))); // a: 9 → rebenta
    r = advance(stand(drawCard(r))); // b: 0,5
    r = advance(stand(drawCard(r))); // c: 3
    const res = computeResult(r);
    expect(res.ranking.map((e) => e.playerId)).toEqual(['c', 'b', 'a']);
    expect(res.winners).toEqual(['c']);
  });

  it('com 2 jogadores, se o 1.º rebenta o 2.º ganha com 0', () => {
    let r = riggedRound(['a', 'b'], [c('7'), c('2')]);
    r = advance(drawCard(drawCard(r)));
    const res = computeResult(r);
    expect(res.ranking.map((e) => e.playerId)).toEqual(['b', 'a']);
    expect(res.winners).toEqual(['b']);
  });
});

describe('Ordem da ronda seguinte', () => {
  const seats = ['marcio', 'nono', 'bibi', 'guigui', 'mae'];

  it('começa quem está a seguir a quem ganhou e dá a volta (exemplos do Márcio)', () => {
    const second = nextOrder(seats, { order: seats, winners: ['bibi'] });
    expect(second).toEqual(['guigui', 'mae', 'marcio', 'nono', 'bibi']);
    expect(nextOrder(seats, { order: second, winners: ['marcio'] })).toEqual(['nono', 'bibi', 'guigui', 'mae', 'marcio']);
  });

  it('se ganhar o último da roda, começa o primeiro', () => {
    expect(nextOrder(seats, { order: seats, winners: ['mae'] })).toEqual(seats);
  });

  it('sem vencedor começa a mesma pessoa', () => {
    const order = ['guigui', 'mae', 'marcio', 'nono', 'bibi'];
    expect(nextOrder(seats, { order, winners: [] })).toEqual(order);
  });

  it('startNextRound aplica a ordem, regista o histórico e baralha de novo', () => {
    let m = createMatch(players(3), ['p1', 'p2', 'p3'], seededRng(3));
    m = {
      ...m,
      round: riggedRound(['p1', 'p2', 'p3'], [c('7'), c('5'), c('4')]),
    };
    let r = m.round;
    r = advance(stand(drawCard(r)));
    r = advance(stand(drawCard(r)));
    r = advance(stand(drawCard(r)));
    m = recordResult({ ...m, round: r });
    m = recordResult(m); // idempotente
    expect(m.history).toHaveLength(1);
    const next = startNextRound(m, seededRng(9));
    expect(next.history).toHaveLength(1);
    expect(next.round.number).toBe(2);
    expect(next.round.order).toEqual(['p2', 'p3', 'p1']);
    expect(next.round.deck).toHaveLength(40);
    expect(winsByPlayer(next)).toEqual({ p1: 1, p2: 0, p3: 0 });
  });
});

describe('Vários jogadores', () => {
  it.each([2, 3, 5, 8, 10])('uma ronda completa funciona com %i jogadores', (n) => {
    const rng = seededRng(n * 101);
    const ids = players(n).map((p) => p.id);
    let r = createRound(1, ids, rng);
    let draws = 0;
    while (!isRoundOver(r)) {
      r = drawCard(r);
      draws++;
      // Estratégia simples: pede até ter 5 ou mais.
      const id = ids[r.currentIndex];
      if (r.status[id] === 'playing' && handHalves(r.hands[id]) >= 10) r = stand(r);
      if (r.status[id] !== 'playing') r = advance(r);
    }
    expect(r.deck.length).toBe(40 - draws);
    const all = Object.values(r.hands).flat().map((x) => x.id);
    expect(new Set(all).size).toBe(all.length);
    const res = computeResult(r);
    expect(res.ranking).toHaveLength(n);
  });

  it('rejeita partidas com menos de 2 jogadores ou nomes vazios', () => {
    expect(() => createMatch(players(1), ['p1'])).toThrow(GameRuleError);
    const ps = players(2);
    ps[1] = { ...ps[1], name: '  ' };
    expect(() => createMatch(ps, ['p1', 'p2'])).toThrow(GameRuleError);
  });
});

describe('Risco de rebentar', () => {
  it('calcula a probabilidade com base no baralho restante', () => {
    const deck = [c('A'), c('7'), c('J'), c('2')];
    // Com 6,5 (13 meios), há espaço para 1 ponto: rebentam 7 e 2.
    expect(bustProbability(13, deck)).toBe(0.5);
    expect(bustProbability(0, deck)).toBe(0);
  });
});

describe('Desempate', () => {
  /** Joga a ronda atual: cada jogador recebe as cartas indicadas e para (ou rebenta). */
  function playRound(m: ReturnType<typeof createMatch>, handsInOrder: Card[][]) {
    let r = riggedRound(m.round.order, handsInOrder.flat());
    r = { ...r, number: m.round.number, ...(m.round.tiebreak ? { tiebreak: m.round.tiebreak } : {}) };
    for (const hand of handsInOrder) {
      for (let i = 0; i < hand.length; i++) r = drawCard(r);
      const id = r.order[r.currentIndex];
      r = r.status[id] === 'playing' ? advance(stand(r)) : advance(r);
    }
    return recordResult({ ...m, round: r });
  }

  it('empate na pontuação máxima obriga a desempate só entre os empatados', () => {
    let m = createMatch(players(3), ['p1', 'p2', 'p3'], seededRng(1));
    m = playRound(m, [[c('7', 'copas')], [c('3', 'copas')], [c('7', 'paus')]]);
    expect(m.history).toHaveLength(0);
    expect(m.pendingTie?.contenders).toEqual(['p1', 'p3']);
    expect(() => startNextRound(m)).toThrow(GameRuleError);

    m = startTiebreak(m, seededRng(2));
    expect(m.round.order).toEqual(['p1', 'p3']);
    expect(m.round.tiebreak).toBe(1);
    expect(m.round.number).toBe(1);
    expect(m.round.deck).toHaveLength(40); // baralho novo

    m = playRound(m, [[c('5', 'copas')], [c('6', 'copas')]]);
    expect(m.pendingTie).toBeNull();
    expect(m.history).toHaveLength(1);
    expect(m.history[0].winners).toEqual(['p3']);
    expect(m.history[0].tiebreaks).toHaveLength(1);
    // Classificação final: o vencedor do desempate em 1.º, mesmo tendo jogado depois.
    expect(m.history[0].ranking.map((e) => e.playerId)).toEqual(['p3', 'p1', 'p2']);

    const next = startNextRound(m, seededRng(3));
    expect(next.round.order).toEqual(['p1', 'p2', 'p3']); // vencedor do desempate em último
    expect(next.round.tiebreak).toBeUndefined();
    expect(winsByPlayer(next)).toEqual({ p1: 0, p2: 0, p3: 1 });
    expect(lossesByPlayer(next)).toEqual({ p1: 1, p2: 1, p3: 0 });
  });

  it('novo empate no desempate → outro desempate; se o 1.º rebenta, o outro ganha sem jogar', () => {
    let m = createMatch(players(3), ['p1', 'p2', 'p3'], seededRng(1));
    m = playRound(m, [[c('6', 'copas')], [c('6', 'paus')], [c('6', 'ouros')]]);
    expect(m.pendingTie?.contenders).toEqual(['p1', 'p2', 'p3']);

    m = playRound(startTiebreak(m), [[c('4', 'copas')], [c('2', 'copas')], [c('4', 'paus')]]);
    expect(m.pendingTie?.contenders).toEqual(['p1', 'p3']);

    // p1 rebenta: p3 ganha logo, sem pedir cartas.
    m = startTiebreak(m);
    let r = riggedRound(m.round.order, [c('7', 'copas'), c('7', 'paus')]);
    r = { ...r, tiebreak: m.round.tiebreak };
    r = advance(drawCard(drawCard(r)));
    expect(isRoundOver(r)).toBe(true);
    expect(r.hands.p3).toHaveLength(0);
    m = recordResult({ ...m, round: r });
    expect(m.pendingTie).toBeNull();
    expect(m.history[0].winners).toEqual(['p3']);
    expect(m.history[0].tiebreaks).toHaveLength(2);
    // p3 ganhou, p1 chegou ao último desempate, p2 caiu no primeiro.
    expect(m.history[0].ranking.map((e) => e.playerId)).toEqual(['p3', 'p1', 'p2']);
  });

  it('com 3 no desempate, só ganha sem jogar quando os 2 primeiros rebentam', () => {
    let r = riggedRound(['a', 'b', 'c'], [c('7', 'copas'), c('7', 'paus'), c('3', 'copas')]);
    r = { ...r, tiebreak: 1 };
    r = advance(drawCard(drawCard(r))); // a rebenta
    expect(r.currentIndex).toBe(1); // b ainda joga
    r = advance(stand(drawCard(r))); // b fica com 3
    expect(r.status.c).toBe('playing'); // c tem de jogar para bater o b
  });

  it('ronda normal: se os anteriores rebentam todos, o último ganha sem jogar', () => {
    let r = riggedRound(['a', 'b', 'c'], [c('7', 'copas'), c('7', 'paus'), c('7', 'ouros'), c('6', 'copas')]);
    r = advance(drawCard(drawCard(r))); // a rebenta
    expect(r.status.b).toBe('playing'); // ainda faltam 2: b joga
    r = advance(drawCard(drawCard(r))); // b rebenta
    expect(isRoundOver(r)).toBe(true);
    expect(computeResult(r).winners).toEqual(['c']);
  });

  it('sem vencedor na ronda principal não há desempate', () => {
    let m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
    const r = m.round;
    m = recordResult({
      ...m,
      round: { ...r, hands: { p1: [c('7', 'copas'), c('7', 'paus')], p2: [c('7', 'ouros'), c('6', 'copas')] }, status: { p1: 'bust', p2: 'bust' }, currentIndex: 2 },
    });
    expect(m.pendingTie).toBeNull();
    expect(m.history[0].winners).toEqual([]);
    expect(lossesByPlayer(m)).toEqual({ p1: 1, p2: 1 }); // sem vencedor, todos bebem
  });
});

describe('Estatísticas da noite', () => {
  const entry = (playerId: string, status: PlayerStatus, cards: Card[]) => ({ playerId, status, cards, halves: handHalves(cards) });
  const result = (n: number, ranking: ReturnType<typeof entry>[], winners: string[], tiebreaks?: RoundResult[]): RoundResult => ({
    number: n,
    order: ranking.map((e) => e.playerId),
    ranking,
    winners,
    busted: ranking.filter((e) => e.status === 'bust').map((e) => e.playerId),
    tiebreaks,
  });

  it('conta 7,5, rebentanços, sequências e vitórias sem jogar (incluindo desempates)', () => {
    const base = createMatch(players(3), ['p1', 'p2', 'p3'], seededRng(1));
    const history: RoundResult[] = [
      result(1, [entry('p1', 'max', [c('7'), c('Q')]), entry('p2', 'stood', [c('5')]), entry('p3', 'bust', [c('7'), c('2')])], ['p1']),
      // empate a 7 entre p1 e p2; no desempate p1 rebenta e p2 ganha sem jogar
      result(
        2,
        [entry('p2', 'stood', [c('7')]), entry('p1', 'stood', [c('7', 'paus')]), entry('p3', 'bust', [c('6'), c('3')])],
        ['p2'],
        [result(2, [entry('p2', 'stood', []), entry('p1', 'bust', [c('6'), c('4')])], ['p2'])],
      ),
      result(3, [entry('p2', 'max', [c('7'), c('J')]), entry('p1', 'stood', [c('4')]), entry('p3', 'stood', [c('2')])], ['p2']),
    ];
    const s = matchStats({ ...base, history } as Match);
    expect(s.perfects).toEqual({ p1: 1, p2: 1, p3: 0 });
    expect(s.busts).toEqual({ p1: 1, p2: 0, p3: 2 });
    expect(s.streaks).toEqual({ p1: 1, p2: 2, p3: 0 });
    expect(s.walkovers).toEqual({ p1: 0, p2: 1, p3: 0 });
  });
});

describe('Ronda dupla', () => {
  const always = () => 0; // rng que devolve sempre 0 → abaixo de qualquer probabilidade
  function playRound(m: Match, handsInOrder: Card[][]) {
    let r = riggedRound(m.round.order, handsInOrder.flat());
    r = { ...r, number: m.round.number, tiebreak: m.round.tiebreak, double: m.round.double, death: m.round.death };
    for (const hand of handsInOrder) {
      for (let i = 0; i < hand.length; i++) r = drawCard(r);
      const id = r.order[r.currentIndex];
      r = r.status[id] === 'playing' ? advance(stand(r)) : advance(r);
    }
    return recordResult({ ...m, round: r });
  }

  it('com a opção desligada nunca há rondas duplas', () => {
    let m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
    m = playRound(m, [[c('7')], [c('5')]]);
    expect(startNextRound(m, always).round.double).toBeUndefined();
  });

  it('quem perde uma ronda dupla bebe 2; nunca há duas duplas seguidas; o desempate herda a dupla', () => {
    let m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
    m = playRound(m, [[c('7')], [c('5')]]);
    m = startNextRound(m, always, { double: 0.2 });
    expect(m.round.double).toBe(true);
    // empate a 7 → desempate continua a ser duplo
    m = playRound(m, [[c('7', 'paus')], [c('7', 'ouros')]]);
    expect(m.pendingTie).toBeTruthy();
    m = startTiebreak(m, seededRng(5));
    expect(m.round.double).toBe(true);
    m = playRound(m, [[c('6')], [c('5')]]);
    expect(m.history[1].double).toBe(true);
    // ronda 1: p2 perde (1); ronda 2 (dupla, ordem p2,p1): p2 ganha o desempate, p1 bebe 2
    expect(lossesByPlayer(m)).toEqual({ p1: 2, p2: 1 });
    expect(startNextRound(m, always, { double: 0.2 }).round.double).toBeUndefined();
  });

  const atRound = (m: Match, number: number): Match => ({ ...m, round: { ...m.round, number } });

  it('ronda da morte: um só shot, não se junta à dupla, passa ao desempate e nunca sai duas vezes seguidas', () => {
    const all = { death: 0.05, double: 0.2, water: 0.12 };
    let m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
    m = playRound(atRound(m, 9), [[c('7')], [c('5')]]);
    m = startNextRound(m, always, all);
    expect(m.round.death).toBe(true);
    expect(m.round.double).toBeUndefined();
    m = playRound(m, [[c('7', 'paus')], [c('7', 'ouros')]]);
    m = startTiebreak(m, seededRng(5));
    expect(m.round.death).toBe(true);
    m = playRound(m, [[c('6')], [c('5')]]);
    expect(m.history[1].death).toBe(true);
    expect(lossesByPlayer(m)).toEqual({ p1: 1, p2: 1 });
    const after = startNextRound(m, always, all).round;
    expect(after.death).toBeUndefined();
    expect(after.double).toBe(true);
  });

  it('a ronda da morte só pode sair a partir da ronda 10', () => {
    const next = (number: number) => {
      const m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
      return startNextRound(playRound(atRound(m, number - 1), [[c('7')], [c('5')]]), always, { death: 0.05 }).round;
    };
    expect([2, 9, 10, 11].map((n) => [next(n).number, !!next(n).death])).toEqual([[2, false], [9, false], [10, true], [11, true]]);
  });

  it('a ronda da morte sai cerca de 5% das vezes', () => {
    let m = createMatch(players(2), ['p1', 'p2'], seededRng(1));
    m = playRound(atRound(m, 9), [[c('7')], [c('5')]]);
    const rng = seededRng(77);
    let deaths = 0;
    for (let i = 0; i < 4000; i++) if (startNextRound(m, rng, { death: DEATH_CHANCE, double: 0.2 }).round.death) deaths++;
    expect(deaths / 4000).toBeGreaterThan(0.035);
    expect(deaths / 4000).toBeLessThan(0.065);
  });
});

describe('Parar abaixo do melhor', () => {
  it('quem está abaixo da melhor pontuação não pode parar; igual (empate) pode', () => {
    let r = riggedRound(['a', 'b', 'c'], [c('7'), c('7', 'paus'), c('4')]);
    r = advance(standChecked(drawCard(r))); // a: 7
    r = advance(standChecked(drawCard(r))); // b: 7 → empata, pode parar
    r = drawCard(r); // c: 4
    expect(canStand(r)).toBe(false);
    expect(() => standChecked(r)).toThrow(GameRuleError);
  });

  it('o último para sozinho assim que passa a melhor pontuação (já ganhou)', () => {
    let r = riggedRound(['a', 'b'], [c('5'), c('4'), c('2')]);
    r = advance(standChecked(drawCard(r))); // a: 5
    r = drawCard(r); // b: 4 → ainda abaixo, continua
    expect(r.status.b).toBe('playing');
    r = drawCard(r); // b: 6 → passa o 5
    expect(r.status.b).toBe('stood');
    expect(computeResult(advance(r)).winners).toEqual(['b']);
  });

  it('o primeiro a jogar pode parar quando quiser', () => {
    const r = drawCard(riggedRound(['a', 'b'], [c('2')]));
    expect(canStand(r)).toBe(true);
  });
});
