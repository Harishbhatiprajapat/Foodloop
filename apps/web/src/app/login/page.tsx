'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Leaf, ArrowRight, Lock, Mail, ShieldCheck, AlertCircle, KeyRound, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { authApi } from '@/lib/api-services';

const SEEDED_DEMO_ACCOUNTS: Record<'donor' | 'ngo' | 'volunteer' | 'admin', string> = {
  donor: 'rambagh.banquets.demo@foodloop.org',
  ngo: 'robinhood.jaipur.demo@foodloop.org',
  volunteer: 'aditya.vol.demo@foodloop.org',
  admin: 'admin.jaipur.demo@foodloop.org',
};

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, notify } = useAuth();

  const [selectedRole, setSelectedRole] = useState<'donor' | 'ngo' | 'volunteer' | 'admin'>('donor');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot/Reset password view state
  const [showResetFlow, setShowResetFlow] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const handleSelectPortalTab = (role: 'donor' | 'ngo' | 'volunteer' | 'admin') => {
    setSelectedRole(role);
    setError(null);
  };

  const fillDemoCredentials = (role: 'donor' | 'ngo' | 'volunteer' | 'admin') => {
    setSelectedRole(role);
    setEmail(SEEDED_DEMO_ACCOUNTS[role]);
    setPassword('FoodLoop2026!Demo');
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both your authorized email and password.');
      return;
    }

    setLoading(true);
    try {
      const authenticatedUser = await login(email.trim(), password);
      notify({
        type: 'success',
        title: `Welcome back, ${authenticatedUser.fullName}`,
        description: `Signed in as ${authenticatedUser.role}.`,
      });

      const nextUrl = searchParams.get('next');
      if (nextUrl && nextUrl.startsWith('/')) {
        router.push(nextUrl);
      } else {
        router.push(`/${authenticatedUser.role.toLowerCase()}/dashboard`);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetStatus(null);
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(resetEmail.trim());
      setResetStatus(res.data.message);
      setResetStep('confirm');
    } catch (err: any) {
      setError(err.message || 'Unable to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetStatus(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.resetPassword({
        token: resetToken.trim(),
        newPassword,
      });
      notify({
        type: 'success',
        title: 'Password updated',
        description: res.data.message,
      });
      setShowResetFlow(false);
      setResetStep('request');
      setEmail(resetEmail.trim());
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Invalid or expired reset token.');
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
          {showResetFlow ? 'Reset Station Password' : 'Sign In to Your Station'}
        </h2>
        <p className="text-xs text-forest-800/70">
          {showResetFlow
            ? 'Recover access to your verified FOODLOOP account'
            : 'Enter credentials to access your verified food rescue dashboard'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-cream-50 border border-cream-300 py-8 px-6 shadow-sm rounded-3xl sm:px-10 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resetStatus && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{resetStatus}</span>
            </div>
          )}

          {!showResetFlow ? (
            <>
              {/* Quick Role Selection Tabs + Seeded Demo Autofill */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-forest-900/60">
                    Select Workspace Portal
                  </label>
                  <button
                    type="button"
                    onClick={() => fillDemoCredentials(selectedRole)}
                    className="text-[11px] font-semibold text-forest-700 hover:text-forest-950 underline"
                  >
                    Fill Demo {selectedRole.toUpperCase()}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-cream-200 rounded-xl border border-cream-300 text-xs font-medium text-center">
                  {(['donor', 'ngo', 'volunteer', 'admin'] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => handleSelectPortalTab(role)}
                      className={`py-1.5 rounded-lg capitalize transition-all ${
                        selectedRole === role
                          ? 'bg-forest-900 text-cream-50 font-bold shadow-xs'
                          : 'text-forest-900 hover:text-forest-950'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Authorized Email Address
                  </label>
                  <div className="relative">
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="name@organization.org"
                      className="pl-9 bg-cream-100/50"
                    />
                    <Mail className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-forest-900">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetFlow(true);
                        setResetEmail(email);
                        setError(null);
                      }}
                      className="text-[11px] text-forest-700 hover:underline cursor-pointer"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="Enter your password"
                      className="pl-9 bg-cream-100/50"
                    />
                    <Lock className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
                  </div>
                </div>

                <div className="pt-2">
                  <Button type="submit" className="w-full justify-center gap-2" disabled={loading}>
                    <span>{loading ? 'Authenticating...' : 'Sign In & Open Console'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-forest-900 mb-1">
                      Account Email
                    </label>
                    <Input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="operations@organization.org"
                    />
                  </div>
                  <Button type="submit" className="w-full justify-center gap-2" disabled={loading}>
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? 'Sending...' : 'Request Reset Token'}</span>
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-forest-900 mb-1">
                      Reset Token
                    </label>
                    <Input
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste reset token"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-forest-900 mb-1">
                      New Password (min 8 chars)
                    </label>
                    <Input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new strong password"
                    />
                  </div>
                  <Button type="submit" className="w-full justify-center gap-2" disabled={loading}>
                    <span>{loading ? 'Updating...' : 'Confirm Password Reset'}</span>
                  </Button>
                </form>
              )}

              <div className="flex items-center justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetFlow(false);
                    setError(null);
                  }}
                  className="text-forest-800 hover:underline font-medium"
                >
                  &larr; Back to Sign In
                </button>
                {resetStep === 'request' && (
                  <button
                    type="button"
                    onClick={() => setResetStep('confirm')}
                    className="text-forest-700 hover:underline"
                  >
                    Already have a token?
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="border-t border-cream-200 pt-4 text-center">
            <p className="text-xs text-forest-800/70">
              New organization or courier?{' '}
              <Link href="/register" className="font-semibold text-forest-950 underline hover:text-forest-800">
                Register for Access
              </Link>
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-forest-800/60">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>FSSAI & Good Samaritan Act Protection Standard</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cream-100 flex items-center justify-center text-xs text-forest-800">
          Loading sign in station...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
