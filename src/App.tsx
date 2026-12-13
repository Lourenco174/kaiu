import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Contact, KaiuCelebration, MainTab, ScreenRoute, Transaction } from './types/kaiu';
import { useKaiuStore } from './store/useKaiuStore';
import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PinLockScreen } from './screens/PinLockScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SendScreen } from './screens/SendScreen';
import { ReceiveScreen } from './screens/ReceiveScreen';
import { PayMerchantScreen } from './screens/PayMerchantScreen';
import { AgentsScreen } from './screens/AgentsScreen';
import { GroupsScreen } from './screens/GroupsScreen';
import { VirtualCardScreen } from './screens/VirtualCardScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { BottomNav } from './components/BottomNav';
import { KaiuSuccessScreen } from './components/KaiuSuccessScreen';
import { UssdModal } from './components/UssdModal';
import { extractLocalDigits, formatKz, formatKzNumber } from './utils/format';

function routeToMainTab(route: ScreenRoute): MainTab {
  if (route === 'send') return 'send';
  if (route === 'groups') return 'groups';
  if (route === 'agents') return 'agents';
  if (route === 'profile') return 'profile';
  return 'home';
}

function readInitialDeepLink(): { phone: string; amountKz?: number } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const payPhone = extractLocalDigits(params.get('pay') || '');
    if (payPhone.length !== 9) return null;
    const amountKz = Number(params.get('amount') || '0') || undefined;
    window.history.replaceState({}, '', window.location.pathname);
    return { phone: payPhone, amountKz };
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<ScreenRoute>('splash');
  const [celebration, setCelebration] = useState<KaiuCelebration | null>(null);
  const [ussdOpen, setUssdOpen] = useState(false);
  const [sendPrefill, setSendPrefill] = useState<{ phone: string; amountKz?: number } | null>(
    () => readInitialDeepLink()
  );

  // Starts locked on every cold open so returning users only enter their 4-digit PIN!
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const hiddenSinceRef = useRef<number | null>(null);

  const handleIncomingTransfer = useCallback((tx: Transaction) => {
    setCelebration({
      title: 'KAIU!',
      amountLabel: `+${formatKz(tx.amountKz)}`,
      recipientLabel: `Recebido de ${tx.title}`,
      subDetail: tx.subtitle,
      isOffline: tx.isOffline,
      voiceText: `KAIU! Recebeu ${formatKzNumber(tx.amountKz)} Kwanzas de ${tx.title}.`,
    });
  }, []);

  const {
    state,
    syncing,
    syncNow,
    checkPhone,
    registerAccount,
    loginAccount,
    unlockWithPin,
    logout,
    changePin,
    lookupRecipient,
    setConnectionMode,
    toggleHideBalances,
    moveOfflinePocket,
    sendMoney,
    payMerchant,
    agentOperation,
    payKixikilaContribution,
    createKixikilaGroup,
    joinKixikilaGroup,
    topUpVirtualCard,
    spendVirtualCard,
    toggleFreezeCard,
    setCardTheme,
  } = useKaiuStore(handleIncomingTransfer);

  const hasSavedAccount = Boolean(state.token && state.user.onboarded && state.user.phone);
  const isUnlockedSession = hasSavedAccount && pinUnlocked;

  // Automatically require PIN again when user leaves the app and comes back
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSinceRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const awayMs = hiddenSinceRef.current ? Date.now() - hiddenSinceRef.current : 0;
        hiddenSinceRef.current = null;
        if (hasSavedAccount && pinUnlocked && awayMs >= 4000) {
          setPinUnlocked(false);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [hasSavedAccount, pinUnlocked]);

  const handleSplashFinish = useCallback(() => {
    if (!hasSavedAccount) {
      setRoute('onboarding');
      return;
    }
    setRoute(sendPrefill ? 'send' : 'home');
  }, [hasSavedAccount, sendPrefill]);

  useEffect(() => {
    if (isUnlockedSession && route === 'home' && sendPrefill) {
      setRoute('send');
    }
  }, [isUnlockedSession, route, sendPrefill]);

  const handleAuthSuccess = useCallback(() => {
    setPinUnlocked(true);
    setRoute(sendPrefill ? 'send' : 'home');
  }, [sendPrefill]);

  const handleUnlockPin = useCallback(
    async (pin: string) => {
      const res = await unlockWithPin(pin);
      if (res.ok) {
        setPinUnlocked(true);
        setRoute(sendPrefill ? 'send' : 'home');
      }
      return res;
    },
    [unlockWithPin, sendPrefill]
  );

  // "Sair (bloquear com PIN)" -> locks right back to PIN-only screen
  const handleLockApp = useCallback(() => {
    setPinUnlocked(false);
    setUssdOpen(false);
    setCelebration(null);
  }, []);

  // "Trocar de conta" -> clears remembered account on this device
  const handleSwitchAccount = useCallback(() => {
    setPinUnlocked(false);
    setUssdOpen(false);
    setCelebration(null);
    logout();
    setRoute('onboarding');
  }, [logout]);

  const handleCloseCelebration = useCallback(() => {
    setCelebration(null);
    setRoute('home');
  }, []);

  const handleScanUserPayment = useCallback((phoneDigits: string, amountKz?: number) => {
    setSendPrefill({ phone: phoneDigits, amountKz });
    setRoute('send');
  }, []);

  const handleQuickSendContact = useCallback((contact: Contact) => {
    const digits = extractLocalDigits(contact.phone);
    if (digits.length === 9) {
      setSendPrefill({ phone: digits });
      setRoute('send');
    }
  }, []);

  const showPinLock = route !== 'splash' && hasSavedAccount && !pinUnlocked;
  const showBottomNav = isUnlockedSession && route !== 'splash' && route !== 'onboarding';

  return (
    <div className="min-h-dvh w-full bg-[#E8E3D8] flex justify-center sm:py-5 sm:px-4">
      <div className="w-full max-w-[420px] h-dvh sm:h-[820px] sm:max-h-[92dvh] bg-[#F7F5EF] sm:rounded-[34px] sm:shadow-2xl sm:border sm:border-[#D4CEBE] flex flex-col overflow-hidden relative">
        <main className="flex-1 overflow-y-auto no-scrollbar">
          {route === 'splash' ? (
            <SplashScreen onFinish={handleSplashFinish} />
          ) : showPinLock ? (
            <PinLockScreen
              userName={state.user.name}
              userPhone={state.user.phone}
              onUnlockWithPin={handleUnlockPin}
              onSwitchAccount={handleSwitchAccount}
            />
          ) : !hasSavedAccount || route === 'onboarding' ? (
            <OnboardingScreen
              onCheckPhone={checkPhone}
              onRegister={registerAccount}
              onLogin={loginAccount}
              onSuccess={handleAuthSuccess}
            />
          ) : route === 'home' ? (
            <HomeScreen
              state={state}
              syncing={syncing}
              onSyncNow={() => void syncNow(true)}
              onNavigate={setRoute}
              onQuickSendContact={handleQuickSendContact}
              onSetMode={setConnectionMode}
              onToggleHide={toggleHideBalances}
              onMoveOfflinePocket={moveOfflinePocket}
              onOpenUssd={() => setUssdOpen(true)}
            />
          ) : route === 'send' ? (
            <SendScreen
              state={state}
              prefill={sendPrefill}
              onClearPrefill={() => setSendPrefill(null)}
              onLookupRecipient={lookupRecipient}
              onSend={sendMoney}
              onCelebrate={setCelebration}
            />
          ) : route === 'receive' ? (
            <ReceiveScreen state={state} onBack={() => setRoute('home')} />
          ) : route === 'pay' ? (
            <PayMerchantScreen
              state={state}
              onBack={() => setRoute('home')}
              onScanUserPayment={handleScanUserPayment}
              onPayMerchant={payMerchant}
              onCelebrate={setCelebration}
            />
          ) : route === 'agents' ? (
            <AgentsScreen
              state={state}
              onAgentOperation={agentOperation}
              onCelebrate={setCelebration}
            />
          ) : route === 'groups' ? (
            <GroupsScreen
              state={state}
              onPayContribution={payKixikilaContribution}
              onCreateGroup={createKixikilaGroup}
              onJoinGroup={joinKixikilaGroup}
              onCelebrate={setCelebration}
            />
          ) : route === 'card' ? (
            <VirtualCardScreen
              state={state}
              onBack={() => setRoute('home')}
              onTopUp={topUpVirtualCard}
              onSpend={spendVirtualCard}
              onToggleFreeze={toggleFreezeCard}
              onSelectTheme={setCardTheme}
              onCelebrate={setCelebration}
            />
          ) : route === 'history' ? (
            <HistoryScreen state={state} onBack={() => setRoute('home')} />
          ) : (
            <ProfileScreen
              state={state}
              onNavigate={setRoute}
              onSetMode={setConnectionMode}
              onOpenUssd={() => setUssdOpen(true)}
              onChangePin={changePin}
              onLockApp={handleLockApp}
              onSwitchAccount={handleSwitchAccount}
            />
          )}
        </main>

        {showBottomNav ? (
          <BottomNav
            activeTab={routeToMainTab(route)}
            onSelectTab={(tab) => setRoute(tab)}
          />
        ) : null}

        {isUnlockedSession ? (
          <KaiuSuccessScreen
            celebration={celebration}
            onClose={handleCloseCelebration}
          />
        ) : null}

        {isUnlockedSession ? (
          <UssdModal
            open={ussdOpen}
            state={state}
            onClose={() => setUssdOpen(false)}
            onLookupRecipient={lookupRecipient}
            onSend={sendMoney}
            onPayMerchant={payMerchant}
            onAgentOp={agentOperation}
            onPayKixikila={payKixikilaContribution}
          />
        ) : null}
      </div>
    </div>
  );
};

export default App;
