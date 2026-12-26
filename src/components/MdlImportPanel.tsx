import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  matchMdlEntriesWithTmdb,
  parseMdlCsv,
  parseMdlSmartPaste,
  type MdlMatchProgress,
  type MdlResolvedEntry,
} from '../utils/mdl';

interface MdlImportPanelProps {
  onImportMdlEntries: (resolved: MdlResolvedEntry[]) => {
    added: number;
    updated: number;
    unmatched: number;
    sampleTitles: string[];
  };
  onFlashError?: (message: string) => void;
}

interface MdlSummary {
  heading: string;
  detail: string;
  sampleTitles: string[];
}

export function MdlImportPanel({
  onImportMdlEntries,
  onFlashError,
}: MdlImportPanelProps) {
  const [rawCsv, setRawCsv] = useState('');
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [activeInput, setActiveInput] = useState<'csv' | 'paste'>('paste');
  const [includeDropped, setIncludeDropped] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [isMatching, setIsMatching] = useState(false);
  const [progress, setProgress] = useState<MdlMatchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<MdlSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const parsed = useMemo(() => {
    if (activeInput === 'csv' && rawCsv.trim()) {
      return parseMdlCsv(rawCsv, includeDropped);
    }
    if (pasteText.trim()) {
      return parseMdlSmartPaste(pasteText, includeDropped);
    }
    if (rawCsv.trim()) {
      return parseMdlCsv(rawCsv, includeDropped);
    }
    return { entries: [], droppedCount: 0, source: 'paste' as const };
  }, [activeInput, rawCsv, pasteText, includeDropped]);

  const counts = useMemo(() => {
    let watching = 0;
    let completed = 0;
    let planned = 0;
    let dropped = 0;
    for (const entry of parsed.entries) {
      if (entry.status === 'watching') watching += 1;
      else if (entry.status === 'completed') completed += 1;
      else if (entry.status === 'dropped') dropped += 1;
      else planned += 1;
    }
    return { watching, completed, planned, dropped };
  }, [parsed.entries]);

  const handleReadCsvFile = (file: File) => {
    setError(null);
    setSummary(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const testParse = parseMdlCsv(content, includeDropped);
      if (testParse.entries.length === 0 && testParse.droppedCount === 0) {
        const msg =
          'No drama rows detected in this CSV. Check that it includes a Title header.';
        setError(msg);
        onFlashError?.(msg);
        return;
      }
      setRawCsv(content);
      setCsvFileName(file.name);
      setActiveInput('csv');
    };
    reader.onerror = () => {
      const msg = 'Could not read the selected CSV file.';
      setError(msg);
      onFlashError?.(msg);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleReadCsvFile(file);
  };

  const handleMatchAndImport = async () => {
    setError(null);
    setSummary(null);
    if (parsed.entries.length === 0) {
      setError('Upload a MyDramaList CSV or paste drama titles first.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsMatching(true);
    setProgress({
      current: 0,
      total: parsed.entries.length,
      title: parsed.entries[0].title,
      matchedCount: 0,
    });

    const outcome = await matchMdlEntriesWithTmdb(parsed.entries, {
      signal: controller.signal,
      delayMs: 240,
      onProgress: (p) => setProgress(p),
    });

    if (outcome.aborted) {
      setIsMatching(false);
      setProgress(null);
      return;
    }

    setIsMatching(false);
    setProgress(null);

    const mergeSummary = onImportMdlEntries(outcome.resolved);
    const dramaWord = mergeSummary.added === 1 ? 'drama' : 'dramas';
    const updatedPart =
      mergeSummary.updated > 0 ? `, updated ${mergeSummary.updated}` : '';
    const extraNotes: string[] = [];
    if (mergeSummary.unmatched > 0) {
      extraNotes.push(`${mergeSummary.unmatched} without TMDB match added locally`);
    }
    if (outcome.missingKey) {
      extraNotes.push('TMDB API key not configured');
    }

    setSummary({
      heading: `Added ${mergeSummary.added} new ${dramaWord}${updatedPart}`,
      detail:
        extraNotes.length > 0
          ? `Imported from MyDramaList (${extraNotes.join(' · ')}). Existing quotes, moods, and reflections stayed intact.`
          : 'Matched with TMDB and synced into your archive. Background Airing Radar updates started for active dramas.',
      sampleTitles: mergeSummary.sampleTitles,
    });
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsMatching(false);
    setProgress(null);
  };

  const progressPercent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-4" role="tabpanel" aria-label="Import from MDL">
      {/* Option 1: CSV Upload */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-[12px] border border-dashed p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          isDragging
            ? 'border-[#A78BFA]/60 bg-[#A78BFA]/[0.08]'
            : activeInput === 'csv' && csvFileName
              ? 'border-[#A78BFA]/40 bg-[#A78BFA]/[0.05]'
              : 'border-white/[0.14] bg-[#0B0B0F]/60'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <FileSpreadsheet
            className="h-4 w-4 text-[#A78BFA] shrink-0 mt-0.5"
            strokeWidth={1.6}
          />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[#F4F4F5] truncate">
              {csvFileName ? csvFileName : '1. Upload MyDramaList CSV (.csv)'}
            </p>
            <p className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-0.5">
              Auto-detects Title, Status, Score, Episodes Seen &amp; Country
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          aria-label="Choose MyDramaList CSV file"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleReadCsvFile(file);
            e.target.value = '';
          }}
        />

        <div className="flex items-center gap-2 shrink-0">
          {csvFileName && (
            <button
              type="button"
              onClick={() => {
                setRawCsv('');
                setCsvFileName(null);
                if (pasteText.trim()) setActiveInput('paste');
              }}
              className="text-[11px] text-[#9CA3AF] hover:text-[#F4F4F5] px-2 py-1 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={isMatching}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] px-3.5 py-1.5 text-[11.5px] font-medium text-[#F4F4F5] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={1.6} />
            Choose CSV
          </button>
        </div>
      </div>

      {/* Option 2: Smart Paste Textarea */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="mdl-smart-paste-input"
            className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
          >
            2. Smart Paste (MDL List Rows or One Title Per Line)
          </label>
          {pasteText.trim() && (
            <button
              type="button"
              onClick={() => setPasteText('')}
              className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <textarea
          id="mdl-smart-paste-input"
          rows={4}
          value={pasteText}
          disabled={isMatching}
          onChange={(e) => {
            setPasteText(e.target.value);
            if (e.target.value.trim()) setActiveInput('paste');
            if (error) setError(null);
            if (summary) setSummary(null);
          }}
          placeholder={'Crash Landing on You\nThe Rational Life 12/35\nGoblin (2016) 16/16 Completed'}
          className="w-full rounded-[12px] bg-[#0B0B0F] border border-white/[0.12] px-3.5 py-2.5 text-[12.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/70 resize-y min-h-[104px]"
        />
      </div>

      {/* Dropped Toggle + Preview Count Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-white/[0.07] bg-[#0B0B0F]/65 px-3.5 py-2.5">
        <label className="inline-flex items-center gap-2 text-[12px] text-[#D4D4D8] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeDropped}
            disabled={isMatching}
            onChange={(e) => setIncludeDropped(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[#A78BFA] cursor-pointer"
          />
          <span>
            Include Dropped
            {parsed.droppedCount > 0 ? ` (${parsed.droppedCount})` : ''}
          </span>
        </label>

        <div className="text-right">
          <span
            data-testid="mdl-preview-count"
            className="kiseki-mono text-[10.5px] uppercase tracking-[0.12em] text-[#F4F4F5]"
          >
            Found {parsed.entries.length}{' '}
            {parsed.entries.length === 1 ? 'drama' : 'dramas'}
          </span>
          {parsed.entries.length > 0 && (
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.1em] text-[#9CA3AF] block sm:inline sm:ml-2">
              {counts.watching}W · {counts.completed}C · {counts.planned}B
              {counts.dropped > 0 ? ` · ${counts.dropped}D` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Status Mapping Reference */}
      <p className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF]">
        Watching → Watching · Completed → Completed · Plan to Watch / On-Hold → Backlog ·
        Dropped {includeDropped ? 'included' : 'skipped'}
      </p>

      {/* Progress Bar during Throttled TMDB Matching */}
      {isMatching && progress && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[10px] border border-[#A78BFA]/30 bg-[#A78BFA]/[0.07] px-3.5 py-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2 text-[12px] text-[#E4E4E7]">
            <span className="inline-flex items-center gap-2 min-w-0">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A78BFA] shrink-0" />
              <span className="truncate">
                Matching {progress.current} / {progress.total} · {progress.title}
              </span>
            </span>
            <button
              type="button"
              onClick={handleCancel}
              className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF] hover:text-[#F4F4F5] shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#A78BFA] transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Action Button */}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isMatching || parsed.entries.length === 0}
          onClick={() => void handleMatchAndImport()}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-45 text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          {isMatching ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
              Matching TMDB…
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.8} />
              Match &amp; Import
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[10px] border border-rose-400/30 bg-rose-500/[0.08] px-3.5 py-3 flex items-start gap-2.5 text-[12.5px] text-rose-200"
        >
          <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" strokeWidth={1.6} />
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <div
          role="status"
          className="rounded-[12px] border border-[#A78BFA]/30 bg-[#A78BFA]/[0.07] p-4 flex items-start gap-2.5"
        >
          <CheckCircle2 className="h-4 w-4 text-[#A78BFA] shrink-0 mt-0.5" strokeWidth={1.6} />
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-[#F4F4F5]">{summary.heading}</p>
            <p className="text-[12px] text-[#D4D4D8]/85 mt-0.5">{summary.detail}</p>
            {summary.sampleTitles.length > 0 && (
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-2 truncate">
                Included: {summary.sampleTitles.join(' · ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Honest Note */}
      <p className="text-[11.5px] text-[#9CA3AF] border-t border-white/[0.06] pt-3 leading-relaxed">
        MyDramaList has no public API, so paste your list or upload a CSV to match automatically
        with TMDB.
      </p>
    </div>
  );
}
