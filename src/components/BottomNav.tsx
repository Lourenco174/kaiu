import React from 'react';
import { Home, Send, Users, Store, User } from 'lucide-react';
import { MainTab } from '../types/kaiu';

interface BottomNavProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
}

const NAV_ITEMS: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'send', label: 'Enviar', icon: Send },
  { id: 'groups', label: 'Grupos', icon: Users },
  { id: 'agents', label: 'Agentes', icon: Store },
  { id: 'profile', label: 'Perfil', icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 z-30 bg-[#FFFFFF] border-t border-[#E5DFD2] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[60px] rounded-2xl transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#E6F2EB] text-[#0B6B3A]'
                  : 'text-[#5A6056] hover:bg-[#F7F5EF]'
              }`}
            >
              {isActive ? (
                <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-[#FFC531]" />
              ) : null}
              <Icon className="w-6 h-6 mb-0.5" strokeWidth={isActive ? 2.4 : 2} />
              <span className={`text-[12px] leading-tight ${isActive ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
