import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderProfileService } from './provider-profile.service.js';

const providerId = '123e4567-e89b-42d3-a456-426614174001';
const profileId = '123e4567-e89b-42d3-a456-426614174002';

describe('ProviderProfileService', () => {
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn> };
    providerProfile: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    providerProfileAudit: { create: ReturnType<typeof vi.fn> };
    $queryRaw: ReturnType<typeof vi.fn>;
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: ProviderProfileService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ role: 'PROVIDER', status: 'ACTIVE' }),
      },
      providerProfile: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        findFirst: vi.fn(),
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: profileId, isActive: true }),
        update: vi.fn().mockResolvedValue({ id: profileId, isActive: false }),
      },
      providerProfileAudit: { create: vi.fn().mockResolvedValue({}) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (operation: unknown) => {
        if (Array.isArray(operation)) return Promise.all(operation);
        return (operation as (tx: typeof prisma) => unknown)(prisma);
      }),
    };
    service = new ProviderProfileService(prisma as never);
  });

  it('returns only active public profiles and applies the requested filters', async () => {
    await service.listPublic({
      page: '2',
      pageSize: '5',
      category: 'TECHNOLOGY',
      mode: 'REMOTE',
      city: 'Campo Grande',
      state: 'MS',
      name: 'Redes',
    });

    expect(prisma.providerProfile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          user: { role: 'PROVIDER', status: 'ACTIVE' },
          serviceCategories: { has: 'TECHNOLOGY' },
          serviceModes: { has: 'REMOTE' },
          city: { equals: 'Campo Grande', mode: 'insensitive' },
          state: { equals: 'MS', mode: 'insensitive' },
          professionalName: { contains: 'Redes', mode: 'insensitive' },
        }),
        skip: 5,
        take: 5,
      }),
    );
    const publicSelection =
      prisma.providerProfile.findMany.mock.calls[0][0].select;
    expect(publicSelection).not.toHaveProperty('phone');
    expect(publicSelection).not.toHaveProperty('userId');
    expect(publicSelection).not.toHaveProperty('user');
  });

  it('rejects invalid search categories', async () => {
    await expect(service.listPublic({ category: 'INVALID' })).rejects.toThrow(
      'Invalid category filter.',
    );
    expect(prisma.providerProfile.findMany).not.toHaveBeenCalled();
  });

  it('does not return inactive profiles publicly', async () => {
    prisma.providerProfile.findFirst.mockResolvedValue(null);
    await expect(service.findPublic(profileId)).rejects.toThrow(
      'Provider profile not found.',
    );
    expect(prisma.providerProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: profileId,
          isActive: true,
          user: { role: 'PROVIDER', status: 'ACTIVE' },
        },
      }),
    );
  });

  it('records profile changes in the same transaction', async () => {
    prisma.providerProfile.update.mockResolvedValue({
      id: profileId,
      professionalName: 'Serviços Profissionais',
      servicesDescription: 'Instalação e suporte técnico.',
    });

    await service.update(providerId, {
      professionalName: 'Serviços Profissionais',
      servicesDescription: 'Instalação e suporte técnico.',
      phone: null,
      city: 'Campo Grande',
      state: 'MS',
      serviceCategories: ['TECHNOLOGY'],
      serviceModes: ['REMOTE'],
    });

    expect(prisma.providerProfileAudit.create).toHaveBeenCalledWith({
      data: {
        providerProfileId: profileId,
        action: 'PROFILE_UPDATED',
      },
    });
  });

  it('rejects unexpected profile fields before persisting changes', async () => {
    await expect(
      service.update(providerId, {
        professionalName: 'Serviços Profissionais',
        servicesDescription: 'Instalação e suporte técnico.',
        serviceCategories: ['TECHNOLOGY'],
        serviceModes: ['REMOTE'],
        role: 'ADMIN',
      }),
    ).rejects.toThrow('Unexpected provider profile field.');
    expect(prisma.providerProfile.update).not.toHaveBeenCalled();
  });

  it('audits deactivation and activation events', async () => {
    prisma.providerProfile.findUnique.mockResolvedValueOnce({
      id: profileId,
      isActive: true,
    });
    await service.setActive(providerId, false);
    expect(prisma.providerProfileAudit.create).toHaveBeenLastCalledWith({
      data: { providerProfileId: profileId, action: 'PROFILE_DEACTIVATED' },
    });

    prisma.providerProfile.findUnique.mockResolvedValueOnce({
      id: profileId,
      isActive: false,
    });
    prisma.providerProfile.update.mockResolvedValue({
      id: profileId,
      isActive: true,
    });
    await service.setActive(providerId, true);
    expect(prisma.providerProfileAudit.create).toHaveBeenLastCalledWith({
      data: { providerProfileId: profileId, action: 'PROFILE_ACTIVATED' },
    });
  });

  it('does not duplicate audit events when the requested status is unchanged', async () => {
    prisma.providerProfile.findUnique.mockResolvedValueOnce({
      id: profileId,
      isActive: true,
    });

    const result = await service.setActive(providerId, true);

    expect(result).toEqual({ id: profileId, isActive: true });
    expect(prisma.providerProfile.update).not.toHaveBeenCalled();
    expect(prisma.providerProfileAudit.create).not.toHaveBeenCalled();
  });

  it('rejects profile management for non-provider or inactive accounts', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    await expect(service.setActive(providerId, false)).rejects.toThrow(
      'Only active providers can manage their profile.',
    );
  });
});
