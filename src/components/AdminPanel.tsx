import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { User } from 'firebase/auth';
import {
  ShieldCheck,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Save,
  FileText,
  Image as ImageIcon,
  Users,
  Compass,
  Settings,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  CloudUpload,
  Ticket,
  QrCode,
  Wallet,
} from 'lucide-react';
import type {
  ActivityItem,
  ActivityWing,
  CustomPage,
  GalleryCategory,
  GalleryItem,
  NdcacSnapshot,
  SiteContent,
} from '../types/ndcac';
import {
  ADMIN_EMAIL,
  deleteActivityFromFirestore,
  deleteGalleryFromFirestore,
  deletePageFromFirestore,
  isFirebaseAdminUser,
  pushActivityToFirestore,
  pushGalleryToFirestore,
  pushPageToFirestore,
  pushSiteContentToFirestore,
  signInAdminWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import { FieldInput, FieldTextarea, ImageField, PasswordField } from './AdminInputs';
import { AdminSlideEditor } from './AdminSlideEditor';
import { AdminPortraitEditor } from './AdminPortraitEditor';
import { AdminNafTab } from './AdminNafTab';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { AdminScannerAccessPanel } from './AdminScannerAccessPanel';
import { SafeImage } from './SafeImage';
import { TRAIL_EASE } from '../lib/motion';

interface AdminPanelProps {
  data: NdcacSnapshot;
  sessionToken: string | null;
  onSessionToken: (token: string | null) => void;
  onRefreshData: () => Promise<void>;
  onBackHome: () => void;
  firebaseUser: User | null;
}

type AdminTab = 'content' | 'administration' | 'gallery' | 'activities' | 'pages' | 'naf' | 'payments' | 'scanner' | 'security';

export function AdminPanel({
  data,
  sessionToken,
  onSessionToken,
  onRefreshData,
  onBackHome,
  firebaseUser,
}: AdminPanelProps) {
  // Two-step auth state
  const [step, setStep] = useState<1 | 2>(1);
  const [step1Token, setStep1Token] = useState('');
  const [pass1, setPass1] = useState('');
  const [pass2, setPass2] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [usingEnvOverride, setUsingEnvOverride] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('content');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable draft of site content
  const [siteDraft, setSiteDraft] = useState<SiteContent>(data.siteContent);
  useEffect(() => {
    setSiteDraft(data.siteContent);
  }, [data.siteContent]);

  // Gallery editor state
  const [galDraft, setGalDraft] = useState<Omit<GalleryItem, 'id'>>({
    title: '',
    caption: '',
    category: 'Outdoor',
    location: '',
    dateLabel: '',
    imageUrl: '',
    order: data.gallery.length + 1,
  });
  const [editingGalId, setEditingGalId] = useState<string | null>(null);

  // Activity editor state
  const [actDraft, setActDraft] = useState<Omit<ActivityItem, 'id'>>({
    wing: 'outdoor',
    title: '',
    summary: '',
    description: '',
    locationLabel: '',
    scheduleLabel: '',
    imageUrl: '',
    order: data.activities.length + 1,
  });
  const [editingActId, setEditingActId] = useState<string | null>(null);

  // Custom page editor state
  const [pageDraft, setPageDraft] = useState<Omit<CustomPage, 'id'>>({
    slug: '',
    title: '',
    summary: '',
    body: '',
    imageUrl: '',
    order: data.pages.length + 1,
    visible: true,
  });
  const [editingPageId, setEditingPageId] = useState<string | null>(null);

  // Change passcodes form
  const [curP1, setCurP1] = useState('');
  const [curP2, setCurP2] = useState('');
  const [newP1, setNewP1] = useState('');
  const [newP2, setNewP2] = useState('');

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  // Poll initial lockout status when unauthenticated
  useEffect(() => {
    if (sessionToken) return;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((s) => {
        if (s.locked && s.remainingSeconds > 0) setLockSeconds(s.remainingSeconds);
        setUsingEnvOverride(Boolean(s.usingEnvOverride));
      })
      .catch(() => {});
  }, [sessionToken]);

  // Countdown timer when locked
  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/verify-step1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: pass1 }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.locked) setLockSeconds(json.remainingSeconds || 300);
        setAuthError(json.error || 'Incorrect first passcode.');
        return;
      }
      setStep1Token(json.step1Token);
      setPass1('');
      setStep(2);
    } catch {
      setAuthError('Could not reach the server. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/verify-step2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step1Token, passcode: pass2 }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.locked) setLockSeconds(json.remainingSeconds || 300);
        if (res.status === 401 && String(json.error || '').includes('expired')) {
          setStep(1);
          setStep1Token('');
        }
        setAuthError(json.error || 'Incorrect second passcode.');
        return;
      }
      setPass2('');
      setStep1Token('');
      setStep(1);
      onSessionToken(json.sessionToken);
      showToast('ok', 'Admin Panel unlocked.');
    } catch {
      setAuthError('Could not reach the server. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (sessionToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      }).catch(() => {});
    }
    onSessionToken(null);
    setStep(1);
    setPass1('');
    setPass2('');
    setStep1Token('');
  };

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${sessionToken || ''}`,
  });

  const handleSaveSite = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/content/site', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(siteDraft),
      });
      const json = await res.json();
      if (res.status === 401) {
        onSessionToken(null);
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Failed to save changes.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await pushSiteContentToFirestore(json.siteContent);
      }
      await onRefreshData();
      showToast('ok', 'Site content saved and published.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galDraft.title.trim() || !galDraft.imageUrl.trim()) {
      showToast('err', 'Please provide both a title and image URL/upload.');
      return;
    }
    setSaving(true);
    try {
      const url = editingGalId ? `/api/content/gallery/${editingGalId}` : '/api/content/gallery';
      const method = editingGalId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(galDraft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save gallery item.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await pushGalleryToFirestore(json.item, !editingGalId);
      }
      setEditingGalId(null);
      setGalDraft({
        title: '',
        caption: '',
        category: 'Outdoor',
        location: '',
        dateLabel: '',
        imageUrl: '',
        order: data.gallery.length + 2,
      });
      await onRefreshData();
      showToast('ok', editingGalId ? 'Photo updated.' : 'Photo added to Gallery.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGallery = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/content/gallery/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to delete photo.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await deleteGalleryFromFirestore(id);
      }
      await onRefreshData();
      showToast('ok', 'Photo removed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actDraft.title.trim() || !actDraft.summary.trim()) {
      showToast('err', 'Activity title and summary are required.');
      return;
    }
    setSaving(true);
    try {
      const url = editingActId ? `/api/content/activities/${editingActId}` : '/api/content/activities';
      const method = editingActId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(actDraft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save activity.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await pushActivityToFirestore(json.item, !editingActId);
      }
      setEditingActId(null);
      setActDraft({
        wing: 'outdoor',
        title: '',
        summary: '',
        description: '',
        locationLabel: '',
        scheduleLabel: '',
        imageUrl: '',
        order: data.activities.length + 2,
      });
      await onRefreshData();
      showToast('ok', editingActId ? 'Activity updated.' : 'Activity added.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/content/activities/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Delete failed.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await deleteActivityFromFirestore(id);
      }
      await onRefreshData();
      showToast('ok', 'Activity removed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageDraft.title.trim() || !pageDraft.summary.trim()) {
      showToast('err', 'Page title and 1-line Index summary are required.');
      return;
    }
    setSaving(true);
    try {
      const url = editingPageId ? `/api/content/pages/${editingPageId}` : '/api/content/pages';
      const method = editingPageId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(pageDraft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save page.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await pushPageToFirestore(json.page, !editingPageId);
      }
      setEditingPageId(null);
      setPageDraft({
        slug: '',
        title: '',
        summary: '',
        body: '',
        imageUrl: '',
        order: data.pages.length + 2,
        visible: true,
      });
      await onRefreshData();
      showToast('ok', editingPageId ? 'Page updated.' : 'New page added to menu & Index.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/content/pages/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Delete failed.');
      if (isFirebaseAdminUser(firebaseUser)) {
        await deletePageFromFirestore(id);
      }
      await onRefreshData();
      showToast('ok', 'Page deleted.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePasscodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/change-passcodes', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          currentStep1: curP1,
          currentStep2: curP2,
          newStep1: newP1,
          newStep2: newP2,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update passcodes.');
      setCurP1('');
      setCurP2('');
      setNewP1('');
      setNewP2('');
      showToast('ok', json.message || 'Passcodes updated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAllToFirestore = async () => {
    if (!isFirebaseAdminUser(firebaseUser)) {
      showToast('err', `Sign in with Google (${ADMIN_EMAIL}) first to sync with Firebase.`);
      return;
    }
    setSaving(true);
    try {
      await pushSiteContentToFirestore(data.siteContent);
      for (const p of data.pages) await pushPageToFirestore(p, false);
      for (const g of data.gallery) await pushGalleryToFirestore(g, false);
      for (const a of data.activities) await pushActivityToFirestore(a, false);
      showToast('ok', 'All club content synced to Firebase Firestore.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSaving(false);
    }
  };

  const formatCountdown = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  // --- LOGIN GATE ---
  if (!sessionToken) {
    return (
      <div className="flex min-h-[82svh] items-center justify-center bg-[#081711] px-4 pt-28 pb-20 topo-surface">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: TRAIL_EASE }}
          className="w-full max-w-md overflow-hidden rounded-3xl border border-[#1C4736] bg-[#0B1F17] p-6 shadow-2xl sm:p-8"
        >
          <button
            type="button"
            onClick={onBackHome}
            className="mb-6 inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-[#A5BEB1] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Website
          </button>

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F97316]/15 text-[#FB923C]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#F2F7F4]">Admin Panel</h1>
              <p className="text-xs text-[#A5BEB1]">
                Step {step} of 2 · Server-verified access
              </p>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <div className={`h-1.5 flex-1 rounded-full ${step >= 1 ? 'bg-[#F97316]' : 'bg-[#1C4736]'}`} />
            <div className={`h-1.5 flex-1 rounded-full ${step === 2 ? 'bg-[#F97316]' : 'bg-[#1C4736]'}`} />
          </div>

          {lockSeconds > 0 && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3.5 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div>
                <p className="font-semibold">Temporarily locked after 5 failed attempts.</p>
                <p className="mt-0.5 font-mono tabular-nums">
                  Try again in {formatCountdown(lockSeconds)}
                </p>
              </div>
            </div>
          )}

          {authError && lockSeconds <= 0 && (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 text-xs text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{authError}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.form
                key="step1"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleStep1}
                className="mt-6 space-y-5"
              >
                <PasswordField
                  id="admin-step1"
                  label="First Passcode"
                  value={pass1}
                  onChange={setPass1}
                  placeholder="Enter first passcode"
                  disabled={authBusy || lockSeconds > 0}
                  autoFocus
                />
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  disabled={authBusy || lockSeconds > 0 || !pass1.trim()}
                  className="min-h-[48px] w-full rounded-xl bg-[#F97316] px-5 py-3 text-sm font-semibold text-[#06120D] transition-colors hover:bg-[#FB923C] disabled:opacity-50"
                >
                  {authBusy ? 'Verifying...' : 'Verify Step 1'}
                </motion.button>
              </motion.form>
            ) : (
              <motion.form
                key="step2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.24 }}
                onSubmit={handleStep2}
                className="mt-6 space-y-5"
              >
                <PasswordField
                  id="admin-step2"
                  label="Second Passcode"
                  value={pass2}
                  onChange={setPass2}
                  placeholder="Enter second passcode"
                  disabled={authBusy || lockSeconds > 0}
                  autoFocus
                />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setPass2('');
                      setStep1Token('');
                      setAuthError('');
                    }}
                    className="min-h-[48px] rounded-xl border border-[#295E49] px-4 text-sm font-medium text-[#C8DAD0] hover:text-white"
                  >
                    Back
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    disabled={authBusy || lockSeconds > 0 || !pass2.trim()}
                    className="min-h-[48px] flex-1 rounded-xl bg-[#F97316] px-5 py-3 text-sm font-semibold text-[#06120D] transition-colors hover:bg-[#FB923C] disabled:opacity-50"
                  >
                    {authBusy ? 'Verifying...' : 'Unlock Admin Panel'}
                  </motion.button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    );
  }

  // --- AUTHENTICATED CMS ---
  const navTabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'content', label: 'Pages Copy', icon: <Settings className="h-4 w-4" /> },
    { id: 'administration', label: 'Administration', icon: <Users className="h-4 w-4" /> },
    { id: 'gallery', label: 'Gallery', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'activities', label: 'Indoor & Outdoor', icon: <Compass className="h-4 w-4" /> },
    { id: 'pages', label: 'Custom Pages', icon: <FileText className="h-4 w-4" /> },
    { id: 'naf', label: 'NAF 2027', icon: <Ticket className="h-4 w-4" /> },
    { id: 'payments', label: 'Payments', icon: <Wallet className="h-4 w-4" /> },
    { id: 'scanner', label: 'Scanner Access', icon: <QrCode className="h-4 w-4" /> },
    { id: 'security', label: 'Security & Cloud', icon: <KeyRound className="h-4 w-4" /> },
  ];

  const isFbAdmin = isFirebaseAdminUser(firebaseUser);

  return (
    <div className="min-h-screen bg-[#081711] pt-24 pb-24 sm:pt-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Top bar */}
        <div className="flex flex-col gap-4 border-b border-[#1C4736] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F97316]/15 text-[#FB923C]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#F2F7F4]">OBAC Admin Panel</h1>
              <p className="text-xs text-[#A5BEB1]">
                Edit pages, photos, leadership messages, and site navigation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#295E49] px-4 text-xs font-semibold text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              View Site
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#133427] px-4 text-xs font-semibold text-[#F2F7F4] hover:bg-red-900/60 hover:text-red-100"
            >
              <LogOut className="h-4 w-4" />
              Lock & Sign Out
            </button>
          </div>
        </div>

        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`mt-5 flex items-center gap-2.5 rounded-xl border p-3.5 text-sm ${
                toast.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/50 text-red-200'
              }`}
            >
              {toast.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              )}
              <span>{toast.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tabs */}
        <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
          {navTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-[#F97316] text-[#06120D]'
                    : 'border border-[#1C4736] bg-[#0B1F17] text-[#C8DAD0] hover:border-[#295E49] hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="mt-6 rounded-3xl border border-[#1C4736] bg-[#0B1F17] p-5 sm:p-8">
          {activeTab === 'content' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FieldInput
                  label="Hero Headline"
                  value={siteDraft.heroTitle}
                  onChange={(v) => setSiteDraft({ ...siteDraft, heroTitle: v })}
                />
                <FieldInput
                  label="Hero Button Label"
                  value={siteDraft.heroCtaLabel}
                  onChange={(v) => setSiteDraft({ ...siteDraft, heroCtaLabel: v })}
                />
              </div>
              <FieldTextarea
                label="Hero Subtitle"
                value={siteDraft.heroSubtitle}
                onChange={(v) => setSiteDraft({ ...siteDraft, heroSubtitle: v })}
                rows={3}
              />
              <ImageField
                label="Fallback Hero Banner Image"
                value={siteDraft.heroImageUrl}
                onChange={(v) => setSiteDraft({ ...siteDraft, heroImageUrl: v })}
                sessionToken={sessionToken}
                onError={(m) => showToast('err', m)}
              />

              {/* Home Hero Slideshow & Image Adjustment Studio */}
              <AdminSlideEditor
                slides={siteDraft.heroSlides || []}
                fallbackHeroImage={siteDraft.heroImageUrl}
                heroLayout={siteDraft.heroLayout === 'framed' ? 'framed' : 'full'}
                onHeroLayoutChange={(mode) => setSiteDraft({ ...siteDraft, heroLayout: mode })}
                onChange={(slides) => setSiteDraft({ ...siteDraft, heroSlides: slides })}
                sessionToken={sessionToken}
                onError={(m) => showToast('err', m)}
              />

              <FieldInput
                label="Optional Hero Background Video URL (mp4/webm)"
                value={siteDraft.heroVideoUrl}
                onChange={(v) => setSiteDraft({ ...siteDraft, heroVideoUrl: v })}
                placeholder="Leave blank to show the hero slideshow"
              />

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <FieldInput label="Stat: Founded" value={siteDraft.statFounded} onChange={(v) => setSiteDraft({ ...siteDraft, statFounded: v })} />
                <FieldInput label="Stat: Years" value={siteDraft.statYears} onChange={(v) => setSiteDraft({ ...siteDraft, statYears: v })} />
                <FieldInput label="Stat: Members" value={siteDraft.statMembers} onChange={(v) => setSiteDraft({ ...siteDraft, statMembers: v })} />
                <FieldInput label="Stat: Expeditions" value={siteDraft.statExpeditions} onChange={(v) => setSiteDraft({ ...siteDraft, statExpeditions: v })} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">Home Intro</h2>
                <FieldInput label="Intro Heading" value={siteDraft.homeIntroTitle} onChange={(v) => setSiteDraft({ ...siteDraft, homeIntroTitle: v })} />
                <FieldTextarea label="Intro Body" value={siteDraft.homeIntroBody} onChange={(v) => setSiteDraft({ ...siteDraft, homeIntroBody: v })} rows={4} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">About Page</h2>
                <FieldInput label="Title" value={siteDraft.aboutTitle} onChange={(v) => setSiteDraft({ ...siteDraft, aboutTitle: v })} />
                <FieldInput label="Subtitle" value={siteDraft.aboutSubtitle} onChange={(v) => setSiteDraft({ ...siteDraft, aboutSubtitle: v })} />
                <FieldTextarea label="Body" value={siteDraft.aboutBody} onChange={(v) => setSiteDraft({ ...siteDraft, aboutBody: v })} rows={5} />
                <ImageField label="About Image" value={siteDraft.aboutImageUrl} onChange={(v) => setSiteDraft({ ...siteDraft, aboutImageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">Community Page</h2>
                <FieldInput label="Title" value={siteDraft.communityTitle} onChange={(v) => setSiteDraft({ ...siteDraft, communityTitle: v })} />
                <FieldInput label="Subtitle" value={siteDraft.communitySubtitle} onChange={(v) => setSiteDraft({ ...siteDraft, communitySubtitle: v })} />
                <FieldTextarea label="Body" value={siteDraft.communityBody} onChange={(v) => setSiteDraft({ ...siteDraft, communityBody: v })} rows={5} />
                <ImageField label="Community Image" value={siteDraft.communityImageUrl} onChange={(v) => setSiteDraft({ ...siteDraft, communityImageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">Alumni Page</h2>
                <FieldInput label="Title" value={siteDraft.alumniTitle} onChange={(v) => setSiteDraft({ ...siteDraft, alumniTitle: v })} />
                <FieldInput label="Subtitle" value={siteDraft.alumniSubtitle} onChange={(v) => setSiteDraft({ ...siteDraft, alumniSubtitle: v })} />
                <FieldTextarea label="Body" value={siteDraft.alumniBody} onChange={(v) => setSiteDraft({ ...siteDraft, alumniBody: v })} rows={5} />
                <ImageField label="Alumni Image" value={siteDraft.alumniImageUrl} onChange={(v) => setSiteDraft({ ...siteDraft, alumniImageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                <FieldInput label="Facebook Page URL" value={siteDraft.facebookUrl} onChange={(v) => setSiteDraft({ ...siteDraft, facebookUrl: v })} />
                <FieldInput label="Instagram Profile URL" value={siteDraft.instagramUrl} onChange={(v) => setSiteDraft({ ...siteDraft, instagramUrl: v })} />
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSite}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
              </button>
            </div>
          )}

          {activeTab === 'administration' && (
            <div className="space-y-8">
              <div className="space-y-5">
                <h2 className="font-display text-lg font-bold text-[#FB923C]">Principal Section</h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <FieldInput label="Principal Name" value={siteDraft.principalName} onChange={(v) => setSiteDraft({ ...siteDraft, principalName: v })} />
                  <FieldInput label="Principal Designation" value={siteDraft.principalTitle} onChange={(v) => setSiteDraft({ ...siteDraft, principalTitle: v })} />
                </div>
                <AdminPortraitEditor
                  label="Principal Portrait"
                  imageUrl={siteDraft.principalImageUrl}
                  settings={siteDraft.principalImageSettings}
                  onImageUrlChange={(v) => setSiteDraft({ ...siteDraft, principalImageUrl: v })}
                  onSettingsChange={(s) => setSiteDraft({ ...siteDraft, principalImageSettings: s })}
                  sessionToken={sessionToken}
                  onError={(m) => showToast('err', m)}
                />
                <FieldTextarea label="Principal Message" value={siteDraft.principalMessage} onChange={(v) => setSiteDraft({ ...siteDraft, principalMessage: v })} rows={4} />
              </div>

              <div className="border-t border-[#1C4736] pt-6 space-y-5">
                <h2 className="font-display text-lg font-bold text-[#4ADE80]">Moderator Section</h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <FieldInput label="Moderator Name" value={siteDraft.moderatorName} onChange={(v) => setSiteDraft({ ...siteDraft, moderatorName: v })} />
                  <FieldInput label="Moderator Designation" value={siteDraft.moderatorTitle} onChange={(v) => setSiteDraft({ ...siteDraft, moderatorTitle: v })} />
                </div>
                <AdminPortraitEditor
                  label="Moderator Portrait"
                  imageUrl={siteDraft.moderatorImageUrl}
                  settings={siteDraft.moderatorImageSettings}
                  onImageUrlChange={(v) => setSiteDraft({ ...siteDraft, moderatorImageUrl: v })}
                  onSettingsChange={(s) => setSiteDraft({ ...siteDraft, moderatorImageSettings: s })}
                  sessionToken={sessionToken}
                  onError={(m) => showToast('err', m)}
                />
                <FieldTextarea label="Moderator Message" value={siteDraft.moderatorMessage} onChange={(v) => setSiteDraft({ ...siteDraft, moderatorMessage: v })} rows={4} />
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSite}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Administration'}</span>
              </button>
            </div>
          )}

          {activeTab === 'gallery' && (
            <div className="space-y-8">
              <form onSubmit={handleSaveGallery} className="space-y-5 border-b border-[#1C4736] pb-8">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">
                  {editingGalId ? 'Edit Photo' : 'Add New Photo'}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <FieldInput label="Title" value={galDraft.title} onChange={(v) => setGalDraft({ ...galDraft, title: v })} />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#C8DAD0]">Category</label>
                    <select
                      value={galDraft.category}
                      onChange={(e) => setGalDraft({ ...galDraft, category: e.target.value as GalleryCategory })}
                      className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 text-sm text-[#F2F7F4] focus:border-[#F97316] focus:outline-none"
                    >
                      <option value="Outdoor">Outdoor</option>
                      <option value="Indoor">Indoor</option>
                      <option value="Camping">Camping</option>
                      <option value="Community">Community</option>
                    </select>
                  </div>
                  <FieldInput label="Location" value={galDraft.location} onChange={(v) => setGalDraft({ ...galDraft, location: v })} />
                  <FieldInput label="Date / Season" value={galDraft.dateLabel} onChange={(v) => setGalDraft({ ...galDraft, dateLabel: v })} />
                </div>
                <FieldTextarea label="Caption" value={galDraft.caption} onChange={(v) => setGalDraft({ ...galDraft, caption: v })} rows={2} />
                <ImageField label="Photograph" value={galDraft.imageUrl} onChange={(v) => setGalDraft({ ...galDraft, imageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#F97316] px-5 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{editingGalId ? 'Update Photo' : 'Add Photo'}</span>
                  </button>
                  {editingGalId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGalId(null);
                        setGalDraft({ title: '', caption: '', category: 'Outdoor', location: '', dateLabel: '', imageUrl: '', order: data.gallery.length + 1 });
                      }}
                      className="min-h-[46px] rounded-xl border border-[#295E49] px-4 text-sm text-[#C8DAD0]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.gallery.map((item) => (
                  <div key={item.id} className="overflow-hidden rounded-2xl border border-[#1C4736] bg-[#081711]">
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <SafeImage src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#FB923C]">{item.category}</p>
                      <p className="mt-0.5 truncate font-display text-sm font-semibold text-[#F2F7F4]">{item.title}</p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGalId(item.id);
                            setGalDraft({
                              title: item.title,
                              caption: item.caption,
                              category: item.category,
                              location: item.location,
                              dateLabel: item.dateLabel,
                              imageUrl: item.imageUrl,
                              order: item.order,
                            });
                          }}
                          className="flex-1 rounded-lg border border-[#295E49] py-2 text-xs font-medium text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGallery(item.id)}
                          className="flex items-center justify-center rounded-lg border border-red-900/60 px-3 py-2 text-red-300 hover:bg-red-950/60"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'activities' && (
            <div className="space-y-8">
              <form onSubmit={handleSaveActivity} className="space-y-5 border-b border-[#1C4736] pb-8">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">
                  {editingActId ? 'Edit Activity' : 'Add Indoor / Outdoor Activity'}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <FieldInput label="Activity Title" value={actDraft.title} onChange={(v) => setActDraft({ ...actDraft, title: v })} />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#C8DAD0]">Wing</label>
                    <select
                      value={actDraft.wing}
                      onChange={(e) => setActDraft({ ...actDraft, wing: e.target.value as ActivityWing })}
                      className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 text-sm text-[#F2F7F4] focus:border-[#F97316] focus:outline-none"
                    >
                      <option value="indoor">Indoor Wing</option>
                      <option value="outdoor">Outdoor Wing</option>
                    </select>
                  </div>
                  <FieldInput label="Location" value={actDraft.locationLabel} onChange={(v) => setActDraft({ ...actDraft, locationLabel: v })} />
                  <FieldInput label="Schedule" value={actDraft.scheduleLabel} onChange={(v) => setActDraft({ ...actDraft, scheduleLabel: v })} />
                </div>
                <FieldInput label="Short Summary" value={actDraft.summary} onChange={(v) => setActDraft({ ...actDraft, summary: v })} />
                <FieldTextarea label="Details" value={actDraft.description} onChange={(v) => setActDraft({ ...actDraft, description: v })} rows={3} />
                <ImageField label="Image" value={actDraft.imageUrl} onChange={(v) => setActDraft({ ...actDraft, imageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
                <div className="flex flex-wrap gap-3">
                  <button type="submit" disabled={saving} className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#F97316] px-5 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C]">
                    <Plus className="h-4 w-4" />
                    <span>{editingActId ? 'Update Activity' : 'Add Activity'}</span>
                  </button>
                  {editingActId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingActId(null);
                        setActDraft({ wing: 'outdoor', title: '', summary: '', description: '', locationLabel: '', scheduleLabel: '', imageUrl: '', order: data.activities.length + 1 });
                      }}
                      className="min-h-[46px] rounded-xl border border-[#295E49] px-4 text-sm text-[#C8DAD0]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3">
                {data.activities.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#1C4736] bg-[#081711] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-medium capitalize text-[#FB923C]">{item.wing} Wing</p>
                      <h3 className="truncate font-display text-base font-semibold text-[#F2F7F4]">{item.title}</h3>
                      <p className="truncate text-xs text-[#A5BEB1]">{item.summary}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingActId(item.id);
                          setActDraft({
                            wing: item.wing,
                            title: item.title,
                            summary: item.summary,
                            description: item.description,
                            locationLabel: item.locationLabel,
                            scheduleLabel: item.scheduleLabel,
                            imageUrl: item.imageUrl,
                            order: item.order,
                          });
                        }}
                        className="rounded-lg border border-[#295E49] px-4 py-2 text-xs font-medium text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteActivity(item.id)}
                        className="rounded-lg border border-red-900/60 px-3 py-2 text-red-300 hover:bg-red-950/60"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'pages' && (
            <div className="space-y-8">
              <form onSubmit={handleSavePage} className="space-y-5 border-b border-[#1C4736] pb-8">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">
                  {editingPageId ? 'Edit Custom Page' : 'Create New Page'}
                </h2>
                <p className="text-xs text-[#A5BEB1]">
                  New pages automatically appear in the Header menu, mobile menu, and bottom Index.
                </p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <FieldInput
                    label="Page Title"
                    value={pageDraft.title}
                    onChange={(v) =>
                      setPageDraft({
                        ...pageDraft,
                        title: v,
                        slug: editingPageId ? pageDraft.slug : v.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').slice(0, 64),
                      })
                    }
                    placeholder="e.g. Events"
                  />
                  <FieldInput
                    label="URL Slug"
                    value={pageDraft.slug}
                    onChange={(v) => setPageDraft({ ...pageDraft, slug: v })}
                    placeholder="e.g. events"
                  />
                </div>
                <FieldInput
                  label="One-Line Summary (shown in bottom Index)"
                  value={pageDraft.summary}
                  onChange={(v) => setPageDraft({ ...pageDraft, summary: v })}
                  placeholder="Upcoming expeditions, camps, and campus workshops."
                />
                <FieldTextarea label="Page Body" value={pageDraft.body} onChange={(v) => setPageDraft({ ...pageDraft, body: v })} rows={5} />
                <ImageField label="Banner Image (optional)" value={pageDraft.imageUrl} onChange={(v) => setPageDraft({ ...pageDraft, imageUrl: v })} sessionToken={sessionToken} onError={(m) => showToast('err', m)} />
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#C8DAD0]">
                  <input
                    type="checkbox"
                    checked={pageDraft.visible}
                    onChange={(e) => setPageDraft({ ...pageDraft, visible: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#F97316]"
                  />
                  Visible in Navigation & Index
                </label>
                <div className="flex flex-wrap gap-3">
                  <button type="submit" disabled={saving} className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#F97316] px-5 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C]">
                    <Plus className="h-4 w-4" />
                    <span>{editingPageId ? 'Update Page' : 'Add Page'}</span>
                  </button>
                  {editingPageId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPageId(null);
                        setPageDraft({ slug: '', title: '', summary: '', body: '', imageUrl: '', order: data.pages.length + 1, visible: true });
                      }}
                      className="min-h-[46px] rounded-xl border border-[#295E49] px-4 text-sm text-[#C8DAD0]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3">
                {data.pages.length === 0 ? (
                  <p className="text-sm text-[#8CA89A]">No custom pages yet. Add your first page above.</p>
                ) : (
                  data.pages.map((pg) => (
                    <div key={pg.id} className="flex flex-col gap-3 rounded-2xl border border-[#1C4736] bg-[#081711] p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[#FB923C]">/page/{pg.slug}</p>
                        <h3 className="truncate font-display text-base font-semibold text-[#F2F7F4]">{pg.title}</h3>
                        <p className="truncate text-xs text-[#A5BEB1]">{pg.summary}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPageId(pg.id);
                            setPageDraft({
                              slug: pg.slug,
                              title: pg.title,
                              summary: pg.summary,
                              body: pg.body,
                              imageUrl: pg.imageUrl,
                              order: pg.order,
                              visible: pg.visible,
                            });
                          }}
                          className="rounded-lg border border-[#295E49] px-4 py-2 text-xs font-medium text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePage(pg.id)}
                          className="rounded-lg border border-red-900/60 px-3 py-2 text-red-300 hover:bg-red-950/60"
                          aria-label={`Delete ${pg.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-10">
              {/* Firebase Cloud Sync */}
              <div className="rounded-2xl border border-[#1C4736] bg-[#081711] p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F2F7F4]">Firebase Cloud Sync</h2>
                    <p className="mt-1 text-xs text-[#A5BEB1]">
                      {isFbAdmin
                        ? `Connected as ${firebaseUser?.email}. Edits sync live to Firestore for all visitors.`
                        : `Sign in with Google (${ADMIN_EMAIL}) to enable live Firestore cloud sync across devices.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {isFbAdmin ? (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleSyncAllToFirestore}
                          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F97316] px-4 text-xs font-semibold text-[#06120D] hover:bg-[#FB923C]"
                        >
                          <CloudUpload className="h-4 w-4" />
                          Sync All Now
                        </button>
                        <button
                          type="button"
                          onClick={() => signOutFirebase()}
                          className="min-h-[42px] rounded-xl border border-[#295E49] px-4 text-xs font-medium text-[#C8DAD0]"
                        >
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await signInAdminWithGoogle();
                            showToast('ok', 'Google account connected for Firebase sync.');
                          } catch (err) {
                            showToast('err', err instanceof Error ? err.message : 'Google sign-in cancelled.');
                          }
                        }}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#F97316]/60 bg-[#F97316]/12 px-4 text-xs font-semibold text-[#FB923C] hover:bg-[#F97316] hover:text-[#06120D]"
                      >
                        <CloudUpload className="h-4 w-4" />
                        Connect Google Admin
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Change Passcodes */}
              <form onSubmit={handleChangePasscodes} className="space-y-5">
                <h2 className="font-display text-lg font-bold text-[#F2F7F4]">Change Two-Step Passcodes</h2>
                <p className="text-xs text-[#A5BEB1]">
                  Passcodes are hashed with salted scrypt and verified solely on the server.
                </p>
                {usingEnvOverride && (
                  <p className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 text-xs text-amber-200">
                    Environment passcode overrides are active. Remove ADMIN_STEP1_HASH / ADMIN_STEP2_HASH to manage passcodes here.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <PasswordField id="cur-p1" label="Current First Passcode" value={curP1} onChange={setCurP1} />
                  <PasswordField id="cur-p2" label="Current Second Passcode" value={curP2} onChange={setCurP2} />
                  <PasswordField id="new-p1" label="New First Passcode" value={newP1} onChange={setNewP1} />
                  <PasswordField id="new-p2" label="New Second Passcode" value={newP2} onChange={setNewP2} />
                </div>
                <button
                  type="submit"
                  disabled={saving || usingEnvOverride || !curP1 || !curP2 || !newP1 || !newP2}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#F97316] px-6 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Update Passcodes</span>
                </button>
              </form>
            </div>
          )}

          {activeTab === 'naf' && (
            <AdminNafTab sessionToken={sessionToken} onToast={showToast} />
          )}

          {activeTab === 'payments' && (
            <AdminPaymentsPanel sessionToken={sessionToken} onToast={showToast} />
          )}

          {activeTab === 'scanner' && (
            <AdminScannerAccessPanel sessionToken={sessionToken} onToast={showToast} />
          )}
        </div>
      </div>
    </div>
  );
}
