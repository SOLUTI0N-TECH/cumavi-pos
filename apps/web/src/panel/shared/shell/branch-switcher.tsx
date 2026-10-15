'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@cumavi-pos/ui';
import { ChevronDown, MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';

/** Active branch (`x-branch-id`): only the branches the member may use (PAN-R2). */
export function BranchSwitcher() {
  const t = useTranslations('panel.shell');
  const { branches, branch, selectBranch } = useActiveBusiness();

  const label = (
    <>
      <MapPin className="size-4 shrink-0 text-secondary" />
      <span className="sr-only">{t('branch')}: </span>
      <span className="truncate">{branch ? branch.name : t('noBranches')}</span>
    </>
  );

  if (branches.length <= 1) {
    return <div className="flex min-w-0 items-center gap-2 text-[15px] font-semibold">{label}</div>;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-10 min-w-0 items-center gap-2 rounded-full border border-border-soft px-4 text-[15px] font-semibold transition hover:border-ink">
        {label}
        <ChevronDown className="size-4 shrink-0 text-secondary" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{t('branch')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={branch?.id} onValueChange={selectBranch}>
          {branches.map((option) => (
            <DropdownMenuRadioItem key={option.id} value={option.id}>
              <span className="w-8 text-[13px] font-bold text-secondary">{option.code}</span>
              {option.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
