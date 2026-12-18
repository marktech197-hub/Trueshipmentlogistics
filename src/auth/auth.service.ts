import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, createHash } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { IsNull, MoreThan, QueryFailedError, Repository } from 'typeorm';
import { UserRole } from '../common/enums.js';
import { MailService } from '../mail/mail.service.js';
import { User } from '../users/user.entity.js';
import type { AuthenticatedUser, AccessTokenPayload } from './auth.types.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { RefreshTokenDto } from './dto/refresh-token.dto.js';

const ACCESS_TOKEN_TTL = '7d';
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(PasswordResetToken)
    private readonly passwordResetTokens: Repository<PasswordResetToken>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();

    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokenPair(user);
  }

  async register(
    dto: RegisterDto,
  ): Promise<{ id: number; email: string; role: UserRole }> {
    if (dto.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Admin accounts cannot be created through public registration',
      );
    }
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.users.findOneBy({ email });
    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    this.assertPasswordLength(dto.password);
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    try {
      const user = await this.users.save(
        this.users.create({ email, passwordHash, role: dto.role }),
      );
      return { id: user.id, email: user.email, role: user.role };
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        typeof error.driverError === 'object' &&
        error.driverError !== null &&
        'code' in error.driverError &&
        error.driverError.code === '23505'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw error;
    }
  }

  async refresh(dto: RefreshTokenDto) {
    const oldTokenHash = this.hashToken(dto.refreshToken);
    const now = new Date();

    return this.refreshTokens.manager.transaction(async (manager) => {
      const currentToken = await manager.findOne(RefreshToken, {
        where: {
          tokenHash: oldTokenHash,
          revokedAt: IsNull(),
          expiresAt: MoreThan(now),
        },
      });
      if (!currentToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const revoked = await manager.update(
        RefreshToken,
        {
          id: currentToken.id,
          revokedAt: IsNull(),
          expiresAt: MoreThan(now),
        },
        { revokedAt: now },
      );
      if (revoked.affected !== 1) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const user = await manager.findOneBy(User, { id: currentToken.userId });
      if (!user) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return this.issueTokenPair(user, manager);
    });
  }

  async logout(dto: RefreshTokenDto): Promise<{ status: 'ok' }> {
    await this.refreshTokens.update(
      { tokenHash: this.hashToken(dto.refreshToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    return { status: 'ok' };
  }

  async forgotPassword(emailAddress: string): Promise<{ message: string }> {
    const message =
      'If an account exists for that email, a reset link has been sent.';
    const email = emailAddress.trim().toLowerCase();
    const user = await this.users.findOneBy({ email });
    if (!user) {
      return { message };
    }

    const token = randomBytes(32).toString('hex');
    const now = new Date();
    await this.passwordResetTokens.manager.transaction(async (manager) => {
      await manager.update(
        PasswordResetToken,
        { userId: user.id, usedAt: IsNull() },
        { usedAt: now },
      );
      await manager.save(
        PasswordResetToken,
        manager.create(PasswordResetToken, {
          userId: user.id,
          tokenHash: this.hashToken(token),
          expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
          usedAt: null,
        }),
      );
    });

    try {
      const adminSiteUrl = this.configService.get<string>('ADMIN_SITE_URL');
      if (!adminSiteUrl) {
        throw new Error('ADMIN_SITE_URL must be configured');
      }
      const resetUrl = new URL('/reset-password', adminSiteUrl);
      resetUrl.searchParams.set('token', token);
      await this.mailService.sendPasswordResetEmail(email, resetUrl.toString());
    } catch (error) {
      this.logger.error(
        'Password reset email delivery failed',
        error instanceof Error ? error.name : 'Unknown error',
      );
    }

    return { message };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    this.assertPasswordLength(dto.newPassword);
    const now = new Date();
    const tokenHash = this.hashToken(dto.token);

    await this.passwordResetTokens.manager.transaction(async (manager) => {
      const resetToken = await manager.findOne(PasswordResetToken, {
        where: {
          tokenHash,
          usedAt: IsNull(),
          expiresAt: MoreThan(now),
        },
      });
      if (!resetToken) {
        throw new BadRequestException('Invalid or expired reset token');
      }

      const consumed = await manager.update(
        PasswordResetToken,
        {
          id: resetToken.id,
          usedAt: IsNull(),
          expiresAt: MoreThan(now),
        },
        { usedAt: now },
      );
      if (consumed.affected !== 1) {
        throw new BadRequestException('Invalid or expired reset token');
      }

      const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
      await manager.update(User, resetToken.userId, { passwordHash });
      await manager.update(
        RefreshToken,
        { userId: resetToken.userId, revokedAt: IsNull() },
        { revokedAt: now },
      );
      await manager.update(
        PasswordResetToken,
        { userId: resetToken.userId, usedAt: IsNull() },
        { usedAt: now },
      );
    });

    return { message: 'Password has been reset.' };
  }

  async changePassword(
    user: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    this.assertPasswordLength(dto.newPassword);
    const existingUser = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: user.id })
      .getOne();

    if (
      !existingUser ||
      !(await bcrypt.compare(dto.currentPassword, existingUser.passwordHash))
    ) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const now = new Date();
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.users.manager.transaction(async (manager) => {
      await manager.update(User, user.id, { passwordHash });
      await manager.update(
        RefreshToken,
        { userId: user.id, revokedAt: IsNull() },
        { revokedAt: now },
      );
    });

    return { message: 'Password has been changed.' };
  }

  private async issueTokenPair(
    user: User,
    manager = this.refreshTokens.manager,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: ACCESS_TOKEN_TTL,
    });

    const refreshToken = randomBytes(32).toString('hex');
    await manager.save(
      RefreshToken,
      manager.create(RefreshToken, {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        revokedAt: null,
      }),
    );

    return { accessToken, refreshToken };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private assertPasswordLength(password: string): void {
    const length = Buffer.byteLength(password, 'utf8');
    if (length < 10 || length > 72) {
      throw new BadRequestException('Password must be between 10 and 72 bytes');
    }
  }
}
