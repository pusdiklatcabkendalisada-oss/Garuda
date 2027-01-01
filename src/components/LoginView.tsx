import React, { useState } from 'react';
import { ArrowLeft, CalendarDays, LogIn, QrCode, UserPlus, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { formatTanggalIdPanjang, KWARRAN_BOJONEGORO } from '../data/sopData';
import {
  claimStaffInviteForCurrentUser,
  fetchStaffInviteForCurrentUser,
  fetchUserProfileFromFirestore,
  formatFirebaseAuthError,
  isBootstrappedAdminEmail,
  saveUserProfileToFirestore,
  signInFirebaseWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import type { AppSettings, UserAccount } from '../types';
import { GudepRegistrationReceipt } from './GudepRegistrationReceipt';

interface LoginViewProps {
  initialMode?: 'login' | 'register_gudep';
  accounts: UserAccount[];
  pelantikanDate: string;
  appSettings?: AppSettings;
  sessionNotice?: string | null;
  onDismissSessionNotice?: () => void;
  onLoginSuccess: (account: UserAccount) => void;
  onRegisterGudep: (account: UserAccount) => void;
  onBackToApp?: () => void;
  onOpenVerify?: () => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginView({
  initialMode = 'login',
  pelantikanDate,
  appSettings = DEFAULT_APP_SETTINGS,
  sessionNotice,
  onDismissSessionNotice,
  onLoginSuccess,
  onRegisterGudep,
  onBackToApp,
  onOpenVerify,
}: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register_gudep'>(initialMode);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Profile completion state (for new Google users registering as Gudep or awaiting staff role assignment)
  const [nama, setNama] = useState('');
  const [namaPangkalan, setNamaPangkalan] = useState('');
  const [gudepNomor, setGudepNomor] = useState('');
  const [kwarran, setKwarran] = useState('Sukosewu');
  const [noHp, setNoHp] = useState('');
  const [regError, setRegError] = useState('');
  const [registeredReceipt, setRegisteredReceipt] = useState<{
    account: UserAccount;
    receiptNumber: string;
  } | null>(null);

  async function handleGoogleAuth(targetMode: 'login' | 'register_gudep') {
    setSubmitting(true);
    setAuthError('');
    setRegError('');
    try {
      const fbUser = await signInFirebaseWithGoogle();
      let profile = await fetchUserProfileFromFirestore(fbUser.uid);

      if (!profile && isBootstrappedAdminEmail(fbUser.email)) {
        const superAcc: UserAccount = {
          id: fbUser.uid,
          nama: fbUser.displayName || 'Super Admin Kwarcab Bojonegoro',
          username: (fbUser.email || 'superadmin').split('@')[0],
          email: fbUser.email || '',
          password: '',
          role: 'super_admin',
          status: 'disetujui',
          kwarran: 'Bojonegoro',
          createdBy: 'super_admin',
          createdAt: new Date().toISOString().slice(0, 10),
          approvedBy: 'Sistem',
          approvedAt: new Date().toISOString().slice(0, 10),
        };
        await saveUserProfileToFirestore(superAcc, fbUser.uid, true);
        profile = superAcc;
      }

      if (!profile && fbUser.email && fbUser.emailVerified) {
        const invite = await fetchStaffInviteForCurrentUser(fbUser.email).catch(() => null);
        if (invite) {
          profile = await claimStaffInviteForCurrentUser(invite, fbUser);
        }
      }

      if (profile) {
        onLoginSuccess(profile);
        return;
      }

      // New Google user without a profile or staff invite yet: guide them smoothly to register as Gudep
      setPendingGoogleUser(fbUser);
      setNama(fbUser.displayName || '');
      setMode('register_gudep');
      if (targetMode === 'login') {
        setRegError(
          'Akun Google Anda terhubung! Lengkapi profil di bawah ini sekali saja (untuk Gudep atau penugasan peran staf oleh Super Admin).'
        );
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingGoogleUser) {
      setRegError('Silakan hubungkan akun Google Anda terlebih dahulu.');
      return;
    }
    if (!nama.trim() || !namaPangkalan.trim() || !gudepNomor.trim()) {
      setRegError('Mohon lengkapi nama, nama pangkalan/instansi, dan nomor Gudep.');
      return;
    }

    const emailClean = (pendingGoogleUser.email || '').trim().toLowerCase();
    const baseUsername = (emailClean.split('@')[0] || pendingGoogleUser.uid.slice(0, 8))
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');

    setSubmitting(true);
    setRegError('');
    try {
      const newAccount: UserAccount = {
        id: pendingGoogleUser.uid,
        nama: nama.trim(),
        username: baseUsername,
        email: emailClean,
        password: '',
        role: 'gudep',
        status: 'menunggu',
        kwarran,
        gudepNomor: gudepNomor.trim(),
        namaPangkalan: namaPangkalan.trim(),
        noHp: noHp.trim() || '-',
        createdBy: 'self_register',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      await saveUserProfileToFirestore(newAccount, pendingGoogleUser.uid, true);

      const receiptNumber = `REG-GDP-2026-${String(Date.now()).slice(-4)}`;
      onRegisterGudep(newAccount);
      setRegisteredReceipt({ account: newAccount, receiptNumber });
      setPendingGoogleUser(null);
    } catch (err) {
      setRegError(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchGoogleAccount() {
    await signOutFirebase().catch(() => undefined);
    setPendingGoogleUser(null);
    setAuthError('');
    setRegError('');
    setMode('login');
  }

  if (registeredReceipt) {
    return (
      <GudepRegistrationReceipt
        account={registeredReceipt.account}
        receiptNumber={registeredReceipt.receiptNumber}
        onGoToLogin={() => {
          setRegisteredReceipt(null);
          onLoginSuccess(registeredReceipt.account);
        }}
        onEnterDashboard={(acc) => {
          setRegisteredReceipt(null);
          onLoginSuccess(acc);
        }}
        appSettings={appSettings}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F4F1] flex flex-col lg:flex-row">
      {/* Left Visual Column */}
      <div className="lg:w-[46%] relative min-h-[168px] lg:min-h-screen bg-[#231A16] overflow-hidden flex flex-col justify-between p-5 sm:p-8 lg:p-10 text-white">
        <img
          src={appSettings.bannerUrl}
          alt={appSettings.organizationName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1B1310] via-[#231A16]/75 to-[#231A16]/60" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src={appSettings.logoUrl}
            alt={`Logo ${appSettings.appName}`}
            referrerPolicy="no-referrer"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-cover border border-amber-300/60 bg-[#FAF6EB] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-base sm:text-lg font-bold tracking-tight font-display truncate">
              {appSettings.appName}
            </div>
            <div className="text-[11px] sm:text-xs text-amber-200/90 truncate">
              {appSettings.organizationName}
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-3 sm:space-y-5 mt-5 lg:mt-12">
          <h1 className="text-lg sm:text-2xl lg:text-3xl font-bold leading-snug sm:leading-tight text-balance">
            {appSettings.loginHeadline}
          </h1>
          <p className="hidden sm:block text-sm text-stone-200 leading-relaxed max-w-md">
            {appSettings.loginDescription}
          </p>

          <div className="hidden lg:block pt-4 border-t border-white/15 space-y-2 text-xs text-stone-200">
            <div className="flex items-center gap-2 text-amber-200 font-semibold">
              <CalendarDays className="w-4 h-4" />
              Tanggal Pelantikan: {formatTanggalIdPanjang(pelantikanDate)}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-stone-300">
              <span>Siaga: belum ultah ke-11</span>
              <span>Penggalang: belum ultah ke-16</span>
              <span>Penegak: belum ultah ke-21</span>
              <span>Pandega: belum ultah ke-26</span>
            </div>
          </div>

          <div className="lg:hidden flex items-center gap-1.5 text-[11px] text-amber-200 font-medium">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Pelantikan: {formatTanggalIdPanjang(pelantikanDate)}
            </span>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="flex-1 flex flex-col justify-start lg:justify-center p-4 sm:p-8 lg:p-14">
        <div className="w-full max-w-lg mx-auto space-y-6">
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-950 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Dashboard
            </button>
          )}

          <div>
            <h2 className="text-2xl font-bold text-stone-900">
              {mode === 'login' ? 'Masuk ke SIGARUDA' : 'Pendaftaran & Lengkapi Profil'}
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              Terhubung langsung ke Cloud Firestore secara realtime dengan Akun Google.
            </p>
          </div>

          {/* Segmented Mode Switch */}
          <div className="grid grid-cols-2 p-1 bg-stone-200/80 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setAuthError('');
              }}
              className={`py-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Login Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register_gudep');
                setRegError('');
              }}
              className={`py-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'register_gudep' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftar Akun Gudep
            </button>
          </div>

          {mode === 'login' ? (
            <div className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-6 space-y-5">
              {sessionNotice && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 leading-relaxed flex items-start justify-between gap-2"
                >
                  <span>{sessionNotice}</span>
                  {onDismissSessionNotice && (
                    <button
                      type="button"
                      onClick={onDismissSessionNotice}
                      aria-label="Tutup pesan"
                      className="text-amber-700 hover:text-amber-950 cursor-pointer shrink-0 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {authError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 leading-relaxed">
                  {authError}
                </div>
              )}

              <div className="space-y-2 text-xs text-stone-600 leading-relaxed">
                <p>
                  Gunakan <strong>Akun Google</strong> Anda untuk masuk. Seluruh perubahan data
                  dan penghapusan akan langsung tersinkronisasi <strong>realtime</strong> di semua
                  akun dan perangkat.
                </p>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleAuth('login')}
                className="w-full py-3 px-4 min-h-[46px] rounded-xl text-sm font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2.5 shadow-xs"
              >
                <span className="bg-white rounded-md p-1 inline-flex items-center justify-center">
                  <GoogleMark />
                </span>
                {submitting ? 'Menghubungkan Akun Google...' : 'Masuk dengan Akun Google'}
              </button>
            </div>
          ) : !pendingGoogleUser ? (
            <div className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-6 space-y-5">
              <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                Pendaftaran mandiri tanpa kata sandi. Hubungkan <strong>Akun Google</strong> Anda
                terlebih dahulu, lalu lengkapi data Gugus Depan / pangkalan.
              </div>

              {authError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 leading-relaxed">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleAuth('register_gudep')}
                className="w-full py-3 px-4 min-h-[46px] rounded-xl text-sm font-semibold bg-white text-stone-900 border border-stone-300 hover:bg-stone-50 disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2.5"
              >
                <GoogleMark />
                {submitting ? 'Menghubungkan Akun Google...' : 'Lanjutkan dengan Akun Google'}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleCompleteProfileSubmit}
              className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-5 sm:p-6 space-y-4"
            >
              <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">Terhubung sebagai</div>
                  <div className="font-mono text-[11px] truncate">{pendingGoogleUser.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSwitchGoogleAccount()}
                  className="text-[11px] font-semibold underline text-emerald-900 shrink-0 cursor-pointer"
                >
                  Ganti Akun
                </button>
              </div>

              {regError && (
                <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 leading-relaxed">
                  {regError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block text-xs space-y-1 sm:col-span-2">
                  <span className="font-semibold text-stone-700">Nama Lengkap / Pembina *</span>
                  <input
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Kak Budi Santoso, S.Pd."
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1 sm:col-span-2">
                  <span className="font-semibold text-stone-700">
                    Nama Pangkalan / Sekolah / Instansi *
                  </span>
                  <input
                    type="text"
                    value={namaPangkalan}
                    onChange={(e) => setNamaPangkalan(e.target.value)}
                    placeholder="Contoh: SMPN 1 Dander (atau Kwarcab / Kwarran)"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Nomor Gudep *</span>
                  <input
                    type="text"
                    value={gudepNomor}
                    onChange={(e) => setGudepNomor(e.target.value)}
                    placeholder="05.011 / 05.012 (atau -)"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white font-mono focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Kwartir Ranting *</span>
                  <select
                    value={kwarran}
                    onChange={(e) => setKwarran(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  >
                    {KWARRAN_BOJONEGORO.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs space-y-1 sm:col-span-2">
                  <span className="font-semibold text-stone-700">No. HP / WhatsApp</span>
                  <input
                    type="tel"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white font-mono focus:outline-none focus:border-stone-900"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 min-h-[44px] rounded-xl text-sm font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Menyimpan profil...' : 'Simpan Profil & Lanjutkan'}
              </button>
            </form>
          )}

          {onOpenVerify && (
            <div className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5 text-amber-900" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-stone-900">
                    Scan Verifikasi Keaslian
                  </div>
                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">
                    Pindai QR Code atau cek nomor E-Sertifikat Pramuka Garuda tanpa perlu login.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenVerify}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-900 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <QrCode className="w-4 h-4" />
                Buka Pemindai QR
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
