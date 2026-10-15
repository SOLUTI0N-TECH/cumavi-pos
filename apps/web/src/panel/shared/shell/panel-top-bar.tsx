'use client';

import { AccountMenu } from './account-menu';
import { PanelBrand } from './panel-brand';

/** Top bar of the pages outside a business: business list, my account, access screens. */
export function PanelTopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-divider bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
        <PanelBrand />
        <AccountMenu />
      </div>
    </header>
  );
}
