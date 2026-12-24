import { rawAnnual, rawBase, rawCollections } from './raw';
import collectionImages from './collection-images.json';
import collectionImageOverrides from './collection-image-overrides.json';
import type {
  AnnualRecord,
  AuditFinding,
  CollectionItem,
  Dataset,
  MetricKey,
  Museum,
  MuseumRole,
  MuseumYearPoint,
  ProvinceRow,
  Totals,
} from './types';

export const YEARS = [2021, 2022, 2023, 2024, 2025] as const;
export const DEFAULT_YEAR = 2025;
export const DEFAULT_MUSEUM_ID = 'B01';

export const PROVINCE_NAMES = [
  '青海省',
  '四川省',
  '甘肃省',
  '宁夏回族自治区',
  '内蒙古自治区',
  '陕西省',
  '山西省',
  '河南省',
  '山东省',
] as const;

export const PROVINCE_SHORT: Record<string, string> = {
  青海省: '青海',
  四川省: '四川',
  甘肃省: '甘肃',
  宁夏回族自治区: '宁夏',
  内蒙古自治区: '内蒙古',
  陕西省: '陕西',
  山西省: '山西',
  河南省: '河南',
  山东省: '山东',
};

/**
 * 角色与简称来自任务书的取样规则（每省第 1 家为省级综合馆、第 2 家为特色专题馆），
 * 不是 JSON 字段，也不能由“题材类型”可靠推出。
 * 映射以 ID 为键，避免馆名变更造成错配。
 */
export const MUSEUM_META: Record<
  string,
  { role: MuseumRole; shortName: string }
> = {
  B01: { role: 'provincial', shortName: '青海博' },
  B02: { role: 'special', shortName: '柳湾' },
  B03: { role: 'provincial', shortName: '川博' },
  B04: { role: 'special', shortName: '三星堆' },
  B05: { role: 'provincial', shortName: '甘博' },
  B06: { role: 'special', shortName: '临夏彩陶馆' },
  B07: { role: 'provincial', shortName: '宁夏博' },
  B08: { role: 'special', shortName: '西夏陵' },
  B09: { role: 'provincial', shortName: '内蒙博' },
  B10: { role: 'special', shortName: '河套' },
  B11: { role: 'provincial', shortName: '陕历博' },
  B12: { role: 'special', shortName: '秦陵' },
  B13: { role: 'provincial', shortName: '山西博' },
  B14: { role: 'special', shortName: '大同博' },
  B15: { role: 'provincial', shortName: '河南博' },
  B16: { role: 'special', shortName: '洛博' },
  B17: { role: 'provincial', shortName: '山东博' },
  B18: { role: 'special', shortName: '孔子博' },
};

export const ROLE_META = {
  provincial: {
    label: '省级综合馆',
    short: '省博',
    color: '#2F6F66',
    colorDark: '#1F4F48',
    colorSoft: '#DDEBE6',
  },
  special: {
    label: '特色专题馆',
    short: '特色馆',
    color: '#C8734A',
    colorDark: '#8A4428',
    colorSoft: '#F4E2D6',
  },
} as const;

export const METRICS: Record<
  MetricKey,
  {
    label: string;
    short: string;
    unit: string;
    field: keyof Pick<
      AnnualRecord,
      'traffic' | 'collections' | 'treasures'
    >;
    sourceField: string;
    digits: number;
  }
> = {
  traffic: {
    label: '年参观量',
    short: '客流',
    unit: '万人次',
    field: 'traffic',
    sourceField: '年参观量(万人次)',
    digits: 1,
  },
  collections: {
    label: '全部藏品',
    short: '馆藏',
    unit: '件/套',
    field: 'collections',
    sourceField: '全部藏品(件/套)',
    digits: 0,
  },
  treasures: {
    label: '珍贵文物',
    short: '珍贵文物',
    unit: '件/套',
    field: 'treasures',
    sourceField: '珍贵文物(件/套)',
    digits: 0,
  },
};

export class DatasetFatalError extends Error {
  findings: AuditFinding[];

  constructor(findings: AuditFinding[]) {
    super('数据文件结构校验失败，平台已停止读取以免展示错误数据。');
    this.name = 'DatasetFatalError';
    this.findings = findings;
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function numberOrNull(value: unknown): number | null {
  return isFiniteNumber(value) ? value : null;
}

function makeFinding(
  level: AuditFinding['level'],
  code: string,
  title: string,
  detail: string,
): AuditFinding {
  return { level, code, title, detail };
}

function normaliseAnnual(raw: (typeof rawAnnual)[number]): AnnualRecord {
  return {
    museumId: raw['博物馆ID'],
    museumName: raw['博物馆名称'],
    year: raw['年份'],
    traffic: numberOrNull(raw['年参观量(万人次)']),
    collections: numberOrNull(raw['全部藏品(件/套)']),
    treasures: numberOrNull(raw['珍贵文物(件/套)']),
    grade: String(raw['质量等级'] ?? ''),
    exhibitions: numberOrNull(raw['陈列展览(个)']),
    freeAdmission: String(raw['是否免费开放'] ?? ''),
  };
}

function normaliseCollections(): CollectionItem[] {
  const imageKey = (museumId: string, artifactName: string) =>
    `${museumId}::${artifactName.replace(/\s+/g, '').trim()}`;
  const imageByKey = new Map<string, string>();
  for (const image of collectionImages.images) {
    imageByKey.set(imageKey(image.museumId, image.artifactName), image.imagePath);
  }
  for (const image of collectionImageOverrides.images) {
    imageByKey.set(imageKey(image.museumId, image.artifactName), image.imagePath);
  }
  return rawCollections.map((row) => ({
    index: row['序号'],
    museumId: row['博物馆ID'],
    museumName: row['博物馆名称'],
    name: row['藏品名称'],
    type: row['文物类型'],
    era: row['文化类型/年代'],
    sourceUrl: row['来源URL'],
    accessDate: row['访问日期'],
    method: row['采集方式'],
    copyright: row['版权'],
    imagePath:
      imageByKey.get(imageKey(row['博物馆ID'], row['藏品名称'])) ?? null,
  }));
}

export function buildDataset(): Dataset {
  const findings: AuditFinding[] = [];
  const fatal: AuditFinding[] = [];

  if (rawBase.length !== 18) {
    fatal.push(
      makeFinding(
        'error',
        'BASE_COUNT',
        '基础信息记录数不符',
        `期望 18 家馆，实际 ${rawBase.length} 行。请检查「博物馆基础信息.json」。`,
      ),
    );
  }

  const ids = rawBase.map((row) => row['博物馆ID']);
  const idSet = new Set(ids);
  if (idSet.size !== ids.length) {
    fatal.push(
      makeFinding(
        'error',
        'DUP_ID',
        '博物馆ID 重复',
        '基础信息中存在重复的博物馆ID，无法建立唯一关联。',
      ),
    );
  }

  for (const id of ids) {
    if (!MUSEUM_META[id]) {
      fatal.push(
        makeFinding(
          'error',
          'MISSING_META',
          `缺少 ${id} 的展示元数据`,
          '请在 src/data/model.ts 的 MUSEUM_META 中补齐角色和简称；不得用馆名猜测。',
        ),
      );
    }
  }

  const annual = rawAnnual.map(normaliseAnnual);
  const collections = normaliseCollections();

  const annualById = new Map<string, Map<number, AnnualRecord>>();
  for (const record of annual) {
    if (!idSet.has(record.museumId)) {
      fatal.push(
        makeFinding(
          'error',
          'ORPHAN_ANNUAL',
          `年度指标存在孤立 ID：${record.museumId}`,
          '年度指标无法关联到基础信息。',
        ),
      );
      continue;
    }
    if (!annualById.has(record.museumId)) {
      annualById.set(record.museumId, new Map());
    }
    const byYear = annualById.get(record.museumId)!;
    if (byYear.has(record.year)) {
      fatal.push(
        makeFinding(
          'error',
          'DUP_ANNUAL',
          `重复年度记录：${record.museumId} / ${record.year}`,
          '同一馆同一年只允许一条年度记录。',
        ),
      );
    }
    byYear.set(record.year, record);
  }

  const provinceGroups = new Map<string, typeof rawBase>();
  for (const row of rawBase) {
    const list = provinceGroups.get(row['省份']) ?? [];
    list.push(row);
    provinceGroups.set(row['省份'], list);
  }

  if (provinceGroups.size !== 9) {
    fatal.push(
      makeFinding(
        'error',
        'PROVINCE_COUNT',
        '省份覆盖数不符',
        `期望九省（区），实际 ${provinceGroups.size} 个省级行政区。`,
      ),
    );
  }

  for (const province of PROVINCE_NAMES) {
    const group = provinceGroups.get(province) ?? [];
    if (group.length !== 2) {
      findings.push(
        makeFinding(
          'warning',
          'PROVINCE_SIZE',
          `${province} 馆数异常`,
          `期望每省 2 家馆，实际 ${group.length} 家。`,
        ),
      );
    }
  }

  const collectionGroups = new Map<string, CollectionItem[]>();
  for (const item of collections) {
    if (!idSet.has(item.museumId)) {
      findings.push(
        makeFinding(
          'warning',
          'ORPHAN_COLLECTION',
          `藏品存在孤立 ID：${item.museumId}`,
          `藏品「${item.name}」无法关联到基础信息。`,
        ),
      );
      continue;
    }
    const list = collectionGroups.get(item.museumId) ?? [];
    list.push(item);
    collectionGroups.set(item.museumId, list);
  }

  for (const id of ids) {
    const records = annualById.get(id);
    const missingYears = YEARS.filter((year) => !records?.has(year));
    if (missingYears.length) {
      findings.push(
        makeFinding(
          'warning',
          'MISSING_YEAR',
          `${id} 年度记录不完整`,
          `缺少 ${missingYears.join('、')} 年记录；缺失组合将显示「该组合无数据」。`,
        ),
      );
    }
    const itemCount = collectionGroups.get(id)?.length ?? 0;
    if (itemCount !== 3) {
      findings.push(
        makeFinding(
          'warning',
          'COLLECTION_COUNT',
          `${id} 代表性藏品数量为 ${itemCount}`,
          '任务书口径为每馆 3 件；平台按实际数量展示。',
        ),
      );
    }
  }

  for (const record of annual) {
    const base = rawBase.find((row) => row['博物馆ID'] === record.museumId);
    if (base && base['博物馆名称'] !== record.museumName) {
      findings.push(
        makeFinding(
          'warning',
          'NAME_DIFF_ANNUAL',
          `馆名不一致：${record.museumId}`,
          `基础表「${base['博物馆名称']}」与年度表「${record.museumName}」不同。`,
        ),
      );
    }
  }

  const urlGroups = new Map<string, CollectionItem[]>();
  for (const item of collections) {
    const list = urlGroups.get(item.sourceUrl) ?? [];
    list.push(item);
    urlGroups.set(item.sourceUrl, list);
  }
  for (const [url, items] of urlGroups) {
    if (items.length > 1) {
      findings.push(
        makeFinding(
          'info',
          'SHARED_SOURCE_URL',
          '来源 URL 被多条藏品共用',
          `${items.map((item) => `${item.museumId}/${item.name}`).join('、')} 共用同一链接（${url}）。藏品名称不重复，按页面级链接处理。`,
        ),
      );
    }
  }

  findings.push(
    makeFinding(
      'info',
      'ANNUAL_FIELDS',
      '年度字段覆盖',
      '客流、全部藏品、珍贵文物、陈列展览均有 2021—2025 数值；B06/B08 的质量等级和 B08 的免费开放状态也随年份变化，平台按年度值展示。',
    ),
    makeFinding(
      'info',
      'ROLE_MAPPING',
      '角色不是源字段',
      '省级综合馆 / 特色专题馆来自任务书取样规则，以博物馆ID显式映射；不能从题材类型推断。',
    ),
  );

  if (fatal.length) {
    throw new DatasetFatalError([...fatal, ...findings]);
  }

  const museums: Museum[] = rawBase
    .map((raw) => {
      const meta = MUSEUM_META[raw['博物馆ID']];
      const byYear = annualById.get(raw['博物馆ID']) ?? new Map();
      const records = YEARS.map((year) => byYear.get(year)).filter(
        (record): record is AnnualRecord => Boolean(record),
      );
      return {
        id: raw['博物馆ID'],
        fullName: raw['博物馆名称'],
        shortName: meta.shortName,
        role: meta.role,
        founded: Number(raw['成立年份']),
        theme: raw['题材类型'],
        province: raw['省份'],
        provinceShort: PROVINCE_SHORT[raw['省份']] ?? raw['省份'],
        city: raw['城市（地级）'],
        address: raw['详细地址'],
        lng: Number(raw['经度(lng)']),
        lat: Number(raw['纬度(lat)']),
        annual: records,
        collections: (collectionGroups.get(raw['博物馆ID']) ?? []).sort(
          (a, b) => a.index - b.index,
        ),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const byId = new Map(museums.map((museum) => [museum.id, museum]));

  return {
    museums,
    annual,
    collections,
    years: [...YEARS],
    provinces: [...PROVINCE_NAMES],
    byId,
    annualById,
    findings,
  };
}

export function recordFor(
  dataset: Dataset,
  museumId: string,
  year: number,
): AnnualRecord | null {
  return dataset.annualById.get(museumId)?.get(year) ?? null;
}

export function metricValue(record: AnnualRecord | null, metric: MetricKey): number | null {
  if (!record) return null;
  return record[METRICS[metric].field];
}

export function completeSum(values: Array<number | null>): number | null {
  if (!values.length) return null;
  if (values.some((value) => value === null || !Number.isFinite(value))) return null;
  return (values as number[]).reduce((sum, value) => sum + value, 0);
}

export function scopeMuseums(dataset: Dataset, province: string | null): Museum[] {
  if (!province) return dataset.museums;
  return dataset.museums.filter((museum) => museum.province === province);
}

export function scopedTotals(
  dataset: Dataset,
  year: number,
  province: string | null,
): Totals {
  const museums = scopeMuseums(dataset, province);
  const records = museums.map((museum) => recordFor(dataset, museum.id, year));
  return {
    museums: museums.length,
    traffic: completeSum(records.map((record) => record?.traffic ?? null)),
    collections: completeSum(records.map((record) => record?.collections ?? null)),
    treasures: completeSum(records.map((record) => record?.treasures ?? null)),
  };
}

export function provincialMuseumOf(
  dataset: Dataset,
  province: string,
): Museum | undefined {
  return dataset.byId.get(
    dataset.museums.find(
      (museum) => museum.province === province && museum.role === 'provincial',
    )?.id ?? '',
  );
}

export function specialMuseumOf(
  dataset: Dataset,
  province: string,
): Museum | undefined {
  return dataset.museums.find(
    (museum) => museum.province === province && museum.role === 'special',
  );
}

export function provinceRows(dataset: Dataset, year: number): ProvinceRow[] {
  const rows: ProvinceRow[] = [];
  for (const province of PROVINCE_NAMES) {
    const provincialMuseum = provincialMuseumOf(dataset, province);
    const specialMuseum = specialMuseumOf(dataset, province);
    if (!provincialMuseum || !specialMuseum) continue;
    const p = recordFor(dataset, provincialMuseum.id, year);
    const s = recordFor(dataset, specialMuseum.id, year);
    if (!p || !s) continue;

    const collectionTotal = completeSum([p.collections, s.collections]);
    const trafficTotal = completeSum([p.traffic, s.traffic]);
    const treasureTotal = completeSum([p.treasures, s.treasures]);
    const collectionShare =
      p.collections !== null && collectionTotal !== null && collectionTotal > 0
        ? (p.collections / collectionTotal) * 100
        : null;
    const trafficShare =
      p.traffic !== null && trafficTotal !== null && trafficTotal > 0
        ? (p.traffic / trafficTotal) * 100
        : null;
    const difference =
      collectionShare !== null && trafficShare !== null
        ? collectionShare - trafficShare
        : null;

    rows.push({
      province,
      provinceShort: PROVINCE_SHORT[province] ?? province,
      provincialMuseum,
      specialMuseum,
      collectionShare,
      trafficShare,
      difference,
      collectionTotal,
      trafficTotal,
      treasureTotal,
    });
  }
  return rows;
}

export function provincialTreasureShare(
  dataset: Dataset,
  year: number,
  province: string | null,
): number | null {
  const museums = scopeMuseums(dataset, province);
  const treasures = museums.map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null);
  const total = completeSum(treasures);
  const provinceTreasureValues = museums
    .filter((museum) => museum.role === 'provincial')
    .map((museum) => recordFor(dataset, museum.id, year)?.treasures ?? null);
  const provincial = completeSum(provinceTreasureValues);
  if (total === null || provincial === null || total <= 0) return null;
  return (provincial / total) * 100;
}

export function museumTrend(dataset: Dataset, museumId: string): MuseumYearPoint[] {
  return dataset.years.map((year) => {
    const record = recordFor(dataset, museumId, year);
    return {
      year,
      traffic: record?.traffic ?? null,
      collections: record?.collections ?? null,
      treasures: record?.treasures ?? null,
    };
  });
}

export function yoyPercent(
  current: number | null,
  previous: number | null,
): number | null {
  if (
    current === null ||
    previous === null ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

export function changeSince2021(
  dataset: Dataset,
  museumId: string,
  year: number,
  metric: MetricKey,
): number | null {
  if (year === 2021) return 0;
  const current = metricValue(recordFor(dataset, museumId, year), metric);
  const base = metricValue(recordFor(dataset, museumId, 2021), metric);
  return yoyPercent(current, base);
}

export interface MuseumRank {
  rank: number;
  tied: number;
  total: number;
  value: number | null;
}

/**
 * 在全部 18 家馆中按指标降序计算位次。
 * 同值并列；下一名次按并列数量顺延。范围始终是 18 家，与省份聚焦无关。
 */
export function rankMuseum(
  dataset: Dataset,
  museumId: string,
  year: number,
  metric: MetricKey,
): MuseumRank {
  const values = dataset.museums
    .map((museum) => ({
      id: museum.id,
      value: metricValue(recordFor(dataset, museum.id, year), metric),
    }))
    .filter((item): item is { id: string; value: number } => item.value !== null);
  const selected = values.find((item) => item.id === museumId);
  if (!selected) return { rank: 0, tied: 0, total: values.length, value: null };
  const greater = values.filter((item) => item.value > selected.value).length;
  const tied = values.filter((item) => item.value === selected.value).length;
  return {
    rank: greater + 1,
    tied,
    total: values.length,
    value: selected.value,
  };
}

export function topTreasureMuseums(
  dataset: Dataset,
  year: number,
  province: string | null,
  limit = 5,
): Museum[] {
  return scopeMuseums(dataset, province)
    .map((museum) => ({
      museum,
      value: recordFor(dataset, museum.id, year)?.treasures ?? null,
    }))
    .filter((item): item is { museum: Museum; value: number } => item.value !== null)
    .sort((a, b) => b.value - a.value || a.museum.id.localeCompare(b.museum.id))
    .slice(0, limit)
    .map((item) => item.museum);
}

export function allMetricValues(
  dataset: Dataset,
  year: number,
  metric: MetricKey,
): number[] {
  return dataset.museums
    .map((museum) => metricValue(recordFor(dataset, museum.id, year), metric))
    .filter((value): value is number => value !== null && Number.isFinite(value));
}

export function dataWarnings(dataset: Dataset): AuditFinding[] {
  return dataset.findings.filter((finding) => finding.level === 'warning');
}
