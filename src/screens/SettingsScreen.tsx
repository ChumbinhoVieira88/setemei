import React from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useGame, type PenaltyStyle } from '../state/GameContext';
import { Screen, SectionTitle } from '../ui/components/common';
import { GroupPhrasesEditor } from '../ui/components/GroupPhrasesEditor';
import { colors, radius } from '../ui/theme';

export function SettingsScreen() {
  const { state, dispatch } = useGame();
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'UPDATE_SETTINGS', patch });

  return (
    <Screen title="Definições" onBack={() => dispatch({ type: 'CLOSE_AUX' })}>
      <SectionTitle>Jogo</SectionTitle>
      <Toggle
        label="Mostrar risco de rebentar"
        description="Probabilidade de a próxima carta te pôr acima de 7,5, calculada com as cartas que restam."
        value={s.showRisk}
        onChange={(v) => set({ showRisk: v })}
      />
      <Toggle label="Sons e confetes" description="Som ao pedir carta, festa no 7,5 e na vitória, e um boom ao rebentar." value={s.sounds} onChange={(v) => set({ sounds: v })} />
      <Toggle
        label="Rondas duplas"
        description="De vez em quando, ao acaso, uma ronda vale a dobrar: quem perde bebe 2 shots. Nunca duas seguidas."
        value={s.doubleRounds}
        onChange={(v) => set({ doubleRounds: v })}
      />
      <Toggle
        label="Rondas da morte ☠️"
        description="A mais rara: cerca de 1 em cada 20, só a partir da ronda 10. Quem perde bebe o shot mais forte que houver na mesa."
        value={s.deathRounds}
        onChange={(v) => set({ deathRounds: v })}
      />
      {Platform.OS !== 'web' && (
        <Toggle label="Vibração" description="Pequena vibração ao pedir carta, fazer 7,5 ou rebentar." value={s.haptics} onChange={(v) => set({ haptics: v })} />
      )}

      <SectionTitle>Salas que crias</SectionTitle>
      <Toggle
        label="7,5 certos manda beber"
        description="Quem faz 7,5 escolhe alguém para beber um shot. Vale a partir da próxima partida."
        value={s.drinkOrders}
        onChange={(v) => set({ drinkOrders: v })}
      />
      <Toggle
        label="Tempo para jogar"
        description="Ao fim de 5 segundos sem jogar aparece uma contagem de 5 a 0. No 0, passa a vez e a pessoa fica em pausa até voltar. Vale a partir da próxima partida."
        value={s.turnTimer}
        onChange={(v) => set({ turnTimer: v })}
      />
      <Toggle
        label="Rondas da água"
        description="De vez em quando, ao acaso, quem perde bebe água em vez de um shot."
        value={s.waterRounds}
        onChange={(v) => set({ waterRounds: v })}
      />
      <GroupPhrasesEditor />

      <SectionTitle>Penalização (opcional)</SectionTitle>
      <Toggle
        label="Penalização para quem rebenta"
        description="Só uma sugestão divertida. Não afeta o resultado e qualquer jogador a pode ignorar."
        value={s.penaltyEnabled}
        onChange={(v) => set({ penaltyEnabled: v })}
      />
      {s.penaltyEnabled && (
        <View style={styles.segment}>
          {(
            [
              ['challenge', 'Desafios sem álcool'],
              ['drink', 'Um gole (qualquer bebida)'],
            ] as [PenaltyStyle, string][]
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => set({ penaltyStyle: key })}
              style={[styles.segItem, s.penaltyStyle === key && styles.segActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: s.penaltyStyle === key }}
            >
              <Text style={[styles.segText, s.penaltyStyle === key && styles.segTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={styles.note}>Joga com responsabilidade. Bebidas sem álcool contam exatamente o mesmo.</Text>
    </Screen>
  );
}

function Toggle({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={styles.toggle} onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.desc}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.feltLine, true: colors.goldDim }}
        thumbColor={value ? colors.goldBright : '#ccc'}
        {...(Platform.OS === 'web' ? ({ activeThumbColor: colors.goldBright } as object) : {})}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  label: { color: colors.text, fontSize: 16, fontWeight: '600' },
  desc: { color: colors.textMuted, fontSize: 13, marginTop: 2, lineHeight: 18 },
  segment: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  segItem: {
    flex: 1,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.feltLine,
    alignItems: 'center',
  },
  segActive: { borderColor: colors.gold, backgroundColor: '#2A2410' },
  segText: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  segTextActive: { color: colors.goldBright, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: 13, marginTop: 14, fontStyle: 'italic' },
});
