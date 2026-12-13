import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  WifiOff,
  Volume2,
  X,
  Receipt,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import { KaiuState, Transaction } from '../types/kaiu';
import { formatKz, formatKzNumber, formatTimeLabel } from '../utils/format';
import { speakKaiuConfirmation } from '../utils/audio';

interface HistoryScreenProps {
  state: KaiuState;
  onBack: () => void;
}

type FilterKey = 'all' | 'in' | 'out' | 'offline';

export const HistoryScreen: React.FC<HistoryScreenProps> = ({ state, onBack }) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const filtered = state.transactions.filter((tx) => {
    if (filter === 'in') return tx.amountKz > 0;
    if (filter === 'out') return tx.amountKz < 0;
    if (filter === 'offline') return tx.isOffline;
    return true;
  });

  const speakReceipt = (tx: Transaction) => {
    const dir = tx.amountKz >= 0 ? 'Entrada de' : 'Saída de';
    speakKaiuConfirmation(
      `${dir} ${formatKzNumber(tx.amountKz)} Kwanzas. ${tx.title}. ${tx.subtitle}.`
    );
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-11 h-11 rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display font-extrabold text-xl text-[#131711]">
            Histórico de movimentos
          </h1>
          <p className="text-xs text-[#5A6056]">
            {state.transactions.length} operações registadas na tua KAIU
          </p>
        </div>
      </div>

      {/* Filter pills */}
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'in', label: 'Entradas' },
            { id: 'out', label: 'Saídas' },
            { id: 'offline', label: 'Offline' },
          ] as Array<{ id: FilterKey; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              filter === tab.id
                ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                : 'bg-[#FFFFFF] border border-[#E5DFD2] text-[#131711]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Transaction list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-8 text-center">
          <p className="font-display font-extrabold text-base text-[#131711]">
            Ainda não há movimentos aqui
          </p>
          <p className="text-xs text-[#5A6056] mt-1">
            Quando fizeres um envio, pagamento ou depósito, aparece tudo nesta lista.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] divide-y divide-[#F0ECE2] overflow-hidden">
          {filtered.map((tx) => {
            const isIn = tx.amountKz > 0;
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => setSelectedTx(tx)}
                className="w-full p-4 flex items-center justify-between gap-3 text-left active:bg-[#F7F5EF] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      isIn
                        ? 'bg-[#E6F2EB] text-[#0B6B3A]'
                        : 'bg-[#F7F5EF] text-[#131711]'
                    }`}
                  >
                    {isIn ? (
                      <ArrowDownLeft className="w-5 h-5" />
                    ) : (
                      <ArrowUpRight className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-bold text-[#131711] truncate">
                        {tx.title}
                      </p>
                      {tx.isOffline ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF5D6] border border-[#FFC531] text-[#805B00] text-[10px] font-bold shrink-0">
                          <WifiOff className="w-2.5 h-2.5" />
                          Offline
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[#5A6056] truncate mt-0.5">{tx.subtitle}</p>
                    <p className="text-[11px] text-[#5A6056]/80 mt-0.5">
                      {formatTimeLabel(tx.createdAt)}
                    </p>
                  </div>
                </div>

                <span
                  className={`font-display font-extrabold text-sm tabular-nums shrink-0 ${
                    isIn ? 'text-[#0B6B3A]' : 'text-[#131711]'
                  }`}
                >
                  {isIn ? `+${formatKz(tx.amountKz)}` : formatKz(tx.amountKz)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Receipt detail sheet */}
      {selectedTx ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Comprovativo do movimento"
        >
          <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-[#0B6B3A] font-bold text-sm">
                <Receipt className="w-5 h-5" />
                <span>Comprovativo simples</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-5 text-center space-y-2">
              {selectedTx.isOffline ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF5D6] text-[#805B00] text-xs font-bold">
                  <WifiOff className="w-3.5 h-3.5" />
                  Feito sem rede (Offline)
                </span>
              ) : null}
              <p
                className={`font-display font-extrabold text-3xl tabular-nums ${
                  selectedTx.amountKz > 0 ? 'text-[#0B6B3A]' : 'text-[#131711]'
                }`}
              >
                {selectedTx.amountKz > 0
                  ? `+${formatKz(selectedTx.amountKz)}`
                  : formatKz(selectedTx.amountKz)}
              </p>
              <p className="font-display font-extrabold text-lg text-[#131711]">
                {selectedTx.title}
              </p>
              <p className="text-xs text-[#5A6056]">{selectedTx.subtitle}</p>
              <p className="text-xs text-[#5A6056]">{formatTimeLabel(selectedTx.createdAt)}</p>

              {selectedTx.pickupCode ? (
                <div className="mt-3 rounded-xl bg-[#E6F2EB] p-3">
                  <p className="text-[11px] font-bold text-[#0B6B3A] uppercase">
                    Código de levantamento
                  </p>
                  <p className="font-display font-extrabold text-2xl text-[#131711] tracking-widest tabular-nums">
                    {selectedTx.pickupCode}
                  </p>
                </div>
              ) : null}

              {selectedTx.receiptCode ? (
                <div className="mt-3 rounded-xl bg-[#F7F5EF] border border-[#E5DFD2] p-3 flex items-center justify-between gap-2 text-left">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B6B3A] uppercase">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Código verificável anti-burla
                    </p>
                    <p className="font-mono font-extrabold text-sm text-[#131711] tracking-wider mt-0.5">
                      {selectedTx.receiptCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const origin =
                        typeof window !== 'undefined'
                          ? window.location.origin
                          : 'https://kaiu-seven.vercel.app';
                      const url = `${origin}/?verify=${encodeURIComponent(selectedTx.receiptCode || '')}`;
                      try {
                        navigator.clipboard?.writeText(url);
                      } catch {
                        // ignore
                      }
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-3 py-1.5 rounded-full bg-[#0B6B3A] text-[#F7F5EF] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copiado' : 'Link'}</span>
                  </button>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => speakReceipt(selectedTx)}
              className="w-full min-h-[56px] rounded-2xl bg-[#0B6B3A] text-[#F7F5EF] font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-5 h-5 text-[#FFC531]" />
              <span>Ouvir resumo por voz</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
