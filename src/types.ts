import type { Timestamp } from 'firebase/firestore';

export const ADMIN_ACCESS_CODE = '2278';
export const DEFAULT_COMMISSION_PERCENT = 20;

export const FIELD_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  workerNameMax: 80,
  codeHintMin: 2,
  codeHintMax: 32,
  addressMax: 240,
  organizationMax: 160,
  notesMax: 500,
  clientPhoneMax: 60,
  clientEmailMax: 160,
  contactPreferenceMax: 300,
  clientQuestionsMax: 1000,
  adminNoteMax: 500,
  messageTextMax: 2000,
  videoTitleMax: 120,
  videoUrlMax: 500,
  videoDescMax: 600,
  templateTitleMax: 120,
  templateCategoryMax: 60,
  templateContentMax: 3000,
  maxAmount: 1_000_000_000,
} as const;

export type CallStatus = 'pending' | 'agreed' | 'refused';
export type LeadAdminStatus = 'new' | 'in_progress' | 'paid' | 'refused';
export type RoleMode = 'admin' | 'worker';
export type WorkerGroup = 'group_1' | 'group_2';
export type TemplateAudience = 'all' | WorkerGroup;
export type LeadProductType = 'telegram_bot' | 'web_platform' | 'mobile_app' | 'game_2d';

export const WORKER_GROUPS: { value: WorkerGroup; label: string; shortLabel: string; description: string }[] = [
  {
    value: 'group_1',
    label: 'Группа 1',
    shortLabel: 'Гр. 1',
    description: 'Доступны 2 обучающих видео для первой группы',
  },
  {
    value: 'group_2',
    label: 'Группа 2',
    shortLabel: 'Гр. 2',
    description: 'Доступны 2 обучающих видео для второй группы',
  },
];

export const LEAD_PRODUCT_OPTIONS: { value: LeadProductType; label: string }[] = [
  { value: 'telegram_bot', label: 'Telegram-бот' },
  { value: 'web_platform', label: 'Веб-платформа или веб-сайт' },
  { value: 'mobile_app', label: 'Приложение' },
  { value: 'game_2d', label: '2D игра' },
];

export function normalizeWorkerGroup(value?: string): WorkerGroup {
  return value === 'group_2' ? 'group_2' : 'group_1';
}

export function getWorkerGroupLabel(value?: string): string {
  return value === 'group_2' ? 'Группа 2' : 'Группа 1';
}

export function getProductTypeLabel(value?: string): string {
  const match = LEAD_PRODUCT_OPTIONS.find((item) => item.value === value);
  return match ? match.label : 'Не указано';
}

export function getAudienceLabel(audience: TemplateAudience): string {
  if (audience === 'group_1') return 'Группа 1';
  if (audience === 'group_2') return 'Группа 2';
  return 'Все сотрудники';
}

export interface CommissionSettings {
  defaultPercent: number;
  currency: 'AMD';
  updatedAt?: Timestamp | null;
}

export interface Worker {
  id: string;
  name: string;
  codeHint: string;
  active: boolean;
  useDefaultPercent: boolean;
  customPercent: number;
  workerGroup?: WorkerGroup;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WorkerSession {
  uid: string;
  workerId: string;
  workerName: string;
  workerGroup?: WorkerGroup;
  codeHash: string;
  updatedAt?: Timestamp | null;
}

export interface CallRecord {
  id: string;
  workerId: string;
  workerName: string;
  address: string;
  organization: string;
  callStatus: CallStatus;
  notes: string;
  leadId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Lead {
  id: string;
  workerId: string;
  workerName: string;
  callId: string;
  organization: string;
  address: string;
  clientPhone: string;
  clientEmail: string;
  contactPreference: string;
  clientQuestions: string;
  productType?: LeadProductType | '';
  adminStatus: LeadAdminStatus;
  checkAmount: number;
  commissionPercent: number;
  workerEarning: number;
  adminNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  workerId: string;
  senderRole: 'admin' | 'worker';
  senderName: string;
  text: string;
  readByAdmin: boolean;
  readByWorker: boolean;
  createdAt?: Timestamp | null;
}

export interface TrainingGroupDoc {
  groupTitle: string;
  video1Title: string;
  video1Url: string;
  video1Description: string;
  video2Title: string;
  video2Url: string;
  video2Description: string;
  updatedAt?: Timestamp | null;
}

export interface TextTemplate {
  id: string;
  title: string;
  category: string;
  content: string;
  audience: TemplateAudience;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function createEmptyTrainingGroup(group: WorkerGroup): TrainingGroupDoc {
  return {
    groupTitle: getWorkerGroupLabel(group),
    video1Title: 'Обучающее видео 1',
    video1Url: '',
    video1Description: '',
    video2Title: 'Обучающее видео 2',
    video2Url: '',
    video2Description: '',
  };
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function formatAMD(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('ru-RU')} ֏`;
}

export function formatDateTime(ts?: Timestamp | null): string {
  if (!ts) return 'Только что';
  const date = ts.toDate();
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeWorkerEarning(checkAmount: number, percent: number): number {
  if (!Number.isFinite(checkAmount) || !Number.isFinite(percent)) return 0;
  return Math.max(0, Math.round((checkAmount * percent) / 100));
}

export async function hashAccessCode(rawCode: string): Promise<string> {
  const normalized = rawCode.trim();
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateWorkerCode(length = 4): string {
  const digits = '0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += digits.charAt(Math.floor(Math.random() * digits.length));
  }
  if (result === ADMIN_ACCESS_CODE) {
    return '2279';
  }
  return result;
}
