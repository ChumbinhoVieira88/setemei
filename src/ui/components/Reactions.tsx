import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { Player } from '../../game/types';
import { useOnline } from '../../online/OnlineContext';
import { REACTIONS } from '../../online/reactions';
import { colors, radius } from '../theme';

const FLIGHT_MS = 2400;
/** Com muita gente a carregar, mostra só as mais recentes. */
const MAX_VISIBLE = 14;

export function ReactionBar() {
  const { react } = useOnline();
  return (
    <View style={styles.bar}>
      {REACTIONS.map((emoji) => (
        <Pressable
          key={emoji}
          onPress={() => react(emoji)}
          accessibilityRole="button"
          accessibilityLabel={`Reagir com ${emoji}`}
          style={({ pressed }) => [styles.button, pressed && { transform: [{ scale: 0.88 }] }]}
        >
          <Text style={styles.buttonEmoji}>{emoji}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface Flying {
  key: number;
  emoji: string;
  name: string;
  x: number;
}

/** Reações de todos a subir por cima do ecrã. Não bloqueia toques. */
export function ReactionsOverlay({ players }: { players: Player[] }) {
  const { onReaction } = useOnline();
  const [flying, setFlying] = useState<Flying[]>([]);
  const names = useRef(new Map<string, string>());
  names.current = new Map(players.map((p) => [p.id, p.name]));
  const nextKey = useRef(0);

  useEffect(
    () =>
      onReaction(({ clientId, emoji }) => {
        const name = names.current.get(clientId);
        if (!name) return;
        const item = { key: nextKey.current++, emoji, name, x: 0.08 + Math.random() * 0.62 };
        setFlying((list) => [...list.slice(1 - MAX_VISIBLE), item]);
      }),
    [onReaction],
  );

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {flying.map((f) => (
        <FlyingReaction key={f.key} item={f} onEnd={() => setFlying((list) => list.filter((o) => o.key !== f.key))} />
      ))}
    </View>
  );
}

function FlyingReaction({ item, onEnd }: { item: Flying; onEnd: () => void }) {
  const { width, height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(progress, { toValue: 1, duration: FLIGHT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start(({ finished }) => finished && onEnd());
    return () => anim.stop();
    // Uma animação por reação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        styles.flying,
        {
          left: item.x * width,
          opacity: progress.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.5] }) }],
        },
      ]}
    >
      <Text style={styles.flyingEmoji}>{item.emoji}</Text>
      <Text style={styles.flyingName} numberOfLines={1}>
        {item.name}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  button: {
    flex: 1,
    maxWidth: 58,
    height: 46,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.felt,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  buttonEmoji: { fontSize: 24 },
  flying: { position: 'absolute', bottom: 130, alignItems: 'center', maxWidth: 110 },
  flyingEmoji: { fontSize: 42 },
  flyingName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: colors.overlay,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});
