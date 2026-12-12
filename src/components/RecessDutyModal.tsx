import React, { useState, useMemo } from 'react';
import {
  X,
  AlertTriangle,
  Plus,
  Check,
  Clock,
  ShieldAlert,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  DayDutySchedule,
  DutySlotKey,
  DUTY_SLOTS,
  StaffingState,
  createDefaultDutySchedule,
  getTeacherShortName,
  resolveDutyEntryToTeacher,
} from '../saveManager';

const WEEKDAY_LABELS: Record<number, string> = {
  1: '星期一',
  2: '星期二',
  3: '星期三',
  4: '星期四',
  5: '星期五',
};

interface RecessDutyModalProps {
  activeDay: string;
  eventDate: string;
  initialDuty: DayDutySchedule;
  dailyLessonCounts: Record<string, number>;
  staffingState: StaffingState;
  onApply: (duty: DayDutySchedule) => void;
  onClose: () => void;
}

export const RecessDutyModal: React.FC<RecessDutyModalProps> = ({
  activeDay,
  eventDate,
  initialDuty,
  dailyLessonCounts,
  staffingState,
  onApply,
  onClose,
}) => {
  const [duty, setDuty] = useState<DayDutySchedule>(() =>
    JSON.parse(JSON.stringify(initialDuty))
  );
  const [pickingTarget, setPickingTarget] = useState<{
    slotKey: DutySlotKey;
    post: string;
  } | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [customInput, setCustomInput] = useState('');

  const excludedSet = useMemo(
    () => new Set(staffingState.excludedTeachers),
    [staffingState.excludedTeachers]
  );

  // Check every entry in duty schedule for overload or exclusion
  const warnings = useMemo(() => {
    const list: {
      slotLabel: string;
      post: string;
      shortName: string;
      fullName: string | null;
      lessons: number;
      isExcluded: boolean;
      excludedReason: string;
      isOverloaded: boolean;
    }[] = [];

    const disabledSet = new Set(duty.disabledSlots || []);

    DUTY_SLOTS.forEach((slotMeta) => {
      if (disabledSet.has(slotMeta.key)) return;
      const slotPosts = duty.slots[slotMeta.key] || {};
      slotMeta.posts.forEach((post) => {
        const entries = slotPosts[post] || [];
        entries.forEach((entry) => {
          const resolved = resolveDutyEntryToTeacher(
            entry,
            staffingState.teacherList,
            staffingState.teacherDetails
          );
          const lessons = resolved.fullName
            ? dailyLessonCounts[resolved.fullName] || 0
            : 0;
          const isExcluded = Boolean(
            resolved.fullName && excludedSet.has(resolved.fullName)
          );
          const excludedReason = resolved.fullName
            ? staffingState.autoExcludedReasons?.[resolved.fullName] || ''
            : '';
          const isOverloaded = lessons >= duty.overloadThreshold;
          if (isExcluded || isOverloaded) {
            list.push({
              slotLabel: slotMeta.label,
              post,
              shortName: resolved.shortName,
              fullName: resolved.fullName,
              lessons,
              isExcluded,
              excludedReason,
              isOverloaded,
            });
          }
        });
      });
    });

    return list;
  }, [
    duty,
    staffingState.teacherList,
    staffingState.teacherDetails,
    staffingState.autoExcludedReasons,
    dailyLessonCounts,
    excludedSet,
  ]);

  // Group excluded teachers by their special duty reason (e.g. P4 LAOH, P5 LAOH, P6 LAOH)
  const excludedTeachersByReason = useMemo(() => {
    const groups: Record<string, { fullName: string; shortName: string }[]> = {};
    staffingState.excludedTeachers.forEach((t) => {
      const reason =
        staffingState.autoExcludedReasons?.[t]?.trim() || '其他不可編堂';
      if (!groups[reason]) groups[reason] = [];
      groups[reason].push({
        fullName: t,
        shortName: getTeacherShortName(t, staffingState.teacherDetails),
      });
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [
    staffingState.excludedTeachers,
    staffingState.autoExcludedReasons,
    staffingState.teacherDetails,
  ]);

  // Suggest lighter-load teachers (not excluded, lessons < threshold)
  const suggestedTeachers = useMemo(() => {
    return staffingState.teacherList
      .filter((t) => !excludedSet.has(t))
      .map((t) => ({
        fullName: t,
        shortName: getTeacherShortName(t, staffingState.teacherDetails),
        lessons: dailyLessonCounts[t] || 0,
      }))
      .sort((a, b) => a.lessons - b.lessons);
  }, [
    staffingState.teacherList,
    staffingState.teacherDetails,
    dailyLessonCounts,
    excludedSet,
  ]);

  // All teachers for picker (including excluded teachers tagged with their special duty title)
  const allPickerTeachers = useMemo(() => {
    return staffingState.teacherList
      .map((t) => ({
        fullName: t,
        shortName: getTeacherShortName(t, staffingState.teacherDetails),
        lessons: dailyLessonCounts[t] || 0,
        isExcluded: excludedSet.has(t),
        reason: staffingState.autoExcludedReasons?.[t]?.trim() || '',
      }))
      .sort((a, b) => {
        if (a.isExcluded !== b.isExcluded) return a.isExcluded ? 1 : -1;
        return a.lessons - b.lessons;
      });
  }, [
    staffingState.teacherList,
    staffingState.teacherDetails,
    staffingState.autoExcludedReasons,
    dailyLessonCounts,
    excludedSet,
  ]);

  const handleLoadWeekdayPreset = (weekday: number) => {
    const preset = createDefaultDutySchedule(weekday, duty.overloadThreshold);
    preset.disabledSlots = [...(duty.disabledSlots || [])];
    setDuty(preset);
  };

  const handleToggleSlotDisabled = (slotKey: DutySlotKey) => {
    setDuty((prev) => {
      const current = prev.disabledSlots || [];
      const exists = current.includes(slotKey);
      return {
        ...prev,
        disabledSlots: exists
          ? current.filter((k) => k !== slotKey)
          : [...current, slotKey],
      };
    });
  };

  const handleRemoveEntry = (
    slotKey: DutySlotKey,
    post: string,
    index: number
  ) => {
    setDuty((prev) => {
      const next = JSON.parse(JSON.stringify(prev)) as DayDutySchedule;
      const arr = next.slots[slotKey]?.[post] || [];
      arr.splice(index, 1);
      next.slots[slotKey][post] = arr;
      return next;
    });
  };

  const handleAddEntry = (
    slotKey: DutySlotKey,
    post: string,
    value: string
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setDuty((prev) => {
      const next = JSON.parse(JSON.stringify(prev)) as DayDutySchedule;
      if (!next.slots[slotKey]) next.slots[slotKey] = {};
      const arr = next.slots[slotKey][post] || [];
      if (!arr.includes(trimmed)) {
        arr.push(trimmed);
      }
      next.slots[slotKey][post] = arr;
      return next;
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-4 border-b bg-slate-800 text-white flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Clock size={19} className="text-amber-400" />
              安排小息及午膳當值（{activeDay} • {eventDate}）
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              已按當天星期自動套用預設當值表，並即時檢查每位同事的當日課堂節數
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-700 rounded-full text-white bg-transparent border-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1">
              套用星期範本：
            </span>
            {[1, 2, 3, 4, 5].map((wd) => (
              <button
                key={wd}
                type="button"
                onClick={() => handleLoadWeekdayPreset(wd)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  duty.weekday === wd
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {WEEKDAY_LABELS[wd]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 px-3 py-1.5 rounded-xl">
            <ShieldAlert size={14} className="text-amber-600" />
            <span className="text-xs font-bold text-slate-600">
              過勞警示門檻：當日課堂 ≥
            </span>
            <input
              type="number"
              min={1}
              max={9}
              value={duty.overloadThreshold}
              onChange={(e) =>
                setDuty((prev) => ({
                  ...prev,
                  overloadThreshold: Math.max(
                    1,
                    parseInt(e.target.value || '5', 10)
                  ),
                }))
              }
              className="w-12 text-center border border-slate-300 rounded py-0.5 text-xs font-black text-red-600"
            />
            <span className="text-xs font-bold text-slate-600">節</span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Overload / Excluded Alerts */}
          {warnings.length > 0 ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black text-red-700">
                <AlertTriangle size={15} />
                偵測到 {warnings.length} 項當值過勞／已排除警示（建議更換較空閒同事）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {warnings.map((w, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-white border border-red-200 text-red-700 px-2 py-0.5 rounded-lg"
                  >
                    {w.slotLabel} {w.post}：{w.shortName}
                    {w.fullName ? `(${w.fullName})` : ''}
                    {w.isExcluded
                      ? ` [${w.excludedReason || '不可編堂'}]`
                      : ''}
                    {w.isOverloaded ? ` [已上 ${w.lessons} 節]` : ''}
                  </span>
                ))}
              </div>
              {suggestedTeachers.length > 0 && (
                <div className="pt-1 border-t border-red-200/70 text-[11px] text-slate-700 flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                    <Sparkles size={12} /> 推薦替換（當日課堂較少）：
                  </span>
                  {suggestedTeachers
                    .filter((t) => t.lessons < duty.overloadThreshold)
                    .slice(0, 12)
                    .map((t) => (
                      <span
                        key={t.fullName}
                        className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded font-bold"
                        title={t.fullName}
                      >
                        {t.shortName} ({t.lessons}節)
                      </span>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs font-bold text-emerald-700 flex items-center gap-2">
              <Check size={15} />
              目前所有當值同事皆未達過勞門檻（&lt; {duty.overloadThreshold} 節）且未列入不可編堂名單。
            </div>
          )}

          {/* Excluded Teachers Grouped by Special Duty Title (e.g. P4 LAOH, P5 LAOH, P6 LAOH) */}
          {excludedTeachersByReason.length > 0 && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2">
              <div className="text-xs font-black text-amber-900 flex items-center justify-between">
                <span>
                  不可編堂名單（共 {staffingState.excludedTeachers.length} 位 • 按特別事務分類）
                </span>
              </div>
              <div className="space-y-1.5">
                {excludedTeachersByReason.map(([reason, teachers]) => (
                  <div
                    key={reason}
                    className="flex flex-wrap items-center gap-1.5 text-[11px]"
                  >
                    <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-black">
                      {reason} ({teachers.length})
                    </span>
                    {teachers.map((t) => (
                      <span
                        key={t.fullName}
                        className="bg-white border border-amber-200 text-slate-700 px-1.5 py-0.5 rounded font-bold"
                        title={`${t.fullName} (${reason})`}
                      >
                        {t.shortName}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3 Duty Slot Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {DUTY_SLOTS.map((slotMeta) => {
              const isSlotDisabled = (duty.disabledSlots || []).includes(
                slotMeta.key
              );
              return (
              <div
                key={slotMeta.key}
                className={`border rounded-xl overflow-hidden shadow-sm flex flex-col transition-all ${
                  isSlotDisabled
                    ? 'border-slate-200 bg-slate-100/70 opacity-65'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="bg-slate-800 text-white px-3.5 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm">{slotMeta.label}</span>
                    <span className="text-[11px] text-amber-300 font-mono font-bold ml-2">
                      {slotMeta.time}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSlotDisabled(slotMeta.key)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                      isSlotDisabled
                        ? 'bg-red-500 text-white border-red-400 hover:bg-red-600'
                        : 'bg-emerald-500 text-white border-emerald-400 hover:bg-emerald-600'
                    }`}
                    title="點擊切換此時段是否需要編排當值（例如半天上課可停用午膳二）"
                  >
                    {isSlotDisabled ? '✕ 不編排' : '✓ 啟用'}
                  </button>
                </div>

                {isSlotDisabled ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
                    <Clock size={28} className="text-slate-300 mb-2" />
                    <div className="text-xs font-bold">此時段已設為「不編排」</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      適用於半天上課或特別安排，列印及警示均會略過此時段
                    </div>
                  </div>
                ) : (
                <div className="divide-y divide-slate-100 flex-1">
                  {slotMeta.posts.map((post) => {
                    const entries = duty.slots[slotMeta.key]?.[post] || [];
                    return (
                      <div
                        key={post}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                      >
                        <span className="text-xs font-bold text-slate-600 w-20 flex-shrink-0">
                          {post}
                        </span>

                        <div className="flex-1 flex flex-wrap items-center gap-1.5">
                          {entries.map((entry, idx) => {
                            const resolved = resolveDutyEntryToTeacher(
                              entry,
                              staffingState.teacherList,
                              staffingState.teacherDetails
                            );
                            const lessons = resolved.fullName
                              ? dailyLessonCounts[resolved.fullName] || 0
                              : 0;
                            const isExcluded = Boolean(
                              resolved.fullName &&
                                excludedSet.has(resolved.fullName)
                            );
                            const excludedReason = resolved.fullName
                              ? staffingState.autoExcludedReasons?.[
                                  resolved.fullName
                                ]?.trim() || ''
                              : '';
                            const isOverloaded =
                              lessons >= duty.overloadThreshold;
                            const hasAlert = isExcluded || isOverloaded;

                            return (
                              <span
                                key={idx}
                                title={
                                  resolved.fullName
                                    ? `${resolved.fullName}（當日 ${lessons} 節${
                                        isExcluded
                                          ? `，${excludedReason || '不可編堂'}`
                                          : ''
                                      }）`
                                    : entry
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border ${
                                  hasAlert
                                    ? 'bg-red-100 border-red-400 text-red-800'
                                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                }`}
                              >
                                {hasAlert && (
                                  <AlertTriangle
                                    size={11}
                                    className="text-red-600"
                                  />
                                )}
                                <span>
                                  {resolved.prefix}
                                  {resolved.shortName}
                                </span>
                                {isExcluded && (
                                  <span className="text-[9px] bg-amber-200 text-amber-950 px-1 rounded font-black">
                                    {excludedReason || '不可編堂'}
                                  </span>
                                )}
                                {resolved.fullName && !isExcluded && (
                                  <span
                                    className={`text-[10px] ${
                                      hasAlert
                                        ? 'text-red-600'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    ({lessons}節)
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveEntry(slotMeta.key, post, idx)
                                  }
                                  className="hover:text-red-600 bg-transparent border-0 p-0 ml-0.5"
                                  title="移除"
                                >
                                  <X size={11} />
                                </button>
                              </span>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => {
                              setPickingTarget({ slotKey: slotMeta.key, post });
                              setPickerSearch('');
                              setCustomInput('');
                            }}
                            className="w-6 h-6 rounded-md border border-dashed border-slate-300 hover:border-indigo-500 hover:text-indigo-600 text-slate-400 flex items-center justify-center bg-white"
                            title="新增當值教師"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}

                {!isSlotDisabled && slotMeta.remark && (
                  <div className="px-3 py-2 bg-slate-50 border-t text-[10px] text-slate-500 leading-relaxed">
                    {slotMeta.remark}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t bg-slate-50 flex flex-wrap justify-between items-center gap-2">
          <button
            type="button"
            onClick={() => handleLoadWeekdayPreset(duty.weekday)}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-bold flex items-center gap-1"
          >
            <RotateCcw size={13} /> 重設為{WEEKDAY_LABELS[duty.weekday]}預設表
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => onApply(duty)}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Check size={14} /> 套用當值表
            </button>
          </div>
        </div>
      </div>

      {/* Sub-modal: Pick Teacher for a Duty Post */}
      {pickingTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 flex flex-col max-h-[80vh]">
            <div className="p-3.5 border-b bg-indigo-600 text-white flex justify-between items-center">
              <span className="font-bold text-sm">
                選擇當值教師（
                {DUTY_SLOTS.find((s) => s.key === pickingTarget.slotKey)?.label}{' '}
                {pickingTarget.post}）
              </span>
              <button
                onClick={() => setPickingTarget(null)}
                className="p-1 hover:bg-indigo-700 rounded-full text-white bg-transparent border-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 border-b space-y-2 bg-slate-50">
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="搜尋教師姓名或簡稱..."
                autoFocus
                className="w-full border rounded-lg px-3 py-1.5 text-xs bg-white outline-none focus:border-indigo-500"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customInput.trim()) {
                      handleAddEntry(
                        pickingTarget.slotKey,
                        pickingTarget.post,
                        customInput.trim()
                      );
                      setPickingTarget(null);
                    }
                  }}
                  placeholder="或手動輸入簡稱（例：(1)鈴）"
                  className="flex-1 border rounded-lg px-2.5 py-1 text-xs bg-white outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!customInput.trim()) return;
                    handleAddEntry(
                      pickingTarget.slotKey,
                      pickingTarget.post,
                      customInput.trim()
                    );
                    setPickingTarget(null);
                  }}
                  className="px-3 py-1 bg-slate-700 text-white rounded-lg text-xs font-bold"
                >
                  加入
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-wrap gap-1.5 content-start">
              {allPickerTeachers
                .filter(
                  (t) =>
                    t.fullName
                      .toLowerCase()
                      .includes(pickerSearch.toLowerCase()) ||
                    t.shortName
                      .toLowerCase()
                      .includes(pickerSearch.toLowerCase()) ||
                    t.reason
                      .toLowerCase()
                      .includes(pickerSearch.toLowerCase())
                )
                .map((t) => {
                  const overloaded = t.lessons >= duty.overloadThreshold;
                  return (
                    <button
                      key={t.fullName}
                      type="button"
                      onClick={() => {
                        handleAddEntry(
                          pickingTarget.slotKey,
                          pickingTarget.post,
                          t.shortName
                        );
                        setPickingTarget(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${
                        t.isExcluded
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          : overloaded
                          ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-500 hover:bg-indigo-50'
                      }`}
                    >
                      <span>{t.shortName}</span>
                      <span className="text-[10px] font-normal text-slate-400">
                        {t.fullName}
                      </span>
                      {t.isExcluded ? (
                        <span className="text-[10px] px-1 rounded bg-amber-200 text-amber-950 font-black">
                          {t.reason || '不可編堂'}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] px-1 rounded ${
                            overloaded
                              ? 'bg-red-200 text-red-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {t.lessons}節
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
