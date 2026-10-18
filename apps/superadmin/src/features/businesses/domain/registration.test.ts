import { beforeEach, describe, expect, it } from 'vitest';

import { mockAdminAuditLog, resetMockAdminAudit } from '@/features/audit/data/demo-audit';
import { demoBusinesses } from '../data/demo-businesses';
import { MockBusinessesRepository } from '../data/mock-businesses-repository';
import {
  emptyRegistration,
  isExpired,
  normalizeMobile,
  registrationInput,
  slugify,
  slugProblem,
  validateRegistration,
  withName,
  withType,
} from './registration';

const noDelay = async () => {};
const ana = { id: 'admin-1', name: 'Ana Vargas' };

const filled = () =>
  withType(
    {
      ...withName(emptyRegistration(), 'Farmacia Santa Rita'),
      department: 'la_paz' as const,
      city: 'El Alto',
      ownerPhone: '7123 4567',
      ownerName: ' Rita   Mamani ',
    },
    'other',
  );

beforeEach(() => resetMockAdminAudit());

describe('registration rules (NEG-R1 to NEG-R4)', () => {
  it('builds the link from the name and rejects reserved words', () => {
    expect(slugify('Panadería La Espiga  #1')).toBe('panaderia-la-espiga-1');
    expect(slugProblem('panel')).toBe('slugReserved');
    expect(slugProblem('ab')).toBe('invalidSlug');
    expect(slugProblem('tienda--rosa')).toBe('invalidSlug');
    expect(slugProblem('tienda-rosa')).toBeNull();
  });

  it('follows the name until the link is typed by hand', () => {
    const typed = { ...withName(emptyRegistration(), 'Kanta'), slug: 'kanta-belleza', slugEdited: true };
    expect(withName(typed, 'Kanta Belleza Sucre').slug).toBe('kanta-belleza');
    expect(withName(emptyRegistration(), 'Kanta Belleza').slug).toBe('kanta-belleza');
  });

  it('presets three suggested categories per type', () => {
    expect(withType(emptyRegistration(), 'hardware').categories).toEqual(['Herramientas', 'Construcción', 'Electricidad']);
  });

  it('flags every missing field with the backend code', () => {
    expect(validateRegistration({ ...emptyRegistration(), paymentMethods: [], taxId: '12' })).toMatchObject({
      name: 'businessNameTooShort',
      type: 'businessTypeRequired',
      department: 'departmentRequired',
      city: 'cityRequired',
      taxId: 'invalidTaxId',
      slug: 'invalidSlug',
      categories: 'salesCategoryRequired',
      paymentMethods: 'paymentMethodRequired',
      ownerPhone: 'invalidMobileNumber',
      ownerName: 'fullNameRequired',
    });
    expect(validateRegistration(filled())).toEqual({});
    expect(registrationInput(filled())).toMatchObject({
      slug: 'farmacia-santa-rita',
      taxId: null,
      categories: ['General'],
      owner: { phone: '+59171234567', name: 'Rita Mamani' },
      note: null,
    });
    expect(normalizeMobile('+591 6000-1122')).toBe('+59160001122');
    expect(normalizeMobile('2245678')).toBeNull();
  });
});

describe('assisted registration in the demo (BP6, BP7)', () => {
  it('creates the business without an owner, with a 7-day invitation, and logs it', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay, ana);
    const created = await repository.create({ ...registrationInput(filled()), note: 'Visita en la feria 16 de Julio.' });
    expect(created).toMatchObject({ status: 'active', owner: { id: null, displayName: 'Rita Mamani' }, metrics: { branches: 1 } });
    const days = (Date.parse(created.ownerInvitation!.expiresAt) - Date.parse(created.ownerInvitation!.createdAt)) / 86_400_000;
    expect(days).toBe(7);
    expect(isExpired(created.ownerInvitation!, Date.now())).toBe(false);
    expect((await repository.listNotes(created.id))[0]).toMatchObject({ text: 'Visita en la feria 16 de Julio.', authorName: 'Ana Vargas' });
    expect(mockAdminAuditLog().at(-1)).toMatchObject({ action: 'business.created', targetName: 'Farmacia Santa Rita', to: 'Rita Mamani' });
    expect((await repository.list({ q: 'santa rita', page: 1, limit: 5 })).items[0]?.ownerInvitation?.name).toBe('Rita Mamani');
  });

  it('keeps links unique and renews only pending invitations', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay, ana);
    await expect(repository.create({ ...registrationInput(filled()), slug: 'illimani-store' })).rejects.toMatchObject({ code: 'slugTaken' });
    await expect(repository.renewOwnerInvitation('business-illimani')).rejects.toMatchObject({ code: 'invitationNotFound' });
    const created = await repository.create(registrationInput(filled()));
    const renewed = await repository.renewOwnerInvitation(created.id);
    expect(renewed.ownerInvitation!.expiresAt >= created.ownerInvitation!.expiresAt).toBe(true);
  });

  it('adds notes newest first and rejects empty ones', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay, ana);
    await repository.addNote('business-illimani', 'Confirmó la capacitación para el jueves.');
    const notes = await repository.listNotes('business-illimani');
    expect(notes[0]).toMatchObject({ text: 'Confirmó la capacitación para el jueves.', authorName: 'Ana Vargas' });
    expect(notes.length).toBe(3);
    await expect(repository.addNote('business-illimani', '   ')).rejects.toMatchObject({ code: 'noteRequired' });
  });
});
