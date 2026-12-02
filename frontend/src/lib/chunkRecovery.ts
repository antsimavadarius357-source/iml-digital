import { lazy, type ComponentType } from 'react';

const CHUNK_RELOAD_KEY = 'iml_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

/**
 * Détecte une erreur de chargement de module JS/CSS périmé après un nouveau déploiement.
 */
export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|Unable to preload CSS|Expected a JavaScript-or-Wasm module script/i.test(
    msg
  );
}

/**
 * Recharge automatiquement la page (au plus une fois toutes les 15s) pour récupérer
 * le dernier index.html et les nouveaux fichiers Vite déployés sur Vercel.
 */
export function reloadOnceForChunkUpdate(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Enveloppe React.lazy pour recharger proprement la page en cas de chunk expiré.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      if (isChunkLoadError(err) && reloadOnceForChunkUpdate()) {
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    }
  });
}
