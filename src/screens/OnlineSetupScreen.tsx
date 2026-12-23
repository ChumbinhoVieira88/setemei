import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { onlineConfigured } from '../online/config';
import { useOnline } from '../online/OnlineContext';
import { CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from '../online/protocol';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { Avatar, AvatarPicker, Screen, SectionTitle } from '../ui/components/common';
import { avatars, colors, fonts, playerColors, radius } from '../ui/theme';

/** Criar sala (mode="create") ou entrar numa sala com código (mode="join"). */
export function OnlineSetupScreen({ mode, invitedTo = '' }: { mode: 'create' | 'join'; invitedTo?: string }) {
  const { state, dispatch } = useGame();
  const online = useOnline();
  const first = state.draft[0];
  const [name, setName] = useState(first?.name ?? '');
  // Telemóvel sem perfil guardado: avatar e cor ao calhas, para não serem todos iguais.
  const fresh = !first?.name;
  const [avatar, setAvatar] = useState<string>(() => (fresh ? avatars[Math.floor(Math.random() * avatars.length)] : first.avatar));
  const [colorIndex, setColorIndex] = useState(() => (fresh ? Math.floor(Math.random() * playerColors.length) : first.colorIndex));
  const [plays, setPlays] = useState(true);
  const [picking, setPicking] = useState(false);
  // Guarda o texto tal como foi escrito: corrigi-lo a cada tecla baralha os teclados Android ("qurf" dava "QQUQ").
  const [typedCode, setTypedCode] = useState(invitedTo);
  const code = normalizeRoomCode(typedCode);

  const profile = { name: name.trim(), avatar, colorIndex };
  const needsName = mode === 'join' || plays;
  const nameOk = !needsName || profile.name.length > 0;
  const codeOk = mode === 'create' || isValidRoomCode(code);

  const rememberProfile = () => {
    if (!first || !profile.name) return;
    dispatch({ type: 'SET_DRAFT', players: [{ ...first, name: profile.name, avatar, colorIndex }, ...state.draft.slice(1)] });
  };

  const canSubmit = nameOk && codeOk && online.ready;
  const submit = () => {
    if (!canSubmit) return;
    rememberProfile();
    if (mode === 'create') online.createRoom(plays ? profile : null);
    else online.joinRoom(code, profile);
    dispatch({ type: 'NAVIGATE', screen: 'online' });
  };

  const previewPlayer = { id: 'me', name: profile.name, avatar, colorIndex };

  return (
    <Screen
      title={mode === 'create' ? 'Criar sala' : 'Entrar numa sala'}
      onBack={() => dispatch({ type: 'NAVIGATE', screen: 'home' })}
      backLabel="Menu"
      footer={
        <Button
          label={mode === 'create' ? 'Criar sala' : 'Entrar'}
          disabled={!canSubmit}
          onPress={submit}
        />
      }
    >
      {!onlineConfigured && (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Modo de teste local</Text>
          <Text style={styles.noticeText}>
            O servidor online ainda não está configurado: as salas só funcionam entre separadores deste browser.
          </Text>
        </View>
      )}

      {mode === 'join' && (
        <>
          <SectionTitle>Código da sala</SectionTitle>
          <TextInput
            value={typedCode}
            onChangeText={setTypedCode}
            placeholder="ABCD"
            placeholderTextColor={colors.feltLine}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={CODE_LENGTH + 2}
            style={styles.code}
            accessibilityLabel="Código da sala"
            autoFocus={!invitedTo}
          />
        </>
      )}

      {mode === 'create' && (
        <Pressable style={styles.toggle} onPress={() => setPlays(!plays)} accessibilityRole="switch" accessibilityState={{ checked: plays }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleLabel}>Também vou jogar</Text>
            <Text style={styles.toggleDesc}>
              {plays ? 'Jogas neste telemóvel como os outros.' : 'Este telemóvel fica só como mesa (ideal ligado a uma TV).'}
            </Text>
          </View>
          <Switch value={plays} onValueChange={setPlays} trackColor={{ false: colors.feltLine, true: colors.goldDim }} thumbColor={plays ? colors.goldBright : '#ccc'} />
        </Pressable>
      )}

      {needsName && (
        <>
          <SectionTitle>Tu</SectionTitle>
          <View style={styles.row}>
            <Pressable
              onPress={() => setPicking(true)}
              accessibilityRole="button"
              accessibilityLabel="Mudar avatar"
            >
              <Avatar player={previewPlayer} size={52} />
            </Pressable>
            <TextInput
              value={name}
              onChangeText={(t) => setName(t.slice(0, 18))}
              placeholder="O teu nome"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoCapitalize="words"
              returnKeyType="go"
              onSubmitEditing={submit}
              maxLength={18}
              accessibilityLabel="O teu nome"
              autoFocus={!!invitedTo && !name}
            />
            <Pressable
              onPress={() => setColorIndex((colorIndex + 1) % playerColors.length)}
              style={[styles.dot, { backgroundColor: playerColors[colorIndex] }]}
              accessibilityRole="button"
              accessibilityLabel="Mudar cor"
            />
          </View>
        </>
      )}

      <Text style={styles.help}>
        {mode === 'create'
          ? 'Vais receber um código de 4 letras. Os outros entram com o QR code ou o link de convite, ou escrevem o código em "Entrar com código". Mantém o jogo aberto: é este telemóvel que gere a partida.'
          : invitedTo
            ? 'Escreve o teu nome e entra. Cada um joga no seu telemóvel.'
            : 'Pede o código a quem criou a sala. Cada um joga no seu telemóvel.'}
      </Text>
      <AvatarPicker
        visible={picking}
        value={avatar}
        onPick={(a) => {
          setAvatar(a);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderWidth: 1, borderColor: colors.goldDim, borderRadius: radius.md, padding: 12, marginTop: 8, backgroundColor: '#2A2410' },
  noticeTitle: { color: colors.goldBright, fontWeight: '800', marginBottom: 2 },
  noticeText: { color: colors.text, fontSize: 13, lineHeight: 18 },
  code: {
    fontFamily: fonts.brand,
    fontSize: 44,
    letterSpacing: 14,
    textTransform: 'uppercase',
    textAlign: 'center',
    color: colors.goldBright,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.goldDim,
    paddingVertical: 12,
    fontWeight: '800',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  toggleLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  toggleDesc: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.felt,
    borderWidth: 1,
    borderColor: colors.feltLine,
    color: colors.text,
    fontSize: 17,
    paddingHorizontal: 14,
  },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.bg },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 20 },
});
