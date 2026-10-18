'use client';

import { BUSINESS_TYPES, type BusinessType, DEPARTMENTS, type Department, isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  Chip,
  cn,
  Field,
  fieldMessageId,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '@cumavi-pos/ui';
import { ArrowLeft, CheckCircle2, MessageCircle, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { adminConfig } from '@/shared/config';
import { whatsappUrl } from '@/shared/search';
import { useErrorText } from '@/shared/use-error-text';
import type { AdminBusinessDetail } from '../domain/admin-business';
import {
  emptyRegistration,
  NOTE_MAX,
  REGISTRATION_PAYMENT_METHODS,
  type RegistrationDraft,
  type RegistrationErrors,
  registrationInput,
  suggestedCategories,
  validateRegistration,
  withName,
  withType,
} from '../domain/registration';
import { useInvitationMessage } from './owner-card';
import { useCreateBusiness } from './use-businesses';

/** /negocios/nuevo (A3, BP6): the team registers a business and invites its owner. */
export function RegisterBusinessView() {
  const [created, setCreated] = useState<AdminBusinessDetail | null>(null);
  return created ? (
    <Registered business={created} onAnother={() => setCreated(null)} />
  ) : (
    <RegistrationForm onCreated={setCreated} />
  );
}

function RegistrationForm({ onCreated }: { onCreated: (business: AdminBusinessDetail) => void }) {
  const t = useTranslations('registration');
  const catalogs = useTranslations('catalogs');
  const common = useTranslations('common');
  const errorText = useErrorText();
  const create = useCreateBusiness();
  const [draft, setDraft] = useState<RegistrationDraft>(emptyRegistration);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<RegistrationErrors>({});
  const [custom, setCustom] = useState('');
  const errors = { ...(submitted ? validateRegistration(draft) : {}), ...serverErrors };
  const set = (changes: Partial<RegistrationDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setServerErrors({});
  };
  const message = (key: keyof RegistrationDraft) => (errors[key] ? errorText(errors[key]) : undefined);
  const storeHost = adminConfig.webUrl.replace(/^https?:\/\//, '');
  const suggestions = draft.type ? suggestedCategories(draft.type) : [];
  const extra = draft.categories.filter((category) => !suggestions.includes(category));

  const toggleCategory = (category: string) =>
    set({
      categories: draft.categories.includes(category)
        ? draft.categories.filter((candidate) => candidate !== category)
        : [...draft.categories, category],
    });

  function addCustom() {
    const name = custom.trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (!draft.categories.some((category) => category.toLowerCase() === name.toLowerCase())) {
      set({ categories: [...draft.categories, name.slice(0, 40)] });
    }
    setCustom('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(validateRegistration(draft)).length > 0) {
      toast.error(t('fixErrors'));
      return;
    }
    try {
      const business = await create.mutateAsync(registrationInput(draft));
      toast.success(t('created', { name: business.name }));
      onCreated(business);
    } catch (error) {
      const code = isApiError(error) ? error.code : null;
      if (code === 'slugTaken' || code === 'slugReserved' || code === 'invalidSlug') setServerErrors({ slug: code });
      else if (code === 'invalidMobileNumber') setServerErrors({ ownerPhone: code });
      else toast.error(errorText(error));
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 pb-24">
      <div>
        <Link href="/negocios" className="mb-4 inline-flex items-center gap-2 text-[15px] font-semibold text-secondary hover:text-primary">
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <PageHeader title={t('title')} description={t('description')} />
      </div>

      <Card>
        <CardHeader title={t('businessTitle')} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field htmlFor="reg-name" label={t('name')} error={message('name')}>
            <Input
              id="reg-name"
              maxLength={80}
              autoFocus
              value={draft.name}
              invalid={Boolean(errors.name)}
              aria-describedby={fieldMessageId('reg-name')}
              onChange={(event) => setDraft((current) => withName(current, event.target.value))}
            />
          </Field>
          <Field htmlFor="reg-type" label={t('type')} hint={t('typeHint')} error={message('type')}>
            <Select
              id="reg-type"
              value={draft.type}
              invalid={Boolean(errors.type)}
              onChange={(event) => setDraft((current) => withType(current, event.target.value as BusinessType))}
            >
              <option value="" disabled>
                {t('chooseType')}
              </option>
              {BUSINESS_TYPES.map((type) => (
                <option key={type} value={type}>
                  {catalogs(`businessTypes.${type}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="reg-department" label={t('department')} error={message('department')}>
            <Select
              id="reg-department"
              value={draft.department}
              invalid={Boolean(errors.department)}
              onChange={(event) => set({ department: event.target.value as Department })}
            >
              <option value="" disabled>
                {t('chooseDepartment')}
              </option>
              {DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {catalogs(`departments.${department}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="reg-city" label={t('city')} error={message('city')}>
            <Input id="reg-city" maxLength={60} value={draft.city} invalid={Boolean(errors.city)} onChange={(event) => set({ city: event.target.value })} />
          </Field>
          <Field htmlFor="reg-tax" label={t('taxId')} hint={t('taxIdHint')} error={message('taxId')}>
            <Input id="reg-tax" inputMode="numeric" maxLength={15} value={draft.taxId} invalid={Boolean(errors.taxId)} onChange={(event) => set({ taxId: event.target.value })} />
          </Field>
          <Field htmlFor="reg-slug" label={t('slug')} hint={t('slugHint', { host: storeHost })} error={message('slug')}>
            <Input
              id="reg-slug"
              maxLength={40}
              value={draft.slug}
              invalid={Boolean(errors.slug)}
              onChange={(event) => set({ slug: event.target.value.toLowerCase(), slugEdited: true })}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title={t('setupTitle')} description={t('setupHint')} />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-semibold">{t('categories')}</legend>
          {!draft.type ? (
            <p className="text-sm text-secondary">{t('chooseTypeFirst')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {[...suggestions, ...extra].map((category) => (
                <Chip key={category} className="h-9 text-sm" selected={draft.categories.includes(category)} onClick={() => toggleCategory(category)}>
                  {category}
                  {extra.includes(category) && <X className="ml-1 size-3.5" aria-label={t('removeCategory', { name: category })} />}
                </Chip>
              ))}
            </div>
          )}
          <div className="flex max-w-md gap-2">
            <Input
              aria-label={t('newCategory')}
              placeholder={t('newCategory')}
              maxLength={40}
              className="h-10"
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addCustom();
                }
              }}
            />
            <Button variant="secondary" size="sm" className="h-10 shrink-0" onClick={addCustom}>
              <Plus className="size-4" />
              {t('addCategory')}
            </Button>
          </div>
          {errors.categories && (
            <p role="alert" className="text-[13px] text-error-text">
              {errorText(errors.categories)}
            </p>
          )}
        </fieldset>
        <fieldset className="mt-5 flex flex-col gap-3">
          <legend className="mb-2 text-sm font-semibold">{t('paymentMethods')}</legend>
          <div className="flex flex-wrap gap-2">
            {REGISTRATION_PAYMENT_METHODS.map((method) => (
              <Chip
                key={method}
                className="h-9 text-sm"
                selected={draft.paymentMethods.includes(method)}
                onClick={() =>
                  set({
                    paymentMethods: draft.paymentMethods.includes(method)
                      ? draft.paymentMethods.filter((candidate) => candidate !== method)
                      : [...draft.paymentMethods, method],
                  })
                }
              >
                {catalogs(`paymentMethods.${method}`)}
              </Chip>
            ))}
          </div>
          {errors.paymentMethods && (
            <p role="alert" className="text-[13px] text-error-text">
              {errorText(errors.paymentMethods)}
            </p>
          )}
        </fieldset>
      </Card>

      <Card>
        <CardHeader title={t('ownerTitle')} description={t('ownerHint')} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field htmlFor="reg-phone" label={t('ownerPhone')} hint={t('ownerPhoneHint')} error={message('ownerPhone')}>
            <Input
              id="reg-phone"
              inputMode="tel"
              autoComplete="off"
              value={draft.ownerPhone}
              invalid={Boolean(errors.ownerPhone)}
              onChange={(event) => set({ ownerPhone: event.target.value })}
            />
          </Field>
          <Field htmlFor="reg-owner" label={t('ownerName')} hint={t('ownerNameHint')} error={message('ownerName')}>
            <Input
              id="reg-owner"
              maxLength={80}
              autoComplete="off"
              value={draft.ownerName}
              invalid={Boolean(errors.ownerName)}
              onChange={(event) => set({ ownerName: event.target.value })}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <Field htmlFor="reg-note" label={t('note')} hint={t('noteHint')} error={message('note')}>
          <Textarea id="reg-note" rows={3} maxLength={NOTE_MAX} value={draft.note} onChange={(event) => set({ note: event.target.value })} />
        </Field>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1280px] items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <span className={cn('mr-auto text-sm text-secondary', !draft.name && 'invisible')}>
            {t('summary', { name: draft.name || '—', host: storeHost, slug: draft.slug || '…' })}
          </span>
          <Link href="/negocios" className="text-sm font-semibold text-secondary hover:text-primary">
            {common('cancel')}
          </Link>
          <Button type="submit" loading={create.isPending}>
            {t('submit')}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** After registering: send the owner the invitation by WhatsApp. */
function Registered({ business, onAnother }: { business: AdminBusinessDetail; onAnother: () => void }) {
  const t = useTranslations('registration.done');
  const message = useInvitationMessage();
  const whatsapp = whatsappUrl(business.ownerInvitation?.phone);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-10 text-center">
      <CheckCircle2 className="size-12 text-success" />
      <h1 className="text-2xl font-bold">{t('title', { name: business.name })}</h1>
      <p className="text-[15px] text-secondary">
        {t('message', { owner: business.ownerInvitation?.name ?? business.owner.displayName })}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {whatsapp && (
          <a href={`${whatsapp}?text=${encodeURIComponent(message(business))}`} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary')}>
            <MessageCircle className="size-4" />
            {t('share')}
          </a>
        )}
        <Link href={`/negocios/${business.id}`} className={buttonClasses('secondary')}>
          {t('open')}
        </Link>
        <Button variant="ghost" onClick={onAnother}>
          {t('another')}
        </Button>
      </div>
    </div>
  );
}
