'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  ImagePlus,
  Lock,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { uploadsApi } from '@/lib/api-services';

const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_MIME_TYPES = [...IMAGE_MIME_TYPES, 'application/pdf'];

interface UploadingItem {
  id: string;
  name: string;
  previewUrl: string | null;
  progress: number;
}

interface MediaUploaderProps {
  mode?: 'single' | 'multiple';
  maxFiles?: number;
  folder: 'listings' | 'avatars' | 'verification-documents' | 'general';
  visibility?: 'public' | 'private';
  acceptPdf?: boolean;
  value: string[];
  onChange: (nextUrls: string[]) => void;
  allowManualUrl?: boolean;
  manualPlaceholder?: string;
  label?: string;
  helperText?: string;
  testId?: string;
}

export function MediaUploader({
  mode = 'multiple',
  maxFiles = mode === 'single' ? 1 : 6,
  folder,
  visibility = 'public',
  acceptPdf = false,
  value,
  onChange,
  allowManualUrl = true,
  manualPlaceholder = 'Or paste external HTTPS URL...',
  label,
  helperText,
  testId = 'media-uploader',
}: MediaUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const [uploading, setUploading] = useState<UploadingItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState('');
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    return () => {
      uploading.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const allowedTypes = acceptPdf ? DOCUMENT_MIME_TYPES : IMAGE_MIME_TYPES;
  const acceptAttr = allowedTypes.join(',');

  const isPdfOrPrivate = (url: string) =>
    url.toLowerCase().endsWith('.pdf') || url.includes('/uploads/private/');

  const processFiles = async (fileList: FileList | File[]) => {
    setUploadError(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots =
      mode === 'single' ? 1 : Math.max(0, maxFiles - valueRef.current.length);
    if (mode === 'multiple' && remainingSlots === 0) {
      setUploadError(`Maximum of ${maxFiles} files already attached.`);
      return;
    }

    const batch = incoming.slice(0, remainingSlots);
    const validUrlsToAppend: string[] = [];

    for (const file of batch) {
      if (!allowedTypes.includes(file.type)) {
        setUploadError(
          `Unsupported file "${file.name}" (${file.type || 'unknown'}). Allowed: ${
            acceptPdf ? 'JPEG, PNG, WEBP, PDF' : 'JPEG, PNG, WEBP'
          }.`,
        );
        continue;
      }

      if (file.size > MAX_BYTES) {
        setUploadError(
          `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB — maximum allowed size is 5 MB.`,
        );
        continue;
      }

      const itemId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
      setUploading((prev) => [...prev, { id: itemId, name: file.name, previewUrl, progress: 5 }]);

      try {
        const res = await uploadsApi.uploadFile(file, {
          folder,
          visibility,
          onProgress: (pct) => {
            setUploading((prev) =>
              prev.map((u) => (u.id === itemId ? { ...u, progress: pct } : u)),
            );
          },
        });
        if (res.data?.url) {
          validUrlsToAppend.push(res.data.url);
        }
      } catch (err: any) {
        setUploadError(err?.message || `Failed to upload "${file.name}".`);
      } finally {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setUploading((prev) => prev.filter((u) => u.id !== itemId));
      }
    }

    if (validUrlsToAppend.length > 0) {
      if (mode === 'single') {
        onChange([validUrlsToAppend[validUrlsToAppend.length - 1]]);
      } else {
        const merged = [...valueRef.current];
        for (const url of validUrlsToAppend) {
          if (!merged.includes(url)) merged.push(url);
        }
        onChange(merged.slice(0, maxFiles));
      }
    }
  };

  const handleAddManualUrl = () => {
    setUploadError(null);
    const trimmed = draftUrl.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        setUploadError('Please enter a valid http:// or https:// URL.');
        return;
      }
    } catch {
      setUploadError('Please enter a valid URL.');
      return;
    }

    if (mode === 'single') {
      onChange([trimmed]);
    } else if (!value.includes(trimmed)) {
      if (value.length >= maxFiles) {
        setUploadError(`Maximum of ${maxFiles} items reached.`);
        return;
      }
      onChange([...value, trimmed]);
    }
    setDraftUrl('');
  };

  const handleRemove = (index: number) => {
    onChange(value.filter((_, idx) => idx !== index));
  };

  const handleOpenItem = async (url: string) => {
    try {
      await uploadsApi.openDocument(url);
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to open protected document.');
    }
  };

  return (
    <div className="space-y-2.5" data-testid={testId}>
      {label && <label className="block text-xs font-semibold text-forest-900">{label}</label>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
          dragOver
            ? 'border-forest-700 bg-emerald-50/70'
            : 'border-cream-400 bg-cream-100/60 hover:bg-cream-100'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptAttr}
          multiple={mode === 'multiple'}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              const selectedFiles = Array.from(e.target.files);
              e.target.value = '';
              void processFiles(selectedFiles);
            }
          }}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-forest-900/10 text-forest-800 flex items-center justify-center shrink-0">
              {visibility === 'private' ? (
                <Lock className="w-4 h-4 text-emerald-700" />
              ) : (
                <ImagePlus className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-forest-950 truncate">
                {acceptPdf
                  ? 'Upload Verification Document or Image'
                  : mode === 'multiple'
                    ? `Upload Food Photos (${value.length}/${maxFiles})`
                    : 'Upload Profile Image'}
              </p>
              <p className="text-[11px] text-forest-800/65">
                {helperText ||
                  `Max 5 MB • ${
                    acceptPdf ? 'JPEG, PNG, WEBP or PDF (Private access)' : 'JPEG, PNG, or WEBP'
                  }`}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="gap-1.5 border-cream-400 bg-cream-50 shrink-0 text-xs"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>{mode === 'single' ? 'Select Image' : 'Select Files'}</span>
          </Button>
        </div>
      </div>

      {uploadError && (
        <div
          data-testid="upload-error"
          className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Upload Progress Bars */}
      {uploading.length > 0 && (
        <div className="space-y-2" data-testid="upload-progress">
          {uploading.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-cream-100 border border-cream-300 text-xs"
            >
              {item.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="w-10 h-10 rounded-lg object-cover shrink-0 border border-cream-300"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-forest-900/10 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-forest-800" />
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-forest-950 truncate">{item.name}</span>
                  <span className="font-mono text-[11px] font-bold text-emerald-700">
                    {item.progress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-cream-300 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-150"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Uploaded Previews / Document Cards */}
      {value.length > 0 && (
        <div
          className={
            acceptPdf || visibility === 'private'
              ? 'space-y-1.5'
              : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'
          }
        >
          {value.map((url, idx) =>
            acceptPdf || isPdfOrPrivate(url) ? (
              <div
                key={`${url}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream-100 border border-cream-300 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {visibility === 'private' || url.includes('/uploads/private/') ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                  )}
                  <span className="truncate font-mono text-[11px] text-forest-900">{url}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenItem(url)}
                    aria-label="Open document"
                    className="p-1 rounded text-forest-800 hover:bg-cream-200"
                    title="Open authorized document"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    aria-label="Remove document"
                    className="text-terracotta-700 hover:text-red-700 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div
                key={`${url}-${idx}`}
                className="relative group rounded-xl overflow-hidden border border-cream-300 bg-forest-950 h-28"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Uploaded preview ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                {idx === 0 && mode === 'multiple' && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-forest-950/85 text-[10px] font-semibold text-cream-50">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove image ${idx + 1}`}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-forest-950/80 text-white hover:bg-red-700 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ),
          )}
        </div>
      )}

      {/* Optional Direct URL Input */}
      {allowManualUrl && (
        <div className="flex gap-2">
          <Input
            type="url"
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            placeholder={manualPlaceholder}
            className="text-xs bg-cream-50"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddManualUrl}
            className="gap-1 shrink-0 text-xs border-cream-400"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{acceptPdf ? 'Add Document' : 'Add URL'}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
