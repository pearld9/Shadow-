import { useState, type ReactNode } from 'react';
import {
  Activity,
  Eye,
  Fingerprint,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Network,
  RefreshCw,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { NavSection, ShadowUserProfile, WorkspaceMode } from '../types/shadow.ts';
import { ShadowMark } from './ShadowMark.tsx';

interface SidebarLayoutProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mode: WorkspaceMode;
  onSwitchMode: (mode: WorkspaceMode) => void;
  isAuthenticated: boolean;
  profile: ShadowUserProfile | null;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
  syncing?: boolean;
  unreadAlertsCount?: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'digital-identity', label: 'Digital Identity', icon: Fingerprint },
  { id: 'ai-guardian', label: 'AI Guardian', icon: ShieldAlert },
  { id: 'content-protection', label: 'Content Protection', icon: Eye },
  { id: 'privacy-center', label: 'Privacy Center', icon: Lock },
  { id: 'exposure-timeline', label: 'Exposure Timeline', icon: Activity },
  { id: 'privacy-constellation', label: 'Privacy Constellation', icon: Network },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  'digital-identity': 'Digital Identity',
  'ai-guardian': 'AI Guardian',
  'content-protection': 'Content Protection',
  'privacy-center': 'Privacy Center',
  'exposure-timeline': 'Exposure Timeline',
  'privacy-constellation': 'Privacy Constellation',
  settings: 'Settings',
};

export function SidebarLayout({
  activeSection,
  onSelectSection,
  mode,
  onSwitchMode,
  isAuthenticated,
  profile,
  onSignIn,
  onSignOut,
  authLoading,
  syncing = false,
  unreadAlertsCount = 0,
  children,
}: SidebarLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  const displayName = isAuthenticated
    ? profile?.displayName || profile?.email.split('@')[0] || 'Account'
    : 'Elena Vance';

  const accountSubtitle = isAuthenticated
    ? profile?.email || 'Authenticated'
    : 'Demo Preview · Sign in to save';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between px-4 py-5 bg-[#0B0C11] border-r border-white/[0.07]">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex items-center gap-2.5 text-left rounded-md cursor-pointer group"
          >
            <ShadowMark size={24} />
            <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap group-hover:text-[#C4BDFF] transition-colors">
              SHADOW
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-2 text-zinc-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Primary Navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#161824] text-white font-medium border border-white/[0.08] shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      active ? 'text-[#9D91FF]' : 'text-zinc-500'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.id === 'exposure-timeline' && unreadAlertsCount > 0 && (
                  <span className="font-mono-tabular text-[11px] text-rose-300 shrink-0">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-white/[0.07] space-y-3">
        <div className="px-2 space-y-1.5">
          <div className="text-xs text-zinc-400">Workspace dataset</div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#12141D] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => onSwitchMode('demo')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'demo'
                  ? 'bg-[#7C6CF6] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Demo Data
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('personal')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'personal'
                  ? 'bg-[#7C6CF6] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Personal
            </button>
          </div>
        </div>

        <div className="px-2 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleNav('settings')}
            className="flex items-center gap-2.5 min-w-0 text-left rounded-md hover:bg-white/[0.04] p-1 -ml-1 transition-colors cursor-pointer flex-1"
            title="Open Account & Privacy Settings"
          >
            {isAuthenticated && profile?.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover border border-white/[0.14] shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-[#1A1C28] border border-white/[0.1] flex items-center justify-center text-xs font-medium text-zinc-200 shrink-0">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100 truncate">{displayName}</div>
              <div className="text-xs text-zinc-500 truncate">{accountSubtitle}</div>
            </div>
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authLoading}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 text-zinc-400 hover:text-white rounded-md hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              aria-label="Sign in with Google"
              title="Sign in with Google"
              className="p-2 text-[#9D91FF] hover:text-white rounded-md hover:bg-[#7C6CF6]/20 transition-colors shrink-0 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#08080C] text-[#F4F5F8] flex">
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[272px] max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 border-b border-white/[0.07] bg-[#08080C]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-white rounded-md min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => onSelectSection('overview')}
                className="text-zinc-500 hover:text-zinc-200 hidden sm:inline whitespace-nowrap transition-colors cursor-pointer"
              >
                SHADOW
              </button>
              <span className="text-zinc-600 hidden sm:inline">/</span>
              <span className="font-medium text-zinc-100 truncate">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {syncing && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#C4BDFF]">
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span className="hidden sm:inline">Syncing</span>
              </span>
            )}
            <span className="text-xs text-zinc-400 hidden md:inline whitespace-nowrap">
              {mode === 'demo' ? 'DEMO DATA' : 'PERSONAL VAULT'}
              <span className="mx-2 text-zinc-600">·</span>
              The unseen, understood.
            </span>

            {!isAuthenticated ? (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="px-3.5 py-1.5 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Connecting...' : 'Sign in with Google'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectSection('digital-identity')}
                className="px-3.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Analyze Footprint
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
