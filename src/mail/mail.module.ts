import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service.js';
import { MAIL_PROVIDER_TOKEN } from './mail-provider.js';
import { ResendMailProvider } from './resend-mail.provider.js';
import { SmtpMailProvider } from './smtp-mail.provider.js';

@Module({
  providers: [
    {
      provide: MAIL_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const provider = configService.get<string>('MAIL_PROVIDER', 'smtp');
        if (provider === 'resend') {
          return new ResendMailProvider(configService);
        }
        if (provider === 'smtp') {
          return new SmtpMailProvider(configService);
        }
        throw new Error('MAIL_PROVIDER must be "resend" or "smtp"');
      },
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
