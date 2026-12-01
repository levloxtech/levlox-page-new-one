import React from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  BookOpen,
  Layers,
  Laptop,
  Video,
  LifeBuoy,
  Rocket,
  CheckCircle2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

interface ProgramIntroductionProps {
  onCurriculumClick: () => void;
  onProjectsClick: () => void;
}

export const ProgramIntroduction: React.FC<ProgramIntroductionProps> = ({
  onCurriculumClick,
  onProjectsClick,
}) => {
  const { currentMember } = useTheme();
  const navigate = useNavigate();

  const scrollToElement = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const programPillars = [
    {
      id: 'curriculum',
      badge: '45-Day Track',
      title: 'Curriculum',
      subtitle: '9 Industrial Phases • 45 Days',
      image: '/projects/01-Curriculum.png',
      frameBg: '#FFFFFF',
      framePadding: 'p-2.5',
      spec1: '9 Phases',
      spec1Icon: BookOpen,
      spec2: '45 Days',
      spec2Icon: Layers,
      author: 'Abdul Kalam Azad',
      role: 'Lead AI Architect',
      onClick: () => {
        onCurriculumClick();
        scrollToElement('curriculum');
      },
    },
    {
      id: 'projects',
      badge: '11 Systems',
      title: 'Projects',
      subtitle: '11 Corporate Systems',
      image: '/projects/02-Projects.png',
      frameBg: '#181818',
      framePadding: 'p-1',
      spec1: '11 Systems',
      spec1Icon: Layers,
      spec2: 'Docker Ready',
      spec2Icon: CheckCircle2,
      author: 'Abdul Kalam Azad',
      role: 'Production Systems',
      onClick: () => {
        onProjectsClick();
        scrollToElement('projects');
      },
    },
    {
      id: 'coaching',
      badge: 'Live 1:1',
      title: 'Coaching',
      subtitle: '1-on-1 & Cohort Mentorship',
      image: '/projects/03-coaching-1-on-1.png',
      frameBg: '#202124',
      framePadding: 'p-1',
      spec1: 'Live Zoom',
      spec1Icon: Video,
      spec2: 'PR Audits',
      spec2Icon: CheckCircle2,
      author: 'Abdul Kalam Azad',
      role: 'Weekly Mentorship',
      onClick: () => scrollToElement('coaching'),
    },
    {
      id: 'portal',
      badge: '24/7 Access',
      title: 'Portal',
      subtitle: '24/7 Engineering Dashboard',
      image: '/portal1.png',
      frameBg: '#F8FAFC',
      framePadding: 'p-2',
      spec1: 'GPU Compute',
      spec1Icon: Laptop,
      spec2: 'Live Synced',
      spec2Icon: CheckCircle2,
      author: 'Levlox Hub',
      role: 'Student Workspace',
      onClick: () => scrollToElement('portal'),
    },
    {
      id: 'support',
      badge: '< 2h SLA',
      title: 'Support',
      subtitle: 'Async PRs & Instant Debugging',
      image: '/support-system.png',
      frameBg: '#111B21',
      framePadding: 'p-1.5',
      spec1: '< 2h SLA',
      spec1Icon: LifeBuoy,
      spec2: '7 Days/Wk',
      spec2Icon: CheckCircle2,
      author: 'Engineering Ops',
      role: 'Direct Mentors',
      onClick: () => scrollToElement('support'),
    },
    {
      id: 'students-projects',
      badge: 'Live Apps',
      title: 'Student Projects',
      subtitle: 'Production Cloud Deployment',
      image: '/projects/06-students-projects.png',
      frameBg: '#181818',
      framePadding: 'p-1',
      spec1: '6 Live Apps',
      spec1Icon: Rocket,
      spec2: 'Source Code',
      spec2Icon: CheckCircle2,
      author: 'Graduate Fleet',
      role: 'Cohort Alumni',
      isExternalPage: true,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        navigate('/student-projects');
      },
    },
  ];

  return (
    <section id="program" className="py-14 sm:py-20 bg-theme-bg relative border-t border-theme-border transition-colors duration-300">
      {/* Background glow */}
      <div
        className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[300px] blur-[150px] rounded-full pointer-events-none -z-10 opacity-30"
        style={{ background: currentMember.colors.glow }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-12">
          <h2 className="text-2xl sm:text-4xl md:text-5xl font-extrabold text-theme-typo tracking-tight leading-tight">
            Become an Agentic AI Engineer in{' '}
            <span style={{ color: currentMember.colors.dominant }}>
              45 Days
            </span>
          </h2>
          <p className="mt-3 text-theme-textMuted text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            A complete industrial transformation protocol — from core neural foundations to building and deploying autonomous multi-agent workflows with {currentMember.memberName}.
          </p>
        </div>

        {/* 6 Showcase Cards — Full Responsive Grid (1-col Mobile, 2-col Tablet, 3-col Desktop) with Unobstructed Screenshots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {programPillars.map((pillar) => {
            const Icon1 = pillar.spec1Icon;
            const Icon2 = pillar.spec2Icon;

            return (
              <div
                key={pillar.id}
                role="button"
                tabIndex={0}
                onClick={pillar.onClick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pillar.onClick();
                  }
                }}
                className="group relative rounded-2xl overflow-hidden bg-theme-surface border border-theme-border shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col justify-between"
              >
                {/* Clean Top Image Showcase Window — Zero Obscuring Overlays */}
                <div
                  className={`relative w-full aspect-[16/10] overflow-hidden border-b border-theme-border/80 flex items-center justify-center ${pillar.framePadding}`}
                  style={{ backgroundColor: pillar.frameBg }}
                >
                  <img
                    src={pillar.image}
                    alt={pillar.title}
                    loading="lazy"
                    className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                  />
                </div>

                {/* Crisp Editorial Details Body */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3 bg-theme-surface">
                  <div>
                    {/* Badge + Action Row */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border"
                        style={{
                          backgroundColor: currentMember.colors.surfaceMuted,
                          borderColor: currentMember.colors.supporting,
                          color: currentMember.colors.dominant,
                        }}
                      >
                        <span className="text-amber-500">★</span>
                        <span>{pillar.badge}</span>
                      </span>

                      <span
                        className="w-8 h-8 rounded-full border border-theme-border bg-theme-bg flex items-center justify-center transition-all group-hover:scale-110"
                        style={{ color: currentMember.colors.dominant }}
                      >
                        {pillar.isExternalPage ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </span>
                    </div>

                    {/* Title & Subtitle */}
                    <h3 className="text-lg font-extrabold text-theme-typo tracking-tight leading-snug">
                      {pillar.title}
                    </h3>
                    <p
                      className="text-xs font-mono font-semibold mt-0.5 line-clamp-1"
                      style={{ color: currentMember.colors.dominant }}
                    >
                      {pillar.subtitle}
                    </p>
                  </div>

                  {/* Specs & Attribution Footer */}
                  <div className="pt-3 border-t border-theme-border/80 space-y-2">
                    <div className="flex items-center gap-2.5 text-xs text-theme-typo font-mono">
                      <div className="flex items-center gap-1.5">
                        <Icon1 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span className="font-semibold">{pillar.spec1}</span>
                      </div>
                      <span className="text-theme-border font-sans">|</span>
                      <div className="flex items-center gap-1.5">
                        <Icon2
                          className="w-3.5 h-3.5 flex-shrink-0"
                          style={{ color: currentMember.colors.dominant }}
                        />
                        <span className="font-semibold">{pillar.spec2}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-theme-border/50 text-[11px] text-theme-textMuted font-mono flex items-center justify-between gap-2">
                      <span className="truncate">
                        By &bull;{' '}
                        <strong className="text-theme-typo font-sans underline underline-offset-2">
                          {pillar.author}
                        </strong>
                      </span>
                      <span className="flex-shrink-0">{pillar.role}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
