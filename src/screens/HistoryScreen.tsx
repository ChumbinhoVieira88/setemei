import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { allTimeRanking, type ArchivedMatch } from '../game/history';
import { joinNames } from '../i18n/pt';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, ConfirmDialog, Screen, SectionTitle } from '../ui/components/common';
import { colors, fonts, radius } from '../ui/theme';

const MEDALS = ['🥇', '🥈', '🥉'];

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString('pt-PT', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

/** Ranking de sempre e lista das noites jogadas neste telemóvel. */
export function HistoryScreen() {
  const { state, dispatch } = useGame();
  const [tab, setTab] = useState<'ranking' | 'nights'>('ranking');
  const [confirm, setConfirm] = useState<null | 'all' | ArchivedMatch>(null);
  const ranking = useMemo(() => allTimeRanking(state.archive), [state.archive]);
  const empty = state.archive.length === 0;
  const narrow = useWindowDimensions().width < 360;

  return (
    <Screen
      title="Histórico"
      onBack={() => dispatch({ type: 'CLOSE_AUX' })}
      footer={empty ? undefined : <Button label="Apagar histórico" variant="ghost" compact onPress={() => setConfirm('all')} />}
    >
      {empty ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📜</Text>
          <Text style={styles.emptyTitle}>Ainda não há noites guardadas</Text>
          <Text style={styles.emptyText}>
            Cada partida que terminares (botão Terminar) fica aqui, com o ranking de sempre: quem foi rei mais vezes, quem ganhou mais rondas e quem bebeu mais.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.segment} accessibilityRole="tablist">
            {(['ranking', 'nights'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                style={[styles.segItem, tab === t && styles.segOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
              >
                <Text style={[styles.segText, tab === t && styles.segTextOn]}>{t === 'ranking' ? '🏅 Ranking' : `📅 Noites (${state.archive.length})`}</Text>
              </Pressable>
            ))}
          </View>

          {tab === 'ranking' ? (
            <>
              <SectionTitle>De sempre</SectionTitle>
              {ranking.map((e, i) => (
                <View key={e.key} style={[styles.row, i === 0 && styles.rowFirst]}>
                  <Text style={[styles.pos, narrow && { width: 20 }]}>{MEDALS[i] ?? `${i + 1}`}</Text>
                  <Avatar
                    player={{
                      id: e.key,
                      name: e.name,
                      avatar: e.avatar,
                      colorIndex: e.colorIndex,
                    }}
                    size={38}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {e.name}
                    </Text>
                    <Text style={styles.meta}>
                      {e.nights} noite{e.nights === 1 ? '' : 's'} · {e.rounds} ronda{e.rounds === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Stat icon="👑" value={e.kings} label="Rei" narrow={narrow} />
                  <Stat icon="🏆" value={e.wins} label="Vitórias" narrow={narrow} />
                  <Stat icon="🥃" value={e.shots} label="Shots" narrow={narrow} />
                </View>
              ))}
              <Text style={styles.note}>👑 noites como rei · 🏆 rondas ganhas · 🥃 shots bebidos. Os jogadores contam pelo nome.</Text>
            </>
          ) : (
            <>
              <SectionTitle>Noites jogadas</SectionTitle>
              {state.archive.map((m) => {
                const kings = m.players.filter((p) => p.king).map((p) => p.name);
                const maxShots = Math.max(0, ...m.players.map((p) => p.shots));
                const drinkers = m.players.filter((p) => maxShots > 0 && p.shots === maxShots).map((p) => p.name);
                return (
                  <View key={m.id} style={styles.night}>
                    <View style={styles.nightHead}>
                      <Text style={styles.nightDate}>{formatDate(m.endedAt)}</Text>
                      <Pressable onPress={() => setConfirm(m)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Apagar esta noite">
                        <Text style={styles.remove}>✕</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.nightLine}>
                      👑 <Text style={styles.strong}>{kings.length ? joinNames(kings) : 'Ninguém'}</Text>
                      {'  ·  '}
                      {m.rounds} ronda{m.rounds === 1 ? '' : 's'}
                    </Text>
                    {drinkers.length > 0 && (
                      <Text style={styles.nightLine}>
                        🥃 Bebeu mais: <Text style={styles.strong}>{joinNames(drinkers)}</Text> ({maxShots})
                      </Text>
                    )}
                    <View style={styles.faces}>
                      {m.players.map((p) => (
                        <Text key={p.name} style={styles.face} numberOfLines={1}>
                          {p.avatar} {p.name} {p.wins}🏆 {p.shots}🥃
                        </Text>
                      ))}
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </>
      )}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'all' ? 'Apagar todo o histórico?' : 'Apagar esta noite?'}
        message={confirm === 'all' ? 'O ranking de sempre volta a zero. Não dá para desfazer.' : 'Sai do histórico e do ranking de sempre.'}
        confirmLabel="Apagar"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'all') dispatch({ type: 'CLEAR_ARCHIVE' });
          else if (confirm) dispatch({ type: 'DELETE_ARCHIVED', id: confirm.id });
          setConfirm(null);
        }}
      />
    </Screen>
  );
}

function Stat({ icon, value, label, narrow }: { icon: string; value: number; label: string; narrow: boolean }) {
  return (
    <View style={[styles.stat, narrow && { width: 26 }]} accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statIcon}>{icon}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.felt,
    borderRadius: radius.pill,
    padding: 4,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  segItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  segOn: { backgroundColor: colors.gold },
  segText: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  segTextOn: { color: '#1C1406' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  rowFirst: { borderColor: colors.gold, backgroundColor: '#2A2410' },
  pos: {
    width: 26,
    textAlign: 'center',
    color: colors.gold,
    fontFamily: fonts.brand,
    fontSize: 18,
    fontWeight: '700',
  },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: 12 },
  stat: { alignItems: 'center', width: 36 },
  statIcon: { fontSize: 14 },
  statValue: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    fontFamily: fonts.brand,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  night: {
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.feltLine,
    gap: 4,
  },
  nightHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nightDate: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  remove: { color: colors.textMuted, fontSize: 16 },
  nightLine: { color: colors.textMuted, fontSize: 14 },
  strong: { color: colors.text, fontWeight: '800' },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  face: {
    color: colors.text,
    fontSize: 12,
    backgroundColor: colors.bg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  empty: { alignItems: 'center', gap: 8, marginTop: 60, paddingHorizontal: 12 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: {
    color: colors.text,
    fontSize: 20,
    fontFamily: fonts.brand,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
