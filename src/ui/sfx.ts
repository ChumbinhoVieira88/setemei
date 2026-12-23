import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/** Efeitos sonoros (iOS/Android). Na web há uma versão sintetizada em sfx.web.ts. */
export type Sfx = 'card' | 'max' | 'win' | 'bust' | 'double';

const sources: Record<Sfx, number> = {
  card: require('../../assets/sfx/card.wav'),
  max: require('../../assets/sfx/max.wav'),
  win: require('../../assets/sfx/win.wav'),
  bust: require('../../assets/sfx/bust.wav'),
  double: require('../../assets/sfx/double.wav'),
};

const players: Partial<Record<Sfx, AudioPlayer>> = {};
let modeSet = false;

export function playSfx(kind: Sfx, enabled: boolean) {
  if (!enabled) return;
  try {
    if (!modeSet) {
      modeSet = true;
      // Respeita o modo silencioso do iPhone e não corta a música de quem estiver a ouvir.
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    const p = (players[kind] ??= createAudioPlayer(sources[kind]));
    p.seekTo(0);
    p.play();
  } catch {
    // Som é um extra: nunca pode partir o jogo.
  }
}
