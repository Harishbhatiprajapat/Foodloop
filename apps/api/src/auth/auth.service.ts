import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import {
  auditLogs,
  donors,
  ngos,
  notifications,
  passwordResetTokens,
  refreshTokens,
  users,
  volunteers,
} from '@foodloop/database';
import { UserRole } from '@foodloop/shared-types';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import {
  ForgotPasswordDto,
  LogoutDto,
  RefreshTokenDto,
  ResetPasswordDto,
} from './dto/auth-actions.dto';

const BCRYPT_SALT_ROUNDS = 12;
const REFRESH_TOKEN_TTL_DAYS = 7;
const PASSWORD_RESET_TTL_MINUTES = 15;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private async verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
    if (!storedHash) return false;
    if (storedHash.startsWith('scrypt:')) {
      const parts = storedHash.split(':');
      if (parts.length !== 3) return false;
      const [, salt, expectedHex] = parts;
      const derived = scryptSync(plainPassword, salt, 64);
      const expected = Buffer.from(expectedHex, 'hex');
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    }
    return bcrypt.compare(plainPassword, storedHash);
  }

  private async issueTokenPair(
    user: { id: string; email: string; role: string },
    metadata?: { userAgent?: string; ipAddress?: string },
  ) {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    });

    const rawRefreshToken = randomBytes(48).toString('hex');
    const refreshTokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const [createdToken] = await this.databaseService.client
      .insert(refreshTokens)
      .values({
        userId: user.id,
        tokenHash: refreshTokenHash,
        expiresAt,
        userAgent: metadata?.userAgent,
        ipAddress: metadata?.ipAddress,
      })
      .returning({ id: refreshTokens.id });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenId: createdToken.id,
      expiresIn: this.configService.get<string>('app.jwtExpiresIn', '15m'),
    };
  }

  async register(
    registerDto: RegisterDto,
    metadata?: { userAgent?: string; ipAddress?: string },
  ) {
    const normalizedEmail = registerDto.email.trim().toLowerCase();
    const db = this.databaseService.client;

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(registerDto.password, BCRYPT_SALT_ROUNDS);

    const createdUser = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({
          name: registerDto.fullName.trim(),
          email: normalizedEmail,
          passwordHash,
          phone: registerDto.phone?.trim(),
          role: registerDto.role,
          isActive: true,
          emailVerified: false,
        })
        .returning({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          isActive: users.isActive,
          emailVerified: users.emailVerified,
          createdAt: users.createdAt,
        });

      await tx.insert(auditLogs).values({
        userId: insertedUser.id,
        action: 'USER_REGISTERED',
        entityType: 'users',
        entityId: insertedUser.id,
        ipAddress: metadata?.ipAddress,
        metadata: {
          role: insertedUser.role,
          organizationName: registerDto.organizationName ?? null,
        },
      });

      return insertedUser;
    });

    const tokens = await this.issueTokenPair(createdUser, metadata);

    // Notify active administrators when a new Donor or NGO account registers
    if (createdUser.role === 'DONOR' || createdUser.role === 'NGO') {
      const admins = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true)));

      if (admins.length > 0) {
        const label = createdUser.role === 'DONOR' ? 'Donor' : 'NGO';
        const orgNote = registerDto.organizationName
          ? ` (${registerDto.organizationName.trim()})`
          : '';
        const insertedNotifs = await db
          .insert(notifications)
          .values(
            admins.map((admin) => ({
              userId: admin.id,
              title: `New ${label} Registration`,
              message: `${createdUser.name}${orgNote} registered a ${label} account (${createdUser.email}).`,
              notificationType: 'VERIFICATION_UPDATE',
              actionUrl: '/admin/users',
              metadata: {
                registeredUserId: createdUser.id,
                role: createdUser.role,
              },
            })),
          )
          .returning();

        for (const notif of insertedNotifs) {
          this.eventsGateway.emitUserNotification(notif.userId, notif);
        }
      }
    }

    return {
      user: {
        id: createdUser.id,
        email: createdUser.email,
        fullName: createdUser.name,
        phone: createdUser.phone,
        role: createdUser.role as UserRole,
        verified: createdUser.emailVerified,
        isActive: createdUser.isActive,
        createdAt: createdUser.createdAt.toISOString(),
      },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  async login(
    loginDto: LoginDto,
    metadata?: { userAgent?: string; ipAddress?: string },
  ) {
    const normalizedEmail = loginDto.email.trim().toLowerCase();
    const db = this.databaseService.client;

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is suspended. Contact platform support.');
    }

    const passwordMatches = await this.verifyPassword(loginDto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Upgrade legacy scrypt hashes to bcrypt transparently on login
    const updates: Partial<typeof users.$inferInsert> = {
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    };
    if (user.passwordHash.startsWith('scrypt:')) {
      updates.passwordHash = await bcrypt.hash(loginDto.password, BCRYPT_SALT_ROUNDS);
    }

    await db.update(users).set(updates).where(eq(users.id, user.id));

    const tokens = await this.issueTokenPair(user, metadata);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.name,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        role: user.role as UserRole,
        verified: user.emailVerified,
        isActive: user.isActive,
      },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  async refreshTokens(
    dto: RefreshTokenDto,
    metadata?: { userAgent?: string; ipAddress?: string },
  ) {
    const tokenHash = this.hashToken(dto.refreshToken);
    const db = this.databaseService.client;

    const [existingToken] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existingToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if a previously rotated/revoked token is reused, revoke all user sessions
    if (existingToken.revokedAt) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, existingToken.userId), isNull(refreshTokens.revokedAt)));
      throw new UnauthorizedException('Refresh token has been revoked. Please sign in again.');
    }

    if (existingToken.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, existingToken.userId))
      .limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is unavailable or suspended');
    }

    const rawNewToken = randomBytes(48).toString('hex');
    const newHash = this.hashToken(rawNewToken);
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      const [insertedNew] = await tx
        .insert(refreshTokens)
        .values({
          userId: user.id,
          tokenHash: newHash,
          expiresAt: newExpiresAt,
          userAgent: metadata?.userAgent,
          ipAddress: metadata?.ipAddress,
        })
        .returning({ id: refreshTokens.id });

      await tx
        .update(refreshTokens)
        .set({
          revokedAt: new Date(),
          replacedByTokenId: insertedNew.id,
        })
        .where(eq(refreshTokens.id, existingToken.id));
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    });

    return {
      accessToken,
      refreshToken: rawNewToken,
      expiresIn: this.configService.get<string>('app.jwtExpiresIn', '15m'),
    };
  }

  async logout(userId: string, dto?: LogoutDto) {
    const db = this.databaseService.client;

    if (dto?.refreshToken) {
      const tokenHash = this.hashToken(dto.refreshToken);
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(refreshTokens.userId, userId),
            eq(refreshTokens.tokenHash, tokenHash),
            isNull(refreshTokens.revokedAt),
          ),
        );
    } else {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    }

    return {
      loggedOut: true,
      message: 'Session revoked successfully',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const db = this.databaseService.client;

    const [user] = await db
      .select({ id: users.id, email: users.email, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (user && user.isActive) {
      const rawResetToken = randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawResetToken);
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

      await db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: new Date() })
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));

        await tx.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });
      });

      if (this.configService.get<string>('app.nodeEnv') !== 'production') {
        this.logger.log(`[DEV PASSWORD RESET] Email=${user.email} Token=${rawResetToken}`);
      }
    }

    return {
      message: 'If an account with that email exists, password reset instructions have been issued.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const db = this.databaseService.client;
    const now = new Date();

    const [resetRecord] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!resetRecord) {
      throw new BadRequestException('Password reset token is invalid or has expired');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, BCRYPT_SALT_ROUNDS);

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: newPasswordHash, updatedAt: now })
        .where(eq(users.id, resetRecord.userId));

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, resetRecord.id));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, resetRecord.userId), isNull(refreshTokens.revokedAt)));

      await tx.insert(auditLogs).values({
        userId: resetRecord.userId,
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'users',
        entityId: resetRecord.userId,
        metadata: { sessionsRevoked: true },
      });
    });

    return {
      passwordReset: true,
      message: 'Password updated successfully. Please sign in with your new password.',
    };
  }

  async getSessionProfile(userId: string) {
    const db = this.databaseService.client;

    const [user] = await db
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
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('User account not found');
    }

    const [[donorProfile], [ngoProfile], [volunteerProfile]] = await Promise.all([
      db.select({ id: donors.id, verificationStatus: donors.verificationStatus }).from(donors).where(eq(donors.userId, userId)).limit(1),
      db.select({ id: ngos.id, verificationStatus: ngos.verificationStatus }).from(ngos).where(eq(ngos.userId, userId)).limit(1),
      db.select({ id: volunteers.id, isAvailable: volunteers.isAvailable, isVerified: volunteers.isVerified }).from(volunteers).where(eq(volunteers.userId, userId)).limit(1),
    ]);

    return {
      id: user.id,
      email: user.email,
      fullName: user.name,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role as UserRole,
      verified: user.emailVerified,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      profiles: {
        donor: donorProfile ?? null,
        ngo: ngoProfile ?? null,
        volunteer: volunteerProfile ?? null,
      },
    };
  }
}
