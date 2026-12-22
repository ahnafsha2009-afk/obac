import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  orderBy,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ActivityItem, CustomPage, GalleryItem, SiteContent } from '../types/ndcac';
import { normalizePortraitSettings } from './portraitStyle';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const databaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-f1fb380e-5108-46bb-8e1f-175faad091ba';
export const db = getFirestore(app, databaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const ADMIN_EMAIL = 'ahnafsha2009@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isSafeMediaUrl(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/uploads/')
  ) {
    return trimmed;
  }
  return '';
}

export function isSafeExternalUrl(url: string | undefined, fallback: string): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return fallback;
}

export function isFirebaseAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInParticipantWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };

export async function fetchSiteContentFromFirestore(): Promise<SiteContent | null> {
  const path = 'site_content/main';
  try {
    const snap = await getDoc(doc(db, 'site_content', 'main'));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      ...(raw as SiteContent),
      updatedAt:
        raw.updatedAt && typeof raw.updatedAt.toDate === 'function'
          ? raw.updatedAt.toDate().toISOString()
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicPagesFromFirestore(includeHidden = false): Promise<CustomPage[]> {
  const path = 'pages';
  try {
    const q = includeHidden
      ? query(collection(db, path), orderBy('order', 'asc'), limit(50))
      : query(collection(db, path), where('visible', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CustomPage, 'id'>),
        createdAt:
          d.data().createdAt && typeof d.data().createdAt.toDate === 'function'
            ? d.data().createdAt.toDate().toISOString()
            : undefined,
        updatedAt:
          d.data().updatedAt && typeof d.data().updatedAt.toDate === 'function'
            ? d.data().updatedAt.toDate().toISOString()
            : undefined,
      }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGalleryFromFirestore(): Promise<GalleryItem[]> {
  const path = 'gallery';
  try {
    const q = query(
      collection(db, path),
      where('category', 'in', ['Outdoor', 'Indoor', 'Camping', 'Community']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GalleryItem, 'id'>),
      }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActivitiesFromFirestore(): Promise<ActivityItem[]> {
  const path = 'activities';
  try {
    const q = query(
      collection(db, path),
      where('wing', 'in', ['indoor', 'outdoor']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityItem, 'id'>),
      }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePublicContent(
  onUpdate: {
    siteContent?: (content: SiteContent) => void;
    pages?: (pages: CustomPage[]) => void;
    gallery?: (gallery: GalleryItem[]) => void;
    activities?: (activities: ActivityItem[]) => void;
  },
  onError?: (err: unknown) => void
): () => void {
  const unsubs: Unsubscribe[] = [];

  if (onUpdate.siteContent) {
    unsubs.push(
      onSnapshot(
        doc(db, 'site_content', 'main'),
        (snap) => {
          if (snap.exists()) {
            onUpdate.siteContent?.(snap.data() as SiteContent);
          }
        },
        (error) => {
          onError?.(error);
        }
      )
    );
  }

  if (onUpdate.pages) {
    const q = query(collection(db, 'pages'), where('visible', '==', true), limit(50));
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomPage, 'id'>) }))
            .sort((a, b) => a.order - b.order);
          onUpdate.pages?.(list);
        },
        (error) => {
          onError?.(error);
        }
      )
    );
  }

  if (onUpdate.gallery) {
    const q = query(
      collection(db, 'gallery'),
      where('category', 'in', ['Outdoor', 'Indoor', 'Camping', 'Community']),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }))
            .sort((a, b) => a.order - b.order);
          onUpdate.gallery?.(list);
        },
        (error) => {
          onError?.(error);
        }
      )
    );
  }

  if (onUpdate.activities) {
    const q = query(
      collection(db, 'activities'),
      where('wing', 'in', ['indoor', 'outdoor']),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityItem, 'id'>) }))
            .sort((a, b) => a.order - b.order);
          onUpdate.activities?.(list);
        },
        (error) => {
          onError?.(error);
        }
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function pushSiteContentToFirestore(content: SiteContent): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = 'site_content/main';
  try {
    const payload = {
      clubShortName: content.clubShortName.slice(0, 40),
      clubFullName: content.clubFullName.slice(0, 120),
      tagline: content.tagline.slice(0, 160),
      heroTitle: content.heroTitle.slice(0, 160),
      heroSubtitle: content.heroSubtitle.slice(0, 500),
      heroImageUrl: isSafeMediaUrl(content.heroImageUrl),
      heroLayout: content.heroLayout === 'full' ? 'full' : 'framed',
      heroSlides: Array.isArray(content.heroSlides)
        ? content.heroSlides.slice(0, 12).map((s, idx) => ({
            id: String(s.id || `slide-${idx + 1}`).slice(0, 64),
            imageUrl: isSafeMediaUrl(s.imageUrl),
            caption: String(s.caption || '').slice(0, 120),
            durationSeconds: Math.max(1, Math.min(60, Math.round(Number(s.durationSeconds) || 5))),
            posX: Math.max(0, Math.min(100, Math.round(Number(s.posX ?? 50)))),
            posY: Math.max(0, Math.min(100, Math.round(Number(s.posY ?? 32)))),
            zoom: Math.max(1, Math.min(2.5, Number((Number(s.zoom ?? 1)).toFixed(2)))),
            fitMode: s.fitMode === 'contain' ? 'contain' : 'cover',
            overlayOpacity: Math.max(0, Math.min(90, Math.round(Number(s.overlayOpacity ?? 28)))),
            brightness: Math.max(50, Math.min(150, Math.round(Number(s.brightness ?? 100)))),
            contrast: Math.max(50, Math.min(150, Math.round(Number(s.contrast ?? 100)))),
            blur: Math.max(0, Math.min(12, Number((Number(s.blur ?? 0)).toFixed(1)))),
          }))
        : [],
      heroVideoUrl: isSafeMediaUrl(content.heroVideoUrl),
      heroCtaLabel: content.heroCtaLabel.slice(0, 60),
      homeIntroTitle: content.homeIntroTitle.slice(0, 140),
      homeIntroBody: content.homeIntroBody.slice(0, 2000),
      aboutTitle: content.aboutTitle.slice(0, 140),
      aboutSubtitle: content.aboutSubtitle.slice(0, 400),
      aboutBody: content.aboutBody.slice(0, 4000),
      aboutImageUrl: isSafeMediaUrl(content.aboutImageUrl),
      communityTitle: content.communityTitle.slice(0, 140),
      communitySubtitle: content.communitySubtitle.slice(0, 400),
      communityBody: content.communityBody.slice(0, 4000),
      communityImageUrl: isSafeMediaUrl(content.communityImageUrl),
      alumniTitle: content.alumniTitle.slice(0, 140),
      alumniSubtitle: content.alumniSubtitle.slice(0, 400),
      alumniBody: content.alumniBody.slice(0, 4000),
      alumniImageUrl: isSafeMediaUrl(content.alumniImageUrl),
      principalName: content.principalName.slice(0, 120),
      principalTitle: content.principalTitle.slice(0, 140),
      principalImageUrl: isSafeMediaUrl(content.principalImageUrl),
      principalImageSettings: normalizePortraitSettings(content.principalImageSettings),
      principalMessage: content.principalMessage.slice(0, 3000),
      moderatorName: content.moderatorName.slice(0, 120),
      moderatorTitle: content.moderatorTitle.slice(0, 140),
      moderatorImageUrl: isSafeMediaUrl(content.moderatorImageUrl),
      moderatorImageSettings: normalizePortraitSettings(content.moderatorImageSettings),
      moderatorMessage: content.moderatorMessage.slice(0, 3000),
      facebookUrl: isSafeExternalUrl(content.facebookUrl, ''),
      instagramUrl: isSafeExternalUrl(content.instagramUrl, ''),
      statFounded: content.statFounded.slice(0, 20),
      statYears: content.statYears.slice(0, 20),
      statMembers: content.statMembers.slice(0, 20),
      statExpeditions: content.statExpeditions.slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'site_content', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushPageToFirestore(page: CustomPage, isNew: boolean): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `pages/${page.id}`;
  try {
    const ref = doc(db, 'pages', page.id);
    const existing = isNew ? null : await getDoc(ref);
    await setDoc(ref, {
      slug: page.slug.slice(0, 64),
      title: page.title.slice(0, 80),
      summary: page.summary.slice(0, 220),
      body: page.body.slice(0, 6000),
      imageUrl: isSafeMediaUrl(page.imageUrl),
      order: page.order,
      visible: Boolean(page.visible),
      createdAt: existing?.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePageFromFirestore(id: string): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `pages/${id}`;
  try {
    await deleteDoc(doc(db, 'pages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushGalleryToFirestore(item: GalleryItem, isNew: boolean): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `gallery/${item.id}`;
  try {
    const ref = doc(db, 'gallery', item.id);
    const existing = isNew ? null : await getDoc(ref);
    await setDoc(ref, {
      title: item.title.slice(0, 120),
      caption: item.caption.slice(0, 400),
      category: item.category,
      location: item.location.slice(0, 120),
      dateLabel: item.dateLabel.slice(0, 40),
      imageUrl: isSafeMediaUrl(item.imageUrl),
      order: item.order,
      createdAt: existing?.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGalleryFromFirestore(id: string): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `gallery/${id}`;
  try {
    await deleteDoc(doc(db, 'gallery', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushActivityToFirestore(item: ActivityItem, isNew: boolean): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `activities/${item.id}`;
  try {
    const ref = doc(db, 'activities', item.id);
    const existing = isNew ? null : await getDoc(ref);
    await setDoc(ref, {
      wing: item.wing,
      title: item.title.slice(0, 120),
      summary: item.summary.slice(0, 240),
      description: item.description.slice(0, 2000),
      locationLabel: item.locationLabel.slice(0, 120),
      scheduleLabel: item.scheduleLabel.slice(0, 80),
      imageUrl: isSafeMediaUrl(item.imageUrl),
      order: item.order,
      createdAt: existing?.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteActivityFromFirestore(id: string): Promise<void> {
  if (!isFirebaseAdminUser(auth.currentUser)) return;
  const path = `activities/${id}`;
  try {
    await deleteDoc(doc(db, 'activities', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
