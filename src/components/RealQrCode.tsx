import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface RealQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  darkColor?: string;
  alt?: string;
}

export function RealQrCode({
  value,
  size = 96,
  className = '',
  darkColor = '#1C1917',
  alt,
}: RealQrCodeProps) {
  const [svgDataUrl, setSvgDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const text = (value || '').trim();
    if (!text) {
      setSvgDataUrl('');
      return;
    }

    QRCode.toString(text, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: '#FFFFFF',
      },
    })
      .then((svgString) => {
        if (!cancelled) {
          setSvgDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`);
        }
      })
      .catch((err) => {
        console.warn('Gagal membuat QR code:', err);
        if (!cancelled) setSvgDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, darkColor]);

  if (!svgDataUrl) {
    return (
      <div
        className={`bg-white border border-stone-300 flex items-center justify-center text-[9px] text-stone-400 font-mono ${className}`}
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={svgDataUrl}
      width={size}
      height={size}
      alt={alt || `QR Code verifikasi ${value}`}
      className={`bg-white border border-stone-300 p-0.5 object-contain select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
