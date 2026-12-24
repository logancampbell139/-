import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { Dataset, MetricKey, Museum, MuseumRole } from '../data/types';
import { METRICS, ROLE_META, metricValue, recordFor, yoyPercent } from '../data/model';
import { formatChange, formatCount, formatNumber } from '../lib/format';
import provincesData from '../data/map/provinces.json';
import riverData from '../data/map/yellow-river.json';

interface ProvinceProperties {
  adcode: string;
  province: string;
  short: string;
  iso: string;
  isYellowRiver: boolean;
  label: [number, number] | null;
}

interface RawProvinceFeature {
  adcode: string;
  province: string;
  short: string;
  iso: string;
  isYellowRiver: boolean;
  label: number[] | null;
  geometry: Geometry;
}

type MuseumMarker = L.Marker & {
  __province?: string;
  __role?: MuseumRole;
};

export interface ChinaMapProps {
  dataset: Dataset;
  year: number;
  metric: MetricKey;
  province: string | null;
  hoveredId: string | null;
  selectedMuseumId?: string | null;
  focusRequest?: { id: string; nonce: number } | null;
  onHover: (museumId: string | null) => void;
  onProvince: (province: string | null) => void;
  onOpenMuseum: (museumId: string) => void;
  onSelectMuseum?: (museumId: string | null) => void;
  onZoomChange?: (ratio: number) => void;
}

const PROVINCE_FEATURES: Array<Feature<Geometry, ProvinceProperties>> = (
  provincesData.features as unknown as RawProvinceFeature[]
).map((item) => ({
  type: 'Feature',
  properties: {
    adcode: item.adcode,
    province: item.province,
    short: item.short,
    iso: item.iso,
    isYellowRiver: item.isYellowRiver,
    label: Array.isArray(item.label) ? [item.label[0], item.label[1]] : null,
  },
  geometry: item.geometry,
}));

const KEY_FEATURES = PROVINCE_FEATURES.filter(
  (feature) => feature.properties.isYellowRiver,
);
const BACKGROUND_FEATURES = PROVINCE_FEATURES.filter(
  (feature) => !feature.properties.isYellowRiver,
);

const KEY_FC: FeatureCollection<Geometry, ProvinceProperties> = {
  type: 'FeatureCollection',
  features: KEY_FEATURES,
};
const BACKGROUND_FC: FeatureCollection<Geometry, ProvinceProperties> = {
  type: 'FeatureCollection',
  features: BACKGROUND_FEATURES,
};

const RIVER_FEATURES: Array<Feature<Geometry>> = riverData.features.map(
  (feature) => ({
    type: 'Feature',
    properties: {},
    geometry: feature.geometry as unknown as Geometry,
  }),
);
const RIVER_FC: FeatureCollection<Geometry> = {
  type: 'FeatureCollection',
  features: RIVER_FEATURES,
};

function visitPositions(
  geometry: Geometry,
  visit: (lon: number, lat: number) => void,
) {
  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) {
      for (const position of ring) visit(position[0], position[1]);
    }
  } else if (geometry.type === 'MultiPolygon') {
    for (const polygon of geometry.coordinates) {
      for (const ring of polygon) {
        for (const position of ring) visit(position[0], position[1]);
      }
    }
  } else if (geometry.type === 'MultiLineString') {
    for (const line of geometry.coordinates) {
      for (const position of line) visit(position[0], position[1]);
    }
  }
}

// National initial view: all 34 province-level divisions, excluding only the
// far-south reefs/islands (latitude < 18°N) from the zoom-fit calculation. The
// full geometry remains in the layers and can be explored by panning south.
const NATIONAL_BOUNDS = (() => {
  const bounds = L.latLngBounds([]);
  for (const feature of PROVINCE_FEATURES) {
    visitPositions(feature.geometry, (lon, lat) => {
      if (lat >= 18.0) bounds.extend([lat, lon]);
    });
  }
  return bounds;
})();

const FULL_BOUNDS = (() => {
  const bounds = L.latLngBounds([]);
  for (const feature of PROVINCE_FEATURES) {
    visitPositions(feature.geometry, (lon, lat) => {
      bounds.extend([lat, lon]);
    });
  }
  return bounds;
})();

const RIVER_LABEL_POS: L.LatLngExpression = [41.0, 109.4];

const NUM_COLORS = {
  backgroundFill: '#F4ECDD',
  backgroundStroke: '#C9BBA4',
  keyFill: '#3F7064',
  keyStroke: '#245148',
  keyHoverFill: '#4A7D70',
  keyHoverStroke: '#1F4B42',
  selectedFill: '#2C5B51',
  selectedStroke: '#D7A444',
};

function backgroundStyle(): L.PathOptions {
  return {
    pane: 'provinceBgPane',
    interactive: false,
    fillColor: NUM_COLORS.backgroundFill,
    fillOpacity: 0.16,
    color: NUM_COLORS.backgroundStroke,
    weight: 0.8,
    opacity: 0.95,
    lineJoin: 'round',
  };
}

function keyProvinceStyle(province: string, selected: string | null): L.PathOptions {
  const active = province === selected;
  return {
    pane: 'provinceKeyPane',
    fillColor: active ? NUM_COLORS.selectedFill : NUM_COLORS.keyFill,
    fillOpacity: active ? 0.68 : 0.48,
    color: active ? NUM_COLORS.selectedStroke : NUM_COLORS.keyStroke,
    weight: active ? 2.5 : 1.55,
    opacity: 1,
    lineJoin: 'round',
  };
}

function keyHoverStyle(): L.PathOptions {
  return {
    fillColor: NUM_COLORS.keyHoverFill,
    fillOpacity: 0.97,
    color: NUM_COLORS.keyHoverStroke,
    weight: 1.6,
  };
}

const MUSEUM_GLYPH =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 4l9 6M4 10h16M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M2 10h20"/></svg>';

function createMuseumIcon(museum: Museum, size: number, dimmed: boolean) {
  const color = ROLE_META[museum.role].color;
  return L.divIcon({
    className: `museum-marker museum-marker--${museum.role}${dimmed ? ' is-dimmed' : ''}`,
    html: `<div class="museum-badge" style="--marker-size:${size}px;--marker-color:${color}">${MUSEUM_GLYPH}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function museumTooltipHtml(
  museum: Museum,
  record: ReturnType<typeof recordFor>,
  value: number | null,
  year: number,
  metric: MetricKey,
) {
  const meta = METRICS[metric];
  const valueText =
    value === null ? '—' : `${formatNumber(value, meta.digits)} ${meta.unit}`;
  return `<div class="museum-map-tip">
    <div class="museum-map-tip__head">
      <i style="background:${ROLE_META[museum.role].color}"></i>
      <strong>${museum.shortName}</strong>
      <small>${museum.provinceShort}</small>
    </div>
    <div class="museum-map-tip__value">${year} 年 · ${meta.label} <b>${valueText}</b></div>
    <div class="museum-map-tip__hint">${record?.grade || '等级未载'} · 点击查看详情</div>
  </div>`;
}

function addPopupStat(
  container: HTMLElement,
  label: string,
  value: string,
  unit?: string,
) {
  const item = document.createElement('div');
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  if (unit) {
    const small = document.createElement('small');
    small.textContent = ` ${unit}`;
    dd.appendChild(small);
  }
  item.appendChild(dt);
  item.appendChild(dd);
  container.appendChild(item);
}

function buildMuseumPopup(
  museum: Museum,
  record: ReturnType<typeof recordFor>,
  year: number,
  yoyTraffic: number | null,
  yoyCollections: number | null,
  onOpen: (museumId: string) => void,
) {
  const root = document.createElement('div');
  root.className = 'museum-popup';

  const kicker = document.createElement('p');
  kicker.className = 'museum-popup-kicker';
  kicker.innerHTML = `<i style="background:${ROLE_META[museum.role].color}"></i>${museum.province} · ${ROLE_META[museum.role].label} · ${record?.grade || '等级未载'}`;

  const heading = document.createElement('h3');
  heading.textContent = museum.fullName;

  const sub = document.createElement('p');
  sub.className = 'museum-popup-sub';
  sub.textContent = `${museum.shortName} · ${year} 年`;

  const stats = document.createElement('dl');
  stats.className = 'museum-popup-grid';
  addPopupStat(stats, '馆藏数量', formatCount(record?.collections), '件/套');
  addPopupStat(stats, '馆藏同比', formatChange(yoyCollections));
  addPopupStat(stats, '年客流量', formatNumber(record?.traffic, 1), '万人次');
  addPopupStat(stats, '客流同比', formatChange(yoyTraffic));

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'museum-popup-link';
  button.textContent = '查看单馆档案';
  button.setAttribute('aria-label', `查看${museum.fullName}单馆档案`);
  button.addEventListener('click', () => onOpen(museum.id));

  root.append(kicker, heading, sub, stats, button);
  return root;
}

function addPane(map: L.Map, name: string, zIndex: number) {
  const pane = map.createPane(name);
  pane.style.zIndex = String(zIndex);
  return pane;
}

export function ChinaMap({
  dataset,
  year,
  metric,
  province,
  hoveredId,
  selectedMuseumId = null,
  focusRequest = null,
  onHover,
  onProvince,
  onOpenMuseum,
  onSelectMuseum,
  onZoomChange,
}: ChinaMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestRef = useRef<ChinaMapProps>({
    dataset,
    year,
    metric,
    province,
    hoveredId,
    selectedMuseumId,
    focusRequest,
    onHover,
    onProvince,
    onOpenMuseum,
    onSelectMuseum,
    onZoomChange,
  });
  latestRef.current = {
    dataset,
    year,
    metric,
    province,
    hoveredId,
    selectedMuseumId,
    focusRequest,
    onHover,
    onProvince,
    onOpenMuseum,
    onSelectMuseum,
    onZoomChange,
  };
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const baseZoomRef = useRef(4);

  const mapRef = useRef<L.Map | null>(null);
  const keyLayerRef = useRef<L.GeoJSON | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const highlightRef = useRef<L.LayerGroup | null>(null);
  const labelsRef = useRef<Map<string, HTMLElement>>(new Map());
  const markersRef = useRef<Map<string, MuseumMarker>>(new Map());
  const markerDataRef = useRef<Map<string, { museum: Museum; size: number }>>(
    new Map(),
  );
  const resetRef = useRef<() => void>(() => {});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 0,
      maxZoom: 20,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      doubleClickZoom: false,
      wheelPxPerZoomLevel: 90,
      wheelDebounceTime: 30,
      maxBoundsViscosity: 0.7,
      worldCopyJump: false,
    });
    mapRef.current = map;
    container.dataset.m1Map = 'true';

    const syncMapState = () => {
      const center = map.getCenter();
      const base = baseZoomRef.current || map.getZoom();
      const ratio = Math.min(4, Math.max(1, 2 ** (map.getZoom() - base)));
      container.dataset.zoom = map.getZoom().toFixed(2);
      container.dataset.zoomRatio = ratio.toFixed(2);
      container.dataset.center = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
      container.dataset.mode = 'leaflet';
      latestRef.current.onZoomChange?.(ratio);
    };
    map.on('zoomend moveend', syncMapState);

    addPane(map, 'provinceBgPane', 410);
    addPane(map, 'provinceKeyPane', 415);
    addPane(map, 'riverPane', 425);
    addPane(map, 'labelPane', 435);
    addPane(map, 'highlightPane', 620);

    map.setMaxBounds(FULL_BOUNDS.pad(0.35));

    L.geoJSON(BACKGROUND_FC, {
      pane: 'provinceBgPane',
      interactive: false,
      style: backgroundStyle,
    }).addTo(map);

    function applyKeyStyles() {
      keyLayerRef.current?.setStyle((feature) => {
        const props = feature?.properties as ProvinceProperties | undefined;
        return keyProvinceStyle(
          props?.province ?? '',
          latestRef.current.province,
        );
      });
    }

    const keyLayer = L.geoJSON(KEY_FC, {
      pane: 'provinceKeyPane',
      style: (feature) => {
        const props = feature?.properties as ProvinceProperties;
        return keyProvinceStyle(props.province, latestRef.current.province);
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties as ProvinceProperties;
        const path = layer as L.Path;
        layer.on('click', (event) => {
          L.DomEvent.stopPropagation(event);
          if (latestRef.current.province !== props.province) {
            latestRef.current.onProvince(props.province);
          }
        });
        layer.on('mouseover', () => {
          if (latestRef.current.province !== props.province) {
            path.setStyle(keyHoverStyle());
          }
        });
        layer.on('mouseout', () => {
          path.setStyle(keyProvinceStyle(props.province, latestRef.current.province));
        });
        layer.on('add', () => {
          const element = path.getElement() as SVGElement | null;
          if (!element) return;
          element.dataset.province = props.province;
          element.setAttribute('role', 'button');
          element.setAttribute('tabindex', '0');
          element.setAttribute('aria-label', `${props.short}，点击高亮该省`);
          element.addEventListener('keydown', (event) => {
            const keyboardEvent = event as KeyboardEvent;
            if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
              keyboardEvent.preventDefault();
              if (latestRef.current.province !== props.province) {
                latestRef.current.onProvince(props.province);
              }
            }
          });
        });
      },
    }).addTo(map);
    keyLayerRef.current = keyLayer;

    // Key-province labels, placed at their prepared label coordinates.
    for (const feature of KEY_FEATURES) {
      const props = feature.properties;
      if (!props.label) continue;
      const el = document.createElement('span');
      el.className = 'province-map-label';
      el.textContent = props.short;
      el.dataset.province = props.province;
      labelsRef.current.set(props.province, el);
      L.marker([props.label[1], props.label[0]], {
        pane: 'labelPane',
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: 'province-label-marker',
          html: el,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }).addTo(map);
    }

    // Yellow River as an independent layer in its own pane.
    L.geoJSON(RIVER_FC, {
      pane: 'riverPane',
      interactive: false,
      style: {
        color: '#A9681E',
        weight: 8,
        opacity: 0.22,
        lineCap: 'round',
        lineJoin: 'round',
      },
    }).addTo(map);
    L.geoJSON(RIVER_FC, {
      pane: 'riverPane',
      interactive: false,
      style: {
        color: '#DD8D2B',
        weight: 3,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
      },
    }).addTo(map);
    L.geoJSON(RIVER_FC, {
      pane: 'riverPane',
      interactive: false,
      style: {
        color: '#FFE9B8',
        weight: 0.8,
        opacity: 0.55,
        dashArray: '1 8',
        lineCap: 'butt',
      },
    }).addTo(map);

    const riverLabel = document.createElement('span');
    riverLabel.className = 'river-map-label';
    riverLabel.textContent = '黄河干流';
    L.marker(RIVER_LABEL_POS, {
      pane: 'labelPane',
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: 'river-label-marker',
        html: riverLabel,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      }),
    }).addTo(map);

    highlightRef.current = L.layerGroup().addTo(map);

    L.control
      .zoom({
        position: 'topright',
        zoomInTitle: '放大地图',
        zoomOutTitle: '缩小地图',
      })
      .addTo(map);

    L.control
      .scale({
        position: 'bottomleft',
        imperial: false,
        metric: true,
        maxWidth: 130,
      })
      .addTo(map);

    const fitNational = () => {
      map.invalidateSize();
      map.setMinZoom(0);
      map.setMaxZoom(20);
      map.fitBounds(NATIONAL_BOUNDS, {
        padding: L.point(18, 18),
        animate: false,
      });
      const base = map.getZoom();
      baseZoomRef.current = base;
      map.setMinZoom(base);
      map.setMaxZoom(base + 2);
      syncMapState();
    };
    resetRef.current = () => {
      map.closePopup();
      latestRef.current.onSelectMuseum?.(null);
      fitNational();
    };

    const ResetControl = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const bar = L.DomUtil.create(
          'div',
          'leaflet-bar leaflet-control map-reset-control',
        );
        const button = L.DomUtil.create(
          'button',
          'map-reset-button',
          bar,
        ) as HTMLButtonElement;
        button.type = 'button';
        button.textContent = '全国视图';
        button.title = '恢复全国视图';
        button.setAttribute('aria-label', '恢复全国视图');
        L.DomEvent.disableClickPropagation(bar as HTMLElement);
        L.DomEvent.disableScrollPropagation(bar as HTMLElement);
        L.DomEvent.on(button, 'click', (event) => {
          L.DomEvent.stop(event);
          resetRef.current();
        });
        return bar;
      },
    });
    new ResetControl().addTo(map);

    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 48,
      disableClusteringAtZoom: 5,
      spiderfyOnMaxZoom: false,
      zoomToBoundsOnClick: true,
      removeOutsideVisibleBounds: true,
      iconCreateFunction: (markerCluster) => {
        const children = markerCluster.getAllChildMarkers() as MuseumMarker[];
        const total = children.length;
        const provincial = children.filter(
          (child) => child.__role === 'provincial',
        ).length;
        const selected = latestRef.current.province;
        const dimmed = Boolean(
          selected && children.every((child) => child.__province !== selected),
        );
        const size = total >= 10 ? 56 : total >= 6 ? 50 : 44;
        const split = total ? (provincial / total) * 360 : 0;
        const ring = `conic-gradient(${ROLE_META.provincial.color} 0deg ${split}deg, ${ROLE_META.special.color} ${split}deg 360deg)`;
        return L.divIcon({
          className: `museum-cluster-wrap${dimmed ? ' is-dimmed' : ''}`,
          html: `<div class="museum-cluster" style="--cluster-ring:${ring}" title="${total} 家博物馆，点击放大"><span>${total}</span></div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
      },
    });
    clusterRef.current = cluster;
    map.addLayer(cluster);

    map.on('click', () => {
      if (latestRef.current.province) latestRef.current.onProvince(null);
      latestRef.current.onSelectMuseum?.(null);
    });
    map.on('dblclick', () => resetRef.current());

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (map.getContainer().querySelector('.leaflet-popup')) {
        map.closePopup();
        latestRef.current.onSelectMuseum?.(null);
      }
    };
    document.addEventListener('keydown', handleEscape);

    fitNational();
    const raf = window.requestAnimationFrame(fitNational);
    const settleTimer = window.setTimeout(fitNational, 90);

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      observer.disconnect();
      document.removeEventListener('keydown', handleEscape);
      cluster.clearLayers();
      markerDataRef.current.clear();
      markersRef.current.clear();
      labelsRef.current.clear();
      keyLayerRef.current = null;
      clusterRef.current = null;
      highlightRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // Map instance is created once; data layers update in the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild clustered museum markers when year or metric changes.
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;
    cluster.clearLayers();
    markersRef.current.clear();
    markerDataRef.current.clear();
    map.closePopup();

    const meta = METRICS[metric];
    const rows = dataset.museums.map((museum) => {
      const record = recordFor(dataset, museum.id, year);
      const value = record ? metricValue(record, metric) : null;
      return { museum, record, value };
    });
    const maxValue = Math.max(1, ...rows.map((row) => row.value ?? 0));

    for (const row of rows) {
      const { museum, record, value } = row;
      const size =
        value === null
          ? 28
          : Math.round(28 + 14 * Math.sqrt(Math.max(value, 0) / maxValue));
      const dimmed = Boolean(
        latestRef.current.province &&
          latestRef.current.province !== museum.province,
      );
      const marker = L.marker([museum.lat, museum.lng], {
        icon: createMuseumIcon(museum, size, dimmed),
        title: `${museum.shortName} · ${museum.fullName}`,
        riseOnHover: true,
        keyboard: true,
      }) as MuseumMarker;
      marker.__province = museum.province;
      marker.__role = museum.role;

      marker.bindTooltip(
        museumTooltipHtml(museum, record, value, year, metric),
        {
          direction: 'top',
          offset: L.point(0, -(size / 2 + 2)),
          opacity: 1,
          className: 'museum-map-tooltip',
        },
      );
      const previousRecord =
        year > 2021 ? recordFor(dataset, museum.id, year - 1) : null;
      const yoyTraffic = yoyPercent(record?.traffic ?? null, previousRecord?.traffic ?? null);
      const yoyCollections = yoyPercent(
        record?.collections ?? null,
        previousRecord?.collections ?? null,
      );
      marker.bindPopup(
        buildMuseumPopup(museum, record, year, yoyTraffic, yoyCollections, (id) =>
          latestRef.current.onOpenMuseum(id),
        ),
        {
          className: 'museum-detail-popup',
          maxWidth: 280,
          minWidth: 248,
          offset: L.point(0, -size / 2),
          autoPanPadding: L.point(24, 24),
        },
      );
      marker.on('mouseover', () => {
        marker.getElement()?.classList.add('is-hovered');
        latestRef.current.onHover(museum.id);
      });
      marker.on('mouseout', () => {
        marker.getElement()?.classList.remove('is-hovered');
        if (latestRef.current.hoveredId === museum.id) {
          latestRef.current.onHover(null);
        }
      });
      marker.on('click', () => {
        const nextProvince = museum.province;
        if (latestRef.current.province !== nextProvince) {
          latestRef.current.onProvince(nextProvince);
        }
        latestRef.current.onSelectMuseum?.(museum.id);
      });
      marker.on('popupopen', () => {
        latestRef.current.onSelectMuseum?.(museum.id);
      });
      marker.on('add', () => {
        const element = marker.getElement();
        if (!element) return;
        element.dataset.museumId = museum.id;
        element.setAttribute('role', 'button');
        element.setAttribute(
          'aria-label',
          `${museum.fullName}，${year} 年${meta.label}，点击查看详情`,
        );
      });

      cluster.addLayer(marker);
      markersRef.current.set(museum.id, marker);
      markerDataRef.current.set(museum.id, { museum, size });
    }
  }, [dataset, year, metric]);

  // Update province highlight, marker dimming and cluster icons.
  useEffect(() => {
    keyLayerRef.current?.setStyle((feature) => {
      const props = feature?.properties as ProvinceProperties | undefined;
      return keyProvinceStyle(props?.province ?? '', province);
    });
    labelsRef.current.forEach((element, name) => {
      element.classList.toggle('is-active', name === province);
      element.classList.toggle('is-dimmed', Boolean(province && name !== province));
    });

    const cluster = clusterRef.current;
    if (cluster) {
      markersRef.current.forEach((marker, id) => {
        const data = markerDataRef.current.get(id);
        if (!data) return;
        const dimmed = Boolean(province && data.museum.province !== province);
        marker.setIcon(createMuseumIcon(data.museum, data.size, dimmed));
      });
      cluster.refreshClusters();
    }
  }, [province]);

  // Ring/name highlight for the museum hovered or selected in map/directory.
  useEffect(() => {
    const layer = highlightRef.current;
    if (!layer) return;
    layer.clearLayers();
    hoveredElRef.current?.classList.remove('is-hovered', 'is-selected');
    hoveredElRef.current = null;
    const activeId = hoveredId ?? selectedMuseumId;
    if (!activeId) return;
    const museum = dataset.byId.get(activeId);
    if (!museum) return;

    const marker = markersRef.current.get(activeId);
    const markerElement = marker?.getElement() as HTMLElement | null | undefined;
    if (markerElement) {
      markerElement.classList.add('is-hovered');
      if (selectedMuseumId === activeId) markerElement.classList.add('is-selected');
      hoveredElRef.current = markerElement;
    }

    layer.addLayer(
      L.circleMarker([museum.lat, museum.lng], {
        pane: 'highlightPane',
        radius: 20,
        color: '#D7A444',
        weight: 2,
        opacity: 0.95,
        fillColor: '#F4D38A',
        fillOpacity: 0.12,
        interactive: false,
        className: 'museum-highlight-ring',
      }),
    );
    const label = document.createElement('div');
    label.className = 'map-focus-label';
    label.innerHTML = `<i style="background:${ROLE_META[museum.role].color}"></i>${museum.shortName}`;
    layer.addLayer(
      L.marker([museum.lat, museum.lng], {
        pane: 'highlightPane',
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: 'map-focus-label-wrap',
          html: label,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }),
    );

    if (selectedMuseumId === activeId) {
      const pin = document.createElement('div');
      pin.className = 'map-selected-pin';
      pin.innerHTML = `<span class="map-selected-pin__head">${MUSEUM_GLYPH}</span><i class="map-selected-pin__tail"></i>`;
      layer.addLayer(
        L.marker([museum.lat, museum.lng], {
          pane: 'highlightPane',
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'map-selected-pin-wrap',
            html: pin,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
        }),
      );
    }
  }, [hoveredId, selectedMuseumId, dataset]);

  // Locate a museum chosen from the directory, expand its cluster and open its card.
  useEffect(() => {
    if (!focusRequest) return;
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;
    const marker = markersRef.current.get(focusRequest.id);
    if (!marker) return;
    cluster.zoomToShowLayer(marker, () => {
      map.setView(marker.getLatLng(), Math.max(map.getZoom(), 5.75), {
        animate: false,
      });
      marker.openPopup();
    });
    // Only a new directory focus request should trigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  return <div ref={containerRef} className="china-map" aria-label="全国省级行政区交互地图" />;
}
