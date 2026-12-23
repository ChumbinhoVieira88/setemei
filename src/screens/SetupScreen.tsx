import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MAX_PLAYERS, MIN_PLAYERS } from '../game/engine';
import type { Player } from '../game/types';
import { newPlayer, useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, AvatarPicker, Screen, SectionTitle } from '../ui/components/common';
import { avatars, colors, playerColors, radius } from '../ui/theme';

export function SetupScreen() {
  const { state, dispatch } = useGame();
  const players = state.draft;
  const setPlayers = (next: Player[]) => dispatch({ type: 'SET_DRAFT', players: next });
  const update = (id: string, patch: Partial<Player>) =>
    setPlayers(players.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const { emptyCount, duplicates } = useMemo(() => {
    const seen = new Map<string, number>();
    players.forEach((p) => {
      const k = p.name.trim().toLocaleLowerCase('pt-PT');
      if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
    });
    return {
      emptyCount: players.filter((p) => !p.name.trim()).length,
      duplicates: new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k)),
    };
  }, [players]);

  const canContinue = players.length >= MIN_PLAYERS && emptyCount === 0;

  const [picking, setPicking] = useState<string | null>(null);
  const pickingPlayer = players.find((x) => x.id === picking);

  return (
    <Screen
      title="Jogadores"
      onBack={() => dispatch({ type: 'NAVIGATE', screen: 'home' })}
      backLabel="Menu"
      footer={
        <>
          {!canContinue && (
            <Text style={styles.hint}>
              {players.length < MIN_PLAYERS
                ? `Precisas de pelo menos ${MIN_PLAYERS} jogadores.`
                : `Falta${emptyCount > 1 ? 'm' : ''} ${emptyCount} nome${emptyCount > 1 ? 's' : ''}.`}
            </Text>
          )}
          <Button
            label="Continuar"
            disabled={!canContinue}
            onPress={() => {
              // Mantém a ordem já escolhida ao voltar atrás; novos jogadores entram no fim.
              const ids = new Set(players.map((p) => p.id));
              const kept = state.draftOrder.filter((id) => ids.has(id));
              const added = players.map((p) => p.id).filter((id) => !kept.includes(id));
              dispatch({ type: 'SET_ORDER', order: [...kept, ...added] });
              dispatch({ type: 'NAVIGATE', screen: 'order' });
            }}
          />
        </>
      }
    >
      <SectionTitle>
        {players.length} de {MAX_PLAYERS} jogadores
      </SectionTitle>

      {players.map((p, i) => {
        const dup = duplicates.has(p.name.trim().toLocaleLowerCase('pt-PT'));
        return (
          <View key={p.id} style={styles.row}>
            <Pressable
              onPress={() => setPicking(p.id)}
              onLongPress={() => update(p.id, { colorIndex: (p.colorIndex + 1) % playerColors.length })}
              accessibilityRole="button"
              accessibilityLabel={`Mudar avatar de ${p.name || `jogador ${i + 1}`}`}
              hitSlop={6}
            >
              <Avatar player={p} size={48} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <TextInput
                value={p.name}
                onChangeText={(name) => update(p.id, { name: name.slice(0, 18) })}
                placeholder={`Jogador ${i + 1}`}
                placeholderTextColor={colors.textMuted}
                style={[styles.input, dup && styles.inputWarn]}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="next"
                maxLength={18}
                accessibilityLabel={`Nome do jogador ${i + 1}`}
              />
              {dup && <Text style={styles.warn}>Nome repetido — vai ser difícil distinguir.</Text>}
            </View>
            <Pressable
              onPress={() => update(p.id, { colorIndex: (p.colorIndex + 1) % playerColors.length })}
              style={[styles.colorDot, { backgroundColor: playerColors[p.colorIndex % playerColors.length] }]}
              accessibilityRole="button"
              accessibilityLabel="Mudar cor"
              hitSlop={8}
            />
            <Pressable
              onPress={() => setPlayers(players.filter((x) => x.id !== p.id))}
              disabled={players.length <= MIN_PLAYERS}
              style={[styles.remove, players.length <= MIN_PLAYERS && { opacity: 0.25 }]}
              accessibilityRole="button"
              accessibilityLabel={`Remover ${p.name || `jogador ${i + 1}`}`}
              hitSlop={8}
            >
              <Text style={styles.removeText}>✕</Text>
            </Pressable>
          </View>
        );
      })}

      {players.length < MAX_PLAYERS && (
        <Button
          label="Adicionar jogador"
          icon="+"
          variant="secondary"
          compact
          style={{ marginTop: 8 }}
          onPress={() => {
            const np = newPlayer(players.length);
            const used = new Set(players.map((x) => x.avatar));
            const usedColors = new Set(players.map((x) => x.colorIndex));
            const avatar = avatars.find((a) => !used.has(a)) ?? np.avatar;
            const colorIndex = playerColors.findIndex((_, i) => !usedColors.has(i));
            setPlayers([...players, { ...np, avatar, colorIndex: colorIndex < 0 ? np.colorIndex : colorIndex }]);
          }}
        />
      )}
      <Text style={styles.tip}>Toca no avatar para o mudar e na bolinha para mudar a cor.</Text>
      <AvatarPicker
        visible={!!pickingPlayer}
        value={pickingPlayer?.avatar ?? ''}
        taken={new Set(players.filter((x) => x.id !== picking).map((x) => x.avatar))}
        onPick={(avatar) => {
          if (picking) update(picking, { avatar });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.felt,
    borderWidth: 1,
    borderColor: colors.feltLine,
    color: colors.text,
    fontSize: 17,
    paddingHorizontal: 14,
  },
  inputWarn: { borderColor: colors.gold },
  warn: { color: colors.gold, fontSize: 12, marginTop: 4 },
  colorDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.bg },
  remove: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.textMuted, fontSize: 18 },
  hint: { color: colors.textMuted, textAlign: 'center', fontSize: 14 },
  tip: { color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: 16 },
});
