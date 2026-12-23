import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Persistência local. Versionada: se o formato mudar, subimos a versão
 * e os dados antigos são ignorados em vez de rebentarem a app.
 */
const KEY = 'setemei:v1';

export async function loadJSON<T>(): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // armazenamento indisponível ou corrompido: começa do zero
  }
}

export async function saveJSON(value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Sem armazenamento (ex.: modo privado no browser). O jogo continua a funcionar.
  }
}
