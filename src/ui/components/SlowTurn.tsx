import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { slowPhrases } from '../../i18n/roundPhrases';
import { colors, fonts, radius } from '../theme';

/** Segundos sem jogar até a mesa começar a gozar. Não passa a vez: pode ser só a rede. */
const SLOW_AFTER_S = 20;
const PHRASE_S = 6;

/** Usar com uma `key` que mude a cada jogada, para a contagem recomeçar. */
export function SlowTurn({ matchId, turnKey, name }: { matchId: string; turnKey: string; name: string | null }) {
  const [seconds, setSeconds] = useState(0);
  const phrases = useMemo(() => slowPhrases(matchId, turnKey), [matchId, turnKey]);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  if (seconds < SLOW_AFTER_S) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.who} numberOfLines={1}>
        ⏰ {name ? `${name} está` : 'Estás'} a pensar há {seconds} s
      </Text>
      <Text style={styles.phrase}>{phrases[Math.floor((seconds - SLOW_AFTER_S) / PHRASE_S) % phrases.length]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 10, gap: 2, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.bordeauxBright, backgroundColor: '#2A0F15' },
  who: { color: colors.goldBright, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  phrase: { color: colors.text, fontFamily: fonts.brand, fontSize: 19, fontWeight: '800', textAlign: 'center' },
});
