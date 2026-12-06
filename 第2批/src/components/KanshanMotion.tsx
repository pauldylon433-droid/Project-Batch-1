import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

const clips = {
  greet: '/images/kanshan/greet.webp', read: '/images/kanshan/read.webp',
  sway: '/images/kanshan/sway.webp', still: '/images/kanshan/still.webp',
  bounce: '/images/kanshan/bounce.webp', idle: '/images/kanshan/idle.webp',
};
export type KanshanPose = keyof typeof clips;

const MotionContext = createContext({ reduced: false, toggle: () => {} });
export const useMotion = () => useContext(MotionContext);

export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return <MotionContext.Provider value={{ reduced, toggle: () => setReduced(previous => !previous) }}>
    {children}
  </MotionContext.Provider>;
}

export function KanshanMotion({ pose, className, alt = '' }: { pose: KanshanPose; className?: string; alt?: string }) {
  const { reduced } = useMotion();
  const [failed, setFailed] = useState<string | null>(null);
  const requested = reduced ? 'still' : pose;
  const src = failed === requested ? clips.still : clips[requested];
  return <img className={className} data-pose={reduced ? 'still' : pose} src={src} alt={alt}
    width="320" height="320" draggable={false}
    onError={src === clips.still ? undefined : () => setFailed(requested)}/>;
}
