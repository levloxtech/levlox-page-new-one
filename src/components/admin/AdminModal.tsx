import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Lock,
  Mail,
  Calendar,
  Clock,
  Users,
  Check,
  AlertCircle,
  ExternalLink,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  LogOut,
  Play,
  CheckCircle,
  Film,
  Sparkles,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { useAdminContent, type TrainerContent } from '../../context/AdminContentContext';
import { useTheme } from '../../context/ThemeContext';
import { MEMBERS_DATA } from '../../data/membersData';
import { parseVideoUrl, parseImageUrl } from '../../utils/videoUtils';
import { MediaInputControl } from './MediaInputControl';
import { AdaptiveThumbnail } from '../AdaptiveThumbnail';
import { CleanVideoPlayer } from '../CleanVideoPlayer';
import type { TestimonialItem } from '../../data/testimonialsData';

function stripDeadBlobUrls(data: TrainerContent): TrainerContent {
  const clean = (u?: string) => (u && u.trim().startsWith('blob:') ? '' : u || '');
  return {
    ...data,
    heroVideoUrl: clean(data.heroVideoUrl),
    heroThumbnailUrl: clean(data.heroThumbnailUrl),
    previousWorkshop: {
      ...data.previousWorkshop,
      videoUrl: clean(data.previousWorkshop?.videoUrl),
      thumbnailUrl: clean(data.previousWorkshop?.thumbnailUrl),
    },
    testimonials: Array.isArray(data.testimonials)
      ? data.testimonials.map((t) => ({
          ...t,
          imageUrl: clean(t.imageUrl),
          videoUrl: clean(t.videoUrl),
          linkedinUrl: clean(t.linkedinUrl),
        }))
      : [],
  };
}

export const AdminModal: React.FC = () => {
  const {
    isAuthenticated,
    login,
    logout,
    isAdminModalOpen,
    setIsAdminModalOpen,
    getContent,
    updateContent,
    resetContent,
    syncToServer,
    pushAllToServer,
    syncStatus,
    storageProvider,
    selectedTrainerId,
    setSelectedTrainerId,
  } = useAdminContent();

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<'hero' | 'workshop' | 'previous' | 'testimonials'>('hero');
  const [saveToast, setSaveToast] = useState<{
    message: string;
    variant: 'success' | 'saving' | 'error';
  } | null>(null);
  const [pendingSyncInfo, setPendingSyncInfo] = useState<{
    successMessage: string;
    offlineMessage: string;
  } | null>(null);
  const sawSavingRef = useRef(false);

  const showToast = (message: string, variant: 'success' | 'saving' | 'error', durationMs = 4500) => {
    setSaveToast({ message, variant });
    if (variant !== 'saving') {
      setTimeout(() => {
        setSaveToast((curr) => (curr?.message === message ? null : curr));
      }, durationMs);
    }
  };

  useEffect(() => {
    if (!pendingSyncInfo) {
      sawSavingRef.current = false;
      return;
    }
    if (syncStatus === 'saving') {
      sawSavingRef.current = true;
      return;
    }
    if (sawSavingRef.current) {
      const doneTimer = setTimeout(() => {
        if (syncStatus === 'synced') {
          showToast(pendingSyncInfo.successMessage, 'success', 4500);
        } else {
          showToast(pendingSyncInfo.offlineMessage, 'error', 6500);
        }
        setPendingSyncInfo(null);
        sawSavingRef.current = false;
      }, 0);
      return () => clearTimeout(doneTimer);
    }
    const timer = setTimeout(() => {
      if (syncStatus === 'synced') {
        showToast(pendingSyncInfo.successMessage, 'success', 4500);
      } else if (syncStatus === 'offline') {
        showToast(pendingSyncInfo.offlineMessage, 'error', 6500);
      } else {
        showToast('Save timed out waiting for server confirmation.', 'error', 5000);
      }
      setPendingSyncInfo(null);
      sawSavingRef.current = false;
    }, 3500);
    return () => clearTimeout(timer);
  }, [syncStatus, pendingSyncInfo]);

  const { currentMember: pageMember } = useTheme();

  // Edit states for current trainer
  const currentData = getContent(selectedTrainerId);
  const [formData, setFormDataState] = useState<TrainerContent>(() => stripDeadBlobUrls(currentData));
  const isDirtyRef = useRef(false);

  const setFormData = (next: TrainerContent) => {
    isDirtyRef.current = true;
    setFormDataState(next);
  };

  // Ensure opening Admin Hub selects the active page's trainer and loads the freshest server state
  const prevOpenRef = useRef(isAdminModalOpen);
  useEffect(() => {
    const syncTimer = setTimeout(() => {
      if (isAdminModalOpen && !prevOpenRef.current) {
        const activeRouteTrainer = pageMember.id;
        setSelectedTrainerId(activeRouteTrainer);
        isDirtyRef.current = false;
        setFormDataState(stripDeadBlobUrls(getContent(activeRouteTrainer)));
      } else if (isAdminModalOpen && !isDirtyRef.current) {
        setFormDataState(stripDeadBlobUrls(currentData));
      }
      prevOpenRef.current = isAdminModalOpen;
    }, 0);
    return () => clearTimeout(syncTimer);
  }, [isAdminModalOpen, pageMember.id, currentData, getContent, setSelectedTrainerId]);

  // When switching selected trainer, sync local form data
  const handleTrainerChange = (id: string) => {
    isDirtyRef.current = false;
    setSelectedTrainerId(id);
    setFormDataState(stripDeadBlobUrls(getContent(id)));
    setEditingTestimonial(null);
  };

  // Testimonial modal / editor state
  const [editingTestimonial, setEditingTestimonial] = useState<TestimonialItem | null>(null);
  const [isAddingNewTestimonial, setIsAddingNewTestimonial] = useState(false);

  if (!isAdminModalOpen) return null;

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const success = login(email, password);
    if (!success) {
      setLoginError('Invalid credentials. Please use levloxtech@gmail.com and password root@123 or Root@123');
    } else {
      setFormData(getContent(selectedTrainerId));
    }
  };

  const handleQuickFill = () => {
    setEmail('levloxtech@gmail.com');
    setPassword('root@123');
  };

  const hasLocalBlobMedia = (data: TrainerContent): boolean => {
    const urls = [
      data.heroVideoUrl,
      data.heroThumbnailUrl,
      data.previousWorkshop?.videoUrl,
      data.previousWorkshop?.thumbnailUrl,
      ...(data.testimonials || []).flatMap((t) => [t.imageUrl, t.videoUrl, t.linkedinUrl]),
    ];
    return urls.some((u) => typeof u === 'string' && u.trim().startsWith('blob:'));
  };

  const triggerSyncedUpdate = (
    patch: Partial<TrainerContent>,
    successMessage: string,
    offlineMessage: string
  ) => {
    setSaveToast({ message: 'Publishing updates to live server...', variant: 'saving' });
    setPendingSyncInfo({ successMessage, offlineMessage });
    sawSavingRef.current = false;
    updateContent(selectedTrainerId, patch);
  };

  const handleSave = () => {
    if (hasLocalBlobMedia(formData)) {
      showToast(
        'Cannot publish temporary browser-only file (blob: URL). Please re-upload or paste a Google Drive / YouTube link so all devices can view it.',
        'error',
        7000
      );
      return;
    }
    const trainerName = MEMBERS_DATA[selectedTrainerId]?.memberName || 'Trainer';
    isDirtyRef.current = false;
    triggerSyncedUpdate(
      formData,
      `Settings saved & synced live! All laptops and phones will see ${trainerName}'s updates.`,
      `Saved on this browser only — remote VPS backend sync is offline. Check VPS status so all devices see updates.`
    );
  };

  const handleReset = () => {
    if (window.confirm('Reset this trainer back to default factory content?')) {
      resetContent(selectedTrainerId);
      isDirtyRef.current = false;
      setFormDataState(getContent(selectedTrainerId));
      showToast('Reset to factory default content.', 'success', 3500);
    }
  };

  // Testimonial actions
  const handleDeleteTestimonial = (id: string) => {
    const updated = formData.testimonials.filter((t) => t.id !== id);
    setFormData({ ...formData, testimonials: updated });
    triggerSyncedUpdate(
      { testimonials: updated },
      'Testimonial deleted and updated across all devices.',
      'Testimonial deleted locally only — remote server sync is offline.'
    );
  };

  const handleSaveTestimonial = (testimonial: TestimonialItem) => {
    if (testimonial.videoUrl?.trim().startsWith('blob:')) {
      showToast(
        'Testimonial video is a temporary browser-only file (blob:). Please re-upload or paste a Google Drive / YouTube URL.',
        'error',
        6500
      );
      return;
    }
    let updated: TestimonialItem[];
    if (formData.testimonials.some((t) => t.id === testimonial.id)) {
      updated = formData.testimonials.map((t) => (t.id === testimonial.id ? testimonial : t));
    } else {
      updated = [testimonial, ...formData.testimonials];
    }
    setFormData({ ...formData, testimonials: updated });
    setEditingTestimonial(null);
    setIsAddingNewTestimonial(false);
    triggerSyncedUpdate(
      { testimonials: updated },
      'Testimonial saved & synced to all laptops and mobile devices!',
      'Testimonial saved locally only — remote server sync is offline.'
    );
  };

  const currentMember = MEMBERS_DATA[selectedTrainerId] || MEMBERS_DATA.mine;

  // Helper to detect video provider type
  const getVideoProviderBadge = (url: string) => {
    if (!url || !url.trim()) {
      return {
        label: 'Animated Canvas Active',
        color: 'bg-purple-50 text-purple-700 border-purple-200',
      };
    }
    if (url.startsWith('blob:')) {
      return {
        label: 'Browser-Only Temporary File (Not Visible Elsewhere)',
        color: 'bg-amber-50 text-amber-800 border-amber-300',
      };
    }
    if (
      url.startsWith('/uploads/') ||
      url.startsWith('/vps-uploads/') ||
      url.includes('.trycloudflare.com/uploads/') ||
      url.includes('.blob.vercel-storage.com/') ||
      url.includes('supabase.co/storage/') ||
      (url.includes('raw.githubusercontent.com/') && url.includes('/public/uploads/')) ||
      url.includes('res.cloudinary.com/')
    ) {
      return {
        label: 'Hosted Uploaded MP4 (Levlox Server)',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      };
    }
    const parsed = parseVideoUrl(url);
    if (parsed.type === 'gdrive') {
      return {
        label: 'Google Drive Stream Ready',
        color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    }
    if (parsed.type === 'youtube') {
      return {
        label: 'YouTube Embed Ready',
        color: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    }
    if (parsed.type === 'direct') {
      return {
        label: 'Direct MP4 Stream Ready',
        color: 'bg-blue-50 text-blue-700 border-blue-200',
      };
    }
    return {
      label: 'Standard Media URL',
      color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6 bg-slate-900/60 backdrop-blur-md animate-fade-in overflow-y-auto">
      {/* Save Notification Toast */}
      {saveToast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-2.5 px-5 py-3 rounded-2xl text-white shadow-2xl font-sans text-sm font-semibold border max-w-md ${
            saveToast.variant === 'error'
              ? 'bg-rose-600 border-rose-500/50'
              : saveToast.variant === 'saving'
              ? 'bg-purple-700 border-purple-500/50'
              : 'bg-emerald-600 border-emerald-500/50'
          }`}
        >
          {saveToast.variant === 'error' ? (
            <AlertCircle className="w-5 h-5 text-white flex-shrink-0" />
          ) : saveToast.variant === 'saving' ? (
            <RefreshCw className="w-5 h-5 text-white animate-spin flex-shrink-0" />
          ) : (
            <CheckCircle className="w-5 h-5 text-white flex-shrink-0" />
          )}
          <span>{saveToast.message}</span>
        </div>
      )}

      {!isAuthenticated ? (
        /* ================= CLEAN EDITORIAL LOGIN MODAL ================= */
        <div className="relative w-full max-w-md bg-white border border-[#E6E0F0] rounded-3xl p-6 sm:p-8 shadow-[0_25px_60px_-15px_rgba(57,48,68,0.2)] text-[#393044] overflow-hidden">
          {/* Subtle lavender gradient circle */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-purple-100/60 blur-3xl rounded-full pointer-events-none -z-10" />

          <button
            onClick={() => setIsAdminModalOpen(false)}
            className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Logo & Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center p-3 bg-purple-50 border border-purple-100 rounded-2xl mb-3 shadow-sm">
              <img src="/levlox-logo.png" alt="Levlox" className="w-10 h-10 object-contain drop-shadow-sm" />
            </div>
            <h3 className="text-2xl font-extrabold tracking-tight font-sans text-[#2D223B]">
              Levlox Admin Access
            </h3>
            <p className="text-xs text-slate-500 mt-1 font-sans">
              Sign in to manage trainer videos, workshops &amp; student testimonials.
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-sans">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="levloxtech@gmail.com"
                  required
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 transition-all font-sans"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Master Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 transition-all font-sans"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] font-bold text-sm text-white shadow-lg shadow-purple-500/25 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Enter Admin Dashboard</span>
            </button>
          </form>

          {/* Quick Demo Fill Pill */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={handleQuickFill}
              className="text-xs text-purple-600 hover:text-purple-800 transition-colors inline-flex items-center gap-1.5 font-medium"
            >
              <span>Auto-fill admin credentials (`levloxtech@gmail.com`)</span>
            </button>
          </div>
        </div>
      ) : (
        /* ================= CLEAN EXECUTIVE CONTROL CENTER ================= */
        <div className="relative w-full max-w-5xl rounded-3xl overflow-hidden border border-[#DDD5EB] shadow-[0_30px_90px_-20px_rgba(57,48,68,0.25)] bg-[#FAF9FC] text-[#393044] flex flex-col my-auto max-h-[92vh]">
          {/* Top Panel Header */}
          <div className="px-6 py-4.5 bg-white border-b border-[#E6E0F0] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-2xl bg-purple-50 border border-purple-100 shadow-sm">
                <img src="/levlox-logo.png" alt="Levlox" className="w-7 h-7 object-contain drop-shadow-sm" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-extrabold text-xl tracking-tight text-[#2D223B] font-sans">
                    LEVLOX Admin Hub
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-sans font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live Engine
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-sans mt-0.5">
                  Dynamic Content &amp; Media Management for Multi-Trainer Cohorts
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Multi-Device Live Server Sync Indicator */}
              <div
                onClick={() => syncToServer()}
                className={`cursor-pointer hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-xs transition-colors ${
                  syncStatus === 'offline'
                    ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                    : syncStatus === 'saving'
                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                }`}
                title="Click to force re-sync with cloud database"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncStatus === 'saving'
                      ? 'bg-amber-500 animate-ping'
                      : syncStatus === 'offline'
                      ? 'bg-rose-500'
                      : 'bg-emerald-500 animate-pulse'
                  }`}
                />
                <span>
                  {syncStatus === 'saving'
                    ? 'Syncing to DB...'
                    : syncStatus === 'offline'
                    ? 'Local Only (No Cloud DB)'
                    : `DB Active (${
                        storageProvider === 'vps'
                          ? 'VPS Server'
                          : storageProvider === 'supabase'
                          ? 'Supabase'
                          : storageProvider === 'firebase'
                          ? 'Firebase'
                          : storageProvider === 'kv'
                          ? 'Vercel KV'
                          : storageProvider === 'github'
                          ? 'GitHub DB'
                          : storageProvider === 'local-dev'
                          ? 'Local Server'
                          : 'Cloud'
                      })`}
                </span>
              </div>

              {syncStatus !== 'offline' && (
                <button
                  type="button"
                  onClick={async () => {
                    showToast('Pushing all trainer updates to cloud database...', 'saving');
                    const ok = await pushAllToServer();
                    showToast(
                      ok
                        ? 'All trainers & testimonials pushed to live cloud database!'
                        : 'Push failed — check VPS backend connection.',
                      ok ? 'success' : 'error',
                      4500
                    );
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-xs font-semibold text-purple-700 border border-purple-200 transition-colors cursor-pointer"
                  title="Broadcast all local browser trainer content & testimonials to cloud DB"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Push All to DB</span>
                </button>
              )}

              <a
                href={currentMember.route}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors border border-slate-200/80"
              >
                <span>Live Landing Page</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </a>
              <button
                onClick={logout}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 hover:text-slate-900 border border-slate-200/80 transition-colors flex items-center gap-1.5 font-medium"
                title="Log out of admin session"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
              <button
                onClick={() => setIsAdminModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
                title="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Trainer Selection Ribbon */}
          <div className="px-6 py-3 bg-[#F4F1FA] border-b border-[#E6E0F0] flex items-center gap-3 overflow-x-auto select-none">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
              Select Trainer:
            </span>
            <div className="flex items-center gap-2 p-1 bg-white border border-[#E0D7EE] rounded-2xl shadow-sm">
              {Object.values(MEMBERS_DATA).map((member) => {
                const isSelected = selectedTrainerId === member.id;
                return (
                  <button
                    key={member.id}
                    onClick={() => handleTrainerChange(member.id)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
                      isSelected
                        ? 'bg-[#8B5CF6] text-white shadow-md shadow-purple-500/20'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: member.colors.dominant }}
                    />
                    <span>{member.memberName}</span>
                    {member.id === 'mine' && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-normal ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-700'
                      }`}>
                        Flagship
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Navigation Ribbon */}
          <div className="px-6 pt-2 bg-white border-b border-[#E6E0F0] flex gap-3 overflow-x-auto text-xs font-semibold font-sans">
            <button
              onClick={() => setActiveTab('hero')}
              className={`pb-3 pt-2 px-3.5 border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'hero'
                  ? 'border-purple-600 text-purple-700 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Film className="w-4 h-4 text-purple-600" />
              <span>Top Hero Video</span>
            </button>

            <button
              onClick={() => setActiveTab('workshop')}
              className={`pb-3 pt-2 px-3.5 border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'workshop'
                  ? 'border-purple-600 text-purple-700 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>Next Workshop Live</span>
            </button>

            <button
              onClick={() => setActiveTab('previous')}
              className={`pb-3 pt-2 px-3.5 border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'previous'
                  ? 'border-purple-600 text-purple-700 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Previous Workshop Recording</span>
            </button>

            <button
              onClick={() => setActiveTab('testimonials')}
              className={`pb-3 pt-2 px-3.5 border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'testimonials'
                  ? 'border-purple-600 text-purple-700 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-4 h-4 text-indigo-600" />
              <span>Testimonials ({formData.testimonials.length})</span>
            </button>
          </div>

          {/* Offline Sync Warning Banner */}
          {syncStatus === 'offline' && (
            <div className="mx-6 mt-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-sans flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    VPS Live Database Sync Offline — Edits Saved Locally Until Reconnected
                  </p>
                  <p className="text-amber-800 leading-relaxed">
                    Could not reach the Levlox VPS media backend (<span className="font-mono">/vps-config.json</span>). Click Reconnect to sync all trainers across devices.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => syncToServer(true)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer flex-shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reconnect VPS</span>
              </button>
            </div>
          )}

          {/* Main Tab Content Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-6">
            {/* ================= TAB 1: HERO VIDEO ================= */}
            {activeTab === 'hero' && (
              <div className="space-y-6 animate-fade-in">
                {/* Information Card */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E3DCF0] shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-[#2D223B] flex items-center gap-2 font-sans">
                      <Sparkles className="w-4 h-4 text-purple-600" />
                      <span>Hero Masterclass Video for {currentMember.memberName}</span>
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed font-sans max-w-2xl">
                      Paste a Google Drive share link, YouTube URL, or direct MP4 link. Google Drive links
                      are converted automatically into responsive in-place streaming players without extra configuration.
                    </p>
                  </div>
                  <div className="flex-shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        getVideoProviderBadge(formData.heroVideoUrl).color
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{getVideoProviderBadge(formData.heroVideoUrl).label}</span>
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-[#E3DCF0] rounded-2xl p-5 shadow-sm space-y-5">
                  {/* Hero Masterclass Video (Google Drive Link or Upload File) */}
                  <MediaInputControl
                    key={`${selectedTrainerId}-hero-video`}
                    label="Hero Masterclass Video"
                    type="video"
                    value={formData.heroVideoUrl}
                    onChange={(url) => setFormData({ ...formData, heroVideoUrl: url })}
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                    tip="Choose Google Drive link or direct video file upload. Uploaded MP4 videos play seamlessly in full screen on mobile."
                    accentColor="#8B5CF6"
                  />

                  {/* Video Thumbnail (Google Drive Link or Upload Image) */}
                  <MediaInputControl
                    key={`${selectedTrainerId}-hero-thumb`}
                    label="Video Thumbnail Image"
                    type="image"
                    value={formData.heroThumbnailUrl || ''}
                    onChange={(url) => setFormData({ ...formData, heroThumbnailUrl: url })}
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing or image link"
                    tip="Upload a JPG/PNG thumbnail directly, or paste a Google Drive image link. Optimally framed for 16:9 view."
                    accentColor="#8B5CF6"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                        Video Duration Display (e.g. 14:28)
                      </label>
                      <input
                        type="text"
                        value={formData.heroDuration}
                        onChange={(e) =>
                          setFormData({ ...formData, heroDuration: e.target.value })
                        }
                        placeholder="14:28"
                        className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                      />
                    </div>
                  </div>

                  {/* Video Live Preview Box */}
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-[#2D223B] mb-2 flex items-center gap-2">
                      <Play className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Live Video Preview</span>
                    </label>

                    <div className="aspect-video w-full rounded-2xl bg-[#141525] border border-[#DDD5EB] overflow-hidden flex items-center justify-center relative shadow-lg">
                      {(() => {
                        const parsed = parseVideoUrl(formData.heroVideoUrl);
                        if (parsed.type === 'gdrive' || parsed.type === 'youtube') {
                          return (
                            <div className="relative w-full h-full">
                              <iframe
                                src={parsed.embedUrl}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                                title="Hero Video Preview"
                              />
                              {/* Transparent Shield over Google Drive popout button */}
                              <div
                                className="absolute top-0 right-0 w-28 h-12 z-30 cursor-default"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                }}
                                title=""
                              />
                            </div>
                          );
                        } else if (parsed.type === 'direct' && parsed.embedUrl) {
                          return (
                            <CleanVideoPlayer
                              src={parsed.embedUrl}
                              autoPlay={false}
                            />
                          );
                        }
                        return (
                          /* Refined Canvas with 100% Bright Thumbnail Preview */
                          <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#18192d] via-[#121324] to-[#0c0d18] text-white">
                            {formData.heroThumbnailUrl ? (
                              <AdaptiveThumbnail
                                src={parseImageUrl(formData.heroThumbnailUrl)}
                                alt="Cover preview"
                                tintColor={currentMember.colors.contrastBg}
                                bottomGradient
                              />
                            ) : (
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/60 pointer-events-none" />
                            )}

                            <div
                              className="w-16 h-16 rounded-full flex items-center justify-center shadow-2xl text-white mb-3 border border-white/30 backdrop-blur-md relative z-10"
                              style={{ backgroundColor: currentMember.colors.dominant }}
                            >
                              <Play className="w-7 h-7 fill-white translate-x-0.5" />
                            </div>

                            <h5 className="text-sm sm:text-base font-bold text-white font-sans tracking-tight relative z-10 drop-shadow-md">
                              Levlox Masterclass Player
                            </h5>
                            <p className="text-xs text-white/90 font-sans max-w-md mt-1 leading-relaxed relative z-10 drop-shadow">
                              {formData.heroThumbnailUrl
                                ? 'Custom thumbnail active (Full Brightness). Paste your video link above to activate in-place playback.'
                                : 'Currently displaying the interactive animated visualizer. Paste your Google Drive video link above to activate full 1080P streaming playback.'}
                            </p>

                            <div className="mt-3.5 flex items-center gap-2 text-[11px] font-sans text-purple-200 bg-purple-950/60 px-3.5 py-1.5 rounded-full border border-purple-500/30 relative z-10">
                              <Info className="w-3.5 h-3.5 text-purple-300" />
                              <span>Google Drive link automatically embeds in 1080P HD</span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= TAB 2: NEXT WORKSHOP ================= */}
            {activeTab === 'workshop' && (
              <div className="space-y-5 animate-fade-in">
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E3DCF0] shadow-sm">
                  <h4 className="text-sm font-bold text-[#2D223B] mb-1 flex items-center gap-2 font-sans">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    <span>Next Live Workshop Schedule ({currentMember.memberName})</span>
                  </h4>
                  <p className="text-xs text-slate-600 font-sans">
                    Update the live workshop headline, project name, schedule, and registration details on Section 06.
                  </p>
                </div>

                <div className="bg-white border border-[#E3DCF0] rounded-2xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Workshop Topic / Headline
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.title}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, title: e.target.value },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Industrial Project Name
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.projectName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, projectName: e.target.value },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Date
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.date}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, date: e.target.value },
                        })
                      }
                      placeholder="Sunday, November 22, 2026"
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Time &amp; Timezone
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.time}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, time: e.target.value },
                        })
                      }
                      placeholder="8:00 PM – 10:00 PM IST"
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.duration}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, duration: e.target.value },
                        })
                      }
                      placeholder="2 Hours Live Architecture + Live Q&A"
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Platform / Venue
                    </label>
                    <input
                      type="text"
                      value={formData.nextWorkshop.platform}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, platform: e.target.value },
                        })
                      }
                      placeholder="Live on Zoom + Code Access"
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Seats Remaining
                    </label>
                    <input
                      type="number"
                      value={formData.nextWorkshop.seatsRemaining}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: {
                            ...formData.nextWorkshop,
                            seatsRemaining: parseInt(e.target.value, 10) || 0,
                          },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Total Capacity Seats
                    </label>
                    <input
                      type="number"
                      value={formData.nextWorkshop.totalSeats}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: {
                            ...formData.nextWorkshop,
                            totalSeats: parseInt(e.target.value, 10) || 150,
                          },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Workshop Google Drive Recording / Zoom Link
                    </label>
                    <input
                      type="url"
                      value={formData.nextWorkshop.recordingUrl || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          nextWorkshop: { ...formData.nextWorkshop, recordingUrl: e.target.value },
                        })
                      }
                      placeholder="https://drive.google.com/file/d/... or Zoom Link"
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ================= TAB 3: PREVIOUS WORKSHOP ================= */}
            {activeTab === 'previous' && (
              <div className="space-y-5 animate-fade-in">
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E3DCF0] shadow-sm">
                  <h4 className="text-sm font-bold text-[#2D223B] mb-1 flex items-center gap-2 font-sans">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>Previous Masterclass Archive ({currentMember.memberName})</span>
                  </h4>
                  <p className="text-xs text-slate-600 font-sans">
                    Provide a Google Drive link or video URL for the recorded archive in Section 05.
                  </p>
                </div>

                <div className="bg-white border border-[#E3DCF0] rounded-2xl p-5 shadow-sm space-y-4">
                  <MediaInputControl
                    key={`${selectedTrainerId}-prev-video`}
                    label="Previous Workshop Recording Video"
                    type="video"
                    value={formData.previousWorkshop.videoUrl}
                    onChange={(url) =>
                      setFormData({
                        ...formData,
                        previousWorkshop: {
                          ...formData.previousWorkshop,
                          videoUrl: url,
                        },
                      })
                    }
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                    tip="Choose Google Drive share link or direct video file upload (.mp4, .webm)."
                    accentColor="#D97706"
                  />

                  <MediaInputControl
                    key={`${selectedTrainerId}-prev-thumb`}
                    label="Previous Workshop Thumbnail Image"
                    type="image"
                    value={formData.previousWorkshop.thumbnailUrl || ''}
                    onChange={(url) =>
                      setFormData({
                        ...formData,
                        previousWorkshop: {
                          ...formData.previousWorkshop,
                          thumbnailUrl: url,
                        },
                      })
                    }
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing or image link"
                    tip="Upload a custom thumbnail image directly to the Levlox server or paste an image link."
                    accentColor="#D97706"
                  />

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Session Title
                    </label>
                    <input
                      type="text"
                      value={formData.previousWorkshop.title}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          previousWorkshop: {
                            ...formData.previousWorkshop,
                            title: e.target.value,
                          },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                      Project Topic / Subtitle
                    </label>
                    <input
                      type="text"
                      value={formData.previousWorkshop.projectName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          previousWorkshop: {
                            ...formData.previousWorkshop,
                            projectName: e.target.value,
                          },
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                        Duration (e.g. 1h 24m 18s)
                      </label>
                      <input
                        type="text"
                        value={formData.previousWorkshop.duration}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            previousWorkshop: {
                              ...formData.previousWorkshop,
                              duration: e.target.value,
                            },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#2D223B] mb-1.5">
                        Attendees Count
                      </label>
                      <input
                        type="number"
                        value={formData.previousWorkshop.attendeesCount}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            previousWorkshop: {
                              ...formData.previousWorkshop,
                              attendeesCount: parseInt(e.target.value, 10) || 400,
                            },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-sans transition-all"
                      />
                    </div>
                  </div>

                  {/* Previous Workshop Live Video Preview */}
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-[#2D223B] mb-2 flex items-center gap-2">
                      <Play className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Live Workshop Video Preview</span>
                    </label>

                    <div className="aspect-video w-full rounded-2xl bg-[#141525] border border-[#DDD5EB] overflow-hidden flex items-center justify-center relative shadow-lg">
                      {(() => {
                        const parsed = parseVideoUrl(formData.previousWorkshop.videoUrl);
                        if (parsed.type === 'gdrive' || parsed.type === 'youtube') {
                          return (
                            <div className="relative w-full h-full">
                              <iframe
                                src={parsed.embedUrl}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                                title="Previous Workshop Preview"
                              />
                            </div>
                          );
                        } else if (parsed.type === 'direct' && parsed.embedUrl) {
                          return (
                            <CleanVideoPlayer
                              src={parsed.embedUrl}
                              autoPlay={false}
                            />
                          );
                        }
                        return (
                          <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#18192d] via-[#121324] to-[#0c0d18] text-white">
                            <Film className="w-8 h-8 text-slate-500 mb-2" />
                            <p className="text-xs text-slate-400">
                              No video link entered yet. Enter a Google Drive or video URL above to preview.
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= TAB 4: TESTIMONIALS ================= */}
            {activeTab === 'testimonials' && (
              <div className="space-y-5 animate-fade-in">
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E3DCF0] shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-[#2D223B] mb-0.5 flex items-center gap-2 font-sans">
                      <Users className="w-4 h-4 text-purple-600" />
                      <span>Verified Testimonials for {currentMember.memberName}</span>
                    </h4>
                    <p className="text-xs text-slate-600 font-sans">
                      Add and manage student reviews, salary transitions, thumbnail portraits, and Drive video links.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingTestimonial({
                        id: `test-${Date.now()}`,
                        name: '',
                        role: 'Software Engineer → Agentic AI Architect (32 LPA)',
                        rating: 5.0,
                        feedback: '',
                        initial: 'S',
                        imageUrl:
                          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=700&q=85',
                        videoDuration: '1:30',
                        hasVideo: true,
                        videoUrl: '',
                        linkedinUrl: 'https://linkedin.com',
                      });
                      setIsAddingNewTestimonial(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-bold transition-all flex items-center gap-2 shadow-md shadow-purple-500/20 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Testimonial</span>
                  </button>
                </div>

                {/* Testimonial List Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {formData.testimonials.map((item) => (
                    <div
                      key={item.id}
                      className="p-4.5 rounded-2xl bg-white border border-[#E3DCF0] shadow-sm flex gap-3.5 items-start relative group hover:border-purple-300 transition-all hover:shadow-md"
                    >
                      {item.imageUrl ? (
                        <img
                          src={parseImageUrl(item.imageUrl) || item.imageUrl}
                          alt={item.name}
                          className="w-14 h-16 rounded-xl object-cover flex-shrink-0 border border-slate-200 shadow-sm bg-slate-100"
                        />
                      ) : (
                        <div className="w-14 h-16 rounded-xl flex items-center justify-center flex-shrink-0 border border-purple-200 bg-purple-50 text-purple-700 font-bold text-lg">
                          {item.initial || item.name?.charAt(0) || 'S'}
                        </div>
                      )}
                      <div className="flex-1 min-w-0 pr-14">
                        <div className="flex items-center gap-2">
                          <h5 className="text-sm font-bold text-[#2D223B] truncate font-sans">{item.name}</h5>
                          <span className="text-[11px] text-amber-500 font-semibold">★ {item.rating}</span>
                        </div>
                        <p className="text-xs text-purple-600 font-semibold truncate mt-0.5">{item.role}</p>
                        <p className="text-xs text-slate-600 line-clamp-2 mt-1.5 italic font-sans leading-relaxed">
                          &ldquo;{item.feedback}&rdquo;
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-sans text-slate-500">
                          <span>⏱ {item.videoDuration}</span>
                          {(() => {
                            const vUrl = item.videoUrl || (item.linkedinUrl && !item.linkedinUrl.includes('linkedin.com') ? item.linkedinUrl : '');
                            const parsed = parseVideoUrl(vUrl);
                            if (parsed.type === 'gdrive') {
                              return (
                                <span className="text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                                  <Film className="w-3 h-3 text-emerald-600" />
                                  <span>Drive Video Active</span>
                                </span>
                              );
                            }
                            if (parsed.type === 'youtube') {
                              return (
                                <span className="text-rose-700 font-medium bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 flex items-center gap-1">
                                  <Film className="w-3 h-3 text-rose-600" />
                                  <span>YouTube Active</span>
                                </span>
                              );
                            }
                            if (parsed.type === 'direct') {
                              return (
                                <span className="text-blue-700 font-medium bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
                                  <Film className="w-3 h-3 text-blue-600" />
                                  <span>MP4 Active</span>
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>

                      {/* Edit / Delete Buttons */}
                      <div className="absolute top-3.5 right-3.5 flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingTestimonial(item);
                            setIsAddingNewTestimonial(false);
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
                          title="Edit Testimonial"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTestimonial(item.id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-800 transition-colors"
                          title="Delete Testimonial"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {formData.testimonials.length === 0 && (
                  <div className="text-center py-10 text-slate-500 font-sans text-xs border border-dashed border-slate-300 rounded-2xl bg-white">
                    No testimonials configured yet for {currentMember.memberName}. Click &ldquo;Add New Testimonial&rdquo; above.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Fixed Action Footer */}
          <div className="px-6 py-4 bg-white border-t border-[#E6E0F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={handleReset}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 font-medium flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset to Factory Defaults</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <a
                href={currentMember.route}
                onClick={() => setIsAdminModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 hover:text-slate-900 font-semibold transition-colors inline-flex items-center gap-1.5 border border-slate-200"
              >
                <span>View Live Landing Page</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </a>

              <button
                onClick={handleSave}
                className="px-6 py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] font-bold text-xs text-white shadow-lg shadow-purple-500/25 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Save All Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT / ADD TESTIMONIAL ================= */}
      {editingTestimonial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg bg-white border border-[#DDD5EB] rounded-3xl p-6 shadow-2xl text-[#393044] max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setEditingTestimonial(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>

            <h4 className="text-base font-bold font-sans text-[#2D223B] mb-4">
              {isAddingNewTestimonial ? 'Add New Testimonial' : 'Edit Testimonial'} —{' '}
              {currentMember.memberName}
            </h4>

            <div className="space-y-4 font-sans">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Name
                </label>
                <input
                  type="text"
                  value={editingTestimonial.name}
                  onChange={(e) =>
                    setEditingTestimonial({
                      ...editingTestimonial,
                      name: e.target.value,
                      initial: e.target.value.charAt(0).toUpperCase() || 'S',
                    })
                  }
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Role Transition / Package Hike
                </label>
                <input
                  type="text"
                  value={editingTestimonial.role}
                  onChange={(e) =>
                    setEditingTestimonial({ ...editingTestimonial, role: e.target.value })
                  }
                  placeholder="e.g. Senior Backend Engineer → AI Architect (32 LPA)"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Review / Feedback Quote
                </label>
                <textarea
                  rows={3}
                  value={editingTestimonial.feedback}
                  onChange={(e) =>
                    setEditingTestimonial({ ...editingTestimonial, feedback: e.target.value })
                  }
                  placeholder="What was their outcome, hike, or breakthrough during the cohort?"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10"
                />
              </div>

              <div>
                <MediaInputControl
                  key={`${editingTestimonial.id}-img`}
                  label="Student Thumbnail Photo"
                  type="image"
                  value={editingTestimonial.imageUrl || ''}
                  onChange={(url) =>
                    setEditingTestimonial({ ...editingTestimonial, imageUrl: url })
                  }
                  placeholder="https://images.unsplash.com/... or Google Drive image link"
                  tip="Upload a student portrait photo or paste a public Google Drive / image URL."
                  accentColor="#8B5CF6"
                />
              </div>

              <div>
                <MediaInputControl
                  key={`${editingTestimonial.id}-vid`}
                  label="Testimonial Video"
                  type="video"
                  value={
                    editingTestimonial.videoUrl ??
                    (editingTestimonial.linkedinUrl && !editingTestimonial.linkedinUrl.includes('linkedin.com')
                      ? editingTestimonial.linkedinUrl
                      : '')
                  }
                  onChange={(url) =>
                    setEditingTestimonial({
                      ...editingTestimonial,
                      videoUrl: url,
                    })
                  }
                  placeholder="https://drive.google.com/file/d/.../view or embed code"
                  tip="Upload student video MP4 directly or paste a Google Drive view link."
                  accentColor="#6366F1"
                />

                {/* Important Google Drive Permission Helper */}
                <div className="mt-2 p-2.5 bg-amber-50/90 border border-amber-200/80 rounded-xl text-[11px] text-amber-900 leading-relaxed">
                  <strong>⚠️ Tip for Google Drive:</strong> If using a Drive link, click <em>Share &rarr; General access &rarr; <strong>&ldquo;Anyone with the link can view&rdquo;</strong></em>. If using <strong>Upload File</strong>, the video streams directly without needing permissions.
                </div>

                {/* Instant Video Preview Box inside Testimonial Editor */}
                {(() => {
                  const targetUrl =
                    editingTestimonial.videoUrl ||
                    (editingTestimonial.linkedinUrl && !editingTestimonial.linkedinUrl.includes('linkedin.com')
                      ? editingTestimonial.linkedinUrl
                      : '');
                  const parsed = parseVideoUrl(targetUrl);

                  if (parsed.type === 'gdrive' || parsed.type === 'youtube') {
                    return (
                      <div className="mt-3 aspect-video w-full rounded-xl overflow-hidden bg-black border border-purple-200 shadow-md relative">
                        <iframe
                          src={parsed.embedUrl}
                          className="w-full h-full border-0 absolute inset-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                          title="Testimonial Video Preview"
                        />
                      </div>
                    );
                  } else if (
                    parsed.type === 'direct' &&
                    parsed.embedUrl &&
                    (parsed.embedUrl.startsWith('http') || parsed.embedUrl.startsWith('/'))
                  ) {
                    return (
                      <div className="mt-3 aspect-video w-full rounded-xl overflow-hidden bg-black border border-purple-200 shadow-md">
                        <CleanVideoPlayer
                          src={parsed.embedUrl}
                          autoPlay={false}
                        />
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student LinkedIn Profile URL
                </label>
                <input
                  type="url"
                  value={
                    editingTestimonial.linkedinUrl && editingTestimonial.linkedinUrl.includes('linkedin.com')
                      ? editingTestimonial.linkedinUrl
                      : ''
                  }
                  onChange={(e) =>
                    setEditingTestimonial({
                      ...editingTestimonial,
                      linkedinUrl: e.target.value,
                    })
                  }
                  placeholder="https://linkedin.com/in/username"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Video Duration
                  </label>
                  <input
                    type="text"
                    value={editingTestimonial.videoDuration}
                    onChange={(e) =>
                      setEditingTestimonial({
                        ...editingTestimonial,
                        videoDuration: e.target.value,
                      })
                    }
                    placeholder="1:45"
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white font-sans text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rating (1 to 5)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={editingTestimonial.rating}
                    onChange={(e) =>
                      setEditingTestimonial({
                        ...editingTestimonial,
                        rating: parseFloat(e.target.value) || 5.0,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] focus:outline-none focus:border-purple-600 focus:bg-white font-sans text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingTestimonial(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTestimonial(editingTestimonial)}
                  className="px-5 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-bold text-white shadow-md shadow-purple-500/25"
                >
                  Save Testimonial
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
