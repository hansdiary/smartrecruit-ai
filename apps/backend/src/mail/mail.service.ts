import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { APP_CONFIG, AppConfig } from '../config/configuration';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.transporter = createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.port === 465,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    });
  }

  /** Un échec d'envoi est loggé mais ne bloque pas l'inscription (renvoi possible). */
  private async send(to: string, subject: string, html: string, text: string): Promise<boolean> {
    try {
      await this.transporter.sendMail({ from: this.config.mail.from, to, subject, html, text });
      return true;
    } catch (err) {
      this.logger.error(`Envoi email impossible vers ${to}: ${(err as Error).message}`);
      return false;
    }
  }

  sendVerificationEmail(to: string, firstName: string, token: string) {
    const url = `${this.config.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
    return this.send(
      to,
      'Confirmez votre adresse email — SmartRecruit AI',
      `<p>Bonjour ${esc(firstName)},</p>
       <p>Confirmez votre adresse email en cliquant sur le lien ci-dessous (valable ${this.config.tokens.emailVerificationTtlHours} h) :</p>
       <p><a href="${esc(url)}">Confirmer mon email</a></p>`,
      `Bonjour ${firstName},\nConfirmez votre email : ${url}`,
    );
  }

  sendPasswordResetEmail(to: string, firstName: string, token: string) {
    const url = `${this.config.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
    return this.send(
      to,
      'Réinitialisation de votre mot de passe — SmartRecruit AI',
      `<p>Bonjour ${esc(firstName)},</p>
       <p>Pour choisir un nouveau mot de passe (lien valable ${this.config.tokens.passwordResetTtlMinutes} min) :</p>
       <p><a href="${esc(url)}">Réinitialiser mon mot de passe</a></p>
       <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>`,
      `Bonjour ${firstName},\nRéinitialisation du mot de passe : ${url}\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet email.`,
    );
  }
}
