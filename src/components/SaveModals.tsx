import React, { useState, useEffect, useRef } from 'react';
import {
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  X,
  Save,
  Plus,
  Trash2,
  Edit3,
  FolderOpen,
  Calendar,
  Clock,
  Users,
  UserX,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  SaveRecord,
  isValidPin,
  verifyPin,
  verifyAdminPassword,
  decryptPinForAdmin,
  matchTeacherByShortName,
  formatSaveDate,
} from '../saveManager';

export interface UserIdentity {
  short: string;
  fullName: string;
}

interface PinInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  label?: string;
}

export const PinInput: React.FC<PinInputProps> = ({
  value,
  onChange,
  placeholder = '輸入4位數字密碼',
  autoFocus = false,
  onEnter,
  label,
}) => {
  const [showPin, setShowPin] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [autoFocus]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
    onChange(digitsOnly);
  };

  return (
    <div>
      {label && (
        <label className="text-xs font-bold text-slate-600 block mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          type={showPin ? 'text' : 'password'}
          inputMode="numeric"
          maxLength={4}
          value={value}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onEnter) {
              onEnter();
            }
          }}
          placeholder={placeholder}
          className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 pr-11 text-center text-xl font-mono font-bold tracking-[0.6em] text-slate-800 outline-none focus:border-indigo-600 focus:bg-indigo-50/40 transition-colors placeholder:tracking-normal placeholder:text-sm placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
        />
        <button
          type="button"
          onClick={() => setShowPin((prev) => !prev)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg bg-transparent border-0"
          tabIndex={-1}
          title={showPin ? '隱藏密碼' : '顯示密碼'}
        >
          {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <div className="flex justify-center gap-2 mt-2">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              idx < value.length ? 'bg-indigo-600' : 'bg-slate-200'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

interface PinVerifyModalProps {
  save: SaveRecord;
  actionTitle: string;
  actionDescription?: string;
  confirmLabel?: string;
  confirmDanger?: boolean;
  requireUserShort?: boolean;
  initialUserShort?: string;
  onVerifySuccess: (identity?: UserIdentity) => void;
  onClose: () => void;
}

export const PinVerifyModal: React.FC<PinVerifyModalProps> = ({
  save,
  actionTitle,
  actionDescription,
  confirmLabel = '確認解鎖',
  confirmDanger = false,
  requireUserShort = false,
  initialUserShort = '',
  onVerifySuccess,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [userShort, setUserShort] = useState(initialUserShort);
  const [error, setError] = useState('');

  const saveTeacherList = save.data?.staffing?.teacherList || [];
  const saveTeacherDetails = save.data?.staffing?.teacherDetails || {};
  const hasRoster = saveTeacherList.length > 0;
  const userMatch = matchTeacherByShortName(
    userShort,
    saveTeacherList,
    saveTeacherDetails
  );

  const handleSubmit = () => {
    if (requireUserShort) {
      const trimmed = userShort.trim();
      if (!trimmed) {
        setError('請輸入你的教師簡稱（用於在線協作身分顯示）');
        return;
      }
      if (hasRoster && !userMatch.matched) {
        setError(`簡稱「${trimmed}」未對應此存檔總表內的任何教師`);
        return;
      }
    }
    if (!isValidPin(pin)) {
      setError('請輸入完整的 4 位數字密碼');
      return;
    }
    if (!verifyPin(pin, save)) {
      setError('密碼錯誤，請再試一次');
      setPin('');
      return;
    }
    if (requireUserShort) {
      const trimmed = userShort.trim();
      onVerifySuccess({
        short: trimmed,
        fullName: userMatch.fullNames[0] || trimmed,
      });
    } else {
      onVerifySuccess();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200">
        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
            <Lock size={18} className="text-indigo-600" />
            {actionTitle}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 rounded-full text-slate-500 bg-transparent border-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-xs text-slate-400 font-bold mb-0.5">目標存檔</div>
            <div className="font-bold text-slate-800 truncate">{save.name}</div>
            {save.creatorShort && (
              <div className="text-[11px] text-indigo-600 font-bold mt-0.5">
                建立人：{save.creatorShort}
                {save.creatorFullName ? `（${save.creatorFullName}）` : ''}
              </div>
            )}
            {actionDescription && (
              <div className="text-xs text-slate-500 mt-1">{actionDescription}</div>
            )}
          </div>

          {requireUserShort && (
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1.5">
                使用者簡稱（核對匯入總表・顯示於上方協作列）
              </label>
              <input
                type="text"
                value={userShort}
                onChange={(e) => {
                  setUserShort(e.target.value);
                  setError('');
                }}
                placeholder="輸入你的 1 字教師簡稱..."
                autoFocus
                className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600 focus:bg-indigo-50/40 transition-colors"
              />
              {userShort.trim() && hasRoster && (
                <div
                  className={`mt-1.5 text-[11px] font-bold flex items-center gap-1 ${
                    userMatch.matched ? 'text-emerald-600' : 'text-red-500'
                  }`}
                >
                  {userMatch.matched ? (
                    <>
                      <CheckCircle size={12} />
                      已核對：{userMatch.fullNames.join(' / ')}
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={12} />
                      找不到對應教師簡稱
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <PinInput
            label="請輸入此存檔的 4 位密碼"
            value={pin}
            onChange={(val) => {
              setPin(val);
              setError('');
            }}
            autoFocus={!requireUserShort}
            onEnter={handleSubmit}
          />

          {error && (
            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            className={`px-4 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 shadow-sm ${
              confirmDanger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            <Unlock size={14} />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeleteSaveVerifyModalProps {
  save: SaveRecord;
  onVerifySuccess: () => void;
  onClose: () => void;
}

export const DeleteSaveVerifyModal: React.FC<DeleteSaveVerifyModalProps> = ({
  save,
  onVerifySuccess,
  onClose,
}) => {
  const hasCreator = Boolean(save.creatorShort && save.creatorShort.trim());
  const [mode, setMode] = useState<'creator' | 'admin'>(
    hasCreator ? 'creator' : 'admin'
  );
  const [creatorShortInput, setCreatorShortInput] = useState('');
  const [pin, setPin] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPwd, setShowAdminPwd] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (mode === 'creator') {
      if (!hasCreator) {
        setError('此為舊版存檔，沒有建立人資料，請切換至「管理員刪除」。');
        return;
      }
      if (creatorShortInput.trim() !== (save.creatorShort || '').trim()) {
        setError('建立人簡稱不符，只有建立人或管理員可刪除此存檔。');
        return;
      }
      if (!isValidPin(pin)) {
        setError('請輸入完整的 4 位存檔密碼');
        return;
      }
      if (!verifyPin(pin, save)) {
        setError('存檔密碼錯誤，請再試一次');
        setPin('');
        return;
      }
      onVerifySuccess();
    } else {
      if (!adminPassword) {
        setError('請輸入管理員主密碼');
        return;
      }
      if (!verifyAdminPassword(adminPassword)) {
        setError('管理員密碼錯誤');
        setAdminPassword('');
        return;
      }
      onVerifySuccess();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[75] flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
        <div className="p-4 border-b bg-red-50 flex justify-between items-center">
          <h3 className="font-bold text-red-800 flex items-center gap-2 text-base">
            <Trash2 size={18} className="text-red-600" />
            刪除存檔（僅限建立人或管理員）
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-red-100 rounded-full text-red-500 bg-transparent border-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-xs text-slate-400 font-bold mb-0.5">即將刪除存檔</div>
            <div className="font-bold text-slate-800 truncate">{save.name}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              建立人：{save.creatorShort ? `${save.creatorShort}${save.creatorFullName ? `（${save.creatorFullName}）` : ''}` : '（舊版存檔，未記錄）'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('creator');
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'creator'
                  ? 'bg-white shadow text-indigo-700'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <UserCheck size={14} />
              建立人驗證
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'admin'
                  ? 'bg-white shadow text-red-600'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <ShieldCheck size={14} />
              管理員刪除
            </button>
          </div>

          {mode === 'creator' ? (
            hasCreator ? (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1.5">
                    請輸入建立人簡稱
                  </label>
                  <input
                    type="text"
                    value={creatorShortInput}
                    onChange={(e) => {
                      setCreatorShortInput(e.target.value);
                      setError('');
                    }}
                    placeholder="輸入建立人簡稱..."
                    autoFocus
                    className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600"
                  />
                </div>
                <PinInput
                  label="請輸入此存檔的 4 位密碼"
                  value={pin}
                  onChange={(val) => {
                    setPin(val);
                    setError('');
                  }}
                  onEnter={handleSubmit}
                />
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 font-bold">
                此為舊版存檔（未記錄建立人簡稱），請切換至右側「管理員刪除」以管理員主密碼刪除。
              </div>
            )
          ) : (
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1.5">
                管理員主密碼
              </label>
              <div className="relative">
                <input
                  type={showAdminPwd ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    setError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit();
                  }}
                  placeholder="輸入管理員主密碼..."
                  autoFocus
                  className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-bold text-slate-800 outline-none focus:border-red-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPwd((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 bg-transparent border-0"
                >
                  {showAdminPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Trash2 size={14} />
            確認刪除
          </button>
        </div>
      </div>
    </div>
  );
};

interface AdminPinRevealModalProps {
  save: SaveRecord;
  onClose: () => void;
}

export const AdminPinRevealModal: React.FC<AdminPinRevealModalProps> = ({
  save,
  onClose,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [revealedPin, setRevealedPin] = useState<string | null>(null);
  const [verifiedLegacy, setVerifiedLegacy] = useState(false);

  const handleVerify = () => {
    if (!verifyAdminPassword(adminPassword)) {
      setError('管理員密碼錯誤');
      setAdminPassword('');
      return;
    }
    const pin = decryptPinForAdmin(save, adminPassword);
    if (pin) {
      setRevealedPin(pin);
    } else {
      setVerifiedLegacy(true);
    }
    setError('');
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[75] flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200">
        <div className="p-4 border-b bg-slate-800 text-white flex justify-between items-center">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <ShieldCheck size={17} className="text-amber-400" />
            管理員查詢存檔密碼
          </h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-700 rounded-full text-slate-300 bg-transparent border-0"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-xs text-slate-400 font-bold">存檔名稱</div>
            <div className="font-bold text-slate-800 truncate">{save.name}</div>
            {save.creatorShort && (
              <div className="text-xs text-indigo-600 font-bold mt-0.5">
                建立人：{save.creatorShort}
                {save.creatorFullName ? `（${save.creatorFullName}）` : ''}
              </div>
            )}
          </div>

          {revealedPin ? (
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-4 text-center space-y-1">
              <div className="text-xs font-bold text-emerald-700">
                建立人設定的 4 位存檔密碼
              </div>
              <div className="text-3xl font-mono font-black tracking-[0.45em] text-emerald-900 pl-3">
                {revealedPin}
              </div>
            </div>
          ) : verifiedLegacy ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 font-bold leading-relaxed">
              此為 V6.62 之前建立的舊版存檔，當時尚未啟用管理員密碼庫，故無法還原舊密碼（但管理員仍可直接刪除此存檔）。
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1.5">
                  請輸入管理員主密碼以檢視
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={adminPassword}
                    onChange={(e) => {
                      setAdminPassword(e.target.value);
                      setError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleVerify();
                    }}
                    placeholder="輸入管理員主密碼..."
                    autoFocus
                    className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 bg-transparent border-0"
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              {error && (
                <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  <AlertTriangle size={14} />
                  <span>{error}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
          >
            關閉
          </button>
          {!revealedPin && !verifiedLegacy && (
            <button
              onClick={handleVerify}
              className="px-4 py-2 bg-slate-800 hover:bg-black text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
            >
              <KeyRound size={14} />
              驗證並查詢
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface SaveFormModalProps {
  mode: 'create' | 'edit';
  initialName?: string;
  initialCreatorShort?: string;
  teacherList?: string[];
  teacherDetails?: Record<string, { job: string; short: string }>;
  onSubmit: (name: string, pin: string, creator?: UserIdentity) => void;
  onClose: () => void;
}

export const SaveFormModal: React.FC<SaveFormModalProps> = ({
  mode,
  initialName = '',
  initialCreatorShort = '',
  teacherList = [],
  teacherDetails = {},
  onSubmit,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [creatorShort, setCreatorShort] = useState(initialCreatorShort);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [changePin, setChangePin] = useState(mode === 'create');
  const [error, setError] = useState('');

  const hasImportedRoster = teacherList.length > 0;
  const creatorMatch = matchTeacherByShortName(
    creatorShort,
    teacherList,
    teacherDetails
  );

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('請輸入存檔名稱');
      return;
    }
    if (mode === 'create') {
      if (!hasImportedRoster) {
        setError('請先於「人手分配」頁匯入教師總表，才可核對建立人簡稱並儲存。');
        return;
      }
      if (!creatorShort.trim()) {
        setError('請輸入建立人簡稱');
        return;
      }
      if (!creatorMatch.matched) {
        setError(
          `簡稱「${creatorShort.trim()}」未能對應匯入總表內的任何教師，不準儲存。`
        );
        return;
      }
    }
    if (changePin) {
      if (!isValidPin(pin)) {
        setError('請設定 4 位數字密碼（例如 1234）');
        return;
      }
      if (pin !== confirmPin) {
        setError('兩次輸入的密碼不一致');
        return;
      }
    }
    onSubmit(
      trimmed,
      changePin ? pin : '',
      mode === 'create'
        ? {
            short: creatorMatch.short,
            fullName: creatorMatch.fullNames[0] || creatorMatch.short,
          }
        : undefined
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
            <KeyRound size={18} className="text-indigo-600" />
            {mode === 'create' ? '建立新存檔（建立人核對＋4位密碼）' : '修改存檔資料'}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 rounded-full text-slate-500 bg-transparent border-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {mode === 'create' && !hasImportedRoster && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs font-bold text-red-700 flex items-start gap-2">
              <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
              <span>
                尚未匯入教師總表！請先前往「人手分配」頁匯入總表 CSV，系統核對建立人簡稱後才可建立存檔。
              </span>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1.5">
              存檔名稱
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="例如：2026 下學期課程周（正式版）"
              autoFocus
              className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600 focus:bg-indigo-50/40 transition-colors"
            />
          </div>

          {mode === 'create' && (
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1.5">
                建立人簡稱（必填・須對應已匯入總表）
              </label>
              <input
                type="text"
                value={creatorShort}
                disabled={!hasImportedRoster}
                onChange={(e) => {
                  setCreatorShort(e.target.value);
                  setError('');
                }}
                placeholder="輸入你的 1 字教師簡稱..."
                className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600 focus:bg-indigo-50/40 transition-colors disabled:bg-slate-100 disabled:text-slate-400"
              />
              {hasImportedRoster && creatorShort.trim() && (
                <div
                  className={`mt-1.5 text-xs font-bold flex items-center gap-1 ${
                    creatorMatch.matched ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {creatorMatch.matched ? (
                    <>
                      <CheckCircle size={13} />
                      已核對總表：{creatorMatch.fullNames.join(' / ')}
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={13} />
                      簡稱無法對應匯入總表，不準儲存
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'edit' && (
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <input
                type="checkbox"
                checked={changePin}
                onChange={(e) => {
                  setChangePin(e.target.checked);
                  setError('');
                }}
                className="accent-indigo-600"
              />
              同時重設 4 位保護密碼
            </label>
          )}

          {changePin && (
            <>
              <PinInput
                label="設定 4 位數字密碼"
                value={pin}
                onChange={(val) => {
                  setPin(val);
                  setError('');
                }}
              />
              <PinInput
                label="再次確認 4 位密碼"
                value={confirmPin}
                onChange={(val) => {
                  setConfirmPin(val);
                  setError('');
                }}
                onEnter={handleSubmit}
              />
            </>
          )}

          {error && (
            <div className="flex items-center gap-2 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-slate-50 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-100"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={mode === 'create' && (!hasImportedRoster || !creatorMatch.matched)}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm ${
              mode === 'create' && (!hasImportedRoster || !creatorMatch.matched)
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            <Save size={14} />
            {mode === 'create' ? '儲存並鎖定' : '確認更新'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface SaveManagerModalProps {
  saves: SaveRecord[];
  activeSaveId: string | null;
  teacherList: string[];
  teacherDetails: Record<string, { job: string; short: string }>;
  currentUserShort?: string;
  isReadOnly?: boolean;
  onSaveToActive: () => void;
  onCreateSave: (name: string, pin: string, creator?: UserIdentity) => void;
  onLoadSave: (save: SaveRecord, identity?: UserIdentity) => void;
  onOverwriteSave: (save: SaveRecord) => void;
  onEditSaveMeta: (save: SaveRecord, newName: string, newPin: string) => void;
  onDeleteSave: (save: SaveRecord) => void;
  onClose: () => void;
}

export const SaveManagerModal: React.FC<SaveManagerModalProps> = ({
  saves,
  activeSaveId,
  teacherList,
  teacherDetails,
  currentUserShort = '',
  isReadOnly = false,
  onSaveToActive,
  onCreateSave,
  onLoadSave,
  onOverwriteSave,
  onEditSaveMeta,
  onDeleteSave,
  onClose,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'load' | 'overwrite' | 'edit';
    save: SaveRecord;
  } | null>(null);
  const [deletingSave, setDeletingSave] = useState<SaveRecord | null>(null);
  const [revealingPinSave, setRevealingPinSave] = useState<SaveRecord | null>(null);
  const [editingSave, setEditingSave] = useState<SaveRecord | null>(null);

  const activeSave = saves.find((s) => s.id === activeSaveId) || null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-5 border-b bg-slate-50 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <FolderOpen className="text-indigo-600" size={22} />
              存檔管理中心（建立人核對＋4位密碼保護）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              存檔包含：日期設定、年級與堂數、教師名單、已排除名單、人手編配表、地點分配及整合課表
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-200 rounded-full text-slate-500 bg-transparent border-0"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            {activeSave ? (
              <div className="flex items-center gap-2 text-indigo-900 font-bold">
                <CheckCircle size={15} className="text-green-600" />
                <span>目前使用存檔：{activeSave.name}</span>
                {isReadOnly && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px]">
                    唯讀模式
                  </span>
                )}
              </div>
            ) : (
              <div className="text-slate-600 font-bold">
                目前為未存檔的新設定（可建立新存檔保存目前所有進度）
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {activeSave && (
              <button
                onClick={onSaveToActive}
                disabled={isReadOnly}
                title={isReadOnly ? '唯讀模式中，請先按上方「接手編輯」' : undefined}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm ${
                  isReadOnly
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <Save size={14} />
                儲存至目前存檔
              </button>
            )}
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={14} />
              另存新檔
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/50">
          {saves.length === 0 ? (
            <div className="text-center py-14 border-2 border-dashed border-slate-200 rounded-xl bg-white">
              <Lock className="mx-auto text-slate-300 mb-3" size={40} />
              <p className="text-slate-500 font-bold text-sm">暫無任何存檔</p>
              <p className="text-slate-400 text-xs mt-1">
                點擊上方「另存新檔」，輸入建立人簡稱及 4 位密碼建立受保護存檔
              </p>
            </div>
          ) : (
            saves.map((save) => {
              const isCurrent = save.id === activeSaveId;
              return (
                <div
                  key={save.id}
                  className={`bg-white rounded-xl border p-4 transition-all shadow-sm ${
                    isCurrent
                      ? 'border-indigo-500 ring-2 ring-indigo-100'
                      : 'border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Lock size={15} className="text-indigo-600 flex-shrink-0" />
                        <span className="font-bold text-slate-800 text-base truncate">
                          {save.name}
                        </span>
                        {save.creatorShort && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-full">
                            建立人：{save.creatorShort}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-100 text-indigo-700 rounded-full">
                            使用中
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded font-medium">
                          <Calendar size={11} className="text-slate-400" />
                          {save.summary.startDate}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded font-medium">
                          <Clock size={11} className="text-slate-400" />
                          {save.summary.daysCount} 日 × {save.summary.periodsCount} 節
                        </span>
                        <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded font-medium">
                          {save.summary.selectedGrades.join(', ')}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-bold">
                          <Users size={11} />
                          {save.summary.teacherCount} 位教師
                        </span>
                        <span className="inline-flex items-center gap-1 bg-red-50 text-red-600 px-2 py-0.5 rounded font-bold">
                          <UserX size={11} />
                          已排除 {save.summary.excludedCount} 位
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 mt-1.5">
                        最後儲存：{formatSaveDate(save.updatedAt)}
                        {save.lastEditorShort ? `（由 ${save.lastEditorShort} 更新）` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => setPendingAction({ type: 'load', save })}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                      >
                        <FolderOpen size={13} />
                        讀取
                      </button>
                      <button
                        onClick={() => {
                          if (isCurrent) {
                            onSaveToActive();
                          } else {
                            setPendingAction({ type: 'overwrite', save });
                          }
                        }}
                        disabled={isCurrent && isReadOnly}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                          isCurrent && isReadOnly
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-amber-500 hover:bg-amber-600 text-white'
                        }`}
                      >
                        <Save size={13} />
                        覆蓋
                      </button>
                      <button
                        onClick={() => setRevealingPinSave(save)}
                        className="p-1.5 bg-slate-800 hover:bg-black text-amber-300 rounded-lg"
                        title="管理員查詢此存檔密碼"
                      >
                        <ShieldCheck size={14} />
                      </button>
                      <button
                        onClick={() => setPendingAction({ type: 'edit', save })}
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg"
                        title="改名或重設密碼"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        onClick={() => setDeletingSave(save)}
                        className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg"
                        title="刪除存檔（僅限建立人或管理員）"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {showCreateModal && (
        <SaveFormModal
          mode="create"
          initialCreatorShort={currentUserShort}
          teacherList={teacherList}
          teacherDetails={teacherDetails}
          onSubmit={(name, pin, creator) => {
            onCreateSave(name, pin, creator);
            setShowCreateModal(false);
          }}
          onClose={() => setShowCreateModal(false)}
        />
      )}

      {pendingAction && (
        <PinVerifyModal
          save={pendingAction.save}
          requireUserShort={pendingAction.type === 'load'}
          initialUserShort={currentUserShort}
          actionTitle={
            pendingAction.type === 'load'
              ? '讀取存檔'
              : pendingAction.type === 'overwrite'
              ? '覆蓋存檔'
              : '修改存檔設定'
          }
          actionDescription={
            pendingAction.type === 'load'
              ? '載入後將覆蓋目前畫面的設定與名單。'
              : pendingAction.type === 'overwrite'
              ? '將以目前的全部設定覆蓋此存檔。'
              : '請先輸入目前密碼以修改存檔名稱或重設密碼。'
          }
          confirmLabel="確認解鎖"
          onVerifySuccess={(identity) => {
            const { type, save } = pendingAction;
            setPendingAction(null);
            if (type === 'load') {
              onLoadSave(save, identity);
              onClose();
            } else if (type === 'overwrite') {
              onOverwriteSave(save);
            } else if (type === 'edit') {
              setEditingSave(save);
            }
          }}
          onClose={() => setPendingAction(null)}
        />
      )}

      {deletingSave && (
        <DeleteSaveVerifyModal
          save={deletingSave}
          onVerifySuccess={() => {
            const target = deletingSave;
            setDeletingSave(null);
            onDeleteSave(target);
          }}
          onClose={() => setDeletingSave(null)}
        />
      )}

      {revealingPinSave && (
        <AdminPinRevealModal
          save={revealingPinSave}
          onClose={() => setRevealingPinSave(null)}
        />
      )}

      {editingSave && (
        <SaveFormModal
          mode="edit"
          initialName={editingSave.name}
          onSubmit={(newName, newPin) => {
            onEditSaveMeta(editingSave, newName, newPin);
            setEditingSave(null);
          }}
          onClose={() => setEditingSave(null)}
        />
      )}
    </div>
  );
};
