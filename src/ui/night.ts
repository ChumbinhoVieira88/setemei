import { lossesByPlayer, winsByPlayer } from '../game/engine';
import type { Match, Player } from '../game/types';

export interface Night {
  date: Date;
  rounds: number;
  rows: { player: Player; wins: number; shots: number }[];
  maxWins: number;
  maxShots: number;
  kings: Player[];
  drinkers: Player[];
  quitters: Player[];
}

/** O que vai para a imagem da noite. `quitters` são os ids de quem desistiu alguma vez. */
export function nightOf(match: Match, quitters: readonly string[] = []): Night {
  const wins = winsByPlayer(match);
  const shots = lossesByPlayer(match);
  const maxWins = Math.max(0, ...Object.values(wins));
  const maxShots = Math.max(0, ...Object.values(shots));
  return {
    date: new Date(match.createdAt),
    rounds: match.history.length,
    rows: match.players
      .map((player) => ({ player, wins: wins[player.id], shots: shots[player.id] }))
      .sort((a, b) => b.wins - a.wins || a.shots - b.shots),
    maxWins,
    maxShots,
    kings: match.players.filter((p) => maxWins > 0 && wins[p.id] === maxWins),
    drinkers: match.players.filter((p) => maxShots > 0 && shots[p.id] === maxShots),
    quitters: match.players.filter((p) => quitters.includes(p.id)),
  };
}
