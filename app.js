import 'dotenv/config';
import nodemailer from 'nodemailer';
import xlsx from 'xlsx';

import discordInviteTemplate from './template/your-exclusive-invite-to-the-reasonary-ai-community/html.js';
import { newCreditsTemplateVi, newCreditsTemplateEn } from './template/you-have-received-new-credits/html.js';
import { receivers as newCreditsReceivers } from './template/you-have-received-new-credits/receiver.js';
import { logger } from './logger.js';

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.ionos.com',
  port: parseInt(process.env.EMAIL_PORT || '465', 10),
  secure: true,
  auth: {
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASS || '',
  },
});

const TEMPLATE_REGISTRY = {
  'discord-invite': {
    template: discordInviteTemplate,
    getRecipients: async () => readEmailColumnFromExcel('./template/your-exclusive-invite-to-the-reasonary-ai-community/receiver.xlsx', 2),
  },
  'new-credits-vi': {
    template: newCreditsTemplateVi,
    getRecipients: async () => newCreditsReceivers,
  },
  'new-credits-en': {
    template: newCreditsTemplateEn,
    getRecipients: async () => newCreditsReceivers,
  },
};

const parseArgs = (argv) => {
  const args = {
    template: process.env.EMAIL_TEMPLATE || 'new-credits-en',
    delayMs: Number(process.env.SEND_DELAY_MS || 1000),
    limit: undefined,
    only: [],
    dryRun: false,
    language: (process.env.EMAIL_LANGUAGE || 'en').toLowerCase(),
  };

  for (const raw of argv) {
    if (raw.startsWith('--template=')) args.template = raw.split('=')[1];
    if (raw.startsWith('--delay=')) args.delayMs = Number(raw.split('=')[1]);
    if (raw.startsWith('--limit=')) args.limit = Number(raw.split('=')[1]);
    if (raw.startsWith('--only=')) {
      args.only = raw
        .split('=')[1]
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean);
    }
    if (raw.startsWith('--language=')) args.language = raw.split('=')[1].toLowerCase();
    if (raw === '--dry-run') args.dryRun = true;
  }

  return args;
};

const resolveTemplateKey = (template, language) => {
  if (template === 'new-credits') {
    return language === 'vi' ? 'new-credits-vi' : 'new-credits-en';
  }
  return template;
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendEmail = async (to, template) => {
  await transporter.sendMail({
    from: '"Reasonary AI" <support@reasonary.ai>',
    to,
    subject: template.subject,
    html: template.html,
  });
};

const readEmailColumnFromExcel = async (filePath, columnIndex) => {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
  const colIndex = columnIndex - 1;

  return data
    .map((row) => row[colIndex])
    .filter((val) => val !== undefined && val !== null && val !== '');
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const resolvedTemplateKey = resolveTemplateKey(args.template, args.language);
  const selected = TEMPLATE_REGISTRY[resolvedTemplateKey];

  if (!selected) {
    throw new Error(`Unknown template "${args.template}" (resolved: "${resolvedTemplateKey}"). Available: discord-invite, new-credits`);
  }

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error('Missing EMAIL_USER or EMAIL_PASS in .env');
  }

  let recipients = await selected.getRecipients();

  if (args.only.length > 0) {
    recipients = args.only;
  }

  if (Number.isFinite(args.limit) && args.limit > 0) {
    recipients = recipients.slice(0, args.limit);
  }

  if (recipients.length === 0) {
    logger.warn('No recipients found to send.');
    return;
  }

  logger.info('--- SMTP sender ---');
  logger.info(`Template: ${args.template}`);
  logger.info(`Language: ${args.language}`);
  logger.info(`Resolved template: ${resolvedTemplateKey}`);
  logger.info(`Recipients: ${recipients.length}`);
  logger.info(`Delay: ${args.delayMs}ms`);
  logger.info(`Dry run: ${args.dryRun ? 'yes' : 'no'}`);
  logger.info('-------------------');

  for (let i = 0; i < recipients.length; i += 1) {
    const email = recipients[i];

    if (args.dryRun) {
      logger.info(`• [DRY RUN ${i + 1}/${recipients.length}] ${email}`);
    } else {
      try {
        await sendEmail(email, selected.template);
        logger.info(`✓ [${i + 1}/${recipients.length}] ${email}`);
      } catch (error) {
        logger.error(`✗ [${i + 1}/${recipients.length}] ${email}: ${error.message}`);
      }
    }

    if (i < recipients.length - 1 && args.delayMs > 0) {
      await wait(args.delayMs);
    }
  }
};

main().catch((error) => {
  logger.fatal(`Error sending email: ${error.message || error}`);
  process.exit(1);
});
