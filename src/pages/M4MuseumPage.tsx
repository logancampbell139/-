import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Dataset, MetricKey, MuseumYearPoint } from '../data/types';
import {
  getMuseumColor,
  getMuseumInkColor,
  getMuseumSoftColor,
} from '../data/museumColors';
import {
  METRICS,
  ROLE_META,
  museumTrend,
  rankMuseum,
  recordFor,
  yoyPercent,
} from '../data/model';
import {
  ChartCaption,
  EmptyState,
  PageHeader,
  Panel,
  SegmentedControl,
  YearControl,
} from '../components/PageChrome';
import {
  ArrowUpRight,
  ChevronRight,
  LinkIcon,
  MuseumMark,
} from '../components/Icons';
import {
  formatCount,
  formatNumber,
  formatShare,
  formatSignedPercent,
} from '../lib/format';

function readCompareParam(dataset: Dataset, museumId: string): string {
  if (typeof window === 'undefined') return '';
  const candidate = new URLSearchParams(window.location.search).get('compare') ?? '';
  return candidate && dataset.byId.has(candidate) && candidate !== museumId ? candidate : '';
}

function signedDiff(diff: number | null, digits: number, unit: string): string {
  if (diff === null || !Number.isFinite(diff)) return '—';
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(diff), digits)} ${unit}`;
}

const COMPARE_MAIN_ROLE = '#2F6F66';
const COMPARE_COMPARE_ROLE = '#C8734A';

const YEAR_START = 2021;
const YEAR_END = 2025;
const YEAR_SPAN = YEAR_END - YEAR_START;
const PLOT_LEFT = 50;
const PLOT_RIGHT = 16;
const THUMB_RADIUS = 8;
const TREND_RATIOS = {
  trafficTitle: 18 / 286,
  trafficTop: 34 / 286,
  trafficBottom: 118 / 286,
  collectionTitle: 148 / 286,
  collectionTop: 164 / 286,
  collectionBottom: 246 / 286,
  yearLabel: 270 / 286,
};

function compact(value: number): string {
  if (Math.abs(value) >= 10000) {
    const unit = value / 10000;
    return `${formatNumber(unit, unit >= 100 ? 0 : 1)}万`;
  }
  return formatCount(value);
}

function niceTop(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const target = max * 1.08;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const normalized = target / magnitude;
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
    (candidate) => normalized <= candidate,
  );
  return (step ?? 10) * magnitude;
}

function lineSegments(
  points: Array<{ x: number; y: number | null }>,
): string[] {
  const segments: string[] = [];
  let current = '';
  for (const point of points) {
    if (point.y === null) {
      if (current) segments.push(current);
      current = '';
      continue;
    }
    current += `${current ? ' L' : 'M'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  }
  if (current) segments.push(current);
  return segments;
}

function yearLabel(year: number): string {
  return String(year);
}

export function M4MuseumPage({
  dataset,
  year,
  province,
  museumId,
  onYear,
  onMuseum,
  onExplain,
}: {
  dataset: Dataset;
  year: number;
  province: string | null;
  museumId: string;
  onYear: (year: number) => void;
  onMuseum: (id: string) => void;
  onExplain: () => void;
}) {
  const [rankMetric, setRankMetric] = useState<MetricKey>('traffic');
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [compareId, setCompareId] = useState(() => readCompareParam(dataset, museumId));
  const [previewYear, setPreviewYear] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(() => Boolean(readCompareParam(dataset, museumId)));
  const [compareAnchorPoint, setCompareAnchorPoint] = useState<{
    x: number;
    y: number;
    panel: 'traffic' | 'collections';
    dx: number;
    dy: number;
  } | null>(null);
  const [compareRefreshTick, setCompareRefreshTick] = useState(0);
  const [comparePopoverPos, setComparePopoverPos] = useState({ left: 0, top: 0 });
  const [comparePopoverPlacement, setComparePopoverPlacement] = useState('right');
  const [chartSize, setChartSize] = useState({ width: 750, height: 204 });
  const scrubbingRef = useRef(false);
  const pointerPriorRef = useRef<{
    x: number;
    y: number;
    year: number;
    compareOpen: boolean;
    anchorPanel: 'traffic' | 'collections' | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const compareAnchorRef = useRef<HTMLDivElement | null>(null);
  const comparePopoverRef = useRef<HTMLDivElement | null>(null);
  const previousMuseumIdRef = useRef(museumId);

  const museum = dataset.byId.get(museumId) ?? dataset.museums[0];
  const current = recordFor(dataset, museum.id, year);
  const trend = useMemo(() => museumTrend(dataset, museum.id), [dataset, museum.id]);
  const compareMuseum = compareId ? dataset.byId.get(compareId) ?? null : null;
  const mainColor = getMuseumColor(museum.id);
  const mainInk = getMuseumInkColor(museum.id);
  const mainSoft = getMuseumSoftColor(museum.id);
  const compareColor = compareMuseum ? getMuseumColor(compareMuseum.id) : mainColor;
  const compareTrend = useMemo(
    () => (compareMuseum ? museumTrend(dataset, compareMuseum.id) : []),
    [dataset, compareMuseum],
  );
  const compareChart = Boolean(compareMuseum && compareTrend.length);
  const chartMainColor = compareChart ? COMPARE_MAIN_ROLE : mainColor;
  const chartCompareColor = compareChart ? COMPARE_COMPARE_ROLE : compareColor;
  const activeYear = previewYear !== null ? previewYear : year;
  const activeMainRecord = recordFor(dataset, museum.id, activeYear);
  const activeCompareRecord = compareChart && compareMuseum
    ? recordFor(dataset, compareMuseum.id, activeYear)
    : null;

  useEffect(() => {
    if (compareId && compareId === museum.id) {
      setCompareId('');
      setCompareOpen(false);
    }
  }, [compareId, museum.id]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (compareId) url.searchParams.set('compare', compareId);
    else url.searchParams.delete('compare');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }, [compareId]);

  useEffect(() => {
    if (!compareChart) setCompareOpen(false);
  }, [compareChart]);

  useEffect(() => {
    if (previousMuseumIdRef.current === museum.id) return;
    previousMuseumIdRef.current = museum.id;
    setCompareAnchorPoint(null);
    if (compareId && compareId !== museum.id) setCompareOpen(true);
  }, [museum.id, compareId]);

  useEffect(() => {
    const wrap = chartWrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width <= 0 || height <= 0) return;
      setChartSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (!compareOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (comparePopoverRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('.year-scrubber')) return;
      if (target instanceof Element && target.closest('.single-line-chart')) return;
      setCompareOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCompareOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [compareOpen]);

  useEffect(() => {
    if (!compareOpen || !compareChart) return;
    const updatePosition = () => {
      const popover = comparePopoverRef.current;
      if (!popover) return;
      const width = popover.offsetWidth;
      const height = popover.offsetHeight;
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const margin = 10;
      const gap = 10;
      const clamp = (value: number, min: number, max: number) =>
        Math.min(Math.max(value, min), Math.max(min, max));
      let left = margin;
      let top = margin;
      let placement = 'right';

      if (viewportW <= 700) {
        left = Math.max(margin, (viewportW - width) / 2);
        top = Math.max(margin, viewportH - height - 14);
        placement = 'center';
      } else if (compareAnchorPoint) {
        const pointX = compareAnchorPoint.x;
        const pointY = compareAnchorPoint.y;
        const asideRect = document.querySelector('.m4-right')?.getBoundingClientRect();
        const sliderRect = document.querySelector('.year-scrubber')?.getBoundingClientRect();
        const svgRect = document.querySelector<SVGSVGElement>('.single-line-chart')?.getBoundingClientRect();
        const maxRight = asideRect && asideRect.left > pointX
          ? asideRect.left - gap
          : viewportW - margin;
        const boundRight = Math.min(viewportW - margin, maxRight);
        // Keep the popover off the y-axis tick labels and above the x-axis
        // year labels when possible; flip placement if a side does not fit.
        const minLeft = Math.max(margin, svgRect ? svgRect.left + PLOT_LEFT + 2 : margin);
        const yearAxisTop = svgRect ? svgRect.top + yearLabelY - 16 : viewportH - margin;
        const maxBottom = sliderRect
          ? Math.min(viewportH - margin, sliderRect.top - 8, yearAxisTop - 4)
          : Math.min(viewportH - margin, yearAxisTop - 4);
        const boundBottom = Math.max(margin + 180, maxBottom);
        const clampTop = (value: number) =>
          clamp(value, margin, Math.max(margin, boundBottom - height));
        const clampLeft = (value: number) =>
          clamp(value, minLeft, Math.max(minLeft, boundRight - width));
        const fits = (candidateLeft: number, candidateTop: number) =>
          candidateLeft >= minLeft - 0.5 &&
          candidateLeft + width <= boundRight + 1 &&
          candidateTop >= margin - 0.5 &&
          candidateTop + height <= boundBottom + 1 &&
          candidateTop + height <= viewportH - margin + 1;
        // Priority: right -> above -> below -> left.
        const candidates: Array<{ name: string; left: number; top: number; clamp: 'top' | 'left' }> = [
          { name: 'right', left: pointX + gap, top: pointY - height / 2, clamp: 'top' },
          { name: 'above', left: pointX - width / 2, top: pointY - gap - height, clamp: 'left' },
          { name: 'below', left: pointX - width / 2, top: pointY + gap, clamp: 'left' },
          { name: 'left', left: pointX - gap - width, top: pointY - height / 2, clamp: 'top' },
        ];
        let placed = false;
        for (const candidate of candidates) {
          const candidateLeft = candidate.clamp === 'left' ? clampLeft(candidate.left) : candidate.left;
          const candidateTop = candidate.clamp === 'top' ? clampTop(candidate.top) : candidate.top;
          if (fits(candidateLeft, candidateTop)) {
            left = candidateLeft;
            top = candidateTop;
            placement = candidate.name;
            placed = true;
            break;
          }
        }
        if (!placed) {
          left = clampLeft(pointX - width / 2);
          const above = pointY - gap - height;
          const below = pointY + gap;
          if (above >= margin && above + height <= boundBottom + 1) {
            top = above;
            placement = 'above';
          } else if (below + height <= boundBottom + 1) {
            top = below;
            placement = 'below';
          } else {
            top = clampTop(pointY - height / 2);
            placement = pointX + gap + width <= boundRight + 1
              ? 'right'
              : pointX - gap - width >= minLeft
                ? 'left'
                : 'above';
          }
        }
        left = clamp(left, margin, Math.max(margin, viewportW - width - margin));
        top = clamp(top, margin, Math.max(margin, viewportH - margin - height));
      } else {
        const anchor = compareAnchorRef.current;
        if (anchor) {
          const rect = anchor.getBoundingClientRect();
          const asideRect = document.querySelector('.m4-right')?.getBoundingClientRect();
          const sliderRect = document.querySelector('.year-scrubber')?.getBoundingClientRect();
          const maxRight = asideRect && asideRect.left > rect.left
            ? asideRect.left - gap
            : viewportW - margin;
          const candidateRight = rect.right + gap;
          const candidateLeft = rect.left - gap - width;
          if (candidateRight + width <= maxRight + 1) {
            left = candidateRight;
          } else if (candidateLeft >= margin) {
            left = candidateLeft;
          } else {
            left = clamp(rect.left + rect.width / 2 - width / 2, margin, viewportW - width - margin);
          }
          left = clamp(left, margin, viewportW - width - margin);
          top = rect.top;
          if (sliderRect) {
            const maxBottom = sliderRect.top - 8;
            if (top + height > maxBottom) top = Math.max(margin, maxBottom - height);
          }
          if (top + height > viewportH - margin) top = Math.max(margin, viewportH - margin - height);
          if (top < margin) top = margin;
          placement = 'select';
        }
      }
      setComparePopoverPos({ left: Math.round(left), top: Math.round(top) });
      setComparePopoverPlacement((previous) => (previous === placement ? previous : placement));
    };
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [compareOpen, compareChart, compareAnchorPoint, compareRefreshTick, year, compareId, museum.id, rankMetric]);

  const focusYear = year;
  const focusRecord = current;
  const rank = useMemo(
    () => rankMuseum(dataset, museum.id, year, rankMetric),
    [dataset, museum.id, year, rankMetric],
  );
  const index = dataset.museums.findIndex((item) => item.id === museum.id);
  const prevMuseum = dataset.museums[(index - 1 + dataset.museums.length) % dataset.museums.length];
  const nextMuseum = dataset.museums[(index + 1) % dataset.museums.length];
  const roleMeta = ROLE_META[museum.role];
  const previousYearRecord = year > 2021 ? recordFor(dataset, museum.id, year - 1) : null;
  const selectedRankYoy = year > 2021
    ? yoyPercent(current?.treasures ?? null, previousYearRecord?.treasures ?? null)
    : null;
  const preciousShare =
    current?.collections && current.treasures !== null
      ? (current.treasures / current.collections) * 100
      : null;

  const allTrends = compareTrend.length ? [trend, compareTrend] : [trend];
  const trafficValues = allTrends
    .flatMap((series) => series.map((point) => point.traffic))
    .filter((value): value is number => value !== null);
  const collectionValues = allTrends
    .flatMap((series) => series.map((point) => point.collections))
    .filter((value): value is number => value !== null);
  const trafficMax = trafficValues.length ? Math.max(...trafficValues) : 0;
  const collectionMax = collectionValues.length ? Math.max(...collectionValues) : 0;
  const trafficTop = niceTop(trafficMax);
  const collectionTop = niceTop(collectionMax);

  // Responsive chart geometry. The SVG viewBox always equals the measured
  // chart box, so 1 SVG unit = 1 CSS pixel and the year positions below can
  // be shared verbatim with the HTML year slider / tick marks.
  const chartWidth = Math.max(300, chartSize.width);
  const chartHeight = Math.max(160, chartSize.height);
  const plotLeft = PLOT_LEFT;
  const plotRight = Math.max(plotLeft + 60, chartWidth - PLOT_RIGHT);
  const plotWidth = plotRight - plotLeft;
  const trafficTitleY = chartHeight * TREND_RATIOS.trafficTitle;
  const trafficTopPx = chartHeight * TREND_RATIOS.trafficTop;
  const trafficBottomPx = chartHeight * TREND_RATIOS.trafficBottom;
  const collectionTitleY = chartHeight * TREND_RATIOS.collectionTitle;
  const collectionTopPx = chartHeight * TREND_RATIOS.collectionTop;
  const collectionBottomPx = chartHeight * TREND_RATIOS.collectionBottom;
  const yearLabelY = chartHeight * TREND_RATIOS.yearLabel;
  const yearPositions = Array.from({ length: YEAR_SPAN + 1 }, (_, index) => ({
    year: YEAR_START + index,
    ratio: index / YEAR_SPAN,
    x: plotLeft + (index / YEAR_SPAN) * plotWidth,
  }));

  function xFor(value: number): number {
    const index = Math.min(YEAR_SPAN, Math.max(0, value - YEAR_START));
    return yearPositions[index]?.x ?? plotLeft;
  }

  function yearFromX(localX: number): number {
    const clamped = Math.min(plotRight, Math.max(plotLeft, localX));
    return YEAR_START + Math.round(((clamped - plotLeft) / plotWidth) * YEAR_SPAN);
  }

  function yTraffic(value: number): number {
    return (
      trafficBottomPx -
      (value / trafficTop) * (trafficBottomPx - trafficTopPx)
    );
  }

  function yCollections(value: number): number {
    return (
      collectionBottomPx -
      (value / collectionTop) *
        (collectionBottomPx - collectionTopPx)
    );
  }

  const trafficSegments = lineSegments(
    trend.map((point) => ({
      x: xFor(point.year),
      y: point.traffic === null ? null : yTraffic(point.traffic),
    })),
  );
  const collectionSegments = lineSegments(
    trend.map((point) => ({
      x: xFor(point.year),
      y: point.collections === null ? null : yCollections(point.collections),
    })),
  );
  const compareTrafficSegments = compareTrend.length
    ? lineSegments(
        compareTrend.map((point) => ({
          x: xFor(point.year),
          y: point.traffic === null ? null : yTraffic(point.traffic),
        })),
      )
    : [];
  const compareCollectionSegments = compareTrend.length
    ? lineSegments(
        compareTrend.map((point) => ({
          x: xFor(point.year),
          y: point.collections === null ? null : yCollections(point.collections),
        })),
      )
    : [];
  const mainPrevRecord = year > 2021 ? trend.find((point) => point.year === year - 1) ?? null : null;
  const comparePrevRecord = year > 2021 ? compareTrend.find((point) => point.year === year - 1) ?? null : null;
  const compareRecord = compareMuseum ? recordFor(dataset, compareMuseum.id, year) : null;
  const metricLabel = rankMetric === 'traffic' ? '客流' : METRICS[rankMetric].label;

  function chartPointerLocal(
    event: ReactPointerEvent<SVGSVGElement>,
  ): { x: number; y: number } | null {
    const svg = event.currentTarget;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(ctm.inverse());
    if (local.y < -16 || local.y > chartHeight + 16) return null;
    return { x: local.x, y: local.y };
  }

  function chartPointerX(event: ReactPointerEvent<SVGSVGElement>): number | null {
    return chartPointerLocal(event)?.x ?? null;
  }

  function scrubToPointer(event: ReactPointerEvent<SVGSVGElement>) {
    const localX = chartPointerX(event);
    if (localX === null) return;
    const nextYear = yearFromX(localX);
    if (nextYear !== year) onYear(nextYear);
  }

  function handleScrubStart(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const local = chartPointerLocal(event);
    if (
      local === null ||
      local.x < plotLeft - 26 ||
      local.x > plotRight + 26 ||
      local.y < trafficTopPx - 8 ||
      local.y > chartHeight - 4
    ) {
      return;
    }
    pointerPriorRef.current = {
      x: event.clientX,
      y: event.clientY,
      year,
      compareOpen,
      anchorPanel: compareAnchorPoint?.panel ?? null,
    };
    suppressClickRef.current = false;
    scrubbingRef.current = true;
    setIsScrubbing(true);
    setPreviewYear(null);
    // Capture is delayed until the pointer actually drags, so a plain click
    // keeps its original target (year band / axis label) for click-to-select.
    scrubToPointer(event);
  }

  function handleScrubMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (!scrubbingRef.current) {
      const localX = chartPointerX(event);
      if (localX === null) return;
      setPreviewYear(yearFromX(localX));
      return;
    }
    const prior = pointerPriorRef.current;
    if (
      prior &&
      !suppressClickRef.current &&
      (Math.abs(event.clientX - prior.x) > 4 || Math.abs(event.clientY - prior.y) > 4)
    ) {
      suppressClickRef.current = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events in tests may not have an active pointer id.
      }
    }
    scrubToPointer(event);
  }

  function handleScrubEnd(event: ReactPointerEvent<SVGSVGElement>) {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    setIsScrubbing(false);
    window.setTimeout(() => {
      pointerPriorRef.current = null;
      suppressClickRef.current = false;
    }, 0);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors from synthetic pointer events.
    }
  }

  function compareAnchorForYear(
    event: { clientX: number; clientY: number } | null,
    targetYear: number,
    forcedPanel?: 'traffic' | 'collections',
  ): { x: number; y: number; panel: 'traffic' | 'collections'; dx: number; dy: number } {
    const svg = document.querySelector<SVGSVGElement>('.single-line-chart');
    const ctm = svg?.getScreenCTM();
    let panel: 'traffic' | 'collections' = forcedPanel ?? 'traffic';
    const hasClientPoint = Boolean(event && (event.clientX !== 0 || event.clientY !== 0));
    if (!forcedPanel && event && svg && ctm && hasClientPoint) {
      const localPoint = svg.createSVGPoint();
      localPoint.x = event.clientX;
      localPoint.y = event.clientY;
      const local = localPoint.matrixTransform(ctm.inverse());
      panel = local.y >= (trafficBottomPx + collectionTopPx) / 2 ? 'collections' : 'traffic';
    }
    if (!svg || !ctm) return { x: 0, y: 0, panel, dx: 0, dy: 0 };
    const mainPoint = trend.find((point) => point.year === targetYear);
    const comparePoint = compareTrend.find((point) => point.year === targetYear);
    const value = panel === 'traffic'
      ? mainPoint?.traffic ?? comparePoint?.traffic ?? null
      : mainPoint?.collections ?? comparePoint?.collections ?? null;
    const svgPoint = svg.createSVGPoint();
    svgPoint.x = xFor(targetYear);
    svgPoint.y = panel === 'traffic'
      ? (value !== null ? yTraffic(value) : (trafficTopPx + trafficBottomPx) / 2)
      : (value !== null ? yCollections(value) : (collectionTopPx + collectionBottomPx) / 2);
    const dataClient = svgPoint.matrixTransform(ctm);
    // Anchor the popover to the actual click point when available so it
    // always opens beside the point/vertical band the user clicked; keep the
    // offset to the data point so year/resize updates stay consistent.
    if (event && hasClientPoint) {
      return {
        x: event.clientX,
        y: event.clientY,
        panel,
        dx: event.clientX - dataClient.x,
        dy: event.clientY - dataClient.y,
      };
    }
    return { x: dataClient.x, y: dataClient.y, panel, dx: 0, dy: 0 };
  }

  function handleTrendYearSelect(
    event: { clientX: number; clientY: number } | null,
    targetYear: number,
    allowToggle = true,
  ) {
    const prior = pointerPriorRef.current;
    pointerPriorRef.current = null;
    const priorYear = prior ? prior.year : year;
    const priorOpen = prior ? prior.compareOpen : compareOpen;
    const priorPanel = prior ? prior.anchorPanel : compareAnchorPoint?.panel ?? null;
    const preservedPanel = event ? undefined : compareAnchorPoint?.panel;
    const anchor = compareAnchorForYear(event, targetYear, preservedPanel);
    setPreviewYear(null);
    onYear(targetYear);
    if (!compareChart) return;
    if (allowToggle && priorOpen && priorYear === targetYear && priorPanel === anchor.panel) {
      setCompareOpen(false);
      return;
    }
    setCompareAnchorPoint(anchor);
    setCompareRefreshTick((tick) => tick + 1);
    setCompareOpen(true);
  }

  function selectYearFromChart(
    event: { clientX: number; clientY: number } | null,
    targetYear: number,
  ) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    handleTrendYearSelect(event, targetYear, true);
  }

  // Keep the popover anchored to the selected year's data point when the
  // year changes through the slider / table, or when the chart is resized.
  useEffect(() => {
    if (!compareOpen || !compareChart || !compareAnchorPoint) return;
    const next = compareAnchorForYear(null, year, compareAnchorPoint.panel);
    setCompareAnchorPoint((previous) => {
      if (!previous) return previous;
      const dx = previous.dx ?? 0;
      const dy = previous.dy ?? 0;
      const adjusted = {
        x: next.x + dx,
        y: next.y + dy,
        panel: next.panel,
        dx,
        dy,
      };
      if (
        previous.panel === adjusted.panel &&
        Math.abs(previous.x - adjusted.x) < 0.5 &&
        Math.abs(previous.y - adjusted.y) < 0.5
      ) {
        return previous;
      }
      return adjusted;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, chartWidth, chartHeight, compareOpen, compareChart]);

  const yearPosition = yearPositions[year - YEAR_START] ?? yearPositions[0];
  const sliderStyle = {
    '--year-progress': `${THUMB_RADIUS + yearPosition.ratio * plotWidth}px`,
    '--plot-left': `${plotLeft}px`,
    '--plot-right': `${chartWidth - plotRight}px`,
    '--thumb-radius': `${THUMB_RADIUS}px`,
  } as CSSProperties;
  const hoverHintLeft = Math.min(
    Math.max(xFor(activeYear), 140),
    Math.max(140, chartWidth - 140),
  );


  return (
    <div className={`page page--m4 ${compareChart ? 'is-compare' : ''}`.trim()}>
      <PageHeader
        code="M4"
        english="五年档案"
        title="单馆档案"
        onExplain={onExplain}
      />

      <div className="m4-layout">
        <div className="m4-left">
          <div className="m4-stats">
            <div className="stat-block stat-block--main">
              <p>全部藏品</p>
              <strong>{formatCount(current?.collections)}</strong>
              <span>件/套 · {year} 年</span>
            </div>
            <div className="stat-block">
              <p>珍贵文物</p>
              <strong>{formatCount(current?.treasures)}</strong>
              <span>件/套 · {year} 年</span>
            </div>
            <div className="stat-block">
              <p>珍贵占比</p>
              <strong>{formatShare(preciousShare)}</strong>
              <span>珍贵文物 ÷ 全部藏品</span>
            </div>
            <div className="stat-block">
              <p>年参观量</p>
              <strong>{formatNumber(current?.traffic, 1)}</strong>
              <span>万人次 · {year} 年</span>
            </div>
          </div>

          <div className="m4-trend-row">
            <Panel
              className="museum-trend-panel"
              ariaLabel="单馆五年客流与藏品双折线"
              title="五年轨迹 · 客流 / 藏品"
              eyebrow="SHARED YEAR AXIS / TWO PANELS"
              actions={
                <>
                  <YearControl value={year} onChange={onYear} />
                  <span className="trend-readout" aria-live="polite">
                    <b>{activeYear}</b>
                    <span>客流 {formatNumber(activeMainRecord?.traffic, 1)} 万</span>
                    <i aria-hidden="true" />
                    <span>藏品 {formatCount(activeMainRecord?.collections)}</span>
                  </span>
                </>
              }
            >
              <div className="m4-compare-bar">
                <div className="m4-compare-field">
                  <label htmlFor="m4-main-museum">主馆</label>
                  <select
                    id="m4-main-museum"
                    aria-label="主馆"
                    value={museum.id}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      const nextCompare = nextId === compareId ? '' : compareId;
                      setCompareId(nextCompare);
                      setCompareOpen(Boolean(nextCompare));
                      setPreviewYear(null);
                      onMuseum(nextId);
                    }}
                  >
                    {dataset.museums.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.shortName} · {item.province}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="m4-compare-field" ref={compareAnchorRef}>
                  <label htmlFor="m4-compare-museum">对比馆</label>
                  <select
                    id="m4-compare-museum"
                    aria-label="对比馆"
                    value={compareId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setPreviewYear(null);
                      setCompareId(nextId);
                      setCompareOpen(Boolean(nextId));
                    }}
                  >
                    <option value="">无</option>
                    {dataset.museums
                      .filter((item) => item.id !== museum.id)
                      .map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.shortName} · {item.province}
                        </option>
                      ))}
                  </select>
                </div>
                {compareChart && (
                  <SegmentedControl
                    label="对比指标"
                    value={rankMetric}
                    onChange={setRankMetric}
                    className="segmented--small m4-compare-metric"
                    options={[
                      { value: 'traffic', label: '客流' },
                      { value: 'collections', label: '藏品' },
                      { value: 'treasures', label: '珍贵' },
                    ]}
                  />
                )}
                <div className="m4-compare-legend" aria-label="博物馆颜色图例">
                  <span title={museum.fullName}><i style={{ background: chartMainColor }} />主馆：{museum.shortName}</span>
                  {compareChart && compareMuseum && (
                    <span title={compareMuseum.fullName}><i style={{ background: chartCompareColor }} />对比馆：{compareMuseum.shortName}</span>
                  )}
                  <em>上图 客流（万人次） · 下图 全部藏品（件/套）</em>
                </div>
              </div>

              <div className="line-chart-wrap" ref={chartWrapRef}>
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  width={chartWidth}
                  height={chartHeight}
                  className={`single-line-chart ${compareChart ? 'is-compare' : ''} ${isScrubbing ? 'is-scrubbing' : ''}`.trim()}
                  role="img"
                  aria-label={
                    compareChart && compareMuseum
                      ? `${museum.fullName} 与 ${compareMuseum.fullName} 2021 至 2025 年客流与全部藏品走势对比；横向移动查看年份，点击固定年份`
                      : `${museum.fullName} 2021 至 2025 年客流与全部藏品走势；在图上左右滑动或拖动下方滑块切换当前年份`
                  }
                  onPointerDown={handleScrubStart}
                  onPointerMove={handleScrubMove}
                  onPointerUp={handleScrubEnd}
                  onPointerCancel={handleScrubEnd}
                  onPointerLeave={() => {
                    if (!scrubbingRef.current) setPreviewYear(null);
                  }}
                  onPointerOut={(event) => {
                    if (!scrubbingRef.current && event.currentTarget === event.target) {
                      setPreviewYear(null);
                    }
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) {
                      suppressClickRef.current = false;
                      return;
                    }
                    setPreviewYear(null);
                    setCompareOpen(false);
                  }}
                >
                  <defs>
                    <linearGradient id="traffic-wash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={chartMainColor} stopOpacity="0.16" />
                      <stop offset="1" stopColor={chartMainColor} stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {yearPositions.map((position) => {
                    const tickYear = position.year;
                    const x = position.x;
                    const current = tickYear === activeYear;
                    return (
                      <g key={tickYear}>
                        <line
                          x1={x}
                          x2={x}
                          y1={trafficTopPx - 8}
                          y2={collectionBottomPx + 8}
                          className={`year-grid ${current ? 'is-current' : ''}`}
                        />
                        <text
                          x={x}
                          y={yearLabelY}
                          className={`year-axis-label ${current ? 'is-current' : ''}`}
                          data-year={tickYear}
                          role="button"
                          tabIndex={0}
                          aria-label={`${tickYear} 年，点击切换当前年份`}
                          aria-pressed={tickYear === year}
                          onClick={(event) => {
                            event.stopPropagation();
                            selectYearFromChart(event, tickYear);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleTrendYearSelect(null, tickYear);
                            }
                          }}
                        >
                          {yearLabel(tickYear)}
                        </text>
                      </g>
                    );
                  })}

                  <g className="panel-description" aria-hidden="true">
                    <text
                      x={plotLeft}
                      y={trafficTitleY}
                      className="panel-axis-title panel-axis-title--traffic"
                    >
                      客流
                    </text>
                    <text x={plotLeft + 28} y={trafficTitleY} className="panel-axis-unit">
                      万人次
                    </text>
                    <text
                      x={plotLeft}
                      y={collectionTitleY}
                      className="panel-axis-title panel-axis-title--collection"
                    >
                      全部藏品
                    </text>
                    <text x={plotLeft + 54} y={collectionTitleY} className="panel-axis-unit">
                      件/套
                    </text>
                  </g>

                  <g className="axis-ticks" aria-hidden="true">
                    {[0, trafficTop / 2, trafficTop].map((tick, index) => (
                      <g key={`t-${index}`}>
                        <line
                          x1={plotLeft - 7}
                          x2={plotLeft}
                          y1={yTraffic(tick)}
                          y2={yTraffic(tick)}
                          className="tick-line"
                        />
                        <text
                          x={plotLeft - 12}
                          y={yTraffic(tick) + 3.5}
                          textAnchor="end"
                          className="tick-label"
                        >
                          {formatNumber(tick, trafficTop < 10 ? 1 : 0)}
                        </text>
                      </g>
                    ))}
                    {[0, collectionTop / 2, collectionTop].map((tick, index) => (
                      <g key={`c-${index}`}>
                        <line
                          x1={plotLeft - 7}
                          x2={plotLeft}
                          y1={yCollections(tick)}
                          y2={yCollections(tick)}
                          className="tick-line"
                        />
                        <text
                          x={plotLeft - 12}
                          y={yCollections(tick) + 3.5}
                          textAnchor="end"
                          className="tick-label"
                        >
                          {compact(tick)}
                        </text>
                      </g>
                    ))}
                  </g>

                  <line
                    x1={plotLeft}
                    x2={plotRight}
                    y1={trafficBottomPx}
                    y2={trafficBottomPx}
                    className="zero-line"
                  />
                  <line
                    x1={plotLeft}
                    x2={plotRight}
                    y1={collectionBottomPx}
                    y2={collectionBottomPx}
                    className="zero-line"
                  />

                  {compareChart ? (
                    <>
                      {[
                        { key: 'main', series: trend, color: chartMainColor },
                        { key: 'compare', series: compareTrend, color: chartCompareColor },
                      ].map(({ key, series, color }) => {
                        const trafficSegs = key === 'main' ? trafficSegments : compareTrafficSegments;
                        const collectionSegs = key === 'main' ? collectionSegments : compareCollectionSegments;
                        return (
                          <g key={`compare-lines-${key}`} className={`compare-lines compare-lines--${key}`}>
                            {trafficSegs.map((segment, index) => (
                              <path
                                key={`${key}-traffic-${index}`}
                                d={segment}
                                fill="none"
                                stroke={color}
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            ))}
                            {collectionSegs.map((segment, index) => (
                              <path
                                key={`${key}-collection-${index}`}
                                d={segment}
                                fill="none"
                                stroke={color}
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            ))}
                            {series.map((point) => {
                              const currentPoint = point.year === activeYear;
                              return (
                                <g
                                  key={`${key}-marks-${point.year}`}
                                  className={`trend-point ${currentPoint ? 'is-current' : ''}`}
                                >
                                  {point.traffic !== null && (
                                    <circle
                                      cx={xFor(point.year)}
                                      cy={yTraffic(point.traffic)}
                                      r={currentPoint ? 4.4 : 2.8}
                                      fill={currentPoint ? color : '#FFFFFF'}
                                      stroke={color}
                                      strokeWidth="2"
                                    />
                                  )}
                                  {point.collections !== null && (
                                    <circle
                                      cx={xFor(point.year)}
                                      cy={yCollections(point.collections)}
                                      r={currentPoint ? 4.4 : 2.8}
                                      fill={currentPoint ? color : '#FFFFFF'}
                                      stroke={color}
                                      strokeWidth="2"
                                    />
                                  )}
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      {trafficSegments.map((segment, index) => (
                        <path
                          key={`traffic-${index}`}
                          d={segment}
                          fill="none"
                          stroke={mainColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                      {collectionSegments.map((segment, index) => (
                        <path
                          key={`collection-${index}`}
                          d={segment}
                          fill="none"
                          stroke={mainColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}

                      {trend.map((point) => {
                        const currentPoint = point.year === activeYear;
                        return (
                        <g
                          key={`marks-${point.year}`}
                          className={`trend-point ${currentPoint ? 'is-current' : ''}`}
                        >
                          {point.traffic !== null && (
                            <circle
                              cx={xFor(point.year)}
                              cy={yTraffic(point.traffic)}
                              r={currentPoint ? 4.2 : 2.8}
                              fill="#FFFFFF"
                              stroke={mainColor}
                              strokeWidth="2"
                            />
                          )}
                          {point.collections !== null && (
                            <circle
                              cx={xFor(point.year)}
                              cy={yCollections(point.collections)}
                              r={currentPoint ? 4.2 : 2.8}
                              fill="#FFFFFF"
                              stroke={mainColor}
                              strokeWidth="2"
                            />
                          )}
                        </g>
                        );
                      })}
                    </>
                  )}

                  {activeMainRecord?.traffic !== null && activeMainRecord?.traffic !== undefined && (
                    <g className="crosshair" pointerEvents="none">
                      <line
                        x1={xFor(activeYear)}
                        x2={xFor(activeYear)}
                        y1={trafficTopPx - 8}
                        y2={collectionBottomPx + 8}
                        className="crosshair-line"
                      />
                      <circle
                        cx={xFor(activeYear)}
                        cy={yTraffic(activeMainRecord.traffic)}
                        r="4.4"
                        fill={chartMainColor}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      {activeMainRecord.collections !== null && (
                        <circle
                          cx={xFor(activeYear)}
                          cy={yCollections(activeMainRecord.collections)}
                          r="4.4"
                          fill={chartMainColor}
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                      )}
                      {compareChart && activeCompareRecord?.traffic !== null && activeCompareRecord?.traffic !== undefined && (
                        <>
                          <circle
                            cx={xFor(activeYear)}
                            cy={yTraffic(activeCompareRecord.traffic)}
                            r="4.4"
                            fill={chartCompareColor}
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                          {activeCompareRecord.collections !== null && (
                            <circle
                              cx={xFor(activeYear)}
                              cy={yCollections(activeCompareRecord.collections)}
                              r="4.4"
                              fill={chartCompareColor}
                              stroke="#FFFFFF"
                              strokeWidth="1.5"
                            />
                          )}
                        </>
                      )}
                    </g>
                  )}

                  {trend.map((point, pointIndex) => {
                    const previousYear = trend[pointIndex - 1]?.year;
                    const nextYear = trend[pointIndex + 1]?.year;
                    const startX =
                      previousYear === undefined
                        ? plotLeft - 26
                        : (xFor(previousYear) + xFor(point.year)) / 2;
                    const endX =
                      nextYear === undefined
                        ? plotRight + 30
                        : (xFor(point.year) + xFor(nextYear)) / 2;
                    return (
                      <rect
                        key={`hit-${point.year}`}
                        className="trend-year-hit"
                        x={startX}
                        y={trafficTopPx - 8}
                        width={endX - startX}
                        height={chartHeight - trafficTopPx + 4}
                        fill="transparent"
                        role="button"
                        tabIndex={0}
                        aria-label={`${point.year} 年，点击或滑动切换当前年份`}
                        aria-pressed={point.year === year}
                        onClick={(event) => {
                          event.stopPropagation();
                          selectYearFromChart(event, point.year);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            selectYearFromChart(null, point.year);
                          }
                        }}
                      />
                    );
                  })}
                </svg>
                {previewYear !== null && activeMainRecord && (
                  <div
                    className={`m4-hover-hint ${compareChart ? 'is-compare' : ''}`.trim()}
                    role="status"
                    style={{
                      left: `${hoverHintLeft}px`,
                    }}
                  >
                    <b>{activeYear} 年</b>
                    <span className="m4-hover-hint-values">
                      {metricLabel}：
                      <i className="m4-hint-dot" style={{ background: chartMainColor }} aria-hidden="true" />
                      {museum.shortName}{' '}
                      {formatNumber(activeMainRecord[rankMetric] ?? null, METRICS[rankMetric].digits)}{' '}
                      {METRICS[rankMetric].unit}
                      {compareChart && compareMuseum && activeCompareRecord && (
                        <>
                          {' '}<em className="m4-hint-vs">vs</em>{' '}
                          <i className="m4-hint-dot" style={{ background: chartCompareColor }} aria-hidden="true" />
                          {compareMuseum.shortName}{' '}
                          {formatNumber(activeCompareRecord[rankMetric] ?? null, METRICS[rankMetric].digits)}{' '}
                          {METRICS[rankMetric].unit}
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>

              <div className="year-scrubber" aria-label="滑动切换年份" style={sliderStyle}>
                <div className="year-scrubber-head">
                  <label className="year-scrubber-label" htmlFor="m4-year-scrubber">
                    滑动年份
                  </label>
                  <output className="year-scrubber-current" htmlFor="m4-year-scrubber">
                    {year} 年
                  </output>
                </div>
                <div className="year-scrubber-track">
                  <input
                    id="m4-year-scrubber"
                    type="range"
                    min={2021}
                    max={2025}
                    step={1}
                    value={year}
                    onChange={(event) => onYear(Number(event.target.value))}
                    style={sliderStyle}
                    aria-label="滑动切换当前年份"
                    aria-valuetext={`${year} 年`}
                  />
                  <span
                    className="year-scrubber-thumb"
                    aria-hidden="true"
                    style={{ left: `${yearPosition.x}px` }}
                  />
                  <div className="year-scrubber-ticks">
                    {yearPositions.map((position) => (
                      <button
                        type="button"
                        key={`scrub-${position.year}`}
                        data-year={position.year}
                        className={position.year === year ? 'is-current' : ''}
                        style={{ left: `${position.x}px` }}
                        onClick={() => handleTrendYearSelect(null, position.year, false)}
                        aria-label={`${position.year} 年`}
                        aria-pressed={position.year === year}
                      >
                        {position.year}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <ChartCaption
                note={
                  compareChart
                    ? `折线颜色固定绑定博物馆 ID：${museum.shortName}（主馆）与 ${compareMuseum?.shortName}（对比馆）；上图客流（万人次），下图全部藏品（件/套），两面板纵轴独立，不比较线高。`
                    : `${museum.shortName} 使用固定馆色；上图客流（万人次），下图全部藏品（件/套），共用 2021—2025 年份轴，两面板纵轴独立，不比较线高。`
                }
                scope="客流单位为万人次（保留 1 位小数），藏品单位为件/套（整数）。" 
                action={
                  <button type="button" className="text-link" onClick={onExplain}>
                    查看口径 <ArrowUpRight size={13} />
                  </button>
                }
              />
            </Panel>
          </div>

          <Panel
            className="five-year-panel"
            title="五年数据表"
            eyebrow="YEAR BY YEAR"
            actions={
              <span className="panel-mini-count">
                当年行以底色标记 · 点击年份切换全站
              </span>
            }
          >
            <div className="year-table-wrap">
              <table
                className="year-table"
                style={{ '--museum-color': mainColor } as CSSProperties}
              >
                <caption className="sr-only">
                  {museum.fullName} 2021—2025 年客流、藏品、珍贵文物及同比
                </caption>
                <thead>
                  <tr>
                    <th scope="col">年份</th>
                    <th scope="col">客流 / 万人次</th>
                    <th scope="col">藏品 / 件套</th>
                    <th scope="col">珍贵文物 / 件套</th>
                    <th scope="col">客流同比</th>
                    <th scope="col">藏品同比</th>
                    <th scope="col">珍贵同比</th>
                  </tr>
                </thead>
                <tbody>
                  {trend.map((point, pointIndex) => {
                    const previous =
                      pointIndex > 0 ? trend[pointIndex - 1] : null;
                    return (
                      <tr
                        key={point.year}
                        className={point.year === year ? 'is-current' : ''}
                      >
                        <th scope="row">
                          <i
                            className="year-museum-bar"
                            style={{ background: mainColor }}
                            aria-hidden="true"
                          />
                          <button
                            type="button"
                            className="year-button"
                            onClick={() => onYear(point.year)}
                            aria-pressed={point.year === year}
                          >
                            {point.year}
                          </button>
                        </th>
                        <td>{formatNumber(point.traffic, 1)}</td>
                        <td>{formatCount(point.collections)}</td>
                        <td>{formatCount(point.treasures)}</td>
                        <td>
                          {previous && yoyPercent(point.traffic, previous.traffic ?? null) !== null
                            ? formatSignedPercent(yoyPercent(point.traffic, previous.traffic ?? null))
                            : ''}
                        </td>
                        <td>
                          {previous && yoyPercent(point.collections, previous.collections ?? null) !== null
                            ? formatSignedPercent(yoyPercent(point.collections, previous.collections ?? null))
                            : ''}
                        </td>
                        <td>
                          {previous && yoyPercent(point.treasures, previous.treasures ?? null) !== null
                            ? formatSignedPercent(yoyPercent(point.treasures, previous.treasures ?? null))
                            : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="table-footnote">
              同比 =（当年 − 上年）÷ 上年 × 100%；无上年有效值或上年为 0 时留空。
              源表未附原因字段，平台不对馆藏字段的大幅年度波动作解释。
            </p>
          </Panel>
        </div>

        <aside className="m4-right">
          <Panel
            className="identity-panel"
            title="身份卡"
            eyebrow="IDENTITY"
            actions={
              <div className="museum-switch">
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => onMuseum(prevMuseum.id)}
                  aria-label={`上一馆：${prevMuseum.fullName}`}
                  title={`上一馆：${prevMuseum.shortName}`}
                >
                  <ChevronRight size={18} style={{ transform: 'rotate(180deg)' }} />
                </button>
                <label className="museum-select-label">
                  <span className="sr-only">切换博物馆</span>
                  <select
                    value={museum.id}
                    onChange={(event) => onMuseum(event.target.value)}
                    aria-label="切换博物馆"
                  >
                    {dataset.provinces.map((provinceName) => (
                      <optgroup label={provinceName} key={provinceName}>
                        {dataset.museums
                          .filter((item) => item.province === provinceName)
                          .map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.shortName} · {item.fullName}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => onMuseum(nextMuseum.id)}
                  aria-label={`下一馆：${nextMuseum.fullName}`}
                  title={`下一馆：${nextMuseum.shortName}`}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            }
          >
            <div
              className="identity-museum-bar"
              style={{ background: mainColor }}
              aria-hidden="true"
            />
            <div className="identity-top">
              <span
                className="role-medallion"
                style={{
                  borderColor: mainColor,
                  color: mainInk,
                  background: mainSoft,
                }}
              >
                {roleMeta.short}
              </span>
              <div>
                <p className="identity-province">
                  {museum.province} · {museum.city}
                </p>
                <h3>{museum.fullName}</h3>
                <p className="identity-short">{museum.shortName}</p>
              </div>
            </div>
            <dl className="identity-grid">
              <div>
                <dt>成立年份</dt>
                <dd>{museum.founded}</dd>
              </div>
              <div>
                <dt>题材类型</dt>
                <dd>{museum.theme}</dd>
              </div>
              <div>
                <dt>质量等级</dt>
                <dd>{current?.grade || '—'}</dd>
              </div>
              <div>
                <dt>免费开放</dt>
                <dd>{current?.freeAdmission || '—'}</dd>
              </div>
            </dl>
            <p className="identity-address">
              <span>馆址</span>
              {museum.address}
            </p>
          </Panel>

          <Panel
            className="rank-panel"
            title="排名位置"
            eyebrow="POSITION / 18"
            actions={
              <SegmentedControl
                label="排名指标"
                value={rankMetric}
                onChange={setRankMetric}
                className="segmented--small"
                options={[
                  { value: 'traffic', label: '客流' },
                  { value: 'collections', label: '藏品' },
                  { value: 'treasures', label: '珍贵' },
                ]}
              />
            }
          >
            <div className="rank-summary">
              <div>
                <span>{year} 年 · {METRICS[rankMetric].label}</span>
                <strong>
                  第 {rank.rank || '—'} <small>/ {rank.total || 18}</small>
                </strong>
              </div>
              <b>
                {formatNumber(rank.value, METRICS[rankMetric].digits)}
                <small> {METRICS[rankMetric].unit}</small>
              </b>
            </div>
            <div className="rank-scale" aria-hidden="true">
              <div className="rank-track">
                {Array.from({ length: 18 }, (_, index) => (
                  <span
                    key={index}
                    className={`rank-tick ${index + 1 === rank.rank ? 'is-current' : ''}`}
                  />
                ))}
                {rank.rank > 0 && (
                  <span
                    className={`rank-marker ${
                      rank.rank <= 2
                        ? 'is-left'
                        : rank.rank >= 14
                          ? 'is-right'
                          : ''
                    }`.trim()}
                    style={{
                      left: `${((rank.rank - 1) / 17) * 100}%`,
                    }}
                  >
                    <i />
                    <b>{museum.shortName}</b>
                  </span>
                )}
              </div>
              <div className="rank-labels">
                <span>1</span>
                <span>6</span>
                <span>12</span>
                <span>18</span>
              </div>
            </div>
            {rankMetric === 'treasures' && selectedRankYoy !== null && (
              <p className="rank-secondary">
                珍贵文物较上年：<b>{formatSignedPercent(selectedRankYoy)}</b>
              </p>
            )}
          </Panel>

          <Panel
            className="relics-panel"
            title="代表性藏品"
            eyebrow="SELECTED OBJECTS / 3"
            actions={
              <span className="panel-mini-count">
                {museum.collections.filter((item) => item.imagePath).length}/{museum.collections.length} 有原图
              </span>
            }
          >
            {museum.collections.length ? (
              <div className="relic-list">
                {museum.collections.slice(0, 3).map((item, itemIndex) => (
                  <article className="relic-card" key={`${item.museumId}-${item.index}`}>
                    <div
                      className={`relic-image ${item.imagePath ? 'has-image' : ''}`}
                      role="img"
                      aria-label={item.imagePath ? `${item.name}藏品图片` : '图片待补'}
                    >
                      {item.imagePath ? (
                        <img
                        src={`./${String(item.imagePath).replace(/^\//, "")}`}
                        alt={`${item.name}，${item.type}，${item.era}`}
                        loading="eager"
                        decoding="async"
                      />
                      ) : (
                        <>
                          <MuseumMark size={22} />
                          <span>图片待补</span>
                        </>
                      )}
                      <i aria-hidden="true">{String(itemIndex + 1).padStart(2, '0')}</i>
                    </div>
                    <h4>{item.name}</h4>
                    <p className="relic-meta">
                      {item.type} · {item.era}
                    </p>
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="relic-link"
                      aria-label={`${item.name} 来源链接，新窗口打开`}
                    >
                      <LinkIcon size={12} />
                      来源
                      <ArrowUpRight size={11} />
                    </a>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState title="该馆无藏品记录" detail="M5 覆盖状态中标注为缺失。" />
            )}
          </Panel>
        </aside>
      </div>

      {compareOpen && compareChart && compareMuseum && compareRecord && (
        <div
          ref={comparePopoverRef}
          id="m4-compare-popover"
          className="compare-card-panel m4-compare-popover"
          role="dialog"
          aria-label="两馆对比"
          data-anchor-panel={compareAnchorPoint?.panel ?? 'select'}
          data-refresh-tick={compareRefreshTick}
          data-placement={comparePopoverPlacement}
          style={{ left: `${comparePopoverPos.left}px`, top: `${comparePopoverPos.top}px` }}
        >
          <div className="m4-compare-popover-head">
            <div className="m4-compare-popover-title">
              <p className="panel-eyebrow">TWO MUSEUMS / 两馆对比</p>
              <h3>
                <span className="sr-only">当前年份：</span>
                {year} 年
              </h3>
            </div>
            <button
              type="button"
              className="m4-compare-popover-close"
              onClick={() => setCompareOpen(false)}
              aria-label="关闭两馆对比"
            >
              ×
            </button>
          </div>
          <div className="compare-card-bars" aria-hidden="true">
            <i style={{ background: chartMainColor }} />
            <i style={{ background: chartCompareColor }} />
          </div>
          <div className="compare-card-head">
            <span>
              <i style={{ background: chartMainColor }} />
              主馆：{museum.shortName}
            </span>
            <em>vs</em>
            <span>
              <i style={{ background: chartCompareColor }} />
              对比馆：{compareMuseum.shortName}
            </span>
          </div>
          <div className="compare-card-metrics">
            <table className="m4-compare-table">
              <caption className="sr-only">
                {year} 年 {museum.fullName} 与 {compareMuseum.fullName} 对比
              </caption>
              <colgroup>
                <col className="m4-compare-col-metric" />
                <col className="m4-compare-col-party" />
                <col className="m4-compare-col-party" />
                <col className="m4-compare-col-diff" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">指标</th>
                  <th scope="col">
                    <span>主馆</span>
                    <span className="m4-compare-th-name">（{museum.shortName}）</span>
                  </th>
                  <th scope="col">
                    <span>对比馆</span>
                    <span className="m4-compare-th-name">（{compareMuseum.shortName}）</span>
                  </th>
                  <th scope="col">差值</th>
                </tr>
              </thead>
              <tbody>
                {(['traffic', 'collections', 'treasures'] as MetricKey[]).map((metric) => {
                  const meta = METRICS[metric];
                  const metricLabel = metric === 'traffic' ? '客流' : meta.label;
                  const mainValue = current?.[metric] ?? null;
                  const compareValue = compareRecord[metric] ?? null;
                  const diff =
                    mainValue !== null && compareValue !== null
                      ? mainValue - compareValue
                      : null;
                  const mainYoy = yoyPercent(mainValue, mainPrevRecord?.[metric] ?? null);
                  const compareYoy = yoyPercent(compareValue, comparePrevRecord?.[metric] ?? null);
                  const diffClass =
                    diff === null ? '' : diff >= 0 ? 'is-positive' : 'is-negative';
                  return (
                    <tr
                      key={metric}
                      className={`compare-metric-row ${rankMetric === metric ? 'is-active' : ''}`.trim()}
                    >
                      <th scope="row" className="m4-compare-metric-label">
                        <b>{metricLabel}</b>
                        <small>（{meta.unit}）</small>
                      </th>
                      <td>
                        <strong className="m4-compare-num">
                          {formatNumber(mainValue, meta.digits)}
                        </strong>
                        {mainYoy !== null && (
                          <em className="compare-yoy">较上年 {formatSignedPercent(mainYoy)}</em>
                        )}
                      </td>
                      <td>
                        <strong className="m4-compare-num">
                          {formatNumber(compareValue, meta.digits)}
                        </strong>
                        {compareYoy !== null && (
                          <em className="compare-yoy">较上年 {formatSignedPercent(compareYoy)}</em>
                        )}
                      </td>
                      <td>
                        <strong className={`m4-compare-diff ${diffClass}`.trim()}>
                          {signedDiff(diff, meta.digits, '').trim()}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="m4-compare-popover-link"
            data-museum-id={museum.id}
            onClick={() => {
              setCompareOpen(false);
              onMuseum(museum.id);
            }}
          >
            查看单馆档案
            <ArrowUpRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
