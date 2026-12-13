export const STAFFING_LEVELS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as const;

export const DEFAULT_VENUES: string[] = ['禮堂', '雨天操場'];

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
  eventName?: string;
  gradeRemarks?: Record<string, string>;
  venues?: string[];
  gradeClasses?: Record<string, string[]>;
}

export function getEffectiveVenues(config?: Pick<SysConfig, 'venues'> | null): string[] {
  if (Array.isArray(config?.venues) && config.venues.length > 0) {
    return [...config.venues];
  }
  return [...DEFAULT_VENUES];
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

export type DutySlotKey = 'recess1' | 'recess2' | 'lunch2';

export interface DutySlotMeta {
  key: DutySlotKey;
  label: string;
  time: string;
  posts: string[];
  remark?: string;
}

export const DUTY_SLOTS: DutySlotMeta[] = [
  {
    key: 'recess1',
    label: '小息一',
    time: '09:45-10:00',
    posts: ['6樓', '5樓', '4樓', '3樓', '2樓', '1樓前後梯', '地下'],
  },
  {
    key: 'recess2',
    label: '小息二',
    time: '11:10-11:25',
    posts: ['6樓', '5樓', '4樓', '3樓', '2樓', '1樓前後梯', '地下'],
    remark: '【小息】一樓(1/F)當值安排：首5分鐘於前梯值守，小息結束前5分鐘則轉往後梯。',
  },
  {
    key: 'lunch2',
    label: '午膳二',
    time: '13:05-13:35',
    posts: ['6樓', '5樓', '4樓', '3樓', '2樓', '地下'],
    remark: '【午膳二】地下當值崗位：(1)在新翼操場當值(AI驛站)、(2)花園及玻璃門、(3)操場',
  },
];

// Preset weekday duty tables transcribed from school PDF (1=星期一 .. 5=星期五)
export const DEFAULT_WEEKDAY_DUTIES: Record<
  number,
  Record<DutySlotKey, Record<string, string[]>>
> = {
  1: {
    recess1: {
      '6樓': ['榮', '文'],
      '5樓': ['俞', '菁'],
      '4樓': ['晴', '廖'],
      '3樓': ['珊'],
      '2樓': ['杰', '慧'],
      '1樓前後梯': ['淑'],
      '地下': ['殷', '欣'],
    },
    recess2: {
      '6樓': ['榮', '呂'],
      '5樓': ['晴', '紫'],
      '4樓': ['鈴', '丁'],
      '3樓': ['馨'],
      '2樓': ['容', '秦'],
      '1樓前後梯': ['徐'],
      '地下': ['穎', '殷'],
    },
    lunch2: {
      '6樓': ['嘉', '楊'],
      '5樓': ['盈', '沈'],
      '4樓': ['禮', '安'],
      '3樓': ['綺', '欣'],
      '2樓': ['妤', '梁'],
      '地下': ['(1)鈴', '(2)學', '(3)淑'],
    },
  },
  2: {
    recess1: {
      '6樓': ['瑋', '芳'],
      '5樓': ['多', '晴'],
      '4樓': ['廖', '榮'],
      '3樓': ['雅'],
      '2樓': ['菁', '容'],
      '1樓前後梯': ['淑'],
      '地下': ['穎', '欣'],
    },
    recess2: {
      '6樓': ['徐', '呂'],
      '5樓': ['紫', '燕'],
      '4樓': ['丁', '榮'],
      '3樓': ['懿'],
      '2樓': ['容', '雅'],
      '1樓前後梯': ['麗'],
      '地下': ['鈴', '賢'],
    },
    lunch2: {
      '6樓': ['綺', '文'],
      '5樓': ['珊', '禮'],
      '4樓': ['丁', '沈'],
      '3樓': ['懿', '盈'],
      '2樓': ['學', '梁'],
      '地下': ['(1)穎', '(2)蔡', '(3)嘉'],
    },
  },
  3: {
    recess1: {
      '6樓': ['珮', '詩'],
      '5樓': ['菁', '呂'],
      '4樓': ['紫', '健'],
      '3樓': ['兒'],
      '2樓': ['容', '杰'],
      '1樓前後梯': ['榮'],
      '地下': ['徐', '蔡'],
    },
    recess2: {
      '6樓': ['馨', '慧'],
      '5樓': ['淇', '瑋'],
      '4樓': ['丁', '呂'],
      '3樓': ['蘇'],
      '2樓': ['杰', '珮'],
      '1樓前後梯': ['俞'],
      '地下': ['穎', '楊'],
    },
    lunch2: {
      '6樓': ['學', '馬'],
      '5樓': ['浩', '綺'],
      '4樓': ['文', '欣'],
      '3樓': ['禮', '燕'],
      '2樓': ['妤', '梁'],
      '地下': ['(1)鈴', '(2)蔡', '(3)嘉'],
    },
  },
  4: {
    recess1: {
      '6樓': ['珮', '婉'],
      '5樓': ['淇', '謙'],
      '4樓': ['嘉', '呂'],
      '3樓': ['蔡'],
      '2樓': ['慧', '俞'],
      '1樓前後梯': ['多'],
      '地下': ['穎', '殷'],
    },
    recess2: {
      '6樓': ['雅', '蔡'],
      '5樓': ['麗', '晴'],
      '4樓': ['丁', '廖'],
      '3樓': ['淑'],
      '2樓': ['呂', '菁'],
      '1樓前後梯': ['娜'],
      '地下': ['穎', '徐'],
    },
    lunch2: {
      '6樓': ['馬', '浩'],
      '5樓': ['珊', '懿'],
      '4樓': ['楊', '欣'],
      '3樓': ['安', '沈'],
      '2樓': ['妤', '梁'],
      '地下': ['(1)穎', '(2)燕', '(3)文'],
    },
  },
  5: {
    recess1: {
      '6樓': ['靖', '馨'],
      '5樓': ['鄺', '浩'],
      '4樓': ['蔡', '芳'],
      '3樓': ['淑'],
      '2樓': ['婉', '雅'],
      '1樓前後梯': ['殷'],
      '地下': ['鈴', '徐'],
    },
    recess2: {
      '6樓': ['淇', '浩'],
      '5樓': ['徐', '謙'],
      '4樓': ['晴', '蘇'],
      '3樓': ['書'],
      '2樓': ['珮', '慧'],
      '1樓前後梯': ['懿'],
      '地下': ['鈴', '紫'],
    },
    lunch2: {
      '6樓': ['浩', '馬'],
      '5樓': ['珊', '綺'],
      '4樓': ['沈', '懿'],
      '3樓': ['燕', '鈴'],
      '2樓': ['盈', '梁'],
      '地下': ['(1)穎', '(2)安', '(3)楊'],
    },
  },
};

export interface DayDutySchedule {
  weekday: number; // 1 (Mon) to 5 (Fri)
  overloadThreshold: number; // default 5
  disabledSlots?: DutySlotKey[]; // e.g. ['lunch2'] for half-day school
  slots: Record<DutySlotKey, Record<string, string[]>>;
}

export function getWeekdayFromDate(dateStr: string): number {
  try {
    const match = dateStr.match(/\d{4}-\d{2}-\d{2}/);
    const d = new Date(match ? match[0] : dateStr);
    if (isNaN(d.getTime())) return 1;
    const day = d.getDay(); // 0=Sun, 1=Mon..5=Fri, 6=Sat
    if (day >= 1 && day <= 5) return day;
    return 1;
  } catch {
    return 1;
  }
}

export function getActualWeekdayLabel(dateStr: string): string {
  const labels = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  try {
    const match = dateStr.match(/\d{4}-\d{2}-\d{2}/);
    const d = new Date(match ? match[0] : dateStr);
    if (isNaN(d.getTime())) return '';
    return labels[d.getDay()] || '';
  } catch {
    return '';
  }
}

export function createDefaultDutySchedule(weekday: number, overloadThreshold = 5): DayDutySchedule {
  const safeDay = weekday >= 1 && weekday <= 5 ? weekday : 1;
  return {
    weekday: safeDay,
    overloadThreshold,
    disabledSlots: [],
    slots: JSON.parse(JSON.stringify(DEFAULT_WEEKDAY_DUTIES[safeDay])),
  };
}

export function getTeacherShortName(
  name: string,
  teacherDetails?: Record<string, { job: string; short: string }>
): string {
  if (!name) return '';
  return teacherDetails?.[name]?.short?.trim() || name;
}

export function stripDutyPrefix(entry: string): { prefix: string; token: string } {
  const m = entry.trim().match(/^(\(\d+\))(.*)$/);
  if (m) return { prefix: m[1], token: m[2].trim() };
  return { prefix: '', token: entry.trim() };
}

export function resolveDutyEntryToTeacher(
  entry: string,
  teacherList: string[],
  teacherDetails: Record<string, { job: string; short: string }>
): { fullName: string | null; shortName: string; prefix: string } {
  const { prefix, token } = stripDutyPrefix(entry);
  if (teacherList.includes(token)) {
    return {
      fullName: token,
      shortName: getTeacherShortName(token, teacherDetails),
      prefix,
    };
  }
  const matched = teacherList.find(
    (t) => teacherDetails[t]?.short?.trim() === token
  );
  if (matched) {
    return { fullName: matched, shortName: token, prefix };
  }
  return { fullName: null, shortName: token, prefix };
}

export interface ActivityCell {
  act: string;
  loc: string;
  teachers: string[];
  hosts?: string[];
}

export interface ActivityDayData {
  eventName: string;
  eventDate: string;
  recessBeforePeriods: number[];
  cells: Record<string, ActivityCell>;
  dutySchedule?: DayDutySchedule;
}

export interface VenueOccupyInfo {
  occupied: boolean;
  note: string;
}

export interface SavePayload {
  sysConfig: SysConfig;
  activeDay: string;
  activeTab: string;
  staffing: StaffingState;
  venueSchedule: Record<string, any>;
  venueOccupied?: Record<string, Record<string, Record<number, VenueOccupyInfo>>>;
  activityBoard?: Record<string, ActivityDayData>;
  isTwoWaySynced?: boolean;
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
  adminPinVault?: string;
  creatorShort?: string;
  creatorFullName?: string;
  lastEditorShort?: string;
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

const ADMIN_MASTER_SALT = 'cw_admin_v662_salt_9f2b';
const ADMIN_MASTER_HASH =
  'c9234993de094b62876d49a2d80d7817081a6278ba4d0c6bc6af04aa8cf88ae6';

export function verifyAdminPassword(password: string): boolean {
  if (!password) return false;
  return sha256(`${ADMIN_MASTER_SALT}:${password}`) === ADMIN_MASTER_HASH;
}

export function encryptPinForAdmin(pin: string, pinSalt: string): string {
  if (!isValidPin(pin)) return '';
  const keyHex = sha256(`${ADMIN_MASTER_HASH}:${pinSalt}:vault`);
  let out = '';
  for (let i = 0; i < pin.length; i++) {
    const keyByte = parseInt(keyHex.slice(i * 2, i * 2 + 2), 16);
    const encByte = pin.charCodeAt(i) ^ keyByte;
    out += encByte.toString(16).padStart(2, '0');
  }
  return out;
}

export function decryptPinForAdmin(
  record: SaveRecord,
  adminPassword: string
): string | null {
  if (!verifyAdminPassword(adminPassword)) return null;
  if (!record.adminPinVault || record.adminPinVault.length !== 8) return null;
  const keyHex = sha256(`${ADMIN_MASTER_HASH}:${record.pinSalt}:vault`);
  let pin = '';
  for (let i = 0; i < 4; i++) {
    const keyByte = parseInt(keyHex.slice(i * 2, i * 2 + 2), 16);
    const encByte = parseInt(record.adminPinVault.slice(i * 2, i * 2 + 2), 16);
    if (isNaN(encByte)) return null;
    pin += String.fromCharCode(encByte ^ keyByte);
  }
  return isValidPin(pin) ? pin : null;
}

export function matchTeacherByShortName(
  shortInput: string,
  teacherList: string[],
  teacherDetails: Record<string, { job: string; short: string }>
): { matched: boolean; short: string; fullNames: string[] } {
  const trimmed = (shortInput || '').trim();
  if (!trimmed || !Array.isArray(teacherList) || teacherList.length === 0) {
    return { matched: false, short: trimmed, fullNames: [] };
  }
  const fullNames = teacherList.filter((name) => {
    const detailShort = teacherDetails?.[name]?.short?.trim();
    if (detailShort) return detailShort === trimmed;
    return getTeacherShortName(name, teacherDetails) === trimmed;
  });
  return {
    matched: fullNames.length > 0,
    short: trimmed,
    fullNames,
  };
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
  payload: SavePayload,
  creator?: { short: string; fullName: string }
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
    adminPinVault: encryptPinForAdmin(pin, salt),
    creatorShort: creator?.short || undefined,
    creatorFullName: creator?.fullName || undefined,
    lastEditorShort: creator?.short || undefined,
    summary: buildSaveSummary(cleanPayload),
    data: cleanPayload,
  };
}

export function updateSaveRecord(
  existing: SaveRecord,
  payload: SavePayload,
  options?: { newName?: string; newPin?: string; editorShort?: string }
): SaveRecord {
  const now = new Date().toISOString();
  const cleanPayload = clonePayload(payload);
  let pinSalt = existing.pinSalt;
  let pinHash = existing.pinHash;
  let adminPinVault = existing.adminPinVault;
  if (options?.newPin && isValidPin(options.newPin)) {
    pinSalt = generateSalt();
    pinHash = hashPin(options.newPin, pinSalt);
    adminPinVault = encryptPinForAdmin(options.newPin, pinSalt);
  }
  return {
    ...existing,
    name: options?.newName ? options.newName.trim() : existing.name,
    updatedAt: now,
    pinSalt,
    pinHash,
    adminPinVault,
    lastEditorShort: options?.editorShort || existing.lastEditorShort,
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
