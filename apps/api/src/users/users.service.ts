import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { asc, eq } from 'drizzle-orm';
import { rethrowUnique } from '../common/pg-errors';
import { DB, Database } from '../database/database.module';
import { User, users } from '../database/schema';
import { CreateUserDto, UpdateUserDto } from './users.dto';

export type PublicUser = Omit<User, 'passwordHash'>;

export function toPublicUser({ passwordHash: _omit, ...rest }: User): PublicUser {
  return rest;
}

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS ?? 10);

@Injectable()
export class UsersService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(): Promise<PublicUser[]> {
    const rows = await this.db.select().from(users).orderBy(asc(users.createdAt));
    return rows.map(toPublicUser);
  }

  findByUsername(username: string): Promise<User | undefined> {
    return this.db.query.users.findFirst({ where: eq(users.username, username) });
  }

  async get(id: string): Promise<PublicUser> {
    const row = await this.db.query.users.findFirst({ where: eq(users.id, id) });
    if (!row) throw new NotFoundException('User not found');
    return toPublicUser(row);
  }

  async create(dto: CreateUserDto): Promise<PublicUser> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    try {
      const [row] = await this.db
        .insert(users)
        .values({ username: dto.username, fullName: dto.fullName, role: dto.role, passwordHash })
        .returning();
      return toPublicUser(row);
    } catch (err) {
      rethrowUnique(err, 'Username already exists');
    }
  }

  async update(id: string, dto: UpdateUserDto, actingUserId: string): Promise<PublicUser> {
    if (id === actingUserId && (dto.isActive === false || (dto.role && dto.role !== 'admin'))) {
      throw new BadRequestException('You cannot deactivate or demote your own account');
    }
    const patch: Partial<User> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.role !== undefined) patch.role = dto.role;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;
    if (dto.password) patch.passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    if (Object.keys(patch).length === 0) return this.get(id);

    const [row] = await this.db.update(users).set(patch).where(eq(users.id, id)).returning();
    if (!row) throw new NotFoundException('User not found');
    return toPublicUser(row);
  }

  async remove(id: string, actingUserId: string): Promise<void> {
    if (id === actingUserId) throw new BadRequestException('You cannot delete your own account');
    const rows = await this.db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    if (rows.length === 0) throw new NotFoundException('User not found');
  }
}
