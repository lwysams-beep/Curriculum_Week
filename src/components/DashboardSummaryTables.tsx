import React from 'react';
import { Users, Clock } from 'lucide-react';
import {
  SysConfig,
  StaffingState,
  ActivityDayData,
  DayDutySchedule,
  DUTY_SLOTS,
  getClassesForConfig,
  getWeekdayFromDate,
  getActualWeekdayLabel,
  createDefaultDutySchedule,
  getTeacherShortName,
  resolveDutyEntryToTeacher,
} from '../saveManager';

const WEEKDAY_NAMES: Record<number, string> = {
  1: '星期一',
  2: '星期二',
  3: '星期三',
  4: '星期四',
  5: '星期五',
};

const GRADE_GROUPS: { id: string; label: string; grades: string[] }[] = [
  { id: 'lower', label: 'P1–P3', grades: ['P1', 'P2', 'P3'] },
  { id: 'upper', label: 'P4–P6', grades: ['P4', 'P5', 'P6'] },
];

function computeDayDate(startDate: string, dayKey: string): string {
  try {
    const match = dayKey.match(/\d+/);
    const dayNum = match ? parseInt(match[0], 10) : 1;
    const d = new Date(startDate);
    if (isNaN(d.getTime())) return startDate;
    d.setDate(d.getDate() + (dayNum - 1));
    return d.toISOString().split('T')[0];
  } catch {
    return startDate;
  }
}

interface DashboardSummaryTablesProps {
  config: SysConfig;
  staffingState: StaffingState;
  activityBoard: Record<string, ActivityDayData>;
}

export const DashboardSummaryTables: React.FC<DashboardSummaryTablesProps> = ({
  config,
  staffingState,
  activityBoard,
}) => {
  const allDayKeys = Array.from(
    { length: config.daysCount },
    (_, i) => `Day ${i + 1}`
  );

  const getDayDataFor = (dayKey: string): ActivityDayData => {
    const existing = activityBoard[dayKey];
    if (existing) return existing;
    return {
      eventName: config.eventName || '全方位學習日',
      eventDate: computeDayDate(config.startDate, dayKey),
      recessBeforePeriods: [3, 5],
      cells: {},
    };
  };

  const getEffectiveDutyFor = (dData: ActivityDayData): DayDutySchedule => {
    if (dData.dutySchedule) return dData.dutySchedule;
    const wd = getWeekdayFromDate(dData.eventDate);
    return createDefaultDutySchedule(wd, 5);
  };

  const getCellTeachers = (
    dayKey: string,
    dData: ActivityDayData,
    cls: string,
    p: number
  ): string[] => {
    const cell = dData.cells[`${cls}_${p}`];
    if (cell && cell.teachers && cell.teachers.length > 0) {
      return cell.teachers;
    }
    const staffSlot = (staffingState.schedule[dayKey] || []).find(
      (s) => s.classId === cls && s.period === p
    );
    return staffSlot?.teachers || [];
  };

  // Active grade groups (only include P1-P3 if any of P1-P3 is enabled, and P4-P6 only if any of P4-P6 is enabled)
  const activeGradeGroups = GRADE_GROUPS.map((grp) => {
    const gradesInGroup = grp.grades
      .filter((g) => config.selectedGrades.includes(g))
      .map((g) => ({
        grade: g,
        classes: getClassesForConfig(config, g),
        remark: config.gradeRemarks?.[g]?.trim() || '',
      }))
      .filter((item) => item.classes.length > 0);

    const flatClasses = gradesInGroup.flatMap((gItem, gIdx) =>
      gItem.classes.map((cls, cIdx) => ({
        grade: gItem.grade,
        cls,
        isGradeEnd:
          cIdx === gItem.classes.length - 1 && gIdx < gradesInGroup.length - 1,
      }))
    );

    const label =
      gradesInGroup.length > 1
        ? `${gradesInGroup[0].grade}–${gradesInGroup[gradesInGroup.length - 1].grade}`
        : gradesInGroup[0]?.grade || grp.label;

    return {
      id: grp.id,
      label,
      gradesInGroup,
      flatClasses,
    };
  }).filter((g) => g.flatClasses.length > 0);

  const dutyChunks: string[][] = [];
  for (let i = 0; i < allDayKeys.length; i += 5) {
    dutyChunks.push(allDayKeys.slice(i, i + 5));
  }

  return (
    <div className="space-y-8 mt-8 pt-8 border-t border-slate-200">
      {/* Table 2: Compact Teacher Assignment Tables (Teacher short names only; P1-P3 combined, P4-P6 combined if present) */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Users size={18} className="text-indigo-600" />
            老師入班分配表
          </h4>
          <span className="text-xs text-slate-400 font-bold print:hidden">
            只顯示老師簡稱 • P1–P3 合併一表（如有 P4–P6 另開第二表）• 即時與整合課表同步
          </span>
        </div>

        {allDayKeys.map((dayKey) => {
          const dData = getDayDataFor(dayKey);
          const actualWeekday = getActualWeekdayLabel(dData.eventDate);
          const dayBanner = `${dayKey} • ${dData.eventDate}${actualWeekday ? `（${actualWeekday}）` : ''}`;

          return (
            <div key={dayKey} className="space-y-4">
              {activeGradeGroups.map((group) => (
                <div
                  key={`${dayKey}_${group.id}`}
                  className="rounded-xl border border-slate-300 overflow-hidden shadow-sm print-avoid-break"
                >
                  <div className="bg-slate-800 text-white px-4 py-2 font-bold text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {dayBanner} — {group.label} 老師入班分配表
                    </span>
                    <span className="opacity-75">
                      共 {group.flatClasses.length} 班
                    </span>
                  </div>
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full border-collapse table-fixed min-w-[680px] print:min-w-0 text-[11px]">
                      <thead>
                        {/* Row 1: Grade Headers with optional Grade Remarks */}
                        <tr className="bg-indigo-50/80 border-b border-slate-300">
                          <th
                            rowSpan={2}
                            className="w-16 p-1.5 text-center font-bold text-slate-700 bg-slate-100 border-r border-slate-300 align-middle"
                          >
                            節次
                          </th>
                          {group.gradesInGroup.map((gItem, gIdx) => (
                            <th
                              key={gItem.grade}
                              colSpan={gItem.classes.length}
                              className={`p-1.5 text-center font-black text-indigo-900 ${
                                gIdx < group.gradesInGroup.length - 1
                                  ? 'border-r-2 border-slate-400'
                                  : ''
                              }`}
                            >
                              <span>{gItem.grade}</span>
                              {gItem.remark && (
                                <span className="ml-1.5 text-[10px] font-bold text-indigo-600">
                                  ({gItem.remark})
                                </span>
                              )}
                            </th>
                          ))}
                        </tr>
                        {/* Row 2: Class Columns */}
                        <tr className="bg-slate-100 border-b border-slate-300">
                          {group.flatClasses.map((item) => (
                            <th
                              key={item.cls}
                              className={`p-1.5 text-center font-black text-slate-800 ${
                                item.isGradeEnd
                                  ? 'border-r-2 border-slate-400'
                                  : 'border-r last:border-r-0 border-slate-300'
                              }`}
                            >
                              {item.cls}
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
                            {dData.recessBeforePeriods.includes(p) && (
                              <tr className="bg-slate-200/80 border-b border-slate-300">
                                <td className="p-1 text-center text-[10px] font-bold text-slate-600 border-r border-slate-300">
                                  小息
                                </td>
                                <td
                                  colSpan={group.flatClasses.length}
                                  className="p-1 text-center text-[10px] font-bold tracking-[0.25em] text-slate-600"
                                >
                                  RECESS
                                </td>
                              </tr>
                            )}
                            <tr className="border-b last:border-b-0 border-slate-200 hover:bg-slate-50/60">
                              <td className="p-1.5 text-center font-bold text-slate-600 bg-slate-50 border-r border-slate-300">
                                L{p}
                              </td>
                              {group.flatClasses.map((item) => {
                                const teachers = getCellTeachers(
                                  dayKey,
                                  dData,
                                  item.cls,
                                  p
                                );
                                return (
                                  <td
                                    key={item.cls}
                                    className={`p-1.5 text-center align-middle ${
                                      item.isGradeEnd
                                        ? 'border-r-2 border-slate-400'
                                        : 'border-r last:border-r-0 border-slate-200'
                                    }`}
                                    title={teachers.join('、')}
                                  >
                                    {teachers.length > 0 ? (
                                      <span className="font-bold text-slate-800">
                                        {teachers
                                          .map((t) =>
                                            getTeacherShortName(
                                              t,
                                              staffingState.teacherDetails
                                            )
                                          )
                                          .join('、')}
                                      </span>
                                    ) : (
                                      <span className="text-slate-300">-</span>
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
              ))}
            </div>
          );
        })}
      </div>

      {/* Table 3: 小息及午膳當值表 (Live synced with 整合課表, max 5 days per table) */}
      <div className="space-y-6 pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <h4 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Clock size={18} className="text-amber-600" />
            小息及午膳當值表
          </h4>
          <span className="text-xs text-slate-400 font-bold">
            即時與「整合課表」同步（每表最多顯示 5 天）
          </span>
        </div>

        {dutyChunks.map((chunk, chunkIdx) => {
          const chunkData = chunk.map((dKey) => {
            const dData = getDayDataFor(dKey);
            const dDuty = getEffectiveDutyFor(dData);
            return { dKey, dData, dDuty };
          });
          const rangeTitle =
            chunk.length > 1
              ? `${chunk[0]} – ${chunk[chunk.length - 1]}`
              : chunk[0];

          return (
            <div
              key={chunkIdx}
              className="rounded-xl border border-slate-300 overflow-hidden shadow-sm print-break-before print-avoid-break"
            >
              <div className="bg-slate-800 text-white px-4 py-2 font-bold text-sm flex items-center justify-between">
                <span>
                  小息及午膳當值表（{rangeTitle}
                  {dutyChunks.length > 1
                    ? ` • 表 ${chunkIdx + 1}/${dutyChunks.length}`
                    : ''}
                  ）
                </span>
              </div>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300">
                      <th className="w-24 p-2 border-r border-slate-300 text-center font-bold text-slate-700">
                        時段
                      </th>
                      <th className="w-24 p-2 border-r border-slate-300 text-center font-bold text-slate-700">
                        崗位
                      </th>
                      {chunkData.map(({ dKey, dData }) => {
                        const actualWeekday = getActualWeekdayLabel(dData.eventDate);
                        return (
                        <th
                          key={dKey}
                          className="p-2 border-r last:border-r-0 border-slate-300 text-center font-bold text-slate-800"
                        >
                          <div>
                            {dKey}{actualWeekday ? `（${actualWeekday}）` : ''}
                          </div>
                          <div className="text-[10px] font-medium text-slate-500">
                            {dData.eventDate}
                          </div>
                        </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {DUTY_SLOTS.map((slotMeta) => {
                      const allDisabledInChunk = chunkData.every(({ dDuty }) =>
                        (dDuty.disabledSlots || []).includes(slotMeta.key)
                      );
                      if (allDisabledInChunk) return null;

                      return (
                        <React.Fragment key={slotMeta.key}>
                          {slotMeta.posts.map((post, idx) => (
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
                              {chunkData.map(({ dKey, dDuty }) => {
                                const isDisabled = (
                                  dDuty.disabledSlots || []
                                ).includes(slotMeta.key);
                                if (isDisabled) {
                                  return (
                                    <td
                                      key={dKey}
                                      className="p-1.5 border-r last:border-r-0 border-slate-200 text-center bg-slate-50/70 text-slate-400 text-[10px]"
                                    >
                                      —
                                    </td>
                                  );
                                }
                                const entries =
                                  dDuty.slots[slotMeta.key]?.[post] || [];
                                return (
                                  <td
                                    key={dKey}
                                    className="p-1.5 border-r last:border-r-0 border-slate-200 text-center"
                                  >
                                    <div className="flex flex-wrap justify-center gap-1.5">
                                      {entries.length > 0 ? (
                                        entries.map((entry, eIdx) => {
                                          const resolved =
                                            resolveDutyEntryToTeacher(
                                              entry,
                                              staffingState.teacherList,
                                              staffingState.teacherDetails
                                            );
                                          return (
                                            <span
                                              key={eIdx}
                                              title={
                                                resolved.fullName || entry
                                              }
                                              className="px-1 py-0.5 font-bold text-slate-800"
                                            >
                                              {resolved.prefix}
                                              {resolved.shortName}
                                            </span>
                                          );
                                        })
                                      ) : (
                                        <span className="text-slate-300">
                                          -
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          {slotMeta.remark && (
                            <tr className="bg-slate-50 border-b border-slate-300">
                              <td
                                colSpan={2 + chunkData.length}
                                className="px-3 py-1 text-[10px] text-slate-600"
                              >
                                <span className="font-bold">備註：</span>
                                {slotMeta.remark}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom-Right Principal Signature Box & Date on Last Page */}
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
  );
};
