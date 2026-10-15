'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface BranchState {
  /** Last branch used in each business, keyed by business id. */
  selected: Record<string, string>;
  select: (businessId: string, branchId: string) => void;
}

/** The panel reopens on the branch the person used last (PAN-R2). */
export const useBranchStore = create<BranchState>()(
  persist(
    (set, get) => ({
      selected: {},
      select: (businessId, branchId) =>
        set({ selected: { ...get().selected, [businessId]: branchId } }),
    }),
    {
      name: 'cumavi.panel.branch',
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
);
