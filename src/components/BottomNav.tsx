import React from 'react';
import { Home, Send, Users, Store, User } from 'lucide-react';
import { MainTab } from '../types/kaiu';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
}

const NAV_ITEMS: Array<{
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  isCenter?: boolean;
}> = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'send', label: 'Enviar', icon: Send },
  { id: 'groups', label: 'Grupos', icon: Users, isCenter: true },
  { id: 'agents', label: 'Agentes', icon: Store },
  { id: 'profile', label: 'Perfil', icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 z-30 bg-[#FFFFFF] border-t border-[#E5DFD2] px-2 pt-1.5 pb-[max(0.55rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 items-end gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          // Proposal 3 signature raised golden yellow center button for Grupos (Kixikila)
          if (item.isCenter) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center justify-end cursor-pointer group"
              >
                <span
                  className={`-mt-6 mb-1 w-14 h-14 rounded-full flex items-center justify-center border-4 border-[#FFFFFF] shadow-md transition-transform active:scale-95 ${
                    isActive
                      ? 'bg-[#0B6B3A] text-[#FFC531] ring-2 ring-[#FFC531]'
                      : 'bg-[#FFC531] text-[#131711]'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={2.3} />
                </span>
                <span
                  className={`text-[12px] leading-tight ${
                    isActive
                      ? 'font-bold text-[#0B6B3A]'
                      : 'font-semibold text-[#131711]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[54px] rounded-2xl transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#0B6B3A]'
                  : 'text-[#5A6056] hover:text-[#131711]'
              }`}
            >
              <Icon
                className="w-6 h-6 mb-1"
                strokeWidth={isActive ? 2.5 : 1.9}
              />
              <span
                className={`text-[12px] leading-tight ${
                  isActive ? 'font-bold text-[#0B6B3A]' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
