import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Post,
  SetMetadata,
  createParamDecorator,
  Body,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';
import { AppError } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { users, workshops } from '../db/schema.js';

export interface AuthUser {
  id: string;
  workshopId: string;
  name: string;
  role: 'owner' | 'staff' | 'delivery';
  language: string;
}

const PUBLIC = 'otto:public';
const API_KEY = 'otto:apiKey';

/** Open route: links, webhooks, health, login, demo. */
export const Public = () => SetMetadata(PUBLIC, true);
/** Route for Otto AI's tools on Lyzr: needs x-api-key instead of a login. */
export const ToolsApiKey = () => SetMetadata(API_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
  if (!req.user) throw new AppError('UNAUTHENTICATED', 'Sign in first', HttpStatus.UNAUTHORIZED);
  return req.user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly jwt: JwtService;

  constructor(
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.jwt = new JwtService({ secret: env.JWT_SECRET });
  }

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser; toolsWorkshopId?: string }>();

    if (this.reflector.getAllAndOverride<boolean>(API_KEY, targets)) {
      if (req.header('x-api-key') !== this.env.TOOLS_API_KEY) {
        throw new AppError('UNAUTHENTICATED', 'Missing or wrong x-api-key', HttpStatus.UNAUTHORIZED);
      }
      return true;
    }

    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) throw new AppError('UNAUTHENTICATED', 'Sign in first', HttpStatus.UNAUTHORIZED);
    try {
      req.user = this.jwt.verify<AuthUser>(header.slice(7));
      return true;
    } catch {
      throw new AppError('UNAUTHENTICATED', 'Your session has expired. Sign in again.', HttpStatus.UNAUTHORIZED);
    }
  }
}

const loginSchema = z.object({ phone: z.string().min(6), password: z.string().min(4) });

@Injectable()
export class AuthService {
  private readonly jwt: JwtService;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) env: Env,
  ) {
    this.jwt = new JwtService({ secret: env.JWT_SECRET });
  }

  async login(phone: string, password: string) {
    const [user] = await this.db.select().from(users).where(eq(users.phone, phone)).limit(1);
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      throw new AppError('BAD_LOGIN', 'Phone or password is wrong', HttpStatus.UNAUTHORIZED);
    }
    const authUser: AuthUser = { id: user.id, workshopId: user.workshopId, name: user.name, role: user.role, language: user.language };
    return { accessToken: this.jwt.sign({ ...authUser }, { expiresIn: '30d' }), user: authUser };
  }

  /** The signed-in user with the workshop they belong to (its name shows in the app's shell). */
  async me(user: AuthUser) {
    const [w] = await this.db.select({ id: workshops.id, name: workshops.name, isDemo: workshops.isDemo }).from(workshops).where(eq(workshops.id, user.workshopId));
    return { ...user, workshop: w ?? { id: user.workshopId, name: 'Your workshop', isDemo: false } };
  }

  issueFor(user: AuthUser) {
    return this.jwt.sign({ ...user }, { expiresIn: '30d' });
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>) {
    return this.auth.login(body.phone, body.password);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }
}

@Module({
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [AuthService],
})
export class AuthModule {}
