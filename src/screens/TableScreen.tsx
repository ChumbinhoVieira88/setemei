import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { canDraw, canStand, currentPlayerId, minToStand, isRoundOver, nextIsWalkover } from '../game/engine';
import { bustProbability, formatHalves, handHalves, perfectProbability } from '../game/scoring';
import type { Match, Player } from '../game/types';
import { formatPercent } from '../i18n/pt';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Confetti } from '../ui/components/Confetti';
import { playSfx } from '../ui/sfx';
import { Avatar, ConfirmDialog, Screen } from '../ui/components/common';
import { ScoreMeter } from '../ui/components/ScoreMeter';
import { DRAW_COOLDOWN_MS, Hand, ToBeat, Outcome, PlayersStrip, StatusPill, useArmed, vibrate } from '../ui/components/table';
import { colors, fonts, playerColors, radius } from '../ui/theme';

export function TableScreen() {
  const { state, dispatch } = useGame();
  const match = state.match;
  const [confirm, setConfirm] = useState<null | 'menu' | 'restart'>(null);
  const [startedKey, setStartedKey] = useState<string | null>(null);
  const [lastDrawn, setLastDrawn] = useState<string | null>(null);
  const busy = useRef(false);

  const roundOver = match ? isRoundOver(match.round) : false;
  useEffect(() => {
    if (roundOver) dispatch({ type: 'SHOW_RESULTS' });
  }, [roundOver, dispatch]);

  const onDraw = useCallback(() => {
    if (busy.current || !match || !canDraw(match.round)) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), DRAW_COOLDOWN_MS);
    const id = currentPlayerId(match.round)!;
    const top = match.round.deck[match.round.deck.length - 1];
    const after = handHalves(match.round.hands[id]) + top.halves;
    setLastDrawn(top.id);
    vibrate(state.settings, after > 15 ? 'bust' : after === 15 ? 'max' : 'tap');
    dispatch({ type: 'DRAW' });
  }, [match, dispatch, state.settings]);

  if (!match || roundOver) return <Screen scroll={false}>{null}</Screen>;

  const { round } = match;
  const players = new Map(match.players.map((p) => [p.id, p]));
  const currentId = currentPlayerId(round)!;
  const player = players.get(currentId)!;
  const hand = round.hands[currentId];
  const halves = handHalves(hand);
  const status = round.status[currentId];
  const turnKey = `${match.id}:${round.number}.${round.tiebreak ?? 0}:${round.currentIndex}`;
  const nextId = round.order[round.currentIndex + 1];
  // No desempate, se só sobra um e os outros rebentaram, ele ganha logo: o botão leva aos resultados.
  const nextPlayer = nextId && !nextIsWalkover(round) ? players.get(nextId) : undefined;

  const dialogs = (
    <>
      <ConfirmDialog
        visible={confirm === 'menu'}
        title="Voltar ao menu?"
        message="A partida fica guardada e podes continuá-la depois."
        confirmLabel="Ir para o menu"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          dispatch({ type: 'NAVIGATE', screen: 'home' });
        }}
      />
      <ConfirmDialog
        visible={confirm === 'restart'}
        title={round.tiebreak ? 'Reiniciar o desempate?' : `Reiniciar a ronda ${round.number}?`}
        message="Todas as cartas desta ronda voltam ao baralho, que é baralhado de novo. A ordem mantém-se."
        confirmLabel="Reiniciar"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          setStartedKey(null);
          dispatch({ type: 'RESTART_ROUND' });
        }}
      />
    </>
  );

  const header = (
    <View style={styles.headerRow}>
      <Pressable onPress={() => setConfirm('menu')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Voltar ao menu">
        <Text style={styles.headerLink}>‹ Menu</Text>
      </Pressable>
      <Text style={styles.roundTitle}>
        {round.tiebreak ? `Desempate${round.tiebreak > 1 ? ` ${round.tiebreak}` : ''}` : `Ronda ${round.number}`}
        {round.death ? <Text style={styles.doubleTag}> · ☠️ Morte</Text> : null}
        {round.double ? <Text style={styles.doubleTag}> · 🥃🥃 Dupla</Text> : null}
      </Text>
      <Pressable onPress={() => setConfirm('restart')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Reiniciar ronda">
        <Text style={styles.headerLink}>↻ Reiniciar</Text>
      </Pressable>
    </View>
  );

  // --- Passagem do telemóvel ------------------------------------------------
  if (startedKey !== turnKey && status === 'playing' && hand.length === 0) {
    return (
      <Screen scroll={false}>
        {header}
        <Handoff match={match} player={player} sounds={state.settings.sounds} onStart={() => {
            setStartedKey(turnKey);
            onDraw();
          }} />
        {dialogs}
      </Screen>
    );
  }

  const turnClosed = status !== 'playing';
  const risk = bustProbability(halves, round.deck);
  const perfect = perfectProbability(halves, round.deck);

  return (
    <Screen
      scroll={false}
      overlay={status === 'max' && state.settings.sounds ? <Confetti key={turnKey} count={36} /> : null}
      footer={
        turnClosed ? (
          <Outcome
            key={turnKey}
            status={status}
            halves={halves}
            settings={state.settings}
            nextPlayer={nextPlayer}
            autoWin={status === 'stood' && round.deck.length > 0}
            onContinue={() => dispatch({ type: 'ADVANCE' })}
          />
        ) : (
          <>
            {hand.length > 0 && !canStand(round) && (
              <Text style={styles.mustDraw}>
                Tens de chegar a <Text style={{ color: colors.goldBright, fontWeight: '800' }}>{formatHalves(minToStand(round)!)}</Text> para poder parar.
              </Text>
            )}
            {state.settings.showRisk && hand.length > 0 && (
              <Text style={styles.risk}>
                Risco de rebentar{' '}
                <Text style={{ color: risk >= 0.6 ? colors.bordeauxBright : risk >= 0.3 ? colors.gold : colors.success, fontWeight: '800' }}>
                  {formatPercent(risk)}
                </Text>
                {perfect > 0 ? `  ·  7,5 à vista ${formatPercent(perfect)}` : ''}
              </Text>
            )}
            <View style={styles.actions}>
              <Button
                label="Parar"
                variant="secondary"
                style={{ flex: 1 }}
                disabled={!canStand(round)}
                hint={hand.length === 0 ? 'Pede pelo menos uma carta primeiro' : undefined}
                onPress={() => {
                  vibrate(state.settings, 'tap');
                  dispatch({ type: 'STAND' });
                }}
              />
              <Button label="Pedir carta" style={{ flex: 1.4 }} onPress={onDraw} disabled={!canDraw(round)} />
            </View>
          </>
        )
      }
    >
      {header}
      <PlayersStrip match={match} />

      <View style={styles.turn}>
        <View style={styles.turnWho}>
          <Avatar player={player} size={34} />
          <Text style={styles.turnName} numberOfLines={1}>
            {player.name}
          </Text>
          <StatusPill status={status} />
        </View>
        <ScoreMeter halves={halves} />
      </View>

      <Hand cards={hand} lastDrawn={lastDrawn} deckCount={round.deck.length} top={<ToBeat round={round} players={players} />} />
      {dialogs}
    </Screen>
  );
}

// ---------------------------------------------------------------------------

function Handoff({ match, player, sounds, onStart }: { match: Match; player: Player; sounds: boolean; onStart: () => void }) {
  const { round } = match;
  const fade = useRef(new Animated.Value(0)).current;
  const armed = useArmed(450);
  // As rondas especiais são anunciadas a abrir, no ecrã do primeiro jogador.
  const first = match.round.currentIndex === 0;
  const announceDouble = !!match.round.double && first;
  const announceDeath = !!match.round.death && first;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    if (announceDouble) playSfx('double', sounds);
    if (announceDeath) playSfx('bust', sounds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fade]);

  const byId = new Map(match.players.map((p) => [p.id, p]));
  const prevId = round.order[round.currentIndex - 1];
  const prev = prevId ? byId.get(prevId) : undefined;
  const prevHalves = prevId ? handHalves(round.hands[prevId]) : 0;
  const prevStatus = prevId ? round.status[prevId] : undefined;

  // Melhor pontuação válida até agora: é informação pública na mesa.
  let best = -1;
  let bestNames: string[] = [];
  round.order.slice(0, round.currentIndex).forEach((id) => {
    if (round.status[id] === 'bust') return;
    const h = handHalves(round.hands[id]);
    if (h > best) {
      best = h;
      bestNames = [byId.get(id)!.name];
    } else if (h === best) bestNames.push(byId.get(id)!.name);
  });

  const isLast = round.currentIndex === round.order.length - 1;
  const color = playerColors[player.colorIndex % playerColors.length];

  return (
    <Pressable style={{ flex: 1 }} onPress={() => armed && onStart()} accessibilityRole="button" accessibilityLabel={`Começar o turno de ${player.name}`}>
      <Animated.View style={[styles.handoff, { opacity: fade }]}>
        {prev && prevStatus && (
          <Text style={styles.prevLine}>
            {prev.name}{' '}
            {prevStatus === 'bust'
              ? `rebentou com ${formatHalves(prevHalves)}`
              : prevStatus === 'max'
                ? 'fez 7,5!'
                : `parou com ${formatHalves(prevHalves)}`}
          </Text>
        )}
        {announceDeath && (
          <View style={[styles.doubleCard, styles.deathCard]}>
            <Text style={styles.doubleTitle}>☠️ Ronda da morte!</Text>
            <Text style={styles.doubleSub}>Quem perder bebe o shot mais forte da mesa.</Text>
          </View>
        )}
        {announceDouble && (
          <View style={styles.doubleCard}>
            <Text style={styles.doubleTitle}>🥃🥃 Ronda dupla!</Text>
            <Text style={styles.doubleSub}>Quem perder esta ronda bebe 2 shots.</Text>
          </View>
        )}
        <Text style={styles.handoffLabel}>Vez de</Text>
        <View style={[styles.handoffRing, { borderColor: color }]}>
          <Text style={{ fontSize: 64 }}>{player.avatar}</Text>
        </View>
        <Text style={[styles.handoffName, { color }]} numberOfLines={1} adjustsFontSizeToFit>
          {player.name}
        </Text>
        {best >= 0 ? (
          <Text style={styles.toBeat}>
            Pontuação a bater: <Text style={{ color: colors.goldBright, fontWeight: '800' }}>{formatHalves(best)}</Text> ({bestNames.join(', ')})
          </Text>
        ) : round.currentIndex > 0 ? (
          <Text style={styles.toBeat}>Ainda ninguém tem pontuação válida.</Text>
        ) : (
          <Text style={styles.toBeat}>És o primeiro a jogar.</Text>
        )}
        {isLast && <Text style={styles.lastBadge}>Último a jogar</Text>}
        <Text style={styles.tapHint}>Passa o telemóvel e toca para começar</Text>
      </Animated.View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  mustDraw: { color: colors.text, textAlign: 'center', fontSize: 14 },
  doubleTag: { color: colors.bordeauxBright, fontSize: 15 },
  doubleCard: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    marginBottom: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.bordeauxBright,
    backgroundColor: '#2A0F15',
    gap: 2,
  },
  deathCard: { backgroundColor: '#000', borderColor: colors.red },
  doubleTitle: { color: colors.text, fontFamily: fonts.brand, fontSize: 26, fontWeight: '800' },
  doubleSub: { color: colors.textMuted, fontSize: 14 },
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
  hand: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 170 },
  emptySlot: {
    width: 104,
    height: 148,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.goldDim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  emptyText: { color: colors.textMuted, textAlign: 'center', fontSize: 13 },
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
