import baseRaw from '../../博物馆基础信息.json';
import annualRaw from '../../年度指标明细.json';
import collectionRaw from '../../特色藏品明细.json';
import type { RawAnnual, RawCollection, RawMuseum } from './types';

/**
 * 唯一数据源：项目根目录的三份 JSON。
 * 通过博物馆ID关联，不使用馆名作为唯一键。
 * 这里只做类型收窄，不改写任何源值。
 */
export const rawBase = baseRaw as unknown as RawMuseum[];
export const rawAnnual = annualRaw as unknown as RawAnnual[];
export const rawCollections = collectionRaw as unknown as RawCollection[];

export const RAW_FILES = [
  {
    file: '博物馆基础信息.json',
    role: '馆址与身份字段（静态）',
    records: 18,
    bytes: 6616,
    sha256: 'f882a09dfe08df9bb18e1e955bdbb1e9f3dc7b8b825f0bc7dddbd7c4e59a3f8a',
  },
  {
    file: '年度指标明细.json',
    role: '2021—2025 馆 × 年指标',
    records: 90,
    bytes: 29185,
    sha256: '0c079a20c2a5d6314388df9e9179ad7bf2a514cb80d558389d379324581c3254',
  },
  {
    file: '特色藏品明细.json',
    role: '每馆 3 件代表性藏品',
    records: 54,
    bytes: 56800,
    sha256: '207c1e1f5c394712c4df607ebb590dbc4e1e2b7713324f76abd09f0f3bf13e1b',
  },
] as const;
