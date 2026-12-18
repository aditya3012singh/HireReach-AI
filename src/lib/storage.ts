import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import path from 'path';
import {
  ApplicationLog,
  BatchPostItem,
  DiscoveredJob,
  FeedScanState,
} from '@/types';

const ROOT_DIR = process.cwd();
export const MASTER_TEX_PATH = path.join(ROOT_DIR, 'resume.tex');
export const MASTER_PDF_NAME = 'ADITYA_SINGH_RESUME.pdf';
export const MASTER_PDF_PATH = path.join(ROOT_DIR, MASTER_PDF_NAME);

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return Boolean(getUpstashConfig());
}

/**
 * Checks whether the project root is writable (local / Railway / VPS) vs read-only (Vercel / Lambda).
 * Uses os.tmpdir() automatically when the root filesystem is read-only.
 */
function resolveWritableBaseDir(): string {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'hirereach');
  }
  try {
    fsSync.accessSync(ROOT_DIR, fsSync.constants.W_OK);
    return ROOT_DIR;
  } catch {
    return path.join(os.tmpdir(), 'hirereach');
  }
}

const WRITABLE_BASE = resolveWritableBaseDir();
export const GENERATED_RESUMES_DIR = path.join(WRITABLE_BASE, 'generated-resumes');
export const DATA_DIR = path.join(WRITABLE_BASE, 'data');
export const APPLICATIONS_FILE = path.join(DATA_DIR, 'applications.json');
export const QUEUED_JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
export const FEED_SCAN_FILE = path.join(DATA_DIR, 'feed_scan.json');
export const INTAKE_DIR = path.join(DATA_DIR, 'intake');
const OVERRIDE_MASTER_TEX_PATH = path.join(DATA_DIR, 'resume_override.tex');

const REDIS_KEYS = {
  applications: 'hirereach:applications',
  jobs: 'hirereach:jobs',
  masterTex: 'hirereach:master_tex',
  intakePrefix: 'hirereach:intake:',
  feedScan: 'hirereach:feed_scan',
};

export function getStorageBackendName(): 'upstash-redis' | 'local-fs' | 'ephemeral-tmp' {
  if (isUpstashConfigured()) return 'upstash-redis';
  return WRITABLE_BASE === ROOT_DIR ? 'local-fs' : 'ephemeral-tmp';
}

async function redisCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Upstash Redis error (${res.status}): ${body.slice(0, 120)}`);
  }

  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(`Upstash Redis command error: ${data.error}`);
  }
  return (data.result ?? null) as T | null;
}

async function redisGetJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await redisCommand<string | null>(['GET', key]);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Upstash GET failed for ${key}:`, err);
    return null;
  }
}

async function redisSetJson<T>(key: string, value: T, exSeconds?: number): Promise<boolean> {
  try {
    const serialized = JSON.stringify(value);
    if (exSeconds && exSeconds > 0) {
      await redisCommand(['SET', key, serialized, 'EX', exSeconds]);
    } else {
      await redisCommand(['SET', key, serialized]);
    }
    return true;
  } catch (err) {
    console.error(`Upstash SET failed for ${key}:`, err);
    return false;
  }
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export function sanitizeFileName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readMasterTex(): Promise<string> {
  if (isUpstashConfigured()) {
    try {
      const fromRedis = await redisCommand<string | null>(['GET', REDIS_KEYS.masterTex]);
      if (fromRedis && fromRedis.trim()) return fromRedis;
    } catch (err) {
      console.error('Upstash readMasterTex failed, falling back to file:', err);
    }
  }
  if (WRITABLE_BASE !== ROOT_DIR && (await fileExists(OVERRIDE_MASTER_TEX_PATH))) {
    return fs.readFile(OVERRIDE_MASTER_TEX_PATH, 'utf-8');
  }
  if (await fileExists(MASTER_TEX_PATH)) {
    return fs.readFile(MASTER_TEX_PATH, 'utf-8');
  }
  return '';
}

export async function writeMasterTex(content: string): Promise<void> {
  if (isUpstashConfigured()) {
    await redisCommand(['SET', REDIS_KEYS.masterTex, content]).catch((err) => {
      console.error('Upstash writeMasterTex failed:', err);
    });
  }
  if (WRITABLE_BASE === ROOT_DIR) {
    await fs.writeFile(MASTER_TEX_PATH, content, 'utf-8');
    return;
  }
  await ensureDir(DATA_DIR);
  await fs.writeFile(OVERRIDE_MASTER_TEX_PATH, content, 'utf-8');
}

export async function resolvePdfPath(fileName: string): Promise<string | null> {
  const safeName = sanitizeFileName(fileName);
  if (safeName === MASTER_PDF_NAME && (await fileExists(MASTER_PDF_PATH))) {
    return MASTER_PDF_PATH;
  }
  const generatedPath = path.join(GENERATED_RESUMES_DIR, safeName);
  if (await fileExists(generatedPath)) {
    return generatedPath;
  }
  return null;
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile<T>(filePath: string, data: T): Promise<void> {
  await ensureDir(DATA_DIR);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export async function getApplications(): Promise<ApplicationLog[]> {
  if (isUpstashConfigured()) {
    const fromRedis = await redisGetJson<ApplicationLog[]>(REDIS_KEYS.applications);
    if (fromRedis) return fromRedis;
  }
  return readJsonFile<ApplicationLog[]>(APPLICATIONS_FILE, []);
}

export async function saveApplications(apps: ApplicationLog[]): Promise<void> {
  if (isUpstashConfigured()) {
    await redisSetJson(REDIS_KEYS.applications, apps);
  }
  await writeJsonFile(APPLICATIONS_FILE, apps).catch(() => {});
}

export async function appendApplication(app: ApplicationLog): Promise<ApplicationLog[]> {
  const existing = await getApplications();
  const updated = [app, ...existing];
  await saveApplications(updated);
  return updated;
}

export async function getQueuedJobs(): Promise<DiscoveredJob[]> {
  if (isUpstashConfigured()) {
    const fromRedis = await redisGetJson<DiscoveredJob[]>(REDIS_KEYS.jobs);
    if (fromRedis) return fromRedis;
  }
  return readJsonFile<DiscoveredJob[]>(QUEUED_JOBS_FILE, []);
}

export async function saveQueuedJobs(jobs: DiscoveredJob[]): Promise<void> {
  if (isUpstashConfigured()) {
    await redisSetJson(REDIS_KEYS.jobs, jobs);
  }
  await writeJsonFile(QUEUED_JOBS_FILE, jobs).catch(() => {});
}

export interface ExtensionIntakePayload {
  id: string;
  kind: 'post' | 'job' | 'batch';
  url: string;
  authorName?: string;
  recruiterName?: string;
  justApplied?: boolean;
  jobTitle?: string;
  companyName?: string;
  text: string;
  batchItems?: BatchPostItem[];
  createdAt: string;
}

export async function saveIntakePayload(payload: ExtensionIntakePayload): Promise<void> {
  const safeId = sanitizeFileName(payload.id);
  if (isUpstashConfigured()) {
    await redisSetJson(`${REDIS_KEYS.intakePrefix}${safeId}`, payload, 3600);
  }
  await ensureDir(INTAKE_DIR);
  await fs.writeFile(path.join(INTAKE_DIR, `${safeId}.json`), JSON.stringify(payload, null, 2), 'utf-8');
}

export async function readIntakePayload(id: string): Promise<ExtensionIntakePayload | null> {
  const safeId = sanitizeFileName(id);
  if (isUpstashConfigured()) {
    const fromRedis = await redisGetJson<ExtensionIntakePayload>(`${REDIS_KEYS.intakePrefix}${safeId}`);
    if (fromRedis) return fromRedis;
  }
  return readJsonFile<ExtensionIntakePayload | null>(path.join(INTAKE_DIR, `${safeId}.json`), null);
}

const EMPTY_FEED_SCAN_STATE: FeedScanState = { queue: [], dismissedIds: [] };

export async function getFeedScanState(): Promise<FeedScanState> {
  if (isUpstashConfigured()) {
    const fromRedis = await redisGetJson<FeedScanState>(REDIS_KEYS.feedScan);
    if (fromRedis && Array.isArray(fromRedis.queue)) {
      return {
        queue: fromRedis.queue,
        dismissedIds: Array.isArray(fromRedis.dismissedIds) ? fromRedis.dismissedIds : [],
      };
    }
  }
  const local = await readJsonFile<FeedScanState>(FEED_SCAN_FILE, EMPTY_FEED_SCAN_STATE);
  return {
    queue: Array.isArray(local.queue) ? local.queue : [],
    dismissedIds: Array.isArray(local.dismissedIds) ? local.dismissedIds : [],
  };
}

export async function saveFeedScanState(state: FeedScanState): Promise<void> {
  const cleanState: FeedScanState = {
    queue: (state.queue || []).slice(0, 60),
    dismissedIds: (state.dismissedIds || []).slice(-300),
  };
  if (isUpstashConfigured()) {
    await redisSetJson(REDIS_KEYS.feedScan, cleanState);
  }
  await writeJsonFile(FEED_SCAN_FILE, cleanState).catch(() => {});
}
