'use client';

import { cn } from '@cumavi-pos/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface SectionTab {
  key: string;
  href: string;
  label: string;
}

/**
 * Pill links between the sub-sections of a page (Configuración, Productos).
 * The tab with the longest href that prefixes the URL is the active one, so
 * `/productos/categorias/` does not also light up `/productos/`.
 */
export function SectionTabs({ label, tabs }: { label: string; tabs: readonly SectionTab[] }) {
  const pathname = usePathname();
  // A tab may carry the filters of the page (`?rango=7d`); only its path decides.
  const base = (href: string) => href.split('?')[0]!.replace(/\/$/, '');
  const active = tabs
    .filter((tab) => pathname === base(tab.href) || pathname.startsWith(`${base(tab.href)}/`))
    .sort((a, b) => base(b.href).length - base(a.href).length)[0]?.key;

  return (
    <nav aria-label={label} className="scroll-row -mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? 'page' : undefined}
          className={cn(
            'inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap transition-colors',
            tab.key === active
              ? 'border-ink bg-ink text-white'
              : 'border-border-soft bg-surface text-ink-soft hover:border-ink hover:text-primary',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
