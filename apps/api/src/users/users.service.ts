import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { auditLogs, users } from '@foodloop/database';
import { DatabaseService } from '../database/database.service';
import { AuthenticatedUser } from '../common';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(limit = 50, offset = 0) {
    const rows = await this.databaseService.client
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isActive: users.isActive,
        emailVerified: users.emailVerified,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(Math.min(limit, 100))
      .offset(Math.max(offset, 0));

    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      role: u.role,
      fullName: u.name,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      verified: u.emailVerified,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    if (actor.role !== 'ADMIN' && actor.id !== id) {
      throw new ForbiddenException('You can only access your own user profile');
    }

    const [u] = await this.databaseService.client
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isActive: users.isActive,
        emailVerified: users.emailVerified,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!u) {
      throw new NotFoundException(`User with ID "${id}" not found`);
    }

    return {
      id: u.id,
      email: u.email,
      role: u.role,
      fullName: u.name,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      verified: u.emailVerified,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    };
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthenticatedUser) {
    if (actor.role !== 'ADMIN' && actor.id !== id) {
      throw new ForbiddenException('You can only update your own user profile');
    }

    const [existing] = await this.databaseService.client
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`User with ID "${id}" not found`);
    }

    const [updated] = await this.databaseService.client
      .update(users)
      .set({
        ...(dto.fullName !== undefined ? { name: dto.fullName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isActive: users.isActive,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      });

    await this.databaseService.client.insert(auditLogs).values({
      userId: actor.id,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'users',
      entityId: id,
      metadata: { updatedFields: Object.keys(dto) },
    });

    return {
      id: updated.id,
      email: updated.email,
      role: updated.role,
      fullName: updated.name,
      phone: updated.phone,
      avatarUrl: updated.avatarUrl,
      verified: updated.emailVerified,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}
