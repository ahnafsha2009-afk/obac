export type NafSegmentCategory = 'indoor' | 'outdoor';

export interface NafSegmentItem {
  slug: string;
  name: string;
  category: NafSegmentCategory;
  fee: number;
  seatLimit?: number;
  needsFileUpload: boolean;
  description?: string;
}

export function slugifySegment(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const DEFAULT_NAF_SEGMENTS: NafSegmentItem[] = [
  // Indoor segments (8)
  {
    slug: 'lensation',
    name: 'Lensation',
    category: 'indoor',
    fee: 200,
    needsFileUpload: true,
    description:
      'National nature & adventure photography contest. Register first — once approved, upload your entry (any file type up to 20 MB) or share a Google Drive link from My Registrations.',
  },
  {
    slug: 'glyph-matrix',
    name: 'Glyph Matrix',
    category: 'indoor',
    fee: 200,
    needsFileUpload: false,
    description: 'Decode clues, symbols, and adventure ciphers under time pressure.',
  },
  {
    slug: 'scrap-book',
    name: 'Scrap Book',
    category: 'indoor',
    fee: 200,
    needsFileUpload: false,
    description: 'Showcase creative visual storytelling inspired by journeys and expeditions.',
  },
  {
    slug: 'pin-point-on-map',
    name: 'Pin Point on Map',
    category: 'indoor',
    fee: 200,
    needsFileUpload: false,
    description: 'Precision geography, coordinates, and Bangladesh landmark challenge.',
  },
  {
    slug: 'wall-magazine',
    name: 'Wall Magazine',
    category: 'indoor',
    fee: 300,
    needsFileUpload: false,
    description: 'Team-crafted adventure wall magazine highlighting nature, exploration, and conservation.',
  },
  {
    slug: 'survival-saga',
    name: 'Survival Saga',
    category: 'indoor',
    fee: 200,
    needsFileUpload: false,
    description: 'Scenario-based outdoor survival strategy and calm decision-making contest.',
  },
  {
    slug: 'tetris',
    name: 'Tetris',
    category: 'indoor',
    fee: 150,
    needsFileUpload: false,
    description: 'Fast-paced spatial puzzle showdown testing focus and speed.',
  },
  {
    slug: 'hidden-object-quest',
    name: 'Hidden Object Quest',
    category: 'indoor',
    fee: 150,
    needsFileUpload: false,
    description: 'Keen-eye observation challenge packed with trail-themed surprises.',
  },
  // Outdoor segments (4)
  {
    slug: 'obstacle-ground',
    name: 'Obstacle Ground',
    category: 'outdoor',
    fee: 300,
    needsFileUpload: false,
    description: 'High-energy campus obstacle course testing agility, balance, and grit.',
  },
  {
    slug: 'tic-tac-toe',
    name: 'Tic Tac Toe',
    category: 'outdoor',
    fee: 200,
    needsFileUpload: false,
    description: 'Dynamic outdoor relay edition of the classic strategy duel.',
  },
  {
    slug: 'blitz-ball',
    name: 'Blitz Ball',
    category: 'outdoor',
    fee: 300,
    needsFileUpload: false,
    description: 'Fast-reflex outdoor field arena showdown for competitive challengers.',
  },
  {
    slug: 'bingo',
    name: 'Bingo',
    category: 'outdoor',
    fee: 150,
    needsFileUpload: false,
    description: 'Lively festival classic with adventure-themed twists and rapid rounds.',
  },
];

export function formatBdt(fee: number | undefined | null): string {
  const numeric = Number(fee);
  if (!Number.isFinite(numeric) || numeric <= 0) return 'Free';
  return `৳${Math.round(numeric)}`;
}

export function sanitizeSegmentFee(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(50000, Math.round(parsed));
}

export function sanitizeSegmentCategory(value: unknown): NafSegmentCategory {
  return String(value || '').toLowerCase() === 'outdoor' ? 'outdoor' : 'indoor';
}

export function normalizeSegmentItems(
  input: unknown,
  fallback: NafSegmentItem[] = DEFAULT_NAF_SEGMENTS
): NafSegmentItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    return fallback.map((s) => ({ ...s }));
  }

  const seenNames = new Set<string>();
  const seenSlugs = new Set<string>();
  const out: NafSegmentItem[] = [];

  for (const entry of input) {
    if (typeof entry === 'string') {
      const name = entry.trim().slice(0, 80);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const matchDefault = DEFAULT_NAF_SEGMENTS.find((d) => d.name.toLowerCase() === key);
      const slug = matchDefault?.slug || slugifySegment(name) || `seg-${out.length + 1}`;
      seenSlugs.add(slug);
      out.push(
        matchDefault
          ? { ...matchDefault }
          : { slug, name, category: 'indoor', fee: 0, needsFileUpload: false }
      );
      continue;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const name = String(obj.name ?? '').trim().slice(0, 80);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const matchDefault = DEFAULT_NAF_SEGMENTS.find((d) => d.name.toLowerCase() === key);
      let slug = slugifySegment(String(obj.slug || name)) || `seg-${out.length + 1}`;
      if (seenSlugs.has(slug)) {
        slug = `${slug}-${out.length + 1}`;
      }
      seenSlugs.add(slug);
      const needsFileUpload =
        typeof obj.needsFileUpload === 'boolean'
          ? obj.needsFileUpload
          : Boolean(matchDefault?.needsFileUpload);
      const rawLimit = Number(obj.seatLimit);
      const seatLimit =
        Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50000, Math.round(rawLimit)) : 0;
      out.push({
        slug,
        name,
        category: sanitizeSegmentCategory(obj.category),
        fee: sanitizeSegmentFee(obj.fee),
        seatLimit,
        needsFileUpload,
        description:
          typeof obj.description === 'string' && obj.description.trim()
            ? obj.description.trim().slice(0, 320)
            : matchDefault?.description || '',
      });
    }

    if (out.length >= 40) break;
  }

  return out.length > 0 ? out : fallback.map((s) => ({ ...s }));
}

export function groupSegmentsByCategory(segments: NafSegmentItem[]): {
  indoor: NafSegmentItem[];
  outdoor: NafSegmentItem[];
} {
  const indoor: NafSegmentItem[] = [];
  const outdoor: NafSegmentItem[] = [];
  for (const seg of segments) {
    if (seg.category === 'outdoor') outdoor.push(seg);
    else indoor.push(seg);
  }
  return { indoor, outdoor };
}

export function findSegmentByName(
  segments: NafSegmentItem[],
  name: string
): NafSegmentItem | undefined {
  const target = name.trim().toLowerCase();
  if (!target) return undefined;
  return segments.find((s) => s.name.trim().toLowerCase() === target);
}

export function findSegmentBySlug(
  segments: NafSegmentItem[],
  slug: string
): NafSegmentItem | undefined {
  const target = slugifySegment(slug);
  if (!target) return undefined;
  return segments.find((s) => s.slug === target || slugifySegment(s.name) === target);
}

export function isValidDriveLink(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      host === 'photos.google.com'
    );
  } catch {
    return false;
  }
}

export function formatSegmentOptionLabel(seg: NafSegmentItem): string {
  return `${seg.name} — ${formatBdt(seg.fee)}`;
}
