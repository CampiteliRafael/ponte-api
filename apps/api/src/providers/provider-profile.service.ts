import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ServiceCategory,
  ServiceMode,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const CATEGORIES = new Set<ServiceCategory>([
  'TECHNOLOGY',
  'HOME_REPAIRS',
  'CLEANING_MAINTENANCE',
  'DESIGN_COMMUNICATION',
  'LESSONS_CONSULTING',
  'OTHER',
]);
const MODES = new Set<ServiceMode>(['IN_PERSON', 'REMOTE']);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requiredText(value: unknown, field: string, max: number): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > max
  ) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.trim();
}

function optionalText(
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredText(value, field, max);
}

function optionalSearchText(
  value: string | undefined,
  field: string,
  max: number,
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`Invalid ${field} filter.`);
  }
  const normalized = value.trim();
  if (normalized.length > max) {
    throw new BadRequestException(`Invalid ${field} filter.`);
  }
  return normalized || undefined;
}

function parseInput(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('Invalid provider profile data.');
  }
  const record = input as Record<string, unknown>;
  const allowed = new Set([
    'professionalName',
    'servicesDescription',
    'phone',
    'city',
    'state',
    'serviceCategories',
    'serviceModes',
  ]);
  if (Object.keys(record).some((key) => !allowed.has(key))) {
    throw new BadRequestException('Unexpected provider profile field.');
  }
  if (
    !Array.isArray(record.serviceCategories) ||
    record.serviceCategories.some(
      (value) => !CATEGORIES.has(value as ServiceCategory),
    ) ||
    !Array.isArray(record.serviceModes) ||
    record.serviceModes.some((value) => !MODES.has(value as ServiceMode))
  ) {
    throw new BadRequestException('Invalid provider categories or modes.');
  }

  return {
    professionalName: requiredText(
      record.professionalName,
      'Professional name',
      160,
    ),
    servicesDescription: requiredText(
      record.servicesDescription,
      'Services description',
      5_000,
    ),
    phone: optionalText(record.phone, 'Phone', 32),
    city: optionalText(record.city, 'City', 120),
    state: optionalText(record.state, 'State', 80),
    serviceCategories: [
      ...new Set(record.serviceCategories as ServiceCategory[]),
    ],
    serviceModes: [...new Set(record.serviceModes as ServiceMode[])],
  };
}

@Injectable()
export class ProviderProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(query: {
    page?: string;
    pageSize?: string;
    category?: string;
    mode?: string;
    city?: string;
    state?: string;
    name?: string;
  }) {
    const page = this.parseInteger(query.page, 1, 100_000, 'page');
    const pageSize = this.parseInteger(query.pageSize, 20, 100, 'pageSize');
    const city = optionalSearchText(query.city, 'city', 120);
    const state = optionalSearchText(query.state, 'state', 80);
    const name = optionalSearchText(query.name, 'name', 160);

    if (query.category && !CATEGORIES.has(query.category as ServiceCategory)) {
      throw new BadRequestException('Invalid category filter.');
    }
    if (query.mode && !MODES.has(query.mode as ServiceMode)) {
      throw new BadRequestException('Invalid service mode filter.');
    }

    const where = {
      isActive: true,
      user: { role: 'PROVIDER' as const, status: 'ACTIVE' as const },
      ...(query.category
        ? { serviceCategories: { has: query.category as ServiceCategory } }
        : {}),
      ...(query.mode
        ? { serviceModes: { has: query.mode as ServiceMode } }
        : {}),
      ...(city ? { city: { equals: city, mode: 'insensitive' as const } } : {}),
      ...(state
        ? { state: { equals: state, mode: 'insensitive' as const } }
        : {}),
      ...(name
        ? {
            professionalName: {
              contains: name,
              mode: 'insensitive' as const,
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.providerProfile.findMany({
        where,
        orderBy: [{ professionalName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: this.publicSelection,
      }),
      this.prisma.providerProfile.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async findPublic(profileId: string) {
    if (!UUID_PATTERN.test(profileId)) {
      throw new BadRequestException('Invalid provider identifier.');
    }

    const profile = await this.prisma.providerProfile.findFirst({
      where: {
        id: profileId,
        isActive: true,
        user: { role: 'PROVIDER', status: 'ACTIVE' },
      },
      select: this.publicSelection,
    });
    if (!profile) throw new NotFoundException('Provider profile not found.');
    return profile;
  }

  async findMine(userId: string) {
    await this.requireActiveProvider(userId);
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: {
        ...this.publicSelection,
        phone: true,
        isActive: true,
        auditEvents: {
          orderBy: { occurredAt: 'desc' },
          take: 20,
          select: { action: true, occurredAt: true },
        },
      },
    });
    if (!profile) throw new NotFoundException('Provider profile not found.');
    return profile;
  }

  async update(userId: string, input: unknown) {
    await this.requireActiveProvider(userId);
    const data = parseInput(input);

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.providerProfile.update({
        where: { userId },
        data,
        select: {
          id: true,
          professionalName: true,
          servicesDescription: true,
        },
      });
      await tx.providerProfileAudit.create({
        data: { providerProfileId: profile.id, action: 'PROFILE_UPDATED' },
      });
      return profile;
    });
  }

  async setActive(userId: string, isActive: boolean) {
    await this.requireActiveProvider(userId);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "provider_profiles"
        WHERE "user_id" = ${userId}::uuid
        FOR UPDATE
      `;

      const current = await tx.providerProfile.findUnique({
        where: { userId },
        select: { id: true, isActive: true },
      });
      if (!current) {
        throw new NotFoundException('Provider profile not found.');
      }
      if (current.isActive === isActive) return current;

      const profile = await tx.providerProfile.update({
        where: { userId },
        data: { isActive },
        select: { id: true, isActive: true },
      });
      await tx.providerProfileAudit.create({
        data: {
          providerProfileId: profile.id,
          action: isActive ? 'PROFILE_ACTIVATED' : 'PROFILE_DEACTIVATED',
        },
      });
      return profile;
    });
  }

  private async requireActiveProvider(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user || user.role !== 'PROVIDER' || user.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Only active providers can manage their profile.',
      );
    }
  }

  private parseInteger(
    value: string | undefined,
    fallback: number,
    max: number,
    field: string,
  ) {
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException(`Invalid ${field}.`);
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
      throw new BadRequestException(`Invalid ${field}.`);
    }
    return parsed;
  }

  private readonly publicSelection = {
    id: true,
    professionalName: true,
    servicesDescription: true,
    city: true,
    state: true,
    serviceCategories: true,
    serviceModes: true,
  } as const;
}
