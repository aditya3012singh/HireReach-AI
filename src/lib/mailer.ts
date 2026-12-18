import nodemailer from 'nodemailer';
import { ApplicationLog, SendEmailRequest } from '@/types';
import { appendApplication, getApplications, resolvePdfPath, saveApplications } from './storage';

export async function sendOutreachEmail(req: SendEmailRequest): Promise<{
  messageId: string;
  application: ApplicationLog;
}> {
  const gmailUser = req.gmailUser?.trim() || process.env.GMAIL_USER?.trim();
  const rawPass = req.gmailAppPassword?.trim() || process.env.GMAIL_APP_PASSWORD?.trim();
  const gmailPass = rawPass ? rawPass.replace(/\s+/g, '') : '';

  if (!gmailUser || !gmailPass) {
    throw new Error(
      'Gmail credentials are not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local or Settings.'
    );
  }

  if (!req.to || !req.to.includes('@')) {
    throw new Error('Please enter a valid recipient email address.');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  const attachments: {
    filename: string;
    path?: string;
    content?: Buffer;
    contentType: string;
  }[] = [];
  let attachedName: string | undefined;

  if (req.attachmentFileName) {
    const resolved = await resolvePdfPath(req.attachmentFileName);
    if (resolved) {
      attachedName = req.attachmentFileName;
      attachments.push({
        filename: 'Aditya_Singh_Resume.pdf',
        path: resolved,
        contentType: 'application/pdf',
      });
    } else if (req.attachmentBase64) {
      attachedName = req.attachmentFileName;
      attachments.push({
        filename: 'Aditya_Singh_Resume.pdf',
        content: Buffer.from(req.attachmentBase64, 'base64'),
        contentType: 'application/pdf',
      });
    }
  } else if (req.attachmentBase64) {
    attachedName = 'Tailored_Resume.pdf';
    attachments.push({
      filename: 'Aditya_Singh_Resume.pdf',
      content: Buffer.from(req.attachmentBase64, 'base64'),
      contentType: 'application/pdf',
    });
  }

  const info = await transporter.sendMail({
    from: `"Aditya Singh" <${gmailUser}>`,
    to: req.to.trim(),
    subject: req.subject.trim(),
    text: req.body,
    attachments,
    ...(req.replyToMessageId
      ? {
          inReplyTo: req.replyToMessageId,
          references: [req.replyToMessageId],
        }
      : {}),
  });

  const now = new Date();
  const followUpDate = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);

  const application: ApplicationLog = {
    id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now.toISOString(),
    followUpDueAt: followUpDate.toISOString(),
    companyName: req.companyName || 'Target Company',
    jobTitle: req.jobTitle || 'Target Role',
    jobDescription: req.jobDescription ? req.jobDescription.slice(0, 4000) : undefined,
    mode: req.mode || 'recruiter',
    recipientName: req.recipientName || '',
    recipientEmail: req.to.trim(),
    subject: req.subject.trim(),
    body: req.body,
    attachmentFileName: attachedName,
    status: req.mode === 'follow_up' ? 'follow_up_sent' : 'sent',
    messageId: info.messageId,
    followUpOfId: req.followUpOfId || undefined,
  };

  if (req.followUpOfId) {
    const existing = await getApplications();
    const marked = existing.map((a) =>
      a.id === req.followUpOfId ? { ...a, status: 'follow_up_sent' as const } : a
    );
    await saveApplications([application, ...marked]);
  } else {
    await appendApplication(application);
  }

  return {
    messageId: info.messageId,
    application,
  };
}
