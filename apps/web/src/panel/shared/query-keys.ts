/**
 * TanStack Query keys of the panel, all under the business id, so a change in
 * one business never refreshes another and leaving a business drops its cache.
 */
export const panelKeys = {
  business: (businessId: string) => ['panel', businessId] as const,
  profile: (businessId: string) => ['panel', businessId, 'profile'] as const,
  settings: (businessId: string) => ['panel', businessId, 'settings'] as const,
  branches: (businessId: string) => ['panel', businessId, 'branches'] as const,
  branch: (businessId: string, branchId: string) => ['panel', businessId, 'branches', branchId] as const,
  roles: (businessId: string) => ['panel', businessId, 'roles'] as const,
};
