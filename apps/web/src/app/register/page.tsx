'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Leaf,
  ArrowRight,
  Building2,
  HeartHandshake,
  Bike,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';

export default function RegisterPage() {
  const router = useRouter();
  const { register, notify } = useAuth();

  const [role, setRole] = useState<'DONOR' | 'NGO' | 'VOLUNTEER'>('DONOR');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role,
        phone: phone.trim() || undefined,
        organizationName: role !== 'VOLUNTEER' ? orgName.trim() || undefined : undefined,
      });

      notify({
        type: 'success',
        title: 'Account created',
        description: 'Complete your station profile inside your dashboard to start dispatching.',
      });

      router.push(`/${user.role.toLowerCase()}/dashboard`);
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-3">
        <Link href="/" className="inline-flex items-center gap-2 group">
          <div className="w-10 h-10 rounded-xl bg-forest-800 text-cream-100 flex items-center justify-center">
            <Leaf className="w-5 h-5 text-emerald-300" />
          </div>
          <span className="font-serif text-2xl font-bold tracking-tight text-forest-950">
            FOOD<span className="text-forest-600 italic font-light">LOOP</span>
          </span>
        </Link>
        <h2 className="font-serif text-3xl font-bold text-forest-950">
          Create Verified Account
        </h2>
        <p className="text-xs text-forest-800/70">
          Join the closed-loop food redistribution network in your metro area
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-lg px-4 sm:px-0">
        <div className="bg-cream-50 border border-cream-300 py-8 px-6 shadow-sm rounded-3xl sm:px-10 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Role Type Selection Cards */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-forest-900/60 mb-2">
              Select Your Participant Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setRole('DONOR')}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                  role === 'DONOR'
                    ? 'border-forest-800 bg-forest-900 text-cream-50 shadow-xs'
                    : 'border-cream-300 bg-cream-100/60 hover:bg-cream-200 text-forest-900'
                }`}
              >
                <Building2 className="w-5 h-5 mb-2" />
                <div>
                  <p className="text-xs font-bold leading-tight">Food Donor</p>
                  <p className="text-[10px] opacity-75 mt-0.5">Hotel, Mess, Caterer</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('NGO')}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                  role === 'NGO'
                    ? 'border-forest-800 bg-forest-900 text-cream-50 shadow-xs'
                    : 'border-cream-300 bg-cream-100/60 hover:bg-cream-200 text-forest-900'
                }`}
              >
                <HeartHandshake className="w-5 h-5 mb-2" />
                <div>
                  <p className="text-xs font-bold leading-tight">NGO / Shelter</p>
                  <p className="text-[10px] opacity-75 mt-0.5">Community Kitchen</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('VOLUNTEER')}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                  role === 'VOLUNTEER'
                    ? 'border-forest-800 bg-forest-900 text-cream-50 shadow-xs'
                    : 'border-cream-300 bg-cream-100/60 hover:bg-cream-200 text-forest-900'
                }`}
              >
                <Bike className="w-5 h-5 mb-2" />
                <div>
                  <p className="text-xs font-bold leading-tight">Volunteer</p>
                  <p className="text-[10px] opacity-75 mt-0.5">Logistics Courier</p>
                </div>
              </button>
            </div>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Contact Person Full Name
                </label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Chef Sunita Rao"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Contact Phone
                </label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98290 00000"
                />
              </div>
            </div>

            {role !== 'VOLUNTEER' && (
              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Organization / Entity Name
                </label>
                <Input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g. Grand Heritage Palace or Hope Shelter Foundation"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Official Work Email
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operations@entity.org"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Password
              </label>
              <Input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div className="pt-2">
              <Button type="submit" className="w-full justify-center gap-2" disabled={loading}>
                <span>{loading ? 'Creating station...' : 'Complete Registration'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>

          <div className="border-t border-cream-200 pt-4 text-center">
            <p className="text-xs text-forest-800/70">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-forest-950 underline hover:text-forest-800">
                Sign In
              </Link>
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-forest-800/60">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Encrypted JWT authentication with bcrypt password protection</span>
        </div>
      </div>
    </div>
  );
}
