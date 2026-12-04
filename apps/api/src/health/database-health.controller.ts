import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class DatabaseHealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('database')
  async checkDatabase(): Promise<{
    service: string;
    status: 'ok';
    database: 'ok';
  }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }

    return {
      service: 'ponte-payments-api',
      status: 'ok',
      database: 'ok',
    };
  }
}
