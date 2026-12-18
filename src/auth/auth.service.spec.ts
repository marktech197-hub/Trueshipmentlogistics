import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { User } from '../users/user.entity.js';
import { UserRole } from '../common/enums.js';
import { MailService } from '../mail/mail.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let users: {
    findOneBy: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let refreshTokens: {
    manager: { transaction: ReturnType<typeof vi.fn> };
    update: ReturnType<typeof vi.fn>;
  };
  let passwordResetTokens: {
    manager: { transaction: ReturnType<typeof vi.fn> };
  };
  let mailService: { sendPasswordResetEmail: ReturnType<typeof vi.fn> };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };
  let configService: { get: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    users = {
      findOneBy: vi.fn(),
      create: vi.fn((user: object) => user),
      save: vi.fn(),
    };
    refreshTokens = {
      manager: { transaction: vi.fn() },
      update: vi.fn(),
    };
    passwordResetTokens = {
      manager: { transaction: vi.fn() },
    };
    mailService = { sendPasswordResetEmail: vi.fn() };
    jwtService = {
      signAsync: vi.fn().mockResolvedValue('signed-access-token'),
    };
    configService = { get: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: users },
        { provide: getRepositoryToken(RefreshToken), useValue: refreshTokens },
        {
          provide: getRepositoryToken(PasswordResetToken),
          useValue: passwordResetTokens,
        },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: MailService, useValue: mailService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('returns the generic forgot-password response for unknown emails', async () => {
    users.findOneBy.mockResolvedValue(null);

    await expect(
      service.forgotPassword('unknown@example.com'),
    ).resolves.toEqual({
      message:
        'If an account exists for that email, a reset link has been sent.',
    });
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('builds password-reset links from ADMIN_SITE_URL', async () => {
    users.findOneBy.mockResolvedValue({
      id: 21,
      email: 'admin@example.com',
    });
    configService.get.mockReturnValue('https://admin.example.com');
    const transactionManager = {
      update: vi.fn(),
      create: vi.fn(
        (_entity: typeof PasswordResetToken, value: object) => value,
      ),
      save: vi.fn(),
    };
    passwordResetTokens.manager.transaction.mockImplementation(
      (work: (manager: typeof transactionManager) => Promise<unknown>) =>
        work(transactionManager),
    );

    await service.forgotPassword('admin@example.com');

    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith(
      'admin@example.com',
      expect.stringMatching(
        /^https:\/\/admin\.example\.com\/reset-password\?token=[a-f0-9]{64}$/,
      ),
    );
  });

  it('registers a normalized email with the requested role', async () => {
    users.findOneBy.mockResolvedValue(null);
    users.save.mockImplementation(async (user: object) => ({
      ...user,
      id: 21,
    }));

    await expect(
      service.register({
        email: '  New.User@Example.com ',
        password: 'secure-password',
        role: UserRole.USER,
      }),
    ).resolves.toEqual({
      id: 21,
      email: 'new.user@example.com',
      role: UserRole.USER,
    });

    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new.user@example.com',
        role: UserRole.USER,
        passwordHash: expect.not.stringMatching('secure-password'),
      }),
    );
  });

  it('registers an admin account when the admin role is requested', async () => {
    users.findOneBy.mockResolvedValue(null);
    users.save.mockImplementation(async (user: object) => ({
      ...user,
      id: 22,
    }));

    await expect(
      service.register({
        email: 'new.admin@example.com',
        password: 'secure-password',
        role: UserRole.ADMIN,
      }),
    ).resolves.toEqual({
      id: 22,
      email: 'new.admin@example.com',
      role: UserRole.ADMIN,
    });

    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new.admin@example.com',
        role: UserRole.ADMIN,
        passwordHash: expect.not.stringMatching('secure-password'),
      }),
    );
  });

  it('rejects duplicate registration emails', async () => {
    users.findOneBy.mockResolvedValue({ id: 10 });

    await expect(
      service.register({
        email: 'existing@example.com',
        password: 'secure-password',
        role: UserRole.USER,
      }),
    ).rejects.toThrow('An account with this email already exists');
    expect(users.save).not.toHaveBeenCalled();
  });

  it('revokes and replaces a refresh token within its transaction', async () => {
    const currentRefreshToken = {
      id: 8,
      userId: 3,
      tokenHash: '',
    };
    const user = {
      id: 3,
      email: 'admin@example.com',
      role: UserRole.ADMIN,
    };
    const transactionManager = {
      findOne: vi.fn().mockResolvedValue(currentRefreshToken),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      findOneBy: vi.fn().mockResolvedValue(user),
      create: vi.fn((_: typeof RefreshToken, value: object) => value),
      save: vi.fn().mockResolvedValue(undefined),
    };
    refreshTokens.manager.transaction.mockImplementation(
      (work: (manager: typeof transactionManager) => Promise<unknown>) =>
        work(transactionManager),
    );

    const result = await service.refresh({
      refreshToken: 'a'.repeat(64),
    });

    expect(result.accessToken).toBe('signed-access-token');
    expect(result.refreshToken).toHaveLength(64);
    expect(transactionManager.findOne).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({
        where: expect.objectContaining({
          tokenHash: createHash('sha256').update('a'.repeat(64)).digest('hex'),
        }),
      }),
    );
    expect(transactionManager.update).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({ id: currentRefreshToken.id }),
      expect.objectContaining({ revokedAt: expect.any(Date) }),
    );
    expect(transactionManager.save).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({
        userId: user.id,
        tokenHash: expect.any(String),
      }),
    );
  });
});
