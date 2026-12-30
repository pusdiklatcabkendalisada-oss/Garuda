import { useEffect } from 'react';
import { AlertCircle, Download, ExternalLink, FileText, Loader2, X } from 'lucide-react';
import { formatFileSize } from '../data/roleConfig';
import type { ResolvedEvidencePreview } from '../lib/evidenceStorage';

interface EvidencePreviewModalProps {
  title: string;
  subtitle?: string;
  loading: boolean;
  error: string | null;
  preview: ResolvedEvidencePreview | null;
  onClose: () => void;
}

export function EvidencePreviewModal({
  title,
  subtitle,
  loading,
  error,
  preview,
  onClose,
}: EvidencePreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isImage = Boolean(preview && preview.fileType.startsWith('image/'));
  const isPdf = Boolean(
    preview &&
      (preview.fileType === 'application/pdf' ||
        preview.fileName.toLowerCase().endsWith('.pdf'))
  );

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${title}`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3 shrink-0 bg-stone-50">
          <div className="min-w-0">
            <div className="text-sm font-bold text-stone-900 truncate">{title}</div>
            <div className="text-[11px] text-stone-500 truncate mt-0.5 font-mono">
              {preview
                ? `${preview.fileName} · ${formatFileSize(preview.fileSize)}`
                : subtitle || 'Memuat informasi berkas...'}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {preview && (
              <>
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tab Baru</span>
                </a>
                <a
                  href={preview.url}
                  download={preview.fileName}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#231A16] text-white hover:bg-[#3B2E28]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Unduh</span>
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-stone-100 flex items-center justify-center min-h-[340px] p-3 sm:p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2.5 text-stone-600 text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-amber-800" />
              <span>Mengunduh berkas dari Cloud Firestore...</span>
            </div>
          ) : error ? (
            <div className="max-w-md bg-white border border-amber-200 rounded-xl p-5 text-center space-y-2.5">
              <AlertCircle className="w-8 h-8 text-amber-700 mx-auto" />
              <div className="text-sm font-semibold text-stone-900">Berkas Belum Dapat Dibuka</div>
              <p className="text-xs text-stone-600 leading-relaxed">{error}</p>
            </div>
          ) : preview && isImage ? (
            <img
              src={preview.url}
              alt={preview.fileName}
              className="max-w-full max-h-[75vh] object-contain rounded-lg border border-stone-200 bg-white shadow-sm"
            />
          ) : preview && isPdf ? (
            <iframe
              src={preview.url}
              title={preview.fileName}
              className="w-full h-[74vh] rounded-lg border border-stone-200 bg-white"
            />
          ) : preview ? (
            <div className="max-w-md bg-white border border-stone-200 rounded-xl p-6 text-center space-y-3">
              <FileText className="w-10 h-10 text-stone-500 mx-auto" />
              <div className="text-sm font-semibold text-stone-900 break-all">
                {preview.fileName}
              </div>
              <p className="text-xs text-stone-500">
                Format berkas ini tidak dapat ditampilkan langsung di layar. Gunakan tombol di atas
                untuk membuka di tab baru atau mengunduhnya.
              </p>
              <a
                href={preview.url}
                download={preview.fileName}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28]"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Berkas
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
