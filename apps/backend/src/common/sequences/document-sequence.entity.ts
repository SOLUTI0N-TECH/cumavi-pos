import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export type DocumentType =
  | 'sale'
  | 'sale_return'
  | 'order'
  | 'purchase_order'
  | 'transfer'
  | 'inventory_count';

/**
 * Siguiente número por negocio, tipo de documento y alcance (sucursal o
 * negocio). Se incrementa con un único UPSERT dentro de la transacción del
 * documento: sin números repetidos ni huecos.
 */
@Entity({ name: 'document_sequences' })
export class DocumentSequence {
  @PrimaryColumn('uuid')
  business_id: string;

  @PrimaryColumn({ type: 'varchar', length: 32 })
  doc_type: DocumentType;

  @PrimaryColumn('uuid')
  scope_id: string;

  @Column({ type: 'bigint' })
  next_value: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
