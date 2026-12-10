import React, { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  RotateCcw,
  Check,
  AlertTriangle,
  Layers,
  Info,
} from 'lucide-react';
import {
  SysConfig,
  STAFFING_LEVELS,
  DEFAULT_GRADE_CLASSES,
  getEffectiveGradeClasses,
} from '../saveManager';

interface ClassEntry {
  orig: string | null;
  name: string;
}

interface ClassSettingsModalProps {
  config: SysConfig;
  onApply: (result: {
    selectedGrades: string[];
    gradeClasses: Record<string, string[]>;
    renameMap: Record<string, string>;
  }) => void;
  onClose: () => void;
}

const SUFFIX_CANDIDATES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

function generateNextClassName(
  grade: string,
  existingNames: Set<string>
): string {
  const gradeNum = grade.replace('P', '');
  for (const suffix of SUFFIX_CANDIDATES) {
    const candidate = `${gradeNum}${suffix}`;
    if (!existingNames.has(candidate)) {
      return candidate;
    }
  }
  let idx = 1;
  while (existingNames.has(`${gradeNum}-${idx}`)) {
    idx++;
  }
  return `${gradeNum}-${idx}`;
}

export const ClassSettingsModal: React.FC<ClassSettingsModalProps> = ({
  config,
  onApply,
  onClose,
}) => {
  const [selectedGrades, setSelectedGrades] = useState<string[]>(() => [
    ...config.selectedGrades,
  ]);

  const [entriesByGrade, setEntriesByGrade] = useState<
    Record<string, ClassEntry[]>
  >(() => {
    const effective = getEffectiveGradeClasses(config);
    const init: Record<string, ClassEntry[]> = {};
    STAFFING_LEVELS.forEach((lvl) => {
      init[lvl] = (effective[lvl] || []).map((name) => ({
        orig: name,
        name,
      }));
    });
    return init;
  });

  const [error, setError] = useState('');

  const getAllCurrentNames = (
    draft: Record<string, ClassEntry[]>
  ): Set<string> => {
    const set = new Set<string>();
    STAFFING_LEVELS.forEach((lvl) => {
      (draft[lvl] || []).forEach((item) => {
        if (item.name.trim()) set.add(item.name.trim());
      });
    });
    return set;
  };

  const toggleGradeEnabled = (grade: string) => {
    setError('');
    setSelectedGrades((prev) =>
      prev.includes(grade)
        ? prev.filter((g) => g !== grade)
        : [...prev, grade].sort()
    );
  };

  const handleSetGradeCount = (grade: string, targetCount: number) => {
    setError('');
    const clamped = Math.max(0, Math.min(12, targetCount));
    setEntriesByGrade((prev) => {
      const currentList = [...(prev[grade] || [])];
      if (clamped === currentList.length) return prev;
      if (clamped < currentList.length) {
        return { ...prev, [grade]: currentList.slice(0, clamped) };
      }
      const nextDraft = { ...prev };
      const existingNames = getAllCurrentNames(prev);
      while (currentList.length < clamped) {
        const nextName = generateNextClassName(grade, existingNames);
        existingNames.add(nextName);
        currentList.push({ orig: null, name: nextName });
      }
      nextDraft[grade] = currentList;
      return nextDraft;
    });
    if (clamped > 0 && !selectedGrades.includes(grade)) {
      setSelectedGrades((prev) => [...prev, grade].sort());
    }
  };

  const handleRenameClass = (grade: string, index: number, newName: string) => {
    setError('');
    setEntriesByGrade((prev) => {
      const list = [...(prev[grade] || [])];
      list[index] = { ...list[index], name: newName };
      return { ...prev, [grade]: list };
    });
  };

  const handleRemoveClass = (grade: string, index: number) => {
    setError('');
    setEntriesByGrade((prev) => {
      const list = [...(prev[grade] || [])];
      list.splice(index, 1);
      return { ...prev, [grade]: list };
    });
  };

  const handleResetDefaults = () => {
    setError('');
    setSelectedGrades([...STAFFING_LEVELS]);
    setEntriesByGrade(() => {
      const reset: Record<string, ClassEntry[]> = {};
      STAFFING_LEVELS.forEach((lvl) => {
        reset[lvl] = DEFAULT_GRADE_CLASSES[lvl].map((name) => ({
          orig: name,
          name,
        }));
      });
      return reset;
    });
  };

  const handleSubmit = () => {
    if (selectedGrades.length === 0) {
      setError('請至少啟用一個參與年級');
      return;
    }

    const cleanedByGrade: Record<string, string[]> = {};
    const renameMap: Record<string, string> = {};
    const seenNames = new Map<string, string>();
    let totalEnabledClasses = 0;

    for (const lvl of STAFFING_LEVELS) {
      const list = entriesByGrade[lvl] || [];
      const names: string[] = [];
      for (let i = 0; i < list.length; i++) {
        const trimmed = list[i].name.trim();
        if (!trimmed) {
          setError(`${lvl} 第 ${i + 1} 班的班別名稱不可留空`);
          return;
        }
        if (seenNames.has(trimmed)) {
          setError(
            `班別名稱「${trimmed}」重複（見於 ${seenNames.get(trimmed)} 與 ${lvl}），請修改`
          );
          return;
        }
        seenNames.set(trimmed, lvl);
        names.push(trimmed);
        if (list[i].orig && list[i].orig !== trimmed) {
          renameMap[list[i].orig!] = trimmed;
        }
      }
      cleanedByGrade[lvl] = names;
      if (selectedGrades.includes(lvl)) {
        totalEnabledClasses += names.length;
      }
    }

    if (totalEnabledClasses === 0) {
      setError('已啟用的年級至少需要設定 1 個班別');
      return;
    }

    onApply({
      selectedGrades,
      gradeClasses: cleanedByGrade,
      renameMap,
    });
  };

  const totalClassesCount = STAFFING_LEVELS.filter((lvl) =>
    selectedGrades.includes(lvl)
  ).reduce((sum, lvl) => sum + (entriesByGrade[lvl]?.length || 0), 0);

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-5 border-b bg-slate-50 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Layers className="text-indigo-600" size={22} />
              設定班別（每年級班數及班別名稱）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              目前共啟用 {selectedGrades.length} 個年級、{totalClassesCount} 班（套用後會隨存檔一併儲存）
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-200 rounded-full text-slate-500 bg-transparent border-0"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 py-3 bg-indigo-50/70 border-b border-indigo-100 flex items-center gap-2 text-xs text-indigo-800">
          <Info size={15} className="flex-shrink-0 text-indigo-600" />
          <span>
            直接修改名稱會自動保留該班已編排的教師、班主任／科任資料及地點分配；按下方「套用設定」後生效。
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
          {STAFFING_LEVELS.map((grade) => {
            const isEnabled = selectedGrades.includes(grade);
            const list = entriesByGrade[grade] || [];

            return (
              <div
                key={grade}
                className={`rounded-xl border p-4 transition-all ${
                  isEnabled
                    ? 'bg-white border-slate-200 shadow-sm'
                    : 'bg-slate-100/70 border-slate-200 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleGradeEnabled(grade)}
                      className={`px-3 py-1 rounded-lg text-xs font-black border transition-colors ${
                        isEnabled
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {grade} {isEnabled ? '✓ 參與' : '未參與'}
                    </button>
                    <span className="text-xs font-bold text-slate-500">
                      共 {list.length} 班
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">班數：</span>
                    <button
                      type="button"
                      onClick={() => handleSetGradeCount(grade, list.length - 1)}
                      disabled={list.length <= 0}
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700"
                      title="減少 1 班"
                    >
                      <Minus size={13} />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={12}
                      value={list.length}
                      onChange={(e) =>
                        handleSetGradeCount(
                          grade,
                          parseInt(e.target.value || '0', 10)
                        )
                      }
                      className="w-12 text-center border border-slate-300 rounded-lg py-1 text-xs font-bold text-slate-800 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleSetGradeCount(grade, list.length + 1)}
                      disabled={list.length >= 12}
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700"
                      title="增加 1 班"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                {list.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                    {list.map((clsEntry, idx) => (
                      <div
                        key={idx}
                        className="flex items-center bg-slate-50 border border-slate-200 rounded-lg focus-within:border-indigo-500 focus-within:bg-white transition-colors overflow-hidden"
                      >
                        <input
                          type="text"
                          value={clsEntry.name}
                          onChange={(e) =>
                            handleRenameClass(grade, idx, e.target.value)
                          }
                          placeholder={`${grade}班名`}
                          className="w-full px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-transparent outline-none text-center"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveClass(grade, idx)}
                          className="px-1.5 py-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 bg-transparent border-0"
                          title="刪除此班"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic py-2">
                    此年級目前沒有班別，點擊「+」可新增班別
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mx-5 mt-3 flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <AlertTriangle size={14} className="flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-4 border-t bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw size={14} />
            重設為預設班別
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Check size={14} />
              套用設定
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
