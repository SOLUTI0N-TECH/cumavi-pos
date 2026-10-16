'use client';

import { Menu } from 'lucide-react';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { cn } from './lib/cn';
import { Sheet } from './sheet';

interface AppShellContextValue {
  /** Closes the menu sheet on phones; call it when a navigation link is clicked. */
  closeNavigation: () => void;
}

const AppShellContext = createContext<AppShellContextValue>({ closeNavigation: () => {} });

export function useAppShell(): AppShellContextValue {
  return useContext(AppShellContext);
}

export interface AppShellProps {
  /** Brand, navigation and anything else for the left column. */
  sidebar: ReactNode;
  /** Right part of the top bar: switchers, search, account menu. */
  topbar: ReactNode;
  children: ReactNode;
  menuLabel: string;
  closeMenuLabel: string;
}

/**
 * Layout of the admin panels: fixed sidebar on desktop, a menu sheet on
 * phones, sticky top bar and a centered content column.
 */
export function AppShell({ sidebar, topbar, children, menuLabel, closeMenuLabel }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const context = useMemo(() => ({ closeNavigation: () => setMenuOpen(false) }), []);

  return (
    <AppShellContext.Provider value={context}>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-divider bg-surface lg:flex print:hidden">
          {sidebar}
        </aside>
        <Sheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
          title={menuLabel}
          closeLabel={closeMenuLabel}
          side="left"
          hideTitle
        >
          <div className="flex flex-col">{sidebar}</div>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-divider bg-surface/95 px-4 backdrop-blur sm:px-6 print:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={menuLabel}
              className="flex size-10 items-center justify-center rounded-md border border-divider text-primary transition hover:bg-surface-muted lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-3">{topbar}</div>
          </header>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">
            {children}
          </main>
        </div>
      </div>
    </AppShellContext.Provider>
  );
}

/** Group of navigation links with an optional small title. */
export function SidebarSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 py-2">
      {title && (
        <span className="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-placeholder">
          {title}
        </span>
      )}
      {children}
    </div>
  );
}

/** Class names of a sidebar link; the app renders its own router link. */
export function navItemClasses(active: boolean): string {
  return cn(
    'flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold transition-colors',
    active ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted hover:text-primary',
  );
}
