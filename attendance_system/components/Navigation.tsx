'use client';

import { Home, Clock, User } from 'lucide-react';

interface NavigationProps {
  activeTab: 'home' | 'history' | 'profile';
  onTabChange: (tab: 'home' | 'history' | 'profile') => void;
  userRole: 'student' | 'lecturer';
}

export default function Navigation({
  activeTab,
  onTabChange,
  userRole,
}: NavigationProps) {
  const navItems = [
    { id: 'home' as const, label: 'Home', icon: Home },
    { id: 'history' as const, label: 'History', icon: Clock },
    { id: 'profile' as const, label: 'Profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-border">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onTabChange(id)}
            className={`flex-1 py-4 px-4 flex flex-col items-center gap-1 transition-all ${
              activeTab === id
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon size={24} />
            <span className="text-xs font-medium">{label}</span>
            {activeTab === id && (
              <div className="w-1 h-1 bg-primary rounded-full mt-1"></div>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
