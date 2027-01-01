import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Save, Upload, X } from 'lucide-react';
import { DEFAULT_APP_SETTINGS } from '../data/roleConfig';
import type { AppSettings } from '../types';

interface AppSettingsViewProps {
  settings: AppSettings;
  adminName: string;
  onSave: (next: AppSettings) => Promise<void>;
  onResetAll: () => Promise<void>;
}

type ImageFieldKey = 'logoUrl' | 'bannerUrl' | 'pelantikanImageUrl';

const IMAGE_SLOT_CONFIG: Array<{
  key: ImageFieldKey;
  title: string;
  description: string;
  recommended: string;
  maxWidth: number;
  maxChars: number;
  aspectClass: string;
  objectFit: 'contain' | 'cover';
}> = [
  {
    key: 'logoUrl',
    title: 'Logo / Lambang Aplikasi',
    description:
      'Ditampilkan pada Sidebar, Halaman Masuk, Bukti Daftar Gudep, Kartu Peserta, ID Pelantikan, dan E-Sertifikat.',
    recommended: 'Rasio 1:1 (persegi), PNG/WEBP transparan atau JPG. Otomatis diperkecil maks. 320px (~140 KB).',
    maxWidth: 320,
    maxChars: 140_000,
    aspectClass: 'w-24 h-24 rounded-full',
    objectFit: 'cover',
  },
  {
    key: 'bannerUrl',
    title: 'Banner Utama (Login & Hero Dashboard)',
    description:
      'Gambar latar sisi kiri Halaman Masuk dan sisi kanan banner utama Beranda / Dashboard.',
    recommended: 'Rasio 16:9 atau 4:3 mendatar, JPG/WEBP/PNG. Otomatis dioptimalkan maks. 1080px (~260 KB).',
    maxWidth: 1080,
    maxChars: 260_000,
    aspectClass: 'w-full h-36',
    objectFit: 'cover',
  },
  {
    key: 'pelantikanImageUrl',
    title: 'Gambar Pendukung Tahap Pelantikan',
    description:
      'Ditampilkan pada kartu informasi Tahap 14 Pelantikan di bagian bawah Dashboard.',
    recommended: 'Rasio 16:9 mendatar, JPG/WEBP/PNG. Otomatis dioptimalkan maks. 960px (~240 KB).',
    maxWidth: 960,
    maxChars: 240_000,
    aspectClass: 'w-full h-36',
    objectFit: 'cover',
  },
];

async function compressDataUrlToBudget(
  rawUrl: string,
  maxWidth: number,
  maxChars: number,
  preserveTransparency: boolean
): Promise<{ dataUrl?: string; error?: string }> {
  if (!rawUrl.startsWith('data:')) return { dataUrl: rawUrl };
  if (rawUrl.startsWith('data:image/svg+xml')) {
    if (rawUrl.length > maxChars) {
      return {
        error: `Ukuran file SVG (${Math.round(rawUrl.length / 1024)} KB) terlalu besar untuk sinkronisasi cloud (maks. ${Math.round(maxChars / 1024)} KB).`,
      };
    }
    return { dataUrl: rawUrl };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const mimeCandidates = preserveTransparency
        ? ['image/webp', 'image/png', 'image/jpeg']
        : ['image/webp', 'image/jpeg'];
      const widthFactors = [1, 0.85, 0.7, 0.55];
      const qualities = [0.84, 0.72, 0.6, 0.48, 0.36];
      let bestUrl = '';

      for (const wf of widthFactors) {
        const cappedW = Math.max(120, Math.round(maxWidth * wf));
        const scale = img.width > cappedW ? cappedW / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawUrl });
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        for (const mime of mimeCandidates) {
          if (mime === 'image/png') {
            const candidate = canvas.toDataURL(mime);
            if (!bestUrl || candidate.length < bestUrl.length) bestUrl = candidate;
            if (candidate.length <= maxChars) {
              resolve({ dataUrl: candidate });
              return;
            }
            continue;
          }
          for (const q of qualities) {
            if (mime === 'image/jpeg' && preserveTransparency) {
              ctx.save();
              ctx.globalCompositeOperation = 'destination-over';
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, targetW, targetH);
              ctx.restore();
            }
            const candidate = canvas.toDataURL(mime, q);
            if (!bestUrl || candidate.length < bestUrl.length) bestUrl = candidate;
            if (candidate.length <= maxChars) {
              resolve({ dataUrl: candidate });
              return;
            }
          }
        }
      }

      resolve({ dataUrl: bestUrl || rawUrl });
    };
    img.onerror = () => resolve({ error: 'Gambar tidak dapat diproses. Coba file lain.' });
    img.src = rawUrl;
  });
}

async function readAndCompressImage(
  file: File,
  maxWidth: number,
  maxChars: number,
  preserveTransparency: boolean
): Promise<{ dataUrl?: string; error?: string }> {
  const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!validTypes.includes(file.type)) {
    return { error: 'Format gambar harus PNG, JPG, WEBP, atau SVG.' };
  }
  if (file.size > 6 * 1024 * 1024) {
    return { error: 'Ukuran file gambar terlalu besar (maksimal 6 MB).' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      void compressDataUrlToBudget(rawUrl, maxWidth, maxChars, preserveTransparency).then(resolve);
    };
    reader.onerror = () => resolve({ error: 'Gagal membaca file gambar.' });
    reader.readAsDataURL(file);
  });
}

export function AppSettingsView({
  settings,
  adminName,
  onSave,
  onResetAll,
}: AppSettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [processingSlot, setProcessingSlot] = useState<ImageFieldKey | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputsRef = useRef<Partial<Record<ImageFieldKey, HTMLInputElement | null>>>({});

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const isDirty =
    draft.appName !== settings.appName ||
    draft.appSubtitle !== settings.appSubtitle ||
    draft.organizationName !== settings.organizationName ||
    draft.organizationShortName !== settings.organizationShortName ||
    draft.loginHeadline !== settings.loginHeadline ||
    draft.loginDescription !== settings.loginDescription ||
    draft.pelantikanTitle !== settings.pelantikanTitle ||
    draft.footerText !== settings.footerText ||
    draft.logoUrl !== settings.logoUrl ||
    draft.bannerUrl !== settings.bannerUrl ||
    draft.pelantikanImageUrl !== settings.pelantikanImageUrl;

  function updateField<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (feedback?.type === 'error') setFeedback(null);
  }

  async function handleImageUpload(
    key: ImageFieldKey,
    maxWidth: number,
    maxChars: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingSlot(key);
    setFeedback(null);
    const { dataUrl, error } = await readAndCompressImage(
      file,
      maxWidth,
      maxChars,
      key === 'logoUrl'
    );
    setProcessingSlot(null);
    e.target.value = '';

    if (error || !dataUrl) {
      setFeedback({ type: 'error', text: error || 'Gagal memproses gambar.' });
      return;
    }

    updateField(key, dataUrl);
    setFeedback({
      type: 'success',
      text: `Gambar "${file.name}" dimuat & dioptimalkan (${Math.round(dataUrl.length / 1024)} KB). Klik "Simpan Pengaturan" untuk menyinkronkan ke semua akun.`,
    });
  }

  async function handleSaveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || processingSlot) return;
    if (!draft.appName.trim()) {
      setFeedback({ type: 'error', text: 'Nama aplikasi tidak boleh kosong.' });
      return;
    }
    if (!draft.organizationName.trim()) {
      setFeedback({ type: 'error', text: 'Nama lengkap organisasi tidak boleh kosong.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const optimizedImages: Partial<Record<ImageFieldKey, string>> = {};
      for (const slot of IMAGE_SLOT_CONFIG) {
        const current = draft[slot.key].trim() || DEFAULT_APP_SETTINGS[slot.key];
        if (current.startsWith('data:') && current.length > slot.maxChars) {
          const { dataUrl, error } = await compressDataUrlToBudget(
            current,
            slot.maxWidth,
            slot.maxChars,
            slot.key === 'logoUrl'
          );
          if (error || !dataUrl) {
            setFeedback({
              type: 'error',
              text: `${slot.title}: ${error || 'Gagal mengoptimalkan gambar.'}`,
            });
            return;
          }
          optimizedImages[slot.key] = dataUrl;
        } else {
          optimizedImages[slot.key] = current;
        }
      }

      const cleaned: AppSettings = {
        ...draft,
        appName: draft.appName.trim(),
        appSubtitle: draft.appSubtitle.trim() || DEFAULT_APP_SETTINGS.appSubtitle,
        organizationName: draft.organizationName.trim(),
        organizationShortName:
          draft.organizationShortName.trim() || draft.organizationName.trim(),
        loginHeadline: draft.loginHeadline.trim() || DEFAULT_APP_SETTINGS.loginHeadline,
        loginDescription:
          draft.loginDescription.trim() || DEFAULT_APP_SETTINGS.loginDescription,
        pelantikanTitle:
          draft.pelantikanTitle.trim() || DEFAULT_APP_SETTINGS.pelantikanTitle,
        footerText: draft.footerText.trim() || DEFAULT_APP_SETTINGS.footerText,
        logoUrl: optimizedImages.logoUrl || DEFAULT_APP_SETTINGS.logoUrl,
        bannerUrl: optimizedImages.bannerUrl || DEFAULT_APP_SETTINGS.bannerUrl,
        pelantikanImageUrl:
          optimizedImages.pelantikanImageUrl || DEFAULT_APP_SETTINGS.pelantikanImageUrl,
        updatedBy: adminName,
        updatedAt: new Date().toISOString(),
      };

      await onSave(cleaned);
      setDraft(cleaned);
      setFeedback({
        type: 'success',
        text: 'Pengaturan aplikasi berhasil disimpan & tersinkron realtime ke semua akun dan perangkat.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan & menyinkronkan pengaturan aplikasi ke Cloud Firestore.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetClick() {
    if (saving || processingSlot) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onResetAll();
      setFeedback({
        type: 'success',
        text: 'Seluruh pengaturan identitas dan gambar dikembalikan ke bawaan & tersinkron ke semua akun.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mereset pengaturan aplikasi di Cloud Firestore.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSaveSubmit} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-stone-500">
            Super Admin · Identitas & Media Portal
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 mt-1">
            Pengaturan Aplikasi
          </h1>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Atur nama aplikasi, nama organisasi, teks halaman masuk, logo/lambang, banner utama,
            dan gambar pendukung pelantikan. Perubahan disinkronkan realtime ke sidebar, halaman
            login, dashboard, dokumen cetak, dan semua akun/perangkat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving || Boolean(processingSlot)}
            onClick={() => void handleResetClick()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {saving ? 'Memproses...' : 'Reset ke Bawaan'}
          </button>

          {isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setDraft(settings);
                setFeedback(null);
              }}
              className="px-3.5 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              Batalkan
            </button>
          )}

          <button
            type="submit"
            disabled={saving || Boolean(processingSlot)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan & Menyinkronkan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 text-xs border flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Forms */}
        <div className="lg:col-span-7 space-y-6">
          {/* Identity & Copy */}
          <section className="border border-stone-200 bg-white">
            <div className="px-5 py-4 border-b border-stone-200 bg-stone-50/70">
              <h2 className="text-sm font-bold text-stone-900">Identitas Aplikasi & Teks Utama</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Digunakan pada header sidebar, topbar, judul tab browser, halaman masuk, dashboard,
                footer, dan kop dokumen cetak.
              </p>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-stone-700">Nama Aplikasi *</span>
                <input
                  type="text"
                  required
                  value={draft.appName}
                  onChange={(e) => updateField('appName', e.target.value)}
                  placeholder="SIGARUDA"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-stone-700">Subjudul Program</span>
                <input
                  type="text"
                  value={draft.appSubtitle}
                  onChange={(e) => updateField('appSubtitle', e.target.value)}
                  placeholder="Uji Kecakapan Pramuka Garuda"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">Nama Lengkap Organisasi *</span>
                <input
                  type="text"
                  required
                  value={draft.organizationName}
                  onChange={(e) => updateField('organizationName', e.target.value)}
                  placeholder="Kwartir Cabang Gerakan Pramuka Bojonegoro"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">
                  Nama Singkat Organisasi (Sidebar)
                </span>
                <input
                  type="text"
                  value={draft.organizationShortName}
                  onChange={(e) => updateField('organizationShortName', e.target.value)}
                  placeholder="Kwarcab Gerakan Pramuka Bojonegoro"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">Judul Halaman Masuk (Login)</span>
                <input
                  type="text"
                  value={draft.loginHeadline}
                  onChange={(e) => updateField('loginHeadline', e.target.value)}
                  placeholder="Portal Uji Kecakapan Pramuka Garuda"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">Deskripsi Halaman Masuk</span>
                <textarea
                  rows={3}
                  value={draft.loginDescription}
                  onChange={(e) => updateField('loginDescription', e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none leading-relaxed"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">
                  Judul Kartu Pelantikan (Dashboard)
                </span>
                <input
                  type="text"
                  value={draft.pelantikanTitle}
                  onChange={(e) => updateField('pelantikanTitle', e.target.value)}
                  placeholder="Pelantikan Pramuka Garuda Bojonegoro"
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-stone-700">Teks Footer Aplikasi</span>
                <input
                  type="text"
                  value={draft.footerText}
                  onChange={(e) => updateField('footerText', e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 bg-white text-stone-900 focus:border-stone-700 focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* Logo & Supporting Images */}
          <section className="border border-stone-200 bg-white">
            <div className="px-5 py-4 border-b border-stone-200 bg-stone-50/70">
              <h2 className="text-sm font-bold text-stone-900">Logo & Gambar Pendukung</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Unggah file gambar langsung dari perangkat atau masukkan tautan URL gambar. Gambar
                yang diunggah otomatis dikompresi agar tetap ringan dan tersinkronisasi realtime antar
                tab peramban.
              </p>
            </div>

            <div className="divide-y divide-stone-200">
              {IMAGE_SLOT_CONFIG.map((slot) => {
                const value = draft[slot.key];
                const defaultValue = DEFAULT_APP_SETTINGS[slot.key];
                const isDefault = value === defaultValue;
                const isBusy = processingSlot === slot.key;

                return (
                  <div key={slot.key} className="p-5 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-stone-900">{slot.title}</div>
                        <p className="text-stone-600 mt-0.5 leading-relaxed">{slot.description}</p>
                        <div className="text-[11px] text-stone-500 mt-0.5">{slot.recommended}</div>
                      </div>
                      {!isDefault && (
                        <button
                          type="button"
                          onClick={() => updateField(slot.key, defaultValue)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-stone-200 bg-stone-50 text-stone-600 hover:text-stone-900 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Gambar Bawaan
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-start gap-4">
                      <div
                        className={`${slot.aspectClass} sm:max-w-[220px] shrink-0 border border-stone-200 bg-stone-100 overflow-hidden flex items-center justify-center`}
                      >
                        {value ? (
                          <img
                            src={value}
                            alt={slot.title}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full ${
                              slot.objectFit === 'contain' ? 'object-contain p-1' : 'object-cover'
                            }`}
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-stone-400" />
                        )}
                      </div>

                      <div className="flex-1 w-full space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => fileInputsRef.current[slot.key]?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {isBusy ? 'Mengoptimalkan...' : 'Unggah Gambar'}
                          </button>
                          <input
                            ref={(el) => {
                              fileInputsRef.current[slot.key] = el;
                            }}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={(e) =>
                              handleImageUpload(slot.key, slot.maxWidth, slot.maxChars, e)
                            }
                            className="sr-only"
                          />
                          <span className="text-[11px] text-stone-500">
                            {isDefault
                              ? 'Menggunakan aset bawaan'
                              : value.startsWith('data:')
                                ? 'Gambar kustom (terunggah)'
                                : 'Menggunakan URL eksternal'}
                          </span>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-[11px] text-stone-500">
                            Atau gunakan tautan URL gambar:
                          </span>
                          <input
                            type="text"
                            value={value.startsWith('data:') ? '' : value}
                            onChange={(e) =>
                              updateField(slot.key, e.target.value || defaultValue)
                            }
                            placeholder={
                              value.startsWith('data:')
                                ? '(Sedang memakai gambar yang diunggah — tempel URL baru untuk mengganti)'
                                : 'https://contoh.id/gambar.jpg'
                            }
                            className="w-full px-3 py-1.5 text-[11px] font-mono border border-stone-300 bg-white text-stone-800 focus:border-stone-700 focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Live Visual Preview */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
          <section className="border border-stone-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-50/70 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-stone-900">Pratinjau Langsung</h2>
              {isDirty && (
                <span className="text-[11px] font-medium text-amber-800">
                  Belum disimpan
                </span>
              )}
            </div>

            <div className="p-5 space-y-5">
              {/* Sidebar Brand Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-stone-500">Header Sidebar</div>
                <div className="bg-[#231A16] text-white px-4 py-3.5 flex items-center gap-3">
                  <img
                    src={draft.logoUrl || DEFAULT_APP_SETTINGS.logoUrl}
                    alt="Pratinjau Logo"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-amber-300/60 bg-[#FAF6EB] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold tracking-tight font-display truncate">
                      {draft.appName || 'Nama Aplikasi'}
                    </div>
                    <div className="text-[10px] text-stone-300 truncate">
                      {draft.organizationShortName || draft.organizationName}
                    </div>
                  </div>
                </div>
              </div>

              {/* Login Hero Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-stone-500">
                  Panel Halaman Masuk (Login)
                </div>
                <div className="relative h-44 bg-[#231A16] overflow-hidden text-white p-4 flex flex-col justify-between">
                  <img
                    src={draft.bannerUrl || DEFAULT_APP_SETTINGS.bannerUrl}
                    alt="Pratinjau Banner Utama"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-45"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B1310] via-[#231A16]/70 to-[#231A16]/50" />
                  <div className="relative z-10 flex items-center gap-2.5">
                    <img
                      src={draft.logoUrl || DEFAULT_APP_SETTINGS.logoUrl}
                      alt="Pratinjau Logo Login"
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-amber-300/60 bg-[#FAF6EB]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{draft.appName}</div>
                      <div className="text-[9px] text-amber-200 truncate">
                        {draft.organizationName}
                      </div>
                    </div>
                  </div>
                  <div className="relative z-10 space-y-1">
                    <div className="text-sm font-bold leading-tight line-clamp-2">
                      {draft.loginHeadline}
                    </div>
                    <div className="text-[10px] text-stone-200 line-clamp-2 leading-snug">
                      {draft.loginDescription}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pelantikan Card Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-stone-500">
                  Kartu Tahap Pelantikan (Dashboard)
                </div>
                <div className="relative h-28 bg-stone-900 overflow-hidden">
                  <img
                    src={draft.pelantikanImageUrl || DEFAULT_APP_SETTINGS.pelantikanImageUrl}
                    alt="Pratinjau Gambar Pelantikan"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-3.5 text-white">
                    <div>
                      <div className="text-[9px] text-amber-200 font-medium">
                        Tahap 14 · Pelantikan
                      </div>
                      <div className="text-xs font-semibold truncate">
                        {draft.pelantikanTitle}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Certificate Header Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-stone-500">
                  Kop Dokumen & E-Sertifikat
                </div>
                <div className="border-2 border-double border-[#785A36] bg-[#FFFEFA] p-4 text-center space-y-1">
                  <img
                    src={draft.logoUrl || DEFAULT_APP_SETTINGS.logoUrl}
                    alt="Pratinjau Logo Sertifikat"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover mx-auto border border-[#B45309]/50"
                  />
                  <div className="text-[9px] font-semibold tracking-wider text-[#785A36] uppercase">
                    {draft.organizationName}
                  </div>
                  <div className="text-xs font-bold text-[#231A16]">
                    {draft.appSubtitle}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 text-[11px] text-stone-500 space-y-1">
                {settings.updatedAt ? (
                  <div className="tabular-nums">
                    Terakhir diperbarui:{' '}
                    {new Date(settings.updatedAt).toLocaleString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    {settings.updatedBy ? `oleh ${settings.updatedBy}` : ''}
                  </div>
                ) : (
                  <div>Saat ini menggunakan pengaturan bawaan sistem.</div>
                )}
                <div>
                  Catatan: Gambar otomatis dioptimalkan agar ringan dan tersinkronisasi realtime ke
                  seluruh akun, perangkat, dan halaman login melalui Cloud Firestore.
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
