import React, { useState } from 'react';
import {
  MapPin,
  Clock,
  ArrowDownToLine,
  ArrowUpFromLine,
  Store,
  X,
} from 'lucide-react';
import { ActionResult, AgentLocation, KaiuCelebration, KaiuState } from '../types/kaiu';
import { formatKz, formatKzNumber } from '../utils/format';
import { PinModal } from '../components/PinModal';

interface AgentsScreenProps {
  state: KaiuState;
  onAgentOperation: (params: {
    mode: 'deposit' | 'withdraw';
    agentName: string;
    market: string;
    amountKz: number;
    pin: string;
  }) => Promise<ActionResult>;
  onCelebrate: (c: KaiuCelebration) => void;
}

const PRESETS = [5000, 10000, 25000, 50000];

export const AgentsScreen: React.FC<AgentsScreenProps> = ({
  state,
  onAgentOperation,
  onCelebrate,
}) => {
  const [activeAgent, setActiveAgent] = useState<AgentLocation | null>(null);
  const [opMode, setOpMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [amountText, setAmountText] = useState('10000');
  const [error, setError] = useState('');
  const [pinOpen, setPinOpen] = useState(false);

  const numericAmount = Number(amountText.replace(/\D/g, '')) || 0;

  const openAgentFlow = (agent: AgentLocation, mode: 'deposit' | 'withdraw') => {
    setActiveAgent(agent);
    setOpMode(mode);
    setAmountText('10000');
    setError('');
  };

  const handleContinuePin = () => {
    if (!activeAgent) return;
    if (numericAmount < 200) {
      setError('O valor mínimo nos agentes é 200 Kz.');
      return;
    }
    if (opMode === 'withdraw' && numericAmount > state.user.balanceKz) {
      setError('O teu saldo principal não chega para levantar este valor.');
      return;
    }
    setError('');
    setPinOpen(true);
  };

  const handleConfirmPin = async (pin: string) => {
    if (!activeAgent) return { ok: false, message: 'Agente não seleccionado.' };
    const res = await onAgentOperation({
      mode: opMode,
      agentName: activeAgent.name,
      market: activeAgent.market,
      amountKz: numericAmount,
      pin,
    });
    if (!res.ok) {
      return { ok: false, message: res.message || 'Não foi possível concluir a operação.' };
    }

    setPinOpen(false);
    const isDeposit = opMode === 'deposit';
    onCelebrate({
      title: 'KAIU!',
      amountLabel: isDeposit
        ? `+${formatKz(numericAmount)}`
        : formatKz(numericAmount),
      recipientLabel: isDeposit
        ? `Depósito em ${activeAgent.name}`
        : `Levantamento em ${activeAgent.name}`,
      subDetail: activeAgent.market,
      pickupCode: res.pickupCode,
      receiptCode: res.receiptCode,
      isOffline: state.connectionMode !== 'online',
      voiceText: isDeposit
        ? `KAIU! Depositou ${formatKzNumber(numericAmount)} Kwanzas no agente ${activeAgent.name}.`
        : `KAIU! Levantamento de ${formatKzNumber(numericAmount)} Kwanzas pronto em ${activeAgent.name}. Mostra o código ao agente.`,
    });

    setActiveAgent(null);
    return { ok: true };
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div>
        <h1 className="font-display font-extrabold text-2xl text-[#131711]">
          Agentes perto de mim
        </h1>
        <p className="text-sm text-[#5A6056] mt-1">
          Deposita ou levanta dinheiro vivo nos mercados sem ir ao banco.
        </p>
      </div>

      <div className="rounded-2xl bg-[#E6F2EB] border border-[#0B6B3A]/20 px-4 py-3 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
          <MapPin className="w-5 h-5" />
        </div>
        <p className="text-xs font-semibold text-[#131711] leading-snug">
          <strong>4 agentes abertos agora</strong> em Luanda: Congolenses, Zango, Kikolo e Cazenga.
        </p>
      </div>

      <div className="space-y-3">
        {state.agents.map((agent) => (
          <article
            key={agent.id}
            className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#0B6B3A] text-[#FFC531] flex items-center justify-center shrink-0">
                  <Store className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-extrabold text-base text-[#131711] leading-tight">
                    {agent.market}
                  </h2>
                  <p className="text-xs font-semibold text-[#0B6B3A] mt-0.5">
                    {agent.name}
                  </p>
                  <p className="text-xs text-[#5A6056] mt-0.5">{agent.neighborhood}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-[#FFF5D6] text-[#805B00] font-bold text-xs shrink-0 tabular-nums">
                {agent.distanceLabel}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5A6056] pt-1 border-t border-[#F0ECE2]">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#0B6B3A]" />
                {agent.walkTime} • Aberto até {agent.openUntil}
              </span>
              <span className="font-semibold text-[#0B6B3A]">Com caixa</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => openAgentFlow(agent, 'deposit')}
                className="min-h-[54px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>Depositar</span>
              </button>

              <button
                type="button"
                onClick={() => openAgentFlow(agent, 'withdraw')}
                className="min-h-[54px] rounded-full bg-[#0B6B3A] active:bg-[#08502B] text-[#F7F5EF] font-display font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowUpFromLine className="w-4 h-4 text-[#FFC531]" />
                <span>Levantar</span>
              </button>
            </div>
          </article>
        ))}
      </div>

      {activeAgent ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={opMode === 'deposit' ? 'Depositar no agente' : 'Levantar no agente'}
        >
          <div className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0B6B3A]">
                  {opMode === 'deposit' ? 'Depositar dinheiro vivo' : 'Levantar dinheiro vivo'}
                </p>
                <h3 className="font-display font-extrabold text-lg text-[#131711]">
                  {activeAgent.name} • {activeAgent.market}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveAgent(null)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#5A6056]">
              {opMode === 'deposit'
                ? 'Entrega as notas ao agente e confirma com o teu PIN. O dinheiro cai já na tua KAIU.'
                : 'Confirma com o teu PIN para receber um código de 6 dígitos e levantar as notas no agente.'}
            </p>

            <div className="rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] p-4 text-center">
              <div className="flex items-baseline justify-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Valor em Kwanzas"
                  value={numericAmount > 0 ? formatKzNumber(numericAmount) : ''}
                  onChange={(e) => {
                    setError('');
                    setAmountText(e.target.value.replace(/\D/g, '').slice(0, 7));
                  }}
                  className="w-40 text-center bg-transparent font-display font-extrabold text-3xl text-[#131711] outline-none tabular-nums"
                />
                <span className="font-display font-extrabold text-xl text-[#0B6B3A]">Kz</span>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-3">
                {PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      setError('');
                      setAmountText(String(v));
                    }}
                    className={`min-h-[38px] rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                      numericAmount === v
                        ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                        : 'bg-[#F7F5EF] text-[#131711] border border-[#E5DFD2]'
                    }`}
                  >
                    {formatKzNumber(v)}
                  </button>
                ))}
              </div>
            </div>

            {opMode === 'withdraw' ? (
              <p className="text-xs text-center text-[#5A6056]">
                Saldo principal disponível:{' '}
                <strong className="text-[#131711]">{formatKz(state.user.balanceKz)}</strong>
              </p>
            ) : null}

            {error ? (
              <p className="text-xs font-semibold text-[#C83E2B] text-center">{error}</p>
            ) : null}

            <button
              type="button"
              onClick={handleContinuePin}
              className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer"
            >
              {opMode === 'deposit'
                ? `Confirmar depósito de ${formatKz(numericAmount)}`
                : `Gerar código para levantar ${formatKz(numericAmount)}`}
            </button>
          </div>
        </div>
      ) : null}

      <PinModal
        open={pinOpen}
        title={opMode === 'deposit' ? 'Confirmar depósito' : 'Confirmar levantamento'}
        summaryLine={activeAgent ? `${activeAgent.name} (${activeAgent.market})` : ''}
        amountLabel={formatKz(numericAmount)}
        onSubmitPin={handleConfirmPin}
        onCancel={() => setPinOpen(false)}
      />
    </div>
  );
};
