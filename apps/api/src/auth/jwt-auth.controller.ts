import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard, type AuthenticatedRequest } from './jwt-auth.guard.js';
import { JwtTokenService } from './jwt-token.service.js';

type ClientIpRequest = IncomingMessage & { clientIp?: string };

@Controller('auth')
export class JwtAuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: JwtTokenService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: Record<string, unknown>,
    @Req() request: ClientIpRequest,
  ) {
    if (
      !body ||
      typeof body.email !== 'string' ||
      typeof body.password !== 'string' ||
      Object.keys(body).some((key) => !['email', 'password'].includes(key))
    ) {
      throw new BadRequestException('Invalid email or password.');
    }
    const result = await this.auth.login(
      { email: body.email, password: body.password },
      request.clientIp ?? request.socket.remoteAddress ?? 'unknown',
      undefined,
      false,
    );
    return {
      ...this.tokens.issue({ id: result.user.id, role: result.user.role }),
      user: result.user,
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return { user: request.user };
  }
}
