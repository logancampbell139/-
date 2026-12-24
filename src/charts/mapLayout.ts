import type { Dataset, MetricKey, Museum } from '../data/types';
import { metricValue, recordFor } from '../data/model';
import { clamp } from '../lib/format';
import provincesData from '../data/map/provinces.json';
import riverData from '../data/map/yellow-river.json';

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 620;
export const MAP_PADDING = { left: 18, right: 18, top: 22, bottom: 22 };
export const MAP_INSET = MAP_PADDING;

type Position = [number, number];
type Ring = Position[];
type PolygonCoords = Ring[];
type MultiPolygonCoords = PolygonCoords[];
type LineCoords = Position[];
type MultiLineCoords = LineCoords[];

interface Geometry {
  type: string;
  coordinates: unknown;
}

export interface MapProvince {
  province: string;
  short: string;
  iso: string;
  isYellowRiver: boolean;
  path: string;
  labelX: number | null;
  labelY: number | null;
}

export interface MapPoint {
  museum: Museum;
  trueX: number;
  trueY: number;
  x: number;
  y: number;
  r: number;
  value: number | null;
  moved: boolean;
  number: string;
}

const DEG = Math.PI / 180;
const ALBERS = {
  lambda0: 105 * DEG,
  phi0: 35 * DEG,
  phi1: 25 * DEG,
  phi2: 47 * DEG,
};

const albersN =
  (Math.sin(ALBERS.phi1) + Math.sin(ALBERS.phi2)) / 2;
const albersC =
  Math.cos(ALBERS.phi1) ** 2 + 2 * albersN * Math.sin(ALBERS.phi1);
const albersRho0 =
  Math.sqrt(albersC - 2 * albersN * Math.sin(ALBERS.phi0)) / albersN;

/** WGS84 lon/lat -> Albers equal-area conic (centered on 105E / 35N). */
function albersRaw(lon: number, lat: number): [number, number] {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  const rho =
    Math.sqrt(Math.max(0, albersC - 2 * albersN * Math.sin(phi))) / albersN;
  const theta = albersN * (lambda - ALBERS.lambda0);
  return [rho * Math.sin(theta), albersRho0 - rho * Math.cos(theta)];
}

function eachPosition(geometry: Geometry, visit: (lon: number, lat: number) => void) {
  const type = geometry.type;
  const coords = geometry.coordinates as
    | MultiPolygonCoords
    | PolygonCoords
    | MultiLineCoords
    | LineCoords;
  if (type === 'Polygon') {
    for (const ring of coords as PolygonCoords) {
      for (const pos of ring) visit(pos[0], pos[1]);
    }
  } else if (type === 'MultiPolygon') {
    for (const polygon of coords as MultiPolygonCoords) {
      for (const ring of polygon) {
        for (const pos of ring) visit(pos[0], pos[1]);
      }
    }
  } else if (type === 'LineString') {
    for (const pos of coords as LineCoords) visit(pos[0], pos[1]);
  } else if (type === 'MultiLineString') {
    for (const line of coords as MultiLineCoords) {
      for (const pos of line) visit(pos[0], pos[1]);
    }
  }
}

// Fit every projected province and river point into the same SVG viewport.
const fit = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const add = (lon: number, lat: number) => {
    const [x, y] = albersRaw(lon, lat);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  for (const feature of provincesData.features) {
    eachPosition(feature.geometry as Geometry, add);
  }
  for (const feature of riverData.features) {
    eachPosition(feature.geometry as Geometry, add);
  }
  const innerW = MAP_WIDTH - MAP_PADDING.left - MAP_PADDING.right;
  const innerH = MAP_HEIGHT - MAP_PADDING.top - MAP_PADDING.bottom;
  const scale = Math.min(innerW / (maxX - minX), innerH / (maxY - minY));
  const mapW = (maxX - minX) * scale;
  const mapH = (maxY - minY) * scale;
  const offsetX = MAP_PADDING.left + (innerW - mapW) / 2;
  const offsetY = MAP_PADDING.top + (innerH - mapH) / 2;
  return { minX, maxX, minY, maxY, scale, offsetX, offsetY };
})();

/** Shared projection for province boundaries, river and museum points. */
export function projectLonLat(lon: number, lat: number): { x: number; y: number } {
  const [rawX, rawY] = albersRaw(lon, lat);
  return {
    x: fit.offsetX + (rawX - fit.minX) * fit.scale,
    y: fit.offsetY + (fit.maxY - rawY) * fit.scale,
  };
}

function ringToPath(ring: Position[]): string {
  if (!ring.length) return '';
  return (
    ring
      .map(([lon, lat], index) => {
        const { x, y } = projectLonLat(lon, lat);
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

function polygonCoordsToPath(polygons: PolygonCoords[]): string {
  return polygons
    .map((polygon) =>
      polygon
        .map((ring) => ringToPath(ring))
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean)
    .join(' ');
}

function geometryToPath(geometry: Geometry): string {
  if (geometry.type === 'Polygon') {
    return polygonCoordsToPath([geometry.coordinates as PolygonCoords]);
  }
  if (geometry.type === 'MultiPolygon') {
    return polygonCoordsToPath(geometry.coordinates as MultiPolygonCoords);
  }
  return '';
}

function lineGeometryToPaths(geometry: Geometry): string[] {
  const lines =
    geometry.type === 'LineString'
      ? [geometry.coordinates as LineCoords]
      : geometry.type === 'MultiLineString'
        ? (geometry.coordinates as MultiLineCoords)
        : [];
  return lines
    .map((line) =>
      line
        .map(([lon, lat], index) => {
          const { x, y } = projectLonLat(lon, lat);
          return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' '),
    )
    .filter(Boolean);
}

function toMapProvince(feature: (typeof provincesData.features)[number]): MapProvince {
  const label = Array.isArray(feature.label)
    ? projectLonLat(feature.label[0], feature.label[1])
    : null;
  return {
    province: feature.province,
    short: feature.short,
    iso: feature.iso,
    isYellowRiver: Boolean(feature.isYellowRiver),
    path: geometryToPath(feature.geometry as Geometry),
    labelX: label?.x ?? null,
    labelY: label?.y ?? null,
  };
}

export const MAP_PROVINCES: MapProvince[] = provincesData.features
  .filter((feature) => feature.isYellowRiver)
  .map(toMapProvince);

export const MAP_BACKGROUND_PROVINCES: MapProvince[] = provincesData.features
  .filter((feature) => !feature.isYellowRiver)
  .map(toMapProvince);

export const RIVER_PATHS: string[] = riverData.features.flatMap((feature) =>
  lineGeometryToPaths(feature.geometry as Geometry),
);

// Label placement on the northern bend of the Yellow River.
const riverLabel = projectLonLat(109.4, 41.0);
export const RIVER_LABEL = { x: riverLabel.x, y: riverLabel.y };

export const MAP_SOURCE = {
  provinces: provincesData.source,
  river: riverData.source,
  crs: 'WGS84',
  projection: 'Albers 等积圆锥投影（中心经线 105°E，标准纬线 25°N / 47°N）',
};

export function projectPosition(museum: Museum): { x: number; y: number } {
  return projectLonLat(museum.lng, museum.lat);
}

export function buildMapPoints(
  dataset: Dataset,
  year: number,
  metric: MetricKey,
): MapPoint[] {
  const rows = dataset.museums.map((museum) => {
    const projected = projectPosition(museum);
    return {
      museum,
      trueX: projected.x,
      trueY: projected.y,
      x: projected.x,
      y: projected.y,
      value: metricValue(recordFor(dataset, museum.id, year), metric),
      r: 4,
      moved: false,
      number: museum.id.replace(/^B/, ''),
    };
  });

  const values = rows
    .map((row) => row.value)
    .filter((value): value is number => value !== null);
  const maxValue = values.length ? Math.max(...values) : 1;

  for (const row of rows) {
    // 视觉半径按 √值映射；最小视觉半径 2.2 仅用于保持点位可见。
    row.r =
      row.value === null
        ? 3
        : clamp(28 * Math.sqrt(Math.max(row.value, 0) / maxValue), 2.2, 28);
  }

  // 简单斥力避让；重叠点位会被推开，绘制时保留回连引线。
  for (let iteration = 0; iteration < 64; iteration += 1) {
    let changed = false;
    for (let i = 0; i < rows.length; i += 1) {
      for (let j = i + 1; j < rows.length; j += 1) {
        const a = rows[i];
        const b = rows[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 0.001;
        const minimum = a.r + b.r + 4;
        if (distance < minimum) {
          const push = Math.min((minimum - distance) * 0.54, 3.5);
          const ux = dx / distance;
          const uy = dy / distance;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          changed = true;
        }
      }
    }
    for (const row of rows) {
      row.x = clamp(row.x, MAP_PADDING.left + 14, MAP_WIDTH - MAP_PADDING.right - 14);
      row.y = clamp(row.y, MAP_PADDING.top + 14, MAP_HEIGHT - MAP_PADDING.bottom - 14);
    }
    if (!changed) break;
  }

  for (const row of rows) {
    row.moved = Math.hypot(row.x - row.trueX, row.y - row.trueY) > 1.2;
  }

  return rows;
}
