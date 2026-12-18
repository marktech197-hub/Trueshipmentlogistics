export interface OutgoingEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailProvider {
  send(email: OutgoingEmail): Promise<void>;
}

export const MAIL_PROVIDER_TOKEN = Symbol('MAIL_PROVIDER');
