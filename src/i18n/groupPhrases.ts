import type { GroupPhrases } from '../game/types';

/** Vão em cada atualização da sala, por isso têm limite. */
export const GROUP_PHRASE_LIMIT = 40;
export const GROUP_PHRASE_LENGTH = 90;

export const cleanPhrase = (text: string) => text.trim().replace(/\s+/g, ' ').slice(0, GROUP_PHRASE_LENGTH).trim();

const cleanList = (list: string[]) => [...new Set(list.map(cleanPhrase).filter(Boolean))].slice(0, GROUP_PHRASE_LIMIT);

export function cleanGroupPhrases(phrases: GroupPhrases): GroupPhrases {
  return { lost: cleanList(phrases.lost), won: cleanList(phrases.won) };
}
