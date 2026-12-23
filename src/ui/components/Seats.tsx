import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { roundPlayers } from '../../game/engine';
import { joinNames } from '../../i18n/pt';
import { phraseOrder } from '../../i18n/roundPhrases';
import { useOnline } from '../../online/OnlineContext';
import { joiningOf, type PublicRoom, type RoomPlayer } from '../../online/protocol';
import { colors, fonts, radius } from '../theme';
import { Button } from './Button';
import { ConfirmDialog } from './common';

/** Tempo de cada frase a gozar com quem está em pausa. */
const TAUNT_MS = 6000;

/** Pausar, desistir ou voltar. Não aparece a quem está só como mesa. */
export function SeatControls({ room, myId }: { room: PublicRoom; myId: string | null }) {
  const { seat } = useOnline();
  const [confirmQuit, setConfirmQuit] = useState(false);
  const me = room.players.find((p) => p.id === myId);
  if (!me) return null;
  if (me.seat) {
    return <Button label={me.seat === 'pause' ? 'Voltar ao jogo' : 'Voltar, de cabeça baixa'} variant="secondary" compact onPress={() => seat('play')} />;
  }
  return (
    <View style={styles.controls}>
      <Pressable style={styles.control} onPress={() => seat('pause')} accessibilityRole="button" accessibilityLabel="Fazer uma pausa">
        <Text style={styles.controlText}>⏸ Pausa</Text>
      </Pressable>
      <Pressable style={styles.control} onPress={() => setConfirmQuit(true)} accessibilityRole="button" accessibilityLabel="Desistir">
        <Text style={styles.controlText}>🏳️ Desistir</Text>
      </Pressable>
      <ConfirmDialog
        visible={confirmQuit}
        title="Desistir mesmo?"
        message="Perdes esta ronda e vais aparecer em gigante nos telemóveis de toda a gente."
        cancelLabel="Aguento"
        confirmLabel="Desisto"
        danger
        onCancel={() => setConfirmQuit(false)}
        onConfirm={() => {
          setConfirmQuit(false);
          seat('quit');
        }}
      />
    </View>
  );
}

/** Quem entra, quem está em pausa e quem desistiu. A quem está de fora, vai gozando. */
export function SeatNotes({ room, myId }: { room: PublicRoom; myId: string | null }) {
  const { match } = room;
  if (!match) return null;
  const me = room.players.find((p) => p.id === myId);
  const nameOf = (id: string) => match.players.find((p) => p.id === id)?.name ?? '';
  const joining = joiningOf(room);
  const names = (list: RoomPlayer[]) => joinNames(list.filter((p) => p.id !== myId).map((p) => p.name));
  const entering = names(joining);
  const paused = names(room.players.filter((p) => p.seat === 'pause'));
  const quitters = names(room.players.filter((p) => p.seat === 'quit'));
  // Quem pediu pausa a meio de uma ronda ainda a acaba.
  const stillPlaying =
    !!me && room.phase === 'playing' && roundPlayers(match).includes(me.id) && ['waiting', 'playing'].includes(match.round.status[me.id]);
  const next = match.round.number + 1;
  const lines = [
    me?.timedOut && '⏰ Acabou-se o tempo: ficaste em pausa.',
    joining.some((p) => p.id === myId) && `Já estás na sala! Jogas a partir da ronda ${next}.`,
    me?.seat === 'pause' && stillPlaying && `Pausa marcada: ainda jogas esta ronda e ficas de fora da ${next}.`,
    entering && `Na próxima ronda ${joining.length - (joining.some((p) => p.id === myId) ? 1 : 0) > 1 ? 'entram' : 'entra'} ${entering}.`,
    paused && `⏸ Em pausa: ${paused}`,
    quitters && `🏳️ Fora do jogo: ${quitters}`,
    ...(match.orders ?? [])
      .filter((o) => o.round === match.round.number)
      .map((o) => `🎯 Por ordem de ${nameOf(o.from)}, bebe: ${nameOf(o.to)}`),
  ].filter(Boolean);
  const taunted = me?.seat && !stillPlaying;
  if (lines.length === 0 && !taunted) return null;
  return (
    <View style={styles.notes}>
      {lines.map((line, i) => (
        <Text key={i} style={styles.note}>
          {line}
        </Text>
      ))}
      {taunted && <Taunts key={me.seat} kind={me.seat!} />}
    </View>
  );
}

function Taunts({ kind }: { kind: 'pause' | 'quit' }) {
  const [order] = useState(() => phraseOrder(kind));
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIndex((i) => i + 1), TAUNT_MS);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={styles.taunt}>
      <Text style={styles.tauntText}>{order[index % order.length]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  control: { minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' },
  controlText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  notes: { paddingVertical: 6, gap: 4 },
  note: { color: colors.goldBright, fontSize: 14, textAlign: 'center' },
  taunt: { marginTop: 6, padding: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.bordeauxBright, backgroundColor: '#2A0F15' },
  tauntText: { color: colors.text, fontFamily: fonts.brand, fontSize: 22, fontWeight: '800', textAlign: 'center' },
});
