import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
import nodeFs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';

const supabaseUrl = env.SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
const BUCKET_NAME = env.SUPABASE_STORAGE_BUCKET || 'iml-documents';

let supabase: SupabaseClient | null = null;
let bucketInitialized = false;

if (supabaseUrl && supabaseKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    console.log(`[STORAGE] Supabase Storage client initialisé avec succès pour l'URL : ${supabaseUrl}`);
  } catch (err) {
    console.error('[STORAGE] Erreur initialisation client Supabase Storage :', err);
  }
} else {
  console.log('[STORAGE] Supabase Storage non configuré (mode stockage local disque uniquement).');
}

/** Vérifie si Supabase Storage est actif */
export function isCloudStorageEnabled(): boolean {
  return !!supabase;
}

/** Assure que le bucket de stockage existe dans Supabase */
export async function ensureBucket(): Promise<boolean> {
  if (!supabase) return false;
  if (bucketInitialized) return true;

  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = buckets?.some((b) => b.name === BUCKET_NAME);
    if (!exists) {
      const { error } = await supabase.storage.createBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: 20 * 1024 * 1024, // 20 Mo max
      });
      if (error && !error.message.includes('already exists')) {
        console.warn(`[STORAGE] Avertissement création bucket ${BUCKET_NAME} :`, error.message);
      }
    }
    bucketInitialized = true;
    return true;
  } catch (err: any) {
    console.warn(`[STORAGE] Erreur vérification bucket ${BUCKET_NAME} :`, err?.message);
    bucketInitialized = true; // Éviter de retester en boucle
    return false;
  }
}

/**
 * Sauvegarde un fichier dans Supabase Storage (en plus du disque local).
 */
export async function uploadToCloudStorage(
  fileKey: string,
  buffer: Buffer,
  mimeType?: string
): Promise<string | null> {
  if (!supabase) return null;

  try {
    await ensureBucket();
    const cleanKey = path.basename(fileKey);
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(cleanKey, buffer, {
        contentType: mimeType || 'application/octet-stream',
        upsert: true,
      });

    if (error) {
      console.error(`[STORAGE] Échec téléversement cloud (${cleanKey}) :`, error.message);
      return null;
    }

    console.log(`[STORAGE] Fichier ${cleanKey} synchronisé avec succès sur Supabase Storage.`);
    return data?.path || cleanKey;
  } catch (err: any) {
    console.error(`[STORAGE] Erreur inattendue téléversement cloud :`, err?.message);
    return null;
  }
}

/**
 * Récupère un fichier depuis Supabase Storage si absent du disque local.
 * S'il est présent sur Supabase, il est automatiquement recopié sur le disque local pour les lectures suivantes.
 */
export async function ensureLocalFile(
  fileKey: string,
  uploadDir: string
): Promise<string | null> {
  const cleanKey = path.basename(fileKey);
  const localPath = path.join(uploadDir, cleanKey);

  // 1. Déjà présent sur le disque local ?
  if (nodeFs.existsSync(localPath)) {
    return localPath;
  }

  // 2. Si absent et Supabase est actif, tenter de le rapatrier depuis le cloud
  if (supabase) {
    try {
      console.log(`[STORAGE] Fichier absent localement, tentative de récupération cloud : ${cleanKey}...`);
      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .download(cleanKey);

      if (error || !data) {
        console.warn(`[STORAGE] Fichier introuvable dans Supabase Storage (${cleanKey}) :`, error?.message);
        return null;
      }

      // Écriture du buffer sur le disque local
      const arrayBuffer = await data.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      await fs.writeFile(localPath, buffer);
      console.log(`[STORAGE] Fichier ${cleanKey} récupéré depuis Supabase Storage et mis en cache local (${buffer.length} octets).`);
      return localPath;
    } catch (err: any) {
      console.error(`[STORAGE] Erreur rapatriement cloud ${cleanKey} :`, err?.message);
      return null;
    }
  }

  return null;
}

/**
 * Supprime un fichier de Supabase Storage.
 */
export async function deleteFromCloudStorage(fileKey: string): Promise<void> {
  if (!supabase) return;
  try {
    const cleanKey = path.basename(fileKey);
    await supabase.storage.from(BUCKET_NAME).remove([cleanKey]);
  } catch (err: any) {
    console.warn(`[STORAGE] Erreur suppression cloud ${fileKey} :`, err?.message);
  }
}
