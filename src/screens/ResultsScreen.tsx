import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { currentResult, hasLeft, isOut, upcomingOrder } from '../game/engine';
import { formatHalves } from '../game/scoring';
import type { Match, Player, RankingEntry } from '../game/types';
import { joinNames } from '../i18n/pt';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, ConfirmDialog, Screen, SectionTitle } from '../ui/components/common';
import { Confetti } from '../ui/components/Confetti';
import { playSfx } from '../ui/sfx';
import { Scoreboard } from './SummaryScreen';
import { PlayingCard } from '../ui/components/PlayingCard';
import { colors, fonts, radius } from '../ui/theme';

export function ResultsScreen() {
  const { state, dispatch } = useGame();
  const [confirmEnd, setConfirmEnd] = useState(false);
  if (!state.match) return <Screen>{null}</Screen>;
  return (
    <>
      <ResultsView
        match={state.match}
        onBack={() => dispatch({ type: 'NAVIGATE', screen: 'home' })}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button label="Terminar" variant="secondary" style={{ flex: 1 }} onPress={() => setConfirmEnd(true)} />
            {state.match.pendingTie ? (
              <Button label="Jogar desempate" style={{ flex: 1.6 }} onPress={() => dispatch({ type: 'START_TIEBREAK' })} />
            ) : (
              <Button label="Nova ronda" style={{ flex: 1.6 }} onPress={() => dispatch({ type: 'NEXT_ROUND' })} />
            )}
          </View>
        }
      />
      <ConfirmDialog
        visible={confirmEnd}
        title="Terminar a partida?"
        message="Vais ver o resumo final com as vitórias e os shots de cada um."
        confirmLabel="Terminar"
        danger
        onCancel={() => setConfirmEnd(false)}
        onConfirm={() => {
          setConfirmEnd(false);
          dispatch({ type: 'FINISH_MATCH' });
        }}
      />
    </>
  );
}

/** Resultados de uma ronda. Partilhado entre o modo local e as salas online. */
export function ResultsView({
  match,
  footer,
  onBack,
  backLabel = 'Menu',
  banner,
  lineup,
  overlay,
}: {
  match: Match;
  footer: React.ReactNode;
  onBack: () => void;
  backLabel?: string;
  banner?: React.ReactNode;
  /** Salas online: quem joga a próxima ronda (há quem chegue, pause ou desista). */
  lineup?: Player[];
  overlay?: React.ReactNode;
}) {
  const { state } = useGame();
  const result = currentResult(match);
  const celebrate = !!result && !match.pendingTie && result.winners.length > 0;
  const resultKey = result ? `${result.number}.${result.tiebreaks?.length ?? 0}` : '';
  useEffect(() => {
    if (celebrate) playSfx('win', state.settings.sounds);
    // Só uma vez por resultado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate, resultKey]);
  if (!result) return <Screen>{null}</Screen>;

  const tie = match.pendingTie ?? null;
  const level = result.tiebreak ?? 0;
  const byId = new Map([...match.players, ...(lineup ?? [])].map((p) => [p.id, p]));
  const winners = result.winners.map((id) => byId.get(id)!);
  const valid = result.ranking.filter((e) => !isOut(e.status));
  const busted = result.ranking.filter((e) => e.status === 'bust');
  const gone = result.ranking.filter((e) => hasLeft(e.status));
  const upcoming = upcomingOrder(match, result, lineup?.map((p) => p.id));
  const tiebreaks = result.tiebreaks ?? [];
  // Pontuação do vencedor: no último desempate, se houve.
  const decisive = tiebreaks.length > 0 ? tiebreaks[tiebreaks.length - 1] : result;
  const bestHalves = decisive.ranking.find((e) => !isOut(e.status))?.halves;
  const title = tie
    ? level === 0
      ? `Ronda ${result.number} · empate`
      : `Desempate ${level}`
    : `Fim da ronda ${result.number}`;

  return (
    <Screen
      title={title}
      onBack={onBack}
      backLabel={backLabel}
      footer={footer}
      overlay={
        <>
          {celebrate && state.settings.sounds ? <Confetti key={resultKey} /> : null}
          {overlay}
        </>
      }
    >
      {banner}
      {result.death && (
        <View style={[styles.doubleBanner, styles.deathBanner]}>
          <Text style={styles.doubleText}>☠️ Ronda da morte: quem perdeu bebe o shot mais forte da mesa</Text>
        </View>
      )}
      {result.double && (
        <View style={styles.doubleBanner}>
          <Text style={styles.doubleText}>🥃🥃 Ronda dupla: quem perdeu bebe 2 shots</Text>
        </View>
      )}
      {result.water && (
        <View style={[styles.doubleBanner, styles.waterBanner]}>
          <Text style={styles.doubleText}>💧 Ronda da água: quem perdeu bebe água</Text>
        </View>
      )}
      {tie ? (
        <TieHero contenders={tie.contenders.map((id) => byId.get(id)!)} halves={valid[0]?.halves} allBust={result.winners.length === 0} />
      ) : (
        <Hero
          winners={winners}
          halves={bestHalves}
          byTiebreak={tiebreaks.length > 0}
          walkover={decisive.ranking.some((e) => result.winners.includes(e.playerId) && e.cards.length === 0)}
        />
      )}

      {valid.length > 0 && <SectionTitle>Classificação</SectionTitle>}
      {valid.map((e, i) => (
        <Row
          key={e.playerId}
          entry={e}
          player={byId.get(e.playerId)!}
          position={i + 1}
          winner={tie ? tie.contenders.includes(e.playerId) : result.winners.includes(e.playerId)}
          index={i}
        />
      ))}

      {busted.length > 0 && <SectionTitle>Eliminados (passaram os 7,5)</SectionTitle>}
      {busted.map((e, i) => (
        <Row key={e.playerId} entry={e} player={byId.get(e.playerId)!} index={valid.length + i} />
      ))}

      {gone.length > 0 && <SectionTitle>Ficaram pelo caminho</SectionTitle>}
      {gone.map((e, i) => (
        <Row key={e.playerId} entry={e} player={byId.get(e.playerId)!} index={valid.length + busted.length + i} />
      ))}

      {tiebreaks.length > 0 && (
        <>
          <SectionTitle>Desempate{tiebreaks.length > 1 ? 's' : ''}</SectionTitle>
          {tiebreaks.map((tb) => (
            <View key={tb.tiebreak} style={styles.tbRow}>
              <Text style={styles.tbLabel}>{tb.tiebreak}.º</Text>
              <Text style={styles.tbText}>
                {tb.ranking
                  .map((e) => `${byId.get(e.playerId)!.name} ${e.status === 'quit' ? 'desistiu' : e.status === 'away' ? 'deixou acabar o tempo' : e.status === 'bust' ? `rebentou (${formatHalves(e.halves)})` : formatHalves(e.halves)}`)
                  .join('  ·  ')}
              </Text>
            </View>
          ))}
        </>
      )}

      {!tie && (
        <>
          <SectionTitle>Ordem da ronda {result.number + 1}</SectionTitle>
          <View style={styles.orderRow}>
            {upcoming.map((id, i) => {
              const p = byId.get(id)!;
              const last = i === upcoming.length - 1;
              return (
                <View key={id} style={[styles.orderChip, last && styles.orderChipLast]}>
                  <Text style={styles.orderPos}>{i + 1}</Text>
                  <Text style={styles.orderName} numberOfLines={1}>
                    {p.avatar} {p.name}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.orderNote}>
            {result.winners.length === 0
              ? 'Sem vencedor: começa a mesma pessoa.'
              : `${joinNames(winners.map((w) => w.name))} ${winners.length > 1 ? 'jogam' : 'joga'} em último na próxima ronda. Começa quem vem a seguir na roda.`}
          </Text>

          <SectionTitle>Placar · {match.history.length} ronda{match.history.length === 1 ? '' : 's'}</SectionTitle>
          <Scoreboard match={match} />

        </>
      )}
    </Screen>
  );
}

function TieHero({ contenders, halves, allBust }: { contenders: Player[]; halves?: number; allBust: boolean }) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, [scale]);
  return (
    <Animated.View style={[styles.hero, styles.heroTie, { transform: [{ scale }] }]}>
      <Text style={styles.heroIcon}>⚔️</Text>
      <Text style={styles.heroTitle}>{allBust ? 'Todos rebentaram!' : 'Empate!'}</Text>
      <Text style={styles.heroSub}>
        {allBust ? 'O desempate repete-se entre ' : `${halves !== undefined ? `Com ${formatHalves(halves)} pontos, ` : ''}vão a desempate: `}
        <Text style={styles.heroNames}>{joinNames(contenders.map((p) => p.name))}</Text>
      </Text>
      <Text style={styles.heroHint}>Mesmas regras, baralho novo, só jogam eles.</Text>
    </Animated.View>
  );
}

function Hero({
  winners,
  halves,
  byTiebreak = false,
  walkover = false,
}: {
  winners: Player[];
  halves?: number;
  byTiebreak?: boolean;
  walkover?: boolean;
}) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, [scale]);

  if (winners.length === 0) {
    return (
      <Animated.View style={[styles.hero, styles.heroNone, { transform: [{ scale }] }]}>
        <Text style={styles.heroIcon}>💥</Text>
        <Text style={styles.heroTitle}>Sem vencedor</Text>
        <Text style={styles.heroSub}>Todos passaram os 7,5. Ninguém ganha esta ronda.</Text>
      </Animated.View>
    );
  }
  const tie = winners.length > 1;
  return (
    <Animated.View style={[styles.hero, { transform: [{ scale }] }]}>
      <Text style={styles.heroIcon}>{tie ? '🤝' : '🏆'}</Text>
      <Text style={styles.heroTitle} numberOfLines={2}>
        {tie ? `Empate! ${joinNames(winners.map((w) => w.name))}` : `${winners[0].name} ganha${byTiebreak ? ' o desempate' : ''}!`}
      </Text>
      {walkover ? (
        <Text style={styles.heroSub}>Os outros ficaram pelo caminho: ganhou sem precisar de jogar.</Text>
      ) : (
        <Text style={styles.heroSub}>
          {tie ? 'Todos com' : 'Com'} <Text style={styles.heroScore}>{formatHalves(halves ?? 0)}</Text> pontos
        </Text>
      )}
    </Animated.View>
  );
}

function Row({ entry, player, position, winner, index }: { entry: RankingEntry; player: Player; position?: number; winner?: boolean; index: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 260, delay: 120 + index * 70, useNativeDriver: true }).start();
  }, [anim, index]);
  const bust = isOut(entry.status);
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <Animated.View style={[styles.row, winner && styles.rowWinner, bust && styles.rowBust, { opacity: anim, transform: [{ translateX }] }]}>
      <View style={styles.rowTop}>
        <Text style={[styles.pos, bust && { color: colors.bordeauxBright }]}>{bust ? '✕' : position}</Text>
        <Avatar player={player} size={34} dim={bust} />
        <Text style={styles.name} numberOfLines={1}>
          {player.name}
          {winner ? '  👑' : ''}
        </Text>
        <Text style={[styles.score, bust && styles.scoreBust, entry.status === 'max' && { color: colors.goldBright }]}>
          {entry.status === 'quit' ? '🏳️' : entry.status === 'away' ? '⏰' : formatHalves(entry.halves)}
        </Text>
      </View>
      <View style={styles.miniCards}>
        {entry.cards.map((c) => (
          <PlayingCard key={c.id} card={c} width={34} />
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  doubleBanner: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: '#2A0F15',
    borderWidth: 1,
    borderColor: colors.bordeauxBright,
    alignItems: 'center',
  },
  deathBanner: { backgroundColor: '#000', borderColor: colors.red },
  waterBanner: { backgroundColor: '#0E2433', borderColor: '#4FB3E8' },
  doubleText: { textAlign: 'center', color: colors.text, fontSize: 14, fontWeight: '700' },
  hero: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 16,
    marginTop: 8,
    borderRadius: radius.lg,
    backgroundColor: '#2A2410',
    borderWidth: 1.5,
    borderColor: colors.gold,
    gap: 4,
  },
  heroTie: { backgroundColor: '#1D2430', borderColor: '#7FA7D9' },
  heroNames: { color: colors.goldBright, fontWeight: '800' },
  heroHint: { color: colors.textMuted, fontSize: 13, marginTop: 6, textAlign: 'center' },
  tbRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  tbLabel: { color: colors.gold, fontWeight: '800', width: 28 },
  tbText: { color: colors.text, flex: 1, fontSize: 14, lineHeight: 20 },
  heroNone: { backgroundColor: '#2A0F15', borderColor: colors.bordeauxBright },
  heroIcon: { fontSize: 44 },
  heroTitle: { color: colors.text, fontFamily: fonts.brand, fontSize: 28, fontWeight: '800', textAlign: 'center' },
  heroSub: { color: colors.textMuted, fontSize: 16, textAlign: 'center' },
  heroScore: { color: colors.goldBright, fontWeight: '800', fontSize: 18 },
  row: {
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.feltLine,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  rowWinner: { borderColor: colors.gold, backgroundColor: '#1D2E17' },
  rowBust: { opacity: 0.85, borderColor: '#4A1C26' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pos: { width: 20, textAlign: 'center', color: colors.gold, fontFamily: fonts.brand, fontSize: 18, fontWeight: '800' },
  name: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '600' },
  score: { color: colors.text, fontFamily: fonts.brand, fontSize: 26, fontWeight: '800' },
  scoreBust: { color: colors.bordeauxBright, textDecorationLine: 'line-through' },
  miniCards: { flexDirection: 'row', gap: 4, paddingLeft: 30, flexWrap: 'wrap' },
  orderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  orderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.felt,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  orderChipLast: { borderColor: colors.gold },
  orderPos: { color: colors.gold, fontWeight: '800' },
  orderName: { color: colors.text, fontSize: 14, maxWidth: 140 },
  orderNote: { color: colors.textMuted, fontSize: 14, marginTop: 10 },
  lbRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  lbName: { color: colors.text, width: 90, fontSize: 14 },
  lbBarTrack: { flex: 1, height: 8, backgroundColor: colors.feltLight, borderRadius: 4, overflow: 'hidden' },
  lbBar: { height: '100%', backgroundColor: colors.gold, borderRadius: 4 },
  lbWins: { color: colors.goldBright, width: 24, textAlign: 'right', fontWeight: '800' },
});
