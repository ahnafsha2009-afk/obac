import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import { createNafRouter } from './server/nafRoutes.ts';
import { isSupabaseServerConfigured, loadPublicContentFromSupabase } from './server/supabaseServer.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'ndcac-state.json');
const AUTH_PATH = path.resolve(DATA_DIR, 'admin-auth.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Salted scrypt hashes generated offline for initial passcodes (no plaintext passcodes in code)
const INITIAL_STEP1_HASH =
  '45047c26c4c6455ec1cf63d8911a00b9:8ed52a4724901ffc10d3e245f0befbf8726b824acad82f80dacddb10715946fde1e48260163810d59052b8449e3697b0eb3cf02441823c5566e4979cff41c0ba';
const INITIAL_STEP2_HASH =
  '23446cb507bff24057030e6d8b5aecd4:e1453102cd205604546b232241dc91dfdb1a9ac933100116c54d6e4f49e4e9a48e97276c3c964f79a0f30fbdc163c4ea1993914153ce8e879c645105a495f61c';

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 16
    ? process.env.ADMIN_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const STEP1_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface LockoutEntry {
  failures: number;
  lockedUntil: number;
}

const lockoutMap = new Map<string, LockoutEntry>();
const validStep1Tokens = new Map<string, number>(); // token -> expiresAt
const validAdminSessions = new Map<string, number>(); // jti -> expiresAt

const HERO_IMG = '/src/assets/images/hero_trail_expedition_1797921544765.jpg';
const PRINCIPAL_IMG = '/src/assets/images/principal_portrait_1797921544383.jpg';
const MODERATOR_IMG = '/src/assets/images/moderator_portrait_1797921544397.jpg';
const CAMPING_IMG = '/src/assets/images/gallery_camping_night_1797921545154.jpg';
const INDOOR_IMG = '/src/assets/images/gallery_indoor_climbing_1797921545340.jpg';
const RIVER_IMG = '/src/assets/images/gallery_river_trek_1797921544785.jpg';

const DEFAULT_STATE = {
  siteContent: {
    clubShortName: 'OBAC',
    clubFullName: 'Notre Dame College Adventure Club',
    tagline: 'Building Leaders on the Trail Since 1966',
    heroTitle: 'Building Leaders on the Trail Since 1966',
    heroSubtitle:
      'From misty ridges across the Chittagong Hill Tracts to hands-on leadership workshops on campus, Notre Dame College Adventure Club shapes resilient explorers, teammates, and lifelong stewards of nature.',
    heroImageUrl: '/assets/aistudio/728293916_1393715632789216_2508604027580137347_n_1201137f.jpg',
    heroLayout: 'full',
    heroSlides: [
      { id: 'slide-bandarban', imageUrl: '/assets/aistudio/728293916_1393715632789216_2508604027580137347_n_1201137f.jpg', caption: 'OBAC Trip to Bandarban', durationSeconds: 5 },
      { id: 'slide-keokradong', imageUrl: '/assets/aistudio/915634058_1531251882368923_3233507301912989605_n_7299fdb1.jpg', caption: 'Keokradong Expedition', durationSeconds: 5 },
      { id: 'slide-campus-group', imageUrl: '/assets/aistudio/615878018_1261725229321591_7002776757810904050_n_02b0c5ed.jpg', caption: 'OBAC Club Gathering', durationSeconds: 5 },
      { id: 'slide-lakeside', imageUrl: '/assets/aistudio/491700117_1050397010454415_4857589307237288791_n_5ee638bf.jpg', caption: 'Nature Photography Walk', durationSeconds: 4 },
      { id: 'slide-indoor-workshop', imageUrl: '/assets/aistudio/555898603_1174350841392364_5600613189532939910_n_0c1cf52e.jpg', caption: 'Indoor Campus Session', durationSeconds: 4 },
      { id: 'slide-quiz', imageUrl: '/assets/aistudio/861100878_1499634195530692_969521508767233074_n_70b8563f.jpg', caption: 'Indoor Competition & Briefing', durationSeconds: 4 },
      { id: 'slide-futsal-1', imageUrl: '/assets/aistudio/571475180_1198597648967683_8786635535330967892_n_6a08c7fa.jpg', caption: 'OBAC Turf Match', durationSeconds: 4 },
      { id: 'slide-futsal-2', imageUrl: '/assets/aistudio/915116734_1531141282379983_4702185352906222852_n_371d17d9.jpg', caption: 'Club Sports & Fitness', durationSeconds: 4 },
    ],
    heroVideoUrl: '',
    heroCtaLabel: 'Explore Indoor & Outdoor',
    homeIntroTitle: 'A Legacy of Grit, Brotherhood, and Discovery',
    homeIntroBody:
      'Founded within Notre Dame College in Dhaka, OBAC welcomes every batch of students eager to step beyond routine classrooms. Through carefully led expeditions, field navigation sessions, and collaborative campus initiatives, members learn calm decision-making, self-reliance, and deep respect for the wild landscapes of Bangladesh.\n\nThis overview displays editable sample copy so your committee can refine stories, expedition announcements, and media anytime through the Admin Panel.',
    aboutTitle: 'About OBAC',
    aboutSubtitle:
      'Six decades of student-led mountaineering spirit, environmental stewardship, and disciplined outdoor education at Notre Dame College, Dhaka.',
    aboutBody:
      'Since 1966, Notre Dame College Adventure Club has stood as a home for curiosity and courage. Generations of Notredamians have traded city noise for ridge trails, river crossings, and quiet starry camps under faculty guidance.\n\nOur club operates through two balanced wings. The Indoor Wing builds technical readiness—topographic map reading, compass bearings, ropework, knot-tying, trip logistics, and wilderness first aid. The Outdoor Wing turns that preparation into real-world journeys across hill tracts, waterfalls, coastal trails, and heritage sites.\n\nEvery expedition emphasizes Leave No Trace ethics, mutual accountability, and calm leadership under pressure. Whether a student joins for their first camp night or helps organize a multi-day ridge trek, OBAC cultivates friendships and confidence that endure well beyond graduation.',
    aboutImageUrl: CAMPING_IMG,
    communityTitle: 'Our Community',
    communitySubtitle:
      'A close-knit circle of student trekkers, volunteer mentors, photographers, and nature advocates learning side by side.',
    communityBody:
      'Life inside OBAC stretches far beyond expedition calendars. Weekly campus briefings gather junior and senior batches around folded maps, shared stories, gear checks, and planning checklists.\n\nMembers collaborate across logistics, documentation, safety, and environmental outreach teams—ensuring every trekker feels supported before stepping onto the trail. Our culture prizes quiet humility, helping teammates up steep climbs, and keeping camp clean for those who follow.\n\nNew members are welcomed each academic year through orientation workshops designed to introduce basic trail safety, packing discipline, and team ethos.',
    communityImageUrl: RIVER_IMG,
    alumniTitle: 'Alumni Network',
    alumniSubtitle:
      'Generations of former trail leaders carrying OBAC discipline into mountaineering, engineering, medicine, media, and public service worldwide.',
    alumniBody:
      'The strength of Notre Dame College Adventure Club lives in its alumni lineage. Former presidents, trek coordinators, and photographers routinely return to Dhaka to lead safety seminars, review expedition gear, and mentor current batches.\n\nWhether reuniting around campus tea stalls or sharing advice from mountain passes abroad, our alumni remain an enduring bridge between the club’s 1966 heritage and tomorrow’s explorers.\n\nAlumni wishing to mentor a workshop or contribute archival photographs can connect through our official social channels or campus club desk.',
    alumniImageUrl: HERO_IMG,
    principalName: 'Fr. Hemanto Pius Rozario, CSC',
    principalTitle: 'Principal, Notre Dame College, Dhaka',
    principalImageUrl: PRINCIPAL_IMG,
    principalImageSettings: { fitMode: 'contain', aspect: '4/5', posX: 50, posY: 20, zoom: 1 },
    principalMessage:
      'True education extends well beyond lecture halls and examination scripts. Notre Dame College Adventure Club has long offered our students a living classroom of resilience, humility, and teamwork. When young learners climb together, respect nature, and take responsibility for one another on unfamiliar trails, they grow into compassionate citizens prepared to serve society with steady courage.',
    moderatorName: 'Prof. Md. Arifur Rahman',
    moderatorTitle: 'Moderator, OBAC',
    moderatorImageUrl: MODERATOR_IMG,
    moderatorImageSettings: { fitMode: 'contain', aspect: '4/5', posX: 50, posY: 20, zoom: 1 },
    moderatorMessage:
      'Every trail teaches patience before it rewards the view. As Moderator, it is a privilege to watch each new batch arrive curious and leave confident—capable of reading a ridge map, pitching camp at dusk, and looking out for the teammate beside them. Our focus remains unwavering: thoughtful preparation indoors, responsible exploration outdoors, and leadership forged through real experience.',
    facebookUrl: 'https://www.facebook.com',
    instagramUrl: 'https://www.instagram.com',
    statFounded: '1966',
    statYears: '58+',
    statMembers: '4,200+',
    statExpeditions: '120+',
    updatedAt: new Date().toISOString(),
  },
  pages: [
    {
      id: 'page-naf',
      slug: 'naf',
      title: 'NAF',
      summary: 'Highlights, legacy, and competitive events of OBAC’s flagship National Adventure Festival.',
      body: 'The National Adventure Festival (NAF) is the flagship inter-college celebration hosted by Notre Dame College Adventure Club (OBAC). Bringing together young explorers, photographers, quiz enthusiasts, and outdoor clubs from across the country, NAF turns campus grounds into a hub of teamwork, creativity, and adventure spirit.\n\nEach edition features curated indoor and outdoor challenges—including adventure quizzes, nature photography exhibitions, orienteering & map-reading contests, camp-craft demonstrations, and inspiring talks from seasoned Bangladeshi mountaineers and travelers.\n\nUpdate this page anytime from Admin Panel → Custom Pages to share past edition highlights, winners, photo links, and festival archives.',
      imageUrl: CAMPING_IMG,
      order: 1,
      visible: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'page-upcoming-naf',
      slug: 'upcoming-naf',
      title: 'Upcoming NAF',
      summary: 'Announcements, event segments, registration updates, and schedule for the next National Adventure Festival.',
      body: 'Preparations are underway for the next edition of the National Adventure Festival (NAF) hosted by Notre Dame College Adventure Club (OBAC). This page will serve as the official notice board for festival dates, venue updates, partner clubs, and registration deadlines.\n\nPlanned Highlights:\n• Inter-college Adventure & Geography Quiz\n• Nature & Trail Photography Showcase\n• Knot-Tying, Map Reading & Camp-Craft Challenges\n• Guest Sessions with Expeditions & Leadership Mentors\n\nOfficial dates, rulebooks, and team registration links will be published here soon. Admins can update every detail and banner photo anytime from Admin Panel → Custom Pages.',
      imageUrl: HERO_IMG,
      order: 2,
      visible: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ] as Array<Record<string, unknown>>,
  gallery: [
    {
      id: 'gal-ridge-sunrise',
      title: 'Golden Hour Ridge Ascent',
      caption: 'Early morning ridge team moving across misty highlands during the annual hill-tracts expedition.',
      category: 'Outdoor',
      location: 'Bandarban Highlands',
      dateLabel: 'Winter 2025',
      imageUrl: HERO_IMG,
      order: 1,
    },
    {
      id: 'gal-basecamp-dusk',
      title: 'Twilight Ridge Basecamp',
      caption: 'Lantern-lit tents pitched on a windswept plateau before an early summit call.',
      category: 'Camping',
      location: 'Keokradong Ridge',
      dateLabel: 'November 2025',
      imageUrl: CAMPING_IMG,
      order: 2,
    },
    {
      id: 'gal-map-briefing',
      title: 'Topographic Route Workshop',
      caption: 'Students plotting elevation profiles, compass bearings, and safety checkpoints indoors.',
      category: 'Indoor',
      location: 'NDC Campus Hall',
      dateLabel: 'October 2025',
      imageUrl: INDOOR_IMG,
      order: 3,
    },
    {
      id: 'gal-stream-crossing',
      title: 'Emerald Stream Crossing',
      caption: 'Navigating mossy river boulders under morning forest canopy with buddy-pair safety.',
      category: 'Outdoor',
      location: 'Alikadam Valley',
      dateLabel: 'August 2025',
      imageUrl: RIVER_IMG,
      order: 4,
    },
    {
      id: 'gal-community-planning',
      title: 'Batch Orientation & Gear Check',
      caption: 'Senior members guiding freshers through pack weight balance and ropework essentials.',
      category: 'Community',
      location: 'NDC Club Room',
      dateLabel: 'July 2025',
      imageUrl: INDOOR_IMG,
      order: 5,
    },
    {
      id: 'gal-starlight-camp',
      title: 'Night Briefing Under the Stars',
      caption: 'Evening reflection and route recap around camp lanterns after a long valley march.',
      category: 'Camping',
      location: 'Sajek Foothills',
      dateLabel: 'January 2026',
      imageUrl: CAMPING_IMG,
      order: 6,
    },
  ],
  activities: [
    {
      id: 'act-indoor-navigation',
      wing: 'indoor',
      title: 'Map Reading & Compass Navigation',
      summary: 'Hands-on training in contour interpretation, bearing calculations, and route planning.',
      description:
        'Before stepping onto any hill trail, members practice reading topographic sheets, estimating travel times, marking water sources, and plotting backup exit routes inside our campus workshop sessions.',
      locationLabel: 'NDC Seminar Room',
      scheduleLabel: 'Bi-weekly · Thursdays',
      imageUrl: INDOOR_IMG,
      order: 1,
    },
    {
      id: 'act-indoor-ropework',
      wing: 'indoor',
      title: 'Knot-Tying & Gear Readiness',
      summary: 'Essential expedition knots, carabiner checks, and ultralight backpack organization.',
      description:
        'Practical floor sessions led by senior volunteers teach figure-eight, bowline, clove hitch, and taut-line knots alongside tent pitching drills and wet-weather waterproofing.',
      locationLabel: 'NDC Club Desk',
      scheduleLabel: 'Monthly · Saturdays',
      imageUrl: INDOOR_IMG,
      order: 2,
    },
    {
      id: 'act-indoor-leadership',
      wing: 'indoor',
      title: 'First Aid & Leadership Briefings',
      summary: 'Scenario-based preparedness, hydration management, and team communication workshops.',
      description:
        'Invited alumni and outdoor educators guide students through blister care, heat exhaustion response, emergency radio checklists, and calm group decision-making.',
      locationLabel: 'NDC Auditorium Annex',
      scheduleLabel: 'Seasonal · Pre-Trek',
      imageUrl: INDOOR_IMG,
      order: 3,
    },
    {
      id: 'act-outdoor-ridges',
      wing: 'outdoor',
      title: 'Hill-Tracts Ridge Expeditions',
      summary: 'Multi-day guided treks across scenic peaks and forest valleys in Bangladesh.',
      description:
        'Signature club journeys uniting fitness, cultural respect, and Leave No Trace discipline across Bandarban, Rangamati, and Khagrachari ridge routes.',
      locationLabel: 'Chittagong Hill Tracts',
      scheduleLabel: 'Annual · Winter Season',
      imageUrl: HERO_IMG,
      order: 1,
    },
    {
      id: 'act-outdoor-camping',
      wing: 'outdoor',
      title: 'Overnight Basecamp Retreats',
      summary: 'Tented hillside camping focused on campcraft, cooking, and night-sky stargazing.',
      description:
        'Students set up tent lines, coordinate communal meal duties, practice lantern discipline, and gather for reflective trail briefings beneath open skies.',
      locationLabel: 'Selected Highland Plateaus',
      scheduleLabel: 'Twice Yearly',
      imageUrl: CAMPING_IMG,
      order: 2,
    },
    {
      id: 'act-outdoor-streams',
      wing: 'outdoor',
      title: 'River Trails & Forest Eco-Walks',
      summary: 'Monsoon-safe stream crossings, biodiversity walks, and trail clean-up drives.',
      description:
        'Day and weekend excursions emphasizing slippery-rock footwork, buddy support, wildlife observation, and packing out every trace of litter.',
      locationLabel: 'Sylhet & Hill Streams',
      scheduleLabel: 'Quarterly',
      imageUrl: RIVER_IMG,
      order: 3,
    },
  ],
};

function hashPasscode(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(plain: string, storedHash: string): boolean {
  if (typeof plain !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(plain, salt, keyBuf.length);
  if (derivedBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, keyBuf);
}

function readAuthHashes(): { step1Hash: string; step2Hash: string; usingEnvOverride: boolean } {
  const envPass1 = process.env.ADMIN_PASS_1?.trim();
  const envPass2 = process.env.ADMIN_PASS_2?.trim();
  if (envPass1 && envPass2) {
    return {
      step1Hash: hashPasscode(envPass1),
      step2Hash: hashPasscode(envPass2),
      usingEnvOverride: true,
    };
  }
  const envStep1 = process.env.ADMIN_STEP1_HASH?.trim();
  const envStep2 = process.env.ADMIN_STEP2_HASH?.trim();
  if (envStep1 && envStep2 && envStep1.includes(':') && envStep2.includes(':')) {
    return { step1Hash: envStep1, step2Hash: envStep2, usingEnvOverride: true };
  }
  try {
    if (fs.existsSync(AUTH_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_PATH, 'utf8'));
      if (parsed?.step1Hash && parsed?.step2Hash) {
        return {
          step1Hash: String(parsed.step1Hash),
          step2Hash: String(parsed.step2Hash),
          usingEnvOverride: false,
        };
      }
    }
  } catch {
    // Fallback to initial hashes if corrupted
  }
  return {
    step1Hash: INITIAL_STEP1_HASH,
    step2Hash: INITIAL_STEP2_HASH,
    usingEnvOverride: false,
  };
}

function saveAuthHashes(step1Hash: string, step2Hash: string): void {
  fs.writeFileSync(
    AUTH_PATH,
    JSON.stringify({ step1Hash, step2Hash, updatedAt: new Date().toISOString() }, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );
}

function readStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      if (parsed && parsed.siteContent && Array.isArray(parsed.pages)) {
        return parsed;
      }
    }
  } catch {
    // Fallback below
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STATE, null, 2), 'utf8');
  return structuredClone(DEFAULT_STATE);
}

function writeStore(nextState: typeof DEFAULT_STATE): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf8');
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 1000);
  if (
    trimmed === '' ||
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

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizePortraitSettings(input: unknown, fallback?: unknown) {
  const src = (input && typeof input === 'object' ? input : fallback && typeof fallback === 'object' ? fallback : {}) as Record<string, unknown>;
  const fitMode = src.fitMode === 'cover' ? 'cover' : 'contain';
  const validAspects = new Set(['4/5', '3/4', '1/1', '4/3']);
  const aspect = typeof src.aspect === 'string' && validAspects.has(src.aspect) ? src.aspect : '4/5';
  return {
    fitMode,
    aspect,
    posX: Math.round(clampNumber(src.posX, 0, 100, 50)),
    posY: Math.round(clampNumber(src.posY, 0, 100, 20)),
    zoom: Number(clampNumber(src.zoom, 1, 3, 1).toFixed(2)),
  };
}

function sanitizeHeroSlides(val: unknown) {
  if (!Array.isArray(val)) return [];
  const cleaned: Array<{
    id: string;
    imageUrl: string;
    caption: string;
    durationSeconds: number;
    posX: number;
    posY: number;
    zoom: number;
    fitMode: 'cover' | 'contain';
    overlayOpacity: number;
    brightness: number;
    contrast: number;
    blur: number;
  }> = [];
  for (let i = 0; i < Math.min(val.length, 12); i++) {
    const raw = val[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') continue;
    const imageUrl = sanitizeMediaUrl(raw.imageUrl);
    if (!imageUrl) continue;
    const id = sanitizeId(raw.id) || `slide-${crypto.randomUUID().slice(0, 8)}`;
    cleaned.push({
      id,
      imageUrl,
      caption: sanitizeText(raw.caption, 120),
      durationSeconds: Math.round(clampNumber(raw.durationSeconds, 1, 60, 5)),
      posX: Math.round(clampNumber(raw.posX, 0, 100, 50)),
      posY: Math.round(clampNumber(raw.posY, 0, 100, 32)),
      zoom: Number(clampNumber(raw.zoom, 1, 2.5, 1).toFixed(2)),
      fitMode: raw.fitMode === 'contain' ? 'contain' : 'cover',
      overlayOpacity: Math.round(clampNumber(raw.overlayOpacity, 0, 90, 28)),
      brightness: Math.round(clampNumber(raw.brightness, 50, 150, 100)),
      contrast: Math.round(clampNumber(raw.contrast, 50, 150, 100)),
      blur: Number(clampNumber(raw.blur, 0, 12, 0).toFixed(1)),
    });
  }
  return cleaned;
}

function sanitizeExternalUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 500);
  if (trimmed === '' || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

function sanitizeSlug(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

function sanitizeId(val: unknown): string {
  if (typeof val !== 'string') return '';
  const clean = val.trim().slice(0, 100);
  return /^[a-zA-Z0-9_-]+$/.test(clean) ? clean : '';
}

function getClientKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const rawIp =
    typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(rawIp).digest('hex').slice(0, 24);
}

function getLockoutState(clientKey: string): { locked: boolean; remainingSeconds: number; failures: number } {
  const entry = lockoutMap.get(clientKey);
  if (!entry) return { locked: false, remainingSeconds: 0, failures: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
      failures: entry.failures,
    };
  }
  if (entry.lockedUntil !== 0 && entry.lockedUntil <= now) {
    lockoutMap.delete(clientKey);
    return { locked: false, remainingSeconds: 0, failures: 0 };
  }
  return { locked: false, remainingSeconds: 0, failures: entry.failures };
}

function recordFailure(clientKey: string): { locked: boolean; remainingSeconds: number; remainingAttempts: number } {
  const current = lockoutMap.get(clientKey) || { failures: 0, lockedUntil: 0 };
  const failures = current.failures + 1;
  if (failures >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    lockoutMap.set(clientKey, { failures, lockedUntil });
    return {
      locked: true,
      remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      remainingAttempts: 0,
    };
  }
  lockoutMap.set(clientKey, { failures, lockedUntil: 0 });
  return {
    locked: false,
    remainingSeconds: 0,
    remainingAttempts: MAX_FAILED_ATTEMPTS - failures,
  };
}

function signSessionToken(jti: string, expiresAt: number): string {
  const payload = `${jti}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [jti, expStr, sig] = parts;
  const expiresAt = Number(expStr);
  if (!jti || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${jti}.${expStr}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  const activeExpiry = validAdminSessions.get(jti);
  if (!activeExpiry || activeExpiry < Date.now()) return null;
  return jti;
}

function extractBearer(req: Request): string {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function requireAdminSession(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const jti = verifySessionToken(token);
  if (!jti) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

// Cleanup expired in-memory tokens periodically
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of validStep1Tokens) if (v < now) validStep1Tokens.delete(k);
  for (const [k, v] of validAdminSessions) if (v < now) validAdminSessions.delete(k);
}, 60_000).unref();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve validated uploaded images safely
app.get('/uploads/:filename', (req, res) => {
  const name = req.params.filename;
  if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(name)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, name);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(resolved);
});

// --- PUBLIC CONTENT READ ---
app.get('/api/content', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const local = readStore();
  if (!isSupabaseServerConfigured()) {
    res.json(local);
    return;
  }
  const remote = await loadPublicContentFromSupabase();
  if (!remote) {
    res.json(local);
    return;
  }
  res.json({
    siteContent: remote.siteContent ? { ...local.siteContent, ...remote.siteContent } : local.siteContent,
    pages: remote.pages || local.pages,
    gallery: remote.gallery || local.gallery,
    activities: remote.activities || local.activities,
  });
});

// --- ADMIN AUTH STATUS & TWO-STEP LOGIN ---
app.get('/api/admin/status', (req, res) => {
  const clientKey = getClientKey(req);
  const lock = getLockoutState(clientKey);
  const { usingEnvOverride } = readAuthHashes();
  res.json({
    locked: lock.locked,
    remainingSeconds: lock.remainingSeconds,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - lock.failures),
    usingEnvOverride,
  });
});

app.post('/api/admin/verify-step1', (req, res) => {
  const clientKey = getClientKey(req);
  const lock = getLockoutState(clientKey);
  if (lock.locked) {
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${lock.remainingSeconds} seconds.`,
      locked: true,
      remainingSeconds: lock.remainingSeconds,
    });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode || passcode.length > 128) {
    res.status(400).json({ error: 'Please enter the first passcode.' });
    return;
  }

  const { step1Hash } = readAuthHashes();
  const ok = verifyPasscodeHash(passcode, step1Hash);
  if (!ok) {
    const result = recordFailure(clientKey);
    res.status(result.locked ? 429 : 401).json({
      error: result.locked
        ? `Locked for ${Math.ceil(result.remainingSeconds / 60)} minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`
        : `Incorrect first passcode. ${result.remainingAttempts} attempt${result.remainingAttempts === 1 ? '' : 's'} remaining.`,
      locked: result.locked,
      remainingSeconds: result.remainingSeconds,
      remainingAttempts: result.remainingAttempts,
    });
    return;
  }

  const step1Token = crypto.randomBytes(32).toString('hex');
  validStep1Tokens.set(step1Token, Date.now() + STEP1_TTL_MS);
  res.json({ ok: true, step1Token });
});

app.post('/api/admin/verify-step2', (req, res) => {
  const clientKey = getClientKey(req);
  const lock = getLockoutState(clientKey);
  if (lock.locked) {
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${lock.remainingSeconds} seconds.`,
      locked: true,
      remainingSeconds: lock.remainingSeconds,
    });
    return;
  }

  const step1Token = typeof req.body?.step1Token === 'string' ? req.body.step1Token.trim() : '';
  const step1Exp = validStep1Tokens.get(step1Token);
  if (!step1Token || !step1Exp || step1Exp < Date.now()) {
    res.status(401).json({ error: 'Step 1 verification expired. Please restart sign-in.' });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode || passcode.length > 128) {
    res.status(400).json({ error: 'Please enter the second passcode.' });
    return;
  }

  const { step2Hash } = readAuthHashes();
  const ok = verifyPasscodeHash(passcode, step2Hash);
  if (!ok) {
    const result = recordFailure(clientKey);
    res.status(result.locked ? 429 : 401).json({
      error: result.locked
        ? `Locked for ${Math.ceil(result.remainingSeconds / 60)} minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`
        : `Incorrect second passcode. ${result.remainingAttempts} attempt${result.remainingAttempts === 1 ? '' : 's'} remaining.`,
      locked: result.locked,
      remainingSeconds: result.remainingSeconds,
      remainingAttempts: result.remainingAttempts,
    });
    return;
  }

  // Success: consume step1 token, reset lockout, issue signed admin session token
  validStep1Tokens.delete(step1Token);
  lockoutMap.delete(clientKey);
  const jti = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  validAdminSessions.set(jti, expiresAt);
  const sessionToken = signSessionToken(jti, expiresAt);

  res.json({ ok: true, sessionToken, expiresAt });
});

app.get('/api/admin/session', (req, res) => {
  const token = extractBearer(req);
  const jti = verifySessionToken(token);
  if (!jti) {
    res.status(401).json({ authenticated: false });
    return;
  }
  res.json({ authenticated: true, expiresAt: validAdminSessions.get(jti) });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearer(req);
  const jti = verifySessionToken(token);
  if (jti) validAdminSessions.delete(jti);
  res.json({ ok: true });
});

app.post('/api/admin/change-passcodes', requireAdminSession, (req, res) => {
  const currentStep1 = typeof req.body?.currentStep1 === 'string' ? req.body.currentStep1.trim() : '';
  const currentStep2 = typeof req.body?.currentStep2 === 'string' ? req.body.currentStep2.trim() : '';
  const newStep1 = typeof req.body?.newStep1 === 'string' ? req.body.newStep1.trim() : '';
  const newStep2 = typeof req.body?.newStep2 === 'string' ? req.body.newStep2.trim() : '';

  const { step1Hash, step2Hash, usingEnvOverride } = readAuthHashes();
  if (usingEnvOverride) {
    res.status(409).json({
      error:
        'Passcodes are locked by environment secrets (ADMIN_STEP1_HASH / ADMIN_STEP2_HASH). Update them in environment settings to change them.',
    });
    return;
  }

  if (!verifyPasscodeHash(currentStep1, step1Hash) || !verifyPasscodeHash(currentStep2, step2Hash)) {
    res.status(401).json({ error: 'Current passcodes do not match.' });
    return;
  }

  if (newStep1.length < 4 || newStep1.length > 64 || newStep2.length < 4 || newStep2.length > 64) {
    res.status(400).json({ error: 'New passcodes must be between 4 and 64 characters.' });
    return;
  }

  const nextHash1 = hashPasscode(newStep1);
  const nextHash2 = hashPasscode(newStep2);
  saveAuthHashes(nextHash1, nextHash2);

  // Revoke other sessions while keeping current session active
  const currentJti = verifySessionToken(extractBearer(req));
  for (const jti of validAdminSessions.keys()) {
    if (jti !== currentJti) validAdminSessions.delete(jti);
  }

  res.json({ ok: true, message: 'Both admin passcodes were updated and hashed on the server.' });
});

// --- PROTECTED IMAGE UPLOAD ---
app.post('/api/upload', requireAdminSession, (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are allowed.' });
    return;
  }
  const mime = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0 || buffer.length > 2.5 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 2.5 MB.' });
    return;
  }

  // Magic byte verification
  const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if ((mime === 'image/png' && !isPng) || (mime === 'image/jpeg' && !isJpeg) || (mime === 'image/webp' && !isWebp)) {
    res.status(400).json({ error: 'Uploaded file header does not match image format.' });
    return;
  }

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `${crypto.randomUUID()}.${ext}`;
  const target = path.resolve(UPLOAD_DIR, filename);
  if (!target.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(target, buffer);
  res.json({ ok: true, url: `/uploads/${filename}` });
});

// --- PROTECTED CONTENT MUTATIONS ---
app.put('/api/content/site', requireAdminSession, (req, res) => {
  const b = req.body || {};
  const state = readStore();
  const nextSite = {
    clubShortName: sanitizeText(b.clubShortName, 40) || state.siteContent.clubShortName,
    clubFullName: sanitizeText(b.clubFullName, 120) || state.siteContent.clubFullName,
    tagline: sanitizeText(b.tagline, 160) || state.siteContent.tagline,
    heroTitle: sanitizeText(b.heroTitle, 160) || state.siteContent.heroTitle,
    heroSubtitle: sanitizeText(b.heroSubtitle, 500),
    heroImageUrl: sanitizeMediaUrl(b.heroImageUrl) || state.siteContent.heroImageUrl,
    heroLayout:
      b.heroLayout === 'full' || b.heroLayout === 'framed'
        ? b.heroLayout
        : state.siteContent.heroLayout === 'framed'
          ? 'framed'
          : 'full',
    heroSlides:
      Array.isArray(b.heroSlides)
        ? sanitizeHeroSlides(b.heroSlides)
        : Array.isArray(state.siteContent.heroSlides)
          ? state.siteContent.heroSlides
          : [],
    heroVideoUrl: sanitizeMediaUrl(b.heroVideoUrl),
    heroCtaLabel: sanitizeText(b.heroCtaLabel, 60) || 'Explore Indoor & Outdoor',
    homeIntroTitle: sanitizeText(b.homeIntroTitle, 140),
    homeIntroBody: sanitizeText(b.homeIntroBody, 2000),
    aboutTitle: sanitizeText(b.aboutTitle, 140),
    aboutSubtitle: sanitizeText(b.aboutSubtitle, 400),
    aboutBody: sanitizeText(b.aboutBody, 4000),
    aboutImageUrl: sanitizeMediaUrl(b.aboutImageUrl),
    communityTitle: sanitizeText(b.communityTitle, 140),
    communitySubtitle: sanitizeText(b.communitySubtitle, 400),
    communityBody: sanitizeText(b.communityBody, 4000),
    communityImageUrl: sanitizeMediaUrl(b.communityImageUrl),
    alumniTitle: sanitizeText(b.alumniTitle, 140),
    alumniSubtitle: sanitizeText(b.alumniSubtitle, 400),
    alumniBody: sanitizeText(b.alumniBody, 4000),
    alumniImageUrl: sanitizeMediaUrl(b.alumniImageUrl),
    principalName: sanitizeText(b.principalName, 120),
    principalTitle: sanitizeText(b.principalTitle, 140),
    principalImageUrl: sanitizeMediaUrl(b.principalImageUrl),
    principalImageSettings: sanitizePortraitSettings(
      b.principalImageSettings,
      state.siteContent.principalImageSettings
    ),
    principalMessage: sanitizeText(b.principalMessage, 3000),
    moderatorName: sanitizeText(b.moderatorName, 120),
    moderatorTitle: sanitizeText(b.moderatorTitle, 140),
    moderatorImageUrl: sanitizeMediaUrl(b.moderatorImageUrl),
    moderatorImageSettings: sanitizePortraitSettings(
      b.moderatorImageSettings,
      state.siteContent.moderatorImageSettings
    ),
    moderatorMessage: sanitizeText(b.moderatorMessage, 3000),
    facebookUrl: sanitizeExternalUrl(b.facebookUrl) || 'https://www.facebook.com',
    instagramUrl: sanitizeExternalUrl(b.instagramUrl) || 'https://www.instagram.com',
    statFounded: sanitizeText(b.statFounded, 20),
    statYears: sanitizeText(b.statYears, 20),
    statMembers: sanitizeText(b.statMembers, 20),
    statExpeditions: sanitizeText(b.statExpeditions, 20),
    updatedAt: new Date().toISOString(),
  };
  state.siteContent = nextSite;
  writeStore(state);
  res.json({ ok: true, siteContent: nextSite });
});

app.post('/api/content/pages', requireAdminSession, (req, res) => {
  const b = req.body || {};
  const title = sanitizeText(b.title, 80);
  const summary = sanitizeText(b.summary, 220);
  const slug = sanitizeSlug(b.slug || title);
  const body = sanitizeText(b.body, 6000);
  if (!title || !summary || !slug) {
    res.status(400).json({ error: 'Title, slug, and 1-line summary are required.' });
    return;
  }
  const reserved = new Set(['home', 'about', 'community', 'administration', 'alumni', 'gallery', 'indoor-outdoor', 'admin', 'scanner', 'naf-scanner']);
  if (reserved.has(slug)) {
    res.status(400).json({ error: 'This slug conflicts with a built-in page. Choose another name.' });
    return;
  }

  const state = readStore();
  if (state.pages.some((p: { slug: string }) => p.slug === slug)) {
    res.status(409).json({ error: 'A page with this slug already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const page = {
    id: `pg-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    title,
    summary,
    body,
    imageUrl: sanitizeMediaUrl(b.imageUrl),
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : state.pages.length + 1,
    visible: b.visible !== false,
    createdAt: now,
    updatedAt: now,
  };
  state.pages.push(page);
  writeStore(state);
  res.status(201).json({ ok: true, page });
});

app.put('/api/content/pages/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  const idx = state.pages.findIndex((p: { id: string }) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Page not found.' });
    return;
  }
  const current = state.pages[idx];
  const b = req.body || {};
  const title = sanitizeText(b.title, 80) || current.title;
  const slug = sanitizeSlug(b.slug || current.slug);
  const summary = sanitizeText(b.summary, 220) || current.summary;
  const body = sanitizeText(b.body, 6000);
  if (!slug) {
    res.status(400).json({ error: 'Valid slug required.' });
    return;
  }
  const reserved = new Set(['home', 'about', 'community', 'administration', 'alumni', 'gallery', 'indoor-outdoor', 'admin', 'scanner', 'naf-scanner']);
  if (reserved.has(slug)) {
    res.status(400).json({ error: 'Slug conflicts with a built-in page.' });
    return;
  }
  if (state.pages.some((p: { id: string; slug: string }) => p.slug === slug && p.id !== id)) {
    res.status(409).json({ error: 'Another page already uses that slug.' });
    return;
  }

  const updated = {
    ...current,
    slug,
    title,
    summary,
    body,
    imageUrl: sanitizeMediaUrl(b.imageUrl),
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : current.order,
    visible: b.visible !== false,
    updatedAt: new Date().toISOString(),
  };
  state.pages[idx] = updated;
  writeStore(state);
  res.json({ ok: true, page: updated });
});

app.delete('/api/content/pages/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  const next = state.pages.filter((p: { id: string }) => p.id !== id);
  if (next.length === state.pages.length) {
    res.status(404).json({ error: 'Page not found.' });
    return;
  }
  state.pages = next;
  writeStore(state);
  res.json({ ok: true });
});

app.post('/api/content/gallery', requireAdminSession, (req, res) => {
  const b = req.body || {};
  const title = sanitizeText(b.title, 120);
  const imageUrl = sanitizeMediaUrl(b.imageUrl);
  const allowedCats = ['Outdoor', 'Indoor', 'Camping', 'Community'];
  const category = allowedCats.includes(b.category) ? b.category : 'Outdoor';
  if (!title || !imageUrl) {
    res.status(400).json({ error: 'Title and valid image URL are required.' });
    return;
  }
  const state = readStore();
  const item = {
    id: `gal-${crypto.randomUUID().slice(0, 8)}`,
    title,
    caption: sanitizeText(b.caption, 400),
    category,
    location: sanitizeText(b.location, 120),
    dateLabel: sanitizeText(b.dateLabel, 40),
    imageUrl,
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : state.gallery.length + 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.gallery.push(item);
  writeStore(state);
  res.status(201).json({ ok: true, item });
});

app.put('/api/content/gallery/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  const idx = state.gallery.findIndex((g: { id: string }) => g.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Gallery item not found.' });
    return;
  }
  const current = state.gallery[idx];
  const b = req.body || {};
  const allowedCats = ['Outdoor', 'Indoor', 'Camping', 'Community'];
  const updated = {
    ...current,
    title: sanitizeText(b.title, 120) || current.title,
    caption: sanitizeText(b.caption, 400),
    category: allowedCats.includes(b.category) ? b.category : current.category,
    location: sanitizeText(b.location, 120),
    dateLabel: sanitizeText(b.dateLabel, 40),
    imageUrl: sanitizeMediaUrl(b.imageUrl) || current.imageUrl,
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : current.order,
    updatedAt: new Date().toISOString(),
  };
  state.gallery[idx] = updated;
  writeStore(state);
  res.json({ ok: true, item: updated });
});

app.delete('/api/content/gallery/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  state.gallery = state.gallery.filter((g: { id: string }) => g.id !== id);
  writeStore(state);
  res.json({ ok: true });
});

app.post('/api/content/activities', requireAdminSession, (req, res) => {
  const b = req.body || {};
  const title = sanitizeText(b.title, 120);
  const summary = sanitizeText(b.summary, 240);
  const wing = b.wing === 'indoor' ? 'indoor' : 'outdoor';
  if (!title || !summary) {
    res.status(400).json({ error: 'Title and summary are required.' });
    return;
  }
  const state = readStore();
  const item = {
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    wing,
    title,
    summary,
    description: sanitizeText(b.description, 2000),
    locationLabel: sanitizeText(b.locationLabel, 120),
    scheduleLabel: sanitizeText(b.scheduleLabel, 80),
    imageUrl: sanitizeMediaUrl(b.imageUrl),
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : state.activities.length + 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.activities.push(item);
  writeStore(state);
  res.status(201).json({ ok: true, item });
});

app.put('/api/content/activities/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  const idx = state.activities.findIndex((a: { id: string }) => a.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Activity not found.' });
    return;
  }
  const current = state.activities[idx];
  const b = req.body || {};
  const updated = {
    ...current,
    wing: b.wing === 'indoor' || b.wing === 'outdoor' ? b.wing : current.wing,
    title: sanitizeText(b.title, 120) || current.title,
    summary: sanitizeText(b.summary, 240) || current.summary,
    description: sanitizeText(b.description, 2000),
    locationLabel: sanitizeText(b.locationLabel, 120),
    scheduleLabel: sanitizeText(b.scheduleLabel, 80),
    imageUrl: sanitizeMediaUrl(b.imageUrl),
    order: Number.isFinite(Number(b.order)) ? Math.max(0, Math.min(1000, Number(b.order))) : current.order,
    updatedAt: new Date().toISOString(),
  };
  state.activities[idx] = updated;
  writeStore(state);
  res.json({ ok: true, item: updated });
});

app.delete('/api/content/activities/:id', requireAdminSession, (req, res) => {
  const id = sanitizeId(req.params.id);
  const state = readStore();
  state.activities = state.activities.filter((a: { id: string }) => a.id !== id);
  writeStore(state);
  res.json({ ok: true });
});

app.use(
  '/api/naf',
  createNafRouter({
    requireAdminSession,
    verifySecondPassword: (plain: string) => {
      if (typeof plain !== 'string' || !plain.trim() || plain.length > 128) return false;
      const { step2Hash } = readAuthHashes();
      return verifyPasscodeHash(plain.trim(), step2Hash);
    },
    sanitizeText,
    sanitizeId,
  })
);

// Mount Vite in dev or serve built assets in production
async function bootstrap() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OBAC server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
