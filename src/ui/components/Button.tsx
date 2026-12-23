import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts, radius } from '../theme';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  icon?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export function Button({ label, onPress, variant = 'primary', disabled, icon, hint, style, compact }: Props) {
  const v = variants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        v.container,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <Text style={[styles.icon, v.text]}>{icon}</Text> : null}
        <Text style={[styles.label, compact && styles.labelCompact, v.text]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const variants: Record<Variant, { container: ViewStyle; text: { color: string } }> = {
  primary: { container: { backgroundColor: colors.gold, borderColor: colors.goldBright }, text: { color: '#1C1406' } },
  secondary: { container: { backgroundColor: 'transparent', borderColor: colors.gold }, text: { color: colors.goldBright } },
  danger: { container: { backgroundColor: colors.bordeaux, borderColor: colors.bordeauxBright }, text: { color: colors.text } },
  ghost: { container: { backgroundColor: 'transparent', borderColor: 'transparent' }, text: { color: colors.textMuted } },
};

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    paddingHorizontal: 22,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : {}),
  },
  compact: { minHeight: 44, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { fontSize: 18 },
  label: { fontSize: 18, fontWeight: '700', letterSpacing: 0.3, fontFamily: fonts.body },
  labelCompact: { fontSize: 15 },
  disabled: { opacity: 0.38 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
});
