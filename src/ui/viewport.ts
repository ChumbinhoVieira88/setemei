import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Nos browsers de telemóvel o teclado tapa a página em vez de a encolher, e os botões
 * do rodapé (ex.: "Entrar") ficavam escondidos. Ajusta a altura da app à zona visível.
 */
export function useVisibleHeight(): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const viewport = window.visualViewport;
    const root = document.getElementById('root');
    if (!viewport || !root) return;
    const fit = () => {
      // Com zoom feito pelo utilizador, a zona visível não diz nada sobre o teclado.
      if (viewport.scale > 1.01) return;
      root.style.flex = 'none';
      root.style.height = `${viewport.height}px`;
      // O iOS empurra a página para cima ao abrir o teclado.
      window.scrollTo(0, 0);
    };
    fit();
    viewport.addEventListener('resize', fit);
    return () => viewport.removeEventListener('resize', fit);
  }, []);
}
