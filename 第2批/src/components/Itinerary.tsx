import type { ReactNode } from 'react';
import type { Scene } from '@/mail/store';

// City stories and declaration examples share a location, but use different copy.
export const CITY_ORDER: Scene[] = ['guangzhou', 'foshan', 'shenzhen'];
export const CITIES = {
  guangzhou: {
    name: '广州', en: 'GUANGZHOU', task: '拆早茶来信', image: '/images/scene-guangzhou.webp',
    fixture: 'gz-dimsum', title: '早茶搭子', hook: '来吃虾饺，怎么还得投简历？',
    takeaway: '只剩标题，梗还在吗？',
    cue: '想想截图只剩第一句时，哪个细节能让人看懂玩笑。',
  },
  foshan: {
    name: '佛山', en: 'FOSHAN', task: '读家具帖', image: '/images/scene-foshan.webp',
    fixture: 'fs-home', title: '住得有排面', hook: '一句家具文案，能引出什么询盘？',
    takeaway: '哪句话会被当成承诺？',
    cue: '找出读者可能当成商品功能的词。只把能核实的规格写进英文。',
  },
  shenzhen: {
    name: '深圳', en: 'SHENZHEN', task: '换发帖人', image: '/images/scene-shenzhen.webp',
    fixture: 'sz-outdoor', title: '周末去野', hook: '员工的自嘲，品牌也能说吗？',
    takeaway: '换个署名，语气变了吗？',
    cue: '留意谁在说“我们”，谁被叫作“你”。换成品牌号，再读一遍。',
  },
};

export const fixtureCity = (id: string | null) => CITY_ORDER.find(city => CITIES[city].fixture === id);

export function CityRail({ city, desk = false }: { city: Scene; desk?: boolean }) {
  return <nav className="city-rail" aria-label="三城来信">
    <span>三城来信</span>
    {CITY_ORDER.map(id => <a key={id} href={'#mail/' + id}
      aria-current={city === id ? (desk ? 'location' : 'page') : undefined}>
      <b>{CITIES[id].name}</b><span>{desk && id === city ? '回看家具帖' : CITIES[id].task}</span>
    </a>)}
  </nav>;
}

export function CityStamp({ city }: { city: Scene }) {
  const place = CITIES[city];
  return <span className="city-stamp" aria-hidden="true"><span>
    <img src={place.image} alt="" width="180" height="120" draggable={false}/>
    <small>{place.name}<b lang="en">{place.en}</b></small>
  </span></span>;
}

export function CityHeading({ city, title, children, label }: {
  city: Scene; title: string; children: ReactNode; label: string;
}) {
  return <header className="city-heading" data-city={city}>
    <div><p className="place-name">{label}</p>
      <h1 tabIndex={-1}>{title}</h1><p className="place-direction">{children}</p></div>
    <CityStamp city={city}/>
  </header>;
}

// Keep this outside buyer/reader views and printable sheets. Blind readers get no hints.
export function NextPost({ city, inquiry = false }: { city: Scene; inquiry?: boolean }) {
  const position = CITY_ORDER.indexOf(city);
  const next = CITY_ORDER[(position + 1) % CITY_ORDER.length];
  const other = CITY_ORDER[(position + 2) % CITY_ORDER.length];
  const here = CITIES[city];
  return <nav className="next-post" aria-label="试自己的文案或换个场景" id="next-post" tabIndex={-1}>
    <div className="next-write">
      <p className="place-name">{here.name} · 用在我的文案里</p>
      <h2>{here.takeaway}</h2>
      <p>{inquiry ? '“躺平”可以是玩笑。靠背能放多平、长座朝哪边，都要单独问清。' : here.cue}</p>
      <div className="next-actions">
        <a className="dispatch-cta" href="#hall/own">试我的文案 <span aria-hidden="true">↗</span></a>
        <a className="trial-link" href={'#hall/try/' + city}>用{here.name}示例申报</a>
      </div>
    </div>
    <div className="next-cities">
      <a href={'#mail/' + next} className="next-city">
        <CityStamp city={next}/>
        <span><small>下一站 · {CITIES[next].name}</small><strong>{CITIES[next].task} <span aria-hidden="true">↗</span></strong>
          <span>{CITIES[next].hook}</span></span>
      </a>
      <a className="another-city" href={'#mail/' + other}>也可以去{CITIES[other].name} · {CITIES[other].task}<span aria-hidden="true">↗</span></a>
    </div>
  </nav>;
}
