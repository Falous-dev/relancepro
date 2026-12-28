import nodemailer from 'nodemailer';
import type { AppConfig } from '../config.js';

export interface EmailMessage {
  to: string;
  fromName: string;
  fromAddress: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl: string;
}

export interface EmailSendResult {
  provider: string;
  messageId: string;
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

function appendTextOptOut(text: string, unsubscribeUrl: string): string {
  if (text.includes(unsubscribeUrl)) {
    return text;
  }
  return `${text.trim()}\n\n---\nNe plus recevoir d'e-mails de suivi : ${unsubscribeUrl}`;
}

export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console';
  public readonly sentMessages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const finalMessage: EmailMessage = {
      ...message,
      text: appendTextOptOut(message.text, message.unsubscribeUrl),
    };
    this.sentMessages.push(finalMessage);

    if (process.env.NODE_ENV !== 'test') {
      console.log(
        [
          '================ [RelancePro EMAIL MOCK] ================',
          `To: ${finalMessage.to}`,
          `From: ${finalMessage.fromName} <${finalMessage.fromAddress}>`,
          `Subject: ${finalMessage.subject}`,
          `List-Unsubscribe: <${finalMessage.unsubscribeUrl}>`,
          '---------------------------------------------------------',
          finalMessage.text,
          '=========================================================',
        ].join('\n')
      );
    }

    return {
      provider: this.name,
      messageId: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
  }
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp';
  private transporter: nodemailer.Transporter;

  constructor(config: AppConfig['smtp']) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth:
        config.user && config.pass
          ? { user: config.user, pass: config.pass }
          : undefined,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: `"${message.fromName.replace(/"/g, '')}" <${message.fromAddress}>`,
      to: message.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: appendTextOptOut(message.text, message.unsubscribeUrl),
      html: message.html,
      headers: {
        'List-Unsubscribe': `<${message.unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });

    return {
      provider: this.name,
      messageId: info.messageId,
    };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend';
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (!this.apiKey) {
      throw new Error('RESEND_API_KEY manquante pour le provider Resend.');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${message.fromName} <${message.fromAddress}>`,
        to: [message.to],
        reply_to: message.replyTo,
        subject: message.subject,
        text: appendTextOptOut(message.text, message.unsubscribeUrl),
        html: message.html,
        headers: {
          'List-Unsubscribe': `<${message.unsubscribeUrl}>`,
        },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Erreur Resend (${response.status}): ${errorBody}`);
    }

    const data = (await response.json()) as { id?: string };
    return {
      provider: this.name,
      messageId: data.id || `resend-${Date.now()}`,
    };
  }
}

export function createEmailProvider(config: AppConfig): EmailProvider {
  if (config.emailProvider === 'smtp') {
    return new SmtpEmailProvider(config.smtp);
  }
  if (config.emailProvider === 'resend') {
    return new ResendEmailProvider(config.resendApiKey);
  }
  return new ConsoleEmailProvider();
}
