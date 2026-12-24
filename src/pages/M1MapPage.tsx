import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Dataset, MetricKey, Museum } from '../data/types';
import {
  MUSEUM_SELECTED_GOLD,
  getMuseumColor,
  getMuseumHoverColor,
  getMuseumInkColor,
  getMuseumOnColor,
} from '../data/museumColors';
import {
  METRICS,
  recordFor,
  scopedTotals,
} from '../data/model';
import {
  RIVER_PATHS,
  RIVER_LABEL,
  MAP_PROVINCES,
  MAP_BACKGROUND_PROVINCES,
  MAP_SOURCE,
  MAP_WIDTH,
  MAP_HEIGHT,
  buildMapPoints,
} from '../charts/mapLayout';
import {
  ChartCaption,
  PageHeader,
  Panel,
  RoleLegend,
  SegmentedControl,
  YearControl,
} from '../components/PageChrome';
import { ArrowUpRight } from '../components/Icons';
import { formatCount, formatNumber } from '../lib/format';

function Kpi({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value: string;
  unit: string;
  note: string;
}) {
  return (
    <div className="kpi-card">
      <p className="kpi-label">{label}</p>
      <div className="kpi-value">
        <strong>{value}</strong>
        <span>{unit}</span>
      </div>
      <p className="kpi-note">{note}</p>
    </div>
  );
}

const MIN_MAP_ZOOM = 1;
const MAX_MAP_ZOOM = 4;

interface MapViewState {
  scale: number;
  x: number;
  y: number;
}

function clampMapView(view: MapViewState): MapViewState {
  const scale = Math.min(MAX_MAP_ZOOM, Math.max(MIN_MAP_ZOOM, view.scale));
  const minX = MAP_WIDTH - MAP_WIDTH * scale;
  const minY = MAP_HEIGHT - MAP_HEIGHT * scale;
  return {
    scale,
    x: Math.min(0, Math.max(minX, view.x)),
    y: Math.min(0, Math.max(minY, view.y)),
  };
}

export function M1MapPage({
  dataset,
  year,
  province,
  onOpenMuseum,
  onExplain,
  onProvince,
  onYear,
}: {
  dataset: Dataset;
  year: number;
  province: string | null;
  onOpenMuseum: (id: string) => void;
  onExplain: () => void;
  onProvince: (province: string | null) => void;
  onYear: (year: number) => void;
}) {
  const [metric, setMetric] = useState<MetricKey>('traffic');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const [mapView, setMapView] = useState<MapViewState>({ scale: 1, x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    scale: number;
    unitX: number;
    unitY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const onWheel = (event: WheelEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const delta = event.deltaY * unit;
      if (!Number.isFinite(delta) || delta === 0) return;
      const pointer = svg.createSVGPoint();
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      const local = pointer.matrixTransform(ctm.inverse());
      const factor = Math.min(1.35, Math.max(0.74, Math.exp(-delta * 0.0015)));
      setMapView((previous) => {
        const nextScale = Math.min(
          MAX_MAP_ZOOM,
          Math.max(MIN_MAP_ZOOM, previous.scale * factor),
        );
        if (Math.abs(nextScale - previous.scale) < 0.0001) return previous;
        const baseX = (local.x - previous.x) / previous.scale;
        const baseY = (local.y - previous.y) / previous.scale;
        return clampMapView({
          scale: nextScale,
          x: local.x - baseX * nextScale,
          y: local.y - baseY * nextScale,
        });
      });
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, []);

  function zoomMapAt(localX: number, localY: number, factor: number) {
    setMapView((previous) => {
      const nextScale = Math.min(
        MAX_MAP_ZOOM,
        Math.max(MIN_MAP_ZOOM, previous.scale * factor),
      );
      if (Math.abs(nextScale - previous.scale) < 0.0001) return previous;
      const baseX = (localX - previous.x) / previous.scale;
      const baseY = (localY - previous.y) / previous.scale;
      return clampMapView({
        scale: nextScale,
        x: localX - baseX * nextScale,
        y: localY - baseY * nextScale,
      });
    });
  }

  function zoomAroundCenter(factor: number) {
    zoomMapAt(MAP_WIDTH / 2, MAP_HEIGHT / 2, factor);
  }

  function resetMapView() {
    setMapView({ scale: 1, x: 0, y: 0 });
    dragRef.current = null;
    setIsPanning(false);
  }

  function handleMapPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: mapView.x,
      originY: mapView.y,
      scale: mapView.scale,
      unitX: ctm.a ? 1 / ctm.a : 1,
      unitY: ctm.d ? 1 / ctm.d : 1,
      moved: false,
    };
  }

  function handleMapPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      dragRef.current = null;
      setIsPanning(false);
      return;
    }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setIsPanning(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events may not have an active pointer id.
      }
    }
    if (!drag.moved) return;
    setMapView(
      clampMapView({
        scale: drag.scale,
        x: drag.originX + dx * drag.unitX,
        y: drag.originY + dy * drag.unitY,
      }),
    );
  }

  function handleMapPointerEnd(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    dragRef.current = null;
    setIsPanning(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors from synthetic pointer events.
    }
  }
  const points = useMemo(
    () => buildMapPoints(dataset, year, metric),
    [dataset, year, metric],
  );
  const totals = useMemo(
    () => scopedTotals(dataset, year, province),
    [dataset, year, province],
  );
  const hoveredPoint = points.find((point) => point.museum.id === hoveredId);
  const hoveredRecord = hoveredPoint
    ? recordFor(dataset, hoveredPoint.museum.id, year)
    : null;
  const hoveredMuseum = hoveredPoint?.museum;
  const metricMeta = METRICS[metric];

  const scopedMuseums = province
    ? dataset.museums.filter((museum) => museum.province === province)
    : dataset.museums;
  const provincialCount = province ? 1 : 9;
  const summaryName = province ?? '九省全量';

  function activate(museum: Museum) {
    onOpenMuseum(museum.id);
  }

  function highlightProvince(nextProvince: string) {
    if (province === nextProvince) return;
    setHoveredId(null);
    onProvince(nextProvince);
  }

  return (
    <div className="page page--m1">
      <PageHeader
        code="M1"
        english="空间分布"
        title="全景地图"
        onExplain={onExplain}
      />

      <div className="m1-metrics">
        <div className="m1-metrics-label">
          <span>当前范围</span>
          <strong>{year} 年 · {summaryName}</strong>
        </div>
        <div className="m1-kpis">
          <Kpi
            label="覆盖省域"
            value={String(province ? 1 : 9)}
            unit="省（区）"
            note={province ? '当前聚焦 1 省' : '九省全量'}
          />
          <Kpi
            label="博物馆"
            value={String(totals.museums)}
            unit="家"
            note={province ? `${province} 两馆` : '省博、特色馆各 9 家'}
          />
          <Kpi
            label="馆藏资源合计"
            value={formatCount(totals.collections)}
            unit="件/套"
            note={`${year} 年 · 当前范围`}
          />
          <Kpi
            label="年客流合计"
            value={formatNumber(totals.traffic, 1)}
            unit="万人次"
            note={`${year} 年 · 当前范围`}
          />
        </div>
      </div>

      <div className="m1-layout">
        <Panel className="map-panel" ariaLabel="全国省级行政区与沿黄九省博物馆地图">
          <div className="map-toolbar">
            <div className="map-toolbar-left">
              <RoleLegend />
              <span className="toolbar-divider" aria-hidden="true" />
              <span className="tiny-note">圆点面积 ∝ 指标值</span>
              <span className="toolbar-divider" aria-hidden="true" />
              <span className="map-layer-key">
                <i aria-hidden="true" />
                黄河干流
              </span>
            </div>
            <div className="map-toolbar-right">
              <YearControl value={year} onChange={onYear} />
              <SegmentedControl
                label="圆点面积口径"
                value={metric}
                onChange={setMetric}
                className="segmented--small"
                options={[
                  { value: 'traffic', label: '客流' },
                  { value: 'collections', label: '馆藏' },
                ]}
              />
              {province && (
                <button
                  type="button"
                  className="clear-focus"
                  onClick={() => {
                    onProvince(null);
                    setHoveredId(null);
                  }}
                >
                  取消省份高亮
                </button>
              )}
            </div>
          </div>

          <div className="map-frame" ref={frameRef}>
            <svg
              ref={svgRef}
              className={`map-svg ${isPanning ? 'is-panning' : ''} ${
                mapView.scale > 1.001 ? 'is-zoomed' : ''
              }`.trim()}
              viewBox="0 0 1000 620"
              role="group"
              aria-label={`全国 34 个省级行政区真实边界地图，沿黄九省高亮；${MAP_SOURCE.provinces}；黄河 ${MAP_SOURCE.river}；${year} 年圆点面积按${metricMeta.label}编码；滚轮缩放、拖动平移；点击沿黄省域或馆点高亮该省，点击空白清除`}
              onClick={() => {
                if (province) onProvince(null);
              }}
              onClickCapture={(event) => {
                if (suppressClickRef.current) {
                  event.stopPropagation();
                  event.preventDefault();
                  suppressClickRef.current = false;
                }
              }}
              onPointerDown={handleMapPointerDown}
              onPointerMove={handleMapPointerMove}
              onPointerUp={handleMapPointerEnd}
              onPointerCancel={handleMapPointerEnd}
              onPointerLeave={() => {
                if (dragRef.current && !dragRef.current.moved) {
                  dragRef.current = null;
                  setIsPanning(false);
                }
              }}
            >
              <defs>
                <pattern
                  id="special-hatch"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(38)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="6"
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                    opacity="0.42"
                  />
                </pattern>
                <pattern
                  id="map-grid"
                  width="34"
                  height="34"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 34 0 L 0 0 0 34"
                    fill="none"
                    stroke="#252A29"
                    strokeWidth="0.5"
                    opacity="0.08"
                  />
                </pattern>
                <filter id="soft-shadow" x="-20%" y="-20%" width="140%" height="150%">
                  <feDropShadow
                    dx="0"
                    dy="1.2"
                    stdDeviation="1.4"
                    floodColor="#252A29"
                    floodOpacity="0.18"
                  />
                </filter>
              </defs>

              <rect width="1000" height="620" fill="#FFFFFF" />
              <rect width="1000" height="620" fill="url(#map-grid)" />

              <g
                className="map-viewport"
                transform={`translate(${mapView.x.toFixed(2)} ${mapView.y.toFixed(2)}) scale(${mapView.scale.toFixed(4)})`}
              >
              <g className="province-background" aria-hidden="true">
                {MAP_BACKGROUND_PROVINCES.map((zone) => (
                  <path
                    key={`bg-${zone.province}`}
                    d={zone.path}
                    fillRule="evenodd"
                    className="province-shape-other"
                  />
                ))}
              </g>

              <g className="province-zones">
                {MAP_PROVINCES.map((zone) => {
                  const active = province === zone.province;
                  const dimmed = Boolean(province && !active);
                  return (
                    <g
                      key={zone.province}
                      className={`province-zone ${active ? 'is-active' : ''} ${
                        dimmed ? 'is-dimmed' : ''
                      }`.trim()}
                      role="button"
                      tabIndex={0}
                      aria-pressed={active}
                      aria-label={`${zone.short}省域，点击高亮该省及两馆`}
                      onClick={(event) => {
                        event.stopPropagation();
                        highlightProvince(zone.province);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          event.stopPropagation();
                          highlightProvince(zone.province);
                        }
                      }}
                    >
                      <path
                        d={zone.path}
                        fillRule="evenodd"
                        className="province-shape"
                      />
                    </g>
                  );
                })}
              </g>

              <g className="river-layer" aria-hidden="true">
                {RIVER_PATHS.map((path, index) => (
                  <g key={`river-${index}`}>
                    <path
                      d={path}
                      fill="none"
                      stroke="#D9A51F"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.23"
                    />
                    <path
                      d={path}
                      fill="none"
                      stroke="#D9A51F"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.72"
                    />
                    <path
                      d={path}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="0.8"
                      strokeLinecap="round"
                      strokeDasharray="1 8"
                      opacity="0.65"
                    />
                  </g>
                ))}
              </g>

              <g className="map-points">
                {points.map((point) => {
                  const isScope = !province || point.museum.province === province;
                  const isHovered = hoveredId === point.museum.id;
                  const isProvinceFocus = Boolean(
                    province && point.museum.province === province,
                  );
                  const role = point.museum.role;
                  const pointColor = getMuseumColor(point.museum.id);
                  const showNumber = point.r >= 7.2;
                  return (
                    <g
                      key={point.museum.id}
                      className={`map-point ${isHovered ? 'is-hovered' : ''} ${
                        isScope ? '' : 'is-dimmed'
                      } ${isProvinceFocus ? 'is-province-focus' : ''}`}
                      role="button"
                      tabIndex={isScope ? 0 : -1}
                      aria-label={`${point.museum.shortName}，${point.museum.fullName}，${year} 年${metricMeta.label} ${formatNumber(
                        point.value,
                        metricMeta.digits,
                      )} ${metricMeta.unit}。单击高亮所在省，双击进入单馆档案。`}
                      onMouseEnter={() => setHoveredId(point.museum.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(point.museum.id)}
                      onBlur={() => setHoveredId(null)}
                      onClick={(event) => {
                        event.stopPropagation();
                        highlightProvince(point.museum.province);
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        activate(point.museum);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          highlightProvince(point.museum.province);
                        }
                      }}
                    >
                      {point.moved && (
                        <line
                          x1={point.x}
                          y1={point.y}
                          x2={point.trueX}
                          y2={point.trueY}
                          className="point-leader"
                        />
                      )}
                      <circle
                        cx={point.trueX}
                        cy={point.trueY}
                        r={1.55}
                        className="point-anchor"
                      />
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={point.r + (isHovered ? 2 : 0)}
                        fill={isHovered ? getMuseumHoverColor(point.museum.id) : pointColor}
                        stroke={isProvinceFocus ? MUSEUM_SELECTED_GOLD : isHovered ? '#FFF8EA' : '#FFFFFF'}
                        strokeWidth={isProvinceFocus ? 2.2 : isHovered ? 1.8 : 1.1}
                        filter={isHovered || isProvinceFocus ? 'url(#soft-shadow)' : undefined}
                        className="point-bubble"
                      />
                      {role === 'special' && (
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r={point.r + (isHovered ? 2 : 0)}
                          fill="url(#special-hatch)"
                          pointerEvents="none"
                        />
                      )}
                      {showNumber && (
                        <text
                          x={point.x}
                          y={point.y + 3.4}
                          textAnchor="middle"
                          className="point-number"
                          fill={getMuseumOnColor(point.museum.id)}
                          pointerEvents="none"
                        >
                          {point.number}
                        </text>
                      )}
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={Math.max(point.r + 8, 12)}
                        fill="transparent"
                        className="point-hit"
                      />
                    </g>
                  );
                })}
              </g>

              <g className="province-labels" aria-hidden="true">
                {MAP_PROVINCES.map((zone) => {
                  if (zone.labelX === null || zone.labelY === null) return null;
                  const active = province === zone.province;
                  const dimmed = Boolean(province && !active);
                  return (
                    <text
                      key={`label-${zone.province}`}
                      x={zone.labelX}
                      y={zone.labelY}
                      textAnchor="middle"
                      className={`province-label ${active ? 'is-active' : ''} ${
                        dimmed ? 'is-dimmed' : ''
                      }`.trim()}
                    >
                      {zone.short}
                    </text>
                  );
                })}
              </g>

              <g className="river-label" aria-hidden="true">
                <text x={RIVER_LABEL.x} y={RIVER_LABEL.y} textAnchor="middle">
                  黄河干流
                </text>
              </g>
              </g>

              <g className="map-cartouche" aria-hidden="true">
                <text x="64" y="70" className="cartouche-kicker">
                  全国省级行政区
                </text>
                <text x="64" y="94" className="cartouche-title">
                  沿黄九省馆址
                </text>
                <line x1="64" y1="110" x2="274" y2="110" />
                <text x="64" y="130" className="cartouche-note">
                  DataV 省界 · Natural Earth 黄河 · Albers 投影
                </text>
              </g>

              <g className="map-footnote" aria-hidden="true">
                <text x="938" y="594" textAnchor="end">
                  省界：DataV GeoAtlas（GCJ-02→WGS84）· 黄河：Natural Earth 1:50m · Albers
                </text>
                <text x="64" y="594">
                  全国 34 个省级行政区 · 2021—2025
                </text>
              </g>


            </svg>

            <span className="schematic-stamp">全国省级行政区 · DataV GeoAtlas</span>

            <div className="map-zoom-controls" role="group" aria-label="地图缩放与视图控制">
              <button
                type="button"
                className="map-zoom-button"
                onClick={() => zoomAroundCenter(1 / 1.25)}
                disabled={mapView.scale <= MIN_MAP_ZOOM + 0.001}
                aria-label="缩小地图"
                title="缩小地图"
              >
                −
              </button>
              <output
                className="map-zoom-value"
                aria-live="polite"
                aria-label={`当前缩放比例 ${Math.round(mapView.scale * 100)}%`}
                title="当前缩放比例"
              >
                {Math.round(mapView.scale * 100)}%
              </output>
              <button
                type="button"
                className="map-zoom-button"
                onClick={() => zoomAroundCenter(1.25)}
                disabled={mapView.scale >= MAX_MAP_ZOOM - 0.001}
                aria-label="放大地图"
                title="放大地图"
              >
                +
              </button>
              <button
                type="button"
                className="map-zoom-reset"
                onClick={resetMapView}
                disabled={
                  mapView.scale <= MIN_MAP_ZOOM + 0.001 &&
                  Math.abs(mapView.x) < 0.1 &&
                  Math.abs(mapView.y) < 0.1
                }
                aria-label="重置地图视图"
                title="重置地图视图"
              >
                重置视图
              </button>
            </div>

            {hoveredMuseum && hoveredRecord && (
              <div className="map-hover-card" aria-live="polite" style={{ borderTopColor: getMuseumColor(hoveredMuseum.id) }}>
                <div className="hover-card-top">
                  <span
                    className="mini-role-dot"
                    style={{ background: getMuseumColor(hoveredMuseum.id) }}
                    aria-hidden="true"
                  />
                  <span>
                    {hoveredMuseum.provinceShort} · {hoveredMuseum.theme}
                  </span>
                  <span className="hover-grade">
                    {hoveredRecord.grade || '等级未载'}
                  </span>
                </div>
                <h3 style={{ color: getMuseumInkColor(hoveredMuseum.id) }}>{hoveredMuseum.fullName}</h3>
                <p className="hover-short">
                  {hoveredMuseum.shortName} · {year} 年
                </p>
                <dl className="hover-figures">
                  <div>
                    <dt>客流</dt>
                    <dd>
                      {formatNumber(hoveredRecord.traffic, 1)}
                      <small> 万人次</small>
                    </dd>
                  </div>
                  <div>
                    <dt>全部藏品</dt>
                    <dd>
                      {formatCount(hoveredRecord.collections)}
                      <small> 件/套</small>
                    </dd>
                  </div>
                  <div>
                    <dt>珍贵文物</dt>
                    <dd>
                      {formatCount(hoveredRecord.treasures)}
                      <small> 件/套</small>
                    </dd>
                  </div>
                </dl>
                <span className="hover-hint">
                  单击高亮 · 双击进入 M4 <ArrowUpRight size={12} />
                </span>
              </div>
            )}
          </div>

          <ChartCaption
            scope={
              <>
                省界为阿里云 DataV.GeoAtlas 全国 34 个省级行政区（GCJ-02 转为 WGS84），
                黄河干流为 Natural Earth 1:50m，均本地离线；投影为 Albers 等积圆锥。
                暖色底与深轮廓为沿黄九省，浅色底为其他省级行政区；黄河干流为独立图层。
                {province ? ` 已聚焦 ${province}，其余点位淡化；汇总按该省两馆计算。` : ''}
              </>
            }
            action={
              <button type="button" className="text-link" onClick={onExplain}>
                查看口径 <ArrowUpRight size={13} />
              </button>
            }
          />
        </Panel>

        <aside className="m1-aside" aria-label="馆名录">
          <Panel
            className="directory-panel"
            title={province ? `${scopedMuseums.length} 馆名录` : '18 馆名录'}
            actions={<span className="panel-mini-count">编号对应地图点位</span>}
          >
            <div className="directory-head" aria-hidden="true">
              <span>馆名</span>
              <span>等级</span>
              <span>藏品</span>
              <span>客流</span>
            </div>
            <div className="directory-list">
              {scopedMuseums.length ? (
                scopedMuseums.map((museum) => {
                  const record = recordFor(dataset, museum.id, year);
                  const isDim = Boolean(province && museum.province !== province);
                  const isHovered = hoveredId === museum.id;
                  const isProvinceFocus = Boolean(
                    province && museum.province === province,
                  );
                  return (
                    <button
                      type="button"
                      key={museum.id}
                      className={`directory-row ${isHovered ? 'is-hovered' : ''} ${
                        isDim ? 'is-dimmed' : ''
                      } ${isProvinceFocus ? 'is-province-focus' : ''}`}
                      style={{ '--museum-color': getMuseumColor(museum.id) } as CSSProperties}
                      onMouseEnter={() => setHoveredId(museum.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(museum.id)}
                      onBlur={() => setHoveredId(null)}
                      onClick={() => activate(museum)}
                      aria-label={`${museum.fullName}，${museum.province}，点击进入单馆档案`}
                    >
                      <span className="dir-museum">
                        <i
                          className="dir-color-bar"
                          style={{ background: getMuseumColor(museum.id) }}
                          aria-hidden="true"
                        />
                        <span
                          className={`dir-index dir-index--${museum.role}`}
                          style={{
                            background: getMuseumColor(museum.id),
                            color: getMuseumOnColor(museum.id),
                          }}
                          aria-hidden="true"
                        >
                          {museum.id.replace(/^B/, '')}
                        </span>
                        <span className="dir-name">
                          <b>{museum.shortName}</b>
                          <small>{museum.provinceShort}</small>
                        </span>
                      </span>
                      <span className="dir-grade">{record?.grade ?? '—'}</span>
                      <span className="dir-figure">
                        {formatCount(record?.collections)}
                      </span>
                      <span className="dir-figure">
                        {formatNumber(record?.traffic, 1)}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="directory-empty">该组合无数据</div>
              )}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
