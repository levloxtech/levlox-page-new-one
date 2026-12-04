import React, { useState, useRef } from 'react';
import {
  Link as LinkIcon,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  X,
  FileVideo,
  FileImage,
  RefreshCw,
} from 'lucide-react';
import { uploadMediaFile, deleteUploadedMedia, formatBytes } from '../../utils/fileUpload';
import { parseImageUrl } from '../../utils/videoUtils';

interface MediaInputControlProps {
  label: string;
  type: 'video' | 'image';
  value: string;
  onChange: (newUrl: string) => void;
  placeholder?: string;
  tip?: string;
  accentColor?: string;
}

export const MediaInputControl: React.FC<MediaInputControlProps> = ({
  label,
  type,
  value,
  onChange,
  placeholder,
  tip,
  accentColor = '#8B5CF6',
}) => {
  // Determine initial mode based on whether current value is a hosted uploaded file or external share link
  const isBlobUrl = Boolean(value?.startsWith('blob:'));
  const isHostedUpload = Boolean(
    value &&
      (value.startsWith('/uploads/') ||
        value.startsWith('/vps-uploads/') ||
        value.includes('.trycloudflare.com/uploads/') ||
        value.includes('.blob.vercel-storage.com/') ||
        value.includes('supabase.co/storage/') ||
        (value.includes('raw.githubusercontent.com/') && value.includes('/public/uploads/')) ||
        value.includes('res.cloudinary.com/'))
  );
  const isUploadedFile = isHostedUpload || isBlobUrl;
  const [mode, setMode] = useState<'link' | 'upload'>(isUploadedFile ? 'upload' : 'link');

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fileDetails, setFileDetails] = useState<{ name: string; size: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const unsavedUploadUrlRef = useRef<string | null>(null);

  const acceptTypes =
    type === 'video'
      ? 'video/mp4,video/webm,video/quicktime,video/x-matroska,.mp4,.webm,.mov,.mkv'
      : 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp';

  const handleFileProcess = async (file: File) => {
    if (!file) return;

    // Basic type validation
    if (type === 'video' && !file.type.startsWith('video/') && !/\.(mp4|webm|mov|mkv)$/i.test(file.name)) {
      setUploadError('Please select a valid video file (.mp4, .webm, .mov)');
      return;
    }
    if (type === 'image' && !file.type.startsWith('image/') && !/\.(jpg|jpeg|png|webp|gif)$/i.test(file.name)) {
      setUploadError('Please select a valid image file (.png, .jpg, .webp)');
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    setUploadProgress(0);
    setFileDetails({ name: file.name, size: file.size });

    try {
      const res = await uploadMediaFile(file, (percent) => {
        setUploadProgress(percent);
      });

      if (res.success && res.url) {
        if (unsavedUploadUrlRef.current && unsavedUploadUrlRef.current !== res.url) {
          deleteUploadedMedia(unsavedUploadUrlRef.current);
        }
        unsavedUploadUrlRef.current = res.url;
        onChange(res.url);
        setIsUploading(false);
      } else {
        setUploadError(res.error || 'Upload failed. Please try again.');
        setIsUploading(false);
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Error uploading file');
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleClear = () => {
    if (unsavedUploadUrlRef.current && unsavedUploadUrlRef.current === value) {
      deleteUploadedMedia(unsavedUploadUrlRef.current);
      unsavedUploadUrlRef.current = null;
    }
    onChange('');
    setFileDetails(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {/* Label and Source Mode Segmented Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#2D223B] flex items-center gap-1.5">
          {type === 'video' ? (
            <FileVideo className="w-3.5 h-3.5" style={{ color: accentColor }} />
          ) : (
            <FileImage className="w-3.5 h-3.5" style={{ color: accentColor }} />
          )}
          <span>{label}</span>
        </label>

        {/* Segmented Switcher */}
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-sans font-medium">
          <button
            type="button"
            onClick={() => setMode('link')}
            className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              mode === 'link'
                ? 'bg-white text-[#2D223B] font-semibold shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LinkIcon className="w-3 h-3" />
            <span>Google Drive / URL</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
              mode === 'upload'
                ? 'bg-white text-[#2D223B] font-semibold shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UploadCloud className="w-3 h-3" />
            <span>Upload File</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Google Drive or Web URL */}
      {mode === 'link' && (
        <div className="space-y-1.5">
          <div className="relative">
            <input
              type="url"
              value={value || ''}
              onChange={(e) => onChange(e.target.value)}
              placeholder={
                placeholder ||
                (type === 'video'
                  ? 'https://drive.google.com/file/d/.../view?usp=sharing'
                  : 'https://drive.google.com/file/d/.../view?usp=sharing or image link')
              }
              className="w-full pl-4 pr-24 py-2.5 bg-[#FAF9FC] border border-[#DDD5EB] rounded-xl text-sm text-[#2D223B] placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white focus:ring-4 focus:ring-purple-500/10 font-mono transition-all"
            />
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 bg-slate-200/70 hover:bg-slate-200 rounded-lg transition-colors font-medium cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          {tip && (
            <p className="text-[11px] text-slate-500 font-sans flex items-center gap-1">
              <span>{tip}</span>
            </p>
          )}
        </div>
      )}

      {/* Mode 2: Direct File Upload */}
      {mode === 'upload' && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptTypes}
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* If a file is already uploaded/active */}
          {value && isUploadedFile ? (
            <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl flex items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0 text-purple-700">
                  {type === 'video' ? <FileVideo className="w-5 h-5" /> : <FileImage className="w-5 h-5" />}
                </div>
                <div className="overflow-hidden">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#2D223B] truncate max-w-[200px] sm:max-w-xs font-mono">
                      {fileDetails?.name || value.split('/').pop() || 'Uploaded Media'}
                    </span>
                    {isBlobUrl ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                        <AlertCircle className="w-3 h-3 text-amber-600" />
                        Browser-only (Replace)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                    {fileDetails?.size ? <span>{formatBytes(fileDetails.size)}</span> : null}
                    <span className="truncate text-purple-700 font-mono text-[10px]">{value}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 text-xs font-medium text-purple-700 hover:text-purple-900 bg-white border border-purple-200 hover:bg-purple-50 rounded-lg shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  title="Remove uploaded file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* Dropzone / Upload Box */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isUploading && fileInputRef.current?.click()}
              className={`p-5 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center ${
                isDragging
                  ? 'border-purple-600 bg-purple-50/80 scale-[1.01]'
                  : 'border-[#DDD5EB] hover:border-purple-400 bg-[#FAF9FC] hover:bg-purple-50/20'
              }`}
            >
              <div className="w-11 h-11 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 mb-2 shadow-2xs">
                <UploadCloud className="w-6 h-6" />
              </div>

              <p className="text-xs font-bold text-[#2D223B] font-sans">
                Drag &amp; drop {type === 'video' ? 'video file' : 'thumbnail image'} here, or{' '}
                <span className="text-purple-600 hover:underline">browse files</span>
              </p>

              <p className="text-[11px] text-slate-500 font-sans mt-1">
                {type === 'video'
                  ? 'Supports MP4, WebM, MOV (direct upload saved to Levlox Server up to 500 MB)'
                  : 'Supports PNG, JPG, WebP (direct thumbnail upload saved to Levlox Server)'}
              </p>

              {/* Progress bar when uploading */}
              {isUploading && (
                <div className="w-full max-w-xs mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-purple-700">
                    <span>Uploading file...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-purple-600 transition-all duration-150 rounded-full"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {uploadError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-sans">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      )}

      {/* Instant Miniature Preview Chip */}
      {value && (
        <div className="pt-1 flex items-center gap-2.5">
          {type === 'image' || (!value.includes('youtube.com') && !value.includes('drive.google.com') && /\.(png|jpe?g|webp|gif)/i.test(value)) ? (
            <div className="flex items-center gap-2 p-1.5 px-2 bg-slate-100 rounded-lg text-slate-700 text-[11px] font-sans">
              <img
                src={parseImageUrl(value)}
                alt="Preview"
                className="w-10 h-7 object-cover rounded border border-slate-300"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
              />
              <span className="truncate max-w-[220px]">Thumbnail ready</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-medium font-sans">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {value.includes('drive.google.com')
                  ? 'Google Drive Streaming Active'
                  : value.includes('youtube.com') || value.includes('youtu.be')
                  ? 'YouTube Player Active'
                  : 'Direct Video Stream Ready'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
