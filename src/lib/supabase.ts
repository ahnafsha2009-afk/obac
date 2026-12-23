import { createClient, type Session, type User as SupabaseRawUser } from '@supabase/supabase-js';
import type { ActivityItem, CustomPage, GalleryItem, SiteContent } from '../types/ndcac';

export const ADMIN_EMAIL = 'ahnafsha2009@gmail.com';

const DEFAULT_SUPABASE_URL = 'https://tauotvuiayrabwnyrxig.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a-yMnypk_bno7RxTPbCfhg_hrLUkVEP';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  getIdToken: () => Promise<string>;
}

function toAuthUser(raw: SupabaseRawUser | null | undefined, session: Session | null): AuthUser | null {
  if (!raw) return null;
  const meta = (raw.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    null;
  const emailVerified = Boolean(raw.email_confirmed_at || raw.confirmed_at || meta.email_verified);
  const initialToken = session?.access_token || '';

  return {
    uid: raw.id,
    email: raw.email || null,
    displayName,
    emailVerified,
    getIdToken: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token || initialToken;
    },
  };
}

export function isSupabaseAdminUser(user: AuthUser | null): boolean {
  return Boolean(
    user &&
      user.email &&
      user.emailVerified &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInWithEmailPassword(email: string, password: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both your email and password.');
  }
  const { error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error) {
    throw new Error(error.message || 'Incorrect email or password.');
  }
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  fullName: string
): Promise<{ needsEmailConfirmation: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  if (!cleanEmail) throw new Error('Please enter your email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: window.location.href,
      data: cleanName ? { full_name: cleanName } : undefined,
    },
  });
  if (error) {
    throw new Error(error.message || 'Could not create account.');
  }
  return { needsEmailConfirmation: !data.session };
}

export async function resendConfirmationEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error('Please enter your email address first.');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: { emailRedirectTo: window.location.href },
  });
  if (error) {
    throw new Error(error.message || 'Could not resend confirmation email.');
  }
}

export async function signInWithFacebook(): Promise<void> {
  const redirectTo = window.location.href;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'facebook',
    options: {
      redirectTo,
      scopes: 'email public_profile',
    },
  });
  if (error) {
    throw new Error(error.message || 'Could not start Facebook sign-in.');
  }
}

export async function signOutSupabase(): Promise<void> {
  await supabase.auth.signOut();
}

export function onSupabaseAuthChange(callback: (user: AuthUser | null) => void): () => void {
  let active = true;

  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (!active) return;
      callback(toAuthUser(data.session?.user, data.session));
    })
    .catch(() => {
      if (active) callback(null);
    });

  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!active) return;
    callback(toAuthUser(session?.user, session));
  });

  return () => {
    active = false;
    listener.subscription.unsubscribe();
  };
}

export async function fetchPublicContentFromSupabase(): Promise<{
  siteContent?: Partial<SiteContent>;
  pages?: CustomPage[];
  gallery?: GalleryItem[];
  activities?: ActivityItem[];
} | null> {
  try {
    const [siteRes, pagesRes, galRes, actRes] = await Promise.all([
      supabase.from('site_content').select('data').eq('id', 'main').maybeSingle(),
      supabase.from('pages').select('id, data, visible, sort_order').eq('visible', true).order('sort_order', { ascending: true }),
      supabase.from('gallery').select('id, data, sort_order').order('sort_order', { ascending: true }),
      supabase.from('activities').select('id, data, sort_order').order('sort_order', { ascending: true }),
    ]);

    if (siteRes.error && pagesRes.error && galRes.error && actRes.error) {
      return null;
    }

    const out: {
      siteContent?: Partial<SiteContent>;
      pages?: CustomPage[];
      gallery?: GalleryItem[];
      activities?: ActivityItem[];
    } = {};

    if (!siteRes.error && siteRes.data?.data && typeof siteRes.data.data === 'object') {
      out.siteContent = siteRes.data.data as Partial<SiteContent>;
    }
    if (!pagesRes.error && Array.isArray(pagesRes.data) && pagesRes.data.length > 0) {
      out.pages = pagesRes.data.map((row) => ({
        ...(row.data as CustomPage),
        id: String(row.id),
      }));
    }
    if (!galRes.error && Array.isArray(galRes.data) && galRes.data.length > 0) {
      out.gallery = galRes.data.map((row) => ({
        ...(row.data as GalleryItem),
        id: String(row.id),
      }));
    }
    if (!actRes.error && Array.isArray(actRes.data) && actRes.data.length > 0) {
      out.activities = actRes.data.map((row) => ({
        ...(row.data as ActivityItem),
        id: String(row.id),
      }));
    }
    return out;
  } catch {
    return null;
  }
}

export async function pushSiteContentToSupabase(siteContent: SiteContent): Promise<void> {
  const { error } = await supabase.from('site_content').upsert({
    id: 'main',
    data: siteContent,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function pushPageToSupabase(page: CustomPage): Promise<void> {
  const { error } = await supabase.from('pages').upsert({
    id: page.id,
    slug: page.slug,
    data: page,
    visible: Boolean(page.visible),
    sort_order: Number(page.order) || 0,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function deletePageFromSupabase(id: string): Promise<void> {
  const { error } = await supabase.from('pages').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function pushGalleryToSupabase(item: GalleryItem): Promise<void> {
  const { error } = await supabase.from('gallery').upsert({
    id: item.id,
    data: item,
    sort_order: Number(item.order) || 0,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function deleteGalleryFromSupabase(id: string): Promise<void> {
  const { error } = await supabase.from('gallery').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function pushActivityToSupabase(item: ActivityItem): Promise<void> {
  const { error } = await supabase.from('activities').upsert({
    id: item.id,
    data: item,
    sort_order: Number(item.order) || 0,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function deleteActivityFromSupabase(id: string): Promise<void> {
  const { error } = await supabase.from('activities').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
