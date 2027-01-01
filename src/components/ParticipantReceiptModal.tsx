import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  X,
} from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { formatTanggalIdPanjang, SOP_DATA } from '../data/sopData';
import { downloadRegistrationReceiptPdf } from '../lib/registrationReceiptPdf';
import type { AppSettings, Participant } from '../types';

interface ParticipantReceiptModalProps {
  participant: Participant;
  appSettings?: AppSettings;
  justRegistered?: boolean;
  onRegisterAnother?: () => void;
  onClose: () => void;
}

function countFiles(p: Participant): number {
  let total = 0;
  for (const ev of Object.values(p.adminEvaluations || {})) {
    if (ev?.uploadedFiles && ev.uploadedFiles.length > 0) {
      total += ev.uploadedFiles.length;
    } else if (ev?.fileUploaded) {
      total += 1;
    }
  }
  return total;
}

export function ParticipantReceiptModal({
  participant,
  appSettings = DEFAULT_APP_SETTINGS,
  justRegistered = false,
  onRegisterAnother,
  onClose,
}: ParticipantReceiptModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [error, setError] = useState('');

  const sopColor = SOP_DATA[participant.golongan]?.headerColor || '#231A16';
  const totalFiles = countFiles(participant);

  async function handleDownloadPdf() {
    if (downloading) return;
    setDownloading(true);
    setError('');
    try {
      const fileName = await downloadRegistrationReceiptPdf(participant, appSettings);
      setDownloadedFile(fileName);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat file PDF bukti pendaftaran. Silakan coba lagi.'
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-4 bg-[#231A16] text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0 mt-0.5">
              {justRegistered ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-300" />
              ) : (
                <FileText className="w-4 h-4 text-amber-200" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold leading-snug">
                {justRegistered
                  ? 'Pendaftaran Peserta Berhasil!'
                  : 'Bukti Pendaftaran Peserta'}
              </h2>
              <p className="text-xs text-stone-300 mt-0.5">
                Unduh bukti pendaftaran resmi dalam format PDF sebagai arsip Gudep &amp; peserta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Card Preview */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50/70">
            <div className="px-4 py-3 bg-white border-b border-stone-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={appSettings.logoUrl || DEFAULT_APP_SETTINGS.logoUrl}
                  alt={`Logo ${appSettings.appName}`}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 object-contain rounded-full border border-stone-200 bg-[#FAF6EB] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-500 truncate">
                    {appSettings.organizationName}
                  </div>
                  <div className="text-xs font-bold text-stone-900 truncate">
                    {appSettings.appName} · Bukti Pendaftaran
                  </div>
                </div>
              </div>
              <span
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-white shrink-0"
                style={{ backgroundColor: sopColor }}
              >
                {participant.golongan}
              </span>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-white border border-stone-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold text-stone-500">
                    No. Registrasi (Permanen)
                  </div>
                  <div className="font-mono text-base font-bold text-stone-900 tabular-nums mt-0.5">
                    {participant.noRegistrasi}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-stone-500">Tanggal Daftar</div>
                  <div className="font-semibold text-stone-800 mt-0.5">
                    {formatTanggalIdPanjang(participant.tanggalDaftar)}
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[11.5px] bg-white p-3.5 rounded-lg border border-stone-200">
                <div>
                  <dt className="text-stone-500">Nama Peserta</dt>
                  <dd className="font-bold text-stone-900">{participant.namaLengkap}</dd>
                </div>
                <div>
                  <dt className="text-stone-500">Jenis Kelamin</dt>
                  <dd className="font-medium text-stone-800">
                    {participant.gender === 'Putri' ? 'Putri (P)' : 'Putra (L)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">NTA / KTA</dt>
                  <dd className="font-mono font-medium text-stone-800">
                    {participant.ntaKta || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Tempat, Tgl Lahir</dt>
                  <dd className="font-medium text-stone-800">
                    {participant.tempatLahir || '-'},{' '}
                    {participant.tanggalLahir
                      ? formatTanggalIdPanjang(participant.tanggalLahir)
                      : '-'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-stone-500">Pangkalan / Gudep / Kwarran</dt>
                  <dd className="font-medium text-stone-800">
                    {participant.namaPangkalan} · Gudep {participant.gudepNomor} · Kwarran{' '}
                    {participant.kwarran}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Pembina Gudep</dt>
                  <dd className="font-medium text-stone-800">{participant.namaPembina || '-'}</dd>
                </div>
                <div>
                  <dt className="text-stone-500">Berkas Terunggah</dt>
                  <dd className="font-semibold text-emerald-800">{totalFiles} file terlampir</dd>
                </div>
              </dl>
            </div>
          </div>

          {downloadedFile && (
            <div className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate">
                File berhasil diunduh: <strong className="font-mono">{downloadedFile}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            {justRegistered && onRegisterAnother && (
              <button
                type="button"
                onClick={onRegisterAnother}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Daftarkan Lainnya
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Menyiapkan PDF...' : 'Unduh Bukti PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
