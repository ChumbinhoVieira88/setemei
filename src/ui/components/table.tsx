import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { formatHalves, handHalves } from '../../game/scoring';
import { isOut, scoreToBeat } from '../../game/engine';
import type { Card, Match, Player, PlayerStatus, Round } from '../../game/types';
import { softChallenges, statusLabel, statusShort } from '../../i18n/pt';
import type { Settings } from '../../state/GameContext';
import { playSfx } from '../sfx';
import { Button } from './Button';
import { Avatar } from './common';
import { PlayingCard } from './PlayingCard';
import { colors, fonts, playerColors, radius } from '../theme';

/** Tempo mínimo entre pedidos de carta: impede tirar duas cartas por toque acidental. */
export const DRAW_COOLDOWN_MS = 380;

export function vibrate(settings: Settings, kind: 'tap' | 'bust' | 'max') {
  playSfx(kind === 'tap' ? 'card' : kind, settings.sounds);
  if (!settings.haptics || Platform.OS === 'web') return;
  if (kind === 'tap') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else if (kind === 'bust') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}


/** Fica `true` só ao fim de `ms`: protege botões que surgem debaixo do dedo. */
export function useArmed(ms: number): boolean {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return armed;
}

/**
 * A "mesa": pano verde onde ficam as cartas do jogador ativo.
 * As cartas abrem-se ligeiramente em leque, como numa mão real.
 */
export function Hand({
  cards,
  lastDrawn,
  top,
  deckCount,
}: {
  cards: Card[];
  lastDrawn: string | null;
  top?: React.ReactNode;
  deckCount?: number;
}) {
  const { width, height } = useWindowDimensions();
  const maxCard = height < 700 ? 78 : height < 820 ? 104 : 118;
  const avail = Math.min(width, 560) - 32 - 44;
  const n = Math.max(cards.length, 1);
  // Cartas grandes enquanto cabem; depois encolhem e sobrepõem-se.
  const cardW = Math.max(56, Math.min(maxCard, (avail + (n - 1) * 18) / n));
  const overlap = n * cardW > avail ? Math.min(cardW * 0.5, (n * cardW - avail) / (n - 1)) : 0;

  return (
    <View style={styles.felt}>
      <View pointerEvents="none" style={styles.feltLine} />
      <View style={styles.feltTop}>
        <View style={{ flexShrink: 1 }}>{top}</View>
        {deckCount !== undefined && (
          <View style={styles.deck} accessibilityLabel={`${deckCount} cartas no baralho`}>
            <View style={styles.deckStack}>
              <View style={[styles.deckCard, { top: 3, left: 3 }]} />
              <View style={[styles.deckCard, { top: 1.5, left: 1.5 }]} />
              <View style={styles.deckCard}>
                <Text style={styles.deckMark}>7½</Text>
              </View>
            </View>
            <Text style={styles.deckText}>{deckCount}</Text>
          </View>
        )}
      </View>
      <View style={styles.feltCards}>
        {cards.length === 0 ? (
          <View style={[styles.emptySlot, { width: cardW, height: cardW * 1.42 }]}>
            <Text style={styles.emptyText}>Pede a primeira carta</Text>
          </View>
        ) : (
          <View style={styles.handRow}>
            {cards.map((card, i) => {
              const offset = i - (n - 1) / 2;
              return (
                <View
                  key={card.id}
                  style={{
                    marginLeft: i === 0 ? 0 : 8 - overlap,
                    transform: [{ rotate: `${offset * 4}deg` }, { translateY: Math.abs(offset) * 4 }],
                  }}
                >
                  <PlayingCard card={card} width={cardW} reveal={card.id === lastDrawn} />
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

/** Chip no topo da mesa: a pontuação que o jogador atual tem de bater. */
export function ToBeat({ round, players }: { round: Round; players: Map<string, Player> }) {
  const best = scoreToBeat(round);
  const anyPlayed = round.currentIndex > 0;
  if (!anyPlayed) return <Text style={styles.beatChip}>Primeiro a jogar</Text>;
  if (!best) return <Text style={styles.beatChip}>Ninguém se safou até agora</Text>;
  const names = best.playerIds.map((id) => players.get(id)?.name ?? '?');
  return (
    <Text style={styles.beatChip} numberOfLines={1}>
      A bater: <Text style={styles.beatNum}>{formatHalves(best.halves)}</Text> · {names.join(', ')}
    </Text>
  );
}

export function StatusPill({ status }: { status: PlayerStatus }) {
  const bg =
    status === 'bust' ? colors.bordeaux : status === 'max' ? colors.gold : status === 'playing' ? colors.feltLight : colors.feltLine;
  const fg = status === 'max' ? '#1C1406' : colors.text;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]}>{statusLabel[status]}</Text>
    </View>
  );
}

export function PlayersStrip({ match, offline, meId }: { match: Match; offline?: Set<string>; meId?: string | null }) {
  const { round } = match;
  const byId = new Map(match.players.map((p) => [p.id, p]));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.strip}>
      {round.order.map((id, i) => {
        const p = byId.get(id)!;
        const st = round.status[id];
        const active = i === round.currentIndex;
        const done = st === 'stood' || st === 'max' || st === 'bust';
        const out = isOut(st);
        return (
          <View
            key={id}
            style={[styles.chip, active && { borderColor: playerColors[p.colorIndex % playerColors.length], backgroundColor: colors.feltLight }]}
            accessibilityLabel={`${p.name}: ${statusLabel[st]}${done ? `, ${formatHalves(handHalves(round.hands[id]))}` : ''}`}
          >
            <Avatar player={p} size={28} dim={out} />
            <View>
              <Text style={styles.chipName} numberOfLines={1}>
                {p.name}
                {meId === id ? ' (tu)' : ''}
              </Text>
              <Text style={[styles.chipStatus, out && { color: colors.bordeauxBright }, st === 'max' && { color: colors.goldBright }]}>
                {offline?.has(id) ? '⚠︎ sem ligação' : done ? `${formatHalves(handHalves(round.hands[id]))} · ${statusShort[st]}` : statusShort[st]}
              </Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------

export function Outcome({
  status,
  halves,
  settings,
  nextPlayer,
  autoWin = false,
  onContinue,
}: {
  autoWin?: boolean;
  status: PlayerStatus;
  halves: number;
  settings: Settings;
  nextPlayer?: Player;
  onContinue: () => void;
}) {
  const [showPenalty, setShowPenalty] = useState(true);
  // O botão aparece no sítio onde estava "Pedir carta": sem esta pausa, um duplo
  // toque rebentava o jogador e passava logo a vez sem ele ver o resultado.
  const armed = useArmed(650);
  const appear = useRef(new Animated.Value(0)).current;
  const challenge = useMemo(() => softChallenges[Math.floor(Math.random() * softChallenges.length)], []);

  useEffect(() => {
    // Pequeno atraso para a carta acabar de virar antes do veredicto.
    Animated.timing(appear, { toValue: 1, duration: 240, delay: 380, useNativeDriver: true }).start();
  }, [appear]);

  const bust = status === 'bust';
  const title = bust
    ? `Rebentaste com ${formatHalves(halves)}!`
    : status === 'max'
      ? '7,5! Pontuação máxima'
      : autoWin
        ? `Ganhaste com ${formatHalves(halves)}!`
        : `Ficas com ${formatHalves(halves)}`;
  const sub = bust
    ? 'Passaste os 7,5 — estás fora desta ronda.'
    : status === 'max'
      ? 'Perfeito. Agora é esperar pelos outros.'
      : autoWin
        ? 'Já passaste toda a gente: paraste sozinho para não arriscar.'
        : 'O baralho acabou.';
  const translateY = appear.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

  return (
    <Animated.View style={{ opacity: appear, transform: [{ translateY }], gap: 10 }}>
      <View style={[styles.outcome, { borderColor: bust ? colors.bordeauxBright : colors.gold, backgroundColor: bust ? '#2A0F15' : '#2A2410' }]}>
        <Text style={[styles.outcomeTitle, { color: bust ? colors.bordeauxBright : colors.goldBright }]}>{title}</Text>
        <Text style={styles.outcomeSub}>{sub}</Text>
        {bust && settings.penaltyEnabled && showPenalty && (
          <View style={styles.penalty}>
            <Text style={styles.penaltyTitle}>Passaste os 7,5 — penalização da ronda!</Text>
            <Text style={styles.penaltyText}>
              {settings.penaltyStyle === 'drink'
                ? 'Um gole da tua bebida — com ou sem álcool, tu escolhes. Água conta.'
                : challenge}
            </Text>
            <Pressable onPress={() => setShowPenalty(false)} hitSlop={8} accessibilityRole="button">
              <Text style={styles.penaltySkip}>Ignorar penalização</Text>
            </Pressable>
          </View>
        )}
      </View>
      <Button label={nextPlayer ? `Passar a vez a ${nextPlayer.name}` : 'Ver resultados'} onPress={onContinue} disabled={!armed} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, paddingBottom: 4 },
  headerLink: { color: colors.goldBright, fontSize: 15, fontWeight: '600' },
  roundTitle: { color: colors.text, fontFamily: fonts.brand, fontSize: 19, fontWeight: '700' },
  strip: { gap: 8, paddingVertical: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.feltLine,
    backgroundColor: colors.felt,
    maxWidth: 170,
  },
  chipName: { color: colors.text, fontSize: 13, fontWeight: '700', maxWidth: 110 },
  chipStatus: { color: colors.textMuted, fontSize: 11 },
  turn: { alignItems: 'center', marginTop: 8, gap: 4 },
  turnWho: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '100%' },
  turnName: { color: colors.text, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  pill: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill },
  pillText: { fontSize: 12, fontWeight: '700' },
  felt: {
    flex: 1,
    minHeight: 150,
    marginTop: 12,
    marginBottom: 6,
    borderRadius: 28,
    backgroundColor: '#0F3323',
    borderWidth: 2,
    borderColor: 'rgba(217, 180, 90, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  feltLine: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    bottom: 8,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(217, 180, 90, 0.12)',
  },
  beatChip: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  beatNum: { color: colors.goldBright, fontWeight: '800' },
  feltTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, alignSelf: 'stretch', minHeight: 30 },
  feltCards: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  handRow: { flexDirection: 'row', alignItems: 'flex-start' },
  deck: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  deckStack: { width: 26, height: 36 },
  deckCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 22,
    height: 31,
    borderRadius: 3,
    backgroundColor: colors.bordeaux,
    borderWidth: 1,
    borderColor: colors.goldDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckMark: { color: colors.goldBright, fontSize: 7, fontWeight: '800' },
  deckText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  emptySlot: {
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.goldDim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  emptyText: { color: colors.textMuted, textAlign: 'center', fontSize: 13 },
  deckInfo: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginBottom: 4 },
  actions: { flexDirection: 'row', gap: 12 },
  risk: { color: colors.textMuted, textAlign: 'center', fontSize: 14 },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingBottom: 40 },
  prevLine: { color: colors.textMuted, fontSize: 15, marginBottom: 18, fontStyle: 'italic' },
  handoffLabel: { color: colors.textMuted, fontSize: 14, letterSpacing: 2, textTransform: 'uppercase' },
  handoffRing: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.felt,
  },
  handoffName: { fontFamily: fonts.brand, fontSize: 40, fontWeight: '700', maxWidth: '90%' },
  toBeat: { color: colors.text, fontSize: 15, textAlign: 'center' },
  lastBadge: {
    color: '#1C1406',
    backgroundColor: colors.gold,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    fontSize: 12,
    fontWeight: '800',
    overflow: 'hidden',
    textTransform: 'uppercase',
  },
  tapHint: { color: colors.goldBright, fontSize: 15, marginTop: 28, fontWeight: '600' },
  outcome: { borderWidth: 1.5, borderRadius: radius.lg, padding: 16, gap: 4 },
  outcomeTitle: { fontFamily: fonts.brand, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  outcomeSub: { color: colors.text, fontSize: 15, textAlign: 'center' },
  penalty: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', gap: 4, alignItems: 'center' },
  penaltyTitle: { color: colors.goldBright, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  penaltyText: { color: colors.text, fontSize: 15, textAlign: 'center' },
  penaltySkip: { color: colors.textMuted, fontSize: 13, textDecorationLine: 'underline', marginTop: 4 },
});
