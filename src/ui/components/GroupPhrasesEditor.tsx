import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { cleanPhrase, GROUP_PHRASE_LENGTH, GROUP_PHRASE_LIMIT } from '../../i18n/groupPhrases';
import { useGame } from '../../state/GameContext';
import { colors, radius } from '../theme';
import { Button } from './Button';
import { SectionTitle } from './common';

const TARGETS = [
  ['lost', 'Para quem perde'],
  ['won', 'Para quem ganha'],
] as const;

/** Frases escritas pelo anfitrião. Entram na partida quando ela começa. */
export function GroupPhrasesEditor() {
  const { state, dispatch } = useGame();
  const { groupPhrases } = state.settings;
  const [target, setTarget] = useState<'lost' | 'won'>('lost');
  const [text, setText] = useState('');
  const list = groupPhrases[target];
  const full = list.length >= GROUP_PHRASE_LIMIT;
  const phrase = cleanPhrase(text);
  const save = (next: string[]) => dispatch({ type: 'UPDATE_SETTINGS', patch: { groupPhrases: { ...groupPhrases, [target]: next } } });
  const add = () => {
    if (!phrase || full) return;
    if (!list.includes(phrase)) save([phrase, ...list]);
    setText('');
  };

  return (
    <>
      <SectionTitle>Frases do grupo</SectionTitle>
      <Text style={styles.desc}>As vossas piadas aparecem no fim das rondas, misturadas com as do jogo. Ficam guardadas neste telemóvel e entram nas partidas das salas que criares.</Text>
      <View style={styles.tabs}>
        {TARGETS.map(([key, label]) => (
          <Pressable key={key} onPress={() => setTarget(key)} style={[styles.tab, target === key && styles.tabOn]} accessibilityRole="button" accessibilityState={{ selected: target === key }}>
            <Text style={[styles.tabText, target === key && { color: colors.goldBright }]}>
              {label} · {groupPhrases[key].length}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.addRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Escreve uma frase"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          maxLength={GROUP_PHRASE_LENGTH}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          accessibilityLabel="Nova frase do grupo"
        />
        <Button label="Juntar" compact disabled={!phrase || full} onPress={add} />
      </View>
      {full && <Text style={styles.desc}>Chegaste às {GROUP_PHRASE_LIMIT} frases. Apaga uma para juntar outra.</Text>}
      {list.map((p) => (
        <View key={p} style={styles.phraseRow}>
          <Text style={styles.phrase}>{p}</Text>
          <Pressable onPress={() => save(list.filter((x) => x !== p))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Apagar a frase: ${p}`}>
            <Text style={styles.remove}>✕</Text>
          </Pressable>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  desc: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.feltLine },
  tabOn: { borderColor: colors.gold, backgroundColor: '#2A2410' },
  tabText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: radius.md, backgroundColor: colors.felt, borderWidth: 1, borderColor: colors.feltLine, color: colors.text, fontSize: 16, paddingHorizontal: 14 },
  phraseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 6, borderRadius: radius.md, backgroundColor: colors.felt },
  phrase: { flex: 1, color: colors.text, fontSize: 15 },
  remove: { color: colors.textMuted, fontSize: 18, paddingHorizontal: 6 },
});
