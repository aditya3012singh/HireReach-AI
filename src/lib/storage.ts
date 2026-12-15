import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { ApplicationLog, DiscoveredJob } from '@/types';

const ROOT_DIR = process.cwd();
export const MASTER_TEX_PATH = path.join(ROOT_DIR, 'resume.tex');
export const MASTER_PDF_NAME = 'ADITYA_SINGH_RESUME.pdf';
export const MASTER_PDF_PATH = path.join(ROOT_DIR, MASTER_PDF_NAME);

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
export const INTAKE_DIR = path.join(DATA_DIR, 'intake');
const OVERRIDE_MASTER_TEX_PATH = path.join(DATA_DIR, 'resume_override.tex');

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
  if (WRITABLE_BASE !== ROOT_DIR && (await fileExists(OVERRIDE_MASTER_TEX_PATH))) {
    return fs.readFile(OVERRIDE_MASTER_TEX_PATH, 'utf-8');
  }
  if (await fileExists(MASTER_TEX_PATH)) {
    return fs.readFile(MASTER_TEX_PATH, 'utf-8');
  }
  return '';
}

export async function writeMasterTex(content: string): Promise<void> {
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
  return readJsonFile<ApplicationLog[]>(APPLICATIONS_FILE, []);
}

export async function saveApplications(apps: ApplicationLog[]): Promise<void> {
  await writeJsonFile(APPLICATIONS_FILE, apps);
}

export async function appendApplication(app: ApplicationLog): Promise<ApplicationLog[]> {
  const existing = await getApplications();
  const updated = [app, ...existing];
  await saveApplications(updated);
  return updated;
}

export async function getQueuedJobs(): Promise<DiscoveredJob[]> {
  return readJsonFile<DiscoveredJob[]>(QUEUED_JOBS_FILE, []);
}

export async function saveQueuedJobs(jobs: DiscoveredJob[]): Promise<void> {
  await writeJsonFile(QUEUED_JOBS_FILE, jobs);
}

export interface ExtensionIntakePayload {
  id: string;
  kind: 'post' | 'job';
  url: string;
  authorName?: string;
  recruiterName?: string;
  justApplied?: boolean;
  jobTitle?: string;
  companyName?: string;
  text: string;
  createdAt: string;
}

export async function saveIntakePayload(payload: ExtensionIntakePayload): Promise<void> {
  await ensureDir(INTAKE_DIR);
  const safeId = sanitizeFileName(payload.id);
  await fs.writeFile(path.join(INTAKE_DIR, `${safeId}.json`), JSON.stringify(payload, null, 2), 'utf-8');
}

export async function readIntakePayload(id: string): Promise<ExtensionIntakePayload | null> {
  const safeId = sanitizeFileName(id);
  return readJsonFile<ExtensionIntakePayload | null>(path.join(INTAKE_DIR, `${safeId}.json`), null);
}
