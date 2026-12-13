import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ScanLine,
  Store,
  WifiOff,
  CheckCircle2,
  Camera,
  CameraOff,
} from 'lucide-react';
import { ActionResult, KaiuCelebration, KaiuState, Merchant } from '../types/kaiu';
import { extractLocalDigits, formatKz, formatKzNumber } from '../utils/format';
import { PinModal } from '../components/PinModal';

interface PayMerchantScreenProps {
  state: KaiuState;
  onBack: () => void;
  onScanUserPayment: (phoneDigits: string, amountKz?: number) => void;
  onPayMerchant: (params: {
    merchantName: string;
    location: string;
    amountKz: number;
    pin: string;
  }) => Promise<ActionResult>;
  onCelebrate: (c: KaiuCelebration) => void;
}

function parseKaiuQrPayload(raw: string): { phoneDigits?: string; amountKz?: number } | null {
  try {
    const trimmed = raw.trim();
    if (trimmed.includes('pay=')) {
      const url = new URL(trimmed);
      const p = extractLocalDigits(url.searchParams.get('pay') || '');
      const amt = Number(url.searchParams.get('amount') || '0') || undefined;
      if (p.length === 9) return { phoneDigits: p, amountKz: amt };
    }
    if (trimmed.startsWith('kaiu://pay/')) {
      const url = new URL(trimmed.replace('kaiu://', 'https://kaiu.app/'));
      const p = extractLocalDigits(url.pathname);
      const amt = Number(url.searchParams.get('amount') || '0') || undefined;
      if (p.length === 9) return { phoneDigits: p, amountKz: amt };
    }
    const onlyDigits = extractLocalDigits(trimmed);
    if (onlyDigits.length === 9) {
      return { phoneDigits: onlyDigits };
    }
  } catch {
    // ignore invalid QR strings
  }
  return null;
}

export const PayMerchantScreen: React.FC<PayMerchantScreenProps> = ({
  state,
  onBack,
  onScanUserPayment,
  onPayMerchant,
  onCelebrate,
}) => {
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(null);
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  // Real camera QR scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState('');

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;
  const isOffline = state.connectionMode === 'offline';

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCameraScanner = async () => {
    setCameraMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Este navegador não permite abrir a câmara. Escolhe uma banca abaixo ou usa Enviar.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      // Use native BarcodeDetector if available (Chrome / Android / Edge)
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        const scanLoop = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const parsed = parseKaiuQrPayload(codes[0].rawValue);
              if (parsed?.phoneDigits) {
                stopCamera();
                onScanUserPayment(parsed.phoneDigits, parsed.amountKz);
                return;
              }
            }
          } catch {
            // frame not ready yet
          }
          if (streamRef.current) {
            window.setTimeout(() => void scanLoop(), 350);
          }
        };
        window.setTimeout(() => void scanLoop(), 500);
      } else {
        setCameraMessage(
          'Câmara aberta! Em iPhone/Safari podes ler o QR com a câmara normal do telemóvel que abre a KAIU directo.'
        );
      }
    } catch {
      setCameraMessage('Permite o acesso à câmara no telemóvel ou escolhe um comerciante abaixo.');
    }
  };

  const openMerchant = (merchant: Merchant) => {
    stopCamera();
    setSelectedMerchant(merchant);
    setAmountText(String(merchant.suggestedAmountKz));
    setError('');
  };

  const handleAskPin = () => {
    if (!selectedMerchant) return;
    if (numericAmount < 10) {
      setError('O valor mínimo para pagar é 10 Kz.');
      return;
    }
    const available = isOffline
      ? state.user.offlineBalanceKz
      : state.user.balanceKz;
    if (numericAmount > available) {
      setError(
        isOffline
          ? 'O Bolso Offline não chega para pagar este valor.'
          : 'O saldo principal não chega para pagar este valor.'
      );
      return;
    }
    setError('');
    setPinOpen(true);
  };

  const handleConfirmPin = async (pin: string) => {
    if (!selectedMerchant) return { ok: false, message: 'Comerciante não seleccionado.' };
    const res = await onPayMerchant({
      merchantName: selectedMerchant.name,
      location: selectedMerchant.location,
      amountKz: numericAmount,
      pin,
    });
    if (!res.ok) {
      return { ok: false, message: res.message || 'Não foi possível concluir o pagamento.' };
    }
    setPinOpen(false);
    onCelebrate({
      title: 'KAIU!',
      amountLabel: formatKz(numericAmount),
      recipientLabel: `Pago em ${selectedMerchant.name}`,
      subDetail: selectedMerchant.location,
      receiptCode: res.receiptCode,
      isOffline: state.connectionMode !== 'online',
      voiceText: `KAIU! Pagou ${formatKzNumber(numericAmount)} Kwanzas em ${selectedMerchant.name}.`,
    });
    setSelectedMerchant(null);
    return { ok: true };
  };

  if (selectedMerchant) {
    return (
      <div className="px-4 pt-4 pb-6 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedMerchant(null);
              setError('');
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Confirmar pagamento
          </h1>
        </div>

        <div className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
            <Store className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FFC531]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Comerciante verificado
            </span>
            <p className="font-display font-extrabold text-lg text-[#F7F5EF] leading-snug">
              {selectedMerchant.name}
            </p>
            <p className="text-xs text-[#F7F5EF]/80">
              {selectedMerchant.category} • {selectedMerchant.location}
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-[#FFFFFF] border-2 border-[#0B6B3A] p-5 text-center">
          <label htmlFor="merchant-amount" className="text-xs font-bold uppercase tracking-wider text-[#5A6056]">
            Valor a pagar
          </label>
          <div className="mt-2 flex items-baseline justify-center gap-2">
            <input
              id="merchant-amount"
              type="text"
              inputMode="numeric"
              value={numericAmount > 0 ? formatKzNumber(numericAmount) : ''}
              onChange={(e) => {
                setError('');
                setAmountText(e.target.value.replace(/\D/g, '').slice(0, 7));
              }}
              className="w-44 text-center bg-transparent font-display font-extrabold text-4xl text-[#131711] outline-none tabular-nums"
            />
            <span className="font-display font-extrabold text-2xl text-[#0B6B3A]">Kz</span>
          </div>
          <p className="text-xs text-[#5A6056] mt-2">
            {isOffline ? (
              <span className="inline-flex items-center gap-1 font-bold text-[#805B00]">
                <WifiOff className="w-3.5 h-3.5" /> Sai do Bolso Offline ({formatKz(state.user.offlineBalanceKz)})
              </span>
            ) : (
              <span>Saldo disponível: {formatKz(state.user.balanceKz)} • Taxa 0 Kz</span>
            )}
          </p>
        </div>

        {error ? (
          <div className="rounded-2xl bg-[#FDECE9] border border-[#C83E2B]/30 px-4 py-3 text-sm font-semibold text-[#C83E2B]">
            {error}
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleAskPin}
          className="w-full min-h-[60px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-lg cursor-pointer shadow-sm"
        >
          Pagar {formatKz(numericAmount)} com PIN
        </button>

        <PinModal
          open={pinOpen}
          title="Pagar comerciante"
          summaryLine={selectedMerchant.name}
          amountLabel={formatKz(numericAmount)}
          onSubmitPin={handleConfirmPin}
          onCancel={() => setPinOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-6 space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          aria-label="Voltar"
          className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Pagar por QR
          </h1>
          <p className="text-xs text-[#5A6056]">
            Lê o código QR de outro telemóvel KAIU ou escolhe uma banca
          </p>
        </div>
      </div>

      {/* Real camera QR scanner card */}
      <div className="rounded-[28px] bg-[#131711] p-5 text-center relative overflow-hidden">
        <div className="relative mx-auto w-56 h-56 rounded-3xl border-2 border-[#F7F5EF]/25 bg-[#1E241C] flex flex-col items-center justify-center overflow-hidden">
          {cameraActive ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <>
              <ScanLine className="w-14 h-14 text-[#F7F5EF]/50 mb-2" />
              <p className="text-xs font-bold text-[#F7F5EF]/80 px-4">
                Aponta a câmara para o QR KAIU
              </p>
            </>
          )}

          <span className="absolute top-3 left-3 w-7 h-7 border-t-4 border-l-4 border-[#FFC531] rounded-tl-xl pointer-events-none" />
          <span className="absolute top-3 right-3 w-7 h-7 border-t-4 border-r-4 border-[#FFC531] rounded-tr-xl pointer-events-none" />
          <span className="absolute bottom-3 left-3 w-7 h-7 border-b-4 border-l-4 border-[#FFC531] rounded-bl-xl pointer-events-none" />
          <span className="absolute bottom-3 right-3 w-7 h-7 border-b-4 border-r-4 border-[#FFC531] rounded-br-xl pointer-events-none" />

          {cameraActive ? (
            <div className="absolute top-4 left-4 right-4 h-1 rounded-full bg-[#FFC531] animate-scan-line pointer-events-none" />
          ) : null}
        </div>

        {cameraMessage ? (
          <p className="text-xs text-[#FFC531] mt-3 leading-relaxed">{cameraMessage}</p>
        ) : null}

        <button
          type="button"
          onClick={() => (cameraActive ? stopCamera() : void startCameraScanner())}
          className="mt-4 w-full min-h-[54px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          {cameraActive ? (
            <>
              <CameraOff className="w-5 h-5" />
              <span>Fechar câmara</span>
            </>
          ) : (
            <>
              <Camera className="w-5 h-5" />
              <span>Abrir câmara para ler QR</span>
            </>
          )}
        </button>
      </div>

      {/* Nearby verified merchants */}
      <section className="space-y-2.5">
        <h2 className="font-display font-extrabold text-sm text-[#131711]">
          Comerciantes registados perto de ti
        </h2>
        <div className="space-y-2.5">
          {state.merchants.map((merchant) => (
            <button
              key={merchant.id}
              type="button"
              onClick={() => openMerchant(merchant)}
              className="w-full min-h-[70px] rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] active:bg-[#E6F2EB] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-sm text-[#131711] truncate">
                    {merchant.name}
                  </p>
                  <p className="text-xs text-[#5A6056] truncate">
                    {merchant.location} • {merchant.category}
                  </p>
                </div>
              </div>
              <span className="font-display font-extrabold text-xs text-[#0B6B3A] shrink-0">
                Pagar
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
