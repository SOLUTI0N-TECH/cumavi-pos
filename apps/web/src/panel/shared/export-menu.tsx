'use client';

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, buttonClasses } from '@cumavi-pos/ui';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { CSV_TYPE, downloadFile, type Sheet, toCsv, toXlsx, XLSX_TYPE } from './spreadsheet';
import { useErrorText } from './use-error-text';

/**
 * "Exportar" with CSV (the first table) and Excel (every table, one sheet
 * each). `fileName` has no extension; the date of today is added.
 */
export function ExportMenu({
  fileName,
  sheets,
  disabled = false,
}: {
  fileName: string;
  sheets: () => Sheet[] | Promise<Sheet[]>;
  disabled?: boolean;
}) {
  const t = useTranslations('panel.export');
  const errorText = useErrorText();
  const name = `${fileName}-${new Date().toISOString().slice(0, 10)}`;

  async function save(format: 'csv' | 'xlsx') {
    try {
      const built = await sheets();
      if (format === 'csv') downloadFile(`${name}.csv`, toCsv(built[0]!), CSV_TYPE);
      else downloadFile(`${name}.xlsx`, toXlsx(built) as BlobPart, XLSX_TYPE);
      toast.success(t('done'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={disabled} className={buttonClasses('secondary', 'sm')}>
        <Download className="size-4" />
        {t('label')}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => save('xlsx')}>
          <FileSpreadsheet className="size-4" />
          {t('excel')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => save('csv')}>
          <FileText className="size-4" />
          {t('csv')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
