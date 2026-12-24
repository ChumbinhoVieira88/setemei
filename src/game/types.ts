/**
 * Tipos do domínio do Setemei.
 *
 * Decisão: as pontuações são guardadas em "meios pontos" (inteiros).
 * 7,5 pontos = 15 meios. Assim nunca há erros de vírgula flutuante
 * (0.5 + 0.5 + ... é exato, mas 0.1-style bugs ficam impossíveis por desenho).
 */

export type Suit = 'espadas' | 'copas' | 'ouros' | 'paus';

export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | 'J' | 'Q' | 'K';

export interface Card {
  /** Identificador único e estável, ex.: "7-copas". */
  id: string;
  rank: Rank;
  suit: Suit;
  /** Valor em meios pontos: Ás = 2, 2..7 = 4..14, figuras = 1. */
  halves: number;
}

export type PlayerStatus =
  | 'waiting' // ainda não jogou nesta ronda
  | 'playing' // é a vez dele
  | 'stood' // parou voluntariamente
  | 'max' // fez exatamente 7,5 (bloqueado)
  | 'bust' // passou de 7,5 (eliminado)
  | 'quit' // desistiu a meio (só nas salas online)
  | 'away'; // deixou acabar o tempo sem pedir nenhuma carta (só nas salas online)

export interface Player {
  id: string;
  name: string;
  /** Índice na paleta de cores/avatares (ver ui/theme.ts). */
  colorIndex: number;
  avatar: string;
}

export interface Round {
  number: number;
  /** Ordem de jogo desta ronda (ids de jogadores). */
  order: string[];
  /** Baralho disponível (topo = último elemento). */
  deck: Card[];
  hands: Record<string, Card[]>;
  status: Record<string, PlayerStatus>;
  /** Índice em `order` do jogador ativo. Igual a order.length quando a ronda acabou. */
  currentIndex: number;
  /** 0 = ronda normal; 1, 2… = desempates dessa ronda (só com os empatados). */
  tiebreak?: number;
  /** Ronda dupla: quem perde bebe 2 shots. */
  double?: boolean;
  /** Ronda da água: quem perde bebe água e não conta como shot. */
  water?: boolean;
  /** Ronda da morte: quem perde bebe o shot mais forte que houver na mesa. */
  death?: boolean;
}

/** Quem faz 7,5 certos manda alguém beber um shot. */
export interface DrinkOrder {
  from: string;
  to: string;
  /** Ronda em que foi dada. */
  round: number;
}

/** Frases escritas pelo grupo, para quem perde e para quem ganha. */
export interface GroupPhrases {
  lost: string[];
  won: string[];
}

export interface RankingEntry {
  playerId: string;
  halves: number;
  status: PlayerStatus;
  cards: Card[];
}

export interface RoundResult {
  number: number;
  order: string[];
  /** Jogadores válidos (≤ 7,5) do maior para o menor, depois os eliminados. */
  ranking: RankingEntry[];
  /** Vazio quando todos rebentaram. */
  winners: string[];
  busted: string[];
  /** Nível de desempate deste resultado (0 = ronda normal). */
  tiebreak?: number;
  /** Ronda dupla: quem perde bebe 2 shots. */
  double?: boolean;
  /** Ronda da água: quem perde bebe água e não conta como shot. */
  water?: boolean;
  /** Ronda da morte: quem perde bebe o shot mais forte que houver na mesa. */
  death?: boolean;
  /** Só no resultado final: os desempates jogados, por ordem. A ronda principal é este próprio resultado. */
  tiebreaks?: RoundResult[];
}

/** Empate por resolver: guarda os resultados já jogados desta ronda (principal + desempates). */
export interface PendingTie {
  stages: RoundResult[];
  /** Quem vai ao próximo desempate, pela ordem em que jogaram. */
  contenders: string[];
}

export interface Match {
  id: string;
  createdAt: number;
  players: Player[];
  round: Round;
  history: RoundResult[];
  /** Existe quando a ronda acabou empatada e falta jogar o desempate. */
  pendingTie?: PendingTie | null;
  /** Shots mandados beber. Só existe nas salas online com essa regra ligada. */
  orders?: DrinkOrder[];
  /** Salas online: quem demora a jogar perde a vez e fica em pausa. */
  turnTimer?: boolean;
  /** A roda: lugares fixos de toda a gente. Cada ronda começa a seguir a quem ganhou a anterior. */
  seats?: string[];
  /** Fixas desde o início da partida, para todos os telemóveis escolherem a mesma frase. */
  groupPhrases?: GroupPhrases;
}
