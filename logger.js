import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logDir = path.join(__dirname, 'logs');

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

const LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];
const levelPriority = {
  fatal: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  trace: 5,
};

const minLevel = process.env.NODE_ENV === 'production' ? 'info' : 'trace';

const getDate = () => new Date().toISOString().slice(0, 10);
const getTimestamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

const appendLine = (filePath, line) => {
  try {
    fs.appendFileSync(filePath, `${line}\n`, 'utf8');
  } catch {
    // ignore logger file write errors
  }
};

const shouldLog = (level) => levelPriority[level] <= levelPriority[minLevel];

const writeLog = (level, message, meta = undefined) => {
  if (!LEVELS.includes(level) || !shouldLog(level)) return;

  const timestamp = getTimestamp();
  const metaText = meta ? ` ${JSON.stringify(meta)}` : '';
  const line = `[${timestamp}] ${level}: ${message}${metaText}`;

  const date = getDate();
  appendLine(path.join(logDir, `combined-${date}.log`), line);
  appendLine(path.join(logDir, `${level}-${date}.log`), line);

  if (level === 'error' || level === 'warn' || level === 'fatal') {
    appendLine(path.join(logDir, `error-warn-${date}.log`), line);
  }

  if (levelPriority[level] <= levelPriority.error) {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
};

export const logger = {
  fatal: (message, meta) => writeLog('fatal', message, meta),
  error: (message, meta) => writeLog('error', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  debug: (message, meta) => writeLog('debug', message, meta),
  trace: (message, meta) => writeLog('trace', message, meta),
};
