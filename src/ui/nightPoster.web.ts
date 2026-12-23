import { joinNames } from '../i18n/pt';
import { nightOf, type Night } from './night';
import { colors, fonts, playerColors } from './theme';

export { nightOf };

const W = 1080;
const PAD = 70;
const ROW = 92;

/** Desenha a imagem da noite. Prepara-se antes do toque, porque o browser só deixa partilhar logo a seguir a ele. */
export async function preparePoster(night: Night): Promise<File | null> {
  try {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d')!;
    const cards = [
      night.drinkers.length > 0 && {
        icon: '🥃',
        label: 'Quem bebeu mais',
        names: night.drinkers,
        value: `${night.maxShots} shot${night.maxShots === 1 ? '' : 's'}`,
      },
      night.quitters.length > 0 && { icon: '🏳️', label: 'LOSEEEER da noite', names: night.quitters, value: 'desistiu, que vergonha' },
    ].filter((c) => !!c);
    const H = 860 + cards.length * 190 + night.rows.length * ROW + 130;
    canvas.width = W;
    canvas.height = H;

    const text = (t: string, x: number, y: number, size: number, color: string, opts: { align?: CanvasTextAlign; brand?: boolean; max?: number; weight?: number } = {}) => {
      const font = (s: number) => `${opts.weight ?? 800} ${s}px ${opts.brand ? fonts.brand : fonts.body}`;
      g.textAlign = opts.align ?? 'center';
      g.fillStyle = color;
      g.font = font(size);
      const width = g.measureText(t).width;
      if (opts.max && width > opts.max) {
        // Encolhe nomes compridos; se ainda assim não couberem, corta-os.
        g.font = font(Math.max(26, Math.floor((size * opts.max) / width)));
        while (t.length > 1 && g.measureText(t).width > opts.max) t = `${t.replace(/…$/, '').slice(0, -1)}…`;
      }
      g.fillText(t, x, y);
    };
    const box = (x: number, y: number, w: number, h: number, fill: string, stroke: string) => {
      g.beginPath();
      g.roundRect(x, y, w, h, 36);
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = stroke;
      g.lineWidth = 4;
      g.stroke();
    };

    g.textBaseline = 'middle';
    const bg = g.createRadialGradient(W / 2, 420, 60, W / 2, 420, H * 0.8);
    bg.addColorStop(0, colors.feltLight);
    bg.addColorStop(1, colors.bg);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    text('Setemei', W / 2, 110, 92, colors.goldBright, { brand: true });
    const date = night.date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
    text(`${date} · ${night.rounds} ronda${night.rounds === 1 ? '' : 's'}`, W / 2, 190, 36, colors.textMuted, { weight: 600 });

    box(PAD, 250, W - PAD * 2, 540, '#2A2410', colors.gold);
    text(night.kings.length > 0 ? '👑' : '🤷', W / 2, 350, 130, colors.text);
    text(night.kings.map((p) => p.avatar).slice(0, 5).join(' ') || '🃏', W / 2, 500, 110, colors.text);
    text(night.kings.length > 0 ? joinNames(night.kings.map((p) => p.name)) : 'Ninguém ganhou', W / 2, 630, 88, colors.text, { brand: true, max: W - PAD * 2 - 80 });
    text(
      night.kings.length > 0
        ? `${night.kings.length > 1 ? 'Reis' : 'Rei'} da noite · ${night.maxWins} vitória${night.maxWins === 1 ? '' : 's'}`
        : 'Que noite tão triste',
      W / 2, 725, 42, colors.goldBright,
    );

    let y = 830;
    for (const c of cards) {
      box(PAD, y, W - PAD * 2, 160, '#3A0D17', colors.bordeauxBright);
      text(c.icon, PAD + 90, y + 82, 84, colors.text);
      text(c.label, PAD + 170, y + 48, 32, colors.goldBright, { align: 'left' });
      text(joinNames(c.names.map((p) => p.name)), PAD + 170, y + 108, 56, colors.text, { align: 'left', brand: true, max: 420 });
      text(c.names.length > 1 && c.icon === '🏳️' ? 'desistiram, que vergonha' : c.value, W - PAD - 40, y + 108, 34, colors.text, { align: 'right', max: 320 });
      y += 190;
    }

    y += 20;
    text('🏆', W - PAD - 190, y + 20, 40, colors.text);
    text('🥃', W - PAD - 60, y + 20, 40, colors.text);
    y += 60;
    for (const { player, wins, shots } of night.rows) {
      const mid = y + ROW / 2;
      g.beginPath();
      g.arc(PAD + 40, mid, 36, 0, Math.PI * 2);
      const color = playerColors[player.colorIndex % playerColors.length];
      g.fillStyle = `${color}33`;
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.stroke();
      text(player.avatar, PAD + 40, mid + 3, 40, colors.text);
      text(player.name, PAD + 105, mid, 42, colors.text, { align: 'left', weight: 700, max: 540 });
      text(String(wins), W - PAD - 190, mid, 46, colors.goldBright);
      text(String(shots), W - PAD - 60, mid, 46, colors.text);
      y += ROW;
    }

    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    return blob && new File([blob], 'setemei-noite.png', { type: 'image/png' });
  } catch {
    return null;
  }
}

/** Abre o menu de partilha com a imagem; onde isso não existe (computador), descarrega-a. */
export async function shareNight(_night: Night, poster: File | null): Promise<'shared' | 'saved' | 'failed'> {
  if (!poster) return 'failed';
  try {
    if (navigator.canShare?.({ files: [poster] })) {
      await navigator.share({ files: [poster] });
      return 'shared';
    }
  } catch (e) {
    // Fechar o menu de partilha sem escolher não é um erro.
    if ((e as Error)?.name === 'AbortError') return 'shared';
  }
  const url = URL.createObjectURL(poster);
  const a = document.createElement('a');
  a.href = url;
  a.download = poster.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
