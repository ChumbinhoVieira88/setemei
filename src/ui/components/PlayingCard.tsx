import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import type { Card, Suit } from '../../game/types';
import { rankName, suitName } from '../../i18n/pt';
import { formatHalves } from '../../game/scoring';
import { colors, fonts } from '../theme';

// ︎ força a versão "texto" dos símbolos (evita emojis coloridos no iOS).
const SUIT_SYMBOL: Record<Suit, string> = {
  espadas: '♠︎',
  copas: '♥︎',
  ouros: '♦︎',
  paus: '♣︎',
};

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const isRed = (s: Suit) => s === 'copas' || s === 'ouros';

interface Props {
  card: Card;
  width?: number;
  /** Anima a carta a chegar virada para baixo e a revelar-se. */
  reveal?: boolean;
  faceDown?: boolean;
}

export function PlayingCard({ card, width = 92, reveal = false, faceDown = false }: Props) {
  const height = width * 1.42;
  const flip = useRef(new Animated.Value(reveal ? 0 : 1)).current;
  const drop = useRef(new Animated.Value(reveal ? 0 : 1)).current;

  useEffect(() => {
    if (!reveal) return;
    // Curta (≈ 420 ms) e não bloqueante: a pontuação já está atualizada por baixo.
    Animated.sequence([
      Animated.timing(drop, { toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(flip, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [reveal, drop, flip]);

  const scaleX = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.01, 1] });
  const backOpacity = flip.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [1, 1, 0, 0] });
  const frontOpacity = flip.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [0, 0, 1, 1] });
  const translateY = drop.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] });
  const appear = drop.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  const color = isRed(card.suit) ? colors.red : colors.ink;
  const symbol = SUIT_SYMBOL[card.suit];
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const corner = Math.max(13, width * 0.2);

  return (
    <Animated.View
      accessible
      accessibilityLabel={`${rankName[card.rank]} de ${suitName[card.suit]}, vale ${formatHalves(card.halves)}`}
      style={{ width, height, opacity: appear, transform: [{ translateY }, { scaleX }] }}
    >
      {/* Frente */}
      <Animated.View style={[styles.face, { borderRadius: width * 0.1, opacity: faceDown ? 0 : frontOpacity }]}>
        {width < 50 ? (
          <View style={styles.center}>
            <Text style={[styles.cornerRank, { color, fontSize: width * 0.4 }]}>{card.rank}</Text>
            <Text style={{ color, fontSize: width * 0.36, marginTop: -2 }}>{symbol}</Text>
          </View>
        ) : (
        <>
        <View style={styles.cornerTL}>
          <Text style={[styles.cornerRank, { color, fontSize: corner }]}>{card.rank}</Text>
          <Text style={[styles.cornerSuit, { color, fontSize: corner * 0.85 }]}>{symbol}</Text>
        </View>
        <View style={styles.center}>
          {isFace ? (
            <View style={[styles.faceFrame, { borderColor: color, width: width * 0.56, height: height * 0.5 }]}>
              <Text style={[styles.faceLetter, { color, fontSize: width * 0.34 }]}>{card.rank}</Text>
              <Text style={{ color, fontSize: width * 0.2 }}>{symbol}</Text>
            </View>
          ) : (
            <Text style={[styles.bigSuit, { color, fontSize: width * 0.52 }]}>{symbol}</Text>
          )}
        </View>
        <View style={styles.cornerBR}>
          <Text style={[styles.cornerRank, { color, fontSize: corner }]}>{card.rank}</Text>
          <Text style={[styles.cornerSuit, { color, fontSize: corner * 0.85 }]}>{symbol}</Text>
        </View>
        </>
        )}
      </Animated.View>

      {/* Verso */}
      <Animated.View
        pointerEvents="none"
        style={[styles.back, { borderRadius: width * 0.1, opacity: faceDown ? 1 : backOpacity }]}
      >
        <View style={[styles.backInner, { borderRadius: width * 0.07 }]}>
          <Text style={[styles.backMark, { fontSize: width * 0.3 }]}>7½</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  face: {
    ...FILL,
    backgroundColor: colors.cardFace,
    borderWidth: 1,
    borderColor: colors.cardEdge,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  cornerTL: { position: 'absolute', top: '5%', left: '8%', alignItems: 'center' },
  cornerBR: {
    position: 'absolute',
    bottom: '5%',
    right: '8%',
    alignItems: 'center',
    transform: [{ rotate: '180deg' }],
  },
  cornerRank: { fontWeight: '800', fontFamily: fonts.brand, lineHeight: undefined },
  cornerSuit: { marginTop: -2 },
  center: { ...FILL, alignItems: 'center', justifyContent: 'center' },
  bigSuit: { includeFontPadding: false },
  faceFrame: { borderWidth: 1.5, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  faceLetter: { fontFamily: fonts.brand, fontWeight: '700' },
  back: {
    ...FILL,
    backgroundColor: colors.bordeaux,
    borderWidth: 1,
    borderColor: colors.goldDim,
    padding: '7%',
  },
  backInner: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backMark: { color: colors.goldBright, fontFamily: fonts.brand, fontWeight: '700' },
});
