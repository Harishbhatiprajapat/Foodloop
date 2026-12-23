'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Phone, User } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usersApi } from '@/lib/api-services';
import { MediaUploader } from '@/components/uploads/MediaUploader';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function AccountProfileCard() {
  const { user, refreshProfile, notify } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
      setAvatarUrl(user.avatarUrl || '');
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!fullName.trim()) {
      notify({ type: 'error', title: 'Full name is required' });
      return;
    }

    setSaving(true);
    try {
      await usersApi.update(user.id, {
        fullName: fullName.trim(),
        phone: phone.trim(),
        avatarUrl: avatarUrl.trim(),
      });
      await refreshProfile();
      notify({
        type: 'success',
        title: 'Account profile saved',
        description: 'Name, phone number, and profile avatar have been updated.',
      });
    } catch (err: any) {
      notify({
        type: 'error',
        title: 'Failed to update account details',
        description: err.message,
      });
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <Card className="p-6 bg-cream-50 border-cream-300 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cream-200">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl border border-cream-300 bg-forest-900 text-cream-50 flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName || user.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-7 h-7 text-emerald-300" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-xl font-bold text-forest-950">
                Personal &amp; Account Information
              </h2>
              <Badge variant="forest">{user.role}</Badge>
            </div>
            <p className="text-xs text-forest-800/70 mt-0.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              <span>{user.email}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3 h-3" />
                {user.isActive ? 'Active Account' : 'Suspended'}
              </span>
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono text-forest-800/60">
          Member since {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Active'}
        </span>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-semibold text-forest-900 mb-1">Full Name</label>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            required
          />
        </div>

        <div>
          <label className="block font-semibold text-forest-900 mb-1">
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-forest-700" />
              Phone Number
            </span>
          </label>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
          />
        </div>

        <div className="md:col-span-2">
          <MediaUploader
            mode="single"
            folder="avatars"
            visibility="public"
            value={avatarUrl ? [avatarUrl] : []}
            onChange={(urls) => setAvatarUrl(urls[0] || '')}
            manualPlaceholder="https://images.unsplash.com/photo-..."
            label="Profile Avatar (Upload JPEG/PNG/WEBP or paste URL)"
            testId="avatar-uploader"
          />
        </div>

        <div className="md:col-span-2 flex justify-end pt-2">
          <Button type="submit" disabled={saving} className="text-xs">
            {saving ? 'Saving Account...' : 'Save Personal Details'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function VerificationDocumentsEditor({
  documents,
  onChange,
  placeholder = 'https://res.cloudinary.com/... or FSSAI/NGO certificate URL',
}: {
  documents: string[];
  onChange: (nextDocs: string[]) => void;
  placeholder?: string;
}) {
  return (
    <MediaUploader
      mode="multiple"
      maxFiles={8}
      folder="verification-documents"
      visibility="private"
      acceptPdf
      value={documents}
      onChange={onChange}
      manualPlaceholder={placeholder}
      label="Verification Documents (Private FSSAI / NGO Certificate Upload or URL)"
      helperText="Restricted private storage • Only your organization and authorized FOODLOOP admins can open uploaded files (Max 5 MB, PDF/JPEG/PNG/WEBP)"
      testId="verification-docs-uploader"
    />
  );
}
