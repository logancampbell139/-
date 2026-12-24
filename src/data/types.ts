export interface RawMuseum {
  '博物馆ID': string;
  '博物馆名称': string;
  '成立年份': number;
  '题材类型': string;
  '省份': string;
  '城市（地级）': string;
  '详细地址': string;
  '经度(lng)': number;
  '纬度(lat)': number;
}

export interface RawAnnual {
  '博物馆ID': string;
  '博物馆名称': string;
  '年份': number;
  '年参观量(万人次)': number;
  '全部藏品(件/套)': number;
  '珍贵文物(件/套)': number;
  '质量等级': string;
  '陈列展览(个)': number;
  '是否免费开放': string;
}

export interface RawCollection {
  '序号': number;
  '博物馆ID': string;
  '博物馆名称': string;
  '藏品名称': string;
  '文物类型': string;
  '文化类型/年代': string;
  '来源URL': string;
  '访问日期': string;
  '采集方式': string;
  '覆盖范围': string;
  '单位': string;
  '口径': string;
  '版权': string;
}

export type MuseumRole = 'provincial' | 'special';
export type MetricKey = 'traffic' | 'collections' | 'treasures';

export interface Museum {
  id: string;
  fullName: string;
  shortName: string;
  role: MuseumRole;
  founded: number;
  theme: string;
  province: string;
  provinceShort: string;
  city: string;
  address: string;
  lng: number;
  lat: number;
  annual: AnnualRecord[];
  collections: CollectionItem[];
}

export interface AnnualRecord {
  museumId: string;
  museumName: string;
  year: number;
  traffic: number | null;
  collections: number | null;
  treasures: number | null;
  grade: string;
  exhibitions: number | null;
  freeAdmission: string;
}

export interface CollectionItem {
  index: number;
  museumId: string;
  museumName: string;
  name: string;
  type: string;
  era: string;
  sourceUrl: string;
  accessDate: string;
  method: string;
  copyright: string;
  imagePath: string | null;
}

export interface AuditFinding {
  level: 'error' | 'warning' | 'info';
  code: string;
  title: string;
  detail: string;
}

export interface Dataset {
  museums: Museum[];
  annual: AnnualRecord[];
  collections: CollectionItem[];
  years: number[];
  provinces: string[];
  byId: Map<string, Museum>;
  annualById: Map<string, Map<number, AnnualRecord>>;
  findings: AuditFinding[];
}

export interface Totals {
  /** 当前范围内只要有一馆缺值，该指标合计即为 null，不做部分汇总。 */
  traffic: number | null;
  collections: number | null;
  treasures: number | null;
  museums: number;
}

export interface ProvinceRow {
  province: string;
  provinceShort: string;
  provincialMuseum: Museum;
  specialMuseum: Museum;
  collectionShare: number | null;
  trafficShare: number | null;
  difference: number | null;
  collectionTotal: number | null;
  trafficTotal: number | null;
  treasureTotal: number | null;
}

export interface MuseumYearPoint {
  year: number;
  traffic: number | null;
  collections: number | null;
  treasures: number | null;
}
