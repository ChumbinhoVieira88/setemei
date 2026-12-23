import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ordersBy } from '../game/engine';
import { defaultTransport } from './config';
import { createHostRoom, hostReducer, toPublic, type HostEvent, type HostRoom } from './host';
import {
  generateRoomCode,
  randomId,
  type ClientMessage,
  type Profile,
  type PublicRoom,
  type SeatWish,
  type TurnAction,
  type WireMessage,
} from './protocol';
import { createReactionGate, type Reaction, type ReactionEmoji } from './reactions';
import type { ConnectionStatus, Transport, TransportFactory } from './transport';
import { onReturnToForeground } from './visibility';

/** Intervalo do "sinal de vida": o anfitrião reenvia o estado, os jogadores dizem olá. */
const HEARTBEAT_MS = 3000;
/** De quanto em quanto tempo o anfitrião verifica o tempo da jogada. */
const CLOCK_MS = 250;
/** Se o relógio falhar mais do que isto, o telemóvel do anfitrião esteve parado e ninguém podia jogar. */
const CLOCK_FROZEN_MS = 2500;
/** Sem notícias do anfitrião durante este tempo, avisamos os jogadores. */
const HOST_SILENT_MS = 10_000;
/** Depois de tanto tempo em segundo plano, a ligação pode estar morta sem o sabermos: religa. */
const RECONNECT_AFTER_HIDDEN_MS = 5000;
const IDENTITY_KEY = 'setemei:identity:v1';
const SESSION_KEY = 'setemei:online:v1';

interface Identity {
  clientId: string;
  secret: string;
}

export type OnlineSession =
  | { role: 'host'; room: HostRoom }
  | { role: 'client'; code: string; profile: Profile; room: PublicRoom | null; error: string | null };

interface OnlineApi {
  ready: boolean;
  session: OnlineSession | null;
  /** Estado que a UI desenha, igual para anfitrião e jogadores. */
  room: PublicRoom | null;
  myId: string | null;
  status: ConnectionStatus;
  /** Jogador: o anfitrião deixou de responder (fechou ou minimizou o jogo). */
  hostSilent: boolean;
  transportKind: string;
  createRoom: (profile: Profile | null) => void;
  joinRoom: (code: string, profile: Profile) => void;
  host: (event: HostEvent) => void;
  act: (action: TurnAction, turnKey: string) => void;
  /** Pausar, desistir ou voltar ao jogo. */
  seat: (want: SeatWish) => void;
  /** Mandar alguém beber, depois de fazer 7,5 certos. */
  order: (to: string) => void;
  leave: () => void;
  react: (emoji: ReactionEmoji) => void;
  /** Avisa de cada reação (minha ou dos outros). Devolve a função para deixar de ouvir. */
  onReaction: (fn: (r: Reaction) => void) => () => void;
}

const Ctx = createContext<OnlineApi | null>(null);

async function loadJSON<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function saveJSON(key: string, value: unknown) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

export function OnlineProvider({ children, transport = defaultTransport }: { children: React.ReactNode; transport?: TransportFactory }) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [session, setSessionState] = useState<OnlineSession | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('offline');
  const [kind, setKind] = useState('');
  const [hostSilent, setHostSilent] = useState(false);
  const [connection, setConnection] = useState(0);
  const sessionRef = useRef<OnlineSession | null>(null);
  const transportRef = useRef<Transport | null>(null);

  const setSession = useCallback((next: OnlineSession | null) => {
    sessionRef.current = next;
    setSessionState(next);
    if (next) saveJSON(SESSION_KEY, next);
    else AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
  }, []);

  // Identidade estável do telemóvel: permite voltar à mesma sala depois de fechar a app.
  useEffect(() => {
    (async () => {
      let id = await loadJSON<Identity>(IDENTITY_KEY);
      if (!id) {
        id = { clientId: randomId(), secret: randomId() };
        saveJSON(IDENTITY_KEY, id);
      }
      const saved = await loadJSON<OnlineSession>(SESSION_KEY);
      if (saved && saved.role === 'host' && saved.room.phase !== 'closed') setSession(saved);
      if (saved && saved.role === 'client') setSession({ ...saved, room: null, error: null });
      // Só no fim: `ready` significa que a sala guardada já foi reposta.
      setIdentity(id);
    })();
  }, [setSession]);

  useEffect(
    () =>
      onReturnToForeground((hiddenMs) => {
        if (hiddenMs >= RECONNECT_AFTER_HIDDEN_MS) setConnection((n) => n + 1);
      }),
    [],
  );

  const send = useCallback((m: WireMessage) => transportRef.current?.send(m), []);

  // --- Reações: fora do estado da sala, para não redesenhar a mesa a cada emoji ---
  const reactionListeners = useRef(new Set<(r: Reaction) => void>());
  const [acceptReaction] = useState(createReactionGate);
  const showReaction = useCallback(
    (r: Reaction) => {
      if (!acceptReaction(r)) return false;
      reactionListeners.current.forEach((fn) => fn(r));
      return true;
    },
    [acceptReaction],
  );
  const onReaction = useCallback((fn: (r: Reaction) => void) => {
    reactionListeners.current.add(fn);
    return () => void reactionListeners.current.delete(fn);
  }, []);
  const react = useCallback(
    (emoji: ReactionEmoji) => {
      if (!identity) return;
      const r = { clientId: identity.clientId, emoji };
      if (showReaction(r)) send({ t: 'react', ...r });
    },
    [identity, send, showReaction],
  );

  // --- Anfitrião ------------------------------------------------------------
  const host = useCallback(
    (event: HostEvent) => {
      const s = sessionRef.current;
      if (!s || s.role !== 'host') return;
      const { room, reject } = hostReducer(s.room, event);
      if (reject) send({ t: 'reject', ...reject });
      if (room !== s.room) {
        setSession({ role: 'host', room });
        if (room.seq !== s.room.seq) send({ t: 'state', room: toPublic(room) });
      }
    },
    [send, setSession],
  );

  // --- Ligação ao canal da sala ------------------------------------------------
  const code = session ? (session.role === 'host' ? session.room.code : session.code) : null;
  const role = session?.role ?? null;

  useEffect(() => {
    if (!code || !role || !identity) return;
    let lastHeard = Date.now();
    setHostSilent(false);
    const t = transport(
      code,
      (msg) => {
        const s = sessionRef.current;
        if (!s) return;
        if (msg.t === 'react') {
          showReaction({ clientId: msg.clientId, emoji: msg.emoji });
        } else if (s.role === 'host') {
          if (msg.t === 'hello' || msg.t === 'act' || msg.t === 'seat' || msg.t === 'order' || msg.t === 'bye') host(msg as ClientMessage);
        } else if (msg.t === 'state') {
          lastHeard = Date.now();
          setHostSilent(false);
          setSession({ ...s, room: msg.room, error: null });
        } else if (msg.t === 'reject' && msg.clientId === identity.clientId) {
          setSession({ ...s, error: msg.reason });
        }
      },
      setStatus,
    );
    transportRef.current = t;
    setKind(t.kind);

    const beat = () => {
      const s = sessionRef.current;
      if (!s) return;
      if (s.role === 'host') {
        host({ t: 'host:tick' });
        const latest = sessionRef.current;
        if (latest?.role === 'host') t.send({ t: 'state', room: toPublic(latest.room) });
      } else if (!s.error) {
        setHostSilent(s.room?.phase !== 'closed' && Date.now() - lastHeard > HOST_SILENT_MS);
        t.send({ t: 'hello', clientId: identity.clientId, secret: identity.secret, profile: s.profile });
      }
    };
    let lastClock = 0;
    const clock = () => {
      if (sessionRef.current?.role !== 'host') return;
      const now = Date.now();
      host({ t: 'host:clock', restart: now - lastClock > CLOCK_FROZEN_MS });
      lastClock = now;
    };
    const clockTimer = setInterval(clock, CLOCK_MS);
    const first = setTimeout(beat, 300);
    const timer = setInterval(beat, HEARTBEAT_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      clearInterval(clockTimer);
      t.close();
      if (transportRef.current === t) transportRef.current = null;
    };
  }, [code, role, identity, transport, host, setSession, showReaction, connection]);

  // --- API ---------------------------------------------------------------------
  const createRoom = useCallback(
    (profile: Profile | null) => {
      if (!identity) return;
      setSession({ role: 'host', room: createHostRoom(generateRoomCode(), identity.clientId, profile) });
    },
    [identity, setSession],
  );

  const act = useCallback(
    (action: TurnAction, turnKey: string) => {
      const s = sessionRef.current;
      if (!s || !identity) return;
      if (s.role === 'host') host({ t: 'host:act', action });
      else send({ t: 'act', clientId: identity.clientId, secret: identity.secret, action, turnKey });
    },
    [identity, host, send],
  );

  const seat = useCallback(
    (want: SeatWish) => {
      const s = sessionRef.current;
      if (!s || !identity) return;
      if (s.role === 'host') host({ t: 'host:seat', want });
      else send({ t: 'seat', clientId: identity.clientId, secret: identity.secret, want });
    },
    [identity, host, send],
  );

  const order = useCallback(
    (to: string) => {
      const s = sessionRef.current;
      if (!s?.room?.match || !identity) return;
      const nth = ordersBy(s.room.match, identity.clientId);
      if (s.role === 'host') host({ t: 'host:order', to, nth });
      else send({ t: 'order', clientId: identity.clientId, secret: identity.secret, to, nth });
    },
    [identity, host, send],
  );

  const leave = useCallback(() => {
    const s = sessionRef.current;
    if (s?.role === 'host') host({ t: 'host:close' });
    else if (s && identity) send({ t: 'bye', clientId: identity.clientId, secret: identity.secret });
    setSession(null);
  }, [host, send, identity, setSession]);

  const joinRoom = useCallback(
    (c: string, profile: Profile) => {
      // Um convite pode chegar com outra sala ainda aberta: despede-se dela primeiro.
      if (sessionRef.current) leave();
      setSession({ role: 'client', code: c, profile, room: null, error: null });
    },
    [leave, setSession],
  );

  const room = useMemo(
    () => (session ? (session.role === 'host' ? toPublic(session.room) : session.room) : null),
    [session],
  );

  const value = useMemo<OnlineApi>(
    () => ({
      ready: identity !== null,
      session,
      room,
      myId: identity?.clientId ?? null,
      status,
      hostSilent,
      transportKind: kind,
      createRoom,
      joinRoom,
      host,
      act,
      seat,
      order,
      leave,
      react,
      onReaction,
    }),
    [identity, session, room, status, hostSilent, kind, createRoom, joinRoom, host, act, seat, order, leave, react, onReaction],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnline(): OnlineApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useOnline tem de estar dentro de <OnlineProvider>');
  return ctx;
}
