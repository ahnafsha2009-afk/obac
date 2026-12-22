export type GalleryCategory = 'Outdoor' | 'Indoor' | 'Camping' | 'Community';
export type ActivityWing = 'indoor' | 'outdoor';
export type HeroLayoutMode = 'framed' | 'full';
export type SlideFitMode = 'cover' | 'contain';
export type PortraitFitMode = 'contain' | 'cover';
export type PortraitAspect = '4/5' | '3/4' | '1/1' | '4/3';

export interface PortraitAdjustments {
  fitMode: PortraitFitMode;
  aspect: PortraitAspect;
  posX: number;
  posY: number;
  zoom: number;
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  caption?: string;
  durationSeconds: number;
  posX?: number;
  posY?: number;
  zoom?: number;
  fitMode?: SlideFitMode;
  overlayOpacity?: number;
  brightness?: number;
  contrast?: number;
  blur?: number;
}

export interface SiteContent {
  clubShortName: string;
  clubFullName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  heroLayout?: HeroLayoutMode;
  heroSlides: HeroSlide[];
  heroVideoUrl: string;
  heroCtaLabel: string;
  homeIntroTitle: string;
  homeIntroBody: string;
  aboutTitle: string;
  aboutSubtitle: string;
  aboutBody: string;
  aboutImageUrl: string;
  communityTitle: string;
  communitySubtitle: string;
  communityBody: string;
  communityImageUrl: string;
  alumniTitle: string;
  alumniSubtitle: string;
  alumniBody: string;
  alumniImageUrl: string;
  principalName: string;
  principalTitle: string;
  principalImageUrl: string;
  principalImageSettings?: PortraitAdjustments;
  principalMessage: string;
  moderatorName: string;
  moderatorTitle: string;
  moderatorImageUrl: string;
  moderatorImageSettings?: PortraitAdjustments;
  moderatorMessage: string;
  facebookUrl: string;
  instagramUrl: string;
  statFounded: string;
  statYears: string;
  statMembers: string;
  statExpeditions: string;
  updatedAt?: string;
}

export interface CustomPage {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  imageUrl: string;
  order: number;
  visible: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  category: GalleryCategory;
  location: string;
  dateLabel: string;
  imageUrl: string;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ActivityItem {
  id: string;
  wing: ActivityWing;
  title: string;
  summary: string;
  description: string;
  locationLabel: string;
  scheduleLabel: string;
  imageUrl: string;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface NdcacSnapshot {
  siteContent: SiteContent;
  pages: CustomPage[];
  gallery: GalleryItem[];
  activities: ActivityItem[];
}
