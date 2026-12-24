import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { FileText, Upload, X } from 'lucide-react';
import { MOOD_MAP, SAMPLE_IMPORT_CSV } from '../data/seed';
import type { CsvPreviewRow } from '../types';
import { formatEpisodeReadout, parseCsvImport } from '../utils/archive';

interface CsvImportModalProps {
  onClose: () => void;
  onImportRows: (rows: CsvPreviewRow[]) => void;
}

export function CsvImportModal({ onClose, onImportRows }: CsvImportModalProps) {
  const [rawCsv, setRawCsv] = useState(SAMPLE_IMPORT_CSV);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const previewRows = useMemo(() => parseCsvImport(rawCsv), [rawCsv]);

  const readCsvFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawCsv(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readCsvFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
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
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="kiseki-glass relative z-10 w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-[24px] p-6 sm:p-7 flex flex-col gap-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#71717A]">
              Batch Import · MDL / MAL
            </p>
            <h2
              id="csv-modal-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Import{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                CSV list
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Drag and Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border border-dashed p-5 text-center transition-colors flex flex-col items-center gap-2.5 ${
            isDragging
              ? 'border-[#A78BFA]/60 bg-[#A78BFA]/[0.07]'
              : 'border-white/[0.14] bg-[#0B0B0F]/70'
          }`}
        >
          <Upload className="h-5 w-5 text-[#A78BFA]/85" strokeWidth={1.5} />
          <p className="text-[13px] text-[#E4E4E7]">
            Drop a MyDramaList or MyAnimeList CSV file here
          </p>
          <p className="kiseki-mono text-[10px] text-[#71717A]">
            Columns: Title, Original Title, Type, Watched, Total, Mood, Year, Rating
          </p>
          <div className="flex items-center gap-2 mt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readCsvFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] px-3.5 py-1.5 text-[11px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
            >
              Choose File
            </button>
            <button
              type="button"
              onClick={() => setRawCsv(SAMPLE_IMPORT_CSV)}
              className="rounded-full px-3.5 py-1.5 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
            >
              Load Sample Preview
            </button>
          </div>
        </div>

        {/* Raw CSV Editor */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="csv-textarea"
            className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#71717A]"
          >
            Editable CSV Buffer
          </label>
          <textarea
            id="csv-textarea"
            rows={4}
            value={rawCsv}
            onChange={(e) => setRawCsv(e.target.value)}
            className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] p-3 kiseki-mono text-[11px] leading-relaxed text-[#D4D4D8] focus:outline-none focus:border-[#A78BFA]/60"
          />
        </div>

        {/* Live Preview Table */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#71717A] inline-flex items-center gap-1.5">
              <FileText className="h-3 w-3" strokeWidth={1.5} />
              Preview ({previewRows.length} rows)
            </span>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F]/80 overflow-x-auto max-h-48">
            {previewRows.length === 0 ? (
              <p className="p-4 text-[12px] text-[#71717A] text-center">
                No valid CSV rows detected yet.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-white/[0.07] kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                    <th className="py-2.5 px-3 font-normal">Title</th>
                    <th className="py-2.5 px-3 font-normal">Type</th>
                    <th className="py-2.5 px-3 font-normal">Progress</th>
                    <th className="py-2.5 px-3 font-normal">Mood</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {previewRows.map((row, idx) => (
                    <tr key={`${row.title}-${idx}`}>
                      <td className="py-2 px-3 text-[#F4F4F5] font-medium">{row.title}</td>
                      <td className="py-2 px-3 text-[#A1A1AA]">{row.kind}</td>
                      <td className="py-2 px-3 kiseki-mono text-[11px] text-[#A1A1AA]">
                        {formatEpisodeReadout(row.episodesWatched, row.totalEpisodes)}
                      </td>
                      <td className="py-2 px-3 text-[#D4D4D8]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: MOOD_MAP[row.mood].accentHex }}
                          />
                          {MOOD_MAP[row.mood].shortLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-[12px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={previewRows.length === 0}
            onClick={() => {
              onImportRows(previewRows);
              onClose();
            }}
            className="rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-40 text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer"
          >
            Import {previewRows.length} Entries
          </button>
        </div>
      </motion.div>
    </div>
  );
}
