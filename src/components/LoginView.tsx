import React, { useState } from 'react';
import { ArrowLeft, CalendarDays, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import { formatTanggalIdPanjang, KWARRAN_BOJONEGORO } from '../data/sopData';
import type { AppSettings, UserAccount } from '../types';
import { GudepRegistrationReceipt } from './GudepRegistrationReceipt';

interface LoginViewProps {
  initialMode?: 'login' | 'register_gudep';
  accounts: UserAccount[];
  pelantikanDate: string;
  appSettings?: AppSettings;
  onLoginSuccess: (account: UserAccount) => void;
  onRegisterGudep: (account: UserAccount) => void;
  onBackToApp?: () => void;
}

export function LoginView({
  initialMode = 'login',
  accounts,
  pelantikanDate,
  appSettings = DEFAULT_APP_SETTINGS,
  onLoginSuccess,
  onRegisterGudep,
  onBackToApp,
}: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register_gudep'>(initialMode);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Gudep registration state
  const [nama, setNama] = useState('');
  const [namaPangkalan, setNamaPangkalan] = useState('');
  const [gudepNomor, setGudepNomor] = useState('');
  const [kwarran, setKwarran] = useState('Sukosewu');
  const [noHp, setNoHp] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');
  const [registeredReceipt, setRegisteredReceipt] = useState<{
    account: UserAccount;
    receiptNumber: string;
  } | null>(null);

  function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    const idClean = identifier.trim().toLowerCase();
    if (!idClean || !password) {
      setLoginError('Masukkan username atau email beserta kata sandi.');
      return;
    }

    const matched = accounts.find(
      (a) =>
        a.username.toLowerCase() === idClean ||
        (a.email && a.email.toLowerCase() === idClean)
    );

    if (!matched || matched.password !== password) {
      setLoginError('Username/email atau kata sandi tidak sesuai.');
      return;
    }

    setLoginError('');
    onLoginSuccess(matched);
  }

  function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !nama.trim() ||
      !namaPangkalan.trim() ||
      !gudepNomor.trim() ||
      !email.trim() ||
      !username.trim() ||
      !regPassword.trim()
    ) {
      setRegError('Mohon lengkapi seluruh kolom wajib pendaftaran akun Gudep.');
      return;
    }
    if (regPassword.trim().length < 4) {
      setRegError('Kata sandi minimal 4 karakter.');
      return;
    }

    const usernameClean = username.trim().toLowerCase();
    const emailClean = email.trim().toLowerCase();
    const duplicate = accounts.some(
      (a) =>
        a.username.toLowerCase() === usernameClean ||
        (a.email && a.email.toLowerCase() === emailClean)
    );
    if (duplicate) {
      setRegError('Username atau email tersebut sudah terdaftar. Gunakan yang lain.');
      return;
    }

    const newAccount: UserAccount = {
      id: `acc-gudep-${Date.now()}`,
      nama: nama.trim(),
      username: usernameClean,
      email: emailClean,
      password: regPassword,
      role: 'gudep',
      status: 'menunggu',
      kwarran,
      gudepNomor: gudepNomor.trim(),
      namaPangkalan: namaPangkalan.trim(),
      noHp: noHp.trim() || '-',
      createdBy: 'self_register',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const receiptNumber = `REG-GDP-2026-${String(Date.now()).slice(-4)}`;
    onRegisterGudep(newAccount);
    setRegError('');
    setRegisteredReceipt({ account: newAccount, receiptNumber });
  }

  if (registeredReceipt) {
    return (
      <GudepRegistrationReceipt
        account={registeredReceipt.account}
        receiptNumber={registeredReceipt.receiptNumber}
        onGoToLogin={() => {
          setRegisteredReceipt(null);
          setMode('login');
          setIdentifier(registeredReceipt.account.username);
          setPassword('');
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
              {mode === 'login' ? 'Masuk ke Akun Anda' : 'Pendaftaran Akun Gugus Depan'}
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              {mode === 'login'
                ? 'Masuk menggunakan username atau email beserta kata sandi (tanpa akun Google).'
                : 'Akun Gudep aktif setelah diverifikasi dan disetujui oleh Admin Kwarcab Bojonegoro.'}
            </p>
          </div>

          {/* Segmented Mode Switch */}
          <div className="grid grid-cols-2 p-1 bg-stone-200/80 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLoginError('');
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
            <form
              onSubmit={handleLoginSubmit}
              className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-5 sm:p-6 space-y-4"
            >
              {loginError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
                  {loginError}
                </div>
              )}

              <label className="block text-xs space-y-1.5">
                <span className="font-semibold text-stone-700">Username atau Email</span>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: garudabojonegoro"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                />
              </label>

              <label className="block text-xs space-y-1.5">
                <span className="font-semibold text-stone-700">Kata Sandi</span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    className="w-full pl-3.5 pr-11 py-2.5 min-h-[44px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-stone-500 hover:text-stone-900 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                className="w-full py-3 min-h-[44px] rounded-xl text-sm font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors cursor-pointer"
              >
                Masuk
              </button>

              <div className="pt-3 border-t border-stone-100 text-[11px] text-stone-500 leading-relaxed">
                Akun non-Gudep (Admin Kwarcab, Pelatih Pusdik, Kwarran) dibuat langsung oleh Super
                Admin di menu <strong>Kelola Akun</strong>. Gudep dapat mendaftar mandiri tanpa
                akun Google.
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleRegisterSubmit}
              className="bg-white border border-stone-200/90 rounded-2xl shadow-[0_2px_8px_rgba(28,25,23,0.04)] p-5 sm:p-6 space-y-4"
            >
              <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                Pendaftaran mandiri khusus <strong>Gugus Depan (Gudep)</strong>. Setelah disetujui
                Admin Kwarcab, Gudep dapat mendaftarkan calon Pramuka Garuda beserta seluruh berkas.
              </div>

              {regError && (
                <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
                  {regError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block text-xs space-y-1 sm:col-span-2">
                  <span className="font-semibold text-stone-700">Nama Operator / Pembina Gudep *</span>
                  <input
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Kak Budi Santoso, S.Pd."
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1 sm:col-span-2">
                  <span className="font-semibold text-stone-700">Nama Pangkalan / Sekolah *</span>
                  <input
                    type="text"
                    value={namaPangkalan}
                    onChange={(e) => setNamaPangkalan(e.target.value)}
                    placeholder="Contoh: SMPN 1 Dander"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Nomor Gudep *</span>
                  <input
                    type="text"
                    value={gudepNomor}
                    onChange={(e) => setGudepNomor(e.target.value)}
                    placeholder="05.011 / 05.012"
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

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Email Resmi Gudep *</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="pramuka@sekolah.sch.id"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">No. HP / WhatsApp</span>
                  <input
                    type="tel"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white font-mono focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Username Login *</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="gudep.smpn1dander"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white font-mono focus:outline-none focus:border-stone-900"
                  />
                </label>

                <label className="block text-xs space-y-1">
                  <span className="font-semibold text-stone-700">Kata Sandi *</span>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Min. 4 karakter"
                    className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-3 min-h-[44px] rounded-xl text-sm font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] transition-colors cursor-pointer"
              >
                Kirim Pendaftaran Akun Gudep
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
