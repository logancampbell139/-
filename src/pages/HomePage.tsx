import type { Dataset } from '../data/types';
import { DEFAULT_YEAR, scopedTotals } from '../data/model';
import { formatCount, formatNumber } from '../lib/format';

const PROVINCE_MARKERS = [
  { name: '青海', x: 49, y: 26 },
  { name: '四川', x: 45, y: 74 },
  { name: '甘肃', x: 57, y: 38 },
  { name: '宁夏', x: 63, y: 44 },
  { name: '内蒙古', x: 71, y: 24 },
  { name: '陕西', x: 62, y: 60 },
  { name: '山西', x: 76, y: 50 },
  { name: '河南', x: 74, y: 69 },
  { name: '山东', x: 86, y: 74 },
];

export function HomePage({ dataset }: { dataset: Dataset }) {
  const year = DEFAULT_YEAR;
  const totals = scopedTotals(dataset, year, null);

  return (
    <section className="home-landing" aria-labelledby="home-title">
      <div
        className="home-landscape"
        role="img"
        aria-label="水墨山水与黄河走向概念示意，非精确地图"
      />

      <div className="home-landing-inner">
        <header className="home-landing-copy">
          <h1 id="home-title">
            <span>沿黄九省的</span>
            <span>馆藏与客流</span>
          </h1>
          <p className="home-description">
            以九省（区）各 1 家省级综合馆与 1 家特色专题馆为样本，
            <br className="home-description-break" />
            呈现馆藏资源、珍贵文物与年参观量的空间分布。
          </p>
        </header>

        <dl className="home-stats" aria-label={`${year} 年沿黄九省博物馆总览`}>
          <div className="home-stat">
            <dt>省份数</dt>
            <dd>{dataset.provinces.length}</dd>
            <small>省（区）</small>
          </div>
          <div className="home-stat">
            <dt>博物馆数</dt>
            <dd>{dataset.museums.length}</dd>
            <small>家</small>
          </div>
          <div className="home-stat">
            <dt>馆藏资源</dt>
            <dd>{formatCount(totals.collections)}</dd>
            <small>件/套</small>
          </div>
          <div className="home-stat">
            <dt>年客流</dt>
            <dd>{formatNumber(totals.traffic, 1)}</dd>
            <small>万人次</small>
          </div>
        </dl>


        <ul className="home-province-layer" aria-label="流域示意省区位置">
          {PROVINCE_MARKERS.map((province) => (
            <li
              className="home-province"
              key={province.name}
              style={{ left: `${province.x}%`, top: `${province.y}%` }}
            >
              {province.name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
