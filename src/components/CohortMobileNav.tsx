import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, BookOpen, Briefcase, Video, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

type TabId = 'home' | 'curriculum' | 'projects' | 'workshop' | 'enroll';

interface NavTabItem {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  targetId: string;
}

const TABS: NavTabItem[] = [
  { id: 'home', label: 'Home', icon: Home, targetId: 'hero' },
  { id: 'curriculum', label: 'Curriculum', icon: BookOpen, targetId: 'curriculum' },
  { id: 'projects', label: 'Projects', icon: Briefcase, targetId: 'projects' },
  { id: 'workshop', label: 'Workshop', icon: Video, targetId: 'previous-workshop' },
  { id: 'enroll', label: 'Enroll', icon: Sparkles, targetId: 'application-form' },
];

export const CohortMobileNav: React.FC = () => {
  const { currentMember, isDarkMode } = useTheme();
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const manualLockUntilRef = useRef<number>(0);

  // Active pill color with crisp white-text contrast across all 4 cohort themes
  const activeColor =
    currentMember.id === 'mine'
      ? currentMember.colors.dominantHover
      : currentMember.colors.dominant;

  // Accurate document-relative scroll spy sorted by real vertical DOM position
  const updateActiveTabFromScroll = useCallback(() => {
    if (Date.now() < manualLockUntilRef.current) return;

    const scrollY = window.scrollY;
    const viewportBottom = scrollY + window.innerHeight;
    const docHeight = document.documentElement.scrollHeight;

    // Near top of page -> Home
    if (scrollY < 240) {
      setActiveTab('home');
      return;
    }

    // Near bottom of page -> Enroll
    if (viewportBottom >= docHeight - 100) {
      setActiveTab('enroll');
      return;
    }

    const probeY = scrollY + 180;

    // Measure actual page Y positions and sort bottom-to-top regardless of TABS display order
    const measuredSections = TABS.filter((t) => t.id !== 'home')
      .map((t) => {
        const el = document.getElementById(t.targetId);
        if (!el) return null;
        return {
          id: t.id,
          top: el.getBoundingClientRect().top + scrollY,
        };
      })
      .filter((item): item is { id: TabId; top: number } => item !== null)
      .sort((a, b) => b.top - a.top);

    for (const sec of measuredSections) {
      if (probeY >= sec.top) {
        setActiveTab(sec.id);
        return;
      }
    }

    setActiveTab('home');
  }, []);

  useEffect(() => {
    const rafId = requestAnimationFrame(updateActiveTabFromScroll);
    window.addEventListener('scroll', updateActiveTabFromScroll, { passive: true });
    window.addEventListener('resize', updateActiveTabFromScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateActiveTabFromScroll);
      window.removeEventListener('resize', updateActiveTabFromScroll);
    };
  }, [updateActiveTabFromScroll, currentMember.id]);

  const handleTabClick = (tab: NavTabItem, e: React.MouseEvent) => {
    e.preventDefault();
    setActiveTab(tab.id);
    manualLockUntilRef.current = Date.now() + 850;

    if (tab.id === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const el = document.getElementById(tab.targetId);
    if (el) {
      const headerOffset = 84;
      const elementTop = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: Math.max(0, elementTop - headerOffset),
        behavior: 'smooth',
      });
    }
  };

  return (
    <nav
      aria-label="Cohort Mobile Bottom Navigation"
      className="fixed bottom-3 left-3 right-3 z-40 md:hidden select-none pointer-events-none"
      style={{
        bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div
        className={`pointer-events-auto max-w-md mx-auto backdrop-blur-xl rounded-[26px] p-1.5 flex items-center justify-between gap-1 border shadow-[0_12px_36px_rgba(15,23,42,0.18)] transition-colors duration-300 ${
          isDarkMode
            ? 'bg-[#131420]/95 border-white/15'
            : 'bg-white/95 border-slate-200/90'
        }`}
      >
        {TABS.map((tab) => {
          const IconComponent = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={(e) => handleTabClick(tab, e)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-w-0 flex-1 flex flex-col items-center justify-center py-2 px-1 rounded-[20px] transition-all duration-200 cursor-pointer active:scale-95 ${
                isActive
                  ? 'text-white font-bold shadow-sm'
                  : isDarkMode
                  ? 'text-slate-300 hover:text-white font-medium'
                  : 'text-slate-600 hover:text-slate-950 font-medium'
              }`}
              style={
                isActive
                  ? {
                      backgroundColor: activeColor,
                      boxShadow: `0 6px 16px -2px ${currentMember.colors.glow}`,
                    }
                  : undefined
              }
            >
              <IconComponent className="w-[18px] h-[18px] stroke-[2.2] flex-shrink-0" />
              <span className="text-[10px] leading-tight tracking-tight mt-0.5 truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
