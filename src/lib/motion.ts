/**
 * Centralized NDCAC motion choreography tokens.
 * Update these easing curves and durations to align with any future video reference.
 */
export const TRAIL_EASE = [0.16, 1, 0.3, 1] as const;
export const SPRING_SNAPPY = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 } as const;
export const SPRING_GENTLE = { type: 'spring', stiffness: 220, damping: 28, mass: 1 } as const;

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 18, filter: 'blur(4px)' },
  animate: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.42, ease: TRAIL_EASE },
  },
  exit: {
    opacity: 0,
    y: -12,
    filter: 'blur(3px)',
    transition: { duration: 0.24, ease: [0.4, 0, 1, 1] as const },
  },
};

export const REVEAL_UP = {
  hidden: { opacity: 0, y: 26 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.56,
      delay,
      ease: TRAIL_EASE,
    },
  }),
};

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.05,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: TRAIL_EASE },
  },
};

export const VIEWPORT_CONFIG = {
  once: true,
  amount: 'some' as const,
};
