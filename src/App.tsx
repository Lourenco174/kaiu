import React, { useState, useCallback } from 'react';
import { KaiuCelebration, MainTab, ScreenRoute } from './types/kaiu';
import { useKaiuStore } from './store/useKaiuStore';
import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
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

function routeToMainTab(route: ScreenRoute): MainTab {
  if (route === 'send') return 'send';
  if (route === 'groups') return 'groups';
  if (route === 'agents') return 'agents';
  if (route === 'profile') return 'profile';
  return 'home';
}

export const App: React.FC = () => {
  const {
    state,
    completeOnboarding,
    setConnectionMode,
    toggleHideBalances,
    resetDemoData,
    moveOfflinePocket,
    sendMoney,
    simulateReceiveMoney,
    payMerchant,
    agentOperation,
    payKixikilaContribution,
    createKixikilaGroup,
    topUpVirtualCard,
    spendVirtualCard,
    toggleFreezeCard,
  } = useKaiuStore();

  const [route, setRoute] = useState<ScreenRoute>('splash');
  const [forceOnboarding, setForceOnboarding] = useState(false);
  const [celebration, setCelebration] = useState<KaiuCelebration | null>(null);
  const [ussdOpen, setUssdOpen] = useState(false);

  const handleSplashFinish = useCallback(() => {
    if (forceOnboarding || !state.user.onboarded) {
      setForceOnboarding(false);
      setRoute('onboarding');
      return;
    }
    setRoute('home');
  }, [forceOnboarding, state.user.onboarded]);

  const handleCompleteOnboarding = useCallback(
    (name: string, phone: string, pin: string) => {
      completeOnboarding(name, phone, pin);
      setRoute('home');
    },
    [completeOnboarding]
  );

  const handleCloseCelebration = useCallback(() => {
    setCelebration(null);
    setRoute('home');
  }, []);

  const showBottomNav = route !== 'splash' && route !== 'onboarding';

  return (
    <div className="min-h-dvh w-full bg-[#E8E3D8] flex justify-center sm:py-5 sm:px-4">
      {/* Mobile-first phone shell (max 420px) */}
      <div className="w-full max-w-[420px] h-dvh sm:h-[820px] sm:max-h-[92dvh] bg-[#F7F5EF] sm:rounded-[34px] sm:shadow-2xl sm:border sm:border-[#D4CEBE] flex flex-col overflow-hidden relative">
        <main className="flex-1 overflow-y-auto no-scrollbar">
          {route === 'splash' ? (
            <SplashScreen onFinish={handleSplashFinish} />
          ) : route === 'onboarding' ? (
            <OnboardingScreen
              defaultName={state.user.name}
              defaultPhone={state.user.phone}
              defaultPin={state.user.pin}
              onComplete={handleCompleteOnboarding}
            />
          ) : route === 'home' ? (
            <HomeScreen
              state={state}
              onNavigate={setRoute}
              onSetMode={setConnectionMode}
              onToggleHide={toggleHideBalances}
              onMoveOfflinePocket={moveOfflinePocket}
              onOpenUssd={() => setUssdOpen(true)}
            />
          ) : route === 'send' ? (
            <SendScreen
              state={state}
              onSend={sendMoney}
              onCelebrate={setCelebration}
            />
          ) : route === 'receive' ? (
            <ReceiveScreen
              state={state}
              onBack={() => setRoute('home')}
              onSimulateReceive={simulateReceiveMoney}
              onCelebrate={setCelebration}
            />
          ) : route === 'pay' ? (
            <PayMerchantScreen
              state={state}
              onBack={() => setRoute('home')}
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
              onCelebrate={setCelebration}
            />
          ) : route === 'card' ? (
            <VirtualCardScreen
              state={state}
              onBack={() => setRoute('home')}
              onTopUp={topUpVirtualCard}
              onSpend={spendVirtualCard}
              onToggleFreeze={toggleFreezeCard}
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
              onReplayOnboarding={() => {
                setForceOnboarding(true);
                setRoute('splash');
              }}
              onResetDemo={() => resetDemoData(true)}
            />
          )}
        </main>

        {showBottomNav ? (
          <BottomNav
            activeTab={routeToMainTab(route)}
            onSelectTab={(tab) => setRoute(tab)}
          />
        ) : null}

        <KaiuSuccessScreen
          celebration={celebration}
          onClose={handleCloseCelebration}
        />

        <UssdModal
          open={ussdOpen}
          state={state}
          onClose={() => setUssdOpen(false)}
          onSend={sendMoney}
          onPayMerchant={payMerchant}
          onAgentOp={agentOperation}
          onPayKixikila={payKixikilaContribution}
        />
      </div>
    </div>
  );
};

export default App;
