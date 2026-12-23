import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { shuffle } from '../game/deck';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, Screen, SectionTitle } from '../ui/components/common';
import { colors, fonts, radius } from '../ui/theme';

/** Ordem da 1.ª ronda: aleatória ou definida pelo anfitrião. */
export function OrderScreen() {
  const { state, dispatch } = useGame();
  const byId = new Map(state.draft.map((p) => [p.id, p]));
  const order = state.draftOrder.filter((id) => byId.has(id));
  const setOrder = (o: string[]) => dispatch({ type: 'SET_ORDER', order: o });

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const o = order.slice();
    [o[i], o[j]] = [o[j], o[i]];
    setOrder(o);
  };

  const [mode, setMode] = useState<'manual' | 'random'>('manual');
  const start = () => {
    // Aleatório: só se sabe quem começa quando aparece o ecrã de passagem.
    if (mode === 'random') setOrder(shuffle(order));
    dispatch({ type: 'START_MATCH' });
  };

  return (
    <Screen
      title="Ordem de jogo"
      onBack={() => dispatch({ type: 'NAVIGATE', screen: 'setup' })}
      backLabel="Voltar"
      footer={<Button label={mode === 'random' ? 'Sortear e começar' : 'Começar ronda 1'} onPress={start} />}
    >
      <Text style={styles.lead}>
        Quem joga em último tem a vantagem de saber os pontos a bater. A partir da 2.ª ronda, quem ganha passa a jogar em último.
      </Text>
      <View style={styles.segment} accessibilityRole="tablist">
        {(['manual', 'random'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            style={[styles.segItem, mode === m && styles.segOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
          >
            <Text style={[styles.segText, mode === m && styles.segTextOn]}>{m === 'manual' ? '✋ Manual' : '🎲 Aleatório'}</Text>
          </Pressable>
        ))}
      </View>

      {mode === 'random' ? (
        <View style={styles.surprise}>
          <Text style={styles.surpriseIcon}>🎲</Text>
          <Text style={styles.surpriseTitle}>A ordem é surpresa</Text>
          <Text style={styles.surpriseText}>
            O telemóvel sorteia quando carregares em começar. Ninguém sabe quem joga a seguir até aparecer o nome no ecrã.
          </Text>
          <View style={styles.faces}>
            {order.map((id) => (
              <Avatar key={id} player={byId.get(id)!} size={36} />
            ))}
          </View>
        </View>
      ) : (
        <>
          <SectionTitle>Ronda 1</SectionTitle>
          {order.map((id, i) => {
            const p = byId.get(id)!;
            return (
              <View key={id} style={styles.row}>
                <Text style={styles.pos}>{i + 1}</Text>
                <Avatar player={p} size={40} />
                <Text style={styles.name} numberOfLines={1}>
                  {p.name.trim()}
                </Text>
                {i === order.length - 1 && <Text style={styles.last}>último</Text>}
                <Arrow label="▲" disabled={i === 0} onPress={() => move(i, -1)} a11y={`Subir ${p.name}`} />
                <Arrow label="▼" disabled={i === order.length - 1} onPress={() => move(i, 1)} a11y={`Descer ${p.name}`} />
              </View>
            );
          })}
        </>
      )}
    </Screen>
  );
}

function Arrow({ label, disabled, onPress, a11y }: { label: string; disabled: boolean; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={[styles.arrow, disabled && { opacity: 0.2 }]}
    >
      <Text style={styles.arrowText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.felt, borderRadius: radius.pill, padding: 4, borderWidth: 1, borderColor: colors.feltLine },
  segItem: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  segOn: { backgroundColor: colors.gold },
  segText: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  segTextOn: { color: '#1C1406' },
  surprise: {
    marginTop: 18,
    alignItems: 'center',
    padding: 22,
    gap: 8,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.goldDim,
    backgroundColor: colors.felt,
  },
  surpriseIcon: { fontSize: 48 },
  surpriseTitle: { color: colors.text, fontFamily: fonts.brand, fontSize: 22, fontWeight: '700' },
  surpriseText: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  faces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 6 },
  lead: { color: colors.textMuted, fontSize: 15, lineHeight: 21, marginVertical: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  pos: { color: colors.gold, fontFamily: fonts.brand, fontSize: 20, width: 22, textAlign: 'center', fontWeight: '700' },
  name: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '600' },
  last: { color: colors.gold, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  arrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.feltLight },
  arrowText: { color: colors.goldBright, fontSize: 14 },
});
