import React, { useState } from 'react';
import {
  X,
  Calculator,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Users,
  Clock,
  Check,
  ShieldAlert,
} from 'lucide-react';

export type AssignStepId = 'class_head' | 'subject_teacher' | 'cross_fill';

const STEP_LABELS: Record<
  AssignStepId,
  { title: string; desc: string; badge: string }
> = {
  class_head: {
    title: '班主任優先',
    desc: '優先編配該班班主任看顧本班課節',
    badge: '階段 A',
  },
  subject_teacher: {
    title: '本班科任優先',
    desc: '依總時數最少優先編配任教該班的科任老師',
    badge: '階段 B',
  },
  cross_fill: {
    title: '跨科輪替補位',
    desc: '由全校總時數最少且不超上限的老師補齊餘額',
    badge: '階段 C',
  },
};

interface SmartAssignModalProps {
  activeDay: string;
  daysCount: number;
  availableTeachers: string[];
  teacherDetails: Record<string, { job: string; short: string }>;
  totalDailyCapacity: number;
  totalGlobalCapacity: number;
  initialAssignMode: 'AVERAGE' | 'JOB_BASED';
  initialJobTargets: Record<string, number>;
  initialJobLimitScope: 'GLOBAL' | 'DAILY';
  initialOrder: AssignStepId[];
  onConfirm: (options: {
    assignMode: 'AVERAGE' | 'JOB_BASED';
    jobTargets: Record<string, number>;
    jobLimitScope: 'GLOBAL' | 'DAILY';
    assignOrder: AssignStepId[];
    allowForceFill: boolean;
    dailyCap: number;
    scope: 'SINGLE_DAY' | 'ALL_DAYS';
  }) => void;
  onClose: () => void;
}

export const SmartAssignModal: React.FC<SmartAssignModalProps> = ({
  activeDay,
  daysCount,
  availableTeachers,
  teacherDetails,
  totalDailyCapacity,
  totalGlobalCapacity,
  initialAssignMode,
  initialJobTargets,
  initialJobLimitScope,
  initialOrder,
  onConfirm,
  onClose,
}) => {
  const [assignMode, setAssignMode] = useState<'AVERAGE' | 'JOB_BASED'>(
    initialAssignMode
  );
  const [jobTargets, setJobTargets] = useState<Record<string, number>>({
    副校長: initialJobTargets['副校長'] ?? 1,
    主任: initialJobTargets['主任'] ?? 3,
  });
  const [jobLimitScope, setJobLimitScope] = useState<'GLOBAL' | 'DAILY'>(
    initialJobLimitScope
  );
  const [order, setOrder] = useState<AssignStepId[]>(
    initialOrder.length === 3
      ? initialOrder
      : ['class_head', 'subject_teacher', 'cross_fill']
  );
  const [allowForceFill, setAllowForceFill] = useState(true);
  const [scope, setScope] = useState<'SINGLE_DAY' | 'ALL_DAYS'>('SINGLE_DAY');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const teacherCount = availableTeachers.length;
  const dailyAvg =
    teacherCount > 0 ? (totalDailyCapacity / teacherCount).toFixed(1) : '0.0';
  const dailyTarget =
    teacherCount > 0 ? Math.ceil(totalDailyCapacity / teacherCount) : 0;
  const globalAvg =
    teacherCount > 0 ? (totalGlobalCapacity / teacherCount).toFixed(1) : '0.0';
  const globalTarget =
    teacherCount > 0 ? Math.ceil(totalGlobalCapacity / teacherCount) : 0;

  const [dailyCap, setDailyCap] = useState<number>(Math.max(1, dailyTarget));

  // Estimate remaining regular teacher average when JOB_BASED is selected
  let vpCount = 0;
  let dirCount = 0;
  availableTeachers.forEach((t) => {
    const job = teacherDetails[t]?.job || '';
    if (job.includes('副校')) vpCount++;
    else if (job.includes('主任')) dirCount++;
  });
  const regularCount = Math.max(1, teacherCount - vpCount - dirCount);
  const vpGlobalCap =
    jobLimitScope === 'GLOBAL'
      ? jobTargets['副校長'] || 0
      : (jobTargets['副校長'] || 0) * daysCount;
  const dirGlobalCap =
    jobLimitScope === 'GLOBAL'
      ? jobTargets['主任'] || 0
      : (jobTargets['主任'] || 0) * daysCount;
  const remainingGlobalCap = Math.max(
    0,
    totalGlobalCapacity - vpCount * vpGlobalCap - dirCount * dirGlobalCap
  );
  const regularGlobalAvg = (remainingGlobalCap / regularCount).toFixed(1);

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= order.length || fromIdx === toIdx) return;
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-4 border-b bg-indigo-600 text-white flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Calculator size={20} />
              智能編配設定（{activeDay}）
            </h2>
            <p className="text-[11px] opacity-85">
              設定平均／職位權重模式，並拖曳調整編配優先次序
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-indigo-700 rounded-full bg-transparent border-0 text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* 0. Scope Selector: Single Day vs Full Multi-Day Optimization */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-indigo-900">編配範圍</span>
              <span className="text-[10px] font-bold text-indigo-600">
                多輪試排(36次) + 2–4人連鎖調位 + 平均優先
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('SINGLE_DAY')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                  scope === 'SINGLE_DAY'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                只編配本日（{activeDay}）
              </button>
              <button
                type="button"
                onClick={() => setScope('ALL_DAYS')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                  scope === 'ALL_DAYS'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                一次過優化全期（Day 1–Day {daysCount}）
              </button>
            </div>
          </div>

          {/* 1. Average Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
              <div className="text-[11px] font-bold text-slate-400 flex items-center justify-center gap-1">
                <Users size={12} /> 可編配教師
              </div>
              <div className="text-2xl font-black text-slate-800 mt-1">
                {teacherCount}
                <span className="text-xs font-bold text-slate-400 ml-1">人</span>
              </div>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-center">
              <div className="text-[11px] font-bold text-sky-700 flex items-center justify-center gap-1">
                <Clock size={12} /> 全日平均 ({activeDay})
              </div>
              <div className="text-2xl font-black text-sky-700 mt-1">
                {dailyAvg}
                <span className="text-xs font-bold ml-1">節</span>
              </div>
              <div className="text-[10px] text-sky-600 font-medium">
                總需求 {totalDailyCapacity} 節（上限 {dailyTarget}）
              </div>
            </div>
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-center">
              <div className="text-[11px] font-bold text-indigo-700 flex items-center justify-center gap-1">
                <Clock size={12} /> 全期平均 ({daysCount}日)
              </div>
              <div className="text-2xl font-black text-indigo-700 mt-1">
                {globalAvg}
                <span className="text-xs font-bold ml-1">節</span>
              </div>
              <div className="text-[10px] text-indigo-600 font-medium">
                總需求 {totalGlobalCapacity} 節（上限 {globalTarget}）
              </div>
            </div>
          </div>

          {/* 2. Mode, Daily Cap & Job Targets */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
              <div>
                <div className="text-xs font-black text-slate-700">單日每人上限（防單日過勞）</div>
                <div className="text-[10px] text-slate-400">預設為全日平均進位（{dailyTarget} 節），可手動微調</div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={dailyCap}
                  onChange={(e) =>
                    setDailyCap(Math.max(1, parseInt(e.target.value || '1', 10)))
                  }
                  className="w-14 text-center border border-slate-300 rounded-lg py-1 text-xs font-black text-indigo-700 bg-white"
                />
                <span className="text-xs font-bold text-slate-500">節/日</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-700">編配模式</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAssignMode('AVERAGE')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                    assignMode === 'AVERAGE'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  平均（預設）
                </button>
                <button
                  type="button"
                  onClick={() => setAssignMode('JOB_BASED')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                    assignMode === 'JOB_BASED'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  職位權重
                </button>
              </div>
            </div>

            {assignMode === 'JOB_BASED' && (
              <div className="bg-white border border-indigo-200 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-600">
                    上限計算基準：
                  </span>
                  <div className="flex bg-slate-100 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setJobLimitScope('GLOBAL')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors ${
                        jobLimitScope === 'GLOBAL'
                          ? 'bg-white text-indigo-700 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      全期總節數上限
                    </button>
                    <button
                      type="button"
                      onClick={() => setJobLimitScope('DAILY')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors ${
                        jobLimitScope === 'DAILY'
                          ? 'bg-white text-indigo-700 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      每日節數上限
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="text-xs font-bold text-slate-700">
                      副校長上限 ({vpCount}人)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={jobTargets['副校長'] ?? 0}
                      onChange={(e) =>
                        setJobTargets({
                          ...jobTargets,
                          副校長: Math.max(0, parseInt(e.target.value || '0', 10)),
                        })
                      }
                      className="w-14 text-center border border-slate-300 rounded-md py-1 text-xs font-bold bg-white"
                    />
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="text-xs font-bold text-slate-700">
                      主任上限 ({dirCount}人)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={jobTargets['主任'] ?? 0}
                      onChange={(e) =>
                        setJobTargets({
                          ...jobTargets,
                          主任: Math.max(0, parseInt(e.target.value || '0', 10)),
                        })
                      }
                      className="w-14 text-center border border-slate-300 rounded-md py-1 text-xs font-bold bg-white"
                    />
                  </div>
                </div>

                <div className="text-[11px] text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg font-medium">
                  一般教師 ({regularCount}人) 預計全期平均負荷約{' '}
                  <span className="font-black">{regularGlobalAvg}</span> 節
                </div>
              </div>
            )}
          </div>

          {/* 3. Draggable Order List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-700">
                編配優先次序（可手動拖曳調整先後）
              </span>
              <span className="text-[11px] text-slate-400">由上至下執行</span>
            </div>

            <div className="space-y-2">
              {order.map((stepId, index) => {
                const meta = STEP_LABELS[stepId];
                return (
                  <div
                    key={stepId}
                    draggable
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null) moveItem(dragIndex, index);
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`flex items-center gap-3 p-3 rounded-xl border bg-white cursor-grab active:cursor-grabbing transition-all ${
                      dragIndex === index
                        ? 'opacity-50 border-indigo-400 shadow-md'
                        : 'border-slate-200 hover:border-indigo-300 shadow-sm'
                    }`}
                  >
                    <GripVertical
                      size={16}
                      className="text-slate-400 flex-shrink-0"
                    />
                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center flex-shrink-0">
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-800">
                        {meta.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {meta.desc}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveItem(index, index - 1)}
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 bg-transparent border-0"
                        title="上移"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={index === order.length - 1}
                        onClick={() => moveItem(index, index + 1)}
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 bg-transparent border-0"
                        title="下移"
                      >
                        <ArrowDown size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Force Fill Fallback */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowForceFill}
              onChange={(e) => setAllowForceFill(e.target.checked)}
              className="mt-0.5 accent-indigo-600"
            />
            <div className="text-xs">
              <div className="font-bold text-amber-900 flex items-center gap-1">
                <ShieldAlert size={13} />
                允許終極強制補位（避免開天窗）
              </div>
              <div className="text-[11px] text-amber-700 mt-0.5">
                若受平均／職位上限限制仍有課節未滿額，將自動由總時數最少的教師補齊。
              </div>
            </div>
          </label>
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                assignMode,
                jobTargets,
                jobLimitScope,
                assignOrder: order,
                allowForceFill,
                dailyCap,
                scope,
              })
            }
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Check size={14} />
            開始智能編配
          </button>
        </div>
      </div>
    </div>
  );
};
