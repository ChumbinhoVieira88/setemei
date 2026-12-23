import { makeCard, seededRng } from '../../game/deck';
import { currentPlayerId, lossesByPlayer } from '../../game/engine';
import type { Card } from '../../game/types';
import { createHostRoom, hostReducer, PRESENCE_TIMEOUT_MS, toPublic, type HostEvent, type HostRoom } from '../host';
import { generateRoomCode, isValidRoomCode, newcomersOf, normalizeRoomCode, turnKeyOf, type Profile } from '../protocol';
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
