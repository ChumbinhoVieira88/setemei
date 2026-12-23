import type { RoundResult } from '../game/types';

/**
 * Frases do fim da ronda nas salas, uma para cada telemóvel.
 * Sem masculino/feminino, porque a app não sabe com quem está a falar.
 */
export const roundPhrases = {
  lost: [
    'Bebe, sua desgraça!',
    'Bebe e não reclames.',
    'O copo chamou por ti.',
    'Perder também é um talento. O teu.',
    'Menos conversa, mais shot.',
    'Isso não foi azar, foi falta de jeito.',
    'Hoje a sede está garantida.',
    'Boa tentativa. Agora bebe.',
    'O fígado manda cumprimentos.',
    'Alguém tinha de perder. Obrigado pelo serviço.',
  ],
  bust: [
    'A ganância paga-se em shots.',
    'Só mais uma carta, não era? Bebe!',
    'Rebentaste. Agora despacha o copo.',
    'Sabes contar até 7,5? Bebe e treina.',
    'Pum! Bebe, sua desgraça!',
    'Ninguém te mandou pedir mais uma.',
  ],
  double: [
    'Dois shots. Foi um prazer conhecer-te.',
    'Dose dupla, sua desgraça!',
    'Um por ti e outro pela tua figura.',
    'Dois! E nada de fingir que não viste.',
  ],
  won: [
    'Safaste-te!',
    'Safaste-te desta. Não te habitues.',
    'Hoje o teu fígado agradece.',
    'Goza agora, que a próxima é tua.',
    'Pura sorte, mas conta.',
    'Fica a ver os outros beber.',
    'Copo cheio, consciência limpa.',
  ],
  walkover: [
    'Safaste-te sem mexer um dedo!',
    'Rebentaram todos por ti. Que amigos!',
    'Ganhar sem jogar: que descaramento.',
  ],
} as const;

export type PhraseKind = keyof typeof roundPhrases;

function kindFor(result: RoundResult, playerId: string): PhraseKind {
  if (result.winners.includes(playerId)) {
    const decisive = result.tiebreaks?.at(-1) ?? result;
    return decisive.ranking.find((e) => e.playerId === playerId)?.cards.length === 0 ? 'walkover' : 'won';
  }
  if (result.double) return 'double';
  return result.busted.includes(playerId) ? 'bust' : 'lost';
}

function hash(text: string): number {
  let h = 7;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

/**
 * Frase desta ronda para um jogador, ou null se não a jogou. É sempre a mesma para a mesma
 * ronda (não muda quando o ecrã se atualiza) e nunca se repete em rondas seguidas.
 */
export function roundPhrase(matchId: string, result: RoundResult, playerId: string): { text: string; won: boolean; shots: number } | null {
  if (!result.order.includes(playerId)) return null;
  const kind = kindFor(result, playerId);
  const list = roundPhrases[kind];
  const won = kind === 'won' || kind === 'walkover';
  return { text: list[(hash(matchId + playerId) + result.number) % list.length], won, shots: won ? 0 : result.double ? 2 : 1 };
}
