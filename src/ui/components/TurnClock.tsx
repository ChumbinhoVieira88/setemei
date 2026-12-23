import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { slowPhrases } from '../../i18n/roundPhrases';
import { COUNTDOWN_MS, TURN_MS, type PublicRoom } from '../../online/protocol';
import { colors, fonts, radius } from '../theme';

/**
 * Contagem de 5 a 0 para quem está a demorar, igual em todos os telemóveis.
 * Só mostra: quem passa a vez é o anfitrião. Cada estado que chega dele acerta a contagem.
 */
export function TurnClock({ room, turnKey, name }: { room: PublicRoom; turnKey: string; name: string | null }) {
  const since = useMemo(() => Date.now() - (room.waited ?? 0), [room]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  const matchId = room.match!.id;
  const phrase = useMemo(() => slowPhrases(matchId, turnKey)[0], [matchId, turnKey]);
  const left = TURN_MS - (now - since);
  if (room.waited === undefined || left > COUNTDOWN_MS) return null;
  const seconds = Math.max(0, Math.ceil(left / 1000));
  return (
    <View style={styles.card} accessibilityLabel={`${name ?? 'Tu'}: ${seconds} segundos`}>
      <Text style={styles.number}>{seconds}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.who} numberOfLines={1}>
          {name ? `${name} está a demorar` : 'Joga, ou ficas em pausa!'}
        </Text>
        <Text style={styles.phrase}>{phrase}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.bordeauxBright, backgroundColor: '#3A0D17' },
  number: { minWidth: 34, color: colors.goldBright, fontFamily: fonts.brand, fontSize: 52, lineHeight: 58, fontWeight: '800', textAlign: 'center' },
  who: { color: colors.goldBright, fontSize: 13, fontWeight: '700' },
  phrase: { color: colors.text, fontFamily: fonts.brand, fontSize: 18, fontWeight: '800' },
});
