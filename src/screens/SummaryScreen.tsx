import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { lossesByPlayer, matchStats, winsByPlayer } from '../game/engine';
import type { Match } from '../game/types';
import { joinNames } from '../i18n/pt';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, Screen, SectionTitle } from '../ui/components/common';
import { Confetti } from '../ui/components/Confetti';
import { nightOf, preparePoster, shareNight } from '../ui/nightPoster';
import { playSfx } from '../ui/sfx';
import { colors, fonts, radius } from '../ui/theme';

/** Placar de vitórias e shots (1 shot por cada ronda que não ganhaste). */
export function Scoreboard({ match }: { match: Match }) {
  const wins = winsByPlayer(match);
  const shots = lossesByPlayer(match);
  const rows = [...match.players].sort((a, b) => wins[b.id] - wins[a.id] || shots[a.id] - shots[b.id]);
  return (
    <View>
      <View style={styles.headRow}>
        <Text style={[styles.head, { flex: 1 }]}>Jogador</Text>
        <Text style={[styles.head, styles.num]}>🏆</Text>
        <Text style={[styles.head, styles.num]}>🥃</Text>
      </View>
      {rows.map((p) => (
        <View key={p.id} style={styles.row}>
          <Avatar player={p} size={30} />
          <Text style={styles.name} numberOfLines={1}>
            {p.name}
          </Text>
          <Text style={[styles.cell, styles.num, { color: colors.goldBright }]}>{wins[p.id]}</Text>
          <Text style={[styles.cell, styles.num]}>{shots[p.id]}</Text>
        </View>
      ))}
      <Text style={styles.note}>🥃 = shots: 1 por cada ronda perdida (2 nas rondas duplas, 0 nas da água){match.orders ? ', mais os que te mandaram beber' : ''}. Quem ganha não bebe.</Text>
    </View>
  );
}

/** Resumo do fim da partida. */
export function SummaryView({ match, footer, quitters }: { match: Match; footer: React.ReactNode; /** Salas online: ids de quem desistiu. */ quitters?: string[] }) {
  const wins = winsByPlayer(match);
  const shots = lossesByPlayer(match);
  const maxWins = Math.max(0, ...Object.values(wins));
  const maxShots = Math.max(0, ...Object.values(shots));
  const kings = match.players.filter((p) => maxWins > 0 && wins[p.id] === maxWins).map((p) => p.name);
  const drinkers = match.players.filter((p) => maxShots > 0 && shots[p.id] === maxShots).map((p) => p.name);
  const scale = useRef(new Animated.Value(0.7)).current;
  const { state } = useGame();
  const fx = state.settings.sounds && kings.length > 0;
  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      useNativeDriver: true,
    }).start();
    if (fx) playSfx('win', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale]);

  return (
    <Screen title="Fim da partida" footer={footer} overlay={fx ? <Confetti count={70} duration={3200} /> : null}>
      <Animated.View style={[styles.hero, { transform: [{ scale }] }]}>
        <Text style={styles.heroIcon}>👑</Text>
        <Text style={styles.heroTitle}>{kings.length ? joinNames(kings) : 'Ninguém ganhou'}</Text>
        <Text style={styles.heroSub}>
          {kings.length ? `${kings.length > 1 ? 'Reis' : 'Rei'} da noite · ${maxWins} vitória${maxWins === 1 ? '' : 's'}` : 'Nenhuma ronda teve vencedor'}
        </Text>
        <Text style={styles.heroMeta}>
          {match.history.length} ronda{match.history.length === 1 ? '' : 's'} jogada{match.history.length === 1 ? '' : 's'}
        </Text>
      </Animated.View>

      {drinkers.length > 0 && (
        <View style={styles.drinkCard}>
          <Text style={styles.drinkIcon}>🥃</Text>
          <Text style={styles.drinkText}>
            Quem bebeu mais: <Text style={styles.drinkName}>{joinNames(drinkers)}</Text> com {maxShots} shot{maxShots === 1 ? '' : 's'}
          </Text>
        </View>
      )}

      <ShareNight match={match} quitters={quitters} />

      <NightStats match={match} />

      <SectionTitle>Placar final</SectionTitle>
      <Scoreboard match={match} />
    </Screen>
  );
}

/** Imagem da noite, pronta a mandar para o grupo. */
function ShareNight({ match, quitters }: { match: Match; quitters?: string[] }) {
  const [night] = useState(() => nightOf(match, quitters));
  const [poster, setPoster] = useState<File | null>(null);
  const [result, setResult] = useState<'shared' | 'saved' | 'failed' | null>(null);
  useEffect(() => {
    preparePoster(night).then(setPoster);
  }, [night]);
  return (
    <>
      <Button
        label={result === 'saved' ? 'Imagem guardada ✓' : '📸 Partilhar a noite'}
        variant="secondary"
        style={{ marginTop: 12 }}
        onPress={() => shareNight(night, poster).then(setResult)}
      />
      {result === 'failed' && <Text style={styles.note}>Não consegui criar a imagem. Faz uma captura de ecrã.</Text>}
    </>
  );
}

/** Destaques da noite: só mostra os que aconteceram. */
function NightStats({ match }: { match: Match }) {
  const stats = matchStats(match);
  const top = (rec: Record<string, number>, min: number) => {
    const max = Math.max(0, ...Object.values(rec));
    if (max < min) return null;
    return {
      value: max,
      names: match.players.filter((p) => rec[p.id] === max).map((p) => p.name),
    };
  };
  const tiles = [
    {
      icon: '🎯',
      label: 'Mais 7,5',
      t: top(stats.perfects, 1),
      unit: (n: number) => `${n} vez${n === 1 ? '' : 'es'}`,
    },
    {
      icon: '🔥',
      label: 'Maior sequência',
      t: top(stats.streaks, 2),
      unit: (n: number) => `${n} vitórias seguidas`,
    },
    {
      icon: '💥',
      label: 'Mais rebentanços',
      t: top(stats.busts, 1),
      unit: (n: number) => `${n} vez${n === 1 ? '' : 'es'}`,
    },
    {
      icon: '🍀',
      label: 'Ganhou sem jogar',
      t: top(stats.walkovers, 1),
      unit: (n: number) => `${n} vez${n === 1 ? '' : 'es'}`,
    },
  ].filter((x) => x.t);
  if (!tiles.length) return null;
  return (
    <>
      <SectionTitle>Destaques da noite</SectionTitle>
      <View style={styles.statsGrid}>
        {tiles.map((x) => (
          <View key={x.label} style={styles.statTile}>
            <Text style={styles.statIcon}>{x.icon}</Text>
            <Text style={styles.statLabel}>{x.label}</Text>
            <Text style={styles.statName} numberOfLines={2}>
              {joinNames(x.t!.names)}
            </Text>
            <Text style={styles.statValue}>{x.unit(x.t!.value)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

export function SummaryScreen() {
  const { state, dispatch } = useGame();
  const match = state.finished;
  if (!match) return <Screen>{null}</Screen>;
  return (
    <SummaryView
      match={match}
      footer={
        <View style={{ gap: 6 }}>
          <Button label="📜 Ver histórico de sempre" variant="ghost" compact onPress={() => dispatch({ type: 'OPEN_AUX', screen: 'history' })} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button label="Menu" variant="secondary" style={{ flex: 1 }} onPress={() => dispatch({ type: 'NAVIGATE', screen: 'home' })} />
            <Button label="Jogar outra vez" style={{ flex: 1.6 }} onPress={() => dispatch({ type: 'NAVIGATE', screen: 'order' })} />
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    paddingVertical: 22,
    marginTop: 8,
    borderRadius: radius.lg,
    backgroundColor: '#2A2410',
    borderWidth: 1.5,
    borderColor: colors.gold,
    gap: 4,
  },
  heroIcon: { fontSize: 46 },
  heroTitle: {
    color: colors.text,
    fontFamily: fonts.brand,
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  heroSub: { color: colors.goldBright, fontSize: 16, fontWeight: '700' },
  heroMeta: { color: colors.textMuted, fontSize: 13 },
  drinkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordeauxBright,
    backgroundColor: '#2A0F15',
  },
  drinkIcon: { fontSize: 26 },
  drinkText: { color: colors.text, fontSize: 15, flex: 1, lineHeight: 21 },
  drinkName: { color: colors.goldBright, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statTile: {
    flexGrow: 1,
    flexBasis: '46%',
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.felt,
    borderWidth: 1,
    borderColor: colors.feltLine,
    gap: 2,
  },
  statIcon: { fontSize: 24 },
  statLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  statValue: { color: colors.goldBright, fontSize: 13, fontWeight: '600' },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  head: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  num: { width: 44, textAlign: 'center' },
  cell: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    fontFamily: fonts.brand,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
});
