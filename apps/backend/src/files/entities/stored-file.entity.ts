import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';

export type FilePurpose =
  'logo' | 'banner' | 'avatar' | 'product_image' | 'payment_qr' | 'cash_photo';

export type FileVisibility = 'public' | 'private';

/** Metadatos de cada archivo subido; las entidades guardan `file_id`. */
@Entity({ name: 'files' })
@Unique('UQ_files_provider_key', ['provider', 'storage_key'])
@Index('IDX_files_business', ['business_id'])
export class StoredFile extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  business_id: string | null;

  @Column({ type: 'uuid' })
  owner_user_id: string;

  @Column({ type: 'varchar', length: 20 })
  provider: string;

  @Column({ type: 'varchar', length: 500 })
  storage_key: string;

  @Column({ type: 'varchar', length: 100 })
  mime_type: string;

  @Column({ type: 'integer' })
  size_bytes: number;

  /** Miniatura (320 px) de las imágenes procesadas; null si no tiene. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  thumb_storage_key: string | null;

  @Column({ type: 'integer', nullable: true })
  width: number | null;

  @Column({ type: 'integer', nullable: true })
  height: number | null;

  @Column({ type: 'char', length: 64 })
  sha256: string;

  @Column({ type: 'varchar', length: 30 })
  purpose: FilePurpose;

  @Column({ type: 'varchar', length: 10, default: 'public' })
  visibility: FileVisibility;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;
}
