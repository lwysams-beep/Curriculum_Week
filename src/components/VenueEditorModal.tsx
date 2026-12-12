import React, { useState } from 'react';
import { X, Plus, Trash2, MapPin, RotateCcw, Check, AlertTriangle } from 'lucide-react';
import { DEFAULT_VENUES } from '../saveManager';

interface VenueEntry {
  orig: string | null;
  name: string;
}

interface VenueEditorModalProps {
  venues: string[];
  onApply: (result: { venues: string[]; renameMap: Record<string, string> }) => void;
  onClose: () => void;
}

export const VenueEditorModal: React.FC<VenueEditorModalProps> = ({
  venues,
  onApply,
  onClose,
}) => {
  const [entries, setEntries] = useState<VenueEntry[]>(() =>
    venues.map((v) => ({ orig: v, name: v }))
  );
  const [newVenueInput, setNewVenueInput] = useState('');
  const [error, setError] = useState('');

  const handleAdd = () => {
    const trimmed = newVenueInput.trim();
    if (!trimmed) return;
    if (entries.some((e) => e.name.trim() === trimmed)) {
      setError(`地點「${trimmed}」已存在`);
      return;
    }
    setError('');
    setEntries((prev) => [...prev, { orig: null, name: trimmed }]);
    setNewVenueInput('');
  };

  const handleRename = (idx: number, val: string) => {
    setError('');
    setEntries((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], name: val };
      return next;
    });
  };

  const handleRemove = (idx: number) => {
    setError('');
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReset = () => {
    setError('');
    setEntries(DEFAULT_VENUES.map((v) => ({ orig: v, name: v })));
  };

  const handleSubmit = () => {
    if (entries.length === 0) {
      setError('請至少保留 1 個地點');
      return;
    }
    const seen = new Set<string>();
    const cleaned: string[] = [];
    const renameMap: Record<string, string> = {};

    for (let i = 0; i < entries.length; i++) {
      const trimmed = entries[i].name.trim();
      if (!trimmed) {
        setError(`第 ${i + 1} 個地點名稱不可留空`);
        return;
      }
      if (seen.has(trimmed)) {
        setError(`地點名稱「${trimmed}」重複，請修改`);
        return;
      }
      seen.add(trimmed);
      cleaned.push(trimmed);
      if (entries[i].orig && entries[i].orig !== trimmed) {
        renameMap[entries[i].orig!] = trimmed;
      }
    }

    onApply({ venues: cleaned, renameMap });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 flex flex-col max-h-[85vh]">
        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
            <MapPin size={18} className="text-indigo-600" />
            地點編輯（新增／修改／移除）
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 rounded-full text-slate-500 bg-transparent border-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex gap-2">
            <input
              type="text"
              value={newVenueInput}
              onChange={(e) => {
                setNewVenueInput(e.target.value);
                setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="輸入新地點名稱（例：籃球場、活動室）"
              className="flex-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
            >
              <Plus size={14} /> 新增
            </button>
          </div>

          <div className="space-y-2">
            {entries.map((entry, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
              >
                <span className="text-[11px] font-bold text-slate-400 w-5">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={entry.name}
                  onChange={(e) => handleRename(idx, e.target.value)}
                  className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg bg-transparent border-0"
                  title="移除此地點"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {error && (
            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-bold flex items-center gap-1"
          >
            <RotateCcw size={13} /> 重設預設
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
              onClick={handleSubmit}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm"
            >
              <Check size={14} /> 套用地點
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
