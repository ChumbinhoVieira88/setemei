import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ordersBy, ordersLeft } from '../../game/engine';
import { useOnline } from '../../online/OnlineContext';
import { orderTargets, type PublicRoom } from '../../online/protocol';
import { colors, fonts, radius, shadow } from '../theme';
import { Button } from './Button';
import { Avatar } from './common';

/** Quem fez 7,5 certos escolhe alguém para beber. Sem uso, o direito fica guardado para as rondas seguintes. */
export function OrderDrink({ room, myId }: { room: PublicRoom; myId: string | null }) {
  const { order } = useOnline();
  const [open, setOpen] = useState(false);
  // Ordem já enviada mas ainda sem resposta do anfitrião: esconde o botão até a contagem mudar.
  const [sentNth, setSentNth] = useState<number | null>(null);
  const { match } = room;
  if (!match || !myId) return null;
  const targets = orderTargets(room, myId);
  if (targets.length === 0) return null;
  const nth = ordersBy(match, myId);
  const left = ordersLeft(match, myId);
  const send = (to: string) => {
    setOpen(false);
    setSentNth(nth);
    order(to);
    // Se a mensagem se perder na rede, o botão volta.
    setTimeout(() => setSentNth(null), 3000);
  };
  if (sentNth === nth) return null;
  return (
    <>
      <Button label={`🎯 Manda alguém beber${left > 1 ? ` (${left})` : ''}`} compact onPress={() => setOpen(true)} />
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.dialog, shadow]} onPress={() => {}}>
            <Text style={styles.title}>Quem bebe?</Text>
            <Text style={styles.sub}>Fizeste 7,5 certos. Escolhe a vítima.</Text>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
              {targets.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => send(p.id)}
                  style={({ pressed }) => [styles.target, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Mandar beber: ${p.name}`}
                >
                  <Avatar player={p} size={38} />
                  <Text style={styles.name} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.shot}>🥃</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button label="Decido depois" variant="secondary" compact onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 400, maxHeight: '86%', gap: 12, padding: 18, borderRadius: radius.lg, backgroundColor: colors.felt, borderWidth: 1, borderColor: colors.gold },
  title: { color: colors.text, fontFamily: fonts.brand, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  sub: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  target: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md, backgroundColor: colors.feltLight },
  name: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '700' },
  shot: { fontSize: 22 },
});
