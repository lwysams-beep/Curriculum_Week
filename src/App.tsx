import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Calendar, 
  Users, 
  Brain, 
  Target, 
  Cpu, 
  Heart, 
  FileText, 
  Share2, 
  Layout, 
  CheckCircle,
  BarChart,
  Code,
  Menu,
  ChevronLeft,
  Settings,
  Filter,
  UserMinus,
  X,
  GripHorizontal,
  Trash2,
  ArrowRight,
  MapPin,
  Clock,
  BookOpen,
  Info,
  Upload,
  Cloud,
  Database,
  Save,
  Download,
  AlertTriangle,
  RefreshCw,
  Calculator,
  Briefcase,
  UserX,
  Layers,
  Undo2,
  Eye,
  EyeOff,
  Lock,
  FolderOpen,
  KeyRound,
  Plus,
  ArrowLeft,
  Check,
  Grid,
  Edit3,
  Printer,
  Mic,
  ShieldCheck,
  Unlock
} from 'lucide-react';
import { 
  BarChart as RechartBar, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';

// Firebase Imports (Safe)
// @ts-ignore
import { initializeApp, getApps, getApp } from 'firebase/app';
// @ts-ignore
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
// @ts-ignore
import { getFirestore, doc, setDoc, onSnapshot, getDoc, collection, deleteDoc } from 'firebase/firestore';
import {
  SysConfig,
  StaffingState,
  ActivityDayData,
  VenueOccupyInfo,
  SavePayload,
  SaveRecord,
  STAFFING_LEVELS as MANAGER_STAFFING_LEVELS,
  getEffectiveVenues,
  getEffectiveGradeClasses,
  getClassesForConfig,
  getAllConfiguredClasses,
  createDefaultStaffingState,
  createSaveRecord,
  updateSaveRecord,
  loadLocalSaves,
  persistLocalSaves,
  loadDeletedSaveIds,
  markSaveIdDeleted,
  clearDeletedSaveId,
  mergeSaves,
  sortSavesByUpdatedAt,
  formatSaveDate,
  getTeacherShortName,
} from './saveManager';
import {
  PinVerifyModal,
  SaveFormModal,
  SaveManagerModal,
  DeleteSaveVerifyModal,
  AdminPinRevealModal,
  UserIdentity,
} from './components/SaveModals';
import { ClassSettingsModal } from './components/ClassSettingsModal';
import { ActivityDaySystem } from './components/ActivityDaySystem';
import { SmartAssignModal, AssignStepId } from './components/SmartAssignModal';
import { VenueEditorModal } from './components/VenueEditorModal';
import { DashboardSummaryTables } from './components/DashboardSummaryTables';
import { runOptimizedSmartAssign, AssignScope } from './smartAssignSolver';

// ==========================================
// SECTION 0: SAFETY & CONFIG
// ==========================================

class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, errorInfo: any) {
    console.error("Critical Error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-full flex flex-col items-center justify-center bg-red-50 text-red-900 p-8">
          <AlertTriangle size={64} className="mb-4 text-red-600" />
          <h1 className="text-3xl font-bold mb-2">系統發生錯誤</h1>
          <p className="mb-6 opacity-80">請嘗試重新整理頁面，或聯絡技術支援。</p>
          <div className="bg-white p-4 rounded border border-red-200 font-mono text-xs overflow-auto max-w-2xl w-full mb-6">
            {this.state.error?.toString()}
          </div>
          <button onClick={() => window.location.reload()} className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold flex items-center gap-2">
            <RefreshCw size={18} /> 重新啟動系統
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

let app: any = null;
let auth: any = null;
let db: any = null;
let isFirebaseReady = false;

const firebaseConfig = {
  apiKey: "AIzaSyAvl1XfKbQvVueXHAjv6bjUnvJmRMEp3UM",
  authDomain: "curriculum-manager01.firebaseapp.com",
  projectId: "curriculum-manager01",
  storageBucket: "curriculum-manager01.firebasestorage.app",
  messagingSenderId: "949862664220",
  appId: "1:949862664220:web:bb114560a402f0911c77d9"
};

try {
  if (!getApps().length) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApp();
  }
  auth = getAuth(app);
  db = getFirestore(app);
  isFirebaseReady = true;
  console.log("Firebase initialized successfully.");
} catch (e) {
  console.warn("Firebase Init Error (Offline Mode Active):", e);
}

const appId = 'curriculum-manager-v5'; 

const useAuth = () => {
  const [user, setUser] = useState<any>(null);
  useEffect(() => {
    if (!isFirebaseReady || !auth) return;
    const initAuth = async () => {
      try {
        await signInAnonymously(auth);
      } catch (e) {
        console.error("Auth error:", e);
      }
    };
    initAuth();
    return onAuthStateChanged(auth, setUser);
  }, []);
  return user;
};

// ==========================================
// SECTION 1: CONSTANTS & UTILS
// ==========================================

const SUBJECT_ORDER = ['中文', '英文', '數學', '常識', '科學', '人文', '視藝', '音樂', '體育', '普通話', '科技', '綜合課', '導修'];

const sortSubjects = (subjects: any[]) => {
  const unique = subjects.filter((v, i, a) => a.findIndex(t => (t.subject === v.subject && t.teacher === v.teacher)) === i);
  return unique.sort((a, b) => {
    const idxA = SUBJECT_ORDER.findIndex(k => a.subject.includes(k));
    const idxB = SUBJECT_ORDER.findIndex(k => b.subject.includes(k));
    const rankA = idxA === -1 ? 999 : idxA;
    const rankB = idxB === -1 ? 999 : idxB;
    return rankA - rankB;
  });
};

const INITIAL_SCHEDULE = [
  {
    id: 1, day: 'Day 1', theme: '啟動與探索 (Discovery)',
    activities: [{ time: '08:30', title: '開幕禮', level: '全校', elements: ['Communication'], skills: ['AI 認知'], staff: '陳主任' }]
  },
  {
    id: 2, day: 'Day 2', theme: 'STREAM 創客挑戰',
    activities: [{ time: '09:00', title: '智能家居製作', level: 'P4-P6', elements: ['Critical Thinking'], skills: ['解決問題'], staff: 'STEM 組' }]
  }
];

const FIVE_C_PLUS = [
  { code: 'Communication', label: '溝通', color: 'bg-blue-100 text-blue-800' },
  { code: 'Contribution', label: '貢獻', color: 'bg-green-100 text-green-800' },
  { code: 'Creativity', label: '創意', color: 'bg-purple-100 text-purple-800' },
  { code: 'Critical Thinking', label: '慎思', color: 'bg-red-100 text-red-800' },
  { code: 'Collaboration', label: '協作', color: 'bg-yellow-100 text-yellow-800' },
  { code: 'Values', label: '價值', color: 'bg-pink-100 text-pink-800' }
];

const AGILE_SKILLS = ["AI數位", "適應性", "好奇心", "解難", "韌性", "領導力"];
const STAFFING_LEVELS = [...MANAGER_STAFFING_LEVELS];

// ==========================================
// SECTION 2: COMPONENTS
// ==========================================

const SetupWizard = ({
  onComplete,
  saves,
  onLoadSave,
  onDeleteSave,
}: {
  onComplete: (config: SysConfig) => void;
  saves: SaveRecord[];
  onLoadSave: (save: SaveRecord, identity?: UserIdentity) => void;
  onDeleteSave: (save: SaveRecord) => void;
}) => {
  const [selectedGrades, setSelectedGrades] = useState<string[]>(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
  const [daysCount, setDaysCount] = useState(4);
  const [periodsCount, setPeriodsCount] = useState(6);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]); 
  const [pendingLoadSave, setPendingLoadSave] = useState<SaveRecord | null>(null);
  const [pendingDeleteSave, setPendingDeleteSave] = useState<SaveRecord | null>(null);
  const [revealingPinSave, setRevealingPinSave] = useState<SaveRecord | null>(null);

  const toggleGrade = (grade: string) => {
    setSelectedGrades(prev => prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade].sort());
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex items-stretch justify-center font-sans p-4 md:p-6 overflow-y-auto">
      <div className="w-full max-w-[1600px] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 p-6 md:p-10 flex flex-col justify-center animate-fadeIn">
        <div className="mb-8 text-center">
          <div className="inline-block bg-indigo-600 p-3.5 rounded-2xl mb-3 shadow-lg shadow-indigo-200"><Brain size={40} className="text-white" /></div>
          <h1 className="text-3xl md:text-4xl font-black text-slate-800 mb-1.5 tracking-tight">活動日編排系統 <span className="text-indigo-600">V6.62</span></h1>
          <p className="text-slate-500 font-medium text-sm">Smart Pool Sync • Creator-Verified Saves • Live Collaboration Lock</p>
          <div className="mt-3 flex justify-center">
            <div className={`inline-flex items-center gap-2 text-xs px-3 py-1 rounded-full border font-bold ${isFirebaseReady ? 'bg-green-50 text-green-700 border-green-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
               <Cloud size={14}/>
               <span>{isFirebaseReady ? "雲端資料庫已連線 (Online)" : "離線模式 (Local Only)"}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* 左側：讀取已保護存檔 */}
          <div className="lg:col-span-6 flex flex-col bg-slate-50 rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                <FolderOpen size={18} className="text-indigo-600" />
                讀取已儲存的設定 ({saves.length})
              </h2>
              <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <Lock size={12} /> 4位密碼保護
              </span>
            </div>

            {saves.length === 0 ? (
              <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center border-2 border-dashed border-slate-200 rounded-xl bg-white p-6">
                <Lock size={36} className="text-slate-300 mb-3" />
                <p className="text-sm font-bold text-slate-500">尚未有任何存檔</p>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  請先在右側完成基本設定並啟動系統，<br/>之後即可隨時儲存並設定 4 位密碼保護，下次直接載入。
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {saves.map((save) => (
                  <div
                    key={save.id}
                    className="bg-white rounded-xl border border-slate-200 hover:border-indigo-400 p-4 shadow-sm transition-all group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Lock size={14} className="text-indigo-600 flex-shrink-0" />
                          <span className="font-bold text-slate-800 truncate">{save.name}</span>
                          {save.creatorShort && (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-full">
                              建立人：{save.creatorShort}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5 mt-2 text-[11px]">
                          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">{save.summary.startDate}</span>
                          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">{save.summary.daysCount}日 × {save.summary.periodsCount}節</span>
                          <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-bold">{save.summary.teacherCount}位教師</span>
                          <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded font-bold">已排除 {save.summary.excludedCount}位</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1.5">
                          儲存於：{formatSaveDate(save.updatedAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          onClick={() => setPendingLoadSave(save)}
                          className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          <KeyRound size={13} />
                          載入
                        </button>
                        <button
                          onClick={() => setRevealingPinSave(save)}
                          className="p-2 bg-slate-800 hover:bg-black text-amber-300 rounded-lg transition-colors"
                          title="管理員查詢此存檔密碼"
                        >
                          <ShieldCheck size={14} />
                        </button>
                        <button
                          onClick={() => setPendingDeleteSave(save)}
                          className="p-2 bg-slate-100 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                          title="刪除存檔（僅限建立人或管理員）"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 右側：建立新設定 */}
          <div className="lg:col-span-6 flex flex-col justify-between bg-white rounded-2xl border border-slate-200 p-5">
            <div>
              <h2 className="text-base font-black text-slate-800 flex items-center gap-2 mb-4">
                <Plus size={18} className="text-indigo-600" />
                建立新課程設定
              </h2>

              <div className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5 block">參與年級</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {STAFFING_LEVELS.map(level => (
                      <button key={level} onClick={() => toggleGrade(level)} className={`py-2.5 rounded-lg border-2 text-sm font-bold transition-all ${selectedGrades.includes(level) ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-100 bg-white text-slate-400 hover:bg-slate-50'}`}>
                        {level}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 block flex items-center gap-2"><Calendar size={14}/> 活動開始日期</label>
                  <input type="date" value={startDate} onChange={(e: any) => setStartDate(e.target.value)} className="w-full border-2 border-slate-200 rounded-lg px-4 py-2.5 text-slate-700 font-bold outline-none focus:border-indigo-600 focus:bg-indigo-50 transition-colors"/>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 block flex items-center gap-2"><Clock size={14}/> 活動日數</label>
                    <div className="flex items-center gap-4">
                      <input type="range" min="1" max="5" value={daysCount} onChange={(e: any) => setDaysCount(parseInt(e.target.value))} className="flex-1 accent-indigo-600 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"/>
                      <span className="text-xl font-black text-indigo-600 w-10 text-center">{daysCount}</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 block flex items-center gap-2"><Clock size={14}/> 每日堂數</label>
                    <div className="flex items-center gap-4">
                      <input type="range" min="4" max="9" value={periodsCount} onChange={(e: any) => setPeriodsCount(parseInt(e.target.value))} className="flex-1 accent-indigo-600 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"/>
                      <span className="text-xl font-black text-indigo-600 w-10 text-center">{periodsCount}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <button onClick={() => onComplete({ selectedGrades, daysCount, periodsCount, startDate, gradeClasses: getEffectiveGradeClasses() })} disabled={selectedGrades.length === 0} className={`w-full mt-6 py-3.5 rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all ${selectedGrades.length > 0 ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg hover:shadow-xl' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}>
              建立並啟動指揮中心 <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {pendingLoadSave && (
        <PinVerifyModal
          save={pendingLoadSave}
          requireUserShort
          actionTitle="解鎖並載入存檔"
          actionDescription="載入後將直接恢復此存檔的所有時間、教師名單、已排除名單及編配表。"
          confirmLabel="解鎖載入"
          onVerifySuccess={(identity) => {
            const target = pendingLoadSave;
            setPendingLoadSave(null);
            onLoadSave(target, identity);
          }}
          onClose={() => setPendingLoadSave(null)}
        />
      )}

      {pendingDeleteSave && (
        <DeleteSaveVerifyModal
          save={pendingDeleteSave}
          onVerifySuccess={() => {
            const target = pendingDeleteSave;
            setPendingDeleteSave(null);
            onDeleteSave(target);
          }}
          onClose={() => setPendingDeleteSave(null)}
        />
      )}

      {revealingPinSave && (
        <AdminPinRevealModal
          save={revealingPinSave}
          onClose={() => setRevealingPinSave(null)}
        />
      )}
    </div>
  );
};

const DashboardView = ({
  config,
  onUpdateEventName,
  onUpdateGradeRemark,
  staffingState,
  venueSchedule,
  venueOccupied,
  activityBoard,
}: {
  config: SysConfig;
  onUpdateEventName: (name: string) => void;
  onUpdateGradeRemark: (grade: string, remark: string) => void;
  staffingState: StaffingState;
  venueSchedule: Record<string, any>;
  venueOccupied: Record<string, Record<string, Record<number, VenueOccupyInfo>>>;
  activityBoard: Record<string, ActivityDayData>;
}) => {
  const today = new Date();
  const start = new Date(config.startDate);
  // @ts-ignore
  const diffTime = start - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const countdownText = diffDays > 0 ? `${diffDays} 天` : (diffDays === 0 ? "今天！" : "已開始");
  const countdownColor = diffDays <= 3 ? "text-red-500" : "text-white";

  const eventTitle = (config.eventName || '').trim() || '課程統整周';

  // 1. 人手分配完成度 (%)
  const staffingStats = useMemo(() => {
    const activeClasses = getClassesForConfig(config);
    let totalRequired = 0;
    let totalFilled = 0;
    for (let d = 1; d <= config.daysCount; d++) {
      const dayKey = `Day ${d}`;
      const slots = staffingState.schedule[dayKey];
      if (slots && slots.length > 0) {
        slots.forEach((slot) => {
          totalRequired += slot.capacity;
          totalFilled += Math.min(slot.teachers.length, slot.capacity);
        });
      } else {
        totalRequired += activeClasses.length * config.periodsCount * staffingState.defaultCapacity;
      }
    }
    const percent = totalRequired > 0 ? Math.round((totalFilled / totalRequired) * 100) : 0;
    return { percent, totalFilled, totalRequired };
  }, [config, staffingState]);

  // 2. 地點分配完成度 (%)：地點分配頁內已填入班級的場地時段佔比
  const venueStats = useMemo(() => {
    const venues = getEffectiveVenues(config);
    const totalSlots = config.daysCount * venues.length * config.periodsCount;
    let filledSlots = 0;
    for (let d = 1; d <= config.daysCount; d++) {
      const dayKey = `Day ${d}`;
      venues.forEach((v) => {
        for (let p = 1; p <= config.periodsCount; p++) {
          const list = venueSchedule[dayKey]?.[v]?.[p] || [];
          const isOccupied = Boolean(venueOccupied[dayKey]?.[v]?.[p]?.occupied);
          if (list.length > 0 || isOccupied) filledSlots++;
        }
      });
    }
    const percent = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;
    return { percent, filledSlots, totalSlots, venueCount: venues.length };
  }, [config, venueSchedule, venueOccupied]);

  // 3. 按年級分表（縱向 Day 1 ~ Day X，橫向 L1 ~ L{N}，由整合課表抽取）
  const GRADE_ZH_LABELS: Record<string, string> = {
    P1: '一年級',
    P2: '二年級',
    P3: '三年級',
    P4: '四年級',
    P5: '五年級',
    P6: '六年級',
  };

  const gradeFlowTables = useMemo(() => {
    const enabledGrades = STAFFING_LEVELS.filter((g) =>
      config.selectedGrades.includes(g)
    );
    const periods = Array.from({ length: config.periodsCount }, (_, i) => i + 1);

    const getDayDate = (dayIndex: number, dayKey: string) => {
      if (activityBoard[dayKey]?.eventDate) return activityBoard[dayKey].eventDate;
      try {
        const d = new Date(config.startDate);
        if (isNaN(d.getTime())) return '';
        d.setDate(d.getDate() + dayIndex);
        return d.toISOString().split('T')[0];
      } catch {
        return '';
      }
    };

    return enabledGrades.map((grade) => {
      const classes = getClassesForConfig(config, grade);
      const rows = Array.from({ length: config.daysCount }, (_, dIdx) => {
        const dayKey = `Day ${dIdx + 1}`;
        const cells = activityBoard[dayKey]?.cells || {};
        const lessons = periods.map((p) => {
          const groupMap = new Map<
            string,
            { act: string; loc: string; hosts: string[]; classes: string[] }
          >();
          classes.forEach((cls) => {
            const cell = cells[`${cls}_${p}`];
            const act = cell?.act?.trim() || '';
            if (!act) return;
            const loc = cell?.loc?.trim() || '';
            const hosts = cell?.hosts || [];
            const hostKey = [...hosts].sort().join('|');
            const key = `${act}__${loc}__${hostKey}`;
            if (!groupMap.has(key)) {
              groupMap.set(key, { act, loc, hosts: [...hosts], classes: [] });
            }
            groupMap.get(key)!.classes.push(cls);
          });
          return {
            period: p,
            entries: Array.from(groupMap.values()),
            allSame:
              groupMap.size === 1 &&
              Array.from(groupMap.values())[0].classes.length === classes.length,
          };
        });

        return {
          dayKey,
          eventDate: getDayDate(dIdx, dayKey),
          lessons,
        };
      });

      return {
        grade,
        gradeLabel: GRADE_ZH_LABELS[grade] || grade,
        classCount: classes.length,
        periods,
        rows,
      };
    });
  }, [config, activityBoard]);

  return (
    <div className="h-full w-full overflow-y-auto p-6 md:p-8 bg-slate-50 print:h-auto print:overflow-visible print:p-0 print:bg-white">
      <div className="w-full space-y-6 print:space-y-0">
        {/* Top Event Name Input & Per-Grade Remarks */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-[260px]">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
                <FileText size={20} />
              </div>
              <div className="flex-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  活動名稱（同步顯示於流程標題與整合課表列印抬頭）
                </label>
                <input
                  type="text"
                  value={config.eventName || ''}
                  onChange={(e) => onUpdateEventName(e.target.value)}
                  placeholder="請輸入活動名稱（例如：2026-2027 全方位學習周）"
                  className="w-full text-lg font-black text-slate-800 border-b-2 border-slate-200 focus:border-indigo-600 outline-none pb-1 bg-transparent transition-colors placeholder:font-normal placeholder:text-slate-300"
                />
              </div>
            </div>
            <div className="text-xs text-slate-500 font-bold bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl">
              {config.daysCount} 日 × {config.periodsCount} 節 • {config.selectedGrades.join(', ')}
            </div>
          </div>

          {/* Per-Grade Remarks Rows */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              各年級備註（會自動顯示於「{eventTitle}流程」及「整合課表」列印的年級標題旁）
            </div>
            <div className="space-y-2">
              {STAFFING_LEVELS.filter((g) => config.selectedGrades.includes(g)).map((grade) => (
                <div key={grade} className="flex items-center gap-3">
                  <label className="w-20 text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2.5 py-1.5 text-center flex-shrink-0">
                    {grade}備註
                  </label>
                  <input
                    type="text"
                    value={config.gradeRemarks?.[grade] || ''}
                    onChange={(e) => onUpdateGradeRemark(grade, e.target.value)}
                    placeholder={`輸入 ${grade} 備註內容（選填）...`}
                    className="flex-1 text-xs font-bold text-slate-700 border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500 bg-slate-50/50 focus:bg-white transition-colors"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 3 Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:hidden">
          {/* Card 1: Staffing Completion % */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <h3 className="text-slate-500 text-sm font-bold mb-2 flex items-center gap-2">
                <Users size={16} className="text-indigo-600" /> 人手分配完成度
              </h3>
              <div className="flex items-baseline gap-2 mt-3">
                <span className="text-5xl font-black text-indigo-600 tracking-tight">
                  {staffingStats.percent}%
                </span>
                <span className="text-xs font-bold text-slate-400">
                  ({staffingStats.totalFilled} / {staffingStats.totalRequired} 人次)
                </span>
              </div>
            </div>
            <div className="mt-5">
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                  style={{ width: `${staffingStats.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                統計全期 {config.daysCount} 日各班課節已編配人手比例
              </p>
            </div>
          </div>

          {/* Card 2: Venue Allocation Completion % */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <h3 className="text-slate-500 text-sm font-bold mb-2 flex items-center gap-2">
                <MapPin size={16} className="text-emerald-600" /> 地點分配完成度
              </h3>
              <div className="flex items-baseline gap-2 mt-3">
                <span className="text-5xl font-black text-emerald-600 tracking-tight">
                  {venueStats.percent}%
                </span>
                <span className="text-xs font-bold text-slate-400">
                  ({venueStats.filledSlots} / {venueStats.totalSlots} 時段)
                </span>
              </div>
            </div>
            <div className="mt-5">
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${venueStats.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                地點分配頁內已填入班級的場地時段佔比（共 {venueStats.venueCount} 個地點）
              </p>
            </div>
          </div>

          {/* Card 3: Countdown */}
          <div className="bg-gradient-to-br from-indigo-600 to-purple-700 p-8 rounded-2xl shadow-xl text-white flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 p-10 bg-white/10 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
            <div>
              <h3 className="font-semibold opacity-90 flex items-center gap-2"><Clock size={18}/> 活動倒數計時</h3>
              <p className="text-sm opacity-80 mt-1">目標日期: {config.startDate}</p>
            </div>
            <div className="mt-4">
              <p className={`text-6xl font-black tracking-tighter ${countdownColor}`}>{countdownText}</p>
              <p className="text-sm opacity-90 mt-2 font-bold tracking-wide uppercase">Ready to Launch</p>
            </div>
          </div>
        </div>

        {/* Event Flow extracted from 整合課表 + Teacher Assignment Table + Recess Duty Table + PDF Export */}
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 print:border-0 print:shadow-none print:p-2 print:rounded-none">
          {/* Print-Only Centered Heading */}
          <div className="hidden print:block text-center mb-6 pb-3 border-b border-slate-300">
            <h1 className="text-xl font-black text-slate-900 tracking-wide">
              香海正覺蓮社佛教正覺蓮社學校
            </h1>
            <h2 className="text-2xl font-black text-slate-800 mt-1">
              {eventTitle}
            </h2>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3 mb-6 print:hidden">
            <div>
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Calendar className="text-indigo-600" /> {eventTitle}流程
              </h3>
              <span className="text-xs text-slate-400 font-bold">
                按年級分表（橫向 Day 1–Day {config.daysCount} • 縱向 L1–L{config.periodsCount} • 自動由「整合課表」抽取）
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              title="於列印視窗選擇「另存為 PDF」即可完整匯出框內全部表格、抬頭與校長簽署欄"
            >
              <Printer size={15} />
              匯出 PDF
            </button>
          </div>

          <div className="space-y-6">
            {gradeFlowTables.map((gt) => (
              <div
                key={gt.grade}
                className="rounded-xl border border-slate-200 overflow-hidden shadow-sm print-avoid-break"
              >
                <div className="bg-indigo-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm">
                      {gt.grade}（{gt.gradeLabel}）
                    </span>
                    {config.gradeRemarks?.[gt.grade]?.trim() && (
                      <span className="text-xs font-bold bg-white/15 px-2.5 py-0.5 rounded-full text-amber-200 print:text-white">
                        {config.gradeRemarks[gt.grade].trim()}
                      </span>
                    )}
                  </div>
                  <span className="text-xs opacity-80">{gt.classCount} 班</span>
                </div>
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse table-fixed min-w-[700px] print:min-w-0 text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200">
                        <th className="w-20 p-2.5 text-center font-bold text-slate-600 border-r border-slate-200">
                          課節
                        </th>
                        {gt.rows.map((dayRow) => (
                          <th
                            key={dayRow.dayKey}
                            className="p-2.5 text-center border-r last:border-r-0 border-slate-200"
                          >
                            <div className="font-black text-indigo-700">
                              {dayRow.dayKey}
                            </div>
                            {dayRow.eventDate && (
                              <div className="text-[10px] font-medium text-slate-400 mt-0.5">
                                {dayRow.eventDate}
                              </div>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {gt.periods.map((p, pIdx) => (
                        <tr
                          key={p}
                          className="border-b last:border-b-0 border-slate-200 hover:bg-slate-50/70"
                        >
                          <td className="p-2.5 text-center bg-slate-50 border-r border-slate-200 align-middle font-black text-indigo-700">
                            L{p}
                          </td>
                          {gt.rows.map((dayRow) => {
                            const lesson = dayRow.lessons[pIdx];
                            return (
                              <td
                                key={dayRow.dayKey}
                                className="p-2 border-r last:border-r-0 border-slate-200 align-middle text-center"
                              >
                                {lesson.entries.length === 0 ? (
                                  <span className="text-slate-300">-</span>
                                ) : lesson.entries.length === 1 ? (
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-800 leading-snug">
                                      {lesson.entries[0].act}
                                    </div>
                                    {lesson.entries[0].loc && (
                                      <div className="text-[10px] text-slate-400 flex items-center justify-center gap-0.5">
                                        <MapPin size={9} />
                                        {lesson.entries[0].loc}
                                      </div>
                                    )}
                                    {lesson.entries[0].hosts.length > 0 && (
                                      <div
                                        className="text-[10px] font-bold text-amber-700 flex items-center justify-center gap-0.5"
                                        title={`主持人：${lesson.entries[0].hosts.join('、')}`}
                                      >
                                        <Mic size={9} />
                                        主持：
                                        {lesson.entries[0].hosts
                                          .map((h) =>
                                            getTeacherShortName(
                                              h,
                                              staffingState.teacherDetails
                                            )
                                          )
                                          .join('、')}
                                      </div>
                                    )}
                                    {!lesson.allSame && (
                                      <div className="text-[9px] text-indigo-500 font-bold">
                                        ({lesson.entries[0].classes.join(',')})
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1 text-left">
                                    {lesson.entries.map((entry, idx) => (
                                      <div
                                        key={idx}
                                        className="bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5"
                                      >
                                        <span className="text-[10px] font-black text-indigo-600 mr-1">
                                          {entry.classes.join(',')}:
                                        </span>
                                        <span className="font-bold text-slate-800">
                                          {entry.act}
                                        </span>
                                        {entry.loc && (
                                          <span className="text-[10px] text-slate-400 ml-1">
                                            ({entry.loc})
                                          </span>
                                        )}
                                        {entry.hosts.length > 0 && (
                                          <span
                                            className="text-[10px] font-bold text-amber-700 ml-1"
                                            title={`主持人：${entry.hosts.join('、')}`}
                                          >
                                            [主持：
                                            {entry.hosts
                                              .map((h) =>
                                                getTeacherShortName(
                                                  h,
                                                  staffingState.teacherDetails
                                                )
                                              )
                                              .join('、')}
                                            ]
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>

          <DashboardSummaryTables
            config={config}
            staffingState={staffingState}
            activityBoard={activityBoard}
          />
        </div>
      </div>
    </div>
  );
};

const VenueAllocationSystem = ({
  config,
  activeDay,
  schedule,
  setSchedule,
  venueOccupied,
  setVenueOccupied,
  onOpenVenueEditor,
}: {
  config: SysConfig;
  activeDay: string;
  schedule: Record<string, any>;
  setSchedule: (updater: any, markDirty?: boolean) => void;
  venueOccupied: Record<string, Record<string, Record<number, VenueOccupyInfo>>>;
  setVenueOccupied: (
    updater:
      | Record<string, Record<string, Record<number, VenueOccupyInfo>>>
      | ((
          prev: Record<string, Record<string, Record<number, VenueOccupyInfo>>>
        ) => Record<string, Record<string, Record<number, VenueOccupyInfo>>>),
    markDirty?: boolean
  ) => void;
  onOpenVenueEditor: () => void;
}) => {
  const VENUES = useMemo(() => getEffectiveVenues(config), [config]);
  const [draggedClass, setDraggedClass] = useState<any>(null);
  const [activeGradeFilter, setActiveGradeFilter] = useState<string>('ALL');

  useEffect(() => {
    setSchedule((prev: any) => {
      let changed = false;
      const newSched = { ...prev };
      for (let d = 1; d <= config.daysCount; d++) {
        const dayKey = `Day ${d}`;
        if (!newSched[dayKey]) {
          changed = true;
          newSched[dayKey] = {};
        } else {
          newSched[dayKey] = { ...newSched[dayKey] };
        }
        VENUES.forEach(v => {
          if (!newSched[dayKey][v]) {
            changed = true;
            newSched[dayKey][v] = {};
            for (let p = 1; p <= config.periodsCount; p++) newSched[dayKey][v][p] = [];
          }
        });
      }
      return changed ? newSched : prev;
    }, false);
  }, [config, VENUES]);

  const handleDragStart = (e: any, classId: string) => { setDraggedClass(classId); e.dataTransfer.effectAllowed = "copy"; };
  
  const handleDrop = (e: any, venue: string, period: number) => {
    e.preventDefault();
    if (!draggedClass) return;
    const dayKey = activeDay;
    setSchedule((prev: any) => {
      if (!prev[dayKey]) return prev;
      const newDaySched = { ...prev[dayKey] };
      const currentList = newDaySched[venue]?.[period] || [];
      if (!currentList.includes(draggedClass)) { newDaySched[venue][period] = [...currentList, draggedClass]; }
      return { ...prev, [dayKey]: newDaySched };
    });
    setDraggedClass(null);
  };

  const handleRemoveClass = (venue: string, period: number, classId: string) => {
    const dayKey = activeDay;
    setSchedule((prev: any) => {
      if (!prev[dayKey]) return prev;
      const newDaySched = { ...prev[dayKey] };
      newDaySched[venue][period] = newDaySched[venue][period].filter((c: string) => c !== classId);
      return { ...prev, [dayKey]: newDaySched };
    });
  };

  const handleToggleOccupy = (venue: string, period: number, occupied: boolean) => {
    setVenueOccupied((prev) => {
      const dayObj = { ...(prev[activeDay] || {}) };
      const venueObj = { ...(dayObj[venue] || {}) };
      const prevInfo = venueObj[period] || { occupied: false, note: '' };
      venueObj[period] = { ...prevInfo, occupied };
      dayObj[venue] = venueObj;
      return { ...prev, [activeDay]: dayObj };
    });
  };

  const handleOccupyNoteChange = (venue: string, period: number, note: string) => {
    setVenueOccupied((prev) => {
      const dayObj = { ...(prev[activeDay] || {}) };
      const venueObj = { ...(dayObj[venue] || {}) };
      const prevInfo = venueObj[period] || { occupied: true, note: '' };
      venueObj[period] = { ...prevInfo, occupied: true, note };
      dayObj[venue] = venueObj;
      return { ...prev, [activeDay]: dayObj };
    });
  };
  
  const handleExportCSV = () => {
    const headers = ['Day', 'Venue', 'Period', 'Classes', 'Occupied', 'Note'];
    const rows = [headers];
    
    for (let d = 1; d <= config.daysCount; d++) {
        const dKey = `Day ${d}`;
        VENUES.forEach(v => {
            for(let p=1; p<=config.periodsCount; p++) {
                const classes = schedule[dKey]?.[v]?.[p] || [];
                const occ = venueOccupied[dKey]?.[v]?.[p];
                if(classes.length > 0 || occ?.occupied) {
                    rows.push([
                      dKey,
                      v,
                      `Period ${p}`,
                      classes.join('; '),
                      occ?.occupied ? 'Yes' : '',
                      occ?.note || '',
                    ]);
                }
            }
        });
    }
    
    const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `venue_allocation_${activeDay}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const availableClasses = getClassesForConfig(config, activeGradeFilter);

  return (
    <div className="flex h-full bg-slate-50 flex-col">
       <div className="bg-white border-b px-4 py-2 flex items-center justify-between shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={16} className="text-slate-400 mr-1"/>
            <button onClick={() => setActiveGradeFilter('ALL')} className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${activeGradeFilter==='ALL'?'bg-indigo-600 text-white':'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>全部</button>
            {STAFFING_LEVELS.map(lvl => (
               <button key={lvl} onClick={() => setActiveGradeFilter(lvl)} className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${activeGradeFilter===lvl?'bg-indigo-600 text-white':'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>{lvl}</button>
            ))}
            <button onClick={onOpenVenueEditor} className="ml-2 flex items-center gap-1 px-3 py-1 bg-white border border-indigo-300 text-indigo-700 rounded-md text-xs font-bold hover:bg-indigo-50 shadow-sm"><Edit3 size={13}/> 地點編輯</button>
          </div>
          <button onClick={handleExportCSV} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 text-white rounded text-xs font-bold hover:bg-black"><Download size={14}/> 匯出 CSV</button>
       </div>

       <div className="flex flex-1 overflow-hidden">
        <div className="w-40 bg-white border-r p-4 overflow-y-auto flex-shrink-0">
          <h3 className="font-bold text-slate-700 mb-4 flex items-center gap-2 text-xs uppercase tracking-wider"><Users size={14}/> 班級列表 ({activeGradeFilter})</h3>
          <div className="space-y-2">
            {availableClasses.map(cls => (
              <div key={cls} draggable onDragStart={(e) => handleDragStart(e, cls)} className="bg-white border border-slate-200 p-2 rounded shadow-sm cursor-grab active:cursor-grabbing hover:border-indigo-400 hover:text-indigo-600 transition-colors text-center font-bold text-slate-600 text-sm">{cls}</div>
            ))}
          </div>
        </div>
        
        <div className="flex-1 overflow-auto p-6">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 min-w-[800px]">
            {VENUES.map(venue => (
              <div key={venue} className="mb-8 last:mb-0">
                <div className="bg-slate-100 p-3 border-b border-slate-200 font-bold text-slate-700 flex items-center gap-2 sticky top-0"><MapPin size={18} className="text-indigo-600"/> {venue}</div>
                <div className="grid" style={{ gridTemplateColumns: `repeat(${config.periodsCount}, 1fr)` }}>
                  {Array.from({ length: config.periodsCount }, (_, i) => i + 1).map(p => {
                    const occInfo = venueOccupied[activeDay]?.[venue]?.[p] || { occupied: false, note: '' };
                    return (
                    <div
                      key={p}
                      className={`border-r border-b border-slate-200 min-h-[130px] p-2 transition-colors flex flex-col gap-1.5 ${
                        occInfo.occupied ? 'bg-amber-50/70' : 'bg-slate-50/30'
                      }`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDrop(e, venue, p)}
                    >
                      <div className="flex items-center justify-between gap-1 border-b border-slate-200/70 pb-1">
                        <span className="text-xs font-bold text-slate-500">第 {p} 節</span>
                        <label
                          className={`inline-flex items-center gap-1 text-[10px] font-bold cursor-pointer select-none px-1.5 py-0.5 rounded ${
                            occInfo.occupied
                              ? 'bg-amber-200/80 text-amber-900'
                              : 'text-slate-400 hover:text-slate-600'
                          }`}
                          title="勾選表示此時段已被佔用並可填寫備註"
                        >
                          <input
                            type="checkbox"
                            checked={occInfo.occupied}
                            onChange={(e) => handleToggleOccupy(venue, p, e.target.checked)}
                            className="accent-amber-600 w-3 h-3 cursor-pointer"
                          />
                          <span>Occupy</span>
                        </label>
                      </div>

                      {occInfo.occupied && (
                        <input
                          type="text"
                          value={occInfo.note}
                          onChange={(e) => handleOccupyNoteChange(venue, p, e.target.value)}
                          placeholder="填寫標示（例：P4 LAOH）"
                          className="w-full text-[11px] font-bold text-amber-900 bg-white border border-amber-300 rounded px-1.5 py-1 outline-none focus:border-amber-500 placeholder:font-normal placeholder:text-amber-400"
                        />
                      )}

                      <div className="flex flex-wrap gap-1 flex-1 content-start">
                        {schedule[activeDay]?.[venue]?.[p]?.map((cls: string) => {
                          const isRelevant = activeGradeFilter === 'ALL' || cls.startsWith(activeGradeFilter.replace('P',''));
                          return (
                            <div key={cls} className={`text-xs font-bold px-2 py-1 rounded flex items-center gap-1 ${isRelevant ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-400'}`}>
                              {cls}
                              <button onClick={() => handleRemoveClass(venue, p, cls)} className="hover:text-red-500"><X size={10}/></button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Staffing System (V6.61) ---
const StaffingSystem = ({
  config,
  activeDay,
  setActiveDay,
  staffingState,
  setStaffingState,
  activityBoard,
  saveLoadToken,
  onOpenClassSettings,
  onPullFromActivityBoard,
  hasActivityBoardTeachers,
  onNotify,
}: {
  config: SysConfig;
  activeDay: string;
  setActiveDay: (d: string) => void;
  staffingState: StaffingState;
  setStaffingState: (updater: (prev: StaffingState) => StaffingState, markDirty?: boolean) => void;
  activityBoard: Record<string, ActivityDayData>;
  saveLoadToken: number;
  onOpenClassSettings: () => void;
  onPullFromActivityBoard: () => void;
  hasActivityBoardTeachers: boolean;
  onNotify: (msg: string) => void;
}) => {
  const [showConfig, setShowConfig] = useState(true);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showSmartAssignModal, setShowSmartAssignModal] = useState(false);
  const [draggedTeacher, setDraggedTeacher] = useState<any>(null);
  const [selectedClassInfo, setSelectedClassInfo] = useState<any>(null);
  const [csvEncoding, setCsvEncoding] = useState('Big5');
  const [isImportingCloud, setIsImportingCloud] = useState(false);

  const {
    defaultCapacity,
    schedule,
    teacherList,
    teacherDetails,
    classTeacherInfo,
    isDataLoaded,
    assignMode,
    excludedTeachers,
    jobTargets,
    jobLimitScope = 'GLOBAL',
    assignOrder = ['class_head', 'subject_teacher', 'cross_fill'],
    autoExcludedReasons,
  } = staffingState;

  const setDefaultCapacity = (val: number) =>
    setStaffingState((p) => ({ ...p, defaultCapacity: val }));

  const setSchedule = (updater: any, markDirty = true) =>
    setStaffingState((p) => {
      const nextSchedule = typeof updater === 'function' ? updater(p.schedule) : updater;
      if (nextSchedule === p.schedule) return p;
      return { ...p, schedule: nextSchedule };
    }, markDirty);

  const setExcludedTeachers = (updater: string[] | ((prev: string[]) => string[])) =>
    setStaffingState((p) => ({
      ...p,
      excludedTeachers: typeof updater === 'function' ? updater(p.excludedTeachers) : updater,
    }));

  const [activePoolPeriod, setActivePoolPeriod] = useState(1);
  
  // V6.61: Selection State for highlighting cell
  const [activeCell, setActiveCell] = useState<{classId: string, period: number} | null>(null);

  // Undo History
  const [history, setHistory] = useState<any[]>([]);
    // V6.7 資料轉換器 (Data Converter) 的 State
    const [showConverterModal, setShowConverterModal] = useState(false);
    const [scheduleCsv, setScheduleCsv] = useState<any>(null);
    const [roleCsv, setRoleCsv] = useState<any>(null);

  useEffect(() => {
    setHistory([]);
    setSelectedClassInfo(null);
    setActiveCell(null);
  }, [saveLoadToken]);
  
    const handleGenerateTemplate = () => {
      if (!scheduleCsv || !roleCsv) {
          alert("請先上載「代課系統時間表」及「老師排序」檔案！");
          return;
      }
      const reader1 = new FileReader();
      reader1.onload = (e1: any) => {
          const schedText = e1.target.result;
          const reader2 = new FileReader();
          reader2.onload = (e2: any) => {
              const roleText = e2.target.result;
              
              const roleLines = roleText.split('\n').filter((l: string) => l.trim());
              const roleMap: any = {};
              const classHeadMap: any = {};
              
              roleLines.forEach((l: string) => {
                  const parts = l.split(',');
                  if(parts.length >= 2) {
                      const roleOrClass = parts[0].trim();
                      const name = parts[1].trim();
                      if(['副校', '主任', '科任', 'PT', 'TA', 'NET'].includes(roleOrClass)) {
                          roleMap[name] = roleOrClass === '科任' ? '教師' : roleOrClass;
                      } else {
                          roleMap[name] = '教師';
                          classHeadMap[name] = roleOrClass;
                      }
                  }
              });
              
              const schedLines = schedText.split('\n').filter((l: string) => l.trim());
              const teacherSubjects: any = {};
              
              let startIdx = schedLines[0].includes('姓名') ? 1 : 0;
              for(let i = startIdx; i < schedLines.length; i++) {
                  const parts = schedLines[i].split(',');
                  if(parts.length >= 5) {
                      const name = parts[0].trim();
                      const cls = parts[3].trim();
                      const subj = parts[4].trim();
                      const combo = `${cls} ${subj}`;
                      if(!teacherSubjects[name]) teacherSubjects[name] = new Set();
                      teacherSubjects[name].add(combo);
                  }
              }
              
              let outputCsv = "職位,姓名,簡稱,特別活動,班主任,任教班別及科目\n";
              Object.keys(teacherSubjects).forEach(name => {
                  const role = roleMap[name] || '教師';
                  const short = name.charAt(name.length - 1); // 預設取最後一字
                  const duty = '';
                  const classHead = classHeadMap[name] || '';
                  const subjects = Array.from(teacherSubjects[name]).join('; ');
                  outputCsv += `${role},${name},${short},${duty},${classHead},${subjects}\n`;
              });
              
              const blob = new Blob(["\uFEFF" + outputCsv], { type: 'text/csv;charset=utf-8;' });
              const link = document.createElement("a");
              const url = URL.createObjectURL(blob);
              link.setAttribute("href", url);
              link.setAttribute("download", "智能編配_匯入範本.csv");
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              setShowConverterModal(false);
              setScheduleCsv(null);
              setRoleCsv(null);
          };
          reader2.readAsText(roleCsv, csvEncoding);
      };
      reader1.readAsText(scheduleCsv, csvEncoding);
    };
  

  const saveHistory = () => {
    setHistory(prev => {
      const newHistory = [...prev, JSON.parse(JSON.stringify(schedule))]; 
      return newHistory.slice(-20); 
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previousSchedule = history[history.length - 1];
    setSchedule(previousSchedule);
    setHistory(prev => prev.slice(0, -1));
  };

  // Optional manual import from legacy cloud teachers list (never auto-overwrites loaded saves)
  const handleImportFromLegacyCloud = async () => {
    if (!isFirebaseReady || !db) return alert("Firebase 未連線");
    setIsImportingCloud(true);
    try {
      const docSnap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'teachers', 'main_list'));
      if (!docSnap.exists()) {
        alert("雲端找不到舊教師名單");
        return;
      }
      const d = docSnap.data();
      if (d.teacherList) {
        setStaffingState((prev) => ({
          ...prev,
          teacherList: d.teacherList,
          teacherDetails: d.teacherDetails || {},
          classTeacherInfo: d.classTeacherInfo || {},
          autoExcludedReasons: d.autoExcludedReasons || prev.autoExcludedReasons,
          excludedTeachers: d.excludedTeachers
            ? [...new Set([...prev.excludedTeachers, ...d.excludedTeachers])]
            : prev.excludedTeachers,
          isDataLoaded: true,
        }));
        alert(`✅ 已從雲端匯入 ${d.teacherList.length} 位教師資料！請記得儲存存檔。`);
      } else {
        alert("雲端教師名單為空");
      }
    } catch (e) {
      console.error(e);
      alert("從雲端匯入失敗，請改用 CSV 匯入。");
    } finally {
      setIsImportingCloud(false);
    }
  };

  const handleExportCSV = () => {
      const dayData = schedule[activeDay] || [];
      const headers = ['Class', 'Period', 'Teachers', 'Target'];
      const rows = [headers];
      
      const filteredClasses = getClassesForConfig(config);
      
      filteredClasses.forEach(cls => {
          for(let p=1; p<=config.periodsCount; p++) {
              const slot = dayData.find((s:any) => s.classId === cls && s.period === p);
              if(slot && slot.teachers.length > 0) {
                  rows.push([cls, `P${p}`, slot.teachers.join('; '), String(slot.capacity)]);
              }
          }
      });
      
      const csvContent = "\uFEFF" + rows.map(e => e.join(",")).join("\n"); 
      const encodedUri = encodeURI("data:text/csv;charset=utf-8," + csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `staffing_schedule_${activeDay}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const handleFileUpload = (e: any) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();

    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      const lines = text.split('\n').filter((l: string) => l.trim());
      
      const isUnifiedTemplate = lines[0].includes("職位") && lines[0].includes("簡稱") && lines[0].includes("任教班別及科目");
      
      if (!isUnifiedTemplate) {
          alert("請上載由轉換器生成的「智能編配_匯入範本.csv」");
          return;
      }

      console.log("Processing Unified Schedule Template...");
      const newTeachers: any[] = [];
      const newDetails: any = {};
      const newClassInfo: any = {};
      const newExclusions: string[] = [];
      const newReasons: any = {};

      getAllConfiguredClasses(config).forEach(c => newClassInfo[c] = { head: '-', subjects: [] });

      // Format: 職位,姓名,簡稱,特別活動,班主任,任教班別及科目
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c: string) => c.trim().replace(/"/g, ''));
        if (cols.length < 6) continue;

        const role = cols[0];
        const name = cols[1];
        const short = cols[2];
        const duty = cols[3];
        const classHead = cols[4];
        const subjectsStr = cols[5];

        if (!name) continue;

        newTeachers.push(name);
        newDetails[name] = { job: role || '教師', short: short || name.charAt(name.length-1) };

        // 處理不可編堂 (只要「特別活動」欄位有內容，就自動加入名單)
        if (duty && duty.trim() !== '') {
          newExclusions.push(name);
          newReasons[name] = duty.trim();
      }

        // 處理班主任
        if (classHead && classHead !== '') {
            if(!newClassInfo[classHead]) newClassInfo[classHead] = { head: '-', subjects: [] };
            newClassInfo[classHead].head = name;
        }

        // 處理科目 (例如: "6D 數學; 3D 藝創; 6D 佛學")
        if (subjectsStr && subjectsStr !== '') {
            const subjectList = subjectsStr.split(';');
            subjectList.forEach((subjItem: string) => {
                const parts = subjItem.trim().split(' ');
                if (parts.length >= 1) {
                    const cls = parts[0].trim();
                    const subj = parts.slice(1).join(' ').trim() || '班主任';
                    if (cls) {
                        if (!newClassInfo[cls]) newClassInfo[cls] = { head: '-', subjects: [] };
                        newClassInfo[cls].subjects.push({ subject: subj, teacher: name });
                    }
                }
            });
        }
      }

      Object.keys(newClassInfo).forEach(cls => {
        newClassInfo[cls].subjects = sortSubjects(newClassInfo[cls].subjects);
      });

      const sorted = newTeachers.sort();
      setStaffingState((prev) => ({
        ...prev,
        teacherList: sorted,
        teacherDetails: newDetails,
        classTeacherInfo: newClassInfo,
        excludedTeachers: [...new Set([...prev.excludedTeachers, ...newExclusions])],
        autoExcludedReasons: { ...prev.autoExcludedReasons, ...newReasons },
        isDataLoaded: true,
      }));
      
      let cloudSynced = false;
      if (isFirebaseReady && db) {
        try {
          await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'teachers', 'main_list'), {
            teacherList: sorted,
            teacherDetails: newDetails,
            classTeacherInfo: newClassInfo,
            excludedTeachers: newExclusions,
            autoExcludedReasons: newReasons
          }, { merge: true });
          cloudSynced = true;
        } catch (err) {
          console.warn("Cloud teacher sync skipped:", err);
        }
      }

      let msg = cloudSynced
        ? "✅ 總時間表及特別職務匯入成功！"
        : "✅ 總時間表及特別職務匯入成功 (本機模式)！";
      if (newExclusions.length > 0) {
        msg += `\n已自動將 ${newExclusions.length} 位有特別活動的老師加入「不可編堂名單」。`;
      }
      msg += "\n記得點擊上方「儲存存檔」將名單與設定保存到存檔內。";
      alert(msg);
    };
    reader.readAsText(file, csvEncoding);
  };


  useEffect(() => {
    setSchedule((prev: any) => {
      if (prev[activeDay] && prev[activeDay].length > 0) return prev;
      const next = { ...prev };
      if (!next[activeDay]) {
        next[activeDay] = [];
        getClassesForConfig(config).forEach(cls => {
          for (let p = 1; p <= config.periodsCount; p++) {
            next[activeDay].push({ classId: cls, period: p, teachers: [], capacity: defaultCapacity });
          }
        });
      }
      return next;
    }, false);
  }, [config, defaultCapacity, activeDay]);

  const handleCapacityChange = (newCap: number) => {
    saveHistory(); 
    setDefaultCapacity(newCap);
    setSchedule((prev: any) => {
      const currentSlots = prev[activeDay] || [];
      const updatedSlots = currentSlots.map((slot: any) => ({ ...slot, capacity: newCap }));
      return { ...prev, [activeDay]: updatedSlots };
    });
  };

  const toggleSlotCapacity = (classId: string, period: number) => {
    saveHistory(); 
    setSchedule((prev: any) => {
      const dayData = [...(prev[activeDay] || [])];
      const idx = dayData.findIndex((s: any) => s.classId === classId && s.period === period);
      if (idx >= 0) {
        dayData[idx] = { ...dayData[idx], capacity: dayData[idx].capacity === 1 ? 2 : 1 };
      }
      return { ...prev, [activeDay]: dayData };
    });
  };

  const handlePoolDrop = (e: any) => {
    e.preventDefault();
    if (!draggedTeacher) return;
    const { name, fromClass, fromPeriod } = draggedTeacher;
    if (fromClass !== 'POOL') {
       saveHistory(); 
       setSchedule((prev: any) => {
          const dayData = [...(prev[activeDay] || [])];
          const srcIdx = dayData.findIndex((s: any) => s.classId === fromClass && s.period === fromPeriod);
          if (srcIdx >= 0) {
             dayData[srcIdx] = { 
               ...dayData[srcIdx], 
               teachers: dayData[srcIdx].teachers.filter((t: string) => t !== name) 
             };
          }
          return { ...prev, [activeDay]: dayData };
       });
    }
    setDraggedTeacher(null);
  };

  const handleDrop = (e: any, targetClass: string, targetPeriod: number) => {
    e.preventDefault();
    if (!draggedTeacher) return;
    const { name, fromClass, fromPeriod } = draggedTeacher;
    if (fromClass === targetClass && fromPeriod === targetPeriod) {
      setDraggedTeacher(null);
      return;
    }

    // Conflict check: prevent same teacher in 2 classes during the same period
    const currentDaySlots = schedule[activeDay] || [];
    const conflictSlot = currentDaySlots.find(
      (s: any) =>
        s.period === targetPeriod &&
        s.classId !== targetClass &&
        !(
          fromClass !== 'POOL' &&
          s.classId === fromClass &&
          s.period === fromPeriod
        ) &&
        (s.teachers || []).includes(name)
    );
    if (conflictSlot) {
      alert(
        `⚠️ 撞堂警告：「${name}」於 ${activeDay} 第 ${targetPeriod} 節已在 ${conflictSlot.classId} 班當值，同一節不可同時編入兩個班別！`
      );
      setDraggedTeacher(null);
      return;
    }

    // Host conflict check: if teacher is hosting an activity in targetPeriod, only allow dropping into their hosted classes
    const hostedClasses = hostRestrictions[activeDay]?.[targetPeriod]?.[name];
    if (hostedClasses && hostedClasses.length > 0 && !hostedClasses.includes(targetClass)) {
      alert(
        `⚠️ 主持人撞堂警告：「${name}」於 ${activeDay} 第 ${targetPeriod} 節擔任 ${hostedClasses.join('、')} 活動主持，不可同時編入其他班別（${targetClass}）！\n\n（若改編入主持對象班別內，則可同時兼任。）`
      );
      setDraggedTeacher(null);
      return;
    }

    saveHistory();
    setSchedule((prev: any) => {
      const dayData = [...(prev[activeDay] || [])];
      // Remove
      if (fromClass !== 'POOL') {
         const srcIdx = dayData.findIndex((s: any) => s.classId === fromClass && s.period === fromPeriod);
         if (srcIdx >= 0) dayData[srcIdx] = { ...dayData[srcIdx], teachers: dayData[srcIdx].teachers.filter((t: string) => t !== name) };
      }
      // Add
      const tgtIdx = dayData.findIndex((s: any) => s.classId === targetClass && s.period === targetPeriod);
      if (tgtIdx >= 0 && !dayData[tgtIdx].teachers.includes(name)) {
        dayData[tgtIdx] = { ...dayData[tgtIdx], teachers: [...dayData[tgtIdx].teachers, name] };
      }
      return { ...prev, [activeDay]: dayData };
    });
    setDraggedTeacher(null);
  };

  const handleCellClick = (cls: string, period: number) => {
    const info = classTeacherInfo[cls] || { head: '-', subjects: [] };
    setSelectedClassInfo({ id: cls, info });
    // V6.61: Sync Pool Period and Highlight Cell
    setActivePoolPeriod(period);
    setActiveCell({ classId: cls, period: period });
  };

  const smartAssignMetrics = useMemo(() => {
    const avail = (isDataLoaded ? teacherList : ['T1']).filter(
      (t: string) => !excludedTeachers.includes(t)
    );
    const daySlots = schedule[activeDay] || [];
    const totalDailyCapacity = daySlots.reduce(
      (acc: number, slot: any) => acc + slot.capacity,
      0
    );
    const existingDays = Object.keys(schedule);
    let totalGlobalCapacity = 0;
    existingDays.forEach((dKey) => {
      totalGlobalCapacity += (schedule[dKey] || []).reduce(
        (acc: number, slot: any) => acc + slot.capacity,
        0
      );
    });
    const missingDays = Math.max(0, config.daysCount - existingDays.length);
    totalGlobalCapacity += missingDays * totalDailyCapacity;

    return {
      availableTeachers: avail,
      totalDailyCapacity,
      totalGlobalCapacity,
    };
  }, [isDataLoaded, teacherList, excludedTeachers, schedule, activeDay, config.daysCount]);

  const handleOpenSmartAssign = () => {
    if (!isDataLoaded && !window.confirm("尚未上載 CSV，將使用模擬數據。是否繼續？")) return;
    setShowSmartAssignModal(true);
  };

  const executeAutoAssign = ({
    assignMode: chosenMode,
    jobTargets: chosenTargets,
    jobLimitScope: chosenScope,
    assignOrder: chosenOrder,
    allowForceFill,
    dailyCap,
    scope,
  }: {
    assignMode: 'AVERAGE' | 'JOB_BASED';
    jobTargets: Record<string, number>;
    jobLimitScope: 'GLOBAL' | 'DAILY';
    assignOrder: AssignStepId[];
    allowForceFill: boolean;
    dailyCap: number;
    scope: AssignScope;
  }) => {
    saveHistory();

    const { availableTeachers } = smartAssignMetrics;

    const result = runOptimizedSmartAssign({
      config,
      activeDay,
      scope,
      schedule,
      availableTeachers,
      teacherDetails,
      classTeacherInfo,
      defaultCapacity,
      assignMode: chosenMode,
      jobTargets: chosenTargets,
      jobLimitScope: chosenScope,
      assignOrder: chosenOrder,
      dailyCap,
      allowForceFill,
      hostRestrictions,
    });

    setStaffingState((prev) => ({
      ...prev,
      assignMode: chosenMode,
      jobTargets: chosenTargets,
      jobLimitScope: chosenScope,
      assignOrder: chosenOrder,
      schedule: result.schedule,
    }));

    setShowSmartAssignModal(false);

    const s = result.summary;
    const scopeLabel =
      scope === 'ALL_DAYS' ? `全期 ${s.daysAssigned} 日` : activeDay;
    onNotify(
      `✅ ${scopeLabel}優化完成（試排 ${s.trialsRun} 方案、連鎖調位 ${s.chainSwaps} 次、平衡微調 ${s.loadSwaps} 次）：非本科 ${s.totalSubstitutes} 個｜單日 ${s.minDaily}–${s.maxDaily} 節｜全期 ${s.minGlobal}–${s.maxGlobal} 節`
    );
  };



  
  const handleClearDay = () => {
     if(!window.confirm("確定清空？")) return;
     saveHistory();
     setSchedule((prev: any) => ({ ...prev, [activeDay]: prev[activeDay].map((slot: any) => ({ ...slot, teachers: [] })) }));
  };
  

  const toggleExcluded = (t: string) => {
    setExcludedTeachers(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };

  const statsData = useMemo(() => {
    const data: any[] = [];
    const teachersPool = isDataLoaded ? teacherList : ['T1'];

    // 1. 計算本日基準
    const dayData = schedule[activeDay] || [];
    const totalDailySlots = dayData.reduce((acc: any, slot: any) => acc + slot.capacity, 0);
    const dailyBaseline = Math.ceil(totalDailySlots / (teachersPool.length || 1));

    // 2. 計算全期總基準
    let totalGlobalSlots = 0;
    Object.values(schedule).forEach((daySched: any) => {
       totalGlobalSlots += daySched.reduce((acc: any, slot: any) => acc + slot.capacity, 0);
    });
    const globalBaseline = Math.ceil(totalGlobalSlots / (teachersPool.length || 1));

    teachersPool.forEach((tName: string) => {
      let dailyCount = 0;
      let globalCount = 0;

      // 計算本日節數
      dayData.forEach((slot: any) => { if (slot.teachers.includes(tName)) dailyCount++; });

      // 計算全期總節數
      Object.values(schedule).forEach((daySched: any) => {
          daySched.forEach((slot: any) => { if (slot.teachers.includes(tName)) globalCount++; });
      });

      if (globalCount > 0 || isDataLoaded) {
        data.push({ 
            name: tName, 
            dailyCount, 
            globalCount, 
            dailyBaseline,
            globalBaseline
        });
      }
    });
    
    // 按總節數由高至低排序，方便查看誰最吃重
    return data.sort((a, b) => b.globalCount - a.globalCount);
  }, [schedule, activeDay, teacherList, isDataLoaded]);


  // Build host restrictions map: dayKey -> period -> teacherName -> allowedClassIds[]
  const hostRestrictions = useMemo(() => {
    const map: Record<string, Record<number, Record<string, string[]>>> = {};
    Object.entries(activityBoard || {}).forEach(([dKey, dData]) => {
      if (!dData?.cells) return;
      Object.entries(dData.cells).forEach(([cellKey, cell]) => {
        if (!cell?.hosts || cell.hosts.length === 0) return;
        const [cls, pStr] = cellKey.split('_');
        const p = parseInt(pStr, 10);
        if (!cls || isNaN(p)) return;
        if (!map[dKey]) map[dKey] = {};
        if (!map[dKey][p]) map[dKey][p] = {};
        cell.hosts.forEach((h) => {
          if (!map[dKey][p][h]) map[dKey][p][h] = [];
          if (!map[dKey][p][h].includes(cls)) {
            map[dKey][p][h].push(cls);
          }
        });
      });
    });
    return map;
  }, [activityBoard]);

  // Hosts hidden from teacher pool for the currently selected period
  const hiddenHostsInPool = useMemo(() => {
    const periodHosts = hostRestrictions[activeDay]?.[activePoolPeriod] || {};
    return Object.entries(periodHosts).map(([name, classes]) => ({
      name,
      classes,
    }));
  }, [hostRestrictions, activeDay, activePoolPeriod]);

  // V6.5 Smart Pool (excludes excluded teachers, busy teachers, AND activity hosts for activePoolPeriod)
  const poolTeachers = useMemo(() => {
    if (!isDataLoaded) return [];
    const currentAssignments = schedule[activeDay] || [];
    const periodHosts = hostRestrictions[activeDay]?.[activePoolPeriod] || {};
    
    // Get subject teachers of the selected class
    const relevantTeachers = selectedClassInfo ? 
       [selectedClassInfo.info.head, ...selectedClassInfo.info.subjects.map((s:any)=>s.teacher)] 
       : [];

    return teacherList.filter(t => 
      !excludedTeachers.includes(t) &&
      !(periodHosts[t] && periodHosts[t].length > 0) &&
      !currentAssignments.some((s: any) => s.period === activePoolPeriod && s.teachers.includes(t))
    ).map(t => ({
      name: t,
      isRelevant: relevantTeachers.includes(t)
    })).sort((a, b) => (b.isRelevant ? 1 : 0) - (a.isRelevant ? 1 : 0)); // Sort relevant first
  }, [schedule, activeDay, activePoolPeriod, teacherList, excludedTeachers, isDataLoaded, selectedClassInfo, hostRestrictions]);

  const filteredClasses = getClassesForConfig(config);

  return (
    <div className="h-full flex flex-col bg-slate-50 relative">
      <div className="bg-white border-b px-4 py-2 flex justify-between items-center shadow-sm z-20">
        <div className="flex items-center gap-3">
           <button
             onClick={() => setShowConfig(!showConfig)}
             className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
             title={showConfig ? '收起左側工具欄' : '展開左側工具欄'}
           >
             <Settings size={14} />
             <span>{showConfig ? '收起工具欄' : '展開工具欄'}</span>
           </button>
           <button onClick={handleUndo} disabled={history.length === 0} className={`p-1.5 rounded border flex items-center gap-1 ${history.length > 0 ? 'bg-white text-indigo-600 hover:bg-indigo-50 border-indigo-200' : 'bg-slate-100 text-slate-300 border-slate-200'}`}><Undo2 size={16}/> 撤銷</button>
           <div className="flex bg-slate-100 p-0.5 rounded">
             {Array.from({length: config.daysCount}, (_, i) => `Day ${i+1}`).map((d: any) => {
               const dayCount = (schedule[d] || []).reduce((sum: number, s: any) => sum + (s.teachers?.length || 0), 0);
               return (
                 <button key={d} onClick={() => setActiveDay(d)} className={`px-3 py-1 text-xs font-bold rounded flex items-center gap-1.5 ${activeDay === d ? 'bg-white shadow text-indigo-600' : 'text-slate-500'}`}>
                   <span>{d}</span>
                   <span className={`text-[10px] px-1 rounded-full ${dayCount > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-400'}`}>
                     {dayCount}
                   </span>
                 </button>
               );
             })}
           </div>
        </div>
        <div className="flex gap-2">
           {hasActivityBoardTeachers && (
             <button onClick={onPullFromActivityBoard} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-emerald-300 text-emerald-700 rounded text-xs font-bold hover:bg-emerald-50 shadow-sm" title="將整合課表的人手安排帶回人手分配頁"><RefreshCw size={13}/> 由整合課表帶回</button>
           )}
           <button onClick={onOpenClassSettings} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-indigo-300 text-indigo-700 rounded text-xs font-bold hover:bg-indigo-50 shadow-sm"><Layers size={14}/> 設定班別</button>
           <button onClick={() => setShowStatsModal(true)} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded text-xs font-bold hover:bg-slate-50"><BarChart size={14}/> 統計</button>
           <button onClick={handleOpenSmartAssign} className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-bold hover:bg-indigo-700 shadow-sm"><Calculator size={14}/> 智能編配</button>
           <button onClick={handleClearDay} className="flex items-center gap-1 px-3 py-1.5 text-red-600 hover:bg-red-50 rounded text-xs font-bold"><Trash2 size={14}/></button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        {showConfig && (
          <div className="w-72 bg-white border-r shadow-xl z-10 flex flex-col h-full overflow-y-auto">
             <div className="p-4 space-y-6">
                  {/* 1. Upload (V6.7 Updated) */}
                  <div className="bg-indigo-50 p-3 rounded-lg border border-indigo-100">
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-[10px] font-bold text-indigo-700 uppercase flex items-center gap-1"><Upload size={12}/> 匯入總表</label>
                    <select value={csvEncoding} onChange={(e) => setCsvEncoding(e.target.value)} className="text-[9px] border rounded bg-white px-1">
                      <option value="Big5">Big5</option>
                      <option value="UTF-8">UTF-8</option>
                    </select>
                  </div>
                  <input type="file" accept=".csv" onChange={handleFileUpload} className="block w-full text-[10px] mb-3"/>
                  
                  <button onClick={() => setShowConverterModal(true)} className="w-full py-2 bg-indigo-600 text-white text-[10px] rounded font-bold hover:bg-indigo-700 flex items-center justify-center gap-1 shadow-sm transition-all">
                    <Settings size={12}/> 製作匯入範本 (轉換器)
                  </button>
                  {isFirebaseReady && (
                    <button onClick={handleImportFromLegacyCloud} disabled={isImportingCloud} className="w-full mt-1.5 py-1.5 bg-white border border-indigo-200 text-indigo-700 text-[10px] rounded font-bold hover:bg-indigo-100 flex items-center justify-center gap-1 transition-all">
                      <Cloud size={12}/> {isImportingCloud ? '匯入中...' : '從雲端舊名單匯入'}
                    </button>
                  )}
                  {isDataLoaded && <div className="mt-2 text-[10px] text-green-600 font-bold text-center">✅ 資料已同步 ({teacherList.length} 位教師)</div>}
                </div>


                {/* 2. Teacher Pool (Synced by clicking right-side grid) */}
                <div className="border-b pb-4 mb-4">
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1"><Layers size={12}/> 第 {activePoolPeriod} 節教師池 ({poolTeachers.length})</label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">第 {activePoolPeriod} 節</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mb-2">點選右方課表格子或節次標題自動切換</p>
                  <div 
                    onDragOver={(e) => e.preventDefault()} 
                    onDrop={handlePoolDrop}
                    className="min-h-[100px] max-h-[200px] overflow-y-auto bg-slate-50 rounded border-2 border-dashed border-slate-200 p-2 transition-colors hover:border-indigo-300"
                  >
                     {poolTeachers.length > 0 ? (
                       <div className="flex flex-wrap gap-1">
                         {poolTeachers.map((tObj: any) => (
                           <div 
                             key={tObj.name} 
                             draggable 
                             onDragStart={(e) => { setDraggedTeacher({name:tObj.name, fromClass:'POOL', fromPeriod:activePoolPeriod}); e.dataTransfer.effectAllowed="move"; }} 
                             className={`px-2 py-1 border rounded text-[10px] shadow-sm cursor-grab select-none transition-all ${tObj.isRelevant ? 'bg-indigo-600 text-white border-indigo-700 font-bold scale-105' : 'bg-white border-slate-300 hover:border-indigo-500 hover:text-indigo-600'}`}
                           >
                             {tObj.name}
                           </div>
                         ))}
                       </div>
                     ) : (
                       <div className="h-full flex flex-col items-center justify-center text-slate-300 text-xs italic">
                         <span>本節無可用教師</span>
                         <span className="text-[9px] mt-1">或拖曳至此釋放</span>
                       </div>
                     )}
                  </div>
                  {hiddenHostsInPool.length > 0 && (
                    <div className="mt-2 bg-amber-50 border border-amber-200 rounded-lg p-2 text-[10px] text-amber-800 space-y-1">
                      <div className="font-bold flex items-center gap-1">
                        <Mic size={11} className="text-amber-600" />
                        第 {activePoolPeriod} 節活動主持（已於教師池隱藏）：
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {hiddenHostsInPool.map((h) => (
                          <span
                            key={h.name}
                            className="px-1.5 py-0.5 bg-white border border-amber-300 rounded font-bold text-amber-900"
                            title={`主持班別：${h.classes.join('、')}`}
                          >
                            {h.name} ({h.classes.join(',')})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Class Info (Moved Here) */}
                <div className="border-b pb-4 mb-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2"><BookOpen size={14}/> 班級師資資訊</h4>
                  {selectedClassInfo ? (
                    <div className="bg-slate-50 rounded border border-slate-200 p-3 shadow-inner">
                       <div className="flex justify-between mb-2 border-b pb-1">
                         <span className="font-bold text-indigo-700">{selectedClassInfo.id}</span>
                         <span className="text-[10px] text-slate-500">班主任: {selectedClassInfo.info.head}</span>
                       </div>
                       <div className="h-32 overflow-y-auto custom-scrollbar space-y-1">
                         {selectedClassInfo.info.subjects.map((s:any, i:number) => (
                           <div key={i} className="flex justify-between text-[10px] bg-white p-1 rounded border border-slate-100">
                             <span className="text-slate-500">{s.subject}</span><span className="font-bold">{s.teacher}</span>
                           </div>
                         ))}
                       </div>
                    </div>
                  ) : (
                    <div className="text-center text-slate-300 text-xs py-4 border-2 border-dashed rounded">點擊課節查看詳情</div>
                  )}
                </div>
                
                {/* 4. Default Capacity */}
                <div className="space-y-4 border-b pb-4">
                   <div>
                     <label className="text-[10px] font-bold text-slate-400 mb-1 block uppercase">預設人手 (即時)</label>
                     <div className="flex items-center gap-2">
                       <input type="range" min="1" max="4" step="1" value={defaultCapacity} onChange={(e: any) => handleCapacityChange(parseInt(e.target.value))} className="flex-1 accent-indigo-600 h-1.5 bg-slate-200 rounded-lg"/>
                       <span className="text-sm font-bold text-indigo-600">{defaultCapacity}</span>
                     </div>
                   </div>
                </div>

                {/* 5. Exclusions (Resizable height) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1"><UserX size={12}/> 不可編堂名單 ({excludedTeachers.length})</label>
                    <span className="text-[9px] text-slate-400">可拖曳右下角拉長</span>
                  </div>
                  <div className="h-64 min-h-[140px] max-h-[600px] resize-y overflow-y-auto border rounded p-1 bg-slate-50">
                    {teacherList.map(t => (
                      <div key={t} onClick={() => toggleExcluded(t)} className={`flex items-center gap-2 px-2 py-1 cursor-pointer text-[10px] ${excludedTeachers.includes(t) ? 'text-red-500 font-bold bg-red-50' : 'text-slate-600 hover:bg-slate-100'}`}>
                         <div className={`w-3 h-3 rounded border flex items-center justify-center ${excludedTeachers.includes(t)?'bg-red-500 border-red-500':'bg-white'}`}>{excludedTeachers.includes(t) && <X size={8} className="text-white"/>}</div>
                         <div className="flex-1 truncate">
                           {t}
                           {autoExcludedReasons[t] && <span className="text-[8px] text-red-400 ml-1">({autoExcludedReasons[t]})</span>}
                         </div>
                      </div>
                    ))}
                  </div>
                </div>
             </div>
          </div>
        )}

        <div className="flex-1 flex flex-col overflow-hidden bg-slate-100/50">
          <div className="flex-1 overflow-auto p-4">
            <div className="bg-white rounded shadow-sm border border-slate-300 min-w-[800px]">
              <div className="grid bg-slate-50 border-b sticky top-0 z-10" style={{ gridTemplateColumns: `60px repeat(${config.periodsCount}, 1fr)` }}>
                <div className="p-2 text-center text-[10px] font-bold text-slate-500 border-r">班別</div>
                {Array.from({length: config.periodsCount}, (_, i) => i+1).map(p => (
                  <div key={p} onClick={() => setActivePoolPeriod(p)} className={`p-2 text-center border-r last:border-r-0 text-[10px] font-bold cursor-pointer hover:bg-indigo-50 ${activePoolPeriod===p ? 'bg-indigo-100 text-indigo-700' : 'text-slate-500'}`}>第 {p} 節</div>
                ))}
              </div>
              <div className="divide-y divide-slate-200">
                {filteredClasses.map(cls => (
                  <div key={cls} className="grid hover:bg-slate-50 transition-colors group" style={{ gridTemplateColumns: `60px repeat(${config.periodsCount}, 1fr)` }}>
                    <div className="p-1 font-bold text-slate-700 border-r flex items-center justify-center bg-slate-100/50 text-sm">{cls}</div>
                    {Array.from({length: config.periodsCount}, (_, i) => i+1).map(p => {
                      const slot = schedule[activeDay]?.find((s: any) => s.classId === cls && s.period === p);
                      if (!slot) return <div key={p} className="border-r bg-slate-100/20"></div>;
                      return (
                        <div 
                          key={p} 
                          className={`border-r last:border-r-0 min-h-[60px] p-0.5 relative cursor-pointer ${activeCell?.classId === cls && activeCell?.period === p ? 'bg-indigo-100' : ''}`}
                          onClick={() => handleCellClick(cls, p)} 
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => handleDrop(e, cls, p)}
                        >
                          <div className="flex flex-wrap gap-0.5 content-start">
                          {slot.teachers.map((t: string, i: number) => {
                              // V6.10: 判斷該老師是否為「非本科補位」及是否與「活動主持」撞堂
                              const cInfo = classTeacherInfo[cls];
                              const isSubstitute = cInfo && cInfo.head !== t && !cInfo.subjects?.some((s:any) => s.teacher === t);
                              const hostedClasses = hostRestrictions[activeDay]?.[p]?.[t];
                              const isHostConflict = Boolean(hostedClasses && hostedClasses.length > 0 && !hostedClasses.includes(cls));
                              const isHostHere = Boolean(hostedClasses && hostedClasses.includes(cls));
                              
                              const bgClass = isHostConflict
                                ? 'bg-red-100 border-red-500 text-red-800 font-bold hover:border-red-700'
                                : isSubstitute 
                                ? 'bg-orange-100 border-orange-400 text-orange-800 hover:border-orange-600' 
                                : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-500 hover:text-indigo-600';
                              
                              return (
                                <div
                                  key={i}
                                  draggable
                                  onDragStart={(e) => { setDraggedTeacher({name:t, fromClass:cls, fromPeriod:p}); e.dataTransfer.effectAllowed="move"; }}
                                  title={
                                    isHostConflict
                                      ? `⚠️ 主持撞堂：${t} 於本節擔任 ${hostedClasses?.join('、')} 活動主持，不可入班 ${cls}`
                                      : isHostHere
                                      ? `🎤 同時擔任本活動主持`
                                      : undefined
                                  }
                                  className={`cursor-grab active:cursor-grabbing px-1.5 py-0.5 flex items-center gap-0.5 text-xs border rounded shadow-sm whitespace-nowrap transition-colors ${bgClass}`}
                                >
                                  {isHostConflict && <AlertTriangle size={11} className="text-red-600 flex-shrink-0" />}
                                  {isHostHere && <Mic size={10} className="text-amber-600 flex-shrink-0" />}
                                  {t}
                                </div>
                              );
                            })}

                          </div>
                          <button onClick={(e) => {e.stopPropagation(); toggleSlotCapacity(cls, p)}} className="absolute bottom-0 right-0 w-4 h-4 bg-slate-200 hover:bg-slate-300 text-[9px] flex items-center justify-center rounded-tl text-slate-600 font-bold leading-none z-10">{slot.capacity}</button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

            {/* V6.7.1 Data Converter Modal (加入編碼切換) */}
            {showConverterModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-6 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2"><Settings className="text-indigo-600" size={20}/> 製作智能編配匯入範本</h2>
              <button onClick={() => setShowConverterModal(false)} className="p-1 hover:bg-slate-200 rounded-full transition-colors"><X size={18} className="text-slate-500" /></button>
            </div>
            <div className="p-6 space-y-4">
               <div className="bg-blue-50 text-blue-800 p-3 rounded-lg text-xs mb-2">
                  <p className="font-bold mb-1">💡 操作流程：</p>
                  <ol className="list-decimal pl-4 space-y-1">
                     <li>上載「時間表」及「老師排序」CSV</li>
                     <li>點擊「合併並下載範本」<br/><span className="text-red-500 font-bold">(若下載後呈亂碼，請更改下方編碼再試)</span></li>
                     <li>填寫範本中的<span className="font-bold">簡稱</span>及<span className="font-bold">特別活動</span>並儲存</li>
                     <li>於左側面板「匯入總表」正式上載</li>
                  </ol>
               </div>
               
               {/* 新增的編碼切換區塊 */}
               <div className="flex justify-between items-center bg-slate-100 p-2 rounded border border-slate-200">
                 <label className="text-xs font-bold text-slate-600">讀取檔案編碼：</label>
                 <select value={csvEncoding} onChange={(e) => setCsvEncoding(e.target.value)} className="text-xs border border-slate-300 rounded bg-white px-2 py-1 outline-none focus:border-indigo-500">
                    <option value="Big5">Big5 (傳統系統/Excel 常用)</option>
                    <option value="UTF-8">UTF-8 (Google Sheet/新系統常用)</option>
                 </select>
               </div>

               <div className="pt-2">
                 <label className="text-xs font-bold text-slate-600 block mb-1">1. 上載「代課系統時間表.csv」</label>
                 <input type="file" accept=".csv" onChange={(e: any) => setScheduleCsv(e.target.files[0])} className="block w-full text-xs border rounded p-1"/>
               </div>
               <div>
                 <label className="text-xs font-bold text-slate-600 block mb-1">2. 上載「老師排序.csv」</label>
                 <input type="file" accept=".csv" onChange={(e: any) => setRoleCsv(e.target.files[0])} className="block w-full text-xs border rounded p-1"/>
               </div>
            </div>
            <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
               <button onClick={() => setShowConverterModal(false)} className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100">取消</button>
               <button onClick={handleGenerateTemplate} disabled={!scheduleCsv || !roleCsv} className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1 ${scheduleCsv && roleCsv ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}>
                  <Download size={14}/> 合併並下載範本
               </button>
            </div>
          </div>
        </div>
      )}


      {showStatsModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-6 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden animate-scaleIn">
            <div className="p-6 border-b flex justify-between items-center bg-slate-50">
              <div>
                <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3"><BarChart className="text-indigo-600" /> 人手編配統計 (複合圖表)</h2>
              </div>
              <button onClick={() => setShowStatsModal(false)} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><X size={24} className="text-slate-500" /></button>
            </div>
            <div className="flex-1 p-8 overflow-hidden flex flex-col">
              <div className="flex-1 min-h-0 border border-slate-100 rounded-xl bg-slate-50/50 p-4">
                <ResponsiveContainer width="100%" height="100%">
                <RechartBar data={statsData} margin={{ top: 20, right: 30, left: 20, bottom: 50 }} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" angle={-45} textAnchor="end" interval={0} tick={{fontSize: 10, fill: '#64748b'}} height={80}/>
                    <YAxis tick={{fontSize: 12, fill: '#64748b'}} />
                    <Tooltip cursor={{fill: 'rgba(99, 102, 241, 0.05)'}} contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'}}/>
                    <Legend verticalAlign="top" height={36}/>
                    
                    {/* 總時數與總基準線 */}
                    <Bar dataKey="globalBaseline" name="建議總節數 (Global Target)" fill="#e2e8f0" radius={[4, 4, 4, 4]} barSize={8} />
                    <Bar dataKey="globalCount" name="實際總節數 (Global)" fill="#4f46e5" radius={[4, 4, 4, 4]} barSize={12} />
                    
                    {/* 單日時數 */}
                    <Bar dataKey="dailyCount" name="本日節數 (Daily)" fill="#38bdf8" radius={[4, 4, 4, 4]} barSize={12}>
                       {statsData.map((entry: any, index: number) => (
                         <Cell key={`cell-${index}`} fill={entry.dailyCount > entry.dailyBaseline + 2 ? '#ef4444' : (entry.dailyCount < entry.dailyBaseline - 1 ? '#f59e0b' : '#38bdf8')} />
                       ))}
                    </Bar>
                  </RechartBar>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSmartAssignModal && (
        <SmartAssignModal
          activeDay={activeDay}
          daysCount={config.daysCount}
          availableTeachers={smartAssignMetrics.availableTeachers}
          teacherDetails={teacherDetails}
          totalDailyCapacity={smartAssignMetrics.totalDailyCapacity}
          totalGlobalCapacity={smartAssignMetrics.totalGlobalCapacity}
          initialAssignMode={assignMode}
          initialJobTargets={jobTargets}
          initialJobLimitScope={jobLimitScope}
          initialOrder={assignOrder}
          onConfirm={executeAutoAssign}
          onClose={() => setShowSmartAssignModal(false)}
        />
      )}
    </div>
  );
};

const AppContent = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSystemStarted, setIsSystemStarted] = useState(false);
  const [sysConfig, setSysConfig] = useState<SysConfig | null>(null);
  const [activeDay, setActiveDay] = useState('Day 1');
  const [staffingState, setStaffingStateRaw] = useState<StaffingState>(() => createDefaultStaffingState());
  const [venueSchedule, setVenueScheduleRaw] = useState<Record<string, any>>({});
  const [venueOccupied, setVenueOccupiedRaw] = useState<Record<string, Record<string, Record<number, VenueOccupyInfo>>>>({});
  const [activityBoard, setActivityBoardRaw] = useState<Record<string, ActivityDayData>>({});
  const [isTwoWaySynced, setIsTwoWaySynced] = useState(false);

  const [saves, setSaves] = useState<SaveRecord[]>(() => loadLocalSaves());
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveLoadToken, setSaveLoadToken] = useState(0);
  const [showSaveManager, setShowSaveManager] = useState(false);
  const [showCreateSaveModal, setShowCreateSaveModal] = useState(false);
  const [showClassSettingsModal, setShowClassSettingsModal] = useState(false);
  const [showVenueEditorModal, setShowVenueEditorModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // V6.62: Live Collaboration Presence + Mode 2 Single-Editor Lock
  const sessionIdRef = useRef<string>('');
  if (!sessionIdRef.current) {
    try {
      const existing = sessionStorage.getItem('cw_session_id');
      if (existing) {
        sessionIdRef.current = existing;
      } else {
        const created = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('cw_session_id', created);
        sessionIdRef.current = created;
      }
    } catch {
      sessionIdRef.current = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
  }
  const sessionId = sessionIdRef.current;

  const [currentUser, setCurrentUser] = useState<UserIdentity | null>(null);
  const [collaborators, setCollaborators] = useState<
    {
      sessionId: string;
      userShort: string;
      userFullName: string;
      activeTab: string;
      lastSeen: number;
      isEditing: boolean;
      color: string;
    }[]
  >([]);
  const [editLock, setEditLock] = useState<{
    holderSessionId: string;
    holderShort: string;
    holderFullName: string;
    acquiredAt: number;
    lastSeen: number;
    pendingRequest?: {
      requesterSessionId: string;
      requesterShort: string;
      requesterFullName: string;
      requestedAt: number;
    } | null;
    lastDecision?: {
      targetSessionId: string;
      decision: 'approved' | 'rejected';
      decidedAt: number;
      byShort: string;
    } | null;
  } | null>(null);
  const editLockRef = useRef(editLock);
  editLockRef.current = editLock;
  const lastHandledDecisionRef = useRef<number>(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [requestCountdownSec, setRequestCountdownSec] = useState<number>(30);
  const [isRespondingRequest, setIsRespondingRequest] = useState(false);

  const LOCK_STALE_MS = 65000;
  const REQUEST_TIMEOUT_MS = 30000;
  const AVATAR_COLORS = [
    'bg-indigo-600',
    'bg-emerald-600',
    'bg-amber-600',
    'bg-rose-600',
    'bg-cyan-600',
    'bg-violet-600',
    'bg-teal-600',
  ];
  const getAvatarColor = (seed: string) => {
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  };
  const TAB_LABELS: Record<string, string> = {
    dashboard: '總覽儀表板',
    staff: '人手分配',
    venue: '地點分配',
    'activity-board': '整合課表',
  };

  const isReadOnly = Boolean(
    activeSaveId &&
      isFirebaseReady &&
      db &&
      editLock &&
      editLock.holderSessionId !== sessionId &&
      nowTick - editLock.lastSeen < LOCK_STALE_MS
  );
  const isReadOnlyRef = useRef(isReadOnly);
  isReadOnlyRef.current = isReadOnly;

  const activeCollaborators = useMemo(
    () =>
      collaborators
        .filter((c) => nowTick - c.lastSeen < LOCK_STALE_MS)
        .sort((a, b) => (a.sessionId === sessionId ? -1 : b.sessionId === sessionId ? 1 : a.userShort.localeCompare(b.userShort))),
    [collaborators, nowTick, sessionId]
  );

  const user = useAuth();

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 5500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Real-time Firestore Presence & Single-Editor Lock (Mode 2)
  useEffect(() => {
    if (!isSystemStarted || !activeSaveId || !isFirebaseReady || !db) {
      setCollaborators([]);
      setEditLock(null);
      return;
    }

    const myShort = currentUser?.short || '訪';
    const myFullName = currentUser?.fullName || myShort;
    const myColor = getAvatarColor(myShort + sessionId);
    const presenceCol = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'presence'
    );
    const myPresenceDoc = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'presence',
      sessionId
    );
    const lockDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'meta',
      'editLock'
    );

    const writePresence = () => {
      setDoc(myPresenceDoc, {
        sessionId,
        userShort: myShort,
        userFullName: myFullName,
        activeTab,
        lastSeen: Date.now(),
        isEditing: editLockRef.current?.holderSessionId === sessionId,
        color: myColor,
      }).catch(() => {});

      if (editLockRef.current?.holderSessionId === sessionId) {
        setDoc(
          lockDocRef,
          {
            holderSessionId: sessionId,
            holderShort: myShort,
            holderFullName: myFullName,
            lastSeen: Date.now(),
          },
          { merge: true }
        ).catch(() => {});
      }
    };

    writePresence();
    const hb = setInterval(writePresence, 20000);

    const unsubPresence = onSnapshot(
      presenceCol,
      (snap: any) => {
        const list: any[] = [];
        snap.forEach((d: any) => {
          const val = d.data();
          if (val && val.sessionId) list.push(val);
        });
        setCollaborators(list);
        setNowTick(Date.now());
      },
      () => {}
    );

    const unsubLock = onSnapshot(
      lockDocRef,
      (snap: any) => {
        const now = Date.now();
        if (!snap.exists()) {
          // No active lock: claim it automatically
          const newLock = {
            holderSessionId: sessionId,
            holderShort: myShort,
            holderFullName: myFullName,
            acquiredAt: now,
            lastSeen: now,
          };
          setEditLock(newLock);
          setDoc(lockDocRef, newLock).catch(() => {});
          return;
        }
        const data = snap.data();
        if (!data?.holderSessionId || now - (data.lastSeen || 0) >= LOCK_STALE_MS) {
          // Stale lock: take over automatically
          const newLock = {
            holderSessionId: sessionId,
            holderShort: myShort,
            holderFullName: myFullName,
            acquiredAt: now,
            lastSeen: now,
          };
          setEditLock(newLock);
          setDoc(lockDocRef, newLock).catch(() => {});
          return;
        }
        setEditLock(data);
        setNowTick(now);
      },
      () => {}
    );

    const cleanupPresenceAndLock = () => {
      deleteDoc(myPresenceDoc).catch(() => {});
      if (editLockRef.current?.holderSessionId === sessionId) {
        deleteDoc(lockDocRef).catch(() => {});
      }
    };

    window.addEventListener('beforeunload', cleanupPresenceAndLock);

    return () => {
      clearInterval(hb);
      window.removeEventListener('beforeunload', cleanupPresenceAndLock);
      unsubPresence();
      unsubLock();
      cleanupPresenceAndLock();
    };
  }, [isSystemStarted, activeSaveId, user, currentUser?.short, currentUser?.fullName]);

  // Update activeTab in presence doc when switching tabs
  useEffect(() => {
    if (!isSystemStarted || !activeSaveId || !isFirebaseReady || !db) return;
    const myShort = currentUser?.short || '訪';
    const myFullName = currentUser?.fullName || myShort;
    const myPresenceDoc = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'presence',
      sessionId
    );
    setDoc(myPresenceDoc, {
      sessionId,
      userShort: myShort,
      userFullName: myFullName,
      activeTab,
      lastSeen: Date.now(),
      isEditing: editLockRef.current?.holderSessionId === sessionId,
      color: getAvatarColor(myShort + sessionId),
    }).catch(() => {});
  }, [activeTab]);

  const reloadLatestSaveFromCloudOrLocal = async (saveId: string) => {
    let latest: SaveRecord | undefined;
    if (isFirebaseReady && db) {
      try {
        const snap = await getDoc(
          doc(db, 'artifacts', appId, 'public', 'data', 'saves', saveId)
        );
        if (snap.exists()) {
          const val = snap.data() as SaveRecord;
          if (val && val.id && val.data) {
            latest = val;
          }
        }
      } catch {
        // Fallback to local state
      }
    }
    if (!latest) {
      latest = saves.find((s) => s.id === saveId);
    }
    if (latest) {
      const payload = JSON.parse(JSON.stringify(latest.data)) as SavePayload;
      setSysConfig(payload.sysConfig);
      setActiveDay(payload.activeDay || 'Day 1');
      setStaffingStateRaw({
        ...createDefaultStaffingState(),
        ...(payload.staffing || {}),
      });
      setVenueScheduleRaw(payload.venueSchedule || {});
      setVenueOccupiedRaw(payload.venueOccupied || {});
      setActivityBoardRaw(payload.activityBoard || {});
      setIsTwoWaySynced(Boolean(payload.isTwoWaySynced));
      setHasUnsavedChanges(false);
      setSaveLoadToken((t) => t + 1);
    }
    return latest;
  };

  const isMyRequestPending = Boolean(
    isReadOnly &&
      editLock?.pendingRequest &&
      editLock.pendingRequest.requesterSessionId === sessionId
  );

  const incomingTakeoverRequest =
    !isReadOnly &&
    editLock &&
    editLock.holderSessionId === sessionId &&
    editLock.pendingRequest &&
    editLock.pendingRequest.requesterSessionId !== sessionId
      ? editLock.pendingRequest
      : null;

  // Send takeover request (requires holder's consent, or auto-approves after 30s timeout)
  const handleRequestTakeOver = async () => {
    if (!activeSaveId || !isFirebaseReady || !db || !editLock) return;
    if (
      editLock.pendingRequest &&
      editLock.pendingRequest.requesterSessionId !== sessionId &&
      Date.now() - editLock.pendingRequest.requestedAt < REQUEST_TIMEOUT_MS
    ) {
      showToast(`⏳ 「${editLock.pendingRequest.requesterShort}」已正在請求接手，請稍候再試`);
      return;
    }
    const myShort = currentUser?.short || '訪';
    const myFullName = currentUser?.fullName || myShort;
    const lockDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'meta',
      'editLock'
    );
    await setDoc(
      lockDocRef,
      {
        pendingRequest: {
          requesterSessionId: sessionId,
          requesterShort: myShort,
          requesterFullName: myFullName,
          requestedAt: Date.now(),
        },
      },
      { merge: true }
    ).catch(() => {});
    showToast(`📨 已向「${editLock.holderShort}」發送接手編輯請求，等待對方同意...`);
  };

  const handleCancelTakeOverRequest = async () => {
    if (!activeSaveId || !isFirebaseReady || !db) return;
    const lockDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'meta',
      'editLock'
    );
    await setDoc(lockDocRef, { pendingRequest: null }, { merge: true }).catch(() => {});
    showToast('已取消接手編輯請求');
  };

  // Holder responds to incoming takeover request
  const handleApproveTakeOverRequest = async (saveBeforeTransfer: boolean) => {
    if (!activeSaveId || !isFirebaseReady || !db || !incomingTakeoverRequest) return;
    setIsRespondingRequest(true);
    try {
      const myShort = currentUser?.short || '訪';
      if (saveBeforeTransfer) {
        const currentSave = saves.find((s) => s.id === activeSaveId);
        if (currentSave && sysConfig) {
          const updated = updateSaveRecord(currentSave, buildCurrentPayload(), {
            editorShort: currentUser?.short,
          });
          setSaves((prev) => {
            const next = sortSavesByUpdatedAt(
              prev.map((s) => (s.id === updated.id ? updated : s))
            );
            persistLocalSaves(next);
            return next;
          });
          setHasUnsavedChanges(false);
          await syncRecordToCloud(updated);
        }
      }
      const now = Date.now();
      const lockDocRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'saves',
        activeSaveId,
        'meta',
        'editLock'
      );
      await setDoc(lockDocRef, {
        holderSessionId: incomingTakeoverRequest.requesterSessionId,
        holderShort: incomingTakeoverRequest.requesterShort,
        holderFullName: incomingTakeoverRequest.requesterFullName,
        acquiredAt: now,
        lastSeen: now,
        pendingRequest: null,
        lastDecision: {
          targetSessionId: incomingTakeoverRequest.requesterSessionId,
          decision: 'approved',
          decidedAt: now,
          byShort: myShort,
        },
      }).catch(() => {});
      showToast(
        saveBeforeTransfer
          ? `✅ 已儲存並將編輯權交給「${incomingTakeoverRequest.requesterShort}」`
          : `🔓 已將編輯權交給「${incomingTakeoverRequest.requesterShort}」`
      );
    } finally {
      setIsRespondingRequest(false);
    }
  };

  const handleRejectTakeOverRequest = async () => {
    if (!activeSaveId || !isFirebaseReady || !db || !incomingTakeoverRequest) return;
    const myShort = currentUser?.short || '訪';
    const lockDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'saves',
      activeSaveId,
      'meta',
      'editLock'
    );
    await setDoc(
      lockDocRef,
      {
        pendingRequest: null,
        lastDecision: {
          targetSessionId: incomingTakeoverRequest.requesterSessionId,
          decision: 'rejected',
          decidedAt: Date.now(),
          byShort: myShort,
        },
      },
      { merge: true }
    ).catch(() => {});
    showToast(`已婉拒「${incomingTakeoverRequest.requesterShort}」的接手請求`);
  };

  // Countdown timer for pending request (both requester & holder) + 30s auto-approve on timeout
  useEffect(() => {
    const req = editLock?.pendingRequest;
    if (!req || !activeSaveId || !isFirebaseReady || !db) return;

    const updateTimer = () => {
      const elapsed = Date.now() - req.requestedAt;
      const remain = Math.max(0, Math.ceil((REQUEST_TIMEOUT_MS - elapsed) / 1000));
      setRequestCountdownSec(remain);

      // If I am the requester and holder did not respond within 30s, auto-takeover!
      if (
        req.requesterSessionId === sessionId &&
        elapsed >= REQUEST_TIMEOUT_MS &&
        editLockRef.current?.holderSessionId !== sessionId
      ) {
        const now = Date.now();
        const myShort = currentUser?.short || '訪';
        const myFullName = currentUser?.fullName || myShort;
        const lockDocRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'saves',
          activeSaveId,
          'meta',
          'editLock'
        );
        setDoc(lockDocRef, {
          holderSessionId: sessionId,
          holderShort: myShort,
          holderFullName: myFullName,
          acquiredAt: now,
          lastSeen: now,
          pendingRequest: null,
          lastDecision: null,
        })
          .then(() => reloadLatestSaveFromCloudOrLocal(activeSaveId))
          .then((latest) => {
            showToast(
              `🔓 對方逾 30 秒未回應，已自動接手編輯權並同步「${latest?.name || '此存檔'}」最新版本`
            );
          })
          .catch(() => {});
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [editLock?.pendingRequest?.requestedAt, editLock?.pendingRequest?.requesterSessionId, activeSaveId]);

  // React to holder's approval or rejection decision
  useEffect(() => {
    const dec = editLock?.lastDecision;
    if (!dec || dec.targetSessionId !== sessionId) return;
    if (dec.decidedAt <= lastHandledDecisionRef.current) return;
    lastHandledDecisionRef.current = dec.decidedAt;

    if (dec.decision === 'approved' && activeSaveId) {
      reloadLatestSaveFromCloudOrLocal(activeSaveId).then((latest) => {
        showToast(
          `✅ 「${dec.byShort}」已同意並交出編輯權，已自動同步「${latest?.name || '此存檔'}」最新版本！`
        );
      });
    } else if (dec.decision === 'rejected') {
      showToast(`❌ 「${dec.byShort}」目前仍需編輯，已婉拒你的接手請求。`);
    }
  }, [editLock?.lastDecision?.decidedAt, editLock?.lastDecision?.decision, activeSaveId]);

  const guardReadOnly = (): boolean => {
    if (isReadOnlyRef.current) {
      showToast(
        `🔒 目前由「${editLockRef.current?.holderShort || '其他同事'}」編輯中（唯讀模式），如需修改請先按上方「請求接手編輯」`
      );
      return true;
    }
    return false;
  };

  // Sync saves with Firebase Firestore if available (localStorage remains instant primary)
  useEffect(() => {
    if (!isFirebaseReady || !db) return;
    try {
      const savesCol = collection(db, 'artifacts', appId, 'public', 'data', 'saves');
      const unsub = onSnapshot(
        savesCol,
        (snapshot: any) => {
          const cloudSaves: SaveRecord[] = [];
          snapshot.forEach((d: any) => {
            const val = d.data();
            if (val && val.id && val.pinHash && val.data) {
              cloudSaves.push(val as SaveRecord);
            }
          });
          setSaves((prevLocal) => {
            const deletedIds = loadDeletedSaveIds();
            const merged = mergeSaves(prevLocal, cloudSaves, deletedIds);
            persistLocalSaves(merged);
            return merged;
          });
        },
        (err: any) => {
          console.warn('Cloud saves sync unavailable (using local storage):', err);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn('Failed to attach cloud saves listener:', e);
    }
  }, [user]);

  const computeDayDateStr = (startDate: string, dayKey: string) => {
    try {
      const m = dayKey.match(/\d+/);
      const dayNum = m ? parseInt(m[0], 10) : 1;
      const d = new Date(startDate);
      if (isNaN(d.getTime())) return startDate;
      d.setDate(d.getDate() + (dayNum - 1));
      return d.toISOString().split('T')[0];
    } catch {
      return startDate;
    }
  };

  const setStaffingState = (
    updater: (prev: StaffingState) => StaffingState,
    markDirty = true
  ) => {
    if (markDirty && guardReadOnly()) return;
    setStaffingStateRaw((prev) => {
      const next = updater(prev);
      if (next !== prev && markDirty) {
        setHasUnsavedChanges(true);
        if (isTwoWaySynced && next.schedule !== prev.schedule && sysConfig) {
          setActivityBoardRaw((prevBoard) => {
            const nextBoard: Record<string, ActivityDayData> = { ...prevBoard };
            Object.keys(next.schedule).forEach((dayKey) => {
              if (next.schedule[dayKey] === prev.schedule[dayKey]) return;
              const currentDay = prevBoard[dayKey] || {
                eventName: sysConfig.eventName || '全方位學習日',
                eventDate: computeDayDateStr(sysConfig.startDate, dayKey),
                recessBeforePeriods: [3, 5],
                cells: {},
              };
              const nextCells = { ...currentDay.cells };
              (next.schedule[dayKey] || []).forEach((slot) => {
                const key = `${slot.classId}_${slot.period}`;
                const existing = nextCells[key];
                if (existing) {
                  nextCells[key] = { ...existing, teachers: [...slot.teachers] };
                } else if (slot.teachers.length > 0) {
                  nextCells[key] = {
                    act: '活動課節',
                    loc: '課室',
                    teachers: [...slot.teachers],
                  };
                }
              });
              nextBoard[dayKey] = { ...currentDay, cells: nextCells };
            });
            return nextBoard;
          });
        }
      }
      return next;
    });
  };

  const setVenueSchedule = (updater: any, markDirty = true) => {
    if (markDirty && guardReadOnly()) return;
    setVenueScheduleRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next !== prev && markDirty) {
        setHasUnsavedChanges(true);
        if (isTwoWaySynced && sysConfig) {
          const venues = getEffectiveVenues(sysConfig);
          const classes = getClassesForConfig(sysConfig);
          setActivityBoardRaw((prevBoard) => {
            const nextBoard: Record<string, ActivityDayData> = { ...prevBoard };
            for (let d = 1; d <= sysConfig.daysCount; d++) {
              const dayKey = `Day ${d}`;
              if (next[dayKey] === prev[dayKey]) continue;
              const currentDay = prevBoard[dayKey] || {
                eventName: sysConfig.eventName || '全方位學習日',
                eventDate: computeDayDateStr(sysConfig.startDate, dayKey),
                recessBeforePeriods: [3, 5],
                cells: {},
              };
              const nextCells = { ...currentDay.cells };
              classes.forEach((cls) => {
                for (let p = 1; p <= sysConfig.periodsCount; p++) {
                  let newVenue = '';
                  for (const v of venues) {
                    if ((next[dayKey]?.[v]?.[p] || []).includes(cls)) {
                      newVenue = v;
                      break;
                    }
                  }
                  let oldVenue = '';
                  for (const v of venues) {
                    if ((prev[dayKey]?.[v]?.[p] || []).includes(cls)) {
                      oldVenue = v;
                      break;
                    }
                  }
                  if (newVenue !== oldVenue) {
                    const key = `${cls}_${p}`;
                    const existing = nextCells[key];
                    if (newVenue) {
                      nextCells[key] = existing
                        ? { ...existing, loc: newVenue }
                        : { act: '活動課節', loc: newVenue, teachers: [] };
                    } else if (existing && venues.includes(existing.loc)) {
                      nextCells[key] = { ...existing, loc: '課室' };
                    }
                  }
                }
              });
              nextBoard[dayKey] = { ...currentDay, cells: nextCells };
            }
            return nextBoard;
          });
        }
      }
      return next;
    });
  };

  const setActivityBoard = (
    updater:
      | Record<string, ActivityDayData>
      | ((prev: Record<string, ActivityDayData>) => Record<string, ActivityDayData>),
    markDirty = true
  ) => {
    if (markDirty && guardReadOnly()) return;
    setActivityBoardRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next !== prev && markDirty) {
        setHasUnsavedChanges(true);
        if (isTwoWaySynced && sysConfig) {
          const activeClasses = getClassesForConfig(sysConfig);
          const venues = getEffectiveVenues(sysConfig);
          const venueSet = new Set(venues);

          // Mirror teachers from 整合課表 -> 人手分配
          setStaffingStateRaw((prevStaff) => {
            let staffChanged = false;
            const nextSchedule = { ...prevStaff.schedule };
            Object.keys(next).forEach((dayKey) => {
              if (next[dayKey] === prev[dayKey]) return;
              const nextCells = next[dayKey]?.cells || {};
              const prevCells = prev[dayKey]?.cells || {};
              if (nextCells === prevCells) return;

              const oldSlots = prevStaff.schedule[dayKey] || [];
              const rebuiltSlots = activeClasses.flatMap((cls) =>
                Array.from({ length: sysConfig.periodsCount }, (_, i) => {
                  const p = i + 1;
                  const cell = nextCells[`${cls}_${p}`];
                  const oldSlot = oldSlots.find(
                    (s) => s.classId === cls && s.period === p
                  );
                  const teachers = cell ? [...(cell.teachers || [])] : [];
                  return {
                    classId: cls,
                    period: p,
                    teachers,
                    capacity: Math.max(
                      oldSlot?.capacity || prevStaff.defaultCapacity,
                      teachers.length
                    ),
                  };
                })
              );
              nextSchedule[dayKey] = rebuiltSlots;
              staffChanged = true;
            });
            return staffChanged
              ? { ...prevStaff, schedule: nextSchedule }
              : prevStaff;
          });

          // Mirror venues from 整合課表 -> 地點分配
          setVenueScheduleRaw((prevVenue) => {
            let venueChanged = false;
            const nextVenue: Record<string, any> = { ...prevVenue };
            Object.keys(next).forEach((dayKey) => {
              if (next[dayKey] === prev[dayKey]) return;
              const nextCells = next[dayKey]?.cells || {};
              const prevCells = prev[dayKey]?.cells || {};
              if (nextCells === prevCells) return;

              const dayObj: Record<string, Record<number, string[]>> = {};
              venues.forEach((v) => {
                dayObj[v] = {};
                for (let p = 1; p <= sysConfig.periodsCount; p++) {
                  dayObj[v][p] = [];
                }
              });

              activeClasses.forEach((cls) => {
                for (let p = 1; p <= sysConfig.periodsCount; p++) {
                  const loc = nextCells[`${cls}_${p}`]?.loc || '';
                  if (venueSet.has(loc)) {
                    dayObj[loc][p].push(cls);
                  }
                }
              });

              nextVenue[dayKey] = dayObj;
              venueChanged = true;
            });
            return venueChanged ? nextVenue : prevVenue;
          });
        }
      }
      return next;
    });
  };

  const setVenueOccupied = (
    updater:
      | Record<string, Record<string, Record<number, VenueOccupyInfo>>>
      | ((
          prev: Record<string, Record<string, Record<number, VenueOccupyInfo>>>
        ) => Record<string, Record<string, Record<number, VenueOccupyInfo>>>),
    markDirty = true
  ) => {
    if (markDirty && guardReadOnly()) return;
    setVenueOccupiedRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next !== prev && markDirty) {
        setHasUnsavedChanges(true);
      }
      return next;
    });
  };

  const syncRecordToCloud = async (record: SaveRecord) => {
    if (!isFirebaseReady || !db) return false;
    try {
      clearDeletedSaveId(record.id);
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'saves', record.id), record);
      return true;
    } catch (e) {
      console.warn('Cloud save write failed (kept locally):', e);
      return false;
    }
  };

  const removeRecordFromCloud = async (id: string) => {
    markSaveIdDeleted(id);
    if (!isFirebaseReady || !db) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'saves', id));
    } catch (e) {
      console.warn('Cloud save delete failed (removed locally):', e);
    }
  };

  const buildCurrentPayload = (): SavePayload => ({
    sysConfig: sysConfig!,
    activeDay,
    activeTab,
    staffing: staffingState,
    venueSchedule,
    venueOccupied,
    activityBoard,
    isTwoWaySynced,
  });

  const handleWizardComplete = (config: SysConfig) => {
    setSysConfig(config);
    setActiveDay('Day 1');
    setActiveTab('dashboard');
    setStaffingStateRaw(createDefaultStaffingState());
    setVenueScheduleRaw({});
    setVenueOccupiedRaw({});
    setActivityBoardRaw({});
    setIsTwoWaySynced(false);
    setActiveSaveId(null);
    setHasUnsavedChanges(false);
    setSaveLoadToken((t) => t + 1);
    setIsSystemStarted(true);
  };

  const handleLoadSave = (save: SaveRecord, identity?: UserIdentity) => {
    const payload = JSON.parse(JSON.stringify(save.data)) as SavePayload;
    setSysConfig(payload.sysConfig);
    setActiveDay(payload.activeDay || 'Day 1');
    setActiveTab(payload.activeTab === 'ai-design' || !payload.activeTab ? 'staff' : payload.activeTab);
    setStaffingStateRaw({
      ...createDefaultStaffingState(),
      ...(payload.staffing || {}),
    });
    setVenueScheduleRaw(payload.venueSchedule || {});
    setVenueOccupiedRaw(payload.venueOccupied || {});
    setActivityBoardRaw(payload.activityBoard || {});
    setIsTwoWaySynced(Boolean(payload.isTwoWaySynced));
    setActiveSaveId(save.id);
    if (identity) {
      setCurrentUser(identity);
    }
    setHasUnsavedChanges(false);
    setSaveLoadToken((t) => t + 1);
    setIsSystemStarted(true);
    showToast(
      `🔓 已載入存檔「${save.name}」${identity ? `（登入身分：${identity.short}）` : ''}`
    );
  };

  const handleCreateSave = async (
    name: string,
    pin: string,
    creator?: UserIdentity
  ) => {
    if (!sysConfig) return;
    const record = createSaveRecord(name, pin, buildCurrentPayload(), creator);
    if (creator) {
      setCurrentUser(creator);
    }
    setSaves((prev) => {
      const next = sortSavesByUpdatedAt([record, ...prev]);
      persistLocalSaves(next);
      return next;
    });
    setActiveSaveId(record.id);
    setHasUnsavedChanges(false);
    const cloudOk = await syncRecordToCloud(record);
    showToast(
      cloudOk
        ? `✅ 已建立加密存檔「${record.name}」（建立人：${creator?.short || '已核對'}｜本機 + 雲端）`
        : `✅ 已建立加密存檔「${record.name}」（建立人：${creator?.short || '已核對'}｜本機）`
    );
  };

  const handleOverwriteSave = async (target: SaveRecord) => {
    if (!sysConfig) return;
    if (target.id === activeSaveId && guardReadOnly()) return;
    const updated = updateSaveRecord(target, buildCurrentPayload(), {
      editorShort: currentUser?.short,
    });
    setSaves((prev) => {
      const next = sortSavesByUpdatedAt(
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      persistLocalSaves(next);
      return next;
    });
    setActiveSaveId(updated.id);
    setHasUnsavedChanges(false);
    const cloudOk = await syncRecordToCloud(updated);
    showToast(
      cloudOk
        ? `✅ 已儲存至「${updated.name}」（本機 + 雲端）`
        : `✅ 已儲存至「${updated.name}」（本機）`
    );
  };

  const handleQuickSave = () => {
    const current = saves.find((s) => s.id === activeSaveId);
    if (current) {
      if (guardReadOnly()) return;
      handleOverwriteSave(current);
    } else {
      setShowCreateSaveModal(true);
    }
  };

  const handleEditSaveMeta = async (
    target: SaveRecord,
    newName: string,
    newPin: string
  ) => {
    const updated = updateSaveRecord(target, target.data, {
      newName,
      newPin: newPin || undefined,
    });
    setSaves((prev) => {
      const next = sortSavesByUpdatedAt(
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      persistLocalSaves(next);
      return next;
    });
    await syncRecordToCloud(updated);
    showToast(`🔑 已更新存檔「${updated.name}」設定`);
  };

  const handleDeleteSave = async (target: SaveRecord) => {
    setSaves((prev) => {
      const next = prev.filter((s) => s.id !== target.id);
      persistLocalSaves(next);
      return next;
    });
    if (activeSaveId === target.id) {
      setActiveSaveId(null);
      setHasUnsavedChanges(true);
    }
    await removeRecordFromCloud(target.id);
    showToast(`🗑️ 已刪除存檔「${target.name}」`);
  };

  const handleReturnToStart = () => {
    if (
      hasUnsavedChanges &&
      !window.confirm('目前有未儲存的變更，確定要返回存檔選擇畫面嗎？')
    ) {
      return;
    }
    setIsSystemStarted(false);
  };

  const handleApplyClassSettings = ({
    selectedGrades,
    gradeClasses,
    renameMap,
  }: {
    selectedGrades: string[];
    gradeClasses: Record<string, string[]>;
    renameMap: Record<string, string>;
  }) => {
    if (!sysConfig) return;
    const nextConfig: SysConfig = {
      ...sysConfig,
      selectedGrades,
      gradeClasses,
    };
    const nextActiveClasses = getClassesForConfig(nextConfig);
    const activeSet = new Set(nextActiveClasses);

    setSysConfig(nextConfig);

    setStaffingState((prev) => {
      const nextSchedule: Record<string, any[]> = {};
      Object.keys(prev.schedule).forEach((dayKey) => {
        const oldSlots = prev.schedule[dayKey] || [];
        const slotMap = new Map<string, any>();
        oldSlots.forEach((slot: any) => {
          const mappedClassId = renameMap[slot.classId] || slot.classId;
          if (activeSet.has(mappedClassId)) {
            slotMap.set(`${mappedClassId}__${slot.period}`, {
              ...slot,
              classId: mappedClassId,
            });
          }
        });
        const rebuilt: any[] = [];
        nextActiveClasses.forEach((cls) => {
          for (let p = 1; p <= nextConfig.periodsCount; p++) {
            const existing = slotMap.get(`${cls}__${p}`);
            rebuilt.push(
              existing || {
                classId: cls,
                period: p,
                teachers: [],
                capacity: prev.defaultCapacity,
              }
            );
          }
        });
        nextSchedule[dayKey] = rebuilt;
      });

      const nextClassTeacherInfo: Record<string, any> = {
        ...prev.classTeacherInfo,
      };
      Object.entries(renameMap).forEach(([oldName, newName]) => {
        if (prev.classTeacherInfo[oldName]) {
          nextClassTeacherInfo[newName] = prev.classTeacherInfo[oldName];
        }
      });
      nextActiveClasses.forEach((cls) => {
        if (!nextClassTeacherInfo[cls]) {
          nextClassTeacherInfo[cls] = { head: '-', subjects: [] };
        }
      });

      return {
        ...prev,
        schedule: nextSchedule,
        classTeacherInfo: nextClassTeacherInfo,
      };
    });

    setVenueSchedule((prev: Record<string, any>) => {
      const nextVenue: Record<string, any> = {};
      Object.keys(prev).forEach((dayKey) => {
        nextVenue[dayKey] = {};
        Object.keys(prev[dayKey] || {}).forEach((venue) => {
          nextVenue[dayKey][venue] = {};
          Object.keys(prev[dayKey][venue] || {}).forEach((periodKey) => {
            const arr: string[] = prev[dayKey][venue][periodKey] || [];
            const mapped = arr
              .map((cls) => renameMap[cls] || cls)
              .filter((cls) => activeSet.has(cls));
            nextVenue[dayKey][venue][periodKey] = Array.from(new Set(mapped));
          });
        });
      });
      return nextVenue;
    });

    setActivityBoard((prev) => {
      const nextBoard: Record<string, ActivityDayData> = {};
      Object.entries(prev).forEach(([dayKey, dayObj]) => {
        const nextCells: Record<string, any> = {};
        Object.entries(dayObj.cells || {}).forEach(([cellKey, cellVal]) => {
          const splitIdx = cellKey.lastIndexOf('_');
          if (splitIdx === -1) return;
          const oldCls = cellKey.slice(0, splitIdx);
          const periodPart = cellKey.slice(splitIdx + 1);
          const mappedCls = renameMap[oldCls] || oldCls;
          if (activeSet.has(mappedCls)) {
            nextCells[`${mappedCls}_${periodPart}`] = cellVal;
          }
        });
        nextBoard[dayKey] = {
          ...dayObj,
          cells: nextCells,
        };
      });
      return nextBoard;
    });

    setSaveLoadToken((t) => t + 1);
    setShowClassSettingsModal(false);
    showToast('✅ 班別設定已更新（記得點擊「儲存變更」保存至存檔）');
  };

  const handleUpdateEventName = (eventName: string) => {
    if (guardReadOnly()) return;
    setSysConfig((prev) => (prev ? { ...prev, eventName } : prev));
    setHasUnsavedChanges(true);
  };

  const handleUpdateGradeRemark = (grade: string, remark: string) => {
    if (guardReadOnly()) return;
    setSysConfig((prev) =>
      prev
        ? {
            ...prev,
            gradeRemarks: {
              ...(prev.gradeRemarks || {}),
              [grade]: remark,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
  };

  const handleApplyVenueSettings = ({
    venues,
    renameMap,
  }: {
    venues: string[];
    renameMap: Record<string, string>;
  }) => {
    if (!sysConfig) return;
    setSysConfig({ ...sysConfig, venues });
    setHasUnsavedChanges(true);

    const venueSet = new Set(venues);

    setVenueSchedule((prev: Record<string, any>) => {
      const next: Record<string, any> = {};
      for (let d = 1; d <= sysConfig.daysCount; d++) {
        const dayKey = `Day ${d}`;
        const oldDay = prev[dayKey] || {};
        next[dayKey] = {};
        const migratedDay: Record<string, any> = {};
        Object.keys(oldDay).forEach((oldV) => {
          const targetV = renameMap[oldV] || oldV;
          if (venueSet.has(targetV)) {
            migratedDay[targetV] = oldDay[oldV];
          }
        });
        venues.forEach((v) => {
          if (migratedDay[v]) {
            next[dayKey][v] = migratedDay[v];
          } else {
            next[dayKey][v] = {};
            for (let p = 1; p <= sysConfig.periodsCount; p++) {
              next[dayKey][v][p] = [];
            }
          }
        });
      }
      return next;
    });

    setVenueOccupied((prev) => {
      const next: Record<string, Record<string, Record<number, VenueOccupyInfo>>> = {};
      Object.entries(prev).forEach(([dayKey, oldDay]) => {
        next[dayKey] = {};
        Object.entries(oldDay || {}).forEach(([oldV, periodsObj]) => {
          const targetV = renameMap[oldV] || oldV;
          if (venueSet.has(targetV)) {
            next[dayKey][targetV] = periodsObj;
          }
        });
      });
      return next;
    });

    if (Object.keys(renameMap).length > 0) {
      setActivityBoard((prev) => {
        const next: Record<string, ActivityDayData> = {};
        Object.entries(prev).forEach(([dayKey, dayObj]) => {
          const nextCells: Record<string, any> = {};
          Object.entries(dayObj.cells || {}).forEach(([k, cell]) => {
            nextCells[k] = {
              ...cell,
              loc: renameMap[cell.loc] || cell.loc,
            };
          });
          next[dayKey] = { ...dayObj, cells: nextCells };
        });
        return next;
      });
    }

    setShowVenueEditorModal(false);
    showToast('✅ 地點設定已更新（記得點擊「儲存變更」保存至存檔）');
  };

  const handlePullStaffingFromActivityBoard = () => {
    if (!sysConfig) return;
    if (
      !window.confirm(
        `確定要將「整合課表」中 ${activeDay} 的教師安排帶回「人手分配」頁嗎？`
      )
    ) {
      return;
    }
    const dayCells = activityBoard[activeDay]?.cells || {};
    const activeClasses = getClassesForConfig(sysConfig);

    setStaffingState((prev) => {
      const existingSlots = prev.schedule[activeDay] || [];
      const nextSlots = activeClasses.flatMap((cls) =>
        Array.from({ length: sysConfig.periodsCount }, (_, i) => {
          const p = i + 1;
          const cell = dayCells[`${cls}_${p}`];
          const oldSlot = existingSlots.find(
            (s) => s.classId === cls && s.period === p
          );
          const teachers =
            cell && cell.teachers && cell.teachers.length > 0
              ? [...cell.teachers]
              : oldSlot?.teachers || [];
          return {
            classId: cls,
            period: p,
            teachers,
            capacity: Math.max(
              oldSlot?.capacity || prev.defaultCapacity,
              teachers.length
            ),
          };
        })
      );
      return {
        ...prev,
        schedule: {
          ...prev.schedule,
          [activeDay]: nextSlots,
        },
      };
    });
    showToast(`✅ 已將整合課表 ${activeDay} 的人手帶回人手分配頁`);
  };

  if (!isSystemStarted || !sysConfig) {
    return (
      <SetupWizard
        onComplete={handleWizardComplete}
        saves={saves}
        onLoadSave={handleLoadSave}
        onDeleteSave={handleDeleteSave}
      />
    );
  }

  const activeSave = saves.find((s) => s.id === activeSaveId) || null;

  return (
    <div className="h-screen w-full bg-slate-50 font-sans text-slate-900 flex overflow-hidden print:h-auto print:overflow-visible print:block print:bg-white">
      <nav className={`${isSidebarOpen ? 'w-56' : 'w-0'} bg-white border-r flex-shrink-0 transition-all duration-300 ease-in-out overflow-hidden flex flex-col relative z-30 print:hidden`}>
        <div className="p-4 border-b flex items-center gap-2 bg-indigo-900 text-white h-16">
          <Brain className="flex-shrink-0" />
          <span className="font-bold truncate">活動日編排系統</span>
        </div>
        <div className="flex-1 overflow-y-auto py-4 space-y-1">
          <button onClick={() => setActiveTab('dashboard')} className={`w-full flex items-center gap-3 px-6 py-3 hover:bg-slate-50 text-slate-600 ${activeTab==='dashboard'?'bg-indigo-50 text-indigo-600 border-r-4 border-indigo-600':''}`}><Layout size={18} /><span className="text-sm font-bold">總覽儀表板</span></button>
          <button onClick={() => setActiveTab('staff')} className={`w-full flex items-center gap-3 px-6 py-3 hover:bg-slate-50 text-slate-600 ${activeTab==='staff'?'bg-indigo-50 text-indigo-600 border-r-4 border-indigo-600':''}`}><Users size={18} /><span className="text-sm font-bold">人手分配</span></button>
          <button onClick={() => setActiveTab('venue')} className={`w-full flex items-center gap-3 px-6 py-3 hover:bg-slate-50 text-slate-600 ${activeTab==='venue'?'bg-indigo-50 text-indigo-600 border-r-4 border-indigo-600':''}`}><MapPin size={18} /><span className="text-sm font-bold">地點分配</span></button>
          <button onClick={() => setActiveTab('activity-board')} className={`w-full flex items-center gap-3 px-6 py-3 hover:bg-slate-50 text-slate-600 ${activeTab==='activity-board'?'bg-indigo-50 text-indigo-600 border-r-4 border-indigo-600':''}`}><Grid size={18} /><span className="text-sm font-bold">整合課表</span></button>
        </div>
        <div className="p-3 border-t space-y-2">
          <button
            onClick={handleReturnToStart}
            className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowLeft size={14} /> 切換存檔 / 主頁
          </button>
          <div className="text-[10px] text-slate-400 text-center flex flex-col items-center gap-0.5">
            <span>V6.62 Final</span>
            <span className={`flex items-center gap-1 ${user ? 'text-green-500' : 'text-slate-300'}`}><Cloud size={10} /> {user ? 'Online' : 'Offline'}</span>
          </div>
        </div>
      </nav>
      <div className="flex-1 flex flex-col min-w-0 h-full relative print:h-auto print:overflow-visible">
        <header className="bg-white h-16 border-b px-4 flex items-center justify-between shadow-sm z-20 flex-shrink-0 gap-3 print:hidden">
           <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600"><Menu size={20} /></button>
            <h1 className="text-lg font-bold text-slate-800 truncate">{activeTab === 'dashboard' ? '總覽儀表板' : activeTab === 'staff' ? '智能人手編配系統' : activeTab === 'venue' ? '地點分配' : '整合課表'}</h1>
            <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${activeSave ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              <Lock size={12} />
              <span className="max-w-[160px] truncate">{activeSave ? activeSave.name : '未存檔設定'}</span>
              {hasUnsavedChanges && (
                <span className="w-2 h-2 rounded-full bg-amber-500" title="有未儲存變更" />
              )}
            </div>
           </div>
           <div className="flex items-center gap-2 flex-shrink-0">
             {/* Google Drive Style Live Collaborator Avatars */}
             {activeSaveId && activeCollaborators.length > 0 && (
               <div
                 className="hidden md:flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-full"
                 title={`目前有 ${activeCollaborators.length} 位同事開啟此存檔`}
               >
                 <div className="flex -space-x-2">
                   {activeCollaborators.slice(0, 5).map((c) => {
                     const isHolder = editLock?.holderSessionId === c.sessionId;
                     const isMe = c.sessionId === sessionId;
                     return (
                       <div
                         key={c.sessionId}
                         title={`${c.userFullName || c.userShort}${isMe ? '（你）' : ''} • ${TAB_LABELS[c.activeTab] || c.activeTab} • ${isHolder ? '正在編輯' : '唯讀檢視中'}`}
                         className={`relative w-7 h-7 rounded-full ${c.color || 'bg-indigo-600'} text-white text-xs font-black flex items-center justify-center ring-2 ${
                           isHolder ? 'ring-amber-400' : 'ring-white'
                         } shadow-sm cursor-default`}
                       >
                         {c.userShort.slice(0, 2)}
                         <span
                           className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                             isHolder ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500'
                           }`}
                         />
                       </div>
                     );
                   })}
                   {activeCollaborators.length > 5 && (
                     <div className="w-7 h-7 rounded-full bg-slate-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                       +{activeCollaborators.length - 5}
                     </div>
                   )}
                 </div>
                 <span className="text-[11px] font-bold text-slate-600 pl-1">
                   {activeCollaborators.length} 人在線
                 </span>
               </div>
             )}
             <button
               onClick={handleQuickSave}
               disabled={Boolean(activeSave && isReadOnly)}
               title={activeSave && isReadOnly ? '唯讀模式中，請先按上方「接手編輯」' : undefined}
               className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors ${
                 activeSave && isReadOnly
                   ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                   : hasUnsavedChanges || !activeSave
                   ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                   : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
               }`}
             >
               {hasUnsavedChanges || !activeSave ? <Save size={14} /> : <Check size={14} />}
               <span>{activeSave ? (hasUnsavedChanges ? '儲存變更' : '已儲存') : '儲存存檔'}</span>
             </button>
             <button
               onClick={() => setShowSaveManager(true)}
               className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5"
             >
               <FolderOpen size={14} />
               <span>存檔管理</span>
             </button>
             <div className="bg-slate-100 p-1 rounded-lg flex items-center"><span className="text-xs font-bold text-slate-400 px-2 uppercase hidden md:inline">Global Day:</span><select value={activeDay} onChange={(e) => setActiveDay(e.target.value)} className="bg-transparent text-sm font-bold text-indigo-700 outline-none">{Array.from({length: sysConfig.daysCount}, (_, i) => `Day ${i+1}`).map((d: any) => <option key={d} value={d}>{d}</option>)}</select></div>
             <div
               className="w-8 h-8 bg-indigo-900 rounded-full flex items-center justify-center text-white text-xs font-bold"
               title={currentUser ? `目前使用者：${currentUser.fullName}（${currentUser.short}）` : '尚未驗證簡稱'}
             >
               {currentUser?.short?.slice(0, 2) || '我'}
             </div>
           </div>
        </header>
        {isReadOnly && editLock && (
          <div className="bg-amber-50 border-b border-amber-300 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 print:hidden">
            <div className="flex items-center gap-2 font-bold">
              <Lock size={15} className="text-amber-600 flex-shrink-0" />
              {isMyRequestPending ? (
                <span>
                  ⏳ 已向「{editLock.holderShort}」發送接手編輯請求，等待對方同意中（剩餘{' '}
                  <span className="text-red-600 font-black">{requestCountdownSec}</span> 秒，逾時自動接手）...
                </span>
              ) : (
                <span>
                  唯讀預覽模式：目前由「{editLock.holderShort}
                  {editLock.holderFullName && editLock.holderFullName !== editLock.holderShort
                    ? `（${editLock.holderFullName}）`
                    : ''}
                  」持有編輯權。你可自由瀏覽及列印，如需修改請請求對方交出編輯權。
                </span>
              )}
            </div>
            {isMyRequestPending ? (
              <button
                type="button"
                onClick={handleCancelTakeOverRequest}
                className="px-3 py-1 bg-white border border-amber-400 hover:bg-amber-100 text-amber-900 rounded-lg text-xs font-bold shadow-sm"
              >
                取消請求
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestTakeOver}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
              >
                <Unlock size={13} />
                請求接手編輯
              </button>
            )}
          </div>
        )}
        <div className="flex-1 overflow-hidden relative bg-slate-50 print:overflow-visible print:h-auto print:block print:bg-white">
          {activeTab === 'dashboard' && (
            <DashboardView
              config={sysConfig}
              onUpdateEventName={handleUpdateEventName}
              onUpdateGradeRemark={handleUpdateGradeRemark}
              staffingState={staffingState}
              venueSchedule={venueSchedule}
              venueOccupied={venueOccupied}
              activityBoard={activityBoard}
            />
          )}
          {activeTab === 'staff' && (
            <StaffingSystem
              config={sysConfig}
              activeDay={activeDay}
              setActiveDay={setActiveDay}
              staffingState={staffingState}
              setStaffingState={setStaffingState}
              activityBoard={activityBoard}
              saveLoadToken={saveLoadToken}
              onOpenClassSettings={() => setShowClassSettingsModal(true)}
              onPullFromActivityBoard={handlePullStaffingFromActivityBoard}
              hasActivityBoardTeachers={Object.values(
                activityBoard[activeDay]?.cells || {}
              ).some((c) => (c?.teachers?.length || 0) > 0)}
              onNotify={showToast}
            />
          )}
          {activeTab === 'venue' && (
            <VenueAllocationSystem
              config={sysConfig}
              activeDay={activeDay}
              schedule={venueSchedule}
              setSchedule={setVenueSchedule}
              venueOccupied={venueOccupied}
              setVenueOccupied={setVenueOccupied}
              onOpenVenueEditor={() => setShowVenueEditorModal(true)}
            />
          )}
          {activeTab === 'activity-board' && (
            <ActivityDaySystem
              config={sysConfig}
              activeDay={activeDay}
              setActiveDay={setActiveDay}
              staffingState={staffingState}
              setStaffingState={setStaffingState}
              venueSchedule={venueSchedule}
              activityBoard={activityBoard}
              setActivityBoard={setActivityBoard}
              isTwoWaySynced={isTwoWaySynced}
              saveLoadToken={saveLoadToken}
              onEnableTwoWaySync={() => {
                setIsTwoWaySynced(true);
                showToast('🔄 已同步全期人手／地點，並啟用雙向自動同步！');
              }}
            />
          )}
        </div>
      </div>

      {showSaveManager && (
        <SaveManagerModal
          saves={saves}
          activeSaveId={activeSaveId}
          teacherList={staffingState.teacherList}
          teacherDetails={staffingState.teacherDetails}
          currentUserShort={currentUser?.short || ''}
          isReadOnly={isReadOnly}
          onSaveToActive={handleQuickSave}
          onCreateSave={handleCreateSave}
          onLoadSave={handleLoadSave}
          onOverwriteSave={handleOverwriteSave}
          onEditSaveMeta={handleEditSaveMeta}
          onDeleteSave={handleDeleteSave}
          onClose={() => setShowSaveManager(false)}
        />
      )}

      {showCreateSaveModal && (
        <SaveFormModal
          mode="create"
          initialCreatorShort={currentUser?.short || ''}
          teacherList={staffingState.teacherList}
          teacherDetails={staffingState.teacherDetails}
          onSubmit={(name, pin, creator) => {
            handleCreateSave(name, pin, creator);
            setShowCreateSaveModal(false);
          }}
          onClose={() => setShowCreateSaveModal(false)}
        />
      )}

      {showClassSettingsModal && (
        <ClassSettingsModal
          config={sysConfig}
          onApply={handleApplyClassSettings}
          onClose={() => setShowClassSettingsModal(false)}
        />
      )}

      {showVenueEditorModal && (
        <VenueEditorModal
          venues={getEffectiveVenues(sysConfig)}
          onApply={handleApplyVenueSettings}
          onClose={() => setShowVenueEditorModal(false)}
        />
      )}

      {incomingTakeoverRequest && (
        <div className="fixed inset-0 bg-slate-900/60 z-[78] flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border-2 border-amber-400">
            <div className="p-4 bg-amber-500 text-white flex items-center justify-between">
              <h3 className="font-black text-base flex items-center gap-2">
                <AlertTriangle size={18} />
                同事請求接手編輯權
              </h3>
              <span className="text-xs font-mono font-black bg-amber-700/60 px-2.5 py-0.5 rounded-full">
                {requestCountdownSec}s
              </span>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm font-bold text-slate-800 leading-relaxed">
                「<span className="text-indigo-700">{incomingTakeoverRequest.requesterShort}</span>
                {incomingTakeoverRequest.requesterFullName &&
                incomingTakeoverRequest.requesterFullName !==
                  incomingTakeoverRequest.requesterShort
                  ? `（${incomingTakeoverRequest.requesterFullName}）`
                  : ''}
                」正在請求接手此存檔的編輯權。
              </p>
              {hasUnsavedChanges ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 font-bold">
                  你目前有尚未儲存的修改，建議點擊「儲存並交出編輯權」，系統會先為你存檔再交給對方，確保進度不遺失。
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  若未在 {requestCountdownSec} 秒內回應（例如已離開座位），系統將自動轉移編輯權。
                </p>
              )}
            </div>
            <div className="p-4 border-t bg-slate-50 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={isRespondingRequest}
                onClick={handleRejectTakeOverRequest}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-red-50 hover:text-red-600 hover:border-red-300 text-slate-700 rounded-lg text-xs font-bold"
              >
                拒絕請求
              </button>
              {hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={isRespondingRequest}
                  onClick={() => handleApproveTakeOverRequest(false)}
                  className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold"
                >
                  不儲存直接交出
                </button>
              )}
              <button
                type="button"
                disabled={isRespondingRequest}
                onClick={() => handleApproveTakeOverRequest(hasUnsavedChanges)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Save size={14} />
                {isRespondingRequest
                  ? '處理中...'
                  : hasUnsavedChanges
                  ? '儲存並交出編輯權'
                  : '同意並交出編輯權'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-[80] bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

const App = () => {
  return (
    <ErrorBoundary>
       <AppContent />
    </ErrorBoundary>
  );
};

export default App;