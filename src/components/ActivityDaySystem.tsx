import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  Check,
  Download,
  Printer,
  Trash2,
  RefreshCw,
  Users,
  UserPlus,
  UserX,
  Wand2,
  Sliders,
  Grid,
  X,
  Search,
  MapPin,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  SysConfig,
  StaffingState,
  ActivityCell,
  ActivityDayData,
  DayDutySchedule,
  STAFFING_LEVELS,
  DUTY_SLOTS,
  getClassesForConfig,
  getEffectiveVenues,
  getWeekdayFromDate,
  createDefaultDutySchedule,
  getTeacherShortName,
  resolveDutyEntryToTeacher,
} from '../saveManager';
import { RecessDutyModal } from './RecessDutyModal';

interface ActivityDaySystemProps {
  config: SysConfig;
  activeDay: string;
  setActiveDay: (day: string) => void;
  staffingState: StaffingState;
  setStaffingState: (
    updater: (prev: StaffingState) => StaffingState,
    markDirty?: boolean
  ) => void;
  venueSchedule: Record<string, any>;
  activityBoard: Record<string, ActivityDayData>;
  setActivityBoard: (
    updater:
      | Record<string, ActivityDayData>
      | ((prev: Record<string, ActivityDayData>) => Record<string, ActivityDayData>),
    markDirty?: boolean
  ) => void;
}

const EXTRA_LOCATIONS = [
  '籃球場',
  '課室',
  '校外',
  '電腦室',
  '音樂室',
  '圖書館',
];

const WEEKDAY_NAMES: Record<number, string> = {
  1: '星期一',
  2: '星期二',
  3: '星期三',
  4: '星期四',
  5: '星期五',
};

function computeDayDate(startDate: string, activeDay: string): string {
  try {
    const match = activeDay.match(/\d+/);
    const dayNum = match ? parseInt(match[0], 10) : 1;
    const d = new Date(startDate);
    if (isNaN(d.getTime())) return startDate;
    d.setDate(d.getDate() + (dayNum - 1));
    return d.toISOString().split('T')[0];
  } catch {
    return startDate;
  }
}

function getSubjectBadgeColor(subject: string): string {
  if (subject.includes('中')) return 'bg-red-600 text-white';
  if (subject.includes('英')) return 'bg-blue-600 text-white';
  if (subject.includes('數')) return 'bg-emerald-600 text-white';
  if (subject.includes('常') || subject.includes('科'))
    return 'bg-orange-500 text-white';
  return 'bg-slate-500 text-white';
}

export const ActivityDaySystem: React.FC<ActivityDaySystemProps> = ({
  config,
  activeDay,
  setActiveDay,
  staffingState,
  setStaffingState,
  venueSchedule,
  activityBoard,
  setActivityBoard,
}) => {
  const availableLocations = useMemo(() => {
    const customVenues = getEffectiveVenues(config);
    return Array.from(new Set([...customVenues, ...EXTRA_LOCATIONS]));
  }, [config]);

  const dayData: ActivityDayData = useMemo(() => {
    const existing = activityBoard[activeDay];
    if (existing) return existing;
    return {
      eventName: config.eventName || '全方位學習日',
      eventDate: computeDayDate(config.startDate, activeDay),
      recessBeforePeriods: [3, 5],
      cells: {},
    };
  }, [activityBoard, activeDay, config.startDate, config.eventName]);

  const effectiveDuty: DayDutySchedule = useMemo(() => {
    if (dayData.dutySchedule) return dayData.dutySchedule;
    const wd = getWeekdayFromDate(dayData.eventDate);
    return createDefaultDutySchedule(wd, 5);
  }, [dayData.dutySchedule, dayData.eventDate]);

  const displayEventTitle =
    (config.eventName && config.eventName.trim()) ||
    dayData.eventName ||
    '活動日課表';

  const updateDayData = (
    updater: (prev: ActivityDayData) => ActivityDayData
  ) => {
    setActivityBoard((prev) => {
      const current = prev[activeDay] || {
        eventName: config.eventName || '全方位學習日',
        eventDate: computeDayDate(config.startDate, activeDay),
        recessBeforePeriods: [3, 5],
        cells: {},
      };
      return {
        ...prev,
        [activeDay]: updater(current),
      };
    });
  };

  // Workbench states
  const [showWorkbench, setShowWorkbench] = useState(true);
  const [targetClasses, setTargetClasses] = useState<string[]>([]);
  const [startP, setStartP] = useState<number>(1);
  const [endP, setEndP] = useState<number>(config.periodsCount);
  const [inputActivity, setInputActivity] = useState('');
  const [inputLoc, setInputLoc] = useState(() => getEffectiveVenues(config)[0] || '禮堂');
  const [preSelectedTeachers, setPreSelectedTeachers] = useState<string[]>([]);
  const [autoStrategy, setAutoStrategy] = useState<
    'master' | 'orig' | 'chi' | 'eng' | 'math' | 'gs'
  >('master');
  const [autoCount, setAutoCount] = useState<number>(1);
  const [unavailSearch, setUnavailSearch] = useState('');

  // Modals
  const [showPreAssignModal, setShowPreAssignModal] = useState(false);
  const [showDutyModal, setShowDutyModal] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    cls: string;
    period: number;
  } | null>(null);
  const [editAct, setEditAct] = useState('');
  const [editLoc, setEditLoc] = useState('禮堂');
  const [editTeachers, setEditTeachers] = useState<string[]>([]);
  const [modalSearch, setModalSearch] = useState('');

  const allActiveClasses = useMemo(() => getClassesForConfig(config), [config]);

  // Build quick teacher -> classHead & subjects lookup from staffingState.classTeacherInfo
  const teacherLookup = useMemo(() => {
    const map: Record<
      string,
      {
        masterOf: string | null;
        teachingMap: Record<string, string[]>;
        allSubjects: string[];
      }
    > = {};

    staffingState.teacherList.forEach((t) => {
      map[t] = { masterOf: null, teachingMap: {}, allSubjects: [] };
    });

    Object.entries(staffingState.classTeacherInfo || {}).forEach(
      ([cls, info]) => {
        if (info.head && info.head !== '-') {
          if (!map[info.head]) {
            map[info.head] = { masterOf: null, teachingMap: {}, allSubjects: [] };
          }
          map[info.head].masterOf = cls;
        }
        (info.subjects || []).forEach((s) => {
          if (!map[s.teacher]) {
            map[s.teacher] = {
              masterOf: null,
              teachingMap: {},
              allSubjects: [],
            };
          }
          if (!map[s.teacher].teachingMap[cls]) {
            map[s.teacher].teachingMap[cls] = [];
          }
          if (!map[s.teacher].teachingMap[cls].includes(s.subject)) {
            map[s.teacher].teachingMap[cls].push(s.subject);
          }
          if (!map[s.teacher].allSubjects.includes(s.subject)) {
            map[s.teacher].allSubjects.push(s.subject);
          }
        });
      }
    );

    return map;
  }, [staffingState.teacherList, staffingState.classTeacherInfo]);

  // Daily lesson counts (combining chessboard and staffing schedule so overload detection works even before syncing)
  const dailyLessonCounts = useMemo(() => {
    const boardCounts: Record<string, number> = {};
    Object.values(dayData.cells).forEach((cell) => {
      (cell.teachers || []).forEach((t) => {
        boardCounts[t] = (boardCounts[t] || 0) + 1;
      });
    });
    const staffCounts: Record<string, number> = {};
    (staffingState.schedule[activeDay] || []).forEach((slot) => {
      (slot.teachers || []).forEach((t) => {
        staffCounts[t] = (staffCounts[t] || 0) + 1;
      });
    });
    const combined: Record<string, number> = {};
    const allKeys = new Set([
      ...staffingState.teacherList,
      ...Object.keys(boardCounts),
      ...Object.keys(staffCounts),
    ]);
    allKeys.forEach((t) => {
      combined[t] = Math.max(boardCounts[t] || 0, staffCounts[t] || 0);
    });
    return combined;
  }, [dayData.cells, staffingState.schedule, staffingState.teacherList, activeDay]);

  const dutyAlertCount = useMemo(() => {
    const excludedSet = new Set(staffingState.excludedTeachers);
    let count = 0;
    DUTY_SLOTS.forEach((slotMeta) => {
      const slotPosts = effectiveDuty.slots[slotMeta.key] || {};
      slotMeta.posts.forEach((post) => {
        (slotPosts[post] || []).forEach((entry) => {
          const resolved = resolveDutyEntryToTeacher(
            entry,
            staffingState.teacherList,
            staffingState.teacherDetails
          );
          if (!resolved.fullName) return;
          const lessons = dailyLessonCounts[resolved.fullName] || 0;
          if (
            excludedSet.has(resolved.fullName) ||
            lessons >= effectiveDuty.overloadThreshold
          ) {
            count++;
          }
        });
      });
    });
    return count;
  }, [
    effectiveDuty,
    staffingState.excludedTeachers,
    staffingState.teacherList,
    staffingState.teacherDetails,
    dailyLessonCounts,
  ]);

  // Workload statistics for activeDay
  const { teacherWorkload, totalAssignedSlots, avgWorkload } = useMemo(() => {
    const wl: Record<string, number> = {};
    let total = 0;
    Object.values(dayData.cells).forEach((cell) => {
      (cell.teachers || []).forEach((t) => {
        wl[t] = (wl[t] || 0) + 1;
        total++;
      });
    });
    const availCount = Math.max(
      1,
      staffingState.teacherList.length - staffingState.excludedTeachers.length
    );
    const avg =
      staffingState.teacherList.length > 0
        ? Number((total / availCount).toFixed(1))
        : 0;
    return { teacherWorkload: wl, totalAssignedSlots: total, avgWorkload: avg };
  }, [
    dayData.cells,
    staffingState.teacherList.length,
    staffingState.excludedTeachers.length,
  ]);

  const toggleTargetClass = (cls: string) => {
    setTargetClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const toggleTargetGrade = (grade: string) => {
    const gradeClasses = getClassesForConfig(config, grade);
    const allSelected = gradeClasses.every((c) => targetClasses.includes(c));
    if (allSelected) {
      setTargetClasses((prev) => prev.filter((c) => !gradeClasses.includes(c)));
    } else {
      setTargetClasses((prev) =>
        Array.from(new Set([...prev, ...gradeClasses]))
      );
    }
  };

  const toggleAllTargets = () => {
    if (targetClasses.length === allActiveClasses.length) {
      setTargetClasses([]);
    } else {
      setTargetClasses([...allActiveClasses]);
    }
  };

  const toggleRecessPeriod = (p: number) => {
    updateDayData((prev) => {
      const exists = prev.recessBeforePeriods.includes(p);
      return {
        ...prev,
        recessBeforePeriods: exists
          ? prev.recessBeforePeriods.filter((x) => x !== p)
          : [...prev.recessBeforePeriods, p].sort((a, b) => a - b),
      };
    });
  };

  // Sync directly from StaffingSystem & VenueAllocationSystem for activeDay
  const handleSyncFromStaffingAndVenue = () => {
    const staffSlots = staffingState.schedule[activeDay] || [];
    const dayVenues = venueSchedule[activeDay] || {};

    const hasExisting = Object.keys(dayData.cells).length > 0;
    if (
      hasExisting &&
      !window.confirm(
        `確定要從「人手分配」及「地點分配」同步 ${activeDay} 的教師與場地資料？\n（已填寫的活動名稱會保留，教師與場地會更新為最新分配）`
      )
    ) {
      return;
    }

    updateDayData((prev) => {
      const nextCells: Record<string, ActivityCell> = { ...prev.cells };

      allActiveClasses.forEach((cls) => {
        for (let p = 1; p <= config.periodsCount; p++) {
          const key = `${cls}_${p}`;
          const staffSlot = staffSlots.find(
            (s) => s.classId === cls && s.period === p
          );
          const teachersFromStaff = staffSlot?.teachers || [];

          let venueFound = '';
          for (const venueName of Object.keys(dayVenues)) {
            const clsList: string[] = dayVenues[venueName]?.[p] || [];
            if (clsList.includes(cls)) {
              venueFound = venueName;
              break;
            }
          }

          if (teachersFromStaff.length > 0 || venueFound) {
            const existingCell = nextCells[key];
            nextCells[key] = {
              act: existingCell?.act || '活動課節',
              loc: venueFound || existingCell?.loc || '課室',
              teachers:
                teachersFromStaff.length > 0
                  ? [...teachersFromStaff]
                  : existingCell?.teachers || [],
            };
          }
        }
      });

      return { ...prev, cells: nextCells };
    });
  };

  // 3.1 Apply Activity Context
  const handleApplyActivity = () => {
    if (targetClasses.length === 0) {
      alert('請先選擇參與班別');
      return;
    }
    if (!inputActivity.trim()) {
      alert('請輸入活動內容');
      return;
    }
    const minP = Math.min(startP, endP);
    const maxP = Math.max(startP, endP);

    updateDayData((prev) => {
      const nextCells = { ...prev.cells };
      targetClasses.forEach((cls) => {
        for (let p = minP; p <= maxP; p++) {
          const key = `${cls}_${p}`;
          const prevCell = nextCells[key];
          nextCells[key] = {
            act: inputActivity.trim(),
            loc: inputLoc,
            teachers:
              preSelectedTeachers.length > 0
                ? [...preSelectedTeachers]
                : prevCell?.teachers || [],
          };
        }
      });
      return { ...prev, cells: nextCells };
    });

    setPreSelectedTeachers([]);
  };

  // 3.2 Smart Assign (Collision-free)
  const handleSmartAssign = () => {
    if (targetClasses.length === 0) {
      alert('請先選擇參與班別');
      return;
    }
    if (staffingState.teacherList.length === 0) {
      alert('尚未匯入教師名單，請先於「人手分配」頁面匯入總表。');
      return;
    }

    const minP = Math.min(startP, endP);
    const maxP = Math.max(startP, endP);
    const excludedSet = new Set(staffingState.excludedTeachers);

    updateDayData((prev) => {
      const nextCells: Record<string, ActivityCell> = JSON.parse(
        JSON.stringify(prev.cells)
      );

      // Track live workload
      const liveLoad: Record<string, number> = {};
      Object.values(nextCells).forEach((cell) => {
        (cell.teachers || []).forEach((t) => {
          liveLoad[t] = (liveLoad[t] || 0) + 1;
        });
      });

      targetClasses.forEach((cls) => {
        let candidates = staffingState.teacherList.filter(
          (t) => !excludedSet.has(t)
        );

        if (autoStrategy === 'master') {
          candidates = candidates.filter((t) => {
            const info = teacherLookup[t];
            return info?.masterOf === cls || Boolean(info?.teachingMap[cls]);
          });
          candidates.sort((a, b) => {
            const aMaster = teacherLookup[a]?.masterOf === cls ? 1 : 0;
            const bMaster = teacherLookup[b]?.masterOf === cls ? 1 : 0;
            if (aMaster !== bMaster) return bMaster - aMaster;
            return (liveLoad[a] || 0) - (liveLoad[b] || 0);
          });
        } else if (autoStrategy === 'orig') {
          candidates = candidates.filter((t) =>
            Boolean(teacherLookup[t]?.teachingMap[cls])
          );
          candidates.sort((a, b) => (liveLoad[a] || 0) - (liveLoad[b] || 0));
        } else {
          const keywordMap: Record<string, string[]> = {
            chi: ['中'],
            eng: ['英'],
            math: ['數'],
            gs: ['常', '科'],
          };
          const keys = keywordMap[autoStrategy] || [];
          candidates = candidates.filter((t) => {
            const allSubj = (teacherLookup[t]?.allSubjects || []).join('');
            return keys.some((k) => allSubj.includes(k));
          });
          candidates.sort((a, b) => (liveLoad[a] || 0) - (liveLoad[b] || 0));
        }

        for (let p = minP; p <= maxP; p++) {
          const key = `${cls}_${p}`;
          if (!nextCells[key]) {
            nextCells[key] = {
              act: inputActivity.trim() || '活動課節',
              loc: inputLoc,
              teachers: [],
            };
          }

          const assigned: string[] = [];
          for (const cand of candidates) {
            if (assigned.length >= autoCount) break;
            const isBusy = Object.entries(nextCells).some(([k, cell]) => {
              const [cChk, pChk] = k.split('_');
              return (
                parseInt(pChk, 10) === p &&
                cChk !== cls &&
                (cell.teachers || []).includes(cand)
              );
            });
            if (!isBusy) {
              assigned.push(cand);
              liveLoad[cand] = (liveLoad[cand] || 0) + 1;
            }
          }
          if (assigned.length > 0) {
            nextCells[key].teachers = assigned;
          }
        }
      });

      return { ...prev, cells: nextCells };
    });
  };

  const handleOpenCellModal = (cls: string, period: number) => {
    const existing = dayData.cells[`${cls}_${period}`];
    setEditingCell({ cls, period });
    setEditAct(existing?.act || '');
    setEditLoc(existing?.loc || '禮堂');
    setEditTeachers(existing?.teachers ? [...existing.teachers] : []);
    setModalSearch('');
  };

  const handleSaveCellModal = () => {
    if (!editingCell) return;
    const key = `${editingCell.cls}_${editingCell.period}`;
    updateDayData((prev) => {
      const nextCells = { ...prev.cells };
      if (!editAct.trim() && editTeachers.length === 0) {
        delete nextCells[key];
      } else {
        nextCells[key] = {
          act: editAct.trim() || '活動課節',
          loc: editLoc,
          teachers: [...editTeachers],
        };
      }
      return { ...prev, cells: nextCells };
    });
    setEditingCell(null);
  };

  const handleClearDay = () => {
    if (!window.confirm(`確定要清空 ${activeDay} 的棋盤式課表嗎？`)) return;
    updateDayData((prev) => ({ ...prev, cells: {} }));
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const enabledGrades = STAFFING_LEVELS.filter((g) =>
      config.selectedGrades.includes(g)
    );

    enabledGrades.forEach((grade) => {
      const classes = getClassesForConfig(config, grade);
      if (classes.length === 0) return;

      const rows: string[][] = [];
      rows.push(['香海正覺蓮社佛教正覺蓮社學校']);
      rows.push([
        `${displayEventTitle} - ${grade} (${activeDay} ${dayData.eventDate})`,
      ]);
      rows.push(['節次', ...classes]);

      for (let p = 1; p <= config.periodsCount; p++) {
        if (dayData.recessBeforePeriods.includes(p)) {
          rows.push(['小息', ...classes.map(() => 'RECESS')]);
        }
        const row = [`第 ${p} 節`];
        classes.forEach((cls) => {
          const cell = dayData.cells[`${cls}_${p}`];
          if (cell) {
            const shortTeachers = cell.teachers.map((t) =>
              getTeacherShortName(t, staffingState.teacherDetails)
            );
            const parts = [
              cell.loc ? `[${cell.loc}]` : '',
              cell.act || '',
              shortTeachers.length > 0 ? shortTeachers.join('、') : '',
            ].filter(Boolean);
            row.push(parts.join('\n'));
          } else {
            row.push('');
          }
        });
        rows.push(row);
      }

      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, grade);
    });

    // Also export separate Duty Table sheet
    const dutyRows: string[][] = [
      ['香海正覺蓮社佛教正覺蓮社學校'],
      [`${displayEventTitle} - 小息及午膳當值表 (${activeDay} ${dayData.eventDate} ${WEEKDAY_NAMES[effectiveDuty.weekday] || ''})`],
      ['時段', '時間', '崗位', '當值教師'],
    ];
    DUTY_SLOTS.forEach((slotMeta) => {
      slotMeta.posts.forEach((post) => {
        const entries = effectiveDuty.slots[slotMeta.key]?.[post] || [];
        const formatted = entries
          .map((e) => {
            const r = resolveDutyEntryToTeacher(
              e,
              staffingState.teacherList,
              staffingState.teacherDetails
            );
            return `${r.prefix}${r.shortName}`;
          })
          .join('、');
        dutyRows.push([slotMeta.label, slotMeta.time, post, formatted]);
      });
    });
    const wsDuty = XLSX.utils.aoa_to_sheet(dutyRows);
    XLSX.utils.book_append_sheet(wb, wsDuty, '小息當值表');

    XLSX.writeFile(
      wb,
      `${displayEventTitle || '活動課表'}_${activeDay}.xlsx`
    );
  };

  const toggleExcludedTeacher = (t: string) => {
    setStaffingState((prev) => ({
      ...prev,
      excludedTeachers: prev.excludedTeachers.includes(t)
        ? prev.excludedTeachers.filter((x) => x !== t)
        : [...prev.excludedTeachers, t],
    }));
  };

  // Busy teachers for the currently edited single cell
  const busyTeachersInEditingPeriod = useMemo(() => {
    const busy = new Set<string>();
    if (!editingCell) return busy;
    Object.entries(dayData.cells).forEach(([k, cell]) => {
      const [c, pStr] = k.split('_');
      if (parseInt(pStr, 10) === editingCell.period && c !== editingCell.cls) {
        (cell.teachers || []).forEach((t) => busy.add(t));
      }
    });
    return busy;
  }, [editingCell, dayData.cells]);

  const renderTeacherBadges = (
    mode: 'main' | 'pre',
    searchTerm: string,
    selectedList: string[],
    onToggle: (t: string) => void
  ) => {
    const ctxClasses =
      mode === 'main' && editingCell ? [editingCell.cls] : targetClasses;
    const filtered = staffingState.teacherList.filter((t) =>
      t.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (filtered.length === 0) {
      return (
        <div className="text-xs text-slate-400 italic py-8 w-full text-center">
          找不到符合的教師（請先於「人手分配」匯入教師總表）
        </div>
      );
    }

    return filtered.map((t) => {
      const info = teacherLookup[t];
      const isExcluded = staffingState.excludedTeachers.includes(t);
      const isBusy = mode === 'main' && busyTeachersInEditingPeriod.has(t);
      const isDisabled = isExcluded || isBusy;
      const isSelected = selectedList.includes(t);

      const isMaster = Boolean(info?.masterOf && ctxClasses.includes(info.masterOf));
      const subjectSet = new Set<string>();
      ctxClasses.forEach((cls) => {
        (info?.teachingMap[cls] || []).forEach((s) => subjectSet.add(s));
      });
      const isReco = (isMaster || subjectSet.size > 0) && !isDisabled;
      const load = teacherWorkload[t] || 0;

      return (
        <button
          key={t}
          type="button"
          disabled={isDisabled}
          onClick={() => onToggle(t)}
          className={`text-left p-2 rounded-lg border transition-all min-w-[148px] flex flex-col gap-1 ${
            isDisabled
              ? 'bg-red-50/50 border-slate-200 opacity-50 cursor-not-allowed'
              : isSelected
              ? 'bg-indigo-50 border-2 border-indigo-600 shadow-sm'
              : isReco
              ? 'bg-white border-l-4 border-l-emerald-500 border-slate-200 hover:border-indigo-400'
              : 'bg-white border-slate-200 hover:border-indigo-400'
          }`}
        >
          <div className="flex items-center justify-between w-full gap-1">
            <span className="font-bold text-xs text-slate-800 flex items-center gap-1">
              {isMaster && (
                <span className="bg-amber-400 text-slate-900 px-1 rounded text-[10px] font-black">
                  ★{info?.masterOf}
                </span>
              )}
              {t}
            </span>
            <span
              className={`text-[10px] px-1 rounded ${
                load > avgWorkload + 2
                  ? 'text-red-600 font-bold bg-red-50'
                  : 'text-slate-500 bg-slate-100'
              }`}
            >
              {isBusy ? '撞期' : isExcluded ? '排除' : `${load}節`}
            </span>
          </div>
          {subjectSet.size > 0 && (
            <div className="flex flex-wrap gap-1">
              {Array.from(subjectSet).map((s) => (
                <span
                  key={s}
                  className={`text-[10px] px-1.5 rounded ${getSubjectBadgeColor(
                    s
                  )}`}
                >
                  {s}
                </span>
              ))}
            </div>
          )}
        </button>
      );
    });
  };

  return (
    <div className="h-full flex flex-col bg-slate-50 overflow-hidden print:h-auto print:overflow-visible print:block print:bg-white">
      {/* Top Toolbar */}
      <div className="bg-white border-b px-4 py-2.5 flex flex-wrap justify-between items-center gap-3 shadow-sm z-20 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowWorkbench((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
            title={showWorkbench ? '收起左側工具欄' : '展開左側工具欄'}
          >
            <Sliders size={14} />
            <span>{showWorkbench ? '收起工具欄' : '展開工具欄'}</span>
          </button>
          <div className="flex bg-slate-100 p-0.5 rounded-lg">
            {Array.from({ length: config.daysCount }, (_, i) => `Day ${i + 1}`).map(
              (d) => (
                <button
                  key={d}
                  onClick={() => setActiveDay(d)}
                  className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                    activeDay === d
                      ? 'bg-white shadow text-indigo-600'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {d}
                </button>
              )
            )}
          </div>

          <input
            type="text"
            value={dayData.eventName}
            onChange={(e) =>
              updateDayData((p) => ({ ...p, eventName: e.target.value }))
            }
            placeholder="活動總名稱（例：全方位學習日）"
            className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 w-44 focus:border-indigo-500 outline-none"
          />

          <input
            type="text"
            value={dayData.eventDate}
            onChange={(e) =>
              updateDayData((p) => ({ ...p, eventDate: e.target.value }))
            }
            placeholder="日期"
            className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 w-32 focus:border-indigo-500 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncFromStaffingAndVenue}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
            title="將人手分配與地點分配的結果直接帶入棋盤式課表"
          >
            <RefreshCw size={14} />
            同步人手／地點
          </button>
          <button
            onClick={handleExportExcel}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Download size={14} />
            匯出 Excel
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 bg-slate-800 hover:bg-black text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
          >
            <Printer size={14} />
            列印
          </button>
          <button
            onClick={handleClearDay}
            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
            title="清空本日課表"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden print:block print:overflow-visible">
        {/* Left Workbench */}
        {showWorkbench && (
        <div className="w-80 bg-white border-r overflow-y-auto p-4 space-y-4 flex-shrink-0 print:hidden">
          {/* Workload Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-700">工作量監控</span>
            <div className="flex gap-2 text-[11px] font-bold">
              <span className="bg-white border px-2 py-0.5 rounded text-slate-700">
                總節數: {totalAssignedSlots}
              </span>
              <span className="bg-white border px-2 py-0.5 rounded text-red-600">
                平均: {avgWorkload}
              </span>
            </div>
          </div>

          {/* 3.1 Context Builder */}
          <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-white shadow-sm">
            <h3 className="text-xs font-black text-indigo-700 flex items-center gap-1.5 border-b pb-2">
              <Sliders size={14} />
              1. 設定活動情境（批次寫入課表）
            </h3>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-slate-500">
                  參與班別 ({targetClasses.length}/{allActiveClasses.length})
                </span>
                <button
                  type="button"
                  onClick={toggleAllTargets}
                  className="text-[11px] font-bold text-indigo-600 hover:underline bg-transparent border-0 p-0"
                >
                  {targetClasses.length === allActiveClasses.length
                    ? '取消全選'
                    : '全選所有班'}
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto border rounded-lg p-2 bg-slate-50 space-y-2">
                {STAFFING_LEVELS.filter((g) =>
                  config.selectedGrades.includes(g)
                ).map((grade) => {
                  const gradeClasses = getClassesForConfig(config, grade);
                  if (gradeClasses.length === 0) return null;
                  const allInGrade = gradeClasses.every((c) =>
                    targetClasses.includes(c)
                  );
                  return (
                    <div key={grade}>
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                        <span>{grade}</span>
                        <button
                          type="button"
                          onClick={() => toggleTargetGrade(grade)}
                          className="text-indigo-600 hover:underline bg-transparent border-0 p-0"
                        >
                          {allInGrade ? '取消' : '全級'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {gradeClasses.map((cls) => {
                          const active = targetClasses.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => toggleTargetClass(cls)}
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                                active
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                              }`}
                            >
                              {cls}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  開始節
                </label>
                <select
                  value={startP}
                  onChange={(e) => setStartP(parseInt(e.target.value, 10))}
                  className="w-full border rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
                >
                  {Array.from({ length: config.periodsCount }, (_, i) => i + 1).map(
                    (p) => (
                      <option key={p} value={p}>
                        第 {p} 節
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  結束節
                </label>
                <select
                  value={endP}
                  onChange={(e) => setEndP(parseInt(e.target.value, 10))}
                  className="w-full border rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
                >
                  {Array.from({ length: config.periodsCount }, (_, i) => i + 1).map(
                    (p) => (
                      <option key={p} value={p}>
                        第 {p} 節
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">
                活動內容
              </label>
              <input
                type="text"
                value={inputActivity}
                onChange={(e) => setInputActivity(e.target.value)}
                placeholder="例如：講座 / 參觀 / STREAM 製作..."
                className="w-full border rounded-lg px-2.5 py-1.5 text-xs font-medium outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">
                地點
              </label>
              <select
                value={inputLoc}
                onChange={(e) => setInputLoc(e.target.value)}
                className="w-full border rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
              >
                {availableLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-emerald-700 block mb-1">
                預先指定老師（選填）
              </label>
              <button
                type="button"
                onClick={() => {
                  if (targetClasses.length === 0) {
                    alert('請先選擇參與班別，以便顯示相關科任資訊');
                    return;
                  }
                  setModalSearch('');
                  setShowPreAssignModal(true);
                }}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-left flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 truncate"
              >
                <UserPlus size={13} className="flex-shrink-0 text-emerald-600" />
                <span className="truncate">
                  {preSelectedTeachers.length > 0
                    ? preSelectedTeachers.join('、')
                    : '點擊選擇老師...'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleApplyActivity}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Check size={14} />
              確認活動（寫入課表）
            </button>
          </div>

          {/* 3.2 Smart Assign */}
          <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-white shadow-sm">
            <h3 className="text-xs font-black text-emerald-700 flex items-center gap-1.5 border-b pb-2">
              <Wand2 size={14} />
              2. 教師智能編配（防撞）
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  優先策略
                </label>
                <select
                  value={autoStrategy}
                  onChange={(e: any) => setAutoStrategy(e.target.value)}
                  className="w-full border rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
                >
                  <option value="master">班主任優先</option>
                  <option value="orig">本班科任優先</option>
                  <option value="chi">中文科老師</option>
                  <option value="eng">英文科老師</option>
                  <option value="math">數學科老師</option>
                  <option value="gs">常識／科學老師</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  每班人數
                </label>
                <select
                  value={autoCount}
                  onChange={(e) => setAutoCount(parseInt(e.target.value, 10))}
                  className="w-full border rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
                >
                  <option value={1}>1 位</option>
                  <option value={2}>2 位</option>
                  <option value={3}>3 位</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSmartAssign}
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Wand2 size={14} />
              自動填入（防撞）
            </button>
          </div>

          {/* Recess Row Settings & Recess Duty */}
          <div className="border border-slate-200 rounded-xl p-3 bg-white space-y-3">
            <div>
              <div className="text-[11px] font-bold text-slate-500 mb-2">
                小息分隔行（於該節前顯示小息）
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: config.periodsCount }, (_, i) => i + 1)
                  .filter((p) => p > 1)
                  .map((p) => {
                    const active = dayData.recessBeforePeriods.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => toggleRecessPeriod(p)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          active
                            ? 'bg-slate-700 text-white border-slate-700'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        第{p}節前
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDutyModal(true)}
                className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center justify-between shadow-sm transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <Clock size={14} />
                  安排小息當值（{WEEKDAY_NAMES[effectiveDuty.weekday] || '星期一'}）
                </span>
                {dutyAlertCount > 0 && (
                  <span className="bg-red-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black flex items-center gap-0.5">
                    <AlertTriangle size={10} /> {dutyAlertCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Exclusions */}
          <div className="border border-slate-200 rounded-xl p-3 bg-white">
            <div className="text-[11px] font-bold text-red-600 flex items-center gap-1 mb-2">
              <UserX size={13} />
              排除事務／請假老師 ({staffingState.excludedTeachers.length})
            </div>
            <input
              type="text"
              value={unavailSearch}
              onChange={(e) => setUnavailSearch(e.target.value)}
              placeholder="搜尋老師..."
              className="w-full border rounded px-2 py-1 text-xs mb-2 outline-none focus:border-red-400"
            />
            <div className="h-44 min-h-[110px] max-h-[480px] resize-y overflow-y-auto flex flex-wrap gap-1 content-start border border-slate-100 rounded p-1.5 bg-slate-50">
              {staffingState.teacherList
                .filter((t) =>
                  t.toLowerCase().includes(unavailSearch.toLowerCase())
                )
                .map((t) => {
                  const excluded = staffingState.excludedTeachers.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleExcludedTeacher(t)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                        excluded
                          ? 'bg-red-50 border-red-300 text-red-600'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {excluded ? '✕ ' : ''}
                      {t}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
        )}

        {/* Right Chessboard Preview */}
        <div className="flex-1 overflow-auto p-6 bg-slate-100/60 print:p-0 print:bg-white print:overflow-visible print:block">
          <div className="w-full max-w-[1600px] mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 print:max-w-none print:p-2 print:border-0 print:shadow-none">
            <div className="text-center mb-6 pb-4 border-b">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full mb-2 print:hidden">
                <Grid size={13} />
                棋盤式課表預覽（點擊任一方格即可修改 • 教師以簡稱顯示）
              </div>
              <h1 className="text-xl font-black text-slate-900 tracking-wide">
                香海正覺蓮社佛教正覺蓮社學校
              </h1>
              <h2 className="text-2xl font-black text-slate-800 mt-1">
                {displayEventTitle}
              </h2>
              <p className="text-sm text-slate-500 font-medium mt-1">
                {activeDay} • {dayData.eventDate}（{WEEKDAY_NAMES[effectiveDuty.weekday] || ''}）
              </p>
            </div>

            <div className="space-y-8">
              {STAFFING_LEVELS.filter((g) =>
                config.selectedGrades.includes(g)
              ).map((grade) => {
                const classes = getClassesForConfig(config, grade);
                if (classes.length === 0) return null;

                return (
                  <div key={grade} className="break-inside-avoid">
                    <div className="bg-slate-800 text-white px-4 py-2 rounded-t-xl font-bold text-sm flex items-center justify-between">
                      <span>{grade} 年級棋盤課表</span>
                      <span className="text-xs opacity-75">
                        {classes.length} 班
                      </span>
                    </div>
                    <div className="overflow-x-auto border border-t-0 border-slate-300 rounded-b-xl">
                      <table className="w-full border-collapse table-fixed min-w-[600px]">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-300">
                            <th className="w-20 p-2 text-xs font-bold text-slate-600 border-r border-slate-300 text-center">
                              節次
                            </th>
                            {classes.map((cls) => (
                              <th
                                key={cls}
                                className="p-2 text-xs font-black text-slate-800 border-r last:border-r-0 border-slate-300 text-center"
                              >
                                {cls}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from(
                            { length: config.periodsCount },
                            (_, i) => i + 1
                          ).map((p) => (
                            <React.Fragment key={p}>
                              {dayData.recessBeforePeriods.includes(p) && (
                                <tr className="bg-slate-200/80 border-b border-slate-300">
                                  <td className="p-1.5 text-center text-[11px] font-bold text-slate-600 border-r border-slate-300">
                                    小息
                                  </td>
                                  <td
                                    colSpan={classes.length}
                                    className="p-1.5 text-center text-[11px] font-bold tracking-[0.25em] text-slate-600"
                                  >
                                    RECESS
                                  </td>
                                </tr>
                              )}
                              <tr className="border-b last:border-b-0 border-slate-200">
                                <td className="p-2 text-center text-xs font-bold text-slate-600 bg-slate-50 border-r border-slate-300">
                                  第 {p} 節
                                </td>
                                {classes.map((cls) => {
                                  const cell = dayData.cells[`${cls}_${p}`];
                                  return (
                                    <td
                                      key={cls}
                                      onClick={() => handleOpenCellModal(cls, p)}
                                      className="p-1.5 border-r last:border-r-0 border-slate-200 h-20 align-middle text-center cursor-pointer hover:bg-amber-50/70 transition-colors"
                                    >
                                      {cell ? (
                                        <div className="flex flex-col items-center justify-center gap-0.5 h-full">
                                          {cell.loc && (
                                            <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                                              <MapPin size={9} />
                                              {cell.loc}
                                            </span>
                                          )}
                                          <span className="text-xs font-bold text-slate-800 line-clamp-2 leading-tight">
                                            {cell.act}
                                          </span>
                                          <span
                                            className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-dashed border-indigo-200 px-1.5 py-0.5 rounded mt-0.5 print:border-0 print:bg-transparent print:text-slate-900"
                                            title={cell.teachers.join('、')}
                                          >
                                            {cell.teachers.length > 0
                                              ? cell.teachers
                                                  .map((t) =>
                                                    getTeacherShortName(
                                                      t,
                                                      staffingState.teacherDetails
                                                    )
                                                  )
                                                  .join('、')
                                              : '+ 老師'}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="text-[10px] text-slate-300 hover:text-indigo-400">
                                          + 設定
                                        </span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}

              {/* Separate Recess & Lunch Duty Table (另表書寫) */}
              <div className="print-break-before print-avoid-break pt-4">
                <div className="bg-slate-800 text-white px-4 py-2 rounded-t-xl font-bold text-sm flex items-center justify-between">
                  <span>
                    小息及午膳當值表（{WEEKDAY_NAMES[effectiveDuty.weekday] || '星期一'} • {dayData.eventDate}）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDutyModal(true)}
                    className="text-[11px] bg-amber-500 hover:bg-amber-600 text-white px-2.5 py-0.5 rounded font-bold print:hidden"
                  >
                    編輯當值表
                  </button>
                </div>
                <div className="overflow-x-auto border border-t-0 border-slate-300 rounded-b-xl">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300">
                        <th className="w-28 p-2 border-r border-slate-300 text-center font-bold text-slate-700">
                          時段
                        </th>
                        <th className="w-28 p-2 border-r border-slate-300 text-center font-bold text-slate-700">
                          崗位
                        </th>
                        <th className="p-2 text-center font-bold text-slate-700">
                          當值教師（簡稱）
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {DUTY_SLOTS.map((slotMeta) => (
                        <React.Fragment key={slotMeta.key}>
                          {slotMeta.posts.map((post, idx) => {
                            const entries =
                              effectiveDuty.slots[slotMeta.key]?.[post] || [];
                            return (
                              <tr
                                key={`${slotMeta.key}_${post}`}
                                className="border-b border-slate-200"
                              >
                                {idx === 0 && (
                                  <td
                                    rowSpan={slotMeta.posts.length}
                                    className="p-2 border-r border-slate-300 text-center font-bold text-slate-800 bg-slate-50 align-middle"
                                  >
                                    <div>{slotMeta.label}</div>
                                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                      {slotMeta.time}
                                    </div>
                                  </td>
                                )}
                                <td className="p-1.5 border-r border-slate-300 text-center font-bold text-slate-600">
                                  {post}
                                </td>
                                <td className="p-1.5 text-center">
                                  <div className="flex flex-wrap justify-center gap-2">
                                    {entries.length > 0 ? (
                                      entries.map((entry, eIdx) => {
                                        const resolved =
                                          resolveDutyEntryToTeacher(
                                            entry,
                                            staffingState.teacherList,
                                            staffingState.teacherDetails
                                          );
                                        const lessons = resolved.fullName
                                          ? dailyLessonCounts[
                                              resolved.fullName
                                            ] || 0
                                          : 0;
                                        const isExcluded = Boolean(
                                          resolved.fullName &&
                                            staffingState.excludedTeachers.includes(
                                              resolved.fullName
                                            )
                                        );
                                        const isAlert =
                                          isExcluded ||
                                          lessons >=
                                            effectiveDuty.overloadThreshold;
                                        return (
                                          <span
                                            key={eIdx}
                                            title={
                                              resolved.fullName
                                                ? `${resolved.fullName}（當日 ${lessons} 節）`
                                                : entry
                                            }
                                            className={`px-2 py-0.5 rounded font-bold ${
                                              isAlert
                                                ? 'bg-red-100 text-red-700 border border-red-300 print:bg-transparent print:text-slate-900 print:border-0'
                                                : 'text-slate-800'
                                            }`}
                                          >
                                            {resolved.prefix}
                                            {resolved.shortName}
                                          </span>
                                        );
                                      })
                                    ) : (
                                      <span className="text-slate-300">-</span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {slotMeta.remark && (
                            <tr className="bg-slate-50 border-b border-slate-300">
                              <td
                                colSpan={3}
                                className="px-3 py-1 text-[10px] text-slate-600"
                              >
                                <span className="font-bold">備註：</span>
                                {slotMeta.remark}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Last Page Bottom-Right Principal Signature Box & Date */}
              <div className="pt-8 mt-8 border-t border-slate-200 flex flex-col items-end print-avoid-break">
                <div className="w-72 space-y-5">
                  <div className="flex items-end gap-3">
                    <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                      校長簽署：
                    </span>
                    <div className="flex-1 h-16 border-2 border-slate-700 rounded-md bg-white" />
                  </div>
                  <div className="flex items-end gap-3">
                    <span className="text-sm font-bold text-slate-900 whitespace-nowrap tracking-[0.5em]">
                      日期：
                    </span>
                    <div className="flex-1 border-b-2 border-slate-800 pb-1 text-center text-sm text-slate-800">
                      &nbsp;
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Single Cell Edit Modal */}
      {editingCell && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="p-4 border-b bg-indigo-600 text-white flex justify-between items-center">
              <h3 className="font-bold text-base">
                編輯課節：{editingCell.cls} 第 {editingCell.period} 節
              </h3>
              <button
                onClick={() => setEditingCell(null)}
                className="p-1 hover:bg-indigo-700 rounded-full bg-transparent border-0 text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-500 block mb-1">
                  活動名稱
                </label>
                <input
                  type="text"
                  value={editAct}
                  onChange={(e) => setEditAct(e.target.value)}
                  placeholder="輸入活動名稱..."
                  className="w-full border rounded-lg px-3 py-1.5 text-sm font-bold bg-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 block mb-1">
                  地點
                </label>
                <select
                  value={editLoc}
                  onChange={(e) => setEditLoc(e.target.value)}
                  className="w-full border rounded-lg px-3 py-1.5 text-sm font-bold bg-white"
                >
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1 max-w-xs">
                  <Search
                    size={14}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="搜尋老師..."
                    className="w-full border rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setEditTeachers([])}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-bold"
                >
                  清除已選老師
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {renderTeacherBadges('main', modalSearch, editTeachers, (t) =>
                  setEditTeachers((prev) =>
                    prev.includes(t)
                      ? prev.filter((x) => x !== t)
                      : [...prev, t]
                  )
                )}
              </div>
            </div>

            <div className="p-4 border-t bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                已選老師：{editTeachers.join('、') || '（未選擇）'}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveCellModal}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm"
                >
                  儲存變更
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Assign Modal */}
      {showPreAssignModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="p-4 border-b bg-slate-800 text-white flex justify-between items-center">
              <h3 className="font-bold text-base">
                預先指定負責老師（已顯示所選班別科任與班主任標記）
              </h3>
              <button
                onClick={() => setShowPreAssignModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full bg-transparent border-0 text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              <div className="relative max-w-xs">
                <Search
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="搜尋老師..."
                  className="w-full border rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {renderTeacherBadges(
                  'pre',
                  modalSearch,
                  preSelectedTeachers,
                  (t) =>
                    setPreSelectedTeachers((prev) =>
                      prev.includes(t)
                        ? prev.filter((x) => x !== t)
                        : [...prev, t]
                    )
                )}
              </div>
            </div>

            <div className="p-4 border-t bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                已選：{preSelectedTeachers.join('、') || '（未選擇）'}
              </span>
              <button
                type="button"
                onClick={() => setShowPreAssignModal(false)}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold"
              >
                確定
              </button>
            </div>
          </div>
        </div>
      )}
      {showDutyModal && (
        <RecessDutyModal
          activeDay={activeDay}
          eventDate={dayData.eventDate}
          initialDuty={effectiveDuty}
          dailyLessonCounts={dailyLessonCounts}
          staffingState={staffingState}
          onApply={(nextDuty) => {
            updateDayData((prev) => ({ ...prev, dutySchedule: nextDuty }));
            setShowDutyModal(false);
          }}
          onClose={() => setShowDutyModal(false)}
        />
      )}
    </div>
  );
};
