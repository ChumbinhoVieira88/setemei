import { Share } from 'react-native';

import { joinNames } from '../i18n/pt';
import { nightOf, type Night } from './night';

export { nightOf };

/** Na app nativa partilha-se o resumo em texto; a imagem só existe na web. */
export async function preparePoster(_night: Night): Promise<File | null> {
  return null;
}

export async function shareNight(night: Night, _poster: File | null): Promise<'shared' | 'saved' | 'failed'> {
  const lines = [
    `Setemei · ${night.rounds} rondas`,
    night.kings.length > 0 && `👑 ${joinNames(night.kings.map((p) => p.name))}`,
    night.drinkers.length > 0 && `🥃 ${joinNames(night.drinkers.map((p) => p.name))}: ${night.maxShots} shots`,
    night.quitters.length > 0 && `🏳️ LOSEEEER: ${joinNames(night.quitters.map((p) => p.name))}`,
  ];
  try {
    await Share.share({ message: lines.filter(Boolean).join('\n') });
    return 'shared';
  } catch {
    return 'failed';
  }
}
