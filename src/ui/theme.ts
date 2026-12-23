import { Platform } from 'react-native';

export const colors = {
  bg: '#08180F',
  felt: '#0E2A1D',
  feltLight: '#163D2B',
  feltLine: '#22543C',
  gold: '#D9B45A',
  goldBright: '#F2D589',
  goldDim: '#8C7436',
  bordeaux: '#7C1D2E',
  bordeauxBright: '#B3324A',
  red: '#C8283B',
  cardFace: '#FBF6EA',
  cardEdge: '#E4DBC4',
  ink: '#1A1A1A',
  text: '#F4ECD6',
  textMuted: '#9DB5A6',
  success: '#6FCF97',
  overlay: 'rgba(3, 12, 8, 0.92)',
} as const;

export const fonts = {
  brand: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' }),
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }),
};

export const radius = { sm: 8, md: 14, lg: 22, pill: 999 };

export const space = (n: number) => n * 4;

/** Paleta de cores dos jogadores (contraste testado sobre o fundo verde). */
export const playerColors = [
  '#E8B04B', // dourado
  '#E2556B', // framboesa
  '#4FB3E8', // azul
  '#7ED17A', // verde
  '#B78AF0', // lilás
  '#F08A4B', // laranja
  '#5ED6C3', // turquesa
  '#F27EC0', // rosa
  '#C9D163', // lima
  '#D9D2C2', // marfim
] as const;

/** Grupos de avatares para o seletor. Os jogos guardados guardam o emoji, por isso a ordem só afeta os avatares por defeito. */
export const avatarGroups = [
  { title: 'Os nossos', items: ['🍌', '🐒', '🦌', '👻', '👽', '👾'] },
  { title: 'Bicharada', items: ['🦊', '🐻', '🐯', '🐼', '🦁', '🐸', '🐙', '🦉', '🐺', '🐵', '🐰', '🐨', '🦄', '🐲', '🦈', '🐧', '🦖', '🐷', '🐮', '🦩'] },
  { title: 'Noite fora', items: ['🍺', '🍻', '🥃', '🍷', '🍸', '🍹', '🍾', '🧉', '🎉', '🪩', '🕺', '💃'] },
  { title: 'Personagens', items: ['😎', '🤠', '🥸', '🤡', '🤖', '💀', '🧙', '🥷', '🧛', '🦸', '🧜', '🧞', '👑', '😈'] },
  { title: 'Sorte e jogo', items: ['🃏', '🎲', '🎰', '🍀', '🔥', '⚡', '💎', '🚀', '⚽', '🎮', '🌶️', '🍕'] },
] as const;

export const avatars: readonly string[] = avatarGroups.flatMap((g) => g.items);

export const shadow = Platform.select({
  web: { boxShadow: '0 8px 24px rgba(0,0,0,0.35)' } as object,
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
