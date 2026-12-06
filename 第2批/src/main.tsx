import { StrictMode, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from '@/state/store';
import { App } from '@/App';
import '@/styles/app.css';
import '@/styles/refresh.css';
import { SampleRoute } from '@/trade/SampleDesk';
import { Foshan, Guangzhou, Shenzhen } from '@/mail/Stories';
import { PublicMail } from '@/mail/PublicMail';
import '@/mail/mail.css';
import { MotionProvider } from '@/components/KanshanMotion';
import '@/styles/dispatch.css';
import '@/styles/journey.css';
import '@/styles/author.css';
import { CITY_ORDER } from '@/components/Itinerary';
import type { Scene } from '@/mail/store';

function watchHash(fn: () => void) {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}
function Router() {
  const hash = useSyncExternalStore(watchHash, () => window.location.hash);
  const previousCity = useRef<Scene | undefined>(undefined);
  useLayoutEffect(() => {
    if (hash !== '#hall/own' && hash !== '#hall/samples') window.scrollTo(0, 0);
    const city = CITY_ORDER.find(id => hash === '#mail/' + id);
    previousCity.current = hash === '#sample' || hash === '#sample/' ? 'foshan' : city;
    document.querySelector<HTMLElement>('.trade-shell')?.focus({preventScroll:true});
  }, [hash]);
  if (/^#sample(?:\/|$)/.test(hash)) return <SampleRoute key={hash} hash={hash}/>;
  if (hash === '#mail/guangzhou') return <Guangzhou/>;
  if (hash === '#mail/foshan') return <Foshan/>;
  if (hash === '#mail/shenzhen') return <Shenzhen/>;
  if (hash.startsWith('#mail/read/') || hash.startsWith('#mail/return/')) return <PublicMail key={hash} hash={hash}/>;
  return <StoreProvider><App fromCity={previousCity.current}/></StoreProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionProvider><Router/></MotionProvider>
  </StrictMode>,
);
