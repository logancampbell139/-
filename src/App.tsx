import { useEffect, useMemo, useState } from 'react';
import {
  ArchiveIcon,
  ChevronRight,
  DumbbellIcon,
  GridIcon,
  HomeIcon,
  InfoIcon,
  MapIcon,
  MuseumMark,
  NotesIcon,
} from './components/Icons';
import { DataErrorScreen } from './components/DataErrorScreen';
import { HomePage } from './pages/HomePage';
import { M1MapPage } from './pages/M1MapPage';
import { M2ProvincePage } from './pages/M2ProvincePage';
import { M3TreasurePage } from './pages/M3TreasurePage';
import { M4MuseumPage } from './pages/M4MuseumPage';
import { M5NotesPage } from './pages/M5NotesPage';
import {
  buildDataset,
  DatasetFatalError,
  DEFAULT_MUSEUM_ID,
  DEFAULT_YEAR,
  PROVINCE_NAMES,
  YEARS,
  provincialMuseumOf,
} from './data/model';
import type { Dataset } from './data/types';

type PageKey = 'home' | 'm1' | 'm2' | 'm3' | 'm4' | 'm5';

const PAGES: Array<{
  key: PageKey;
  code: string;
  title: string;
  sub: string;
  icon: typeof MapIcon;
}> = [
  { key: 'home', code: '00', title: '总览', sub: '平台入口', icon: HomeIcon },
  { key: 'm1', code: 'M1', title: '全景地图', sub: '空间分布', icon: MapIcon },
  { key: 'm2', code: 'M2', title: '省域对照', sub: '省内份额', icon: DumbbellIcon },
  { key: 'm3', code: 'M3', title: '馆藏质量', sub: '珍贵文物', icon: GridIcon },
  { key: 'm4', code: 'M4', title: '单馆档案', sub: '五年画像', icon: ArchiveIcon },
  { key: 'm5', code: 'M5', title: '数据说明', sub: '口径与来源', icon: NotesIcon },
];

const PAGE_KEYS = new Set<PageKey>(['home', 'm1', 'm2', 'm3', 'm4', 'm5']);

function safeDataset():
  | { dataset: Dataset; error: null }
  | { dataset: null; error: DatasetFatalError } {
  try {
    return { dataset: buildDataset(), error: null };
  } catch (error) {
    if (error instanceof DatasetFatalError) {
      return { dataset: null, error };
    }
    throw error;
  }
}

const datasetState = safeDataset();

function initialState(dataset: Dataset) {
  const params = new URLSearchParams(window.location.search);
  const pageParam = params.get('page') ?? 'home';
  const page = (PAGE_KEYS.has(pageParam as PageKey) ? pageParam : 'home') as PageKey;
  const yearParam = Number(params.get('year'));
  const year = (YEARS as readonly number[]).includes(yearParam)
    ? yearParam
    : DEFAULT_YEAR;
  const provinceParam = params.get('province');
  const province = PROVINCE_NAMES.includes(
    provinceParam as (typeof PROVINCE_NAMES)[number],
  )
    ? provinceParam
    : null;
  const museumParam = params.get('museum');
  let museumId =
    museumParam && dataset.byId.has(museumParam) ? museumParam : DEFAULT_MUSEUM_ID;
  if (province) {
    const museum = dataset.byId.get(museumId);
    if (!museum || museum.province !== province) {
      museumId = provincialMuseumOf(dataset, province)?.id ?? museumId;
    }
  }
  const focus = params.get('focus');
  return { page, year, province, museumId, focus };
}

export default function App() {
  if (!datasetState.dataset) {
    return (
      <DataErrorScreen
        message={datasetState.error.message}
        findings={datasetState.error.findings}
      />
    );
  }
  return <AtlasApp dataset={datasetState.dataset} />;
}

function AtlasApp({ dataset }: { dataset: Dataset }) {
  const boot = useMemo(() => initialState(dataset), [dataset]);
  const [page, setPage] = useState<PageKey>(boot.page);
  const [year, setYear] = useState(boot.year);
  const [province, setProvince] = useState<string | null>(boot.province);
  const [museumId, setMuseumId] = useState(boot.museumId);
  const [focusTarget, setFocusTarget] = useState<{
    id: string;
    nonce: number;
  } | null>(boot.focus ? { id: boot.focus, nonce: 0 } : null);

  const selectedMuseum = dataset.byId.get(museumId) ?? dataset.museums[0];

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('year', String(year));
    if (province) params.set('province', province);
    params.set('museum', museumId);
    if (focusTarget?.id) params.set('focus', focusTarget.id);
    const compareParam = new URLSearchParams(window.location.search).get('compare');
    if (page === 'm4' && compareParam) params.set('compare', compareParam);
    const url = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', url);
  }, [page, year, province, museumId, focusTarget]);

  function navigate(next: PageKey) {
    if (next === 'm5') setFocusTarget(null);
    setPage(next);
    const main = document.querySelector<HTMLElement>('.app-main');
    if (main) main.scrollTop = 0;
  }

  function explain(section: string) {
    setFocusTarget({ id: section, nonce: Date.now() });
    setPage('m5');
  }

  function changeProvince(nextProvince: string | null) {
    setProvince(nextProvince);
    if (nextProvince) {
      const current = dataset.byId.get(museumId);
      if (!current || current.province !== nextProvince) {
        const nextMuseum = provincialMuseumOf(dataset, nextProvince);
        if (nextMuseum) setMuseumId(nextMuseum.id);
      }
    }
  }

  function openMuseum(id: string, options?: { keepPage?: boolean }) {
    const museum = dataset.byId.get(id);
    if (!museum) return;
    setMuseumId(id);
    setProvince(museum.province);
    setPage('m4');
    if (!options?.keepPage) {
      const main = document.querySelector<HTMLElement>('.app-main');
      if (main) main.scrollTop = 0;
    }
  }

  function changeMuseum(id: string) {
    const museum = dataset.byId.get(id);
    if (!museum) return;
    setMuseumId(id);
    setProvince(museum.province);
  }

  function resetFilters() {
    setProvince(null);
    setYear(DEFAULT_YEAR);
  }

  const scopeLabel = province
    ? `${province} · ${dataset.museums.filter((item) => item.province === province).length} 家`
    : '九省全量 · 18 家';

  const selectedNav = PAGES.find((item) => item.key === page)!;

  return (
    <div className={`app-shell${page === 'home' ? ' app-shell--home' : ''}`}>
      <aside className="sidebar" aria-label="平台导航">
        <button
          type="button"
          className="brand"
          onClick={() => navigate('home')}
          aria-label="返回总览首页"
        >
          <span className="brand-seal" aria-hidden="true">
            <MuseumMark size={19} />
          </span>
          <span className="brand-copy">
            <span className="brand-name">黄河馆藏图谱</span>
            <span className="brand-sub">沿黄九省 · 18 家博物馆</span>
          </span>
        </button>

        <nav className="module-nav" aria-label="总览与分析模块">
          <p className="nav-label">总览与分析</p>
          {PAGES.map((item) => {
            const Icon = item.icon;
            const active = item.key === page;
            return (
              <button
                type="button"
                key={item.key}
                className={`nav-item ${active ? 'is-active' : ''}`}
                onClick={() => navigate(item.key)}
                aria-current={active ? 'page' : undefined}
                aria-label={`${item.code} ${item.title} · ${item.sub}`}
                title={`${item.code} ${item.title}`}
              >
                <span className="nav-icon">
                  <Icon size={18} />
                  <small className="nav-mobile-code" aria-hidden="true">
                    {item.code}
                  </small>
                </span>
                <span className="nav-copy">
                  <span className="nav-title">
                    <b>{item.title}</b>
                    <em>{item.code}</em>
                  </span>
                  <small>{item.sub}</small>
                </span>
                <ChevronRight size={14} className="nav-chevron" />
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-note">
            <span className="live-dot" aria-hidden="true" />
            <div>
              <strong>展示型平台</strong>
              <p>只呈现数据，不作因果推断</p>
            </div>
          </div>
          <div className="sidebar-meta">
            <span>2021—2025</span>
            <span>九省 · 18 馆</span>
            <span>v1.0</span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        {page !== 'home' && (
          <header className="topbar">
            <div className="topbar-title">
              <button
                type="button"
                className="crumb-home"
                onClick={() => navigate('home')}
                aria-label="返回总览首页"
              >
                总览
              </button>
              <em>/</em>
              <span>{selectedNav.code}</span>
              <em>/</em>
              <strong>{selectedNav.title}</strong>
            </div>

            <p className="global-scope-note">
              <InfoIcon size={13} />
              口径：客流、全部藏品、珍贵文物逐年（2021—2025）
            </p>

            {page !== 'm5' && (
              <div className="global-filters" aria-label="全局筛选">
                {page !== 'm4' && (
                  <label className="filter-field">
                    <span>省份</span>
                    <select
                      value={province ?? ''}
                      onChange={(event) =>
                        changeProvince(event.target.value || null)
                      }
                      aria-label="选择省份"
                    >
                      <option value="">全部九省</option>
                      {PROVINCE_NAMES.map((name) => (
                        <option value={name} key={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className="reset-button"
                  onClick={resetFilters}
                  disabled={!province && year === DEFAULT_YEAR}
                  aria-label="清除省份和年份筛选"
                >
                  重置
                </button>
                <span className="scope-chip" title="当前筛选范围">
                  {scopeLabel}
                </span>
              </div>
            )}
          </header>
        )}

        <main className={`app-main${page === 'home' ? ' app-main--home' : ''}`}>
          <div key={page} className="page-enter">
            {page === 'home' && (
              <HomePage dataset={dataset} />
            )}
            {page === 'm1' && (
              <M1MapPage
                dataset={dataset}
                year={year}
                province={province}
                onOpenMuseum={openMuseum}
                onExplain={() => explain('annual-traffic')}
                onProvince={changeProvince}
                onYear={setYear}
              />
            )}
            {page === 'm2' && (
              <M2ProvincePage
                dataset={dataset}
                year={year}
                province={province}
                onProvince={changeProvince}
                onOpenMuseum={openMuseum}
                onExplain={() => explain('derived-shares')}
                onYear={setYear}
              />
            )}
            {page === 'm3' && (
              <M3TreasurePage
                dataset={dataset}
                year={year}
                province={province}
                onProvince={changeProvince}
                onOpenMuseum={openMuseum}
                onExplain={() => explain('annual-treasure')}
                onYear={setYear}
              />
            )}
            {page === 'm4' && (
              <M4MuseumPage
                dataset={dataset}
                year={year}
                province={province}
                museumId={selectedMuseum.id}
                onYear={setYear}
                onMuseum={changeMuseum}
                onExplain={() => explain('annual-traffic')}
              />
            )}
            {page === 'm5' && (
              <M5NotesPage
                dataset={dataset}
                focus={focusTarget}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
