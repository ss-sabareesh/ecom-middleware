import { Injectable, Logger } from '@nestjs/common';
import { readdirSync, readFileSync } from 'fs';
import * as path from 'path';
import * as nodemailer from 'nodemailer';
import { registerHandlebarHelpers } from './helpers/handlebars.helpers';
import Handlebars from 'handlebars';
import { InvoicePDFService } from 'src/invoice-pdf/invoice-pdf.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { HttpReqService } from 'src/http-req/http-req.service';

@Injectable()
export class MailerService {
  private transporter: nodemailer.Transporter;
  private readonly logger = new Logger(MailerService.name);
  private readonly lang: Record<string, any>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly httpReq: HttpReqService,
  ) {
    // this.transporter = nodemailer.createTransport({
    //   host: process.env.SMTP_HOST,
    //   port: process.env.SMTP_PORT,
    //   auth: {
    //     user: process.env.MAIL_USER,
    //     pass: process.env.MAIL_PASS,
    //   },
    // });

    // this.transporter = nodemailer.createTransport({
    //   // host: 'sandbox.smtp.mailtrap.io',
    //   service: 'gmail',
    //   port: 587,
    //   auth: {
    //     user: 'kinjal.joshi1601@gmail.com',
    //     pass: 'awuxxgkitlvkfalq',
    //   },
    // });

    this.lang = {
      en: this.loadLanguage('en'),
      ar: this.loadLanguage('ar'),
    };

    registerHandlebarHelpers(this.lang);
    this.registerHandlebarPartials();
  }

  private loadLanguage(locale: string): Record<string, any> {
    const langPath = path.resolve(process.cwd(), `assets/i18n/${locale}.json`);
    return JSON.parse(readFileSync(langPath, 'utf-8'));
  }

  private registerHandlebarPartials() {
    const partialsDir = path.resolve(
      process.cwd(),
      'assets/email/templates/partials',
    );
    const filenames = readdirSync(partialsDir);

    filenames.forEach((file) => {
      const filePath = path.join(partialsDir, file);
      const name = path.basename(file, '.html');
      const template = readFileSync(filePath, 'utf8');
      Handlebars.registerPartial(name, template);
    });
  }

  async sendMail(
    toEmail: string,
    subject: string,
    templateHtml: string,
    data: Record<string, any>,
    templateKey: string,
    hashId: string,
    attachments?: { filename: string; contentType: string; content: Uint8Array }[],
    ccEmail?: string | undefined,
  ): Promise<void> {
    let status = 'FAILED';
    let errorMessage: string | null = null;

    try {
      const compiled = Handlebars.compile(templateHtml);
      const html = compiled(data);

      const mappedAttachments =
      attachments?.map((att) => ({
        base64EncodedRawAttachment: Buffer.from(att.content).toString('base64'),
        inline: false,
        name: att.filename,
        mimeType: 'APP_PDF',
      })) || [];

      await this.httpReq.post(
        process.env.SEND_MAIL_API,
        {
          'Ocp-Apim-Subscription-Key':
          process.env.SEND_MAIL_OCP_APIM_SUBSCRIPTION_KEY,
          'client-id': process.env.SEND_MAIL_CLIENT_ID,
          Accept: 'application/vnd.sendgrid.qr+json; version=v1',
          'Content-Type': 'application/json',
        },
        {
          from: process.env.FROM_MAIL_ADDRESS,
          fromDisplayName: 'Customer Support',
          to: [toEmail],
          cc: ccEmail ? [ccEmail] : [],
          bcc: process.env.BCC_MAIL_ADDRESS
          ? [process.env.BCC_MAIL_ADDRESS]
          : [],
          subject,
          mailBody: {
            body: html,
            type: "HTML_STRING",
          },
          attachments: mappedAttachments,
        },
      );

      // await this.transporter.sendMail({
      //   from: process.env.FROM_MAIL_ADDRESS,
      //   cc: ccEmail || '',
      //   bcc: process.env.BCC_MAIL_ADDRESS,
      //   to: 'kinjal.joshi1601@outlook.com',
      //   subject,
      //   html,
      //   attachments,
      // });

      status = 'SUCCESS';

      await this.prisma.notificationLogs.update({
        where: { hashId },
        data: {
          isProcessed: true,
          attemptedCount: { increment: 1 },
        },
      });

      this.logger.log(`Email sent to ${toEmail}`);
    } catch (error) {
      errorMessage = error.message;
      this.logger.error(`Email send failure: ${errorMessage}`, error.stack);

      await this.prisma.notificationLogs.update({
        where: { hashId },
        data: {
          attemptedCount: { increment: 1 },
        },
      });
    } finally {
      const notification = await this.prisma.notificationLogs.findUnique({
        where: { hashId },
        select: { id: true },
      });

      if (notification) {
        await this.prisma.emailLogs.create({
          data: {
            notificationLogId: notification.id,
            toEmail,
            subject,
            template: templateKey,
            status,
            errorMessage,
          },
        });
      }
    }
  }
}
