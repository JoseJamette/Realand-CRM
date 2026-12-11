import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { DB, Database } from '../database/database.module';
import { appointments, lots } from '../database/schema';

export class CreateAppointmentDto {
  @IsString() @MinLength(3) @MaxLength(120) title: string;
  /** ISO 8601 with offset; stored in UTC, shown in the browser's local time */
  @IsDateString() startsAt: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(15) @Max(480) durationMinutes?: number;
  @IsOptional() @IsString() @MaxLength(120) clientName?: string;
  @IsOptional() @IsUUID() lotId?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ListAppointmentsQuery {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

@Injectable()
export class AppointmentsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  list(q: ListAppointmentsQuery) {
    const from = q.from ? new Date(q.from) : new Date(Date.now() - 7 * 86_400_000);
    const to = q.to ? new Date(q.to) : new Date(Date.now() + 60 * 86_400_000);
    return this.db
      .select({
        id: appointments.id,
        title: appointments.title,
        startsAt: appointments.startsAt,
        durationMinutes: appointments.durationMinutes,
        clientName: appointments.clientName,
        notes: appointments.notes,
        lotId: appointments.lotId,
        lotBlock: lots.block,
        lotNumber: lots.number,
        createdBy: appointments.createdBy,
      })
      .from(appointments)
      .leftJoin(lots, eq(lots.id, appointments.lotId))
      .where(and(gte(appointments.startsAt, from), lt(appointments.startsAt, to)))
      .orderBy(asc(appointments.startsAt));
  }

  async create(dto: CreateAppointmentDto, userId: string) {
    const [row] = await this.db
      .insert(appointments)
      .values({ ...dto, startsAt: new Date(dto.startsAt), createdBy: userId })
      .returning();
    return row;
  }

  async remove(id: string, user: AuthUser) {
    const row = await this.db.query.appointments.findFirst({ where: eq(appointments.id, id) });
    if (!row) throw new NotFoundException('Appointment not found');
    if (user.role !== 'admin' && row.createdBy !== user.id) {
      throw new ForbiddenException('Only the creator or an admin can delete this appointment');
    }
    await this.db.delete(appointments).where(eq(appointments.id, id));
  }
}

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Get()
  list(@Query() q: ListAppointmentsQuery) {
    return this.service.list(q);
  }

  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }
}
