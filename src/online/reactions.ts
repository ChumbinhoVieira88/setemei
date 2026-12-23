/** Reações rápidas: efémeras, vão direto a todos os telemóveis e não passam pelas regras do jogo. */
export const REACTIONS = ['😂', '🔥', '🥃', '😭', '🖕'] as const;

export type ReactionEmoji = (typeof REACTIONS)[number];

/** Intervalo mínimo entre reações da mesma pessoa. */
export const REACTION_COOLDOWN_MS = 500;

export interface Reaction {
  clientId: string;
  emoji: ReactionEmoji;
}

/** Só aceita emojis da lista e, por pessoa, uma reação por intervalo. */
export function createReactionGate() {
  const last = new Map<string, number>();
  return (r: Reaction, now: number = Date.now()): boolean => {
    if (!REACTIONS.includes(r.emoji)) return false;
    if (now - (last.get(r.clientId) ?? -Infinity) < REACTION_COOLDOWN_MS) return false;
    last.set(r.clientId, now);
    return true;
  };
}
