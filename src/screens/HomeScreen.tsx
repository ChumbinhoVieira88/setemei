import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { makeCard } from '../game/deck';
import { isRecorded, isRoundOver } from '../game/engine';
import { useOnline } from '../online/OnlineContext';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { ConfirmDialog, Screen } from '../ui/components/common';
import { PlayingCard } from '../ui/components/PlayingCard';
import { colors, fonts } from '../ui/theme';

const FAN = [makeCard('7', 'copas'), makeCard('K', 'espadas'), makeCard('A', 'ouros')];
const ANGLES = [-14, 0, 14];

export function HomeScreen() {
  const { state, dispatch } = useGame();
  const online = useOnline();
  const [confirmNew, setConfirmNew] = useState(false);
  const fan = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fan, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [fan]);

  const hasMatch = !!state.match;
  const roundFinished = !!state.match && isRoundOver(state.match.round) && isRecorded(state.match);

  return (
    <Screen scroll={false} contentStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.fan}>
          {FAN.map((card, i) => {
            const rotate = fan.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${ANGLES[i]}deg`] });
            const translateX = fan.interpolate({ inputRange: [0, 1], outputRange: [0, (i - 1) * 52] });
            const translateY = fan.interpolate({ inputRange: [0, 1], outputRange: [0, i === 1 ? -10 : 6] });
            return (
              <Animated.View key={card.id} style={[styles.fanCard, { transform: [{ translateX }, { translateY }, { rotate }] }]}>
                <PlayingCard card={card} width={96} />
              </Animated.View>
            );
          })}
        </View>
        <Text style={styles.brand} accessibilityRole="header">
          Sete<Text style={styles.brandAccent}>mei</Text>
        </Text>
        <View style={styles.rule} />
        <Text style={styles.tagline}>7,5 é o limite. Não o ultrapasses.</Text>
      </View>

      <View style={styles.actions}>
        {online.session && (
          <Button
            label={`Voltar à sala ${online.session.role === 'host' ? online.session.room.code : online.session.code}`}
            icon="📡"
            onPress={() => dispatch({ type: 'NAVIGATE', screen: 'online' })}
          />
        )}
        {hasMatch ? (
          <View style={styles.row}>
            <Button
              label={`Continuar · Ronda ${state.match!.round.number}`}
              variant={online.session ? 'secondary' : 'primary'}
              style={{ flex: 1.5 }}
              onPress={() => dispatch({ type: 'NAVIGATE', screen: roundFinished ? 'results' : 'table' })}
            />
            <Button label="Nova" variant="secondary" style={{ flex: 1 }} onPress={() => setConfirmNew(true)} />
          </View>
        ) : (
          <Button
            label="Jogar neste telemóvel"
            variant={online.session ? 'secondary' : 'primary'}
            onPress={() => dispatch({ type: 'NAVIGATE', screen: 'setup' })}
          />
        )}
        {!online.session && (
          <View style={styles.row}>
            <Button label="Criar sala" variant="secondary" compact style={{ flex: 1 }} onPress={() => dispatch({ type: 'NAVIGATE', screen: 'createRoom' })} />
            <Button label="Entrar com código" variant="secondary" compact style={{ flex: 1.3 }} onPress={() => dispatch({ type: 'NAVIGATE', screen: 'joinRoom' })} />
          </View>
        )}
        <View style={styles.row}>
          <Button label="Histórico" variant="ghost" compact style={{ flex: 1 }} onPress={() => dispatch({ type: 'OPEN_AUX', screen: 'history' })} />
          <Button label="Regras" variant="ghost" compact style={{ flex: 1 }} onPress={() => dispatch({ type: 'OPEN_AUX', screen: 'rules' })} />
          <Button label="Definições" variant="ghost" compact style={{ flex: 1 }} onPress={() => dispatch({ type: 'OPEN_AUX', screen: 'settings' })} />
        </View>
      </View>

      <ConfirmDialog
        visible={confirmNew}
        title="Começar nova partida?"
        message="A partida em curso será descartada. Os nomes dos jogadores ficam guardados."
        confirmLabel="Nova partida"
        danger
        onCancel={() => setConfirmNew(false)}
        onConfirm={() => {
          setConfirmNew(false);
          dispatch({ type: 'END_MATCH' });
          dispatch({ type: 'NAVIGATE', screen: 'setup' });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'space-between', paddingTop: 24 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fan: { height: 150, width: 240, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  fanCard: { position: 'absolute' },
  brand: { fontFamily: fonts.brand, fontSize: 58, color: colors.text, fontWeight: '700', letterSpacing: 1 },
  brandAccent: { color: colors.gold, fontStyle: 'italic' },
  rule: { width: 64, height: 2, backgroundColor: colors.bordeauxBright, marginVertical: 12, borderRadius: 2 },
  tagline: { color: colors.textMuted, fontSize: 16, fontStyle: 'italic', fontFamily: fonts.brand },
  actions: { gap: 10, paddingBottom: 4 },
  row: { flexDirection: 'row', gap: 12 },
});
