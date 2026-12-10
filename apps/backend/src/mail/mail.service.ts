import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { OrganizationSettingsService } from '../organization-settings/organization-settings.service';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly organizationSettings: OrganizationSettingsService,
  ) {}

  async sendOtpEmail(input: {
    to: string;
    code: string;
    purpose: 'login' | 'enroll' | 'disable';
  }) {
    const smtp = await this.resolveSmtp();
    const subject =
      input.purpose === 'enroll'
        ? 'Confirm email codes for Hinora'
        : input.purpose === 'disable'
          ? 'Confirm turning off Hinora email codes'
          : 'Your Hinora sign-in code';
    const intro =
      input.purpose === 'enroll'
        ? 'Use this code to turn on email verification for your Hinora account.'
        : input.purpose === 'disable'
          ? 'Use this code to confirm turning off email verification on your Hinora account.'
          : 'Use this code to finish signing in to Hinora.';

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0f172a">
        <p style="font-size:16px;font-weight:700;margin:0 0 12px">Hinora</p>
        <p style="margin:0 0 16px">${intro}</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:800;margin:0 0 16px">${input.code}</p>
        <p style="margin:0;color:#64748b;font-size:13px">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
      </div>
    `;
    const text = `${intro}\n\n${input.code}\n\nThis code expires in 10 minutes.`;

    if (!smtp.host) {
      throw new ServiceUnavailableException(
        'Mail server is not configured. Add SMTP settings in Settings → System.',
      );
    }

    if (!smtp.pass) {
      throw new ServiceUnavailableException(
        'Mail server password is missing. Save the mailbox password in Settings → System.',
      );
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      });
      await transporter.sendMail({
        from: `"Hinora" <${smtp.from}>`,
        to: input.to,
        subject,
        text,
        html,
      });
      return { delivered: true as const };
    } catch (error) {
      this.logger.error(
        `Failed to send OTP email to ${this.maskEmail(input.to)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'Unable to send the verification email. Check the mail server settings.',
      );
    }
  }

  private async resolveSmtp() {
    const settings = await this.organizationSettings.getSystemSettings();
    const host = process.env.SMTP_HOST?.trim() || settings.smtpHost.trim();
    const port = Number.parseInt(
      process.env.SMTP_PORT?.trim() || settings.smtpPort || '465',
      10,
    );
    const secure =
      process.env.SMTP_SECURE === 'true' ||
      process.env.SMTP_SECURE === '1' ||
      (process.env.SMTP_SECURE == null &&
        (settings.smtpSecure || port === 465));
    const user = process.env.SMTP_USER?.trim() || settings.smtpUser.trim();
    const pass = process.env.SMTP_PASS || settings.smtpPass;
    const from =
      settings.systemEmailSender.trim() ||
      process.env.SMTP_FROM?.trim() ||
      'it@rbitogon.com';

    return { host, port, secure, user, pass, from };
  }

  private maskEmail(email: string) {
    const [local, domain] = email.split('@');
    if (!domain) {
      return '***';
    }
    const visible = local.slice(0, 1) || '*';
    return `${visible}***@${domain}`;
  }
}
