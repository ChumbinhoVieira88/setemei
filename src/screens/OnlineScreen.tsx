import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { canStand, currentPlayerId, minToStand, nextPlayerId, unseenCards } from '../game/engine';
import { bustProbability, formatHalves, handHalves, perfectProbability } from '../game/scoring';
import type { Match } from '../game/types';
import { formatPercent } from '../i18n/pt';
import { roundPhrase } from '../i18n/roundPhrases';
import { onlineConfigured } from '../online/config';
import { inviteLink, shareInvite } from '../online/invite';
import { useOnline } from '../online/OnlineContext';
import { MIN_PLAYERS } from '../game/engine';
import { lineupOf, turnKeyOf, type PublicRoom } from '../online/protocol';
import { useGame } from '../state/GameContext';
import { Button } from '../ui/components/Button';
import { BigMoments, verdictIcon } from '../ui/components/BigMoments';
import { Avatar, ConfirmDialog, Screen, SectionTitle } from '../ui/components/common';
import { OrderDrink } from '../ui/components/OrderDrink';
import { QRCode } from '../ui/components/QRCode';
import { SeatControls, SeatNotes } from '../ui/components/Seats';
import { ReactionBar, ReactionsOverlay } from '../ui/components/Reactions';
import { ScoreMeter } from '../ui/components/ScoreMeter';
import { TurnClock } from '../ui/components/TurnClock';
import { DRAW_COOLDOWN_MS, Hand, ToBeat, Outcome, PlayersStrip, StatusPill, vibrate } from '../ui/components/table';
import { colors, fonts, playerColors, radius } from '../ui/theme';
import { ResultsView } from './ResultsScreen';
import { SummaryView } from './SummaryScreen';

/** Tempo sem receber o estado da sala até dizermos que não a encontrámos. */
const NOT_FOUND_MS = 9000;

export function OnlineScreen() {
  const { room, myId } = useOnline();
  return (
    <View style={{ flex: 1 }}>
      <OnlineRoom />
      <BigMoments room={room} myId={myId} />
    </View>
  );
}

function OnlineRoom() {
  const { state, dispatch } = useGame();
  const online = useOnline();
  const { session, room, myId } = online;
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const isHost = session?.role === 'host';
  // O anfitrião que está só como mesa não é um jogador, por isso não reage.
  const inRoom = !!room?.players.some((p) => p.id === myId);

  const goHome = useCallback(() => dispatch({ type: 'NAVIGATE', screen: 'home' }), [dispatch]);
  const leave = () => {
    setConfirmLeave(false);
    // O anfitrião que fecha uma partida já começada fica a ver o resumo final (como todos os outros).
    if (isHost && room && room.phase !== 'lobby' && room.phase !== 'closed' && room.match?.history.length) {
      online.host({ t: 'host:close' });
      return;
    }
    online.leave();
    goHome();
  };

  // Partida online terminada: entra no histórico deste telemóvel (sem duplicar).
  const closedMatch = room?.phase === 'closed' && room.match && room.match.history.length > 0 ? room.match : null;
  useEffect(() => {
    if (closedMatch) dispatch({ type: 'ARCHIVE_MATCH', match: closedMatch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closedMatch?.id, dispatch]);

  useEffect(() => {
    if (room) return setNotFound(false);
    const t = setTimeout(() => setNotFound(true), NOT_FOUND_MS);
    return () => clearTimeout(t);
  }, [room]);

  if (!session) {
    return (
      <Screen title="Sala" onBack={goHome} backLabel="Menu">
        <Text style={styles.muted}>Não estás em nenhuma sala.</Text>
      </Screen>
    );
  }

  const leaveDialog = (
    <ConfirmDialog
      visible={confirmLeave}
      title={isHost ? 'Fechar a sala?' : 'Sair da sala?'}
      message={isHost ? 'A partida acaba para todos e aparece o resumo final de vitórias e shots.' : 'Podes voltar a entrar com o mesmo código enquanto a sala estiver aberta.'}
      confirmLabel={isHost ? 'Fechar sala' : 'Sair'}
      danger
      onCancel={() => setConfirmLeave(false)}
      onConfirm={leave}
    />
  );

  // --- A ligar / erros ------------------------------------------------------
  if (session.role === 'client' && (!room || session.error)) {
    return (
      <Screen
        title={`Sala ${session.code}`}
        onBack={leave}
        backLabel="Sair"
        footer={<Button label="Voltar ao menu" variant="secondary" onPress={leave} />}
        contentStyle={styles.center}
        scroll={false}
      >
        {session.error ? (
          <>
            <Text style={styles.bigIcon}>🚫</Text>
            <Text style={styles.title}>{session.error}</Text>
          </>
        ) : notFound ? (
          <>
            <Text style={styles.bigIcon}>🔍</Text>
            <Text style={styles.title}>{online.status === 'online' ? 'O anfitrião não está a responder' : 'Sem ligação ao servidor'}</Text>
            <Text style={styles.muted}>
              {online.status === 'online'
                ? `Quem criou a sala ${session.code} tem de ter o Setemei aberto no ecrã. Assim que o abrir, entras automaticamente. Confirma também o código.`
                : 'Continuamos a tentar. Experimenta trocar entre Wi-Fi e dados móveis.'}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.bigIcon}>🃏</Text>
            <Text style={styles.title}>A entrar na sala {session.code}…</Text>
            <Text style={styles.muted}>{online.status === 'offline' ? 'Sem ligação à internet.' : 'À procura do anfitrião.'}</Text>
          </>
        )}
      </Screen>
    );
  }
  if (!room) return <Screen>{null}</Screen>;

  // --- Sala fechada ---------------------------------------------------------
  if (room.phase === 'closed') {
    if (room.match && room.match.history.length > 0) {
      return <SummaryView match={room.match} quitters={room.players.filter((p) => p.quitRound !== undefined).map((p) => p.id)} footer={<Button label="Voltar ao menu" onPress={leave} />} />;
    }
    return (
      <Screen scroll={false} contentStyle={styles.center} footer={<Button label="Voltar ao menu" onPress={leave} />}>
        <Text style={styles.bigIcon}>👋</Text>
        <Text style={styles.title}>O anfitrião fechou a sala.</Text>
      </Screen>
    );
  }

  // --- Lobby ----------------------------------------------------------------
  if (room.phase === 'lobby') {
    return (
      <>
        <Lobby room={room} isHost={isHost} myId={myId} onLeave={() => setConfirmLeave(true)} />
        {leaveDialog}
      </>
    );
  }

  // --- Resultados -----------------------------------------------------------
  if (room.phase === 'results' && room.match) {
    return (
      <>
        <ResultsView
          match={room.match}
          onBack={() => setConfirmLeave(true)}
          backLabel={isHost ? 'Fechar' : 'Sair'}
          banner={
            <>
              <RoomBadge room={room} kind={online.transportKind} status={online.status} invite />
              <HostSilent />
              <SeatNotes room={room} myId={myId} />
              <MyVerdict match={room.match} myId={myId} />
            </>
          }
          lineup={lineupOf(room)}
          overlay={<ReactionsOverlay players={room.players} />}
          footer={
            <>
              <OrderDrink room={room} myId={myId} />
              {inRoom && <ReactionBar />}
              <SeatControls room={room} myId={myId} />
              {isHost ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Button label="Fechar sala" variant="secondary" style={{ flex: 1 }} onPress={() => setConfirmLeave(true)} />
                  {room.match.pendingTie ? (
                    <Button label="Jogar desempate" style={{ flex: 1.6 }} onPress={() => online.host({ t: 'host:tiebreak' })} />
                  ) : (
                    <Button
                      label={lineupOf(room).length < MIN_PLAYERS ? 'Faltam jogadores' : 'Nova ronda'}
                      disabled={lineupOf(room).length < MIN_PLAYERS}
                      style={{ flex: 1.6 }}
                      onPress={() => online.host({ t: 'host:nextRound', doubles: state.settings.doubleRounds, water: state.settings.waterRounds, death: state.settings.deathRounds })}
                    />
                  )}
                </View>
              ) : (
                <Text style={styles.waiting}>
                  {room.match.pendingTie ? 'À espera que o anfitrião lance o desempate…' : 'À espera que o anfitrião comece a próxima ronda…'}
                </Text>
              )}
            </>
          }
        />
        {leaveDialog}
      </>
    );
  }

  // --- Mesa -----------------------------------------------------------------
  return (
    <>
      <OnlineTable room={room} isHost={isHost} myId={myId} onLeave={() => setConfirmLeave(true)} />
      {leaveDialog}
    </>
  );
}

// ---------------------------------------------------------------------------

function RoomBadge({ room, kind, status, invite = false }: { room: PublicRoom; kind: string; status: string; invite?: boolean }) {
  return (
    <View style={styles.badge}>
      {invite ? <InviteButton code={room.code} /> : <Text style={styles.badgeCode}>Sala {room.code}</Text>}
      <View style={[styles.statusDot, { backgroundColor: status === 'online' ? colors.success : status === 'connecting' ? colors.gold : colors.red }]} />
      <Text style={styles.badgeKind}>{status === 'online' ? `ligado · ${kind}` : status === 'connecting' ? 'a ligar…' : 'sem ligação'}</Text>
    </View>
  );
}

/** Código, QR code e link para chamar mais gente: no lobby e, durante a partida, numa janela. */
function InviteCard({ code }: { code: string }) {
  // Em modo local o link não serviria para outro telemóvel.
  const link = onlineConfigured ? inviteLink(code) : null;
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null);
  const share = async () => {
    if (!link) return;
    const result = await shareInvite(code, link);
    setShared(result === 'shared' ? null : result);
  };
  return (
    <View style={styles.codeCard}>
      <Text style={styles.codeLabel}>Código da sala</Text>
      <Text style={styles.codeBig} selectable accessibilityLabel={`Código ${code.split('').join(' ')}`}>
        {code}
      </Text>
      {link ? (
        <>
          <QRCode value={link} label={`QR code para entrar na sala ${code}`} />
          <Text style={styles.codeHint}>Aponta a câmara para entrar</Text>
          <Button
            label={shared === 'copied' ? 'Link copiado ✓' : 'Enviar link de convite'}
            variant="secondary"
            compact
            style={{ marginTop: 8 }}
            onPress={share}
          />
          {shared === 'failed' && (
            <Text style={styles.localNote} selectable>
              Copia o link: {link}
            </Text>
          )}
        </>
      ) : (
        <Text style={styles.codeHint}>No Setemei: Entrar com código → escreve-o</Text>
      )}
      {!onlineConfigured && <Text style={styles.localNote}>Modo local: abre outro separador deste browser para entrar.</Text>}
    </View>
  );
}

/** Botão com o código da sala que abre o convite a meio da partida. */
function InviteButton({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Convidar para a sala ${code}`}>
        <Text style={styles.headerCode}>{code} ＋</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.inviteBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.inviteDialog} onPress={() => {}}>
            <InviteCard code={code} />
            <Text style={styles.muted}>Quem entrar agora joga a partir da próxima ronda.</Text>
            <Button label="Fechar" variant="secondary" compact onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

/** Fim da ronda: a frase de cada um, só no seu telemóvel. Com empate por resolver ainda não há veredicto. */
function MyVerdict({ match, myId }: { match: Match; myId: string | null }) {
  const phrase = myId && !match.pendingTie ? roundPhrase(match, myId) : null;
  if (!phrase) return null;
  return (
    <View style={[styles.verdict, phrase.won ? styles.verdictWon : styles.verdictLost]}>
      <Text style={styles.verdictIcon}>{verdictIcon(phrase)}</Text>
      <Text style={styles.verdictText}>{phrase.text}</Text>
    </View>
  );
}

/** Aviso para os jogadores: sem o anfitrião, os toques não têm efeito. */
function HostSilent() {
  const { hostSilent } = useOnline();
  if (!hostSilent) return null;
  return <Text style={styles.hostSilent}>O anfitrião não responde. Pede-lhe para abrir o Setemei.</Text>;
}

function Lobby({ room, isHost, myId, onLeave }: { room: PublicRoom; isHost: boolean; myId: string | null; onLeave: () => void }) {
  const online = useOnline();
  const { state, dispatch } = useGame();
  const { settings } = state;
  const enough = room.players.length >= MIN_PLAYERS;
  return (
    <Screen
      title="Sala de espera"
      onBack={onLeave}
      backLabel={isHost ? 'Fechar' : 'Sair'}
      footer={
        isHost ? (
          <Button
            label={enough ? `Começar partida · ${room.players.length} jogadores` : 'À espera de jogadores…'}
            disabled={!enough}
            onPress={() => online.host({ t: 'host:start', orders: settings.drinkOrders, turnTimer: settings.turnTimer, phrases: settings.groupPhrases })}
          />
        ) : (
          <Text style={styles.waiting}>À espera que o anfitrião comece…</Text>
        )
      }
    >
      <InviteCard code={room.code} />
      <RoomBadge room={room} kind={online.transportKind} status={online.status} />
      {isHost && <Text style={styles.muted}>Depois de enviares o convite, volta aqui: os outros só entram com o jogo aberto neste telemóvel.</Text>}
      <HostSilent />

      <SectionTitle>Jogadores · {room.players.length}</SectionTitle>
      {room.players.length === 0 && <Text style={styles.muted}>Ainda ninguém entrou.</Text>}
      {room.players.map((p) => (
        <View key={p.id} style={styles.playerRow}>
          <Avatar player={p} size={40} dim={!p.connected} />
          <View style={{ flex: 1 }}>
            <Text style={styles.playerName} numberOfLines={1}>
              {p.name}
              {p.id === myId ? ' (tu)' : ''}
            </Text>
            <Text style={styles.playerMeta}>{p.isHost ? 'Anfitrião' : p.connected ? 'Pronto' : 'Sem ligação'}</Text>
          </View>
          {isHost && !p.isHost && (
            <Pressable onPress={() => online.host({ t: 'host:kick', clientId: p.id })} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Expulsar ${p.name}`}>
              <Text style={styles.kick}>✕</Text>
            </Pressable>
          )}
        </View>
      ))}
      <Text style={styles.muted}>A ordem da 1.ª ronda é sorteada quando a partida começa.</Text>
      {isHost && (
        <Button label="⚙️ Regras e frases do grupo" variant="ghost" compact onPress={() => dispatch({ type: 'OPEN_AUX', screen: 'settings' })} />
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------

function OnlineTable({ room, isHost, myId, onLeave }: { room: PublicRoom; isHost: boolean; myId: string | null; onLeave: () => void }) {
  const { state } = useGame();
  const online = useOnline();
  const match = room.match as Match;
  const { round } = match;
  const players = new Map(match.players.map((p) => [p.id, p]));
  const currentId = currentPlayerId(round);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const busy = useRef(false);

  const current = currentId ? players.get(currentId) : undefined;
  const hand = currentId ? round.hands[currentId] : [];
  const halves = handHalves(hand);
  const status = currentId ? round.status[currentId] : 'waiting';
  const mine = currentId !== null && currentId === myId;
  const turnKey = turnKeyOf(match);
  const offline = new Set(room.players.filter((p) => !p.connected).map((p) => p.id));
  const deckLeft = unseenCards(round);

  // Anima só a carta que acabou de chegar.
  const prev = useRef<{ key: string; count: number }>({ key: turnKey, count: hand.length });
  let lastDrawn: string | null = null;
  if (prev.current.key === turnKey && hand.length > prev.current.count) lastDrawn = hand[hand.length - 1].id;
  const lastDrawnRef = useRef<string | null>(null);
  if (lastDrawn) lastDrawnRef.current = lastDrawn;
  useEffect(() => {
    prev.current = { key: turnKey, count: hand.length };
  });

  // Vibra quando chega a tua vez.
  useEffect(() => {
    if (mine) vibrate(state.settings, 'max');
  }, [mine, turnKey, state.settings]);
  useEffect(() => {
    if (mine && status === 'bust') vibrate(state.settings, 'bust');
  }, [mine, status, state.settings]);

  const draw = () => {
    if (busy.current) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), DRAW_COOLDOWN_MS);
    vibrate(state.settings, 'tap');
    online.act('draw', turnKey);
  };

  const nextPlayer = players.get(nextPlayerId(round) ?? '');
  const turnClosed = status !== 'playing';
  const risk = bustProbability(halves, deckLeft);
  const perfect = perfectProbability(halves, deckLeft);
  const color = current ? playerColors[current.colorIndex % playerColors.length] : colors.gold;

  let footer: React.ReactNode = null;
  if (mine && turnClosed) {
    footer = (
      <>
        <OrderDrink room={room} myId={myId} />
        <Outcome key={turnKey} status={status} halves={halves} settings={state.settings} nextPlayer={nextPlayer} autoWin={status === 'stood' && deckLeft.length > 0} onContinue={() => online.act('advance', turnKey)} />
      </>
    );
  } else if (mine) {
    footer = (
      <>
        {state.settings.showRisk && hand.length > 0 && (
          <Text style={styles.risk}>
            Risco de rebentar{' '}
            <Text style={{ color: risk >= 0.6 ? colors.bordeauxBright : risk >= 0.3 ? colors.gold : colors.success, fontWeight: '800' }}>
              {formatPercent(risk)}
            </Text>
            {perfect > 0 ? `  ·  7,5 à vista ${formatPercent(perfect)}` : ''}
          </Text>
        )}
        {hand.length > 0 && !canStand(round) && (
          <Text style={styles.mustDraw}>Tens de chegar a {formatHalves(minToStand(round)!)} para poder parar.</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button label="Parar" variant="secondary" style={{ flex: 1 }} disabled={!canStand(round)} onPress={() => online.act('stand', turnKey)} />
          <Button label="Pedir carta" style={{ flex: 1.4 }} onPress={draw} disabled={deckLeft.length === 0} />
        </View>
        <SeatControls room={room} myId={myId} />
      </>
    );
  } else {
    footer = (
      <View style={{ gap: 8 }}>
        <OrderDrink room={room} myId={myId} />
        {room.players.some((p) => p.id === myId) && <ReactionBar />}
        <SeatControls room={room} myId={myId} />
        <Text style={styles.waiting}>
          {current ? (turnClosed ? `${current.name} está a ver o resultado…` : `${current.name} está a jogar…`) : ''}
        </Text>
        {isHost && current && !match.turnTimer && (
          <Button
            label={offline.has(current.id) ? `${current.name} perdeu a ligação · Saltar` : `Saltar ${current.name}`}
            variant={offline.has(current.id) ? 'danger' : 'ghost'}
            compact
            onPress={() => setConfirmSkip(true)}
          />
        )}
      </View>
    );
  }

  // Quem já rebentou ou fez 7,5 não está a decidir nada: a vez passa sozinha, sem contagem.
  const clock = current && !turnClosed && !online.hostSilent && <TurnClock room={room} turnKey={turnKey} name={mine ? null : current.name} />;

  return (
    <Screen scroll={false} footer={<>{clock}{footer}</>} overlay={<ReactionsOverlay players={room.players} />}>
      <View style={styles.headerRow}>
        <Pressable onPress={onLeave} hitSlop={10} accessibilityRole="button" accessibilityLabel="Sair da sala">
          <Text style={styles.headerLink}>‹ {isHost ? 'Fechar' : 'Sair'}</Text>
        </Pressable>
        <Text style={styles.roundTitle}>
          {round.tiebreak ? `Desempate${round.tiebreak > 1 ? ` ${round.tiebreak}` : ''}` : `Ronda ${round.number}`}
          {round.death ? ' · ☠️ morte' : round.double ? ' · 🥃🥃' : round.water ? ' · 💧 água' : ''}
        </Text>
        <InviteButton code={room.code} />
      </View>
      <HostSilent />
      <SeatNotes room={room} myId={myId} />
      <PlayersStrip match={match} offline={offline} meId={myId} />

      {mine && status === 'playing' && hand.length === 0 && (
        <View style={[styles.yourTurn, { borderColor: color }]}>
          <Text style={[styles.yourTurnText, { color }]}>É a tua vez!</Text>
        </View>
      )}

      {current && (
        <View style={styles.turn}>
          <View style={styles.turnWho}>
            <Avatar player={current} size={34} />
            <Text style={styles.turnName} numberOfLines={1}>
              {mine ? 'Tu' : current.name}
            </Text>
            <StatusPill status={status} />
          </View>
          <ScoreMeter halves={halves} />
        </View>
      )}
      <Hand cards={hand} lastDrawn={lastDrawnRef.current} deckCount={deckLeft.length} top={<ToBeat round={round} players={players} />} />

      <ConfirmDialog
        visible={confirmSkip}
        title={`Saltar ${current?.name ?? ''}?`}
        message="O turno fecha com a pontuação que tiver agora (0 se ainda não pediu cartas)."
        confirmLabel="Saltar"
        danger
        onCancel={() => setConfirmSkip(false)}
        onConfirm={() => {
          setConfirmSkip(false);
          online.host({ t: 'host:skip' });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  mustDraw: { color: colors.text, textAlign: 'center', fontSize: 14 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  bigIcon: { fontSize: 54 },
  title: { color: colors.text, fontFamily: fonts.brand, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  waiting: { color: colors.textMuted, fontSize: 15, textAlign: 'center', fontStyle: 'italic', paddingVertical: 8 },
  codeCard: {
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 20,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: '#2A2410',
    gap: 4,
  },
  codeLabel: { color: colors.textMuted, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' },
  codeBig: { color: colors.goldBright, fontFamily: fonts.brand, fontSize: 64, fontWeight: '800', letterSpacing: 12 },
  codeHint: { color: colors.text, fontSize: 14 },
  localNote: { color: colors.gold, fontSize: 12, marginTop: 6, textAlign: 'center', paddingHorizontal: 12 },
  verdict: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1.5 },
  verdictWon: { backgroundColor: '#1D2E17', borderColor: colors.success },
  verdictLost: { backgroundColor: '#2A0F15', borderColor: colors.bordeauxBright },
  verdictIcon: { fontSize: 34 },
  verdictText: { color: colors.text, fontFamily: fonts.brand, fontSize: 22, fontWeight: '800', flexShrink: 1 },
  inviteBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  inviteDialog: { width: '100%', maxWidth: 400, gap: 10 },
  hostSilent: { color: colors.goldBright, fontSize: 14, textAlign: 'center', paddingVertical: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  badgeCode: { color: colors.text, fontWeight: '700', fontSize: 13 },
  badgeKind: { color: colors.textMuted, fontSize: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.felt,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.feltLine,
  },
  playerName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  playerMeta: { color: colors.textMuted, fontSize: 12 },
  kick: { color: colors.textMuted, fontSize: 18, paddingHorizontal: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, paddingBottom: 4 },
  headerLink: { color: colors.goldBright, fontSize: 15, fontWeight: '600' },
  headerCode: { color: colors.gold, fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  roundTitle: { color: colors.text, fontFamily: fonts.brand, fontSize: 19, fontWeight: '700' },
  yourTurn: { alignSelf: 'center', borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 6, marginTop: 6 },
  yourTurnText: { fontWeight: '800', fontSize: 16 },
  turn: { alignItems: 'center', marginTop: 8, gap: 4 },
  turnWho: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '100%' },
  turnName: { color: colors.text, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  risk: { color: colors.textMuted, textAlign: 'center', fontSize: 14 },
});
