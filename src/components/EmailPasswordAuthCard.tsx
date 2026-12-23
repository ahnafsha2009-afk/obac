import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, LogIn, UserPlus } from 'lucide-react';
import {
  resendConfirmationEmail,
  signInWithEmailPassword,
  signInWithFacebook,
  signUpWithEmailPassword,
} from '../lib/supabase';

// Flip to true after enabling Facebook Login in Supabase Dashboard -> Authentication -> Providers -> Facebook
const FACEBOOK_LOGIN_ENABLED = false;

interface EmailPasswordAuthCardProps {
  variant?: 'naf' | 'admin';
  defaultEmail?: string;
  showFacebookOption?: boolean;
  onSuccess?: () => void;
}

export function EmailPasswordAuthCard({
  variant = 'naf',
  defaultEmail = '',
  showFacebookOption = true,
  onSuccess,
}: EmailPasswordAuthCardProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fbBusy, setFbBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [canResend, setCanResend] = useState(false);

  const isNaf = variant === 'naf';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setCanResend(false);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmailPassword(email, password);
        setPassword('');
        onSuccess?.();
      } else {
        const res = await signUpWithEmailPassword(email, password, fullName);
        if (res.needsEmailConfirmation) {
          setInfo(
            'Account created! Please check your email inbox (and Spam folder) for the confirmation link, then sign in here.'
          );
          setCanResend(true);
          setMode('login');
          setPassword('');
        } else {
          setPassword('');
          onSuccess?.();
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed. Please try again.';
      setError(msg);
      if (/not confirmed/i.test(msg)) {
        setCanResend(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await resendConfirmationEmail(email);
      setInfo('Confirmation email sent again! Check your inbox and Spam folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend confirmation email.');
    } finally {
      setBusy(false);
    }
  };

  const handleFacebook = async () => {
    setError('');
    setInfo('');
    if (!FACEBOOK_LOGIN_ENABLED) {
      setInfo('This is on processing. Please sign in with your Email & Password for now.');
      return;
    }
    setFbBusy(true);
    try {
      await signInWithFacebook();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Facebook sign-in is not enabled yet.');
      setFbBusy(false);
    }
  };

  const inputClass = isNaf
    ? 'min-h-[46px] w-full rounded-xl border border-[#F5C563]/35 bg-black/35 px-4 text-sm text-white placeholder:text-[#CFA7B5] focus:border-[#F5C563] focus:outline-none focus:ring-2 focus:ring-[#F5C563]/30'
    : 'min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#0B1F17] px-3.5 text-sm text-[#F2F7F4] placeholder:text-[#6B8779] focus:border-[#F97316] focus:outline-none';

  const labelClass = isNaf
    ? 'block text-left text-xs font-semibold text-[#F5C563]'
    : 'block text-left text-xs font-medium text-[#C8DAD0]';

  const activeTabClass = isNaf
    ? 'bg-[#F5C563] text-[#2E0020]'
    : 'bg-[#F97316] text-[#06120D]';

  const idleTabClass = isNaf
    ? 'text-[#F5DCE4] hover:text-white'
    : 'text-[#A5BEB1] hover:text-white';

  const primaryBtnClass = isNaf
    ? 'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C563] via-[#E9B042] to-[#D4912A] px-5 text-sm font-bold text-[#2E0020] shadow-lg shadow-black/30 disabled:opacity-60'
    : 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-60';

  return (
    <div className="mx-auto w-full max-w-sm space-y-4 text-left">
      {/* Mode Switch */}
      <div
        className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${
          isNaf ? 'border-[#F5C563]/30 bg-black/30' : 'border-[#1C4736] bg-[#06120D]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError('');
            setInfo('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
            mode === 'login' ? activeTabClass : idleTabClass
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError('');
            setInfo('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
            mode === 'signup' ? activeTabClass : idleTabClass
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div className="space-y-2 rounded-xl border border-red-400/50 bg-red-950/65 p-3 text-xs text-red-100">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <span>{error}</span>
          </div>
          {canResend && (
            <button
              type="button"
              disabled={busy || !email.trim()}
              onClick={() => void handleResend()}
              className="ml-6 font-semibold text-amber-200 underline underline-offset-2 hover:text-white disabled:opacity-50"
            >
              Resend confirmation email
            </button>
          )}
        </div>
      )}

      {info && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/65 p-3 text-xs text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <span>{info}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'signup' && (
          <label className="block space-y-1.5">
            <span className={labelClass}>Full Name</span>
            <input
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className={inputClass}
            />
          </label>
        )}

        <label className="block space-y-1.5">
          <span className={labelClass}>Email Address</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass}
          />
        </label>

        <label className="block space-y-1.5">
          <span className={labelClass}>Password</span>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
              aria-label={showPass ? 'Hide password' : 'Show password'}
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 ${
                isNaf ? 'text-[#F5C563]/80 hover:text-white' : 'text-[#8CA89A] hover:text-white'
              }`}
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <button type="submit" disabled={busy || fbBusy} className={primaryBtnClass}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : mode === 'login' ? (
            <LogIn className="h-4 w-4" />
          ) : (
            <UserPlus className="h-4 w-4" />
          )}
          <span>
            {busy
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In with Email'
                : 'Create Account'}
          </span>
        </button>
      </form>

      {showFacebookOption && (
        <>
          <div className="flex items-center gap-3 py-1">
            <span className={`h-px flex-1 ${isNaf ? 'bg-[#F5C563]/20' : 'bg-[#1C4736]'}`} />
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${isNaf ? 'text-[#CFA7B5]' : 'text-[#6B8779]'}`}>
              or
            </span>
            <span className={`h-px flex-1 ${isNaf ? 'bg-[#F5C563]/20' : 'bg-[#1C4736]'}`} />
          </div>

          <button
            type="button"
            disabled={busy || fbBusy}
            onClick={() => void handleFacebook()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#166FE5] disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
              <path d="M13.5 22v-8.2h2.76l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14A22.7 22.7 0 0 0 14.3 4c-2.46 0-4.14 1.5-4.14 4.26v2.34H7.38v3.2h2.78V22h3.34Z" />
            </svg>
            <span>{fbBusy ? 'Connecting Facebook...' : 'Continue with Facebook'}</span>
          </button>
        </>
      )}
    </div>
  );
}
