import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { TopographicBg } from '../components/TopographicBg';
import { REVEAL_UP, TRAIL_EASE, VIEWPORT_CONFIG } from '../lib/motion';

interface EditorialPageProps {
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
}

export function EditorialPage({
  kicker,
  title,
  subtitle,
  body,
  imageUrl,
  ctaLabel,
  onCtaClick,
}: EditorialPageProps) {
  const paragraphs = (body || '')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="relative bg-[#081711] pt-24 pb-20 sm:pt-32 sm:pb-28 topo-surface">
      <TopographicBg />
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-14">
          <div className={`flex flex-col justify-center ${imageUrl ? 'lg:col-span-6' : 'lg:col-span-8'}`}>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: TRAIL_EASE }}
              className="text-xs font-medium tracking-wider text-[#FB923C]"
            >
              {kicker}
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.56, delay: 0.06, ease: TRAIL_EASE }}
              className="mt-2 text-balance font-display text-[clamp(2rem,4.4vw,3.4rem)] font-bold leading-[1.12] tracking-tight text-[#F2F7F4]"
            >
              {title}
            </motion.h1>
            {subtitle && (
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, delay: 0.14, ease: TRAIL_EASE }}
                className="mt-4 max-w-2xl text-sm leading-relaxed text-[#C8DAD0] sm:text-base sm:leading-7"
              >
                {subtitle}
              </motion.p>
            )}
          </div>

          {imageUrl && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.62, delay: 0.1, ease: TRAIL_EASE }}
              className="lg:col-span-6"
            >
              <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#1C4736] bg-[#0B1F17] lg:h-full lg:aspect-auto lg:min-h-[340px]">
                <SafeImage
                  src={imageUrl}
                  alt={title}
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>
            </motion.div>
          )}
        </div>

        {/* Body Content */}
        <motion.div
          variants={REVEAL_UP}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          className="mt-14 border-t border-[#1C4736]/80 pt-12 sm:mt-20 sm:pt-14"
        >
          <div className="max-w-3xl space-y-5 text-sm leading-8 text-[#D6E5DD] sm:text-base">
            {paragraphs.length > 0 ? (
              paragraphs.map((para, i) => <p key={i}>{para}</p>)
            ) : (
              <p className="text-[#8CA89A]">
                Content for this page can be edited anytime from the Admin Panel.
              </p>
            )}
          </div>

          {ctaLabel && onCtaClick && (
            <div className="mt-10">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.96 }}
                onClick={onCtaClick}
                className="btn-trail-primary group inline-flex min-h-[50px] items-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold"
              >
                <span className="relative z-10">{ctaLabel}</span>
                <ArrowRight className="relative z-10 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </motion.button>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
