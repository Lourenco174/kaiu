import React, { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { Contact, KaiuCelebration, MainTab, ScreenRoute, Transaction } from './types/kaiu';
import { useKaiuStore } from './store/useKaiuStore';
import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PinLockScreen } from './screens/PinLockScreen';
import { BottomNav } from './components/BottomNav';
import { KaiuSuccessScreen } from './components/KaiuSuccessScreen';
import { extractLocalDigits, formatKz, formatKzNumber } from './utils/format';

// P0 #5: Route-level code splitting so initial JS bundle stays well below 200 KB
const HomeScreen = lazy(() =>
  import('./screens/HomeScreen').then((m) => ({ default: m.HomeScreen }))
);
const SendScreen = lazy(() =>
  import('./screens/SendScreen').then((m) => ({ default: m.SendScreen }))
);
const ReceiveScreen = lazy(() =>
  import('./screens/ReceiveScreen').then((m) => ({ default: m.ReceiveScreen }))
);
const PayMerchantScreen = lazy(() =>
  import('./screens/PayMerchantScreen').then((m) => ({ default: m.PayMerchantScreen }))
);
const AgentsScreen = lazy(() =>
  import('./screens/AgentsScreen').then((m) => ({ default: m.AgentsScreen }))
);
const GroupsScreen = lazy(() =>
  import('./screens/GroupsScreen').then((m) => ({ default: m.GroupsScreen }))
);
const VirtualCardScreen = lazy(() =>
  import('./screens/VirtualCardScreen').then((m) => ({ default: m.VirtualCardScreen }))
);
const HistoryScreen = lazy(() =>
  import('./screens/HistoryScreen').then((m) => ({ default: m.HistoryScreen }))
);
const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const VerifyReceiptScreen = lazy(() =>
  import('./screens/VerifyReceiptScreen').then((m) => ({ default: m.VerifyReceiptScreen }))
);
const UssdModal = lazy(() =>
  import('./components/UssdModal').then((m) => ({ default: m.UssdModal }))
);

function routeToMainTab(route: ScreenRoute): MainTab {
  if (route === 'send') return 'send';
  if (route === 'groups') return 'groups';
  if (route === 'agents') return 'agents';
  if (route === 'profile' || route === 'verify') return 'profile';
  return 'home';
}

function readInitialDeepLinks(): {
  payPrefill: { phone: string; amountKz?: number } | null;
  verifyCode: string | null;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const verifyParam = (params.get('verify') || '').trim().toUpperCase();
    if (verifyParam) {
      window.history.replaceState({}, '', window.location.pathname);
      return { payPrefill: null, verifyCode: verifyParam };
    }
    const payPhone = extractLocalDigits(params.get('pay') || '');
    if (payPhone.length === 9) {
      const amountKz = Number(params.get('amount') || '0') || undefined;
      window.history.replaceState({}, '', window.location.pathname);
      return { payPrefill: { phone: payPhone, amountKz }, verifyCode: null };
    }
  } catch {
    // ignore URL parsing errors
  }
  return { payPrefill: null, verifyCode: null };
}

const ScreenFallback: React.FC = () => (
  <div className="min-h-[320px] flex items-center justify-center p-6">
    <div className="w-8 h-8 rounded-full border-3 border-[#0B6B3A] border-t-[#FFC531] animate-spin" />
  </div>
);

export const App: React.FC = () => {
  const initialLinks = useRef(readInitialDeepLinks());
  const [route, setRoute] = useState<ScreenRoute>(() =>
    initialLinks.current.verifyCode ? 'verify' : 'splash'
  );
  const [verifyCodePrefill, setVerifyCodePrefill] = useState<string>(
    () => initialLinks.current.verifyCode || ''
  );
  const [celebration, setCelebration] = useState<KaiuCelebration | null>(null);
  const [ussdOpen, setUssdOpen] = useState(false);
  const [sendPrefill, setSendPrefill] = useState<{ phone: string; amountKz?: number } | null>(
    () => initialLinks.current.payPrefill
  );

  // Starts locked on every cold open so returning users only enter their 4-digit PIN
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const hiddenSinceRef = useRef<number | null>(null);

  const handleIncomingTransfer = useCallback((tx: Transaction) => {
    setCelebration({
      title: 'KAIU!',
      amountLabel: `+${formatKz(tx.amountKz)}`,
      recipientLabel: `Recebido de ${tx.title}`,
      subDetail: tx.subtitle,
      receiptCode: tx.receiptCode,
      isOffline: tx.isOffline,
      voiceText: `KAIU! Recebeu ${formatKzNumber(tx.amountKz)} Kwanzas de ${tx.title}.`,
    });
  }, []);

  const {
    state,
    syncing,
    syncNow,
    checkPhone,
    verifyReceipt,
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
    revealVirtualCard,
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

  // Public receipt verification route works even when logged out or PIN-locked!
  const isPublicVerifyView = route === 'verify';
  const showPinLock =
    !isPublicVerifyView && route !== 'splash' && hasSavedAccount && !pinUnlocked;
  const showBottomNav =
    isUnlockedSession && route !== 'splash' && route !== 'onboarding';

  return (
    <div className="min-h-dvh w-full bg-[#E8E3D8] flex justify-center sm:py-5 sm:px-4">
      <div className="w-full max-w-[420px] h-dvh sm:h-[820px] sm:max-h-[92dvh] bg-[#F7F5EF] sm:rounded-[34px] sm:shadow-2xl sm:border sm:border-[#D4CEBE] flex flex-col overflow-hidden relative">
        <main className="flex-1 overflow-y-auto no-scrollbar">
          {route === 'splash' ? (
            <SplashScreen onFinish={handleSplashFinish} />
          ) : isPublicVerifyView ? (
            <Suspense fallback={<ScreenFallback />}>
              <VerifyReceiptScreen
                initialCode={verifyCodePrefill}
                onBack={() => {
                  setVerifyCodePrefill('');
                  setRoute(isUnlockedSession ? 'profile' : hasSavedAccount ? 'home' : 'onboarding');
                }}
                onVerify={verifyReceipt}
              />
            </Suspense>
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
              onOpenVerify={() => {
                setVerifyCodePrefill('');
                setRoute('verify');
              }}
              onSuccess={handleAuthSuccess}
            />
          ) : (
            <Suspense fallback={<ScreenFallback />}>
              {route === 'home' ? (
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
                  onRevealCard={revealVirtualCard}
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
            </Suspense>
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

        {isUnlockedSession && ussdOpen ? (
          <Suspense fallback={null}>
            <UssdModal
              open={ussdOpen}
              state={state}
              onClose={() => setUssdOpen(false)}
              onLookupRecipient={lookupRecipient}
              onVerifyReceipt={verifyReceipt}
              onSend={sendMoney}
              onPayMerchant={payMerchant}
              onAgentOp={agentOperation}
              onPayKixikila={payKixikilaContribution}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
};

export default App;
