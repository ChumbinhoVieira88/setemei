import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';

import {
  advance,
  createMatch,
  createRound,
  drawCard,
  GameRuleError,
  isRoundOver,
  recordResult,
  stand,
  DEATH_CHANCE,
  DOUBLE_CHANCE,
  specialOf,
  startNextRound,
  settleWalkover,
  startTiebreak,
} from '../game/engine';
import type { GroupPhrases, Match, Player } from '../game/types';
import { addToArchive, archiveMatch, type ArchivedMatch } from '../game/history';
import { avatars } from '../ui/theme';
import { loadJSON, saveJSON } from './storage';

export type Screen =
  | 'home'
  | 'setup'
  | 'order'
  | 'table'
  | 'results'
  | 'rules'
  | 'settings'
  | 'createRoom'
  | 'joinRoom'
  | 'online'
  | 'summary'
  | 'history';

export type PenaltyStyle = 'drink' | 'challenge';

export interface Settings {
  /** Penalização social para quem rebenta. Desligada por omissão. */
  penaltyEnabled: boolean;
  penaltyStyle: PenaltyStyle;
  /** Mostra a probabilidade de rebentar com a próxima carta. */
  showRisk: boolean;
  haptics: boolean;
  /** Sons e confetes. */
  sounds: boolean;
  /** De vez em quando uma ronda vale a dobrar (quem perde bebe 2). */
  doubleRounds: boolean;
  /** Muito de vez em quando, quem perde bebe o shot mais forte da mesa. */
  deathRounds: boolean;
  /** Salas online: quem faz 7,5 certos manda alguém beber. */
  drinkOrders: boolean;
  /** Salas online: de vez em quando, quem perde bebe água. */
  waterRounds: boolean;
  /** Salas online: quem demora a jogar perde a vez e fica em pausa. */
  turnTimer: boolean;
  /** Salas online: frases escritas pelo grupo. Ficam neste telemóvel. */
  groupPhrases: GroupPhrases;
}

export interface AppState {
  hydrated: boolean;
  screen: Screen;
  /** Ecrã para onde "voltar" leva a partir de Regras/Definições. */
  returnTo: Screen;
  settings: Settings;
  /** Jogadores em edição (preservados ao voltar atrás). */
  draft: Player[];
  /** Ordem escolhida para a 1.ª ronda. */
  draftOrder: string[];
  match: Match | null;
  /** Última partida terminada (para o resumo de vitórias e shots). */
  finished: Match | null;
  /** Histórico entre noites (resumos, mais recente primeiro). */
  archive: ArchivedMatch[];
}

export const defaultSettings: Settings = {
  penaltyEnabled: false,
  penaltyStyle: 'challenge',
  showRisk: true,
  haptics: true,
  sounds: true,
  doubleRounds: true,
  deathRounds: true,
  drinkOrders: true,
  waterRounds: true,
  turnTimer: true,
  groupPhrases: { lost: [], won: [] },
};

let idCounter = 0;
export function newPlayer(index: number): Player {
  idCounter += 1;
  return {
    id: `p${Date.now().toString(36)}${idCounter}`,
    name: '',
    colorIndex: index % 10,
    avatar: avatars[index % avatars.length],
  };
}

const initialState: AppState = {
  hydrated: false,
  screen: 'home',
  returnTo: 'home',
  settings: defaultSettings,
  draft: [newPlayer(0), newPlayer(1), newPlayer(2)],
  draftOrder: [],
  match: null,
  finished: null,
  archive: [],
};

export type Action =
  | { type: 'HYDRATE'; saved: Partial<AppState> | null }
  | { type: 'NAVIGATE'; screen: Screen }
  | { type: 'OPEN_AUX'; screen: 'rules' | 'settings' | 'history' }
  | { type: 'ARCHIVE_MATCH'; match: Match }
  | { type: 'DELETE_ARCHIVED'; id: string }
  | { type: 'CLEAR_ARCHIVE' }
  | { type: 'CLOSE_AUX' }
  | { type: 'SET_DRAFT'; players: Player[] }
  | { type: 'SET_ORDER'; order: string[] }
  | { type: 'START_MATCH' }
  | { type: 'DRAW' }
  | { type: 'STAND' }
  | { type: 'ADVANCE' }
  | { type: 'SHOW_RESULTS' }
  | { type: 'NEXT_ROUND' }
  | { type: 'START_TIEBREAK' }
  | { type: 'RESTART_ROUND' }
  | { type: 'END_MATCH' }
  | { type: 'FINISH_MATCH' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> };

function withRound(state: AppState, fn: (m: Match) => Match): AppState {
  if (!state.match) return state;
  return { ...state, match: fn(state.match) };
}

export function reducer(state: AppState, action: Action): AppState {
  try {
    switch (action.type) {
      case 'HYDRATE': {
        const saved = action.saved ?? {};
        return {
          ...state,
          hydrated: true,
          settings: { ...defaultSettings, ...(saved.settings ?? {}) },
          draft: saved.draft?.length ? saved.draft : state.draft,
          archive: Array.isArray(saved.archive) ? saved.archive : [],
          match: saved.match ? { ...saved.match, round: settleWalkover(saved.match.round) } : null,
          // Arrancamos sempre no menu: se houver partida, aparece "Continuar".
          screen: 'home',
        };
      }
      case 'NAVIGATE':
        return { ...state, screen: action.screen };
      case 'OPEN_AUX':
        return { ...state, returnTo: state.screen, screen: action.screen };
      case 'CLOSE_AUX':
        return { ...state, screen: state.returnTo };
      case 'SET_DRAFT':
        return { ...state, draft: action.players };
      case 'SET_ORDER':
        return { ...state, draftOrder: action.order };
      case 'START_MATCH': {
        const players = state.draft.map((p) => ({ ...p, name: p.name.trim() }));
        const order = state.draftOrder.length === players.length ? state.draftOrder : players.map((p) => p.id);
        return { ...state, match: createMatch(players, order), screen: 'table' };
      }
      case 'DRAW':
        return withRound(state, (m) => ({ ...m, round: drawCard(m.round) }));
      case 'STAND':
        // Parar fecha o turno e passa logo a vez: poupa um toque por jogador.
        return withRound(state, (m) => ({ ...m, round: advance(stand(m.round)) }));
      case 'ADVANCE':
        return withRound(state, (m) => ({ ...m, round: advance(m.round) }));
      case 'SHOW_RESULTS':
        if (!state.match || !isRoundOver(state.match.round)) return state;
        return { ...state, match: recordResult(state.match), screen: 'results' };
      case 'NEXT_ROUND':
        if (!state.match || !isRoundOver(state.match.round)) return state;
        return { ...state, match: startNextRound(state.match, Math.random, { death: state.settings.deathRounds ? DEATH_CHANCE : 0, double: state.settings.doubleRounds ? DOUBLE_CHANCE : 0 }), screen: 'table' };
      case 'START_TIEBREAK':
        if (!state.match?.pendingTie || !isRoundOver(state.match.round)) return state;
        return { ...state, match: startTiebreak(state.match), screen: 'table' };
      case 'RESTART_ROUND':
        return withRound(state, (m) => ({
          ...m,
          round: { ...createRound(m.round.number, m.round.order, Math.random, m.round.tiebreak ?? 0), ...specialOf(m.round) },
        }));
      case 'FINISH_MATCH':
        if (!state.match) return state;
        return { ...state, finished: state.match, match: null, screen: 'summary', archive: addToArchive(state.archive, archiveMatch(state.match)) };
      case 'ARCHIVE_MATCH':
        return { ...state, archive: addToArchive(state.archive, archiveMatch(action.match)) };
      case 'DELETE_ARCHIVED':
        return { ...state, archive: state.archive.filter((a) => a.id !== action.id) };
      case 'CLEAR_ARCHIVE':
        return { ...state, archive: [] };
      case 'END_MATCH':
        return { ...state, match: null, screen: 'home' };
      case 'UPDATE_SETTINGS':
        return { ...state, settings: { ...state.settings, ...action.patch } };
      default:
        return state;
    }
  } catch (e) {
    // Ações inválidas (ex.: duplo toque depois de rebentar) são ignoradas em segurança.
    if (e instanceof GameRuleError) return state;
    throw e;
  }
}

interface Ctx {
  state: AppState;
  dispatch: React.Dispatch<Action>;
}

const GameContext = createContext<Ctx | null>(null);

type Persisted = Pick<AppState, 'settings' | 'draft' | 'match' | 'archive'>;

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    loadJSON<Persisted>().then((saved) => dispatch({ type: 'HYDRATE', saved }));
  }, []);

  // Grava a cada alteração relevante: se a app fechar a meio, a partida fica salva.
  const last = useRef<string>('');
  useEffect(() => {
    if (!state.hydrated) return;
    const payload: Persisted = { settings: state.settings, draft: state.draft, match: state.match, archive: state.archive };
    const json = JSON.stringify(payload);
    if (json === last.current) return;
    last.current = json;
    saveJSON(payload);
  }, [state.hydrated, state.settings, state.draft, state.match, state.archive]);

  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): Ctx {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame tem de estar dentro de <GameProvider>');
  return ctx;
}
