import React, { useState } from 'react';
import {
  Users,
  Plus,
  CheckCircle2,
  Clock,
  Wallet,
  Copy,
  Check,
  KeyRound,
  X,
} from 'lucide-react';
import { ActionResult, KaiuCelebration, KaiuState } from '../types/kaiu';
import { formatKz, formatKzNumber } from '../utils/format';
import { PinModal } from '../components/PinModal';

interface GroupsScreenProps {
  state: KaiuState;
  onPayContribution: (groupId: string, pin: string) => Promise<ActionResult>;
  onCreateGroup: (params: {
    name: string;
    contributionKz: number;
    frequency: 'semanal' | 'mensal';
    memberPhones: string[];
  }) => Promise<ActionResult>;
  onJoinGroup: (inviteCode: string) => Promise<ActionResult>;
  onCelebrate: (c: KaiuCelebration) => void;
}

export const GroupsScreen: React.FC<GroupsScreenProps> = ({
  state,
  onPayContribution,
  onCreateGroup,
  onJoinGroup,
  onCelebrate,
}) => {
  const [selectedGroupId, setSelectedGroupId] = useState(state.groups[0]?.id || '');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [pinGroupId, setPinGroupId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Create form
  const [newName, setNewName] = useState('');
  const [newAmount, setNewAmount] = useState('10000');
  const [newFreq, setNewFreq] = useState<'semanal' | 'mensal'>('semanal');
  const [newPhonesRaw, setNewPhonesRaw] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');

  // Join form
  const [joinCode, setJoinCode] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  const activeGroup =
    state.groups.find((g) => g.id === selectedGroupId) || state.groups[0];

  const paidCount = activeGroup
    ? activeGroup.members.filter((m) => m.paidCurrentRound).length
    : 0;
  const totalMembers = activeGroup ? activeGroup.members.length : 0;
  const totalPot = activeGroup ? activeGroup.contributionKz * totalMembers : 0;
  const collectedPot = activeGroup ? activeGroup.contributionKz * paidCount : 0;
  const nextRecipient = activeGroup
    ? activeGroup.members.find((m) => !m.receivedPayout) || activeGroup.members[0]
    : null;
  const meInGroup = activeGroup?.members.find((m) => m.isMe);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3200);
  };

  const handleCopyInvite = () => {
    if (!activeGroup) return;
    try {
      navigator.clipboard?.writeText(activeGroup.inviteCode);
    } catch {
      // ignore
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleConfirmPay = async (pin: string) => {
    if (!pinGroupId || !activeGroup) {
      return { ok: false, message: 'Grupo não seleccionado.' };
    }
    const res = await onPayContribution(activeGroup.id, pin);
    if (!res.ok) {
      return { ok: false, message: res.message || 'Não foi possível pagar a cota.' };
    }
    setPinGroupId(null);
    onCelebrate({
      title: 'KAIU!',
      amountLabel: formatKz(activeGroup.contributionKz),
      recipientLabel: activeGroup.name,
      subDetail: res.payoutRecipientName
        ? `Ronda completa! Pote entregue a ${res.payoutRecipientName}.`
        : `Cota da ronda ${activeGroup.currentRound} confirmada`,
      receiptCode: res.receiptCode,
      isOffline: state.connectionMode !== 'online',
      voiceText: `KAIU! Pagou ${formatKzNumber(activeGroup.contributionKz)} Kwanzas na ${activeGroup.name}.`,
    });
    return { ok: true };
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(newAmount.replace(/\D/g, '')) || 0;
    const memberPhones = newPhonesRaw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (newName.trim().length < 3) {
      setFormError('Dá um nome ao grupo de kixikila.');
      return;
    }
    if (numeric < 1000) {
      setFormError('A contribuição mínima é 1.000 Kz.');
      return;
    }

    setFormBusy(true);
    setFormError('');
    try {
      const res = await onCreateGroup({
        name: newName,
        contributionKz: numeric,
        frequency: newFreq,
        memberPhones,
      });
      if (!res.ok) {
        setFormError(res.message || 'Não foi possível criar o grupo.');
        return;
      }
      if (res.group) {
        setSelectedGroupId(res.group.id);
      }
      setCreateOpen(false);
      setNewName('');
      setNewPhonesRaw('');
      showToast(
        res.group
          ? `Grupo criado! Partilha o código ${res.group.inviteCode} com os outros telemóveis.`
          : 'Grupo criado!'
      );
    } finally {
      setFormBusy(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      setJoinError('Escreve o código de convite (ex: KX-4829).');
      return;
    }
    setJoinBusy(true);
    setJoinError('');
    try {
      const res = await onJoinGroup(joinCode.trim());
      if (!res.ok) {
        setJoinError(res.message || 'Código inválido.');
        return;
      }
      if (res.group) {
        setSelectedGroupId(res.group.id);
      }
      setJoinOpen(false);
      setJoinCode('');
      showToast('Entraste no grupo de Kixikila!');
    } finally {
      setJoinBusy(false);
    }
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#131711]">
            Grupos (Kixikila)
          </h1>
          <p className="text-sm text-[#5A6056] mt-0.5">
            Poupança partilhada em tempo real entre telemóveis.
          </p>
        </div>
      </div>

      {/* Create / Join action row */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setCreateOpen(true);
          }}
          className="min-h-[54px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Criar grupo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setJoinError('');
            setJoinOpen(true);
          }}
          className="min-h-[54px] rounded-full bg-[#0B6B3A] active:bg-[#08502B] text-[#F7F5EF] font-display font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-[#FFC531]" />
          <span>Entrar com código</span>
        </button>
      </div>

      {toastMsg ? (
        <div className="rounded-2xl bg-[#131711] text-[#FFC531] px-4 py-3 text-xs font-bold text-center">
          {toastMsg}
        </div>
      ) : null}

      {state.groups.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {state.groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGroupId(g.id)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeGroup?.id === g.id
                  ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                  : 'bg-[#FFFFFF] border border-[#E5DFD2] text-[#131711]'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      ) : null}

      {!activeGroup ? (
        <section className="rounded-[26px] bg-[#FFFFFF] border border-[#E5DFD2] p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E6F2EB] text-[#0B6B3A] flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="font-display font-extrabold text-lg text-[#131711]">
            Ainda não estás numa Kixikila
          </h2>
          <p className="text-xs text-[#5A6056] leading-relaxed">
            Cria o teu grupo agora e partilha o código <strong>KX-...</strong> com outros telemóveis, ou entra num grupo que já existe.
          </p>
        </section>
      ) : (
        <>
          <section className="rounded-[26px] bg-[#0B6B3A] text-[#F7F5EF] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#08502B] text-[#FFC531] text-xs font-bold">
                  <Users className="w-3.5 h-3.5" />
                  {totalMembers} membro{totalMembers === 1 ? '' : 's'} • Ronda {activeGroup.currentRound}
                </span>
                <h2 className="font-display font-extrabold text-xl text-[#F7F5EF] mt-2 leading-snug">
                  {activeGroup.name}
                </h2>
                <p className="text-xs text-[#F7F5EF]/80 mt-0.5">
                  Contribuição:{' '}
                  <strong className="text-[#FFC531]">
                    {formatKz(activeGroup.contributionKz)}/
                    {activeGroup.frequency === 'semanal' ? 'semana' : 'mês'}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyInvite}
                className="px-3 py-2 rounded-xl bg-[#08502B] border border-[#FFC531]/40 text-xs font-mono font-bold text-[#FFC531] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copiado' : activeGroup.inviteCode}</span>
              </button>
            </div>

            {nextRecipient ? (
              <div className="rounded-2xl bg-[#08502B] border border-[#FFC531]/35 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#FFC531] text-[#131711] flex items-center justify-center shrink-0">
                    <Wallet className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFC531]">
                      Próximo a receber (#{nextRecipient.order})
                    </p>
                    <p className="font-display font-extrabold text-base text-[#F7F5EF] truncate">
                      {nextRecipient.name}
                    </p>
                    <p className="text-xs text-[#F7F5EF]/75">{activeGroup.nextPayoutDate}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-[#F7F5EF]/70">Pote total</p>
                  <p className="font-display font-extrabold text-base text-[#FFC531] tabular-nums">
                    {formatKz(totalPot)}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>
                  {paidCount} de {totalMembers} já pagaram
                </span>
                <span className="text-[#FFC531] tabular-nums">
                  {formatKz(collectedPot)} / {formatKz(totalPot)}
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#08502B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FFC531] transition-all duration-500"
                  style={{
                    width: `${Math.round((paidCount / Math.max(1, totalMembers)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {meInGroup ? (
              meInGroup.paidCurrentRound ? (
                <div className="w-full min-h-[54px] rounded-2xl bg-[#08502B] border border-[#F7F5EF]/20 flex items-center justify-center gap-2 text-sm font-bold text-[#FFC531]">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>A tua cota desta ronda já está paga!</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPinGroupId(activeGroup.id)}
                  className="w-full min-h-[58px] rounded-full bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer shadow-sm"
                >
                  Pagar a minha cota ({formatKz(activeGroup.contributionKz)})
                </button>
              )
            ) : null}
          </section>

          <section className="rounded-2xl bg-[#FFFFFF] border border-[#E5DFD2] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-base text-[#131711]">
                Ordem de rotação ({totalMembers})
              </h3>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFF5D6] text-[#805B00] text-xs font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Convidar: {activeGroup.inviteCode}</span>
              </button>
            </div>

            <div className="divide-y divide-[#F0ECE2]">
              {activeGroup.members.map((member) => {
                const isNext = nextRecipient?.id === member.id;
                return (
                  <div
                    key={member.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl font-display font-extrabold text-xs flex items-center justify-center shrink-0 ${
                          isNext
                            ? 'bg-[#FFC531] text-[#131711]'
                            : member.receivedPayout
                              ? 'bg-[#E6F2EB] text-[#0B6B3A]'
                              : 'bg-[#F7F5EF] text-[#5A6056]'
                        }`}
                      >
                        #{member.order}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#131711] truncate">
                          {member.name} {member.isMe ? '(Tu)' : ''}
                        </p>
                        <p className="text-xs text-[#5A6056]">
                          {member.receivedPayout
                            ? 'Já recebeu o pote'
                            : isNext
                              ? 'Próximo a receber'
                              : `Vez na ronda ${member.order}`}
                        </p>
                      </div>
                    </div>

                    {member.paidCurrentRound ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F2EB] text-[#0B6B3A] text-xs font-bold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pago
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF5D6] text-[#805B00] text-xs font-bold shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        Em falta
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Create Kixikila Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Criar nova kixikila"
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Criar nova Kixikila
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="grp-name" className="block text-xs font-bold text-[#131711] mb-1.5">
                Nome do grupo
              </label>
              <input
                id="grp-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Kixikila do Mercado"
                className="w-full min-h-[52px] rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] px-4 text-sm font-semibold text-[#131711] outline-none focus:border-[#0B6B3A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="grp-amount" className="block text-xs font-bold text-[#131711] mb-1.5">
                  Valor por pessoa (Kz)
                </label>
                <input
                  id="grp-amount"
                  type="tel"
                  inputMode="numeric"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value.replace(/\D/g, '').slice(0, 7))}
                  className="w-full min-h-[52px] rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] px-4 text-sm font-bold text-[#131711] outline-none focus:border-[#0B6B3A] tabular-nums"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-[#131711] mb-1.5">
                  Frequência
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EAE5D9] min-h-[52px]">
                  <button
                    type="button"
                    onClick={() => setNewFreq('semanal')}
                    className={`rounded-xl text-xs font-bold cursor-pointer ${
                      newFreq === 'semanal'
                        ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                        : 'text-[#131711]'
                    }`}
                  >
                    Semanal
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFreq('mensal')}
                    className={`rounded-xl text-xs font-bold cursor-pointer ${
                      newFreq === 'mensal'
                        ? 'bg-[#0B6B3A] text-[#F7F5EF]'
                        : 'text-[#131711]'
                    }`}
                  >
                    Mensal
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="grp-phones" className="block text-xs font-bold text-[#131711] mb-1.5">
                Números +244 dos outros membros (opcional, separados por vírgula)
              </label>
              <textarea
                id="grp-phones"
                rows={2}
                value={newPhonesRaw}
                onChange={(e) => setNewPhonesRaw(e.target.value)}
                placeholder="Ex: 924 111 222, 923 444 555 (ou convida depois com código)"
                className="w-full rounded-2xl bg-[#FFFFFF] border border-[#D4CEBE] p-3.5 text-sm text-[#131711] outline-none focus:border-[#0B6B3A]"
              />
            </div>

            {formError ? (
              <p className="text-xs font-semibold text-[#C83E2B]">{formError}</p>
            ) : null}

            <button
              type="submit"
              disabled={formBusy}
              className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {formBusy ? 'A criar grupo...' : 'Criar grupo agora'}
            </button>
          </form>
        </div>
      ) : null}

      {/* Join Kixikila Modal */}
      {joinOpen ? (
        <div
          className="fixed inset-0 z-50 bg-[#131711]/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Entrar num grupo"
        >
          <form
            onSubmit={(e) => void handleJoinSubmit(e)}
            className="w-full max-w-[420px] bg-[#F7F5EF] rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 animate-sheet-up space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg text-[#131711]">
                Entrar numa Kixikila
              </h3>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD2] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="join-code" className="block text-xs font-bold text-[#131711] mb-1.5">
                Código do grupo
              </label>
              <input
                id="join-code"
                type="text"
                autoFocus
                value={joinCode}
                onChange={(e) => {
                  setJoinError('');
                  setJoinCode(e.target.value.toUpperCase());
                }}
                placeholder="Ex: KX-4829"
                className="w-full min-h-[56px] rounded-2xl bg-[#FFFFFF] border-2 border-[#0B6B3A] px-4 font-mono text-xl font-bold text-[#131711] outline-none uppercase"
              />
            </div>

            {joinError ? (
              <p className="text-xs font-semibold text-[#C83E2B]">{joinError}</p>
            ) : null}

            <button
              type="submit"
              disabled={joinBusy}
              className="w-full min-h-[58px] rounded-2xl bg-[#FFC531] active:bg-[#E8AE19] text-[#131711] font-display font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {joinBusy ? 'A entrar...' : 'Entrar no grupo'}
            </button>
          </form>
        </div>
      ) : null}

      <PinModal
        open={Boolean(pinGroupId)}
        title="Pagar cota de Kixikila"
        summaryLine={activeGroup ? activeGroup.name : ''}
        amountLabel={activeGroup ? formatKz(activeGroup.contributionKz) : ''}
        onSubmitPin={handleConfirmPay}
        onCancel={() => setPinGroupId(null)}
      />
    </div>
  );
};
