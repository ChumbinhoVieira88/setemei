import { supabaseTransport } from './supabaseTransport';
import { localTransport, type TransportFactory } from './transport';

/**
 * Configuração via variáveis EXPO_PUBLIC_* (ficheiro .env na raiz, ver .env.example).
 * Sem elas, as salas funcionam em modo local: só entre separadores do mesmo browser.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const onlineConfigured = Boolean(url && anonKey);

export const defaultTransport: TransportFactory = onlineConfigured
  ? supabaseTransport(url as string, anonKey as string)
  : localTransport;
