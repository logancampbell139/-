import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Dataset, Museum, MuseumYearPoint } from '../data/types';
import {
  MUSEUM_SELECTED_GOLD,
  getMuseumColor,
  getMuseumHoverColor,
  getMuseumInkColor,
  getMuseumOnColor,
  getMuseumSoftColor,
} from '../data/museumColors';
import {
  PROVINCE_NAMES,
  ROLE_META,
  completeSum,
  museumTrend,
  recordFor,
  scopeMuseums,
  topTreasureMuseums,
} from '../data/model';
import { squarify } from '../charts/treemap';
import {
  ChartCaption,
  EmptyState,
  PageHeader,
  Panel,
  YearControl,
} from '../components/PageChrome';
import { ArrowUpRight, MuseumMark } from '../components/Icons';
import { formatChange, formatCount, formatShare } from '../lib/format';

const TREE_WIDTH = 1200;
const TREE_HEIGHT = 710;
const INSET = 3.5;
const GAP_PX = 6.2;
const CARD_WIDTH = 420;
const CARD_HEIGHT = 436;
const CARD_GAP = 14;
const CARD_PAD = 8;

interface TreeTile {
  museum: Museum;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PopoverPos {
  left: number;
  top: number;
  connector: string;
  width: number;
}

interface HoverTip {
  id: string;
  x: number;
  y: number;
}

function niceTrendTop(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return Math.ceil((max * 1.08) / magnitude) * magnitude;
}

function signedCount(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) return '—';
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  return `${sign}${formatCount(Math.abs(diff))}`;
}

function fitCharLines(text: string, fontSize: number, maxWidth: number): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';
  for (const char of chars) {
    const next = current + char;
    if (current && next.length * fontSize > maxWidth) {
      lines.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function TrendPopover({
  museum,
  points,
  year,
  collections,
  rangeTotal,
  position,
  onClose,
  onOpen,
}: {
  museum: Museum;
  points: MuseumYearPoint[];
  year: number;
  collections: number | null;
  rangeTotal: number | null;
  position: PopoverPos;
  onClose: () => void;
  onOpen: () => void;
}) {
  const values = points
    .map((point) => point.treasures)
    .filter((value): value is number => value !== null);
  const dataMax = values.length ? Math.max(...values) : 0;
  const top = niceTrendTop(dataMax);
  const width = 280;
  const height = 154;
  const left = 58;
  const right = 14;
  const topPad = 26;
  const bottomPad = 24;
  const plotW = width - left - right;
  const plotH = height - topPad - bottomPad;
  const xFor = (index: number) => left + (index / Math.max(points.length - 1, 1)) * plotW;
  const yFor = (value: number) => height - bottomPad - (value / top) * plotH;
  const coords = points.map((point, index) => ({
    year: point.year,
    value: point.treasures,
    x: xFor(index),
    y: point.treasures === null ? null : yFor(point.treasures),
  }));
  const segments: string[] = [];
  let current = '';
  for (const coord of coords) {
    if (coord.y === null) {
      if (current) segments.push(current);
      current = '';
      continue;
    }
    current += `${current ? ' L' : 'M'} ${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`;
  }
  if (current) segments.push(current);
  const previousYear = year - 1;
  const currentPoint = points.find((point) => point.year === year);
  const previousPoint = points.find((point) => point.year === previousYear);
  const currentValue = currentPoint?.treasures ?? null;
  const previousValue = previousPoint?.treasures ?? null;
  const currentValid = currentValue !== null && Number.isFinite(currentValue);
  const previousValid = previousValue !== null && Number.isFinite(previousValue);
  const hasComparison = year > 2021 && previousValid && currentValid;
  const diff = hasComparison ? currentValue - previousValue : null;
  const changePercent =
    hasComparison && previousValue !== 0
      ? ((currentValue - previousValue) / previousValue) * 100
      : null;
  const preciousShare =
    currentValid && collections !== null && Number.isFinite(collections) && collections > 0
      ? (currentValue / collections) * 100
      : null;
  const rangeShare =
    currentValid && rangeTotal !== null && Number.isFinite(rangeTotal) && rangeTotal > 0
      ? (currentValue / rangeTotal) * 100
      : null;
  const roleColor = getMuseumColor(museum.id);
  const museumInk = getMuseumInkColor(museum.id);
  const currentCoord = coords.find((coord) => coord.year === year);
  const currentX = currentCoord?.x ?? left;
  const firstCoord = coords.find((coord) => coord.y !== null);
  const lastCoord = [...coords].reverse().find((coord) => coord.y !== null);
  const area =
    firstCoord && lastCoord && firstCoord.y !== null && lastCoord.y !== null
      ? `${segments.join(' ')} L ${lastCoord.x.toFixed(1)} ${height - bottomPad} L ${firstCoord.x.toFixed(1)} ${height - bottomPad} Z`
      : '';

  return (
    <div
      className="tile-popover"
      style={{
        left: `${position.left}px`,
        top: `${position.top}px`,
        width: `${position.width ?? CARD_WIDTH}px`,
        '--museum-color': roleColor,
        '--museum-ink': museumInk,
        '--museum-soft': getMuseumSoftColor(museum.id),
      } as CSSProperties}
      role="dialog"
      aria-label={`${museum.fullName} 五年珍贵文物轨迹`}
      onClick={(event) => event.stopPropagation()}
    >
      <button type="button" className="tile-popover-close" onClick={onClose} aria-label="关闭五年轨迹卡片">
        ×
      </button>
      <header className="tile-popover-head">
        <span className="tile-popover-icon" style={{ color: roleColor, borderColor: roleColor }} aria-hidden="true">
          <MuseumMark size={24} />
        </span>
        <div className="tile-popover-title">
          <p className="tile-popover-province">{museum.province} · {museum.city}</p>
          <h3 style={{ color: museumInk }}>{museum.fullName}</h3>
          <span
            className={`tile-popover-role tile-popover-role--${museum.role}`}
            style={{ background: getMuseumSoftColor(museum.id), color: museumInk }}
          >
            {ROLE_META[museum.role].label}
          </span>
        </div>
      </header>

      <div className="tile-popover-chart">
        <p className="tile-popover-chart-title">2021—2025 年珍贵文物存量趋势</p>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${museum.fullName} 2021—2025 年珍贵文物数量`}>
          <defs>
            <linearGradient id={`popover-area-${museum.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={roleColor} stopOpacity="0.2" />
              <stop offset="1" stopColor={roleColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {[0, top / 2, top].map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width - right} y1={yFor(tick)} y2={yFor(tick)} className="popover-grid" />
              <text x={left - 6} y={yFor(tick) + 3} textAnchor="end" className="popover-axis">{formatCount(tick)}</text>
            </g>
          ))}
          {area && <path d={area} fill={`url(#popover-area-${museum.id})`} />}
          <line x1={currentX} x2={currentX} y1={topPad - 2} y2={height - bottomPad} className="popover-current-line" />
          {segments.map((segment, index) => (
            <path key={index} d={segment} fill="none" stroke={roleColor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {coords.map((coord) => {
            if (coord.value === null || coord.y === null) return null;
            const active = coord.year === year;
            return (
              <g key={coord.year}>
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={active ? 4.6 : 2.8}
                  fill={active ? '#d7a444' : '#fffdf8'}
                  stroke={active ? '#fffdf8' : roleColor}
                  strokeWidth={active ? 1.8 : 1.8}
                />
                <text x={coord.x} y={height - 8} textAnchor="middle" className={`popover-year ${active ? 'is-current' : ''}`}>
                  {coord.year}
                </text>
              </g>
            );
          })}
          <text x={8} y={12} className="popover-unit">件/套</text>
        </svg>
      </div>

      <div className="tile-popover-current" aria-label="当前年份数据">
        <div className="tile-popover-current-head">
          <span>当前年份</span>
          <b>{year} 年</b>
        </div>
        <dl className="tile-popover-current-grid">
          <div>
            <dt>珍贵文物</dt>
            <dd>
              {formatCount(currentValue)}
              <small> 件/套</small>
            </dd>
          </div>
          <div>
            <dt>珍贵占比</dt>
            <dd>{formatShare(preciousShare)}</dd>
          </div>
          <div>
            <dt>占当前范围</dt>
            <dd>{formatShare(rangeShare)}</dd>
          </div>
        </dl>
      </div>

      {hasComparison && (
        <div className="tile-popover-yoy" aria-label="较上年同比信息">
          <div className="tile-popover-yoy-head">
            <span>较上年（{previousYear} 年）</span>
          </div>
          <dl className="tile-popover-stats">
            <div><dt>较上年</dt><dd>{signedCount(diff)} 件/套</dd></div>
            {changePercent !== null && (
              <div><dt>同比变化</dt><dd>{formatChange(changePercent)}</dd></div>
            )}
          </dl>
        </div>
      )}
      <button
        type="button"
        className="tile-popover-link"
        style={{ background: roleColor, color: getMuseumOnColor(museum.id) }}
        onClick={onOpen}
      >
        查看单馆档案
        <ArrowUpRight size={13} />
      </button>
    </div>
  );
}

function Donut({
  provincial,
  special,
  share,
  label,
}: {
  provincial: number;
  special: number;
  share: number | null;
  label: string;
}) {
  const total = provincial + special;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const shareFraction = total > 0 ? provincial / total : 0;
  const gap = total > 0 ? 3 : 0;
  const provincialLength = Math.max(0, shareFraction * circumference - gap);
  const specialLength = Math.max(0, (1 - shareFraction) * circumference - gap);
  return (
    <div className="donut-block">
      <svg viewBox="0 0 150 150" className="donut-svg" role="img" aria-label={`${label}，省级综合馆占 ${formatShare(share, 1)}`}>
        <circle cx="75" cy="75" r={radius} fill="none" stroke="#E9DFC9" strokeWidth="17" />
        {shareFraction > 0 && (
          <circle cx="75" cy="75" r={radius} fill="none" stroke="#2F6F66" strokeWidth="17" strokeDasharray={`${provincialLength} ${circumference}`} strokeDashoffset="0" transform="rotate(-90 75 75)" />
        )}
        {shareFraction < 1 && (
          <circle cx="75" cy="75" r={radius} fill="none" stroke="#C8734A" strokeWidth="17" strokeDasharray={`${specialLength} ${circumference}`} strokeDashoffset={-(provincialLength + gap)} transform="rotate(-90 75 75)" />
        )}
        <text x="75" y="72" textAnchor="middle" className="donut-value">{formatShare(share, 1)}</text>
        <text x="75" y="91" textAnchor="middle" className="donut-unit">省级综合馆</text>
      </svg>
      <div className="donut-legend">
        <div><span><i className="role-swatch" style={{ background: '#2F6F66' }} />省博合计</span><b>{formatCount(provincial)}</b></div>
        <div><span><i className="role-swatch" style={{ background: '#C8734A' }} />特色馆合计</span><b>{formatCount(special)}</b></div>
        <div className="donut-total"><span>当前范围合计</span><b>{formatCount(total)}</b></div>
      </div>
    </div>
  );
}

function ProvinceTreasureBars({
  dataset,
  year,
  province,
  onProvince,
}: {
  dataset: Dataset;
  year: number;
  province: string | null;
  onProvince: (province: string | null) => void;
}) {
  const rows = PROVINCE_NAMES.map((name) => {
    const museums = dataset.museums.filter((museum) => museum.province === name);
    const value = completeSum(
      museums.map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null),
    );
    return {
      province: name,
      short: name.replace(/(省|回族自治区|壮族自治区|维吾尔自治区|自治区)$/u, ''),
      value,
    };
  });
  const max = Math.max(1, ...rows.map((row) => row.value ?? 0));
  return (
    <div className="province-bars" role="img" aria-label={`${year} 年九省珍贵文物数量柱状图`}>
      {rows.map((row) => {
        const height = row.value === null ? 0 : Math.max(3, (row.value / max) * 100);
        const active = province === row.province;
        return (
          <button
            type="button"
            key={row.province}
            className={`province-bar-item ${active ? 'is-active' : ''}`}
            onClick={() => onProvince(active ? null : row.province)}
            aria-label={`${row.province} ${year} 年珍贵文物 ${formatCount(row.value)} 件/套`}
            aria-pressed={active}
          >
            <span className="province-bar-value">{formatCount(row.value)}</span>
            <span className="province-bar-track"><i style={{ height: `${height}%` }} /></span>
            <span className="province-bar-name">{row.short}</span>
          </button>
        );
      })}
    </div>
  );
}

export function M3TreasurePage({
  dataset,
  year,
  province,
  onProvince,
  onOpenMuseum,
  onExplain,
  onYear,
}: {
  dataset: Dataset;
  year: number;
  province: string | null;
  onProvince: (province: string | null) => void;
  onOpenMuseum: (id: string) => void;
  onExplain: () => void;
  onYear: (year: number) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [popoverPos, setPopoverPos] = useState<PopoverPos | null>(null);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);
  const [treeHeight, setTreeHeight] = useState(TREE_HEIGHT);
  const [treeInset, setTreeInset] = useState(INSET);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSelectedId((current) => {
      if (!current) return current;
      const museum = dataset.byId.get(current);
      if (!museum) return null;
      return !province || museum.province === province ? current : null;
    });
  }, [province, dataset]);

  const scopedMuseums = useMemo(() => scopeMuseums(dataset, province), [dataset, province]);

  const totals = useMemo(() => {
    const treasures = scopedMuseums.map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null);
    const collections = scopedMuseums.map((museum) => recordFor(dataset, museum.id, year)?.collections ?? null);
    const totalTreasure = completeSum(treasures);
    const totalCollection = completeSum(collections);
    const provincialTotal =
      completeSum(
        scopedMuseums
          .filter((museum) => museum.role === 'provincial')
          .map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null),
      ) ?? 0;
    const specialTotal =
      completeSum(
        scopedMuseums
          .filter((museum) => museum.role === 'special')
          .map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null),
      ) ?? 0;
    return {
      treasure: totalTreasure,
      collection: totalCollection,
      provincialTotal,
      specialTotal,
      treasureShare:
        totalCollection !== null && totalCollection > 0 && totalTreasure !== null
          ? (totalTreasure / totalCollection) * 100
          : null,
      provincialShare:
        totalTreasure !== null && totalTreasure > 0 ? (provincialTotal / totalTreasure) * 100 : null,
    };
  }, [dataset, year, scopedMuseums]);

  const tiles = useMemo<TreeTile[]>(() => {
    const keyword = search.trim().toLowerCase();
    const valid = dataset.museums
      .map((museum) => ({ museum, value: recordFor(dataset, museum.id, year)?.treasures ?? null }))
      .filter(
        (item): item is { museum: Museum; value: number } =>
          item.value !== null && item.value > 0,
      )
      .filter((item) => {
        if (!keyword) return true;
        return (
          item.museum.fullName.toLowerCase().includes(keyword) ||
          item.museum.shortName.toLowerCase().includes(keyword) ||
          item.museum.province.toLowerCase().includes(keyword)
        );
      });
    const laidOut = squarify(
      valid.map((item) => ({ id: item.museum.id, weight: Math.sqrt(item.value) })),
      TREE_WIDTH,
      treeHeight,
    );
    return laidOut
      .map((rect) => {
        const match = valid.find((item) => item.museum.id === rect.datum.id);
        if (!match) return null;
        return {
          museum: match.museum,
          value: match.value,
          x: rect.x + treeInset,
          y: rect.y + treeInset,
          width: Math.max(0, rect.width - treeInset * 2),
          height: Math.max(0, rect.height - treeInset * 2),
        };
      })
      .filter((tile): tile is TreeTile => Boolean(tile));
  }, [dataset, search, year, treeHeight, treeInset]);

  const hasTiles = tiles.length > 0;

  // Match the treemap layout aspect ratio to the rendered SVG box so the
  // drawing fills its card exactly at any responsive width / height.
  useEffect(() => {
    if (!hasTiles) return;
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const next = Math.round(
        Math.min(1100, Math.max(360, TREE_WIDTH * (rect.height / rect.width))),
      );
      setTreeHeight((previous) => (Math.abs(previous - next) <= 1 ? previous : next));
      const scale = rect.width / TREE_WIDTH;
      const nextInset = Math.round(
        Math.min(14, Math.max(2, (GAP_PX / 2) / Math.max(scale, 0.001))) * 100,
      ) / 100;
      setTreeInset((previous) => (Math.abs(previous - nextInset) < 0.02 ? previous : nextInset));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [hasTiles]);

  const topFive = useMemo(() => topTreasureMuseums(dataset, year, province, 5), [dataset, year, province]);
  const selectedMuseum = selectedId ? dataset.byId.get(selectedId) : null;
  const selectedTrendPoints = selectedMuseum ? museumTrend(dataset, selectedMuseum.id) : [];
  const selectedInScope = !province || selectedMuseum?.province === province;
  const selectedCurrentRecord = selectedMuseum
    ? recordFor(dataset, selectedMuseum.id, year)
    : null;
  const scopeName = province ?? '九省全量';
  function screenRectForTile(tile: TreeTile) {
    const svg = svgRef.current;
    const wrap = wrapRef.current;
    if (!svg || !wrap) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p1 = svg.createSVGPoint();
    p1.x = tile.x;
    p1.y = tile.y;
    const q1 = p1.matrixTransform(ctm);
    const p2 = svg.createSVGPoint();
    p2.x = tile.x + tile.width;
    p2.y = tile.y + tile.height;
    const q2 = p2.matrixTransform(ctm);
    const wrapRect = wrap.getBoundingClientRect();
    return {
      left: Math.min(q1.x, q2.x) - wrapRect.left,
      top: Math.min(q1.y, q2.y) - wrapRect.top,
      right: Math.max(q1.x, q2.x) - wrapRect.left,
      bottom: Math.max(q1.y, q2.y) - wrapRect.top,
      width: Math.abs(q2.x - q1.x),
      height: Math.abs(q2.y - q1.y),
      wrapW: wrapRect.width,
      wrapH: wrapRect.height,
    };
  }

  function computePopoverPos(tile: TreeTile): PopoverPos | null {
    const rect = screenRectForTile(tile);
    if (!rect) return null;
    const viewportW = typeof window === 'undefined' ? 1600 : window.innerWidth;
    const isSmall = viewportW <= 700;
    const cardW = isSmall
      ? Math.min(CARD_WIDTH, viewportW - 24)
      : Math.min(CARD_WIDTH, Math.max(320, Math.round(rect.wrapW * 0.5)));
    const spaceRight = rect.wrapW - rect.right - CARD_GAP;
    const spaceLeft = rect.left - CARD_GAP;
    const tileCenterY = rect.top + rect.height / 2;

    if (spaceRight >= cardW || spaceLeft >= cardW) {
      const side: 'left' | 'right' = spaceRight >= cardW ? 'right' : 'left';
      let left = side === 'right' ? rect.right + CARD_GAP : rect.left - CARD_GAP - cardW;
      left = Math.max(CARD_PAD, Math.min(left, rect.wrapW - cardW - CARD_PAD));
      const top = Math.max(
        CARD_PAD,
        Math.min(tileCenterY - CARD_HEIGHT / 2, rect.wrapH - CARD_HEIGHT - CARD_PAD),
      );
      const cardEdgeX = side === 'right' ? left : left + cardW;
      const tileEdgeX = side === 'right' ? rect.right : rect.left;
      const targetY = Math.max(top + 24, Math.min(tileCenterY, top + CARD_HEIGHT - 24));
      const elbowX = side === 'right'
        ? Math.min(cardEdgeX - 6, tileEdgeX + 18)
        : Math.max(cardEdgeX + 6, tileEdgeX - 18);
      const connector = `${tileEdgeX.toFixed(1)},${tileCenterY.toFixed(1)} ${elbowX.toFixed(1)},${tileCenterY.toFixed(1)} ${elbowX.toFixed(1)},${targetY.toFixed(1)} ${cardEdgeX.toFixed(1)},${targetY.toFixed(1)}`;
      return { left, top, connector, width: cardW };
    }

    const centeredLeft = Math.max(
      CARD_PAD,
      Math.min(rect.left + rect.width / 2 - cardW / 2, rect.wrapW - cardW - CARD_PAD),
    );
    const spaceBelow = rect.wrapH - rect.bottom - CARD_GAP;
    const placeBelow = spaceBelow >= CARD_HEIGHT || spaceBelow >= rect.top - CARD_GAP;
    const top = placeBelow
      ? Math.max(CARD_PAD, Math.min(rect.wrapH - CARD_HEIGHT - CARD_PAD, rect.bottom + CARD_GAP))
      : Math.max(CARD_PAD, rect.top - CARD_GAP - CARD_HEIGHT);
    const tileCenterX = rect.left + rect.width / 2;
    const tileEdgeY = placeBelow ? rect.bottom : rect.top;
    const cardEdgeY = placeBelow ? top : top + CARD_HEIGHT;
    const connector = `${tileCenterX.toFixed(1)},${tileEdgeY.toFixed(1)} ${tileCenterX.toFixed(1)},${cardEdgeY.toFixed(1)}`;
    return { left: centeredLeft, top, connector, width: cardW };
  }

  function selectTile(tile: TreeTile) {
    if (selectedId === tile.museum.id) {
      setSelectedId(null);
      setPopoverPos(null);
      return;
    }
    if (province && province !== tile.museum.province) onProvince(tile.museum.province);
    setSelectedId(tile.museum.id);
    setHoverTip(null);
    const pos = computePopoverPos(tile);
    if (pos) setPopoverPos(pos);
  }

  function selectFromList(museumId: string) {
    if (selectedId === museumId) {
      setSelectedId(null);
      setPopoverPos(null);
      return;
    }
    let tile = tiles.find((item) => item.museum.id === museumId);
    if (!tile && search.trim()) {
      setSearch('');
      tile = undefined;
    }
    setSelectedId(museumId);
    if (tile) {
      const pos = computePopoverPos(tile);
      if (pos) setPopoverPos(pos);
    }
  }

  useEffect(() => {
    if (!selectedId) {
      setPopoverPos(null);
      return;
    }
    const tile = tiles.find((item) => item.museum.id === selectedId);
    if (!tile) {
      setSelectedId(null);
      setPopoverPos(null);
      return;
    }
    const update = () => {
      const pos = computePopoverPos(tile);
      if (pos) setPopoverPos(pos);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedId(null);
        setPopoverPos(null);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (wrapRef.current && !wrapRef.current.contains(target)) {
        setSelectedId(null);
        setPopoverPos(null);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [selectedId]);

  function showHoverTip(tile: TreeTile) {
    if (selectedId) return;
    const rect = screenRectForTile(tile);
    if (!rect) return;
    setHoverTip({
      id: tile.museum.id,
      x: Math.max(72, Math.min(rect.left + rect.width / 2, rect.wrapW - 72)),
      y: Math.max(6, rect.top - 5),
    });
  }

  const hoverTipMuseum = hoverTip ? dataset.byId.get(hoverTip.id) : null;

  return (
    <div className="page page--m3">
      <PageHeader code="M3" english="珍贵文物" title="馆藏质量" onExplain={onExplain} />

      <div className="m3-layout">
        <div className="m3-main">
          <Panel className="treemap-panel" ariaLabel="18 家博物馆珍贵文物矩形树图">
            <div className="treemap-head">
              <div>
                <p className="panel-eyebrow">TREEMAP / SQRT AREA</p>
                <h2 className="chart-title">18 家馆的珍贵文物存量</h2>
              </div>
              <div className="treemap-tools">
                <YearControl value={year} onChange={onYear} />
              </div>
            </div>

            {tiles.length ? (
              <div className="treemap-wrap" ref={wrapRef}>
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${TREE_WIDTH} ${treeHeight}`}
                  className="treemap-svg"
                  role="group"
                  aria-label={`${year} 年珍贵文物矩形树图，面积按数量平方根压缩；点按色块查看五年轨迹，双击进入档案`}
                  onClick={() => {
                    setSelectedId(null);
                    setPopoverPos(null);
                  }}
                >
                  <defs>
                    <pattern id="tile-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
                      <line x1="0" y1="0" x2="0" y2="8" stroke="#FFF8EA" strokeWidth="1.2" opacity="0.3" />
                    </pattern>
                    <pattern id="tile-grain" width="22" height="22" patternUnits="userSpaceOnUse">
                      <circle cx="4" cy="7" r="1" fill="#FFFDF6" opacity="0.16" />
                      <circle cx="15" cy="4" r="0.7" fill="#1B3A33" opacity="0.1" />
                      <circle cx="18" cy="15" r="1.1" fill="#FFFDF6" opacity="0.11" />
                      <circle cx="8" cy="18" r="0.8" fill="#1B3A33" opacity="0.08" />
                      <path d="M1 13c4-2 7 1 10-1s6-1 9 0" fill="none" stroke="#FFFDF6" strokeWidth="0.6" opacity="0.12" />
                    </pattern>
                    {tiles.map((tile) => (
                      <clipPath id={`clip-${tile.museum.id}`} key={tile.museum.id}>
                        <rect x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx="8" />
                      </clipPath>
                    ))}
                  </defs>

                  {tiles.map((tile) => {
                    const active = selectedId === tile.museum.id;
                    const hovered = hoveredId === tile.museum.id;
                    const dimmed = Boolean(province && tile.museum.province !== province);
                    const fill = getMuseumColor(tile.museum.id);
                    const hoverFill = getMuseumHoverColor(tile.museum.id);
                    const tileTextColor = getMuseumOnColor(tile.museum.id);
                    const large = tile.width > 175 && tile.height > 125;
                    const medium = tile.width > 108 && tile.height > 78;
                    const cx = tile.x + tile.width / 2;
                    const cy = tile.y + tile.height / 2;
                    const nameSize = large ? 26 : medium ? 19.5 : 15;
                    const valueSize = large ? 20 : medium ? 16 : 14.5;
                    const valueText = formatCount(tile.value);
                    const roleLabel = ROLE_META[tile.museum.role].short;
                    const roleSize = large ? 14 : 12.5;
                    const unitSize = Math.max(8, valueSize * 0.58);
                    const originalNameFits =
                      tile.width > tile.museum.shortName.length * nameSize * 1.02 + 10 &&
                      tile.height > nameSize + 12;
                    const originalValueFits =
                      tile.width > valueText.length * valueSize * 0.62 + valueSize * 1.7 + 12 &&
                      tile.height > (originalNameFits ? nameSize + valueSize + 12 : valueSize + 12);
                    const originalRoleFits =
                      originalNameFits &&
                      originalValueFits &&
                      tile.width > roleLabel.length * roleSize * 1.05 + 12 &&
                      tile.height > nameSize + valueSize + roleSize + 18;
                    // Compact fallback for narrow bottom-row tiles: keep the
                    // same font sizes and centered stack; allow the value unit
                    // and (only when needed) the short name / role to wrap to
                    // at most two lines so all three labels stay visible.
                    const safeWidth = Math.max(1, tile.width - 2);
                    const nameLines = fitCharLines(tile.museum.shortName, nameSize, safeWidth);
                    const roleLines = fitCharLines(roleLabel, roleSize, safeWidth);
                    const digitWidth = valueText.length * valueSize * 0.6;
                    const unitWidth = 3 * unitSize;
                    const compactSingleWidth = digitWidth + valueSize * 0.35 + unitWidth;
                    const compactStackWidth = Math.max(digitWidth, unitWidth);
                    const compactSingleFits = tile.width >= compactSingleWidth + 4;
                    const compactValueWidthFits =
                      compactSingleFits || tile.width >= compactStackWidth + 2;
                    const nameLineH = nameSize * 1.1;
                    const valueLineH = valueSize * 1.1;
                    const unitLineH = unitSize * 1.16;
                    const roleLineH = roleSize * 1.1;
                    const compactBlockH =
                      nameLines.length * nameLineH + 1 +
                      valueLineH + (compactSingleFits ? 0 : 1 + unitLineH) + 1 +
                      roleLines.length * roleLineH;
                    const compactFits =
                      nameLines.length <= 2 &&
                      roleLines.length <= 2 &&
                      compactValueWidthFits &&
                      compactBlockH <= tile.height - 4 &&
                      tile.width >= Math.min(nameSize, roleSize) + 2;
                    const needsCompact = !originalValueFits || !originalNameFits;
                    const useCompact = needsCompact && compactFits;
                    const showName = useCompact || originalNameFits;
                    const showValue = useCompact || originalValueFits;
                    const showRole = useCompact || originalRoleFits;
                    const stackedValue = useCompact && !compactSingleFits;
                    let nameY = showName
                      ? cy - (showValue ? (showRole ? 24 : 10) : 0)
                      : cy;
                    let valueY = showName
                      ? nameY + (large ? 32 : medium ? 26 : 21)
                      : cy + valueSize * 0.35;
                    let unitY = valueY;
                    let roleY = valueY + (large ? 22 : medium ? 20 : 18);
                    let nameYs: number[] = [nameY];
                    let roleYs: number[] = [roleY];
                    if (useCompact) {
                      let cursor = cy - compactBlockH / 2;
                      nameYs = nameLines.map((_, index) => cursor + nameSize * 0.8 + index * nameLineH);
                      cursor += nameLines.length * nameLineH + 1;
                      valueY = cursor + valueSize * 0.8;
                      cursor += valueLineH;
                      if (stackedValue) {
                        cursor += 1;
                        unitY = cursor + unitSize * 0.8;
                        cursor += unitLineH;
                      }
                      cursor += 1;
                      roleYs = roleLines.map((_, index) => cursor + roleSize * 0.8 + index * roleLineH);
                    }
                    return (
                      <g
                        key={tile.museum.id}
                        className={`treemap-tile ${active ? 'is-active' : ''} ${hovered ? 'is-hovered' : ''} ${dimmed ? 'is-dimmed' : ''}`.trim()}
                        role="button"
                        tabIndex={0}
                        aria-pressed={active}
                        aria-label={`${tile.museum.fullName}，${year} 年珍贵文物 ${formatCount(tile.value)} 件/套，${ROLE_META[tile.museum.role].label}。点击查看五年轨迹，双击进入档案。`}
                        onMouseEnter={() => {
                          setHoveredId(tile.museum.id);
                          showHoverTip(tile);
                        }}
                        onMouseLeave={() => {
                          setHoveredId(null);
                          setHoverTip((current) => (current?.id === tile.museum.id ? null : current));
                        }}
                        onFocus={() => setHoveredId(tile.museum.id)}
                        onBlur={() => setHoveredId(null)}
                        onClick={(event) => {
                          event.stopPropagation();
                          selectTile(tile);
                        }}
                        onDoubleClick={(event) => {
                          event.stopPropagation();
                          onOpenMuseum(tile.museum.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            selectTile(tile);
                          }
                        }}
                      >
                        <rect
                          x={tile.x}
                          y={tile.y}
                          width={tile.width}
                          height={tile.height}
                          rx="8"
                          fill={hovered ? hoverFill : fill}
                          className="tile-fill"
                        />
                        <rect x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx="8" fill="url(#tile-grain)" pointerEvents="none" />
                        {tile.museum.role === 'special' && (
                          <rect x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx="8" fill="url(#tile-hatch)" pointerEvents="none" />
                        )}
                        <rect
                          x={tile.x + 0.9}
                          y={tile.y + 0.9}
                          width={Math.max(0, tile.width - 1.8)}
                          height={Math.max(0, tile.height - 1.8)}
                          rx="7.2"
                          fill="none"
                          stroke={active ? MUSEUM_SELECTED_GOLD : hovered ? '#FFF8EA' : 'rgba(255,250,238,.34)'}
                          strokeWidth={active ? 3 : hovered ? 1.8 : 1}
                          pointerEvents="none"
                        />
                        <g clipPath={`url(#clip-${tile.museum.id})`} pointerEvents="none">
                          {showName && (useCompact ? nameLines : [tile.museum.shortName]).map((line, index) => (
                            <text
                              key={`name-line-${index}`}
                              x={cx}
                              y={nameYs[index] ?? nameY}
                              textAnchor="middle"
                              fill={tileTextColor}
                              fontSize={nameSize}
                              className="tile-name"
                            >
                              {line}
                            </text>
                          ))}
                          {showValue && stackedValue && (
                            <>
                              <text x={cx} y={valueY} textAnchor="middle" fill={tileTextColor} fontSize={valueSize} className="tile-value">
                                {valueText}
                              </text>
                              <text x={cx} y={unitY} textAnchor="middle" fill={tileTextColor} fontSize={unitSize} className="tile-unit">
                                件/套
                              </text>
                            </>
                          )}
                          {showValue && !stackedValue && (
                            <text x={cx} y={valueY} textAnchor="middle" fill={tileTextColor} fontSize={valueSize} className="tile-value">
                              {valueText}
                              <tspan fontSize={unitSize} className="tile-unit"> 件/套</tspan>
                            </text>
                          )}
                          {showRole && (useCompact ? roleLines : [roleLabel]).map((line, index) => (
                            <text
                              key={`role-line-${index}`}
                              x={cx}
                              y={roleYs[index] ?? roleY}
                              textAnchor="middle"
                              fill={tileTextColor}
                              fontSize={roleSize}
                              className="tile-role"
                              opacity="0.86"
                            >
                              {line}
                            </text>
                          ))}
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {hoverTipMuseum && hoverTip && (
                  <div className="tile-hover-tip" style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}>
                    <i
                      className="tile-hover-pin"
                      style={{ background: getMuseumColor(hoverTipMuseum.id) }}
                      aria-hidden="true"
                    />
                    <div>
                      <strong style={{ color: getMuseumInkColor(hoverTipMuseum.id) }}>{hoverTipMuseum.shortName}</strong>
                      <span>{formatCount(recordFor(dataset, hoverTipMuseum.id, year)?.treasures)} 件/套</span>
                    </div>
                  </div>
                )}

                {selectedMuseum && selectedInScope && popoverPos && (
                  <>
                    <svg className="tile-popover-connector" aria-hidden="true">
                      <polyline points={popoverPos.connector} />
                    </svg>
                    <TrendPopover
                      museum={selectedMuseum}
                      points={selectedTrendPoints}
                      year={year}
                      collections={selectedCurrentRecord?.collections ?? null}
                      rangeTotal={totals.treasure}
                      position={popoverPos}
                      onClose={() => {
                        setSelectedId(null);
                        setPopoverPos(null);
                      }}
                      onOpen={() => onOpenMuseum(selectedMuseum.id)}
                    />
                  </>
                )}
              </div>
            ) : (
              <EmptyState title="没有匹配的博物馆" detail="请调整搜索关键词、年份或省份。" />
            )}

            <ChartCaption
              scope={`珍贵文物 = 一、二、三级文物合计（源字段“珍贵文物(件/套)”）；较上年 =（当年 − 上一年）÷ 上一年 × 100%，仅作数值比较；上一年缺失或为 0 时不显示变化幅度。${province ? `当前聚焦 ${province}，其余色块淡化。` : ''}`}
              action={<button type="button" className="text-link" onClick={onExplain}>查看口径 <ArrowUpRight size={13} /></button>}
            />
          </Panel>
        </div>

        <aside className="m3-aside">
          <Panel
            className="composition-panel"
            title="构成与前列"
            eyebrow="COMPOSITION"
            actions={<span className="panel-mini-count">{year} 年</span>}
          >
            <Donut
              provincial={totals.provincialTotal}
              special={totals.specialTotal}
              share={totals.provincialShare}
              label={`${scopeName}${year} 年珍贵文物构成`}
            />
            <p className="mini-caption composition-caption">
              <span>图注</span> 环形面积 = 当前范围珍贵文物构成。<span> 口径</span> 仅省博 / 特色馆两组，随省份与年份计算；数值见右列。
            </p>
          </Panel>

          <Panel
            className="ranking-panel"
            title="珍贵文物数前五位"
            eyebrow="TOP 5 BY TREASURES"
            actions={<span className="panel-mini-count">件/套</span>}
          >
            <div className="top-list">
              <div className="top-list-head">
                <span>排名</span>
                <span>馆别</span>
                <span>件/套</span>
              </div>
              {topFive.map((museum, index) => {
                const record = recordFor(dataset, museum.id, year);
                const rangeTotal = totals.treasure;
                const width = record?.treasures && rangeTotal ? Math.max(4, (record.treasures / rangeTotal) * 100) : 0;
                return (
                  <button
                    type="button"
                    key={museum.id}
                    className={`top-row ${selectedId === museum.id ? 'is-active' : ''}`}
                    style={{
                      '--museum-color': getMuseumColor(museum.id),
                      '--museum-ink': getMuseumInkColor(museum.id),
                    } as CSSProperties}
                    onClick={() => selectFromList(museum.id)}
                    onDoubleClick={() => onOpenMuseum(museum.id)}
                    aria-label={`${museum.fullName} 珍贵文物 ${formatCount(record?.treasures)}，点击查看五年轨迹`}
                  >
                    <span className="top-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="top-name">
                      <b>{museum.shortName}</b>
                      <i
                        className={`top-bar ${museum.role === 'provincial' ? 'top-bar--provincial' : 'top-bar--special'}`}
                        style={{
                          width: `${width}%`,
                          background: getMuseumColor(museum.id),
                        }}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="top-value">{formatCount(record?.treasures)}</span>
                  </button>
                );
              })}
              {topFive.length === 0 && <EmptyState />}
              {topFive.length > 0 &&
                Array.from({ length: Math.max(0, 5 - topFive.length) }).map((_, index) => (
                  <div
                    className="top-row top-row--empty"
                    key={`top-empty-${index}`}
                    aria-hidden="true"
                  >
                    <span className="top-index" />
                    <span className="top-name" />
                    <span className="top-value" />
                  </div>
                ))}
            </div>
          </Panel>

        </aside>

          <div className="m3-bottom-row">
            <Panel className="m3-province-panel" title="九省珍贵文物数量" eyebrow="PROVINCES">
              <ProvinceTreasureBars dataset={dataset} year={year} province={province} onProvince={onProvince} />
            </Panel>
          </div>
      </div>
    </div>
  );
}
