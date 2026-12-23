import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { WireMessage } from './protocol';
import type { TransportFactory } from './transport';

/**
 * Supabase Realtime "Broadcast": mensagens efémeras entre clientes do mesmo canal.
 * Não usa tabelas nem base de dados, por isso não há nada a configurar no Supabase
 * além de criar o projeto. A chave "anon" é pública por definição.
 */
function newClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });
}

export function supabaseTransport(url: string, anonKey: string): TransportFactory {
  return (roomCode, onMessage, onStatus) => {
    // Um cliente por ligação: ao religar, o socket antigo pode estar morto e o canal
    // antigo ainda a fechar, e o cliente devolveria esse mesmo canal.
    const sb = newClient(url, anonKey);
    const channel = sb.channel(`setemei:${roomCode}`, { config: { broadcast: { self: false, ack: false } } });
    let closed = false;

    channel.on('broadcast', { event: 'msg' }, ({ payload }) => onMessage(payload as WireMessage));
    onStatus('connecting');
    channel.subscribe((status) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') onStatus('online');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') onStatus('offline');
    });

    return {
      kind: 'Supabase',
      send: (message) => {
        channel.send({ type: 'broadcast', event: 'msg', payload: message }).catch(() => {});
      },
      close: () => {
        closed = true;
        sb.removeChannel(channel)
          .catch(() => {})
          .finally(() => sb.realtime.disconnect());
      },
    };
  };
}
