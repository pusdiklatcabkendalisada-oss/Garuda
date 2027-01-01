import { useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Printer, ShieldCheck, X } from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { formatTanggalIdPanjang } from '../data/sopData';
import type {
  AppSettings,
  GudepBaValidasiRecord,
  GudepBaValidasiSnapshotItem,
  Participant,
} from '../types';

interface BaValidasiModalProps {
  existingRecord: GudepBaValidasiRecord | null;
  previewMeta?: {
    nomorBa: string;
    batchCode?: string;
    kwarran: string;
    gudepNomor: string;
    namaPangkalan: string;
    printedByName: string;
    participants: Participant[];
  };
  appSettings?: AppSettings;
  isAdminViewing?: boolean;
  onConfirmSealAndLock?: () => Promise<GudepBaValidasiRecord>;
  onUnlockByAdmin?: (record: GudepBaValidasiRecord) => Promise<void>;
  onClose: () => void;
}

function triggerBaPrint() {
  document.body.classList.add('printing-ba-validasi');
  const cleanup = () => {
    document.body.classList.remove('printing-ba-validasi');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1500);
  }, 80);
}

export function BaValidasiModal({
  existingRecord,
  previewMeta,
  appSettings = DEFAULT_APP_SETTINGS,
  isAdminViewing = false,
  onConfirmSealAndLock,
  onUnlockByAdmin,
  onClose,
}: BaValidasiModalProps) {
  const [sealedRecord, setSealedRecord] = useState<GudepBaValidasiRecord | null>(existingRecord);
  const [sealing, setSealing] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState('');

  const isSealed = Boolean(sealedRecord?.locked);
  const nomorBa = sealedRecord?.nomorBa || previewMeta?.nomorBa || '-';
  const batchCode = sealedRecord?.batchCode || previewMeta?.batchCode || '-';
  const kwarran = sealedRecord?.kwarran || previewMeta?.kwarran || '-';
  const gudepNomor = sealedRecord?.gudepNomor || previewMeta?.gudepNomor || '-';
  const namaPangkalan = sealedRecord?.namaPangkalan || previewMeta?.namaPangkalan || '-';
  const printedByName = sealedRecord?.printedByName || previewMeta?.printedByName || '-';
  const printedAtIso = sealedRecord?.printedAt || new Date().toISOString();

  const snapshotRows: GudepBaValidasiSnapshotItem[] = sealedRecord
    ? sealedRecord.participantsSnapshot
    : (previewMeta?.participants || []).map((p) => ({
        noRegistrasi: p.noRegistrasi,
        namaLengkap: p.namaLengkap,
        gender: p.gender,
        golongan: p.golongan,
        ntaKta: p.ntaKta,
        tempatLahir: p.tempatLahir,
        tanggalLahir: p.tanggalLahir,
        namaPembina: p.namaPembina,
        noHpPembina: p.noHpPembina,
      }));

  const countByGolongan = {
    Siaga: snapshotRows.filter((r) => r.golongan === 'Siaga').length,
    Penggalang: snapshotRows.filter((r) => r.golongan === 'Penggalang').length,
    Penegak: snapshotRows.filter((r) => r.golongan === 'Penegak').length,
    Pandega: snapshotRows.filter((r) => r.golongan === 'Pandega').length,
  };

  async function handleSealAndPrint() {
    if (isSealed) {
      triggerBaPrint();
      return;
    }
    if (!onConfirmSealAndLock) {
      triggerBaPrint();
      return;
    }
    if (snapshotRows.length === 0) {
      setError('Belum ada peserta pada Gugus Depan ini untuk disahkan dalam BA Validasi.');
      return;
    }
    setError('');
    setSealing(true);
    try {
      const saved = await onConfirmSealAndLock();
      setSealedRecord(saved);
      triggerBaPrint();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengesahkan & mengunci BA Validasi Data Peserta ke Cloud Firestore.'
      );
    } finally {
      setSealing(false);
    }
  }

  async function handleUnlock() {
    if (!sealedRecord || !onUnlockByAdmin) return;
    setError('');
    setUnlocking(true);
    try {
      await onUnlockByAdmin(sealedRecord);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membuka kunci BA Validasi Gudep.'
      );
    } finally {
      setUnlocking(false);
    }
  }

  const formattedTimestamp = new Date(printedAtIso).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Modal Controls */}
        <div className="no-print px-5 py-3.5 border-b border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isSealed ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                BA Validasi Disahkan & Edit Terkunci
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                Konfirmasi Pengesahan BA Validasi Online
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning / Info Banner */}
        <div className="no-print px-5 pt-4 space-y-2">
          {!isSealed && !isAdminViewing && (
            <div className="px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950 leading-relaxed">
              <strong>Perhatian penting:</strong> Periksa kembali seluruh data peserta Gugus Depan
              Anda di bawah ini sebelum mencetak. Setelah menekan tombol{' '}
              <strong>&ldquo;Sahkan &amp; Cetak BA Validasi&rdquo;</strong>, Berita Acara akan
              dikirim online ke Admin Kwarcab dan <strong>fitur Edit Data Peserta akan langsung terkunci otomatis</strong>.
            </div>
          )}
          {error && (
            <div className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Scrollable Document Area */}
        <div className="p-5 overflow-y-auto flex-1 bg-stone-100/70">
          <article className="ba-validasi-print-root bg-white border border-stone-300 max-w-[210mm] mx-auto p-6 sm:p-8 text-stone-900 space-y-5 shadow-sm">
            {/* Kop Surat */}
            <header className="flex items-center gap-4 pb-4 border-b-2 border-stone-900">
              <img
                src={appSettings.logoUrl || DEFAULT_APP_SETTINGS.logoUrl}
                alt={`Logo ${appSettings.appName}`}
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain shrink-0"
              />
              <div className="flex-1 text-center pr-0 sm:pr-12">
                <div className="text-[11px] font-semibold tracking-wider uppercase text-stone-700">
                  {appSettings.organizationName}
                </div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight uppercase mt-0.5">
                  Berita Acara Validasi Data Peserta
                </h1>
                <div className="text-xs font-medium text-stone-700">
                  {appSettings.appSubtitle} · {appSettings.appName}
                </div>
                <div className="text-[11px] font-mono text-stone-600 mt-1">
                  Nomor: {nomorBa}
                </div>
              </div>
            </header>

            {/* Metadata Gudep */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Nama Pangkalan</span>
                <span className="font-semibold">: {namaPangkalan}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Batch / Periode</span>
                <span className="font-mono font-semibold">: {batchCode}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Nomor Gugus Depan</span>
                <span className="font-semibold">: {gudepNomor}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Kwartir Ranting</span>
                <span className="font-semibold">: {kwarran}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Total Peserta</span>
                <span className="font-semibold">
                  : {snapshotRows.length} peserta (S:{countByGolongan.Siaga}, G:
                  {countByGolongan.Penggalang}, T:{countByGolongan.Penegak}, D:
                  {countByGolongan.Pandega})
                </span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 shrink-0 text-stone-600">Waktu Pengesahan</span>
                <span className="font-semibold">: {formattedTimestamp}</span>
              </div>
            </section>

            {/* Pernyataan */}
            <p className="text-xs leading-relaxed text-justify">
              Pada hari ini telah dilakukan <strong>Validasi Data Peserta secara online</strong>{' '}
              oleh pengelola akun Gugus Depan <strong>{gudepNomor}</strong> pangkalan{' '}
              <strong>{namaPangkalan}</strong> Kwartir Ranting <strong>{kwarran}</strong> melalui
              sistem <strong>{appSettings.appName}</strong>. Dengan dicetak dan disahkannya Berita
              Acara ini, kami menyatakan bahwa seluruh identitas peserta yang tercantum di bawah
              telah diperiksa kebenarannya sesuai dokumen resmi dan dikirimkan secara final kepada{' '}
              <strong>{appSettings.organizationName}</strong>.
            </p>

            {/* Tabel Peserta */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-stone-800 text-[10.5px]">
                <thead>
                  <tr className="bg-stone-100 text-stone-900">
                    <th className="border border-stone-800 px-2 py-1.5 text-center w-8">No</th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left whitespace-nowrap">
                      No. Registrasi
                    </th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left">Nama Lengkap</th>
                    <th className="border border-stone-800 px-1.5 py-1.5 text-center w-9">L/P</th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left whitespace-nowrap">
                      Golongan
                    </th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left whitespace-nowrap">
                      NTA / KTA
                    </th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left">
                      Tempat, Tgl Lahir
                    </th>
                    <th className="border border-stone-800 px-2 py-1.5 text-left">Pembina</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshotRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="border border-stone-800 px-3 py-4 text-center text-stone-500"
                      >
                        Tidak ada data peserta.
                      </td>
                    </tr>
                  ) : (
                    snapshotRows.map((row, idx) => (
                      <tr key={row.noRegistrasi || idx}>
                        <td className="border border-stone-800 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-stone-800 px-2 py-1 font-mono whitespace-nowrap">
                          {row.noRegistrasi}
                        </td>
                        <td className="border border-stone-800 px-2 py-1 font-semibold">
                          {row.namaLengkap}
                        </td>
                        <td className="border border-stone-800 px-1.5 py-1 text-center font-semibold">
                          {row.gender === 'Putri' ? 'P' : 'L'}
                        </td>
                        <td className="border border-stone-800 px-2 py-1 whitespace-nowrap">
                          {row.golongan}
                        </td>
                        <td className="border border-stone-800 px-2 py-1 font-mono whitespace-nowrap">
                          {row.ntaKta || '-'}
                        </td>
                        <td className="border border-stone-800 px-2 py-1">
                          {row.tempatLahir || '-'},{' '}
                          {row.tanggalLahir ? formatTanggalIdPanjang(row.tanggalLahir) : '-'}
                        </td>
                        <td className="border border-stone-800 px-2 py-1">
                          {row.namaPembina || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Penutup & Tanda Tangan */}
            <p className="text-[11px] text-stone-700 leading-relaxed">
              Demikian Berita Acara Validasi Data Peserta ini dibuat dengan sebenar-benarnya untuk
              dipergunakan sebagaimana mestinya. Setelah Berita Acara ini diterbitkan, perubahan
              data peserta oleh Gugus Depan telah dikunci oleh sistem.
            </p>

            <section className="grid grid-cols-2 gap-6 pt-4 text-xs text-center">
              <div className="space-y-14">
                <div>
                  <div>Mengetahui,</div>
                  <div className="font-semibold">Ketua Majelis Pembimbing Gudep</div>
                </div>
                <div>
                  <div className="font-semibold underline">___________________________</div>
                  <div className="text-[10.5px] text-stone-600">NTA / NIP.</div>
                </div>
              </div>
              <div className="space-y-14">
                <div>
                  <div>Bojonegoro, {formatTanggalIdPanjang(printedAtIso.slice(0, 10))}</div>
                  <div className="font-semibold">Pembina Gugus Depan</div>
                </div>
                <div>
                  <div className="font-semibold underline">{printedByName}</div>
                  <div className="text-[10.5px] text-stone-600">Pengirim Online Akun Gudep</div>
                </div>
              </div>
            </section>

            <footer className="pt-3 border-t border-stone-300 flex items-center justify-between text-[10px] text-stone-500">
              <span>
                Dokumen resmi dihasilkan secara elektronik · {appSettings.appName}
              </span>
              <span className="font-mono">
                Status: {isSealed ? 'DISAHKAN & TERKUNCI' : 'PRATINJAU'}
              </span>
            </footer>
          </article>
        </div>

        {/* Footer Actions */}
        <div className="no-print px-5 py-3.5 border-t border-stone-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div>
            {isAdminViewing && isSealed && onUnlockByAdmin && (
              <button
                type="button"
                disabled={unlocking}
                onClick={() => void handleUnlock()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                {unlocking ? 'Membuka Kunci...' : 'Buka Kunci Edit untuk Gudep Ini'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={sealing || (!isSealed && snapshotRows.length === 0)}
              onClick={() => void handleSealAndPrint()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer disabled:opacity-50"
            >
              {isSealed ? (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / Simpan PDF (A4)
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {sealing ? 'Mengesahkan & Mengunci...' : 'Sahkan & Cetak BA Validasi'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
