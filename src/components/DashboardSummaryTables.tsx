import React from 'react';
import { MapPin, Users, Clock } from 'lucide-react';
import {
  SysConfig,
  StaffingState,
  ActivityDayData,
  DayDutySchedule,
  STAFFING_LEVELS,
  DUTY_SLOTS,
  getClassesForConfig,
  getWeekdayFromDate,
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
  const enabledGrades = STAFFING_LEVELS.filter((g) =>
    config.selectedGrades.includes(g)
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

  const getMergedCell = (
    dayKey: string,
    dData: ActivityDayData,
    cls: string,
    p: number
  ) => {
    const cell = dData.cells[`${cls}_${p}`];
    const staffSlot = (staffingState.schedule[dayKey] || []).find(
      (s) => s.classId === cls && s.period === p
    );
    const teachers =
      cell && cell.teachers && cell.teachers.length > 0
        ? cell.teachers
        : staffSlot?.teachers || [];
    const act = cell?.act?.trim() || '';
    const loc = cell?.loc?.trim() || '';
    if (!act && !loc && teachers.length === 0) return null;
    return { act, loc, teachers };
  };

  const getCellPerimeterStyle = (
    dayKey: string,
    dData: ActivityDayData,
    classes: string[],
    cIdx: number,
    p: number
  ): React.CSSProperties => {
    const getAct = (ci: number, period: number): string => {
      if (
        ci < 0 ||
        ci >= classes.length ||
        period < 1 ||
        period > config.periodsCount
      ) {
        return '';
      }
      return getMergedCell(dayKey, dData, classes[ci], period)?.act || '';
    };
    const act = getAct(cIdx, p);
    if (!act) return {};
    const sameUp = getAct(cIdx, p - 1) === act;
    const sameDown = getAct(cIdx, p + 1) === act;
    const sameLeft = getAct(cIdx - 1, p) === act;
    const sameRight = getAct(cIdx + 1, p) === act;
    if (!(sameUp || sameDown || sameLeft || sameRight)) return {};

    const thick = '2.5px solid #0f172a';
    const thin = '1px solid #e2e8f0';
    return {
      borderTop: sameUp ? thin : thick,
      borderBottom: sameDown ? thin : thick,
      borderLeft: sameLeft ? thin : thick,
      borderRight: sameRight ? thin : thick,
    };
  };

  const dutyChunks: string[][] = [];
  for (let i = 0; i < allDayKeys.length; i += 5) {
    dutyChunks.push(allDayKeys.slice(i, i + 5));
  }

  return (
    <div className="space-y-8 mt-8 pt-8 border-t border-slate-200">
      {/* Table 2: 老師入班分配表 (Live synced with 整合課表 & 人手分配) */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Users size={18} className="text-indigo-600" />
            老師入班分配表
          </h4>
          <span className="text-xs text-slate-400 font-bold print:hidden">
            即時與「整合課表」及「人手分配」同步（顯示教師簡稱）
          </span>
        </div>

        {allDayKeys.map((dayKey) => {
          const dData = getDayDataFor(dayKey);
          const dDuty = getEffectiveDutyFor(dData);
          const dayBanner = `${dayKey} • ${dData.eventDate}（${WEEKDAY_NAMES[dDuty.weekday] || ''}）`;

          return (
            <div
              key={dayKey}
              className="space-y-4 print-break-before"
            >
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2 font-black text-indigo-900 text-sm flex items-center justify-between">
                <span>{dayBanner}</span>
                <span className="text-xs font-bold text-indigo-600">
                  老師入班分配
                </span>
              </div>

              {enabledGrades.map((grade) => {
                const classes = getClassesForConfig(config, grade);
                if (classes.length === 0) return null;

                return (
                  <div
                    key={`${dayKey}_${grade}`}
                    className="rounded-xl border border-slate-300 overflow-hidden shadow-sm print-avoid-break"
                  >
                    <div className="bg-slate-800 text-white px-4 py-1.5 font-bold text-xs flex items-center justify-between">
                      <span>{grade} 年級入班分配表</span>
                      <span className="opacity-75">{classes.length} 班</span>
                    </div>
                    <div className="overflow-x-auto print:overflow-visible">
                      <table className="w-full border-collapse table-fixed min-w-[600px] print:min-w-0 text-xs">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-300">
                            <th className="w-20 p-2 text-center font-bold text-slate-600 border-r border-slate-300">
                              節次
                            </th>
                            {classes.map((cls) => (
                              <th
                                key={cls}
                                className="p-2 text-center font-black text-slate-800 border-r last:border-r-0 border-slate-300"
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
                          ).map((p) => {
                            const getFullGradeInfo = (period: number) => {
                              if (
                                classes.length <= 1 ||
                                period < 1 ||
                                period > config.periodsCount
                              ) {
                                return null;
                              }
                              const first = getMergedCell(
                                dayKey,
                                dData,
                                classes[0],
                                period
                              );
                              const firstAct = first?.act || '';
                              if (!firstAct) return null;
                              const firstLoc = first?.loc || '';
                              const allSame = classes.every((c) => {
                                const m = getMergedCell(dayKey, dData, c, period);
                                return (
                                  (m?.act || '') === firstAct &&
                                  (m?.loc || '') === firstLoc
                                );
                              });
                              return allSame
                                ? { act: firstAct, loc: firstLoc }
                                : null;
                            };

                            const fullGradeInfo = getFullGradeInfo(p);
                            const prevFullGrade = getFullGradeInfo(p - 1);
                            const nextFullGrade = getFullGradeInfo(p + 1);
                            const hasRecessAbove =
                              dData.recessBeforePeriods.includes(p);
                            const hasRecessBelow =
                              dData.recessBeforePeriods.includes(p + 1);

                            const sameFullPrev = Boolean(
                              fullGradeInfo &&
                                prevFullGrade &&
                                prevFullGrade.act === fullGradeInfo.act &&
                                prevFullGrade.loc === fullGradeInfo.loc &&
                                !hasRecessAbove
                            );
                            const sameFullNext = Boolean(
                              fullGradeInfo &&
                                nextFullGrade &&
                                nextFullGrade.act === fullGradeInfo.act &&
                                nextFullGrade.loc === fullGradeInfo.loc &&
                                !hasRecessBelow
                            );
                            const showFullGradeBanner = Boolean(
                              fullGradeInfo && !sameFullPrev
                            );
                            const thick = '2.5px solid #0f172a';
                            const thin = '1px solid #e2e8f0';

                            return (
                              <React.Fragment key={p}>
                                {hasRecessAbove && (
                                  <tr className="bg-slate-200/80 border-b border-slate-300">
                                    <td className="p-1 text-center text-[11px] font-bold text-slate-600 border-r border-slate-300">
                                      小息
                                    </td>
                                    <td
                                      colSpan={classes.length}
                                      className="p-1 text-center text-[11px] font-bold tracking-[0.25em] text-slate-600"
                                    >
                                      RECESS
                                    </td>
                                  </tr>
                                )}

                                {fullGradeInfo ? (
                                  <>
                                    {showFullGradeBanner && (
                                      <tr className="bg-indigo-50/40 print:bg-slate-50/60">
                                        <td
                                          rowSpan={2}
                                          className="p-2 text-center font-bold text-slate-600 bg-slate-50 border-r border-b border-slate-300 align-middle"
                                        >
                                          第 {p} 節
                                        </td>
                                        <td
                                          colSpan={classes.length}
                                          style={{
                                            borderTop: thick,
                                            borderLeft: thick,
                                            borderRight: thick,
                                            borderBottom: '1px dashed #cbd5e1',
                                          }}
                                          className="px-3 py-1.5 text-center"
                                        >
                                          <div className="flex flex-wrap items-center justify-center gap-2">
                                            <span className="text-xs font-black text-slate-900">
                                              {fullGradeInfo.act}
                                            </span>
                                            {fullGradeInfo.loc && (
                                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-200 px-2 py-0.5 rounded-full print:border-slate-400 print:text-slate-700">
                                                <MapPin size={10} />
                                                {fullGradeInfo.loc}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                    <tr className="border-b last:border-b-0 border-slate-200">
                                      {!showFullGradeBanner && (
                                        <td className="p-2 text-center font-bold text-slate-600 bg-slate-50 border-r border-slate-300">
                                          第 {p} 節
                                        </td>
                                      )}
                                      {classes.map((cls, cIdx) => {
                                        const merged = getMergedCell(
                                          dayKey,
                                          dData,
                                          cls,
                                          p
                                        );
                                        return (
                                          <td
                                            key={cls}
                                            style={{
                                              borderTop: showFullGradeBanner
                                                ? 'none'
                                                : thin,
                                              borderBottom: sameFullNext
                                                ? thin
                                                : thick,
                                              borderLeft:
                                                cIdx === 0 ? thick : thin,
                                              borderRight:
                                                cIdx === classes.length - 1
                                                  ? thick
                                                  : thin,
                                            }}
                                            className="p-1.5 h-10 align-middle text-center"
                                          >
                                            <span
                                              className="text-[11px] font-bold text-indigo-700 print:text-slate-900"
                                              title={
                                                merged?.teachers.join('、') || ''
                                              }
                                            >
                                              {merged &&
                                              merged.teachers.length > 0
                                                ? merged.teachers
                                                    .map((t) =>
                                                      getTeacherShortName(
                                                        t,
                                                        staffingState.teacherDetails
                                                      )
                                                    )
                                                    .join('、')
                                                : '-'}
                                            </span>
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  </>
                                ) : (
                                  <tr className="border-b last:border-b-0 border-slate-200">
                                    <td className="p-2 text-center font-bold text-slate-600 bg-slate-50 border-r border-slate-300">
                                      第 {p} 節
                                    </td>
                                    {classes.map((cls, cIdx) => {
                                      const merged = getMergedCell(
                                        dayKey,
                                        dData,
                                        cls,
                                        p
                                      );
                                      const perimeterStyle =
                                        getCellPerimeterStyle(
                                          dayKey,
                                          dData,
                                          classes,
                                          cIdx,
                                          p
                                        );
                                      return (
                                        <td
                                          key={cls}
                                          style={perimeterStyle}
                                          className="p-1.5 border border-slate-200 h-16 align-middle text-center"
                                        >
                                          {merged ? (
                                            <div className="flex flex-col items-center justify-center gap-0.5">
                                              {merged.loc && (
                                                <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                                                  <MapPin size={9} />
                                                  {merged.loc}
                                                </span>
                                              )}
                                              {merged.act && (
                                                <span className="text-[11px] font-bold text-slate-800 leading-tight">
                                                  {merged.act}
                                                </span>
                                              )}
                                              {merged.teachers.length > 0 && (
                                                <span
                                                  className="text-[11px] font-bold text-indigo-700 print:text-slate-900"
                                                  title={merged.teachers.join(
                                                    '、'
                                                  )}
                                                >
                                                  {merged.teachers
                                                    .map((t) =>
                                                      getTeacherShortName(
                                                        t,
                                                        staffingState.teacherDetails
                                                      )
                                                    )
                                                    .join('、')}
                                                </span>
                                              )}
                                            </div>
                                          ) : (
                                            <span className="text-slate-300">
                                              -
                                            </span>
                                          )}
                                        </td>
                                      );
                                    })}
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
                      {chunkData.map(({ dKey, dData, dDuty }) => (
                        <th
                          key={dKey}
                          className="p-2 border-r last:border-r-0 border-slate-300 text-center font-bold text-slate-800"
                        >
                          <div>
                            {dKey}（{WEEKDAY_NAMES[dDuty.weekday] || ''}）
                          </div>
                          <div className="text-[10px] font-medium text-slate-500">
                            {dData.eventDate}
                          </div>
                        </th>
                      ))}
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
