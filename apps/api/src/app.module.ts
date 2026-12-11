import { Controller, Get, Inject, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import { AppointmentsController, AppointmentsService } from './appointments/appointments';
import { AuthController, AuthService } from './auth/auth';
import { Public } from './common/auth.decorators';
import { AuthGuard } from './common/auth.guard';
import { DomainErrorFilter } from './common/domain-error.filter';
import { DashboardController, DashboardService } from './dashboard/dashboard';
import { DB, Database, DatabaseModule } from './database/database.module';
import { LotsController } from './lots/lots.controller';
import { LotsService } from './lots/lots.service';
import { OffersController } from './offers/offers.controller';
import { OffersService } from './offers/offers.service';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

export const APP_VERSION = process.env.APP_VERSION ?? '1.0.0';

@Controller('health')
export class HealthController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Public()
  @Get()
  async health() {
    await this.db.execute(sql`select 1`);
    return { status: 'ok', version: APP_VERSION };
  }
}

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET must be set and at least 16 characters long');
  }
  return secret;
}

@Module({
  imports: [
    DatabaseModule,
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({ secret: jwtSecret(), signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '8h') as never } }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.RATE_LIMIT ?? 300) }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    UsersController,
    LotsController,
    OffersController,
    DashboardController,
    AppointmentsController,
  ],
  providers: [
    AuthService,
    UsersService,
    LotsService,
    OffersService,
    DashboardService,
    AppointmentsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class AppModule {}
