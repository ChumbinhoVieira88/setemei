import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Player } from '../../game/types';
import { orderPhrase, quitPhrase, roundPhrase } from '../../i18n/roundPhrases';
import { deathRoundOf, MOMENT_MS, type PublicRoom } from '../../online/protocol';
import { useGame } from '../../state/GameContext';
import { playSfx } from '../sfx';
import { colors, fonts } from '../theme';
import { Avatar } from './common';
import { Confetti } from './Confetti';

type Moment =
  | { key: string; kind: 'loser'; player: Player; text: string }
  | { key: string; kind: 'verdict'; won: boolean; shots: number; death: boolean; text: string }
  | { key: string; kind: 'death' }
  | { key: string; kind: 'order'; player: Player; text: string };

/**
 * Momentos em ecrã inteiro: quem desistiu (em todos os telemóveis), a frase de cada um no
 * fim da ronda, quem te mandou beber e o anúncio da ronda da morte. Um de cada vez. Compara com o estado anterior da sala, por isso recarregar
 * a página não repete momentos antigos.
 */
export function BigMoments({ room, myId }: { room: PublicRoom | null; myId: string | null }) {
  const { state } = useGame();
  const [queue, setQueue] = useState<Moment[]>([]);
  const seen = useRef<{ matchId: string; rounds: number; orders: number; death: number | null; quits: Map<string, number | undefined> } | null>(null);

  useEffect(() => {
    const match = room?.match;
    if (!room || !match) {
      seen.current = null;
      return;
    }
    const before = seen.current;
    const orders = match.orders ?? [];
    seen.current = { matchId: match.id, rounds: match.history.length, orders: orders.length, death: deathRoundOf(match), quits: new Map(room.players.map((p) => [p.id, p.quitRound])) };
    if (!before || before.matchId !== match.id) return;

    const fresh: Moment[] = [];
    for (const p of room.players) {
      if (p.quitRound === undefined || p.quitRound === before.quits.get(p.id)) continue;
      fresh.push({ key: `quit:${p.id}:${p.quitRound}`, kind: 'loser', player: p, text: quitPhrase(match.id, p.id, p.quitRound) });
    }
    orders.slice(before.orders).forEach(({ from, to }, i) => {
      const player = match.players.find((p) => p.id === from);
      const n = before.orders + i;
      if (to === myId && player) fresh.push({ key: `order:${n}`, kind: 'order', player, text: orderPhrase(match.id, n) });
    });
    if (match.history.length > before.rounds && myId) {
      const phrase = roundPhrase(match, myId);
      const quit = room.players.find((p) => p.id === myId)?.quitRound === match.round.number;
      if (phrase && !quit) fresh.push({ key: `round:${match.round.number}`, kind: 'verdict', ...phrase });
    }
    const death = deathRoundOf(match);
    if (death !== null && death !== before.death) fresh.push({ key: `death:${death}`, kind: 'death' });
    if (fresh.length > 0) setQueue((q) => [...q, ...fresh]);
  }, [room, myId]);

  const moment = queue[0];
  useEffect(() => {
    if (!moment) return;
    if (moment.kind !== 'verdict') playSfx('bust', state.settings.sounds);
    const t = setTimeout(() => setQueue((q) => q.slice(1)), MOMENT_MS);
    return () => clearTimeout(t);
    // Um temporizador por momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment?.key]);

  if (!moment) return null;
  return <MomentView key={moment.key} moment={moment} confetti={state.settings.sounds} />;
}

export function verdictIcon({ won, shots, death }: { won: boolean; shots: number; death: boolean }): string {
  return won ? '😮‍💨' : death ? '☠️' : shots === 0 ? '💧' : '🥃'.repeat(shots);
}

function MomentView({ moment, confetti }: { moment: Moment; confetti: boolean }) {
  const { width } = useWindowDimensions();
  const column = Math.min(width, 560) - 40;
  const enter = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const time = useRef(new Animated.Value(1)).current;
  const shaking = moment.kind === 'loser' || moment.kind === 'death';

  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }).start();
    Animated.timing(time, { toValue: 0, duration: MOMENT_MS, easing: Easing.linear, useNativeDriver: true }).start();
    if (!shaking) return;
    const wobble = Animated.loop(
      Animated.sequence([1, -1].map((toValue) => Animated.timing(shake, { toValue, duration: 140, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))),
    );
    wobble.start();
    return () => wobble.stop();
  }, [enter, shake, time, shaking]);

  const won = moment.kind === 'verdict' && moment.won;
  return (
    <View style={[StyleSheet.absoluteFill, styles.full, won ? styles.won : moment.kind === 'death' || (moment.kind === 'verdict' && moment.death) ? styles.death : styles.lost]} accessibilityLiveRegion="assertive">
      <Animated.View style={[styles.center, { transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
        {moment.kind === 'loser' ? (
          <>
            <Avatar player={moment.player} size={110} />
            <Text style={styles.name} numberOfLines={1}>
              {moment.player.name} desistiu
            </Text>
            <Animated.Text
              style={[
                styles.loser,
                { fontSize: column / 5.4, transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] }) }] },
              ]}
              numberOfLines={1}
            >
              LOSEEEER
            </Animated.Text>
            <Text style={styles.sub}>{moment.text}</Text>
          </>
        ) : moment.kind === 'death' ? (
          <>
            <Animated.Text style={[styles.skull, { transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) }] }]}>☠️</Animated.Text>
            <Text style={[styles.loser, styles.deathTitle, { fontSize: column / 5.4 }]}>RONDA DA MORTE</Text>
            <Text style={styles.sub}>Quem perder bebe o shot mais forte da mesa.</Text>
          </>
        ) : moment.kind === 'order' ? (
          <>
            <Avatar player={moment.player} size={110} />
            <Text style={styles.phrase}>{moment.player.name} mandou-te beber! 🥃</Text>
            <Text style={styles.sub}>{moment.text}</Text>
          </>
        ) : (
          <>
            <Text style={styles.icon}>{verdictIcon(moment)}</Text>
            <Text style={styles.phrase}>{moment.text}</Text>
          </>
        )}
      </Animated.View>
      <Animated.View style={[styles.time, { transform: [{ scaleX: time }] }]} />
      {won && confetti && <Confetti />}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { alignItems: 'center', justifyContent: 'center', padding: 20, overflow: 'hidden' },
  won: { backgroundColor: '#14301A' },
  lost: { backgroundColor: '#3A0D17' },
  death: { backgroundColor: '#000' },
  skull: { fontSize: 130 },
  deathTitle: { color: colors.red, textAlign: 'center' },
  center: { alignItems: 'center', gap: 18, maxWidth: 520, width: '100%' },
  icon: { fontSize: 96 },
  phrase: { color: colors.text, fontFamily: fonts.brand, fontSize: 46, lineHeight: 54, fontWeight: '800', textAlign: 'center' },
  name: { color: colors.text, fontSize: 26, fontWeight: '700', maxWidth: '100%' },
  loser: { color: colors.goldBright, fontWeight: '900', letterSpacing: 1 },
  sub: { color: colors.text, fontFamily: fonts.brand, fontSize: 28, lineHeight: 36, fontWeight: '700', textAlign: 'center' },
  time: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: colors.gold },
});
