import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AuthController } from './auth.controller.js';

function createController() {
  const user = {
    id: 'user-id',
    fullName: 'Test User',
    email: 'test@example.test',
    emailVerifiedAt: null,
    role: 'CLIENT',
  };
  const userProfiles = {
    createClient: vi.fn(async () => ({
      user,
      clientProfile: { id: 'client-profile-id', userId: user.id },
    })),
    createProvider: vi.fn(async () => ({
      user: { ...user, role: 'PROVIDER' },
      providerProfile: { id: 'provider-profile-id', userId: user.id },
    })),
  };
  const controller = new AuthController(
    {} as never,
    {} as never,
    {} as never,
    userProfiles as never,
  );
  return { controller, userProfiles, user };
}

describe('AuthController registration', () => {
  it('creates a client account without requiring email verification', async () => {
    const { controller, userProfiles, user } = createController();
    const result = await controller.register({
      role: 'CLIENT',
      fullName: 'Test User',
      email: 'test@example.test',
      password: 'synthetic-password',
    });

    expect(result.user).toEqual(user);
    expect(result.user.emailVerifiedAt).toBeNull();
    expect(userProfiles.createClient).toHaveBeenCalledOnce();
    expect(userProfiles.createProvider).not.toHaveBeenCalled();
  });

  it('creates a provider account with only supported service values', async () => {
    const { controller, userProfiles } = createController();
    const result = await controller.register({
      role: 'PROVIDER',
      fullName: 'Test Provider',
      email: 'provider@example.test',
      password: 'synthetic-password',
      professionalName: 'Provider Services',
      servicesDescription: 'Technical services',
      serviceCategories: ['TECHNOLOGY'],
      serviceModes: ['REMOTE'],
    });

    expect(result.user.role).toBe('PROVIDER');
    expect(userProfiles.createProvider).toHaveBeenCalledOnce();
  });

  it('rejects oversized credential fields before password hashing', async () => {
    const { controller, userProfiles } = createController();
    await expect(
      controller.register({
        role: 'CLIENT',
        fullName: 'Test User',
        email: 'test@example.test',
        password: 'x'.repeat(1_025),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      controller.register({
        role: 'CLIENT',
        fullName: 'Test User',
        email: `${'x'.repeat(321)}@example.test`,
        password: 'synthetic-password',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userProfiles.createClient).not.toHaveBeenCalled();
  });

  it('rejects public registration of administrative roles', async () => {
    const { controller, userProfiles } = createController();
    await expect(
      controller.register({
        role: 'ADMIN',
        fullName: 'Admin',
        email: 'admin@example.test',
        password: 'synthetic-password',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userProfiles.createClient).not.toHaveBeenCalled();
    expect(userProfiles.createProvider).not.toHaveBeenCalled();
  });

  it('allows a provider to leave service modes unspecified', async () => {
    const { controller, userProfiles } = createController();
    await expect(
      controller.register({
        role: 'PROVIDER',
        fullName: 'Test Provider',
        email: 'provider@example.test',
        password: 'synthetic-password',
        professionalName: 'Provider Services',
        servicesDescription: 'Technical services',
        serviceModes: [],
      }),
    ).resolves.toMatchObject({
      user: { role: 'PROVIDER' },
    });
    expect(userProfiles.createProvider).toHaveBeenCalledOnce();
  });

  it('rejects unsupported provider categories before persistence', async () => {
    const { controller, userProfiles } = createController();
    await expect(
      controller.register({
        role: 'PROVIDER',
        fullName: 'Test Provider',
        email: 'provider@example.test',
        password: 'synthetic-password',
        professionalName: 'Provider Services',
        servicesDescription: 'Technical services',
        serviceCategories: ['UNSUPPORTED'],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userProfiles.createProvider).not.toHaveBeenCalled();
  });

  it('maps duplicate email persistence errors to conflict', async () => {
    const { controller, userProfiles } = createController();
    userProfiles.createClient.mockRejectedValueOnce({ code: 'P2002' });

    await expect(
      controller.register({
        role: 'CLIENT',
        fullName: 'Test User',
        email: 'test@example.test',
        password: 'synthetic-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
