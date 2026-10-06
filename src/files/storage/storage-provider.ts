export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

/**
 * Dónde viven los bytes de los archivos. Hoy disco local; después
 * Cloudflare R2 / S3 sin tocar los módulos que suben archivos.
 */
export interface StorageProvider {
  /** Nombre guardado en `files.provider`. */
  readonly name: string;
  put(key: string, data: Buffer, mimeType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
}
