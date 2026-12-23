import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Player } from '../../game/types';
import { avatarGroups, colors, fonts, playerColors, radius, shadow } from '../theme';
import { Button } from './Button';

// ---------------------------------------------------------------------------

export function Avatar({ player, size = 40, dim = false }: { player: Player; size?: number; dim?: boolean }) {
  const c = playerColors[player.colorIndex % playerColors.length];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${c}33`,
        borderWidth: 2,
        borderColor: c,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: dim ? 0.45 : 1,
      }}
    >
      <Text style={{ fontSize: size * 0.52 }}>{player.avatar}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------

interface ScreenProps {
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Camada por cima de tudo (ex.: confetes). Não bloqueia toques. */
  overlay?: React.ReactNode;
}

/** Estrutura base: cabeçalho opcional, conteúdo (com ou sem scroll) e rodapé fixo para ações. */
export function Screen({ title, onBack, backLabel = 'Voltar', right, children, footer, scroll = true, contentStyle, overlay }: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.column}>
        {(title || onBack || right) && (
          <View style={styles.header}>
            <View style={styles.headerSide}>
              {onBack ? (
                <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel={backLabel}>
                  <Text style={styles.back}>‹ {backLabel}</Text>
                </Pressable>
              ) : null}
            </View>
            {title ? (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
          </View>
        )}
        {scroll ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.content, contentStyle]}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, { flex: 1 }, contentStyle]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
      {overlay}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------

interface ConfirmProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmação própria (não usa Alert nativo, que não funciona na web). */
export function ConfirmDialog({ visible, title, message, confirmLabel, cancelLabel = 'Cancelar', danger, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={[styles.dialog, shadow]} onPress={() => {}}>
          <Text style={styles.dialogTitle}>{title}</Text>
          {message ? <Text style={styles.dialogMsg}>{message}</Text> : null}
          <View style={styles.dialogActions}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} style={{ flex: 1 }} compact />
            <Button label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} style={{ flex: 1 }} compact />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

/** Seletor de avatar em grelha. Os avatares já usados por outros jogadores aparecem esbatidos. */
export function AvatarPicker({
  visible,
  value,
  taken,
  onPick,
  onClose,
}: {
  visible: boolean;
  value: string;
  taken?: Set<string>;
  onPick: (avatar: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.dialog, styles.picker, shadow]} onPress={() => {}}>
          <Text style={styles.dialogTitle}>Escolhe o avatar</Text>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {avatarGroups.map((g) => (
              <View key={g.title}>
                <Text style={styles.pickerGroup}>{g.title}</Text>
                <View style={styles.pickerGrid}>
                  {g.items.map((a) => {
                    const selected = a === value;
                    const used = !selected && taken?.has(a);
                    return (
                      <Pressable
                        key={a}
                        disabled={used}
                        onPress={() => onPick(a)}
                        style={[styles.pickerItem, selected && styles.pickerItemOn, used && { opacity: 0.25 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Avatar ${a}${used ? ' (ocupado)' : ''}`}
                      >
                        <Text style={styles.pickerEmoji}>{a}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
          <Button label="Fechar" variant="secondary" compact onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  picker: { maxHeight: '86%', gap: 8 },
  pickerGroup: { color: colors.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginTop: 10, marginBottom: 6 },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  pickerItem: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: 1.5, borderColor: 'transparent' },
  pickerItemOn: { borderColor: colors.goldBright, backgroundColor: colors.feltLight },
  pickerEmoji: { fontSize: 26 },
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    minHeight: 48,
  },
  headerSide: { flex: 1 },
  back: { color: colors.goldBright, fontSize: 17, fontWeight: '600' },
  title: {
    flex: 2,
    textAlign: 'center',
    color: colors.text,
    fontSize: 19,
    fontFamily: fonts.brand,
    fontWeight: '700',
  },
  content: { paddingHorizontal: 16, paddingBottom: 24 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.felt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldDim,
    padding: 22,
    gap: 10,
  },
  dialogTitle: { color: colors.text, fontSize: 21, fontWeight: '700', fontFamily: fonts.brand },
  dialogMsg: { color: colors.textMuted, fontSize: 16, lineHeight: 22 },
  dialogActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  section: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: 20,
    marginBottom: 10,
  },
});
