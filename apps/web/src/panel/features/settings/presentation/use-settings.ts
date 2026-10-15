'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { settingsRepository } from '../data';
import type { BusinessProfilePatch, BusinessSettings } from '../domain/business-profile';

function useRepository() {
  const { api, business } = useActiveBusiness();
  return { repository: useMemo(() => settingsRepository(api, business.id), [api, business.id]), businessId: business.id };
}

export function useBusinessProfile() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.profile(businessId), queryFn: () => repository.getProfile() });
}

/** Saves the profile and keeps the session's copy (name, slug, logo) in sync. */
export function useUpdateProfile() {
  const { repository, businessId } = useRepository();
  const { updateBusiness } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: BusinessProfilePatch) => repository.updateProfile(patch),
    onSuccess: (profile) => {
      queryClient.setQueryData(panelKeys.profile(businessId), profile);
      updateBusiness(businessId, { name: profile.name, slug: profile.slug, logoUrl: profile.logoUrl });
    },
  });
}

export function useUploadLogo() {
  const { repository } = useRepository();
  return useMutation({ mutationFn: (file: File) => repository.uploadLogo(file) });
}

export function useBusinessSettings() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.settings(businessId), queryFn: () => repository.getSettings() });
}

export function useUpdateSettings() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<BusinessSettings>) => repository.updateSettings(patch),
    onSuccess: (settings) => queryClient.setQueryData(panelKeys.settings(businessId), settings),
  });
}
