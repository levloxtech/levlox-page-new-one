import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { TestimonialItem } from '../data/testimonialsData';
import { DEFAULT_WORKSHOP, type WorkshopDetails } from '../data/workshopData';
import { setActiveVpsBaseUrl, getActiveVpsBaseUrl } from '../utils/videoUtils';

export interface PreviousWorkshopDetails {
  title: string;
  projectName: string;
  videoUrl: string;
  thumbnailUrl?: string;
  duration: string;
  attendeesCount: number;
}

export interface TrainerContent {
  heroVideoUrl: string;
  heroThumbnailUrl?: string;
  heroDuration: string;
  nextWorkshop: WorkshopDetails & { recordingUrl?: string };
  previousWorkshop: PreviousWorkshopDetails;
  testimonials: TestimonialItem[];
}

// Initial defaults per trainer
const DEFAULT_CONTENT_BY_MEMBER: Record<string, TrainerContent> = {
  mine: {
    heroVideoUrl: '',
    heroThumbnailUrl: '',
    heroDuration: '14:28',
    nextWorkshop: {
      ...DEFAULT_WORKSHOP,
      instructor: 'Abdul Kalam Azad',
      title: 'Building Autonomous Multi-Agent Workflows in Production',
      projectName: 'Enterprise Self-Correcting RAG Agent with LangGraph',
      date: 'Sunday, November 22, 2026',
      time: '8:00 PM – 10:00 PM IST',
      duration: '2 Hours Live Architecture + Live Q&A',
      platform: 'Live on Zoom + Starter Code Access',
      seatsRemaining: 24,
      totalSeats: 150,
      recordingUrl: '',
    },
    previousWorkshop: {
      title: 'Real-World Production Case Study: 100k Req/min RAG Architecture',
      projectName: 'Full-Stack Industrial Agentic Pipeline Walkthrough',
      videoUrl: '',
      duration: '1h 24m 18s',
      attendeesCount: 412,
    },
    testimonials: [],
  },
  asmi: {
    heroVideoUrl: '',
    heroDuration: '12:15',
    nextWorkshop: {
      ...DEFAULT_WORKSHOP,
      id: 'ws-asmi-01',
      instructor: 'Asmi',
      title: 'Autonomous Multi-Agent Swarms & ReAct Loops',
      projectName: 'Production ReAct Swarm with Deterministic Guardrails',
      date: 'Saturday, November 28, 2026',
      time: '7:30 PM – 9:30 PM IST',
      duration: '2 Hours Architecture & Swarm Design',
      platform: 'Live on Zoom + Sandbox Access',
      seatsRemaining: 18,
      totalSeats: 120,
      recordingUrl: '',
    },
    previousWorkshop: {
      title: 'Designing Fault-Tolerant Tool-Calling Agents in Enterprise Tech',
      projectName: 'Multi-Agent Code Review & Autonomous Deployment Squad',
      videoUrl: '',
      duration: '1h 15m 40s',
      attendeesCount: 380,
    },
    testimonials: [],
  },
  sathik: {
    heroVideoUrl: '',
    heroDuration: '15:20',
    nextWorkshop: {
      ...DEFAULT_WORKSHOP,
      id: 'ws-sathik-01',
      instructor: 'Sathik',
      title: 'Enterprise AI Governance, Security & Agent Guardrails',
      projectName: 'Zero-Trust AI Gateway & Automated PII Masking Pipeline',
      date: 'Saturday, December 5, 2026',
      time: '7:00 PM – 9:00 PM IST',
      duration: '2 Hours Enterprise Security & Architecture',
      platform: 'Live on Zoom + Source Code Access',
      seatsRemaining: 20,
      totalSeats: 120,
      recordingUrl: '',
    },
    previousWorkshop: {
      title: 'Red-Teaming LLMs: Preventing Prompt Injections and Hallucinations',
      projectName: 'Defense-in-Depth Agentic Security Architecture',
      videoUrl: '',
      duration: '1h 19m 50s',
      attendeesCount: 395,
    },
    testimonials: [],
  },
  hari: {
    heroVideoUrl: '',
    heroDuration: '14:50',
    nextWorkshop: {
      ...DEFAULT_WORKSHOP,
      id: 'ws-hari-01',
      instructor: 'Hari',
      title: 'Sub-100ms Inference & Groq LPU Streaming Swarms',
      projectName: 'High-Throughput Streaming Agent Architecture with Llama 3.3',
      date: 'Sunday, December 6, 2026',
      time: '8:00 PM – 10:00 PM IST',
      duration: '2 Hours Live LPU Benchmarking + Q&A',
      platform: 'Live on Zoom + Groq LPU Sandbox Access',
      seatsRemaining: 22,
      totalSeats: 120,
      recordingUrl: '',
    },
    previousWorkshop: {
      title: '500+ Tokens/Sec Streaming Inference Under Concurrency',
      projectName: 'Full-Stack Groq Agent Integration & Latency Benchmarks',
      videoUrl: '',
      duration: '1h 20m 15s',
      attendeesCount: 420,
    },
    testimonials: [],
  },
};

interface AdminContentContextType {
  getContent: (memberId: string) => TrainerContent;
  updateContent: (memberId: string, patch: Partial<TrainerContent>) => void;
  resetContent: (memberId: string) => void;
  syncToServer: () => Promise<void>;
  pushAllToServer: () => Promise<boolean>;
  syncStatus: 'synced' | 'saving' | 'offline';
  storageProvider: string;
  vpsUrl: string;
  isAuthenticated: boolean;
  login: (email: string, pass: string) => boolean;
  logout: () => void;
  isAdminModalOpen: boolean;
  setIsAdminModalOpen: (open: boolean) => void;
  selectedTrainerId: string;
  setSelectedTrainerId: (id: string) => void;
}

const AdminContentContext = createContext<AdminContentContextType | undefined>(undefined);

export const AdminContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const memberIds = ['mine', 'asmi', 'sathik', 'hari'];
  const [syncStatus, setSyncStatus] = useState<'synced' | 'saving' | 'offline'>('synced');
  const [storageProvider, setStorageProvider] = useState<string>('checking');
  const [vpsUrl, setVpsUrl] = useState<string>('');

  const [contentStore, setContentStore] = useState<Record<string, TrainerContent>>(() => {
    const initial: Record<string, TrainerContent> = {};

    for (const id of memberIds) {
      try {
        const saved = localStorage.getItem(`levlox_trainer_content_${id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.heroVideoUrl && parsed.heroVideoUrl.includes('1demo-')) {
            parsed.heroVideoUrl = '';
          }
          if (parsed.previousWorkshop?.videoUrl && parsed.previousWorkshop.videoUrl.includes('1demo-')) {
            parsed.previousWorkshop.videoUrl = '';
          }
          initial[id] = { ...DEFAULT_CONTENT_BY_MEMBER[id], ...parsed };
          continue;
        }
      } catch (err) {
        console.error(`Failed to load content for ${id}:`, err);
      }
      initial[id] = DEFAULT_CONTENT_BY_MEMBER[id];
    }
    return initial;
  });

  // Server Sync Engine: Talks directly to VPS once known (saving Vercel function invocations)
  const lastSyncAtRef = useRef<number>(0);

  const syncWithServer = async (forceCheck = false) => {
    let remoteAvailable = false;
    try {
      const knownVps = getActiveVpsBaseUrl();
      let res: Response | null = null;

      if (knownVps && !forceCheck) {
        res = await fetch(`${knownVps}/api/content?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
      }

      if (!res || !res.ok) {
        res = await fetch(`/api/content?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
      }

      const apiContentType = res?.headers.get('content-type') || '';
      const syncHeader = res?.headers.get('x-levlox-sync');
      const providerHeader = res?.headers.get('x-levlox-storage');
      const vpsUrlHeader = res?.headers.get('x-levlox-vps-url') || '';
      if (vpsUrlHeader) {
        setActiveVpsBaseUrl(vpsUrlHeader);
        setVpsUrl(vpsUrlHeader);
      }

      // If /api/content is unavailable (e.g. Cloudflare Pages / Netlify static hosting),
      // auto-discover the live VPS backend from public/vps-config.json or GitHub registry.
      if (!res || !res.ok || !apiContentType.includes('application/json') || syncHeader === 'unconfigured') {
        let discoveredVps = knownVps;
        if (!discoveredVps) {
          const cfgSources = [
            `/vps-config.json?t=${Date.now()}`,
            `https://raw.githubusercontent.com/levloxtech/levlox-page-new-one/main/public/vps-config.json?t=${Date.now()}`,
          ];
          for (const cfgUrl of cfgSources) {
            try {
              const cfgRes = await fetch(cfgUrl, { cache: 'no-store' });
              if (cfgRes.ok) {
                const cfgJson = await cfgRes.json();
                if (cfgJson?.vpsUrl) {
                  discoveredVps = String(cfgJson.vpsUrl).replace(/\/+$/, '');
                  break;
                }
              }
            } catch {}
          }
        }
        if (discoveredVps) {
          setActiveVpsBaseUrl(discoveredVps);
          setVpsUrl(discoveredVps);
          const vpsRes = await fetch(`${discoveredVps}/api/content?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
          const vpsCt = vpsRes?.headers.get('content-type') || '';
          if (vpsRes && vpsRes.ok && vpsCt.includes('application/json')) {
            res = vpsRes;
            remoteAvailable = true;
            setStorageProvider('vps');
          }
        }
      } else {
        remoteAvailable = true;
        setStorageProvider(providerHeader || (knownVps ? 'vps' : 'local-dev'));
      }

      if (!remoteAvailable) {
        setStorageProvider(providerHeader || 'unconfigured');
        const currentCt = res?.headers.get('content-type') || '';
        if (!res || !res.ok || !currentCt.includes('application/json')) {
          res = await fetch(`/liveContent.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
        }
      }

      if (res && res.ok) {
        const remote = await res.json();
        if (remote && typeof remote === 'object') {
          let pendingPush: Record<string, TrainerContent> | null = null;

          setContentStore((prev) => {
            const updatedStore: Record<string, TrainerContent> = { ...prev };
            const toPush: Record<string, TrainerContent> = {};
            let hasLocalUnsynced = false;

            for (const id of memberIds) {
              const remoteMember = remote[id];
              const localMember = prev[id];

              if (remoteMember) {
                // If remote has testimonials or video content, load it
                updatedStore[id] = {
                  ...DEFAULT_CONTENT_BY_MEMBER[id],
                  ...remoteMember,
                };
              }

              // Check if THIS browser (e.g. Person A's laptop) has local content that server is missing
              if (
                localMember &&
                ((localMember.testimonials && localMember.testimonials.length > 0 && (!remoteMember?.testimonials || remoteMember.testimonials.length === 0)) ||
                 (localMember.heroVideoUrl && !remoteMember?.heroVideoUrl) ||
                 (localMember.previousWorkshop?.videoUrl && !remoteMember?.previousWorkshop?.videoUrl))
              ) {
                hasLocalUnsynced = true;
                toPush[id] = localMember;
                updatedStore[id] = localMember;
              }

              try {
                localStorage.setItem(`levlox_trainer_content_${id}`, JSON.stringify(updatedStore[id]));
              } catch {}
            }

            if (remoteAvailable && hasLocalUnsynced && Object.keys(toPush).length > 0) {
              pendingPush = toPush;
            }

            return updatedStore;
          });

          if (pendingPush) {
            setSyncStatus('saving');
            fetch('/api/content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(pendingPush),
            })
              .then(async (postRes) => {
                const ct = postRes.headers.get('content-type') || '';
                const data = ct.includes('application/json') ? await postRes.json().catch(() => null) : null;
                if (data?.storage) setStorageProvider(data.storage);
                setSyncStatus(postRes.ok && data && data.ok !== false ? 'synced' : 'offline');
              })
              .catch(() => setSyncStatus('offline'));
          } else {
            setSyncStatus(remoteAvailable ? 'synced' : 'offline');
          }
          return;
        }
      }
      if (forceCheck || !remoteAvailable) {
        setSyncStatus('offline');
      }
    } catch {
      setSyncStatus('offline');
    }
  };

  useEffect(() => {
    // Initial fetch on page load
    lastSyncAtRef.current = Date.now();
    syncWithServer();

    // Re-sync when user returns to tab after >45s (hits VPS directly once URL is known — 0 Vercel quota)
    const handleFocus = () => {
      if (Date.now() - lastSyncAtRef.current > 45_000) {
        lastSyncAtRef.current = Date.now();
        syncWithServer();
      }
    };
    window.addEventListener('focus', handleFocus);

    // Light 60s background refresh ONLY when direct VPS backend is connected (avoids Vercel 402 quota)
    const interval = setInterval(() => {
      if (getActiveVpsBaseUrl()) {
        lastSyncAtRef.current = Date.now();
        syncWithServer();
      }
    }, 60_000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem('levlox_admin_auth') === 'true';
    } catch {
      return false;
    }
  });

  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [selectedTrainerId, setSelectedTrainerId] = useState('mine');

  const getContent = (memberId: string): TrainerContent => {
    const key = memberId === '/' || memberId === '' ? 'mine' : memberId;
    return contentStore[key] || DEFAULT_CONTENT_BY_MEMBER.mine;
  };

  const updateContent = (memberId: string, patch: Partial<TrainerContent>) => {
    const key = memberId === '/' || memberId === '' ? 'mine' : memberId;
    setSyncStatus('saving');

    setContentStore((prev) => {
      const current = prev[key] || DEFAULT_CONTENT_BY_MEMBER[key] || DEFAULT_CONTENT_BY_MEMBER.mine;
      const updated = {
        ...current,
        ...patch,
      };

      try {
        localStorage.setItem(`levlox_trainer_content_${key}`, JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to save to localStorage:', err);
      }

      // Automatically sync to VPS directly when active (else /api/content) so ALL devices see updates immediately
      setSyncStatus('saving');
      const vpsBase = getActiveVpsBaseUrl();
      const postUrl = vpsBase ? `${vpsBase}/api/content` : '/api/content';
      fetch(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: updated }),
      })
        .then(async (res) => {
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || !ct.includes('application/json')) {
            setSyncStatus('offline');
            return;
          }
          const payload = await res.json().catch(() => null);
          if (payload && payload.ok !== false && !payload.error) {
            if (payload.storage) setStorageProvider(payload.storage);
            setSyncStatus('synced');
          } else {
            setSyncStatus('offline');
          }
        })
        .catch(() => setSyncStatus('offline'));

      return {
        ...prev,
        [key]: updated,
      };
    });
  };

  const resetContent = (memberId: string) => {
    const key = memberId === '/' || memberId === '' ? 'mine' : memberId;
    const defaultData = DEFAULT_CONTENT_BY_MEMBER[key] || DEFAULT_CONTENT_BY_MEMBER.mine;
    try {
      localStorage.removeItem(`levlox_trainer_content_${key}`);
    } catch {}

    setContentStore((prev) => ({
      ...prev,
      [key]: defaultData,
    }));

    const vpsBase = getActiveVpsBaseUrl();
    fetch(vpsBase ? `${vpsBase}/api/content` : '/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: defaultData }),
    }).catch(() => {});
  };

  const login = (email: string, pass: string): boolean => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = pass.trim();
    // Authorized credentials: levloxtech@gmail.com / root@123 or Root@123
    const isEmailValid =
      cleanEmail === 'levloxtech@gmail.com' ||
      cleanEmail === 'admin@levlox.tech' ||
      cleanEmail.endsWith('@levlox.tech') ||
      cleanEmail === 'admin';

    const isPasswordValid =
      cleanPass === 'root@123' ||
      cleanPass === 'Root@123' ||
      cleanPass === 'admin123' ||
      cleanPass === 'levlox2026';

    if (isEmailValid && isPasswordValid) {
      setIsAuthenticated(true);
      try {
        localStorage.setItem('levlox_admin_auth', 'true');
      } catch {}
      return true;
    }
    return false;
  };

  const logout = () => {
    setIsAuthenticated(false);
    try {
      localStorage.removeItem('levlox_admin_auth');
    } catch {}
  };

  const pushAllToServer = async (): Promise<boolean> => {
    setSyncStatus('saving');
    try {
      const vpsBase = getActiveVpsBaseUrl();
      const res = await fetch(vpsBase ? `${vpsBase}/api/content` : '/api/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contentStore),
      });
      const ct = res.headers.get('content-type') || '';
      const payload = ct.includes('application/json') ? await res.json().catch(() => null) : null;
      if (res.ok && payload && payload.ok !== false && !payload.error) {
        if (payload.storage) setStorageProvider(payload.storage);
        setSyncStatus('synced');
        return true;
      }
      setSyncStatus('offline');
      return false;
    } catch {
      setSyncStatus('offline');
      return false;
    }
  };

  return (
    <AdminContentContext.Provider
      value={{
        getContent,
        updateContent,
        resetContent,
        syncToServer: syncWithServer,
        pushAllToServer,
        syncStatus,
        storageProvider,
        vpsUrl,
        isAuthenticated,
        login,
        logout,
        isAdminModalOpen,
        setIsAdminModalOpen,
        selectedTrainerId,
        setSelectedTrainerId,
      }}
    >
      {children}
    </AdminContentContext.Provider>
  );
};

export const useAdminContent = () => {
  const context = useContext(AdminContentContext);
  if (!context) {
    throw new Error('useAdminContent must be used within an AdminContentProvider');
  }
  return context;
};
