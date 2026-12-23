import { lossesByPlayer, winsByPlayer } from './engine';
import type { Match } from './types';

/**
 * Histórico entre noites. Guardamos só o resumo de cada partida (não as cartas),
 * para o armazenamento ficar pequeno mesmo ao fim de muitas noites.
 * Os jogadores são reconhecidos pelo nome (sem maiúsculas/espaços), porque os ids
 * mudam de partida para partida.
 */
export interface ArchivedPlayer {
  name: string;
  avatar: string;
  colorIndex: number;
  wins: number;
  shots: number;
  /** Rei da noite (mais vitórias; empate = vários reis). */
  king: boolean;
}

export interface ArchivedMatch {
  id: string;
  endedAt: number;
  rounds: number;
  players: ArchivedPlayer[];
}

export interface AllTimeEntry {
  key: string;
  name: string;
  avatar: string;
  colorIndex: number;
  nights: number;
  kings: number;
  wins: number;
  shots: number;
  rounds: number;
}

/** Limite de noites guardadas: chega para anos de jogos e não enche o telemóvel. */
export const ARCHIVE_LIMIT = 300;

export const playerKey = (name: string) => name.trim().toLocaleLowerCase('pt-PT').replace(/\s+/g, ' ');

export function archiveMatch(match: Match, endedAt: number = Date.now()): ArchivedMatch | null {
  if (match.history.length === 0) return null;
  const wins = winsByPlayer(match);
  const shots = lossesByPlayer(match);
  const maxWins = Math.max(0, ...Object.values(wins));
  return {
    id: match.id,
    endedAt,
    rounds: match.history.length,
    players: match.players.map((p) => ({
      name: p.name,
      avatar: p.avatar,
      colorIndex: p.colorIndex,
      wins: wins[p.id] ?? 0,
      shots: shots[p.id] ?? 0,
      king: maxWins > 0 && wins[p.id] === maxWins,
    })),
  };
}

/** Junta uma partida ao arquivo (sem duplicar se a mesma partida for guardada duas vezes). */
export function addToArchive(archive: ArchivedMatch[], entry: ArchivedMatch | null): ArchivedMatch[] {
  if (!entry) return archive;
  const rest = archive.filter((a) => a.id !== entry.id);
  return [entry, ...rest].slice(0, ARCHIVE_LIMIT);
}

/** Ranking de sempre: reis da noite, depois vitórias, depois menos shots. */
export function allTimeRanking(archive: ArchivedMatch[]): AllTimeEntry[] {
  const map = new Map<string, AllTimeEntry>();
  // Do mais antigo para o mais recente, para o avatar/cor ficarem os da última noite.
  for (const m of [...archive].sort((a, b) => a.endedAt - b.endedAt)) {
    for (const p of m.players) {
      const key = playerKey(p.name);
      const e = map.get(key) ?? { key, name: p.name, avatar: p.avatar, colorIndex: p.colorIndex, nights: 0, kings: 0, wins: 0, shots: 0, rounds: 0 };
      e.name = p.name.trim();
      e.avatar = p.avatar;
      e.colorIndex = p.colorIndex;
      e.nights += 1;
      e.kings += p.king ? 1 : 0;
      e.wins += p.wins;
      e.shots += p.shots;
      e.rounds += m.rounds;
      map.set(key, e);
    }
  }
  return [...map.values()].sort((a, b) => b.kings - a.kings || b.wins - a.wins || a.shots - b.shots || a.name.localeCompare(b.name, 'pt-PT'));
}
