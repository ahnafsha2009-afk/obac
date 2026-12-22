import { motion } from 'framer-motion';
import { Quote } from 'lucide-react';
import type { PortraitAdjustments, SiteContent } from '../types/ndcac';
import { PortraitVisual } from '../components/PortraitVisual';
import { TopographicBg } from '../components/TopographicBg';
import { REVEAL_UP, TRAIL_EASE, VIEWPORT_CONFIG } from '../lib/motion';

interface AdministrationPageProps {
  siteContent: SiteContent;
}

interface LeaderCardProps {
  sectionLabel: string;
  name: string;
  title: string;
  imageUrl: string;
  imageSettings?: Partial<PortraitAdjustments> | null;
  message: string;
  reverse?: boolean;
  delay?: number;
}

function LeaderCard({
  sectionLabel,
  name,
  title,
  imageUrl,
  imageSettings,
  message,
  reverse = false,
  delay = 0,
}: LeaderCardProps) {
  return (
    <motion.article
      variants={REVEAL_UP}
      custom={delay}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_CONFIG}
      className="overflow-hidden rounded-3xl border border-[#1C4736] bg-[#0B1F17] shadow-xl shadow-black/25"
    >
      <div className="grid grid-cols-1 items-center gap-6 p-5 sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-10">
        <div
          className={`flex justify-center lg:col-span-5 ${
            reverse ? 'lg:order-2' : 'lg:order-1'
          }`}
        >
          <div className="w-full max-w-[340px] sm:max-w-[360px] lg:max-w-full">
            <PortraitVisual
              src={imageUrl}
              alt={`${name} — ${title}`}
              settings={imageSettings}
            />
          </div>
        </div>

        <div
          className={`flex flex-col justify-center lg:col-span-7 ${
            reverse ? 'lg:order-1' : 'lg:order-2'
          }`}
        >
          <p className="text-xs font-medium tracking-wider text-[#FB923C]">
            {sectionLabel}
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F2F7F4] sm:text-3xl">
            {name}
          </h2>
          <p className="mt-1 text-sm font-medium text-[#A5BEB1]">{title}</p>

          <div className="mt-7 border-t border-[#1C4736]/80 pt-7">
            <Quote className="h-6 w-6 text-[#F97316]/80" strokeWidth={1.8} aria-hidden="true" />
            <blockquote className="mt-3 text-sm leading-7 text-[#DCE9E2] sm:text-base sm:leading-8">
              {message}
            </blockquote>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

export function AdministrationPage({ siteContent }: AdministrationPageProps) {
  return (
    <div className="relative bg-[#081711] pt-24 pb-20 sm:pt-32 sm:pb-28 topo-surface">
      <TopographicBg />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: TRAIL_EASE }}
            className="text-xs font-medium tracking-wider text-[#FB923C]"
          >
            Leadership
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: TRAIL_EASE }}
            className="mt-2 text-balance font-display text-[clamp(2rem,4.4vw,3.3rem)] font-bold tracking-tight text-[#F2F7F4]"
          >
            Administration
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: TRAIL_EASE }}
            className="mt-3 text-sm leading-relaxed text-[#C8DAD0] sm:text-base"
          >
            Guiding Notre Dame College Adventure Club with institutional vision, safety stewardship, and mentorship.
          </motion.p>
        </div>

        <div className="mt-12 space-y-10 sm:mt-16 sm:space-y-14">
          <LeaderCard
            sectionLabel="Principal"
            name={siteContent.principalName}
            title={siteContent.principalTitle}
            imageUrl={siteContent.principalImageUrl}
            imageSettings={siteContent.principalImageSettings}
            message={siteContent.principalMessage}
          />

          <LeaderCard
            sectionLabel="Moderator"
            name={siteContent.moderatorName}
            title={siteContent.moderatorTitle}
            imageUrl={siteContent.moderatorImageUrl}
            imageSettings={siteContent.moderatorImageSettings}
            message={siteContent.moderatorMessage}
            reverse
            delay={0.08}
          />
        </div>
      </div>
    </div>
  );
}
