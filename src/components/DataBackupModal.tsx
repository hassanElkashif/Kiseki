import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Upload,
  UserSearch,
  X,
} from 'lucide-react';
import type { AniListAuthState, AppState } from '../types';
import { formatIndex } from '../utils/archive';
import {
  fetchAniListUserCollection,
  type AniListCollectionEntry,
} from '../utils/anilist';
import {
  downloadBackupFile,
  mergeBackupState,
  parseAndValidateBackupJson,
  replaceBackupState,
} from '../utils/backup';
import type { MdlResolvedEntry } from '../utils/mdl';
import { MdlImportPanel } from './MdlImportPanel';

export type BackupModalTab = 'backup' | 'anilist' | 'mdl';

interface PendingBackupPreview {
  fileName: string;
  state: AppState;
  count: number;
  exportedAt?: string;
}

interface ImportSummary {
  heading: string;
  detail: string;
  sampleTitles?: string[];
}

interface DataBackupModalProps {
  currentState: AppState;
  initialTab?: BackupModalTab;
  aniListAuth?: AniListAuthState | null;
  onOpenSettings?: () => void;
  onDisconnectAniList?: () => void;
  onClose: () => void;
  onApplyBackupState: (nextState: AppState, toastMessage: string) => void;
  onImportAniListEntries: (
    entries: AniListCollectionEntry[],
    userName: string
  ) => { added: number; updated: number; skipped: number; sampleTitles: string[] };
  onImportMdlEntries: (
    resolved: MdlResolvedEntry[]
  ) => { added: number; updated: number; unmatched: number; sampleTitles: string[] };
  onFlashError?: (message: string) => void;
  onBackupExported?: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function DataBackupModal({
  currentState,
  initialTab = 'backup',
  aniListAuth,
  onOpenSettings,
  onDisconnectAniList,
  onClose,
  onApplyBackupState,
  onImportAniListEntries,
  onImportMdlEntries,
  onFlashError,
  onBackupExported,
}: DataBackupModalProps) {
  const [activeTab, setActiveTab] = useState<BackupModalTab>(initialTab);

  // Backup tab state
  const [isDragging, setIsDragging] = useState(false);
  const [exportedFile, setExportedFile] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<PendingBackupPreview | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AniList tab state
  const [userNameInput, setUserNameInput] = useState('');
  const [isLoadingAniList, setIsLoadingAniList] = useState(false);
  const [aniListError, setAniListError] = useState<string | null>(null);
  const [aniListSummary, setAniListSummary] = useState<ImportSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      abortRef.current?.abort();
    };
  }, [onClose]);

  const currentStats = useMemo(() => {
    let watching = 0;
    let completed = 0;
    let planned = 0;
    for (const s of currentState.shows) {
      if (s.status === 'watching') watching += 1;
      else if (s.status === 'completed') completed += 1;
      else planned += 1;
    }
    return { total: currentState.shows.length, watching, completed, planned };
  }, [currentState.shows]);

  const pendingStats = useMemo(() => {
    if (!pendingBackup) return null;
    let watching = 0;
    let completed = 0;
    let planned = 0;
    for (const s of pendingBackup.state.shows) {
      if (s.status === 'watching') watching += 1;
      else if (s.status === 'completed') completed += 1;
      else planned += 1;
    }
    return { watching, completed, planned };
  }, [pendingBackup]);

  const handleExport = () => {
    setBackupError(null);
    try {
      const filename = downloadBackupFile(currentState);
      setExportedFile(filename);
      onBackupExported?.();
    } catch {
      const message = 'Could not generate backup file. Please try again.';
      setBackupError(message);
      onFlashError?.(message);
    }
  };

  const handleReadJsonFile = (file: File) => {
    setBackupError(null);
    setExportedFile(null);
    setPendingBackup(null);

    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateBackupJson(raw);
      if (!result.ok) {
        setBackupError(result.error);
        onFlashError?.(result.error);
        return;
      }
      setPendingBackup({
        fileName: file.name,
        state: result.state,
        count: result.count,
        exportedAt: result.exportedAt,
      });
    };
    reader.onerror = () => {
      const message = 'Failed to read the selected file.';
      setBackupError(message);
      onFlashError?.(message);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleReadJsonFile(file);
  };

  const handleConfirmMerge = () => {
    if (!pendingBackup) return;
    const { state: merged, added, updated } = mergeBackupState(
      currentState,
      pendingBackup.state
    );
    const message = `Backup merged · +${added} new, ${updated} updated`;
    onApplyBackupState(merged, message);
    setPendingBackup(null);
    onClose();
  };

  const handleConfirmReplace = () => {
    if (!pendingBackup) return;
    const replaced = replaceBackupState(pendingBackup.state);
    const message = `Archive replaced · ${replaced.shows.length} titles restored`;
    onApplyBackupState(replaced, message);
    setPendingBackup(null);
    onClose();
  };

  const handleAniListSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAniListError(null);
    setAniListSummary(null);

    const trimmed = userNameInput.trim().replace(/^@/, '');
    if (!trimmed) {
      setAniListError('Enter a public AniList username first.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingAniList(true);
    const result = await fetchAniListUserCollection(trimmed, controller.signal);
    if (controller.signal.aborted) return;
    setIsLoadingAniList(false);

    if (!result.ok) {
      setAniListError(result.message);
      return;
    }

    const summary = onImportAniListEntries(result.entries, result.userName);
    const addedWord = summary.added === 1 ? 'show' : 'shows';
    const updatedPart =
      summary.updated > 0 ? `, updated ${summary.updated}` : '';
    const skippedPart =
      summary.skipped > 0
        ? ` · ${summary.skipped} unsupported skipped`
        : '';

    setAniListSummary({
      heading: `Added ${summary.added} new ${addedWord}${updatedPart}`,
      detail: `Synced from @${result.userName}${skippedPart}. Your dramas and custom notes remain intact.`,
      sampleTitles: summary.sampleTitles,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-backup-modal-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/82 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.985 }}
        transition={{ duration: 0.28, ease: EASE }}
        className="kiseki-glass relative z-10 w-full max-w-[640px] max-h-[90vh] overflow-y-auto rounded-[20px] p-6 sm:p-7 flex flex-col gap-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
              Archive Safety · データ管理
            </p>
            <h2
              id="data-backup-modal-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Data &amp;{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                Backup
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Data and Backup modal"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Data management options"
          className="flex flex-wrap items-center gap-1 rounded-[18px] sm:rounded-full bg-[#0B0B0F] border border-white/[0.08] p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'backup'}
            onClick={() => setActiveTab('backup')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-[11.5px] sm:text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'backup'
                ? 'bg-white/[0.11] text-[#F4F4F5]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
            }`}
          >
            Backup (JSON)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'anilist'}
            onClick={() => setActiveTab('anilist')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-[11.5px] sm:text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'anilist'
                ? 'bg-white/[0.11] text-[#F4F4F5]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
            }`}
          >
            Import from AniList
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mdl'}
            onClick={() => setActiveTab('mdl')}
            className={`px-3 sm:px-4 py-1.5 rounded-full text-[11.5px] sm:text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'mdl'
                ? 'bg-white/[0.11] text-[#F4F4F5]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
            }`}
          >
            Import from MDL
          </button>
        </div>

        {activeTab === 'backup' ? (
          <div className="flex flex-col gap-5" role="tabpanel" aria-label="JSON Backup">
            {/* Export Block */}
            <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0B0F]/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-[#F4F4F5]">
                  Export complete archive
                </p>
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF] mt-1">
                  {formatIndex(currentStats.total)} titles · {currentStats.watching} watching ·{' '}
                  {currentStats.completed} completed · {currentStats.planned} backlog
                </p>
                <p className="text-[12px] text-[#9CA3AF] mt-1.5">
                  Includes pinned shows, mood stamps, progress, statuses, notes, and quotes.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
                Export JSON
              </button>
            </div>

            {exportedFile && (
              <div
                role="status"
                className="rounded-[10px] border border-[#A78BFA]/25 bg-[#A78BFA]/[0.07] px-3.5 py-2.5 flex items-center gap-2.5 text-[12px] text-[#E4E4E7]"
              >
                <CheckCircle2 className="h-4 w-4 text-[#A78BFA] shrink-0" strokeWidth={1.6} />
                <span className="truncate">
                  Downloaded <span className="kiseki-mono text-[11px]">{exportedFile}</span>
                </span>
              </div>
            )}

            {/* Import Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-[12px] border border-dashed p-5 text-center transition-colors flex flex-col items-center gap-2.5 ${
                isDragging
                  ? 'border-[#A78BFA]/60 bg-[#A78BFA]/[0.08]'
                  : 'border-white/[0.14] bg-[#0B0B0F]/60'
              }`}
            >
              <Upload className="h-5 w-5 text-[#A78BFA]/85" strokeWidth={1.5} />
              <p className="text-[13px] text-[#E4E4E7]">
                Restore from a Kiseki backup file
              </p>
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                Drop a .json file here or choose from disk
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                aria-label="Choose Kiseki backup JSON file"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleReadJsonFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] px-4 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
              >
                Import Backup (.json)
              </button>
            </div>

            {/* Inline Error State */}
            {backupError && (
              <div
                role="alert"
                className="rounded-[10px] border border-rose-400/30 bg-rose-500/[0.08] px-3.5 py-3 flex items-start gap-2.5 text-[12.5px] text-rose-200"
              >
                <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" strokeWidth={1.6} />
                <span>{backupError}</span>
              </div>
            )}

            {/* Confirmation Preview Card */}
            {pendingBackup && pendingStats && (
              <div className="rounded-[12px] border border-[#A78BFA]/35 bg-[#121218] p-4 sm:p-5 flex flex-col gap-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#A78BFA]">
                      Backup Verified
                    </p>
                    <p className="text-[15px] font-medium text-[#F4F4F5] mt-1">
                      Found {pendingBackup.count}{' '}
                      {pendingBackup.count === 1 ? 'title' : 'titles'}. Merge or Replace?
                    </p>
                    <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-1">
                      {pendingBackup.fileName} · {pendingStats.watching} watching ·{' '}
                      {pendingStats.completed} completed · {pendingStats.planned} backlog
                      {pendingBackup.exportedAt
                        ? ` · Saved ${pendingBackup.exportedAt.slice(0, 10)}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setPendingBackup(null)}
                    className="rounded-full px-3.5 py-1.5 text-[12px] font-medium text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReplace}
                    className="rounded-full border border-white/[0.14] bg-white/[0.06] hover:bg-white/[0.12] px-4 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
                  >
                    Replace Archive
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmMerge}
                    className="rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer"
                  >
                    Merge Into Archive
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'anilist' ? (
          <div className="flex flex-col gap-5" role="tabpanel" aria-label="Import from AniList">
            <form onSubmit={handleAniListSubmit} className="flex flex-col gap-3">
              <label
                htmlFor="anilist-username-input"
                className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
              >
                Public AniList Username
              </label>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <UserSearch
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]"
                    strokeWidth={1.5}
                  />
                  <input
                    id="anilist-username-input"
                    type="text"
                    value={userNameInput}
                    onChange={(e) => {
                      setUserNameInput(e.target.value);
                      if (aniListError) setAniListError(null);
                    }}
                    placeholder="Enter AniList username"
                    autoComplete="off"
                    className="w-full rounded-full bg-[#0B0B0F] border border-white/[0.12] pl-10 pr-4 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/70"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoadingAniList}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-55 text-[#08080A] px-5 py-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoadingAniList ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                      Importing…
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} />
                      Fetch &amp; Import
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-[10px] border border-white/[0.06] bg-[#0B0B0F]/60 px-3.5 py-2.5 space-y-1">
                <p className="text-[12px] text-[#D4D4D8]">
                  No login or API key needed — pulls public anime lists directly from AniList.
                </p>
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF]">
                  Current / Repeating → Watching · Completed → Completed · Planning → Backlog ·
                  Paused → Paused · Dropped → Dropped
                </p>
              </div>
            </form>

            {aniListError && (
              <div
                role="alert"
                className="rounded-[10px] border border-rose-400/30 bg-rose-500/[0.08] px-3.5 py-3 flex items-start gap-2.5 text-[12.5px] text-rose-200"
              >
                <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" strokeWidth={1.6} />
                <span>{aniListError}</span>
              </div>
            )}

            {aniListSummary && (
              <div
                role="status"
                className="rounded-[12px] border border-[#A78BFA]/30 bg-[#A78BFA]/[0.07] p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="h-4.5 w-4.5 text-[#A78BFA] shrink-0 mt-0.5"
                    strokeWidth={1.6}
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#F4F4F5]">
                      {aniListSummary.heading}
                    </p>
                    <p className="text-[12px] text-[#D4D4D8]/85 mt-0.5">
                      {aniListSummary.detail}
                    </p>
                    {aniListSummary.sampleTitles && aniListSummary.sampleTitles.length > 0 && (
                      <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-2 truncate">
                        Included: {aniListSummary.sampleTitles.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <p className="text-[11.5px] text-[#9CA3AF]">
              Existing anime entries are deduplicated and updated with your latest progress and
              status while preserving custom quotes, moods, reflections, and all K-Drama/C-Drama
              entries.
            </p>

            {/* Optional Two-Way OAuth Sync Card */}
            <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0B0F]/75 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Link2 className="h-4 w-4 text-[#A78BFA] shrink-0" strokeWidth={1.6} />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#F4F4F5]">
                    {aniListAuth
                      ? `Two-Way Sync Active · @${aniListAuth.user?.name || 'AniList'}`
                      : 'Want automatic two-way sync?'}
                  </p>
                  <p className="text-[11.5px] text-[#9CA3AF]">
                    {aniListAuth
                      ? 'Changes to episodes, status, and scores push automatically.'
                      : 'Connect your AniList OAuth Client ID inside Settings (optional).'}
                  </p>
                </div>
              </div>

              {aniListAuth ? (
                <button
                  type="button"
                  onClick={onDisconnectAniList}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] hover:border-rose-400/45 hover:text-rose-300 px-3 py-1.5 text-[11.5px] font-medium text-[#E4E4E7] transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings?.();
                  }}
                  className="rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] px-3.5 py-1.5 text-[11.5px] font-medium text-[#F4F4F5] transition-colors cursor-pointer shrink-0"
                >
                  Configure OAuth
                </button>
              )}
            </div>
          </div>
        ) : (
          <MdlImportPanel
            onImportMdlEntries={onImportMdlEntries}
            onFlashError={onFlashError}
          />
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-1.5 text-[12px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}
