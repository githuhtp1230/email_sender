import sgMail from '@sendgrid/mail';
import 'dotenv/config';

import discordInviteTemplate from './template/you-are-invited-to-the-reasonary-ai-discord-community/html.js';
import { alphaUsers } from './template/you-are-invited-to-the-reasonary-ai-discord-community/alpha-users.js';
import { newCreditsTemplateVi, newCreditsTemplateEn } from './template/you-have-received-new-credits/html.js';
import { receivers as newCreditsReceivers } from './template/you-have-received-new-credits/receiver.js';
import { logger } from './logger.js';

const TEMPLATE_REGISTRY = {
  'discord-invite': {
    template: discordInviteTemplate,
    receivers: alphaUsers,
    text: 'You are invited to join the Reasonary AI Discord community',
  },
  'new-credits-vi': {
    template: newCreditsTemplateVi,
    receivers: newCreditsReceivers,
    text: 'Ban vua duoc cap them credits moi tren Reasonary AI',
  },
  'new-credits-en': {
    template: newCreditsTemplateEn,
    receivers: newCreditsReceivers,
    text: 'You have received new credits on Reasonary AI',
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

const send = async ({ to, template, text }) => {
  const msg = {
    to,
    from: 'support@reasonary.ai',
    subject: template.subject,
    text,
    headers: {
      'List-Unsubscribe': `<mailto:unsubscribe@reasonary.ai>, <https://reasonary.ai/unsubscribe?email=${encodeURIComponent(to)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    html: template.html,
    trackingSettings: {
      clickTracking: {
        enable: true,
        enableText: true,
      },
    },
  };

  const [response] = await sgMail.send(msg);
  return response;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const resolvedTemplateKey = resolveTemplateKey(args.template, args.language);
  const selected = TEMPLATE_REGISTRY[resolvedTemplateKey];

  if (!process.env.SEND_GRID_API_KEY) {
    throw new Error('Missing SEND_GRID_API_KEY in .env');
  }

  if (!selected) {
    throw new Error(`Unknown template "${args.template}" (resolved: "${resolvedTemplateKey}"). Available: discord-invite, new-credits`);
  }

  sgMail.setApiKey(process.env.SEND_GRID_API_KEY);

  let recipients = selected.receivers;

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

  logger.info('--- SendGrid sender ---');
  logger.info(`Template: ${args.template}`);
  logger.info(`Language: ${args.language}`);
  logger.info(`Resolved template: ${resolvedTemplateKey}`);
  logger.info(`Recipients: ${recipients.length}`);
  logger.info(`Delay: ${args.delayMs}ms`);
  logger.info(`Dry run: ${args.dryRun ? 'yes' : 'no'}`);
  logger.info('-----------------------');

  for (let i = 0; i < recipients.length; i += 1) {
    const to = recipients[i];

    if (args.dryRun) {
      logger.info(`• [DRY RUN ${i + 1}/${recipients.length}] ${to}`);
    } else {
      try {
        const res = await send({ to, template: selected.template, text: selected.text });
        if (res?.statusCode === 202) {
          logger.info(`✓ [${i + 1}/${recipients.length}] ${to}`);
        } else {
          logger.error(`✗ [${i + 1}/${recipients.length}] ${to} (status: ${res?.statusCode ?? 'unknown'})`);
        }
      } catch (error) {
        logger.error(`✗ [${i + 1}/${recipients.length}] ${to}: ${error.message}`);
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
