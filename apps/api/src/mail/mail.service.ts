import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    const user = config.get<string>('SMTP_USER');
    this.transporter = createTransport({
      host: config.getOrThrow<string>('SMTP_HOST'),
      port: config.getOrThrow<number>('SMTP_PORT'),
      secure: config.get<boolean>('SMTP_SECURE') ?? false,
      auth: user ? { user, pass: config.get<string>('SMTP_PASSWORD') } : undefined,
    });
    this.from = config.getOrThrow<string>('MAIL_FROM');
  }

  /**
   * Envoie un email. Un échec d'envoi est journalisé mais ne fait pas échouer l'action métier :
   * l'utilisateur peut redemander l'email (renvoi de vérification, mot de passe oublié).
   */
  async send(message: MailMessage): Promise<boolean> {
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
      return true;
    } catch (error) {
      this.logger.error(
        { err: error, subject: message.subject },
        "Échec d'envoi d'un email transactionnel",
      );
      return false;
    }
  }
}
