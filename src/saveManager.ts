export const STAFFING_LEVELS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as const;

export const DEFAULT_GRADE_CLASSES: Record<string, string[]> = {
  P1: ['1A', '1B', '1C', '1D'],
  P2: ['2A', '2B', '2C', '2D', '2E'],
  P3: ['3A', '3B', '3C', '3D'],
  P4: ['4A', '4B', '4C', '4D', '4E'],
  P5: ['5A', '5B', '5C', '5D', '5E'],
  P6: ['6A', '6B', '6C', '6D', '6E'],
};

export interface SysConfig {
  selectedGrades: string[];
  daysCount: number;
  periodsCount: number;
  startDate: string;
  gradeClasses?: Record<string, string[]>;
}

export function getEffectiveGradeClasses(config?: Pick<SysConfig, 'gradeClasses'> | null): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  STAFFING_LEVELS.forEach((lvl) => {
    const custom = config?.gradeClasses?.[lvl];
    result[lvl] = Array.isArray(custom) ? [...custom] : [...DEFAULT_GRADE_CLASSES[lvl]];
  });
  return result;
}

export function getClassesForConfig(config: SysConfig, gradeFilter = 'ALL'): string[] {
  const gradeClasses = getEffectiveGradeClasses(config);
  if (gradeFilter !== 'ALL') {
    if (!config.selectedGrades.includes(gradeFilter)) return [];
    return gradeClasses[gradeFilter] || [];
  }
  return STAFFING_LEVELS.filter((lvl) => config.selectedGrades.includes(lvl)).flatMap(
    (lvl) => gradeClasses[lvl] || []
  );
}

export function getAllConfiguredClasses(config: SysConfig): string[] {
  const gradeClasses = getEffectiveGradeClasses(config);
  return STAFFING_LEVELS.flatMap((lvl) => gradeClasses[lvl] || []);
}

export interface SubjectTeacher {
  subject: string;
  teacher: string;
}

export interface ClassInfo {
  head: string;
  subjects: SubjectTeacher[];
}

export interface StaffingSlot {
  classId: string;
  period: number;
  teachers: string[];
  capacity: number;
}

export interface StaffingState {
  schedule: Record<string, StaffingSlot[]>;
  teacherList: string[];
  teacherDetails: Record<string, { job: string; short: string }>;
  classTeacherInfo: Record<string, ClassInfo>;
  isDataLoaded: boolean;
  excludedTeachers: string[];
  autoExcludedReasons: Record<string, string>;
  defaultCapacity: number;
  assignMode: 'AVERAGE' | 'JOB_BASED';
  jobTargets: Record<string, number>;
  jobLimitScope?: 'GLOBAL' | 'DAILY';
  assignOrder?: ('class_head' | 'subject_teacher' | 'cross_fill')[];
}

export interface ActivityCell {
  act: string;
  loc: string;
  teachers: string[];
}

export interface ActivityDayData {
  eventName: string;
  eventDate: string;
  recessBeforePeriods: number[];
  cells: Record<string, ActivityCell>;
}

export interface SavePayload {
  sysConfig: SysConfig;
  activeDay: string;
  activeTab: string;
  staffing: StaffingState;
  venueSchedule: Record<string, any>;
  activityBoard?: Record<string, ActivityDayData>;
}

export interface SaveMetadataSummary {
  startDate: string;
  daysCount: number;
  periodsCount: number;
  selectedGrades: string[];
  teacherCount: number;
  excludedCount: number;
}

export interface SaveRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  pinSalt: string;
  pinHash: string;
  summary: SaveMetadataSummary;
  data: SavePayload;
}

const LOCAL_SAVES_KEY = 'curriculum_saves_v1';
const LOCAL_DELETED_IDS_KEY = 'curriculum_deleted_saves_v1';

// Pure-JS SHA-256 so PIN hashing works in both HTTPS and non-HTTPS local/LAN contexts.
function sha256(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const encoded = unescape(encodeURIComponent(ascii));
  const len = encoded.length;
  const bitLen = len * 8;
  const padded = encoded + '\x80';
  const msgWords: number[] = [];
  for (let i = 0; i < padded.length; i++) {
    msgWords[i >> 2] |= padded.charCodeAt(i) << (((3 - i) % 4) * 8);
  }
  const totalWords = (((padded.length + 8 + 63) >> 6) << 4);
  while (words.length < totalWords) words.push(0);
  for (let i = 0; i < msgWords.length; i++) words[i] = msgWords[i] || 0;
  words[totalWords - 2] = Math.floor(bitLen / maxWord);
  words[totalWords - 1] = bitLen | 0;
  void asciiBitLength;

  for (let j = 0; j < words.length; j += 16) {
    const w = words.slice(j, j + 16);
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      if (i >= 16) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
        const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }

      const a = hash[0];
      const b = hash[1];
      const c = hash[2];
      const d = hash[3];
      const e = hash[4];
      const f = hash[5];
      const g = hash[6];
      const h = hash[7];

      const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + k[i] + w[i]) | 0;
      const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) | 0;

      hash[7] = g;
      hash[6] = f;
      hash[5] = e;
      hash[4] = (d + temp1) | 0;
      hash[3] = c;
      hash[2] = b;
      hash[1] = a;
      hash[0] = (temp1 + temp2) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function generateSalt(): string {
  const bytes = new Uint8Array(8);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hashPin(pin: string, salt: string): string {
  return sha256(`${salt}:${pin}`);
}

export function verifyPin(pin: string, record: SaveRecord): boolean {
  if (!isValidPin(pin)) return false;
  return hashPin(pin, record.pinSalt) === record.pinHash;
}

export function buildSaveSummary(payload: SavePayload): SaveMetadataSummary {
  return {
    startDate: payload.sysConfig.startDate,
    daysCount: payload.sysConfig.daysCount,
    periodsCount: payload.sysConfig.periodsCount,
    selectedGrades: [...payload.sysConfig.selectedGrades],
    teacherCount: payload.staffing.teacherList.length,
    excludedCount: payload.staffing.excludedTeachers.length,
  };
}

export function clonePayload(payload: SavePayload): SavePayload {
  return JSON.parse(JSON.stringify(payload));
}

export function createSaveRecord(
  name: string,
  pin: string,
  payload: SavePayload
): SaveRecord {
  const now = new Date().toISOString();
  const salt = generateSalt();
  const cleanPayload = clonePayload(payload);
  return {
    id: `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
    pinSalt: salt,
    pinHash: hashPin(pin, salt),
    summary: buildSaveSummary(cleanPayload),
    data: cleanPayload,
  };
}

export function updateSaveRecord(
  existing: SaveRecord,
  payload: SavePayload,
  options?: { newName?: string; newPin?: string }
): SaveRecord {
  const now = new Date().toISOString();
  const cleanPayload = clonePayload(payload);
  let pinSalt = existing.pinSalt;
  let pinHash = existing.pinHash;
  if (options?.newPin && isValidPin(options.newPin)) {
    pinSalt = generateSalt();
    pinHash = hashPin(options.newPin, pinSalt);
  }
  return {
    ...existing,
    name: options?.newName ? options.newName.trim() : existing.name,
    updatedAt: now,
    pinSalt,
    pinHash,
    summary: buildSaveSummary(cleanPayload),
    data: cleanPayload,
  };
}

export function createDefaultStaffingState(): StaffingState {
  return {
    schedule: {},
    teacherList: [],
    teacherDetails: {},
    classTeacherInfo: {},
    isDataLoaded: false,
    excludedTeachers: [],
    autoExcludedReasons: {},
    defaultCapacity: 2,
    assignMode: 'AVERAGE',
    jobTargets: { 副校長: 1, 主任: 3 },
    jobLimitScope: 'GLOBAL',
    assignOrder: ['class_head', 'subject_teacher', 'cross_fill'],
  };
}

export function loadLocalSaves(): SaveRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SAVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortSavesByUpdatedAt(parsed);
  } catch (e) {
    console.warn('Failed to parse local saves:', e);
    return [];
  }
}

export function persistLocalSaves(saves: SaveRecord[]): void {
  try {
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(sortSavesByUpdatedAt(saves)));
  } catch (e) {
    console.error('Failed to persist local saves:', e);
  }
}

export function loadDeletedSaveIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markSaveIdDeleted(id: string): void {
  try {
    const ids = new Set(loadDeletedSaveIds());
    ids.add(id);
    localStorage.setItem(LOCAL_DELETED_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors
  }
}

export function clearDeletedSaveId(id: string): void {
  try {
    const ids = loadDeletedSaveIds().filter((x) => x !== id);
    localStorage.setItem(LOCAL_DELETED_IDS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function sortSavesByUpdatedAt(saves: SaveRecord[]): SaveRecord[] {
  return [...saves].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function mergeSaves(
  localSaves: SaveRecord[],
  cloudSaves: SaveRecord[],
  deletedIds: string[]
): SaveRecord[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, SaveRecord>();

  for (const s of localSaves) {
    if (!deletedSet.has(s.id)) {
      map.set(s.id, s);
    }
  }
  for (const cs of cloudSaves) {
    if (deletedSet.has(cs.id)) continue;
    const existing = map.get(cs.id);
    if (
      !existing ||
      new Date(cs.updatedAt).getTime() > new Date(existing.updatedAt).getTime()
    ) {
      map.set(cs.id, cs);
    }
  }

  return sortSavesByUpdatedAt(Array.from(map.values()));
}

export function formatSaveDate(iso: string): string {
  try {
    const d = new Date(iso);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  } catch {
    return iso;
  }
}
