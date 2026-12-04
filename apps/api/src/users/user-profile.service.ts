import { Injectable } from '@nestjs/common';
import type {
  ServiceCategory,
  ServiceMode,
} from '../generated/prisma/client.js';
import { PasswordHasherService } from '../auth/password-hasher.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeEmailAddress } from './email-address.js';

export { normalizeEmailAddress };

export interface CreateClientAccountInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string | null;
}

export interface CreateProviderAccountInput {
  fullName: string;
  email: string;
  password: string;
  professionalName: string;
  servicesDescription: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  serviceCategories?: ServiceCategory[];
  serviceModes?: ServiceMode[];
}

function requireText(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${field} is required.`);
  }

  return value.trim();
}

function optionalText(value?: string | null): string | null {
  if (value === undefined || value === null || value.trim().length === 0) {
    return null;
  }

  return value.trim();
}

@Injectable()
export class UserProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
  ) {}

  async createClient(input: CreateClientAccountInput) {
    const fullName = requireText(input.fullName, 'Full name');
    const email = normalizeEmailAddress(input.email);
    const passwordHash = await this.passwordHasher.hash(input.password);
    const phone = optionalText(input.phone);

    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          fullName,
          ...email,
          passwordHash,
          role: 'CLIENT',
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          emailVerifiedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const clientProfile = await transaction.clientProfile.create({
        data: {
          userId: user.id,
          phone,
        },
      });

      return { user, clientProfile };
    });
  }

  async createProvider(input: CreateProviderAccountInput) {
    const fullName = requireText(input.fullName, 'Full name');
    const email = normalizeEmailAddress(input.email);
    const professionalName = requireText(
      input.professionalName,
      'Professional name',
    );
    const servicesDescription = requireText(
      input.servicesDescription,
      'Services description',
    );
    const passwordHash = await this.passwordHasher.hash(input.password);
    const phone = optionalText(input.phone);
    const city = optionalText(input.city);
    const state = optionalText(input.state);

    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          fullName,
          ...email,
          passwordHash,
          role: 'PROVIDER',
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          emailVerifiedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const providerProfile = await transaction.providerProfile.create({
        data: {
          userId: user.id,
          professionalName,
          servicesDescription,
          phone,
          city,
          state,
          serviceCategories: input.serviceCategories ?? [],
          serviceModes: input.serviceModes ?? [],
        },
      });

      return { user, providerProfile };
    });
  }
}
