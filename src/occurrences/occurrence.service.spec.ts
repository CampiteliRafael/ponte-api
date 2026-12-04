import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OccurrenceService } from './occurrence.service.js';

function setup() {
  const prisma = {
    $transaction: vi.fn(),
    user: {
      findUnique: vi.fn(async () => ({
        id: '00000000-0000-4000-8000-000000000001',
        role: 'CLIENT',
        status: 'ACTIVE',
      })),
    },
  };
  const service = new OccurrenceService(
    prisma as never,
    {} as never,
    {} as never,
  );
  return { prisma, service };
}

describe('OccurrenceService input validation', () => {
  it('rejects evidence whose content does not match the declared format', async () => {
    const { service } = setup();
    await expect(
      service.open(
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
        'Late service',
        'The agreed deadline was missed.',
        [
          {
            originalname: 'evidence.pdf',
            mimetype: 'application/pdf',
            size: 4,
            buffer: new Uint8Array([0x4e, 0x4f, 0x50, 0x45]),
          },
        ],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects more than three evidence files before opening a database transaction', async () => {
    const { prisma, service } = setup();
    const file = {
      originalname: 'evidence.pdf',
      mimetype: 'application/pdf',
      size: 5,
      buffer: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
    };
    await expect(
      service.open(
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
        'Late service',
        'The agreed deadline was missed.',
        [file, file, file, file],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.findUnique).toHaveBeenCalledOnce();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
