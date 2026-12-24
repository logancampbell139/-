import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Dataset, ProvinceRow } from '../data/types';
import {
  MUSEUM_SELECTED_GOLD,
  getMuseumColor,
  getMuseumInkColor,
  getMuseumSoftColor,
} from '../data/museumColors';
import {
  PROVINCE_SHORT,
  provinceRows,
  recordFor,
} from '../data/model';
import {
  PageHeader,
  Panel,
  YearControl,
} from '../components/PageChrome';
import { ArrowUpRight } from '../components/Icons';
import {
  formatCount,
  formatNumber,
  formatPoints,
  formatShare,
} from '../lib/format';

const PROVINCE_ORDER = [
  '青海省',
  '四川省',
  '甘肃省',
  '宁夏回族自治区',
  '内蒙古自治区',
  '陕西省',
  '山西省',
  '河南省',
  '山东省',
];

const CHART = {
  width: 1000,
  height: 520,
  left: 140,
  right: 810,
  rowTop: 66,
  rowGap: 44,
};

function shareX(share: number): number {
  return CHART.left + (share / 100) * (CHART.right - CHART.left);
}

function range(values: Array<number | null>): [number, number] | null {
  const clean = values.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  if (!clean.length) return null;
  return [Math.min(...clean), Math.max(...clean)];
}

export function M2ProvincePage({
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
  const [hoveredProvince, setHoveredProvince] = useState<string | null>(null);
  const [hoverTip, setHoverTip] = useState<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rows = useMemo(() => {
    const list = provinceRows(dataset, year);
    return [...list].sort(
      (a, b) => PROVINCE_ORDER.indexOf(a.province) - PROVINCE_ORDER.indexOf(b.province),
    );
  }, [dataset, year]);
  const selectedRow = rows.find((row) => row.province === (province ?? hoveredProvince));
  const hoveredRow = rows.find((row) => row.province === hoveredProvince) ?? null;
  const overall = rows.find((row) => row.province === province);
  const collectionRange = range(rows.map((row) => row.collectionShare));
  const trafficRange = range(rows.map((row) => row.trafficShare));
  const differenceRange = range(rows.map((row) => row.difference));
  const collectionAbove = rows.filter(
    (row) => row.difference !== null && row.difference > 0,
  ).length;
  const trafficAbove = rows.filter(
    (row) => row.difference !== null && row.difference < 0,
  ).length;

  function handleProvince(row: ProvinceRow) {
    onProvince(province === row.province ? null : row.province);
  }

  function positionRowTip(row: ProvinceRow, index: number) {
    const wrap = wrapRef.current;
    const svg = wrap?.querySelector<SVGSVGElement>('.dumbbell-svg');
    if (!wrap || !svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const wrapRect = wrap.getBoundingClientRect();
    const y = CHART.rowTop + index * CHART.rowGap;
    const xValues = [
      row.collectionShare === null ? null : shareX(row.collectionShare),
      row.trafficShare === null ? null : shareX(row.trafficShare),
    ].filter((value): value is number => value !== null);
    const targetX = xValues.length
      ? xValues.reduce((sum, value) => sum + value, 0) / xValues.length
      : shareX(50);
    const point = svg.createSVGPoint();
    point.x = targetX;
    point.y = y;
    const client = point.matrixTransform(ctm);
    setHoverTip({
      x: Math.max(118, Math.min(client.x - wrapRect.left, wrapRect.width - 118)),
      y: Math.max(44, client.y - wrapRect.top - 16),
    });
  }

  function showRowHover(row: ProvinceRow, index: number) {
    setHoveredProvince(row.province);
    positionRowTip(row, index);
  }

  function clearRowHover() {
    setHoveredProvince(null);
    setHoverTip(null);
  }

  return (
    <div className="page page--m2">
      <PageHeader
        code="M2"
        english="省域份额"
        title="省域对照"
        onExplain={onExplain}
      />

      <div className="m2-layout">
        <Panel className="m2-chart-panel" ariaLabel="九省省博馆藏与客流份额哑铃图">
          <div className="m2-chart-head">
            <div className="m2-title-block">
              <p className="panel-eyebrow">DUMBBELL / 2021—2025</p>
            </div>
            <div className="m2-chart-controls">
              <div className="m2-legend-board" aria-label="图例">
                <span><i className="marker marker--collection" aria-hidden="true" />陶土橙色圆点：省博馆藏份额</span>
                <span><i className="marker marker--traffic" aria-hidden="true" />青绿色方块：省博客流份额</span>
                <span><i className="legend-gap-line" aria-hidden="true" />连线：馆藏份额与客流份额的差距</span>
              </div>
              <YearControl value={year} onChange={onYear} />
            </div>
          </div>

          <div className="dumbbell-wrap" ref={wrapRef}>
            <svg
              className="dumbbell-svg"
              viewBox={`0 0 ${CHART.width} ${CHART.height}`}
              role="group"
              aria-label={`${year} 年九省省博馆藏份额与客流份额哑铃图；点按省份聚焦`}
              onClick={() => {
                if (province) onProvince(null);
              }}
            >
              <defs>
                <linearGradient id="m2-focus-wash" x1="0" x2="1">
                  <stop offset="0" stopColor="#D9A51F" stopOpacity="0.12" />
                  <stop offset="1" stopColor="#D9A51F" stopOpacity="0.03" />
                </linearGradient>
              </defs>

              {[0, 25, 50, 75, 100].map((tick) => (
                <line
                  key={tick}
                  x1={shareX(tick)}
                  x2={shareX(tick)}
                  y1="42"
                  y2="432"
                  className={`dumbbell-grid ${tick === 50 ? 'is-reference' : ''}`}
                />
              ))}

              <g className="dumbbell-axis" aria-hidden="true">
                <text
                  x={shareX(50)}
                  y="30"
                  textAnchor="middle"
                  className="reference-label"
                >
                  50% 虚线：两馆均分线
                </text>
                {[0, 25, 50, 75, 100].map((tick) => (
                  <text
                    key={tick}
                    x={shareX(tick)}
                    y="460"
                    textAnchor="middle"
                  >
                    {tick}%
                  </text>
                ))}
                <text x={(CHART.left + CHART.right) / 2} y="484" textAnchor="middle" className="axis-title axis-title--x">
                  省博占本省两馆的份额（%）
                </text>
                <text x={(CHART.left + CHART.right) / 2} y="502" textAnchor="middle" className="axis-note">
                  数值越靠右，表示该省博物馆在本省两馆合计中的占比越高。
                </text>
                <text x="13" y={(CHART.rowTop + CHART.rowTop + CHART.rowGap * 8) / 2} textAnchor="middle" transform={`rotate(-90 13 ${(CHART.rowTop + CHART.rowTop + CHART.rowGap * 8) / 2})`} className="axis-title axis-title--y">
                  省份
                </text>
                <text x="970" y="32" textAnchor="end" className="diff-head">
                  馆藏份额 − 客流份额
                </text>
              </g>

              {rows.map((row, index) => {
                const y = CHART.rowTop + index * CHART.rowGap;
                const active = province === row.province;
                const hovered = hoveredProvince === row.province;
                const dimmed = Boolean(province && !active);
                const xCollection =
                  row.collectionShare === null ? null : shareX(row.collectionShare);
                const xTraffic =
                  row.trafficShare === null ? null : shareX(row.trafficShare);
                const labelsClose =
                  xCollection !== null &&
                  xTraffic !== null &&
                  Math.abs(xCollection - xTraffic) < 124;
                const provinceName =
                  PROVINCE_SHORT[row.province] ?? row.province;
                const museumColor = getMuseumColor(row.provincialMuseum.id);
                const museumSoft = getMuseumSoftColor(row.provincialMuseum.id);

                return (
                  <g
                    key={row.province}
                    className={`dumbbell-row ${active ? 'is-active' : ''} ${
                      hovered ? 'is-hovered' : ''
                    } ${dimmed ? 'is-dimmed' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    aria-label={`${provinceName}，省博馆藏份额 ${formatShare(
                      row.collectionShare,
                    )}，客流份额 ${formatShare(row.trafficShare)}，点击${
                      active ? '取消聚焦' : '聚焦该省'
                    }`}
                    onMouseEnter={() => showRowHover(row, index)}
                    onMouseLeave={clearRowHover}
                    onFocus={() => showRowHover(row, index)}
                    onBlur={clearRowHover}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleProvince(row);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleProvince(row);
                      }
                    }}
                  >
                    {(active || hovered) && (
                      <rect
                        x="18"
                        y={y - 21}
                        width="964"
                        height="42"
                        rx="5"
                        fill={museumSoft}
                        stroke={active ? MUSEUM_SELECTED_GOLD : museumColor}
                        strokeWidth={active ? 2 : 1.2}
                      />
                    )}
                    <rect
                      x="21"
                      y={y - 8}
                      width="4"
                      height="16"
                      rx="2"
                      fill={museumColor}
                      aria-hidden="true"
                    />
                    <text x="34" y={y + 4.5} className="province-row-label">
                      {provinceName}
                    </text>
                    <line
                      x1={xCollection ?? shareX(0)}
                      x2={xTraffic ?? shareX(0)}
                      y1={y}
                      y2={y}
                      className="dumbbell-connector"
                    />
                    {xCollection !== null && (
                      <>
                        <circle
                          cx={xCollection}
                          cy={y}
                          r="11"
                          fill="none"
                          stroke={museumColor}
                          strokeWidth="1.6"
                          opacity={dimmed ? 0.25 : 0.9}
                          pointerEvents="none"
                        />
                        <circle
                          cx={xCollection}
                          cy={y}
                          r="7.5"
                          className="marker-dot marker-dot--collection"
                        />
                      </>
                    )}
                    {xTraffic !== null && (
                      <>
                        <rect
                          x={xTraffic - 9.5}
                          y={y - 9.5}
                          width="19"
                          height="19"
                          rx="3"
                          fill="none"
                          stroke={museumColor}
                          strokeWidth="1.6"
                          opacity={dimmed ? 0.25 : 0.9}
                          pointerEvents="none"
                        />
                        <rect
                          x={xTraffic - 6.5}
                          y={y - 6.5}
                          width="13"
                          height="13"
                          rx="1.5"
                          className="marker-square marker-square--traffic"
                        />
                      </>
                    )}

                    {xCollection !== null && (
                      <text
                        x={xCollection}
                        y={labelsClose ? y - 11 : y - 12}
                        textAnchor="middle"
                        className="dot-value dot-value--collection"
                      >
                        馆藏 {formatShare(row.collectionShare)}
                      </text>
                    )}
                    {xTraffic !== null && (
                      <text
                        x={xTraffic}
                        y={labelsClose ? y + 19 : y + 20}
                        textAnchor="middle"
                        className="dot-value dot-value--traffic"
                      >
                        客流 {formatShare(row.trafficShare)}
                      </text>
                    )}
                    <text
                      x="970"
                      y={y + 4.5}
                      textAnchor="end"
                      className={`diff-value ${
                        (row.difference ?? 0) >= 0 ? 'is-positive' : 'is-negative'
                      }`}
                    >
                      {formatPoints(row.difference)}
                    </text>
                  </g>
                );
              })}
            </svg>
            {hoveredRow && hoverTip && (
              <div
                className="m2-tooltip"
                role="tooltip"
                style={{ left: `${hoverTip.x}px`, top: `${hoverTip.y}px` }}
              >
                <strong>{hoveredRow.province}</strong>
                <dl>
                  <div><dt>馆藏份额</dt><dd>{formatShare(hoveredRow.collectionShare)}</dd></div>
                  <div><dt>客流份额</dt><dd>{formatShare(hoveredRow.trafficShare)}</dd></div>
                  <div><dt>差值</dt><dd>{formatPoints(hoveredRow.difference)}</dd></div>
                </dl>
              </div>
            )}
          </div>

          <div className="m2-formula" aria-label="计算方式与口径">
            <div className="m2-formula-head">
              <b>计算方式与口径</b>
              <button type="button" className="text-link" onClick={onExplain}>
                查看口径 <ArrowUpRight size={13} />
              </button>
            </div>
            <p><b>馆藏份额</b> = 省博馆藏数量 ÷ 本省两馆馆藏数量之和 × 100%</p>
            <p><b>客流份额</b> = 省博客流量 ÷ 本省两馆客流量之和 × 100%</p>
            <p><b>差值</b> = 馆藏份额 − 客流份额，单位为百分点（pt）</p>
            <p className="m2-formula-note">
              差值为正值表示馆藏份额高于客流份额，负值表示客流份额高于馆藏份额。
            </p>
          </div>
        </Panel>

        <aside className="m2-aside">
          <Panel
            className="ledger-panel"
            title="分省明细"
            eyebrow="PROVINCE LEDGER"
            actions={
              province ? (
                <button
                  type="button"
                  className="clear-focus"
                  onClick={() => onProvince(null)}
                >
                  清除聚焦
                </button>
              ) : (
                <span className="panel-mini-count">点击行聚焦</span>
              )
            }
          >
            <div className="ledger-head" aria-hidden="true">
              <span>省份</span>
              <span>馆藏份额</span>
              <span>客流份额</span>
              <span>差值（百分点）</span>
            </div>
            <div className="ledger-list">
              {rows.map((row, index) => {
                const active = province === row.province;
                const museumColor = getMuseumColor(row.provincialMuseum.id);
                const museumInk = getMuseumInkColor(row.provincialMuseum.id);
                const rowStyle = {
                  '--museum-color': museumColor,
                  '--museum-ink': museumInk,
                  '--museum-soft': getMuseumSoftColor(row.provincialMuseum.id),
                } as CSSProperties;
                return (
                  <button
                    type="button"
                    key={row.province}
                    className={`ledger-row ${active ? 'is-active' : ''} ${hoveredProvince === row.province ? 'is-hovered' : ''}`.trim()}
                    style={rowStyle}
                    onClick={() => handleProvince(row)}
                    onMouseEnter={() => showRowHover(row, index)}
                    onMouseLeave={clearRowHover}
                    aria-pressed={active}
                  >
                    <span className="ledger-province">
                      <i
                        className="ledger-bar museum-color-bar"
                        style={{ background: museumColor }}
                        aria-hidden="true"
                      />
                      {PROVINCE_SHORT[row.province]}
                    </span>
                    <span>{formatShare(row.collectionShare)}</span>
                    <span>{formatShare(row.trafficShare)}</span>
                    <span
                      className={`ledger-diff ${
                        (row.difference ?? 0) >= 0 ? 'is-positive' : 'is-negative'
                      }`}
                    >
                      {formatPoints(row.difference)}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedRow ? (
              <div
                className="province-detail"
                aria-live="polite"
                style={{
                  '--museum-color': getMuseumColor(selectedRow.provincialMuseum.id),
                  '--museum-ink': getMuseumInkColor(selectedRow.provincialMuseum.id),
                  '--museum-soft': getMuseumSoftColor(selectedRow.provincialMuseum.id),
                } as CSSProperties}
              >
                <div className="province-detail-head">
                  <div>
                    <p className="panel-eyebrow">FOCUSED PROVINCE</p>
                    <h3 style={{ color: getMuseumInkColor(selectedRow.provincialMuseum.id) }}>{selectedRow.province}</h3>
                  </div>
                  <span className="difference-badge">
                    差值 {formatPoints(selectedRow.difference)}
                  </span>
                </div>
                <div className="province-museum-row">
                  <span className="mini-role"><i className="role-swatch" style={{ background: getMuseumColor(selectedRow.provincialMuseum.id) }} />省博</span>
                  <b style={{ color: getMuseumInkColor(selectedRow.provincialMuseum.id) }}>{selectedRow.provincialMuseum.shortName}</b>
                  <span className="province-value">
                    藏 {formatCount(selectedRow.provincialMuseum.annual.find((item) => item.year === year)?.collections ?? null)}
                  </span>
                  <span className="province-value">
                    客 {formatNumber(selectedRow.provincialMuseum.annual.find((item) => item.year === year)?.traffic ?? null, 1)}
                  </span>
                </div>
                <div className="province-museum-row">
                  <span className="mini-role"><i className="role-swatch" style={{ background: getMuseumColor(selectedRow.specialMuseum.id) }} />特色</span>
                  <b style={{ color: getMuseumInkColor(selectedRow.specialMuseum.id) }}>{selectedRow.specialMuseum.shortName}</b>
                  <span className="province-value">藏 {formatCount(recordFor(dataset, selectedRow.specialMuseum.id, year)?.collections ?? null)}</span>
                  <span className="province-value">客 {formatNumber(recordFor(dataset, selectedRow.specialMuseum.id, year)?.traffic ?? null, 1)}</span>
                </div>
                <div className="province-detail-foot">
                  <p>
                    馆藏份额 <b>{formatShare(selectedRow.collectionShare)}</b> · 客流份额{' '}
                    <b>{formatShare(selectedRow.trafficShare)}</b>
                  </p>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() =>
                      onOpenMuseum(selectedRow.provincialMuseum.id)
                    }
                  >
                    打开省博档案 <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="province-detail province-detail--empty">
                <div className="m2-overview">
                  <div>
                    <span>馆藏份额较高</span>
                    <b>{collectionAbove} 省</b>
                  </div>
                  <div>
                    <span>客流份额较高</span>
                    <b>{trafficAbove} 省</b>
                  </div>
                  <div className="m2-overview-range">
                    <span>差值范围</span>
                    <b>
                      {differenceRange
                        ? `${formatPoints(differenceRange[0])} — ${formatPoints(differenceRange[1])}`
                        : '—'}
                    </b>
                  </div>
                </div>
                <p className="panel-eyebrow">HOW TO READ</p>
                <h3>两点之间的距离</h3>
                <p>
                  点选省份可聚焦，重复点击或点击图表空白处恢复；悬停行可查看该省馆藏份额、客流份额与差值。
                </p>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
