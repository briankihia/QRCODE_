'use client';

import { Home, Clock, User, Radio, Activity } from 'lucide-react';

interface NavigationProps {
  activeTab: 'home' | 'history' | 'profile';
  onTabChange: (tab: 'home' | 'history' | 'profile') => void;
  userRole?: 'student' | 'lecturer' | 'admin';
}

export default function Navigation({
  activeTab,
  onTabChange,
  userRole = 'student',
}: NavigationProps) {
  const navItems = [
    {
      id: 'home' as const,
      label: 'Home',
      tag: userRole === 'lecturer' ? 'BEACON' : 'CHECK-IN',
      icon: Home,
    },
    {
      id: 'history' as const,
      label: 'History',
      tag: 'TIMELINE',
      icon: Clock,
    },
    {
      id: 'profile' as const,
      label: 'Profile',
      tag: 'IDENTITY',
      icon: User,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#0A0B0D]/85 backdrop-blur-md border-t border-white/10 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-10px_25px_rgba(0,0,0,0.5)]">
      <div className="flex items-center justify-around max-w-md mx-auto px-3 py-2">
        {navItems.map(({ id, label, tag, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className={`relative flex-1 py-1.5 px-3 flex flex-col items-center gap-1 rounded-xl transition-all duration-200 group active:scale-95 ${
                isActive
                  ? 'text-[#3ED6B8]'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {/* Active top glow pill */}
              {isActive && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-gradient-to-r from-transparent via-[#3ED6B8] to-transparent shadow-[0_0_8px_#3ED6B8]" />
              )}

              <div
                className={`p-1.5 rounded-lg transition-all ${
                  isActive
                    ? 'bg-[#173F38]/60 text-[#3ED6B8] ring-1 ring-[#3ED6B8]/40 shadow-[0_0_12px_rgba(62,214,184,0.2)]'
                    : 'group-hover:bg-[#131519]'
                }`}
              >
                <Icon size={20} className={isActive ? 'animate-pulse' : ''} />
              </div>

              <div className="flex flex-col items-center leading-none">
                <span className="text-[11px] font-semibold tracking-wide">
                  {label}
                </span>
                <span className="font-mono text-[8px] tracking-wider text-zinc-500 uppercase mt-0.5">
                  {tag}
                </span>
              </div>

              {isActive && (
                <div className="w-1 h-1 bg-[#3ED6B8] rounded-full mt-0.5 shadow-[0_0_6px_#3ED6B8]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
