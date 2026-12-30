import { useState } from 'react';
import { Check, Copy, LogIn, Printer } from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { formatTanggalIdPanjang } from '../data/sopData';
import type { AppSettings, UserAccount } from '../types';

interface GudepRegistrationReceiptProps {
  account: UserAccount;
  receiptNumber: string;
  appSettings?: AppSettings;
  onGoToLogin: () => void;
  onEnterDashboard: (account: UserAccount) => void;
}

export function GudepRegistrationReceipt({
  account,
  receiptNumber,
  appSettings = DEFAULT_APP_SETTINGS,
  onGoToLogin,
  onEnterDashboard,
}: GudepRegistrationReceiptProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const text = [
      `BUKTI PENDAFTARAN AKUN GUGUS DEPAN — ${appSettings.appName.toUpperCase()}`,
      `No. Bukti Daftar : ${receiptNumber}`,
      `Tanggal Daftar   : ${formatTanggalIdPanjang(account.createdAt)}`,
      `Status Akun      : Menunggu Persetujuan Admin Kwarcab`,
      '',
      `Nama Pangkalan   : ${account.namaPangkalan || '-'}`,
      `Nomor Gudep      : ${account.gudepNomor || '-'}`,
      `Kwarran          : ${account.kwarran || '-'}`,
      `Nama Operator    : ${account.nama}`,
      `Email            : ${account.email}`,
      `No. HP/WA        : ${account.noHp || '-'}`,
      '',
      'INFORMASI AKSES LOGIN',
      `Username         : ${account.username}`,
      `Kata Sandi       : ${account.password}`,
      '',
      'Simpan bukti ini sebagai arsip. Akun dapat digunakan untuk mendaftarkan peserta setelah disetujui Admin Kwarcab.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // clipboard API fallback ignored
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] py-8 px-4 sm:px-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl space-y-5">
        {/* Printable Receipt Card */}
        <div className="print-area print-area-clean bg-white border border-stone-300 shadow-sm overflow-hidden">
          {/* Official Header */}
          <div className="px-6 sm:px-8 py-5 bg-[#231A16] text-white flex items-center gap-4">
            <img
              src={appSettings.logoUrl}
              alt={`Logo ${appSettings.appName}`}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-amber-300/60 bg-[#FAF6EB] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] tracking-wider text-amber-200 font-medium uppercase">
                {appSettings.organizationName}
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                Bukti Pendaftaran Akun Gugus Depan
              </h1>
              <div className="text-xs text-stone-300 font-mono tabular-nums mt-0.5">
                Nomor Bukti: {receiptNumber}
              </div>
            </div>
          </div>

          <div className="h-1 bg-[#B45309]" />

          <div className="p-6 sm:p-8 space-y-6">
            {/* Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200 text-xs">
              <div>
                <span className="text-stone-500">Tanggal Pendaftaran: </span>
                <span className="font-semibold text-stone-900">
                  {formatTanggalIdPanjang(account.createdAt)}
                </span>
              </div>
              <div className="font-semibold text-amber-800">
                Status: Menunggu Persetujuan Admin Kwarcab
              </div>
            </div>

            {/* Data Gugus Depan */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold text-stone-900 tracking-wide">
                Data Gugus Depan
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-y-2 gap-x-4 text-xs border border-stone-200 p-4 bg-stone-50/60">
                <dt className="text-stone-500">Nama Pangkalan / Sekolah</dt>
                <dd className="font-semibold text-stone-900">{account.namaPangkalan || '-'}</dd>

                <dt className="text-stone-500">Nomor Gugus Depan</dt>
                <dd className="font-mono font-semibold text-stone-900 tabular-nums">
                  {account.gudepNomor || '-'}
                </dd>

                <dt className="text-stone-500">Kwartir Ranting (Kwarran)</dt>
                <dd className="font-medium text-stone-900">{account.kwarran || '-'}</dd>

                <dt className="text-stone-500">Nama Operator / Pembina</dt>
                <dd className="font-medium text-stone-900">{account.nama}</dd>

                <dt className="text-stone-500">Email Resmi Gudep</dt>
                <dd className="font-mono text-stone-800">{account.email}</dd>

                <dt className="text-stone-500">No. HP / WhatsApp</dt>
                <dd className="font-mono text-stone-800 tabular-nums">{account.noHp || '-'}</dd>
              </dl>
            </div>

            {/* Kredensial Login */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold text-stone-900 tracking-wide">
                Informasi Akses Login
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-y-2.5 gap-x-4 text-xs border border-amber-300 p-4 bg-amber-50/60">
                <dt className="text-amber-950 font-medium">Username</dt>
                <dd className="font-mono text-sm font-bold text-stone-900 select-all">
                  {account.username}
                </dd>

                <dt className="text-amber-950 font-medium">Kata Sandi</dt>
                <dd className="font-mono text-sm font-bold text-stone-900 select-all">
                  {account.password}
                </dd>
              </dl>
              <p className="text-[11px] text-stone-600 leading-relaxed">
                Harap simpan atau cetak bukti pendaftaran ini sebagai arsip. Setelah diverifikasi
                dan disetujui oleh <strong>Admin Kwarcab Bojonegoro</strong>, gunakan username dan
                kata sandi di atas untuk masuk dan mendaftarkan calon Pramuka Garuda.
              </p>
            </div>

            <div className="pt-4 border-t border-stone-200 flex items-center justify-between text-[11px] text-stone-500">
              <span>
                {appSettings.appName} · {appSettings.organizationName}
              </span>
              <span className="font-mono tabular-nums">{receiptNumber}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Salin Data & Akun
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToLogin}
              className="px-4 py-2.5 text-xs font-medium border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              Ke Halaman Login
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard(account)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-amber-800 text-white hover:bg-amber-900 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
