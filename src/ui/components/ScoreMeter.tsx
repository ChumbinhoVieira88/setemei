import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { LIMIT_HALVES } from '../../game/deck';
import { formatHalves } from '../../game/scoring';
import { colors, fonts, radius } from '../theme';

/**
 * Pontuação grande + barra até ao limite de 7,5.
 * A barra tem uma "zona de perigo" a partir de 6 e a marca dourada no 7,5.
 */
export function ScoreMeter({ halves }: { halves: number }) {
  // Telemóveis baixos (ex.: iPhone SE): número mais pequeno para caber tudo sem scroll.
  const small = useWindowDimensions().height < 700;
  const bust = halves > LIMIT_HALVES;
  const max = halves === LIMIT_HALVES;
  const pct = Math.min(halves / LIMIT_HALVES, 1);
  const anim = useRef(new Animated.Value(pct)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(anim, { toValue: pct, duration: 280, useNativeDriver: false }).start();
    pop.setValue(1.18);
    Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [pct, anim, pop, halves]);

  const fill = bust ? colors.red : max ? colors.goldBright : colors.gold;
  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={styles.wrap} accessibilityLabel={`Pontuação ${formatHalves(halves)} de 7,5`}>
      <View style={styles.row}>
        <Animated.Text style={[styles.score, small && styles.scoreSmall, { color: bust ? colors.bordeauxBright : fill, transform: [{ scale: pop }] }]}>
          {formatHalves(halves)}
        </Animated.Text>
        <Text style={styles.limit}>/ 7,5</Text>
      </View>
      <View style={styles.track}>
        <View style={styles.danger} />
        <Animated.View style={[styles.fill, { width, backgroundColor: fill }]} />
        <View style={styles.marker} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  score: { fontSize: 72, fontWeight: '800', fontFamily: fonts.brand, lineHeight: 80 },
  scoreSmall: { fontSize: 54, lineHeight: 60 },
  limit: { fontSize: 22, color: colors.textMuted, fontFamily: fonts.brand },
  track: {
    marginTop: 6,
    width: '82%',
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.feltLight,
    overflow: 'hidden',
  },
  danger: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: `${(3 / LIMIT_HALVES) * 100}%`,
    backgroundColor: 'rgba(179, 50, 74, 0.35)',
  },
  fill: { height: '100%', borderRadius: radius.pill },
  marker: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 3, backgroundColor: colors.goldBright },
});
