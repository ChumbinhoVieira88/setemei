/**
 * Camada de rede trocável. O resto da app só conhece esta interface,
 * por isso mudar de Supabase para outro serviço é escrever um ficheiro novo.
 */
import type { WireMessage } from './protocol';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export interface Transport {
  send(message: WireMessage): void;
  close(): void;
  /** Nome curto para mostrar na UI ("Supabase", "Local"). */
  readonly kind: string;
}

export type TransportFactory = (
  roomCode: string,
  onMessage: (message: WireMessage) => void,
  onStatus: (status: ConnectionStatus) => void,
) => Transport;

/**
 * Transporte local via BroadcastChannel: liga separadores do mesmo browser.
 * Serve para testar salas sem servidor (abre 3 separadores = 3 telemóveis).
 */
export const localTransport: TransportFactory = (roomCode, onMessage, onStatus) => {
  if (typeof BroadcastChannel === 'undefined') {
    setTimeout(() => onStatus('offline'), 0);
    return { kind: 'Local', send: () => {}, close: () => {} };
  }
  const channel = new BroadcastChannel(`setemei-${roomCode}`);
  channel.onmessage = (ev: MessageEvent) => onMessage(ev.data as WireMessage);
  setTimeout(() => onStatus('online'), 0);
  return {
    kind: 'Local',
    send: (m) => channel.postMessage(m),
    close: () => channel.close(),
  };
};

/** Barramento em memória para testes automáticos. */
export function memoryBus() {
  const listeners = new Map<string, Set<(m: WireMessage) => void>>();
  const factory: TransportFactory = (roomCode, onMessage, onStatus) => {
    const set = listeners.get(roomCode) ?? new Set();
    listeners.set(roomCode, set);
    set.add(onMessage);
    onStatus('online');
    return {
      kind: 'Memória',
      send: (m) => set.forEach((fn) => fn !== onMessage && fn(m)),
      close: () => set.delete(onMessage),
    };
  };
  return factory;
}
