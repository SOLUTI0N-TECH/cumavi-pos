import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { envs } from '../../config/envs.config';
import { StorageProvider } from './storage-provider';

/** Archivos en disco bajo `UPLOADS_DIR`, servidos en `/uploads/*`. */
@Injectable()
export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local';
  private readonly logger = new Logger(LocalStorageProvider.name);
  private readonly root = path.resolve(process.cwd(), envs.UPLOADS_DIR);

  async put(key: string, data: Buffer): Promise<void> {
    const filePath = this.resolve(key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, data);
  }

  async delete(key: string): Promise<void> {
    try {
      await fs.promises.unlink(this.resolve(key));
    } catch (error) {
      this.logger.warn(`Could not delete ${key}: ${(error as Error).message}`);
    }
  }

  publicUrl(key: string): string {
    return `${envs.PUBLIC_BASE_URL.replace(/\/$/, '')}/uploads/${key}`;
  }

  /** Evita que una clave salga de la carpeta de uploads. */
  private resolve(key: string): string {
    const filePath = path.resolve(this.root, key);
    if (!filePath.startsWith(this.root + path.sep)) {
      throw new Error(`Invalid storage key: ${key}`);
    }
    return filePath;
  }
}
