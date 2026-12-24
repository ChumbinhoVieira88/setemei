import { makeCard, seededRng } from '../../game/deck';
import { currentPlayerId, lossesByPlayer, ordersLeft, startNextRound } from '../../game/engine';
import type { Card } from '../../game/types';
import { createHostRoom, hostReducer, PRESENCE_TIMEOUT_MS, toPublic, TURN_GRACE_MS, type HostEvent, type HostRoom } from '../host';
import { generateRoomCode, isValidRoomCode, joiningOf, MOMENT_MS, newcomersOf, normalizeRoomCode, TURN_MS, turnKeyOf, type Profile } from '../protocol';
import { createReactionGate } from '../reactions';

const prof = (name: string): Profile => ({ name, avatar: '🦊', colorIndex: 0 });
const hello = (id: string, name: string, secret = `s-${id}`): HostEvent => ({ t: 'hello', clientId: id, secret, profile: prof(name) });

function run(room: HostRoom, ...events: HostEvent[]): HostRoom {
  return events.reduce((r, e) => hostReducer(r, e, 1000, seededRng(5)).room, room);
}

/** Vicia o baralho da ronda atual: as cartas saem pela ordem dada. */
function rig(room: HostRoom, cards: Card[]): HostRoom {
  const m = room.match!;
  const used = new Set(cards.map((c) => c.id));
  const rest = m.round.deck.filter((c) => !used.has(c.id));
  return { ...room, match: { ...m, round: { ...m.round, deck: [...rest, ...cards.slice().reverse()] } } };
}

const act = (room: HostRoom, id: string, action: 'draw' | 'stand' | 'advance'): HostEvent => ({
  t: 'act',
  clientId: id,
  secret: `s-${id}`,
  action,
  turnKey: turnKeyOf(room.match!),
});

describe('Códigos de sala', () => {
  it('gera códigos válidos e normaliza o que o jogador escreve', () => {
    for (let i = 0; i < 50; i++) expect(isValidRoomCode(generateRoomCode())).toBe(true);
    expect(normalizeRoomCode(' k7-qf ')).toBe('K7QF');
    expect(isValidRoomCode('K0QF')).toBe(false); // 0 não existe no alfabeto
  });
});

describe('Lobby', () => {
  it('o anfitrião pode jogar ou só gerir a sala', () => {
    expect(createHostRoom('ABCD', 'h', prof('Márcio')).players).toHaveLength(1);
    expect(createHostRoom('ABCD', 'h', null).players).toHaveLength(0);
  });

  it('jogadores entram, nomes repetidos ficam distintos e o "ping" não duplica', () => {
    const r = run(createHostRoom('ABCD', 'h', prof('Ana')), hello('a', 'Ana'), hello('b', 'Rui'), hello('a', 'Ana'));
    expect(r.players.map((p) => p.name)).toEqual(['Ana', 'Ana 2', 'Rui']);
    // Todos chegaram com 🦊 e cor 0: cada um fica com avatar e cor diferentes.
    expect(new Set(r.players.map((p) => p.avatar)).size).toBe(3);
    expect(new Set(r.players.map((p) => p.colorIndex)).size).toBe(3);
  });

  it('recusa quem entra com a sala cheia', () => {
    let r = createHostRoom('ABCD', 'h', null);
    for (let i = 0; i < 10; i++) r = run(r, hello(`p${i}`, `P${i}`));
    expect(hostReducer(r, hello('x', 'X')).reject?.reason).toMatch(/cheia/);
  });

  it('não deixa alguém fazer-se passar por outro (segredo errado)', () => {
    let r = run(createHostRoom('ABCD', 'h', null), hello('a', 'Ana'), hello('b', 'Rui'));
    r = run(r, { t: 'bye', clientId: 'a', secret: 'errado' });
    expect(r.players).toHaveLength(2);
  });

  it('o anfitrião pode expulsar no lobby e precisa de 2 jogadores para começar', () => {
    let r = run(createHostRoom('ABCD', 'h', prof('H')), hello('a', 'A'), { t: 'host:kick', clientId: 'a' }, { t: 'host:start' });
    expect(r.phase).toBe('lobby');
    r = run(r, hello('b', 'B'), { t: 'host:start' });
    expect(r.phase).toBe('playing');
  });

  it('quem foi expulso não volta a entrar com o "ping" seguinte', () => {
    const r = run(createHostRoom('ABCD', 'h', prof('H')), hello('a', 'A'), { t: 'host:kick', clientId: 'a' });
    const again = hostReducer(r, hello('a', 'A'));
    expect(again.room.players.map((p) => p.id)).toEqual(['h']);
    expect(again.reject?.reason).toMatch(/tirou-te/);
  });
});

describe('Entrar a meio da partida', () => {
  /** Ronda 1 entre h e a, em que ganha quem joga em último; z chega a meio. */
  function lateJoin() {
    let r = run(createHostRoom('ABCD', 'h', prof('H')), hello('a', 'A'), { t: 'host:start' });
    const before = r.match!.round;
    r = run(r, hello('z', 'Z'));
    return { r, before };
  }
  const finish = (r: HostRoom) => {
    // Todos saltados ficam a 0: dá empate.
    while (r.phase === 'playing') r = run(r, { t: 'host:skip' });
    return r;
  };

  it('entra na sala sem mexer na ronda que está a decorrer', () => {
    const { r, before } = lateJoin();
    expect(r.players.map((p) => p.id)).toEqual(['h', 'a', 'z']);
    expect(r.match!.round).toBe(before);
    expect(r.match!.players).toHaveLength(2);
    expect(newcomersOf(r).map((p) => p.id)).toEqual(['z']);
  });

  it('joga em primeiro na ronda seguinte, com o vencedor em último e sem shots atrasados', () => {
    let { r } = lateJoin();
    const [first, second] = r.match!.round.order;
    // O primeiro rebenta (7 + 7): o segundo ganha sem jogar.
    r = rig(r, [makeCard('7', 'copas'), makeCard('7', 'paus')]);
    const play = (action: 'draw' | 'advance'): HostEvent => (first === 'h' ? { t: 'host:act', action } : act(r, first, action));
    r = run(r, play('draw'), play('draw'), play('advance'));
    expect(r.phase).toBe('results');
    r = run(r, { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual(['z', first, second]);
    expect(newcomersOf(r)).toEqual([]);
    expect(lossesByPlayer(r.match!)).toMatchObject({ [first]: 1, [second]: 0, z: 0 });
  });

  it('não entra no desempate de uma ronda em que não esteve', () => {
    const { r } = lateJoin();
    const tied = finish(r);
    expect(tied.match!.pendingTie).toBeTruthy();
    expect(run(tied, { t: 'host:tiebreak' }).match!.round.order).not.toContain('z');
  });

  it('se desistir antes de jogar sai da sala; se perder a ligação fica à espera', () => {
    const { r } = lateJoin();
    expect(run(r, { t: 'bye', clientId: 'z', secret: 's-z' }).players.map((p) => p.id)).toEqual(['h', 'a']);
    const gone = hostReducer({ ...r, lastSeen: { a: 50_000, z: 0 } }, { t: 'host:tick' }, 50_000).room;
    expect(newcomersOf(gone)[0].connected).toBe(false);
  });

  it('respeita o máximo de jogadores', () => {
    let r = createHostRoom('ABCD', 'h', null);
    for (let i = 0; i < 10; i++) r = run(r, hello(`p${i}`, `P${i}`));
    r = run(r, { t: 'host:start' });
    expect(hostReducer(r, hello('x', 'X')).reject?.reason).toMatch(/cheia/);
  });
});

describe('Desistir e pausar', () => {
  const seat = (id: string, want: 'play' | 'pause' | 'quit'): HostEvent =>
    id === 'h' ? { t: 'host:seat', want } : { t: 'seat', clientId: id, secret: `s-${id}`, want };
  const move = (r: HostRoom, id: string, action: 'draw' | 'stand' | 'advance'): HostEvent =>
    id === 'h' ? { t: 'host:act', action } : act(r, id, action);
  const start = (...ids: string[]) =>
    run(createHostRoom('ABCD', 'h', prof('H')), ...ids.map((id) => hello(id, id.toUpperCase())), { t: 'host:start' });
  const current = (r: HostRoom) => currentPlayerId(r.match!.round);
  const last = (r: HostRoom) => r.match!.history.at(-1)!;

  it('desistir na sua vez passa a vez, conta como derrota e tira das rondas seguintes', () => {
    let r = start('a', 'b');
    const [x, y, z] = r.match!.round.order;
    r = run(r, seat(x, 'quit'));
    expect(current(r)).toBe(y);
    expect(r.players.find((p) => p.id === x)).toMatchObject({ seat: 'quit', quitRound: 1 });
    r = rig(r, [makeCard('5', 'copas'), makeCard('6', 'copas')]);
    r = run(r, move(r, y, 'draw'), move(r, y, 'stand'));
    r = run(r, move(r, z, 'draw'), move(r, z, 'advance'));
    expect(r.phase).toBe('results');
    expect(last(r).winners).toEqual([z]);
    expect(last(r).busted).toEqual([]);
    expect(lossesByPlayer(r.match!)).toEqual({ [x]: 1, [y]: 1, [z]: 0 });
    r = run(r, { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual([y, z]);
  });

  it('desistir antes da sua vez: é saltado quando lá chega', () => {
    let r = start('a', 'b');
    const [x, y, z] = r.match!.round.order;
    r = run(r, seat(y, 'quit'));
    expect(current(r)).toBe(x);
    r = rig(r, [makeCard('5', 'copas')]);
    r = run(r, move(r, x, 'draw'), move(r, x, 'stand'));
    expect(current(r)).toBe(z);
  });

  it('desistir depois de ter parado anula a pontuação a bater', () => {
    let r = start('a', 'b');
    const [x, y] = r.match!.round.order;
    r = rig(r, [makeCard('7', 'copas'), makeCard('2', 'copas')]);
    r = run(r, move(r, x, 'draw'), move(r, x, 'stand'), seat(x, 'quit'));
    r = run(r, move(r, y, 'draw'), move(r, y, 'stand'));
    expect(r.match!.round.status[y]).toBe('stood');
  });

  it('a dois, quem fica ganha logo; sem adversários não há nova ronda', () => {
    let r = start('a');
    const [x, y] = r.match!.round.order;
    r = run(r, seat(y, 'quit'));
    expect(r.phase).toBe('results');
    expect(last(r).winners).toEqual([x]);
    expect(run(r, { t: 'host:nextRound' }).phase).toBe('results');
    r = run(r, seat(y, 'play'), { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual([y, x]);
  });

  it('desistir num empate a dois dá a vitória ao outro; a três, os outros desempatam', () => {
    const tie = (...ids: string[]) => {
      let r = start(...ids);
      while (r.phase === 'playing') r = run(r, { t: 'host:skip' });
      return r;
    };
    let r = tie('a');
    const [x, y] = r.match!.round.order;
    r = run(r, seat(x, 'quit'));
    expect(r.match!.pendingTie).toBeNull();
    expect(last(r).winners).toEqual([y]);

    r = tie('a', 'b');
    const [p, q, s] = r.match!.round.order;
    r = run(r, seat(p, 'quit'));
    expect(r.match!.pendingTie!.contenders).toEqual([q, s]);
    expect(run(r, { t: 'host:tiebreak' }).match!.round.order).toEqual([q, s]);
  });

  it('num desempate, se um rebenta e o outro desiste, ganha quem rebentou', () => {
    let r = start('a');
    while (r.phase === 'playing') r = run(r, { t: 'host:skip' });
    r = run(r, { t: 'host:tiebreak' });
    const [x, y] = r.match!.round.order;
    r = rig(r, [makeCard('7', 'copas'), makeCard('7', 'paus')]);
    r = run(r, move(r, x, 'draw'), move(r, x, 'draw'), seat(y, 'quit'));
    expect(last(r).winners).toEqual([x]);
  });

  it('pausar: acaba a ronda, falha a seguinte sem shots e volta ao seu lugar', () => {
    let r = start('a', 'b');
    const [x, y, z] = r.match!.round.order;
    r = run(r, seat(y, 'pause'));
    expect(r.match!.round.order).toContain(y);
    // x e y rebentam: z ganha sem jogar.
    const bustNow = () => {
      const id = current(r)!;
      r = rig(r, [makeCard('7', 'copas'), makeCard('7', 'paus')]);
      r = run(r, move(r, id, 'draw'), move(r, id, 'draw'));
      r = run(r, move(r, id, 'advance'));
    };
    bustNow();
    bustNow();
    expect(last(r).winners).toEqual([z]);
    r = run(r, { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual([x, z]);
    bustNow();
    expect(lossesByPlayer(r.match!)).toEqual({ [x]: 2, [y]: 1, [z]: 0 });
    r = run(r, seat(y, 'play'));
    expect(joiningOf(r).map((p) => p.id)).toEqual([y]);
    r = run(r, { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual([x, y, z]);
    expect(r.match!.players).toHaveLength(3);
  });

  it('voltar e desistir outra vez na mesma ronda não repete o espetáculo', () => {
    let r = start('a', 'b');
    r = run(r, seat('a', 'quit'));
    const first = r.players.find((p) => p.id === 'a')!.quitRound;
    r = run(r, seat('a', 'play'), seat('a', 'quit'));
    expect(r.players.find((p) => p.id === 'a')!.quitRound).toBe(first);
  });

  it('ninguém pode desistir em nome de outro', () => {
    const r = start('a', 'b');
    expect(run(r, { t: 'seat', clientId: 'a', secret: 'errado', want: 'quit' })).toBe(r);
  });
});

describe('Reações', () => {
  it('só aceita emojis da lista e trava quem carrega sem parar', () => {
    const accept = createReactionGate();
    expect(accept({ clientId: 'a', emoji: '🔥' }, 1000)).toBe(true);
    expect(accept({ clientId: 'a', emoji: '😂' }, 1100)).toBe(false);
    expect(accept({ clientId: 'b', emoji: '😂' }, 1100)).toBe(true);
    expect(accept({ clientId: 'a', emoji: '😂' }, 1600)).toBe(true);
    expect(accept({ clientId: 'c', emoji: 'xxx' as never }, 1000)).toBe(false);
  });
});

describe('Jogo', () => {
  function started(): HostRoom {
    const r = run(createHostRoom('ABCD', 'h', prof('H')), hello('a', 'A'), hello('b', 'B'), { t: 'host:start' });
    return { ...r, match: { ...r.match!, round: { ...r.match!.round, order: ['a', 'b', 'h'], status: { a: 'playing', b: 'waiting', h: 'waiting' } } } };
  }

  it('só o jogador da vez pode jogar', () => {
    let r = rig(started(), [makeCard('3', 'copas')]);
    r = run(r, act(r, 'b', 'draw'));
    expect(r.match!.round.hands.b).toHaveLength(0);
    r = run(r, act(r, 'a', 'draw'));
    expect(r.match!.round.hands.a).toHaveLength(1);
  });

  it('ignora ações de um turno antigo (duplo toque com rede lenta)', () => {
    let r = rig(started(), [makeCard('3', 'copas'), makeCard('2', 'copas')]);
    const staleKey = turnKeyOf(r.match!);
    r = run(r, act(r, 'a', 'draw'), act(r, 'a', 'stand'));
    expect(currentPlayerId(r.match!.round)).toBe('b');
    r = run(r, { t: 'act', clientId: 'b', secret: 's-b', action: 'draw', turnKey: staleKey });
    expect(r.match!.round.hands.b).toHaveLength(0);
  });

  it('o anfitrião joga com host:act e pode saltar quem perdeu a ligação', () => {
    let r = rig(started(), [makeCard('7', 'copas'), makeCard('4', 'paus'), makeCard('4', 'ouros')]);
    r = run(r, act(r, 'a', 'draw'), { t: 'host:skip' }); // a fica com 7 (parou)
    expect(r.match!.round.status.a).toBe('stood');
    r = run(r, { t: 'host:skip' }); // b saltado com 0
    expect(currentPlayerId(r.match!.round)).toBe('h');
    r = run(r, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'stand' }); // 4 < 7: não pode parar
    expect(r.phase).toBe('playing');
    r = run(r, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'advance' }); // 8: rebenta
    expect(r.phase).toBe('results');
    expect(r.match!.history[0].winners).toEqual(['a']);
  });

  it('nova ronda aplica a ordem com o vencedor em último', () => {
    let r = rig(started(), [makeCard('7', 'copas'), makeCard('5', 'copas'), makeCard('4', 'paus'), makeCard('4', 'ouros'), makeCard('4', 'espadas')]);
    r = run(r, act(r, 'a', 'draw'));
    r = run(r, act(r, 'a', 'stand'));
    r = run(r, act(r, 'b', 'draw'), act(r, 'b', 'draw'));
    r = run(r, act(r, 'b', 'advance')); // b: 9, rebentou
    r = run(r, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'advance' }, { t: 'host:nextRound' });
    expect(r.phase).toBe('playing');
    expect(r.match!.round.order).toEqual(['b', 'h', 'a']);
  });

  it('empate: o anfitrião lança o desempate só com os empatados', () => {
    let r = rig(started(), [makeCard('7', 'copas'), makeCard('7', 'paus'), makeCard('4', 'paus'), makeCard('4', 'ouros')]);
    r = run(r, act(r, 'a', 'draw'));
    r = run(r, act(r, 'a', 'stand'));
    r = run(r, act(r, 'b', 'draw'));
    r = run(r, act(r, 'b', 'stand'));
    r = run(r, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'draw' }, { t: 'host:act', action: 'advance' });
    expect(r.phase).toBe('results');
    expect(r.match!.pendingTie?.contenders).toEqual(['a', 'b']);
    r = run(r, { t: 'host:nextRound' }); // não deixa avançar com empate
    expect(r.phase).toBe('results');
    r = run(r, { t: 'host:tiebreak' });
    expect(r.phase).toBe('playing');
    expect(r.match!.round.order).toEqual(['a', 'b']);
    expect(turnKeyOf(r.match!)).toBe('1.1:0');
  });

  it('o estado público não revela a ordem do baralho', () => {
    const pub = toPublic(started());
    expect(pub.match!.round.deck).toEqual([]);
    expect(JSON.stringify(pub)).not.toContain('s-a'); // segredos nunca saem
  });

  it('marca desligado quem deixa de dar sinal e volta ao reentrar', () => {
    let r = started();
    r = hostReducer(r, { t: 'host:tick' }, 1000 + PRESENCE_TIMEOUT_MS + 1).room;
    expect(r.players.find((p) => p.id === 'a')!.connected).toBe(false);
    expect(r.players.find((p) => p.id === 'h')!.connected).toBe(true);
    r = hostReducer(r, hello('a', 'A'), 99_999).room;
    expect(r.players.find((p) => p.id === 'a')!.connected).toBe(true);
  });
});

describe('Mandar beber, ronda da água e frases do grupo', () => {
  const seven = [makeCard('7', 'copas'), makeCard('K', 'copas')];
  /** h, a e b em jogo; quem é o primeiro faz 7,5 certos. */
  function perfect(orders = true) {
    let r = run(createHostRoom('ABCD', 'h', null), hello('a', 'A'), hello('b', 'B'), hello('c', 'C'), { t: 'host:start', orders });
    const [x, y, z] = r.match!.round.order;
    r = rig(r, seven);
    r = run(r, act(r, x, 'draw'), act(r, x, 'draw'));
    expect(r.match!.round.status[x]).toBe('max');
    return { r, x, y, z };
  }
  const order = (from: string, to: string, nth = 0, secret = `s-${from}`): HostEvent => ({ t: 'order', clientId: from, secret, to, nth });

  it('cada 7,5 certo dá uma ordem, que conta como shot', () => {
    let { r, x, y } = perfect();
    expect(ordersLeft(r.match!, x)).toBe(1);
    r = run(r, order(x, y), order(x, y), order(x, y, 1));
    expect(r.match!.orders).toEqual([{ from: x, to: y, round: 1 }]);
    expect(ordersLeft(r.match!, x)).toBe(0);
    expect(lossesByPlayer(r.match!)[y]).toBe(1);
  });

  it('o direito não se perde nem se duplica quando a ronda acaba', () => {
    let { r, x, y } = perfect();
    r = run(r, act(r, x, 'advance'));
    while (r.phase === 'playing') r = run(r, { t: 'host:skip' });
    expect(ordersLeft(r.match!, x)).toBe(1);
    r = run(r, { t: 'host:nextRound' });
    expect(ordersLeft(r.match!, x)).toBe(1);
    r = run(r, order(x, y));
    expect(ordersLeft(r.match!, x)).toBe(0);
  });

  it('recusa quem não fez 7,5, o próprio, quem está em pausa e segredos errados', () => {
    let { r, x, y, z } = perfect();
    r = run(r, order(y, x), order(x, x), order(x, y, 0, 'errado'), { t: 'seat', clientId: z, secret: `s-${z}`, want: 'pause' }, order(x, z));
    expect(r.match!.orders).toEqual([]);
  });

  it('com a regra desligada ninguém manda', () => {
    const { r, x, y } = perfect(false);
    expect(ordersLeft(r.match!, x)).toBe(0);
    expect(run(r, order(x, y)).match!.orders).toBeUndefined();
  });

  it('a ronda da água não soma shots e nunca sai duas vezes seguidas', () => {
    let { r, x, y, z } = perfect(false);
    r = { ...r, match: { ...r.match!, round: { ...r.match!.round, water: true } } };
    r = run(r, act(r, x, 'advance'));
    while (r.phase === 'playing') r = run(r, { t: 'host:skip' });
    expect(r.match!.history[0].water).toBe(true);
    expect(lossesByPlayer(r.match!)).toEqual({ [x]: 0, [y]: 0, [z]: 0 });
    expect(startNextRound(r.match!, () => 0, { water: 1 }).round.water).toBeUndefined();
    const dry = { ...r.match!, history: [{ ...r.match!.history[0], water: undefined }] };
    expect(startNextRound(dry, () => 0, { water: 1 }).round.water).toBe(true);
    expect(startNextRound(dry, () => 0, { double: 1, water: 1 }).round).toMatchObject({ double: true });
    expect(startNextRound(dry, () => 0, { double: 1, water: 1 }).round.water).toBeUndefined();
  });

  it('as frases do grupo entram limpas e chegam aos outros telemóveis', () => {
    const r = run(createHostRoom('ABCD', 'h', prof('H')), hello('a', 'A'), {
      t: 'host:start',
      phrases: { lost: ['  olha   o Rui ', 'olha o Rui', '', 'x'.repeat(200)], won: [] },
    });
    expect(toPublic(r).match!.groupPhrases).toEqual({ lost: ['olha o Rui', 'x'.repeat(90)], won: [] });
  });
});

describe('Tempo para jogar', () => {
  const START = 100_000;
  const LIMIT = TURN_MS + TURN_GRACE_MS;
  const at = (room: HostRoom, now: number, ...events: HostEvent[]) => events.reduce((r, e) => hostReducer(r, e, now, seededRng(5)).room, room);
  const clock: HostEvent = { t: 'host:clock' };
  function start(...ids: string[]) {
    const lobby = at(createHostRoom('ABCD', 'mesa', null), START, ...ids.map((id) => hello(id, id)));
    const r = at(lobby, START, { t: 'host:start', turnTimer: true });
    return { r, order: r.match!.round.order };
  }
  const seatOf = (r: HostRoom, id: string) => r.players.find((p) => p.id === id)!;

  it('sem cartas ao chegar a 0: perde a ronda, fica em pausa e joga o seguinte', () => {
    const { r, order } = start('a', 'b', 'c');
    expect(at(r, START + LIMIT - 1, clock)).toBe(r);
    const late = at(r, START + LIMIT, clock);
    expect(late.match!.round.status[order[0]]).toBe('away');
    expect(currentPlayerId(late.match!.round)).toBe(order[1]);
    expect(seatOf(late, order[0])).toMatchObject({ seat: 'pause', timedOut: true });
    // O seguinte tem o tempo todo.
    expect(at(late, START + LIMIT + TURN_MS, clock)).toBe(late);
  });

  it('com cartas fica com os pontos, e cada carta recomeça o tempo', () => {
    const { r, order } = start('a', 'b', 'c');
    const drawn = at(rig(r, [makeCard('4', 'copas')]), START + 9000, act(r, order[0], 'draw'));
    expect(at(drawn, START + 9000 + LIMIT - 1, clock)).toBe(drawn);
    const late = at(drawn, START + 9000 + LIMIT, clock);
    expect(late.match!.round.status[order[0]]).toBe('stood');
    expect(late.match!.round.hands[order[0]]).toHaveLength(1);
    expect(seatOf(late, order[0]).seat).toBe('pause');
  });

  it('quem já rebentou só perde a vez, sem ficar em pausa', () => {
    const { r, order } = start('a', 'b', 'c');
    let bust = rig(r, [makeCard('7', 'copas'), makeCard('7', 'paus')]);
    bust = at(bust, START, act(bust, order[0], 'draw'), act(bust, order[0], 'draw'));
    const next = at(bust, START + LIMIT, clock);
    expect(currentPlayerId(next.match!.round)).toBe(order[1]);
    expect(seatOf(next, order[0]).seat).toBeUndefined();
  });

  it('fica de fora até voltar e retoma o lugar na roda; conta como shot', () => {
    let { r, order } = start('a', 'b', 'c');
    const [x, y, z] = order;
    r = at(r, START + LIMIT, clock);
    r = at(r, START + 2 * LIMIT, clock);
    // Só sobra um: ganha sem jogar.
    expect(r.phase).toBe('results');
    expect(r.match!.history[0].winners).toEqual([z]);
    expect(lossesByPlayer(r.match!)).toEqual({ [x]: 1, [y]: 1, [z]: 0 });
    r = at(r, START + 3 * LIMIT, { t: 'seat', clientId: y, secret: `s-${y}`, want: 'play' }, { t: 'host:nextRound' });
    expect(r.match!.round.order).toEqual([y, z]);
    expect(seatOf(r, y).timedOut).toBeUndefined();
  });

  it('a contagem espera pelas frases em ecrã inteiro e recomeça se o anfitrião esteve parado', () => {
    const { r, order } = start('a', 'b', 'c');
    const quit = at(r, START + 1000, { t: 'seat', clientId: order[2], secret: `s-${order[2]}`, want: 'quit' });
    expect(toPublic(quit, START + 1000).waited).toBe(-MOMENT_MS);
    expect(at(quit, START + 1000 + MOMENT_MS + LIMIT - 1, clock)).toBe(quit);
    const back = at(r, START + 600_000, { t: 'host:clock', restart: true });
    expect(toPublic(back, START + 600_000).waited).toBe(0);
    expect(currentPlayerId(back.match!.round)).toBe(order[0]);
  });

  it('a ronda da morte é anunciada em ecrã inteiro e a contagem espera', () => {
    let { r } = start('a', 'b');
    r = { ...r, match: { ...r.match!, round: { ...r.match!.round, number: 9 } } };
    r = at(r, START + LIMIT, clock);
    expect(r.phase).toBe('results');
    r = at(r, START + 60_000, { t: 'seat', clientId: r.match!.history[0].order[0], secret: `s-${r.match!.history[0].order[0]}`, want: 'play' });
    const always = () => 0;
    const death = hostReducer(r, { t: 'host:nextRound' }, START + 60_000, always).room;
    expect(death.match!.round.death).toBe(true);
    expect(toPublic(death, START + 60_000).waited).toBe(-MOMENT_MS);
    const off = hostReducer(r, { t: 'host:nextRound', death: false }, START + 60_000, always).room;
    expect(off.match!.round.death).toBeUndefined();
    expect(toPublic(off, START + 60_000).waited).toBe(0);
  });

  it('desligado, ninguém perde a vez', () => {
    let r = at(createHostRoom('ABCD', 'mesa', null), START, hello('a', 'A'), hello('b', 'B'), { t: 'host:start' });
    expect(at(r, START + 999_999, clock)).toBe(r);
    expect(toPublic(r).waited).toBeUndefined();
  });

  it('num desempate, quem não joga perde-o', () => {
    let { r, order } = start('a', 'b');
    r = rig(r, [makeCard('5', 'copas'), makeCard('5', 'paus')]);
    r = at(r, START, act(r, order[0], 'draw'));
    r = at(r, START, act(r, order[0], 'stand'));
    r = at(r, START, act(r, order[1], 'draw'));
    r = at(r, START, act(r, order[1], 'stand'));
    r = at(r, START, { t: 'host:tiebreak' });
    r = at(r, START + LIMIT, clock);
    expect(r.match!.history[0].winners).toEqual([order[1]]);
  });
});
