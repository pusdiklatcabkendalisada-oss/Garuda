import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Keyboard,
  Loader2,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildVerificationRecordFromParticipant,
  CERTIFICATE_THEMES,
  extractVerifyCodeFromScan,
  normalizeCertificateVerifyKey,
  type CertificateVerificationRecord,
} from '../lib/certificateVerify';
import { fetchCertificateVerificationFromFirestore } from '../lib/firebase';
import type { Participant } from '../types';

type VerifyTab = 'camera' | 'upload' | 'manual';

interface VerifyCertificateModalProps {
  open: boolean;
  onClose: () => void;
  /** Optional initial code (e.g. opened from ?verify=... URL query) */
  initialCode?: string;
  /** Logged-in participants in memory (for instant match / draft preview) */
  localParticipants?: Participant[];
  appName?: string;
}

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'loading'; code: string }
  | { kind: 'found'; record: CertificateVerificationRecord; source: 'cloud' | 'local' }
  | { kind: 'not_found'; code: string }
  | { kind: 'error'; message: string };

function formatTanggalVerify(dateStr?: string) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function VerifyCertificateModal({
  open,
  onClose,
  initialCode = '',
  localParticipants = [],
  appName = 'SIGARUDA',
}: VerifyCertificateModalProps) {
  const [tab, setTab] = useState<VerifyTab>(initialCode ? 'manual' : 'camera');
  const [manualInput, setManualInput] = useState(initialCode);
  const [verifyState, setVerifyState] = useState<VerifyState>({ kind: 'idle' });
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const runVerification = useCallback(
    async (rawText: string) => {
      const code = extractVerifyCodeFromScan(rawText);
      if (!code) {
        setVerifyState({
          kind: 'error',
          message: 'Masukkan No. Registrasi, Nomor Sertifikat, atau kode QR yang valid.',
        });
        return;
      }

      setManualInput(rawText.trim());
      setVerifyState({ kind: 'loading', code });

      // 1. Check in-memory participants first (instant for logged-in accounts)
      const localMatch = localParticipants.find((p) => {
        const regKey = normalizeCertificateVerifyKey(p.noRegistrasi);
        const certKey = p.nomorSertifikat
          ? normalizeCertificateVerifyKey(p.nomorSertifikat)
          : '';
        return regKey === code || (certKey && certKey === code);
      });

      if (localMatch) {
        setVerifyState({
          kind: 'found',
          record: buildVerificationRecordFromParticipant(localMatch),
          source: 'local',
        });
        return;
      }

      // 2. Check public certificateVerifications/{verifyKey} in Cloud Firestore
      try {
        const cloudRecord = await fetchCertificateVerificationFromFirestore(code);
        if (cloudRecord) {
          setVerifyState({
            kind: 'found',
            record: cloudRecord,
            source: 'cloud',
          });
          return;
        }
        setVerifyState({ kind: 'not_found', code });
      } catch (err) {
        setVerifyState({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Gagal menghubungi server verifikasi. Periksa koneksi internet Anda.',
        });
      }
    },
    [localParticipants]
  );

  // Trigger verification when opened with an initialCode (?verify=...)
  useEffect(() => {
    if (!open) {
      stopCamera();
      lastScannedRef.current = '';
      return;
    }
    if (initialCode) {
      setTab('manual');
      setManualInput(initialCode);
      void runVerification(initialCode);
    } else {
      setVerifyState({ kind: 'idle' });
      setManualInput('');
      setUploadError('');
      setCameraError('');
    }
  }, [open, initialCode, runVerification, stopCamera]);

  // Camera scanner lifecycle
  useEffect(() => {
    if (!open || tab !== 'camera' || verifyState.kind === 'found') {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setCameraError('');
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Kamera tidak tersedia pada browser atau perangkat ini. Gunakan tab "Unggah Foto QR" atau "Cek Manual".'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const scanFrame = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const imageData = ctx.getImageData(0, 0, w, h);
                const decoded = jsQR(imageData.data, w, h, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data && decoded.data !== lastScannedRef.current) {
                  lastScannedRef.current = decoded.data;
                  stopCamera();
                  void runVerification(decoded.data);
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (/permission|denied|notallowed/i.test(msg)) {
          setCameraError(
            'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser, atau gunakan "Unggah Foto QR" / "Cek Manual".'
          );
        } else {
          setCameraError(
            'Kamera tidak dapat diakses saat ini. Anda tetap dapat memverifikasi lewat tab "Unggah Foto QR" atau "Cek Manual".'
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, tab, verifyState.kind, runVerification, stopCamera]);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
        img.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded?.data) {
        setUploadError(
          'QR Code tidak terdeteksi pada gambar tersebut. Pastikan foto sertifikat jelas dan tidak buram.'
        );
        return;
      }
      void runVerification(decoded.data);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal memproses gambar QR Code.'
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function handleResetScan() {
    lastScannedRef.current = '';
    setVerifyState({ kind: 'idle' });
    setUploadError('');
    setCameraError('');
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-cert-title"
    >
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-[#231A16] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-amber-200" />
            </div>
            <div className="min-w-0">
              <h2 id="verify-cert-title" className="text-base font-bold leading-tight truncate">
                Scan Verifikasi Keaslian
              </h2>
              <p className="text-[11px] text-stone-300 truncate">
                E-Sertifikat Pramuka Garuda · {appName} Kwarcab Bojonegoro
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Tutup verifikasi sertifikat"
            className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 p-1 bg-stone-100 rounded-xl text-xs font-semibold gap-1">
            <button
              type="button"
              onClick={() => {
                setTab('camera');
                setVerifyState((s) => (s.kind === 'found' ? s : { kind: 'idle' }));
              }}
              className={`py-2 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'camera' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="truncate">Kamera</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('upload');
                stopCamera();
                setUploadError('');
              }}
              className={`py-2 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'upload' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <ImageUp className="w-3.5 h-3.5" />
              <span className="truncate">Foto QR</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('manual');
                stopCamera();
              }}
              className={`py-2 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'manual' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="truncate">Manual</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Active Scanner Views (hidden once a result is displayed, with button to scan again) */}
          {verifyState.kind !== 'found' && (
            <>
              {tab === 'camera' && (
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] w-full bg-stone-950 rounded-xl overflow-hidden flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {cameraActive ? (
                      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="w-48 h-48 sm:w-56 sm:h-56 border-2 border-amber-300/90 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] relative">
                          <span className="absolute -bottom-7 left-0 right-0 text-center text-[11px] font-medium text-white drop-shadow">
                            Arahkan kamera ke QR Code sertifikat
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 text-center text-stone-300 space-y-2 max-w-xs">
                        {cameraError ? (
                          <>
                            <CameraOff className="w-8 h-8 mx-auto text-amber-300" />
                            <p className="text-xs leading-relaxed text-stone-200">{cameraError}</p>
                          </>
                        ) : (
                          <>
                            <Loader2 className="w-7 h-7 mx-auto animate-spin text-amber-300" />
                            <p className="text-xs">Mengaktifkan kamera pemindai QR...</p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'upload' && (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-10 px-4 border-2 border-dashed border-stone-300 hover:border-stone-500 rounded-xl bg-stone-50 hover:bg-stone-100/70 transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 text-center"
                  >
                    <ImageUp className="w-8 h-8 text-stone-500" />
                    <span className="text-sm font-semibold text-stone-800">
                      Pilih Foto atau Screenshot Sertifikat / QR
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Format JPG, PNG, atau WebP. QR Code akan dibaca otomatis.
                    </span>
                  </button>
                  {uploadError && (
                    <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
                      {uploadError}
                    </div>
                  )}
                </div>
              )}

              {tab === 'manual' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runVerification(manualInput);
                  }}
                  className="space-y-3"
                >
                  <label className="block text-xs space-y-1.5">
                    <span className="font-semibold text-stone-700">
                      Nomor Registrasi / Kode Verifikasi Sertifikat
                    </span>
                    <input
                      type="text"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Contoh: GRD.27-B1.S-001"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm border border-stone-300 bg-white font-mono focus:outline-none focus:border-stone-900"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={!manualInput.trim() || verifyState.kind === 'loading'}
                    className="w-full py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4" />
                    Cek Keaslian Sertifikat
                  </button>
                </form>
              )}
            </>
          )}

          {/* Verification Status Feedback */}
          {verifyState.kind === 'loading' && (
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 flex items-center gap-3 text-xs text-stone-700">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                Memeriksa keaslian kode <strong className="font-mono">{verifyState.code}</strong>...
              </span>
            </div>
          )}

          {verifyState.kind === 'error' && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <span>{verifyState.message}</span>
            </div>
          )}

          {verifyState.kind === 'not_found' && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-2">
              <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" />
                Sertifikat Tidak Ditemukan
              </div>
              <p className="text-xs text-red-800 leading-relaxed">
                Kode <strong className="font-mono">{verifyState.code}</strong> belum tercatat atau
                belum disahkan di basis data resmi Kwarcab Bojonegoro. Pastikan kode sesuai atau
                hubungi Admin Kwarcab.
              </p>
              <button
                type="button"
                onClick={handleResetScan}
                className="text-xs font-semibold text-red-900 underline cursor-pointer pt-1"
              >
                Scan / Periksa Kode Lain
              </button>
            </div>
          )}

          {verifyState.kind === 'found' && (() => {
            const r = verifyState.record;
            const theme = CERTIFICATE_THEMES[r.golongan];
            return (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl border space-y-1.5 ${
                    r.isOfficial
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {r.isOfficial ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-amber-700 shrink-0" />
                    )}
                    <span>
                      {r.isOfficial
                        ? 'ASLI & TERVERIFIKASI — Resmi Dilantik'
                        : 'TERCATAT — Belum Resmi Dilantik (Draf)'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {r.isOfficial
                      ? 'Data sertifikat ini cocok dengan arsip resmi Kwartir Cabang Gerakan Pramuka Bojonegoro.'
                      : 'Peserta tercatat dalam sistem, namun sertifikat resmi baru berlaku penuh setelah dikonfirmasi Dilantik oleh Kwarcab.'}
                  </p>
                </div>

                {/* Certificate Identity Card Summary */}
                <div
                  className="rounded-xl border-2 bg-white p-4 space-y-3"
                  style={{ borderColor: theme.primary }}
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                        Penerima Tanda Kecakapan
                      </div>
                      <div className="text-base font-bold text-stone-900">{r.namaLengkap}</div>
                    </div>
                    <span
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0"
                      style={{
                        color: theme.textAccent,
                        backgroundColor: theme.softBg,
                        borderColor: theme.softBorder,
                      }}
                    >
                      {r.golongan}
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-stone-500">No. Registrasi</dt>
                      <dd className="font-mono font-semibold text-stone-900">{r.noRegistrasi}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Nomor Sertifikat</dt>
                      <dd className="font-mono font-semibold text-stone-900">{r.nomorSertifikat}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Pangkalan / Gudep</dt>
                      <dd className="font-medium text-stone-900">
                        {r.namaPangkalan} ({r.gudepNomor})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Kwartir Ranting</dt>
                      <dd className="font-medium text-stone-900">{r.kwarran}</dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Tanggal Pelantikan</dt>
                      <dd className="font-medium text-stone-900">
                        {formatTanggalVerify(r.tanggalPelantikan)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500">Nomor SK</dt>
                      <dd className="font-mono text-stone-800">{r.nomorSk || 'SK/014/KWC-BJN/IV/2026'}</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetScan}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
                  >
                    Scan Sertifikat Lain
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#231A16] text-white hover:bg-[#3B2E28] cursor-pointer"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
