/**
 * Link de convite: abre a versão web já com o código da sala preenchido
 * (ex.: https://…/setemei/?sala=QURF). O QR code do lobby é este link.
 */
import { Platform, Share } from 'react-native';

import { isValidRoomCode, normalizeRoomCode } from './protocol';

const PARAM = 'sala';

/** Morada da versão web. Na web é a própria página; na app nativa vem do .env (opcional). */
function webBaseUrl(): string | null {
  if (Platform.OS === 'web') return typeof window === 'undefined' ? null : window.location.origin + window.location.pathname;
  return process.env.EXPO_PUBLIC_WEB_URL || null;
}

export function buildInviteLink(baseUrl: string, code: string): string {
  return `${baseUrl}?${PARAM}=${code}`;
}

/** Código de sala válido num URL, ou null. */
export function parseInviteCode(search: string): string | null {
  const raw = new RegExp(`[?&]${PARAM}=([^&#]*)`).exec(search)?.[1];
  if (!raw) return null;
  const code = normalizeRoomCode(raw);
  return isValidRoomCode(code) ? code : null;
}

export function inviteLink(code: string): string | null {
  const base = webBaseUrl();
  return base ? buildInviteLink(base, code) : null;
}

/** Convite com que a página foi aberta. */
export function currentInvite(): string | null {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? parseInviteCode(window.location.search) : null;
}

/** Tira o convite do URL, para um "atualizar" não voltar a uma sala de onde se saiu. */
export function clearInvite(): void {
  if (currentInvite()) window.history.replaceState(null, '', window.location.pathname);
}

/** Abre o menu de partilha; se não existir (computador), copia o link. */
export async function shareInvite(code: string, link: string): Promise<'shared' | 'copied' | 'failed'> {
  const message = `Entra na minha sala do Setemei (${code}): ${link}`;
  try {
    if (Platform.OS !== 'web') {
      await Share.share({ message });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title: 'Setemei', text: `Entra na minha sala do Setemei (${code})`, url: link });
      return 'shared';
    }
    await navigator.clipboard.writeText(link);
    return 'copied';
  } catch (e) {
    // Fechar o menu de partilha sem escolher não é um erro.
    return (e as Error)?.name === 'AbortError' ? 'shared' : 'failed';
  }
}
