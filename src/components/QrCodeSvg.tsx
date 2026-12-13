import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import { KaiuLogo } from './KaiuLogo';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  compact?: boolean;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 212,
  compact = false,
}) => {
  const { modules, moduleCount } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: compact ? 'L' : 'M' });
    const count = qr.modules.size;
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.modules.get(x, y)) {
          cells.push({ x, y });
        }
      }
    }
    return { modules: cells, moduleCount: count };
  }, [value, compact]);

  const quietZone = compact ? 1 : 2;
  const viewSize = moduleCount + quietZone * 2;

  if (compact) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        width={size}
        height={size}
        role="img"
        aria-label="Mini código QR KAIU"
        className="block rounded-md"
      >
        <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
        {modules.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quietZone}
            y={cell.y + quietZone}
            width={0.96}
            height={0.96}
            rx={0.18}
            fill="#131711"
          />
        ))}
      </svg>
    );
  }

  return (
    <div
      className="relative inline-flex items-center justify-center rounded-3xl bg-[#FFFFFF] p-4 border-2 border-[#E5DFD2] shadow-sm"
      style={{ width: size + 32, height: size + 32 }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        width={size}
        height={size}
        role="img"
        aria-label="Código QR KAIU"
        className="block"
      >
        <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
        {modules.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quietZone}
            y={cell.y + quietZone}
            width={0.94}
            height={0.94}
            rx={0.22}
            fill="#131711"
          />
        ))}
      </svg>

      <div className="absolute rounded-xl bg-[#FFFFFF] p-1 shadow-sm border border-[#E5DFD2]">
        <KaiuLogo variant="icon" size={34} />
      </div>
    </div>
  );
};
