import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentSequence, DocumentType } from './document-sequence.entity';

const DISPLAY_PREFIX: Record<DocumentType, string> = {
  sale: '#',
  sale_return: 'D-',
  order: '#',
  purchase_order: 'OC-',
  transfer: 'TR-',
  inventory_count: 'CI-',
};

/** Número para mostrar: `#0019`, `D-0001`, `OC-0001`; ventas con código de sucursal si hay varias. */
export function formatDocumentNumber(
  docType: DocumentType,
  value: number,
  branchCode?: string,
): string {
  const padded = String(value).padStart(4, '0');
  if (docType === 'sale' && branchCode) {
    return `${branchCode}-${padded}`;
  }
  return `${DISPLAY_PREFIX[docType]}${padded}`;
}

@Injectable()
export class DocumentSequenceService {
  constructor(
    @InjectRepository(DocumentSequence)
    private readonly sequences: Repository<DocumentSequence>,
  ) {}

  /**
   * Reserva el siguiente número. Llamar dentro de la transacción del
   * documento: la fila queda bloqueada hasta el commit, y si la transacción
   * falla el número se libera.
   */
  async next(
    businessId: string,
    docType: DocumentType,
    scopeId: string,
    start = 1,
  ): Promise<number> {
    const rows: Array<{ value: string }> = await this.sequences.query(
      `INSERT INTO document_sequences (business_id, doc_type, scope_id, next_value, updated_at)
       VALUES ($1, $2, $3, $4::bigint + 1, now())
       ON CONFLICT (business_id, doc_type, scope_id)
       DO UPDATE SET next_value = document_sequences.next_value + 1, updated_at = now()
       RETURNING next_value - 1 AS value`,
      [businessId, docType, scopeId, start],
    );
    return Number(rows[0].value);
  }
}
