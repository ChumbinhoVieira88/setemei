import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { clearInvite, currentInvite } from './src/online/invite';
import { OnlineProvider, useOnline } from './src/online/OnlineContext';
import { onReturnToForeground } from './src/online/visibility';
import { HomeScreen } from './src/screens/HomeScreen';
import { OnlineScreen } from './src/screens/OnlineScreen';
import { OnlineSetupScreen } from './src/screens/OnlineSetupScreen';
import { OrderScreen } from './src/screens/OrderScreen';
import { ResultsScreen } from './src/screens/ResultsScreen';
import { RulesScreen } from './src/screens/RulesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { SetupScreen } from './src/screens/SetupScreen';
import { TableScreen } from './src/screens/TableScreen';
import { GameProvider, useGame, type Screen } from './src/state/GameContext';
import { colors } from './src/ui/theme';
import { useVisibleHeight } from './src/ui/viewport';

/**
 * Navegação: o fluxo do jogo é uma máquina de estados linear, por isso um
 * "ecrã atual" no estado global chega e evita uma dependência de router.
 */
function Router() {
  const { state, dispatch } = useGame();
  const online = useOnline();
  const [invite] = useState(currentInvite);

  // Aberto por link/QR code: vai direto à sala (se já lá estava) ou ao ecrã de entrar.
  const ready = state.hydrated && online.ready;
  const inviteHandled = useRef(false);
  useEffect(() => {
    if (!ready || inviteHandled.current) return;
    inviteHandled.current = true;
    if (!invite) return;
    const s = online.session;
    const current = s ? (s.role === 'host' ? s.room.code : s.code) : null;
    dispatch({ type: 'NAVIGATE', screen: current === invite ? 'online' : 'joinRoom' });
  }, [ready, invite, online.session, dispatch]);

  // O convite fica no URL enquanto se joga: se o browser recarregar a página, volta à sala.
  // Sai quando se volta ao menu.
  const wasAway = useRef(false);
  useEffect(() => {
    if (state.screen !== 'home') wasAway.current = true;
    else if (wasAway.current) clearInvite();
  }, [state.screen]);

  // Botão "voltar" do Android: recua um passo em vez de fechar a app.
  useEffect(() => {
    const back: Partial<Record<Screen, () => void>> = {
      setup: () => dispatch({ type: 'NAVIGATE', screen: 'home' }),
      order: () => dispatch({ type: 'NAVIGATE', screen: 'setup' }),
      rules: () => dispatch({ type: 'CLOSE_AUX' }),
      settings: () => dispatch({ type: 'CLOSE_AUX' }),
      history: () => dispatch({ type: 'CLOSE_AUX' }),
      results: () => dispatch({ type: 'NAVIGATE', screen: 'home' }),
      createRoom: () => dispatch({ type: 'NAVIGATE', screen: 'home' }),
      joinRoom: () => dispatch({ type: 'NAVIGATE', screen: 'home' }),
      summary: () => dispatch({ type: 'NAVIGATE', screen: 'home' }),
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const fn = back[state.screen];
      if (fn) {
        fn();
        return true;
      }
      // Na mesa, o botão do ecrã pede confirmação; aqui só bloqueamos a saída acidental.
      return state.screen === 'table' || state.screen === 'online';
    });
    return () => sub.remove();
  }, [state.screen, dispatch]);

  // Durante o jogo o ecrã não se apaga (o telemóvel passa de mão em mão e fica pousado na mesa).
  const playing = state.screen === 'table' || state.screen === 'results' || state.screen === 'online';
  useEffect(() => {
    if (!playing) return;
    const keepAwake = () => activateKeepAwakeAsync('setemei').catch(() => {});
    keepAwake();
    // O browser larga o pedido quando o separador é escondido: volta a pedir no regresso.
    const stop = onReturnToForeground(keepAwake);
    return () => {
      stop();
      // Na web pode devolver uma promessa rejeitada (o browser recusou o pedido): ignoramos.
      Promise.resolve()
        .then(() => deactivateKeepAwake('setemei'))
        .catch(() => {});
    };
  }, [playing]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  switch (state.screen) {
    case 'setup':
      return <SetupScreen />;
    case 'order':
      return <OrderScreen />;
    case 'table':
      return <TableScreen />;
    case 'results':
      return <ResultsScreen />;
    case 'rules':
      return <RulesScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'createRoom':
      return <OnlineSetupScreen mode="create" />;
    case 'joinRoom':
      return <OnlineSetupScreen mode="join" invitedTo={currentInvite() ?? undefined} />;
    case 'online':
      return <OnlineScreen />;
    case 'summary':
      return <SummaryScreen />;
    case 'history':
      return <HistoryScreen />;
    default:
      return <HomeScreen />;
  }
}

export default function App() {
  useVisibleHeight();
  return (
    <SafeAreaProvider>
      <GameProvider>
        <OnlineProvider>
          <View style={styles.root}>
            <StatusBar style="light" />
            <Router />
          </View>
        </OnlineProvider>
      </GameProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});
