import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'crypto';
import { In, IsNull, Repository } from 'typeorm';
import { AppError, notFound, unprocessable } from '../common/errors/app-error';
import { detectImage } from './file-signature';
import { processImage } from './image-processor';
import {
  FilePurpose,
  FileVisibility,
  StoredFile,
} from './entities/stored-file.entity';
import { STORAGE_PROVIDER } from './storage/storage-provider';
import type { StorageProvider } from './storage/storage-provider';

import type { BufferedFile } from '../common/interceptors/fastify-multipart.interceptor';

export type { BufferedFile };

export interface UploadImageInput {
  file: BufferedFile | undefined;
  ownerUserId: string;
  businessId?: string | null;
  purpose: FilePurpose;
  visibility?: FileVisibility;
  /** Redimensiona a WebP (1280 px) y guarda una miniatura (320 px). */
  process?: boolean;
}

export interface FileDto {
  id: string;
  url: string;
  thumbUrl: string | null;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class FilesService {
  constructor(
    @InjectRepository(StoredFile)
    private readonly files: Repository<StoredFile>,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
  ) {}

  async uploadImage(input: UploadImageInput): Promise<StoredFile> {
    const { file } = input;
    if (!file || !file.buffer?.length) {
      throw unprocessable('validationFailed', 'File is required');
    }
    if (file.truncated || file.buffer.length > MAX_IMAGE_BYTES) {
      throw new AppError(
        'fileTooLarge',
        HttpStatus.PAYLOAD_TOO_LARGE,
        'Image size exceeds 5 MB',
      );
    }
    const detected = detectImage(file.buffer);
    if (!detected) {
      throw new AppError(
        'unsupportedFileType',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'Only JPG, PNG or WebP images are allowed',
      );
    }

    const folder = input.businessId ?? `users/${input.ownerUserId}`;
    const base = `${folder}/${input.purpose}/${randomUUID()}`;

    let stored = {
      key: `${base}.${detected.extension}`,
      buffer: file.buffer,
      mimeType: detected.mimeType,
      width: null as number | null,
      height: null as number | null,
      thumbKey: null as string | null,
    };
    if (input.process) {
      const { main, thumb } = await this.processOrReject(file.buffer);
      stored = {
        key: `${base}.webp`,
        buffer: main.buffer,
        mimeType: 'image/webp',
        width: main.width,
        height: main.height,
        thumbKey: `${base}_thumb.webp`,
      };
      await this.storage.put(stored.thumbKey!, thumb.buffer, 'image/webp');
    }
    await this.storage.put(stored.key, stored.buffer, stored.mimeType);

    return this.files.save(
      this.files.create({
        business_id: input.businessId ?? null,
        owner_user_id: input.ownerUserId,
        provider: this.storage.name,
        storage_key: stored.key,
        thumb_storage_key: stored.thumbKey,
        mime_type: stored.mimeType,
        size_bytes: stored.buffer.length,
        width: stored.width,
        height: stored.height,
        sha256: createHash('sha256').update(stored.buffer).digest('hex'),
        purpose: input.purpose,
        visibility: input.visibility ?? 'public',
      }),
    );
  }

  private async processOrReject(buffer: Buffer) {
    try {
      return await processImage(buffer);
    } catch {
      // Cabecera válida pero imagen corrupta.
      throw new AppError(
        'unsupportedFileType',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'The image could not be read',
      );
    }
  }

  /**
   * Archivo que el usuario puede asociar: subido por él o del mismo negocio.
   * Lanza `fileNotFound` si no existe o no le pertenece.
   */
  async findAttachable(
    fileId: string,
    owner: { userId: string; businessId?: string | null },
  ): Promise<StoredFile> {
    const file = await this.files.findOne({
      where: [
        { id: fileId, owner_user_id: owner.userId },
        ...(owner.businessId
          ? [{ id: fileId, business_id: owner.businessId }]
          : []),
      ],
    });
    if (!file) {
      throw notFound('fileNotFound', 'File not found', { fileId });
    }
    return file;
  }

  /** Mueve un archivo subido antes del registro al negocio recién creado. */
  async assignToBusiness(fileId: string, businessId: string): Promise<void> {
    await this.files.update(
      { id: fileId, business_id: IsNull() },
      { business_id: businessId },
    );
  }

  url(file: Pick<StoredFile, 'storage_key'>): string {
    return this.storage.publicUrl(file.storage_key);
  }

  thumbUrl(file: Pick<StoredFile, 'thumb_storage_key'>): string | null {
    return file.thumb_storage_key
      ? this.storage.publicUrl(file.thumb_storage_key)
      : null;
  }

  /** Archivos por id, para armar respuestas con url y miniatura. */
  async findByIds(ids: Array<string | null | undefined>) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return new Map<string, StoredFile>();
    const rows = await this.files.find({ where: { id: In(unique) } });
    return new Map(rows.map((row) => [row.id, row]));
  }

  /** `{fileId: url}` para armar respuestas sin N consultas. */
  async urlsByIds(ids: Array<string | null | undefined>) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return new Map<string, string>();
    const rows = await this.files.find({ where: { id: In(unique) } });
    return new Map(rows.map((row) => [row.id, this.url(row)]));
  }

  toDto(file: StoredFile): FileDto {
    return {
      id: file.id,
      url: this.url(file),
      thumbUrl: this.thumbUrl(file),
      mimeType: file.mime_type,
      sizeBytes: file.size_bytes,
      width: file.width,
      height: file.height,
    };
  }
}
