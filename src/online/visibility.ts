import { AppState } from 'react-native';

/**
 * Avisa quando a app volta ao primeiro plano (na web, quando o separador volta a ficar visível),
 * com o tempo que esteve escondida. Os telemóveis suspendem os temporizadores e a ligação entretanto.
 */
export function onReturnToForeground(fn: (hiddenMs: number) => void): () => void {
  let hiddenAt: number | null = null;
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') {
      hiddenAt ??= Date.now();
    } else if (hiddenAt !== null) {
      const ms = Date.now() - hiddenAt;
      hiddenAt = null;
      fn(ms);
    }
  });
  return () => sub.remove();
}
