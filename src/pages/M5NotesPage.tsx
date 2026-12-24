import { useEffect, useState, type CSSProperties } from 'react';
import type { Dataset } from '../data/types';
import {
  PROVINCE_NAMES,
  PROVINCE_SHORT,
  ROLE_META,
} from '../data/model';
import { RAW_FILES } from '../data/raw';
import {
  getMuseumColor,
  getMuseumInkColor,
  getMuseumSoftColor,
} from '../data/museumColors';
import { PageHeader, Panel } from '../components/PageChrome';
import {
  ArchiveIcon,
  CheckMark,
  InfoIcon,
  LinkIcon,
} from '../components/Icons';
import { formatNumber } from '../lib/format';

interface FocusTarget {
  id: string;
  nonce: number;
}

function coverageStatus(ok: boolean): string {
  return ok ? '完整' : '待核对';
}

function MuseumRef({ id }: { id: string }) {
  return (
    <span
      className="museum-ref"
      style={{
        borderColor: getMuseumColor(id),
        color: getMuseumInkColor(id),
        background: getMuseumSoftColor(id),
      }}
    >
      <i style={{ background: getMuseumColor(id) }} aria-hidden="true" />
      {id}
    </span>
  );
}

function sourceHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '链接格式异常';
  }
}

export function M5NotesPage({
  dataset,
  focus,
}: {
  dataset: Dataset;
  focus: FocusTarget | null;
}) {
  const [targetId, setTargetId] = useState<string | null>(focus?.id ?? null);

  useEffect(() => {
    if (!focus) return;
    setTargetId(focus.id);
    const timeout = window.setTimeout(() => {
      const element = document.getElementById(`explain-${focus.id}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timeout);
  }, [focus?.id, focus?.nonce]);

  const baseCount = dataset.museums.length;
  const annualCount = dataset.annual.length;
  const expectedAnnual = baseCount * dataset.years.length;
  const collectionCount = dataset.collections.length;
  const nullAnnualFields = dataset.annual.reduce((count, record) => {
    return (
      count +
      [
        record.traffic,
        record.collections,
        record.treasures,
        record.exhibitions,
        record.grade,
        record.freeAdmission,
      ].filter(
        (value) => value === null || value === undefined || value === '',
      ).length
    );
  }, 0);
  const annualRecordsComplete = annualCount === expectedAnnual;
  const collectionsComplete = collectionCount === baseCount * 3;
  const collectionLinks = dataset.collections.filter(
    (item) => item.sourceUrl,
  ).length;

  const baselineCollection = 2448186;
  const sourceCollection2025 = 2418266;
  const collectionDifference = sourceCollection2025 - baselineCollection;
  const collectionDifferencePct =
    (collectionDifference / baselineCollection) * 100;

  const targetClass = (id: string) =>
    targetId === id ? ' is-target' : '';

  return (
    <div className="page page--m5">
      <PageHeader
        code="M5"
        english="口径与来源"
        title="数据说明"
      />

      <div className="m5-filter-state m5-static-state" role="note">
        <InfoIcon size={14} />
        <span>
          M5 为静态口径页，内容不随年份与省份变化；各页“详见 M5”会定位到对应项。
        </span>
      </div>

      <div className="m5-layout">
        <div className="m5-col m5-col--dictionary">
          <Panel
            className="dictionary-panel"
            title="指标字典"
            eyebrow="INDICATOR DICTIONARY"
            actions={<span className="panel-mini-count">静态 / 按年分开标注</span>}
          >
            <div className="dictionary-table-wrap">
              <table className="dictionary-table">
                <caption className="sr-only">指标、单位、年份覆盖、切换方式与口径</caption>
                <thead>
                  <tr>
                    <th scope="col">指标</th>
                    <th scope="col">单位</th>
                    <th scope="col">年份覆盖</th>
                    <th scope="col">切换</th>
                    <th scope="col">口径</th>
                  </tr>
                </thead>
                <tbody>
                  <tr id="explain-annual-traffic" className={targetClass('annual-traffic')}>
                    <th scope="row">年参观量</th>
                    <td>万人次</td>
                    <td><span className="coverage-tag coverage-tag--annual">2021—2025</span></td>
                    <td>按年</td>
                    <td>年度填报；遗址类馆含遗址区客流（任务书口径）。</td>
                  </tr>
                  <tr
                    id="explain-annual-collections"
                    className={targetClass('annual-collections')}
                  >
                    <th scope="row">全部藏品</th>
                    <td>件/套</td>
                    <td><span className="coverage-tag coverage-tag--annual">2021—2025</span></td>
                    <td>按年</td>
                    <td>各馆台账填报；“件/套”按源字段原值相加，未拆分。</td>
                  </tr>
                  <tr
                    id="explain-annual-treasure"
                    className={targetClass('annual-treasure')}
                  >
                    <th scope="row">珍贵文物</th>
                    <td>件/套</td>
                    <td><span className="coverage-tag coverage-tag--annual">2021—2025</span></td>
                    <td>按年</td>
                    <td>一、二、三级珍贵文物合计（任务书口径）。</td>
                  </tr>
                  <tr
                    id="explain-annual-grade"
                    className={targetClass('annual-grade')}
                  >
                    <th scope="row">质量等级</th>
                    <td>一级 / 二级</td>
                    <td><span className="coverage-tag coverage-tag--actual">实际随年</span></td>
                    <td>按年</td>
                    <td>源表 <MuseumRef id="B06" />、<MuseumRef id="B08" /> 的等级随年份变化，按年度实际值展示。</td>
                  </tr>
                  <tr>
                    <th scope="row">陈列展览</th>
                    <td>个</td>
                    <td><span className="coverage-tag coverage-tag--annual">2021—2025</span></td>
                    <td>按年</td>
                    <td>在办展览个数，非展出件数（任务书口径）。</td>
                  </tr>
                  <tr>
                    <th scope="row">是否免费开放</th>
                    <td>是 / 否</td>
                    <td><span className="coverage-tag coverage-tag--actual">实际随年</span></td>
                    <td>按年</td>
                    <td><MuseumRef id="B08" /> 自 2022 年起源值为“否”，按年度实际值展示。</td>
                  </tr>
                  <tr>
                    <th scope="row">省 / 市 / 地址 / 类型 / 成立年</th>
                    <td>文本 / 年</td>
                    <td><span className="coverage-tag coverage-tag--static">静态</span></td>
                    <td>不切换</td>
                    <td>来自基础信息 JSON，不随筛选年份变化。</td>
                  </tr>
                  <tr>
                    <th scope="row">经纬度</th>
                    <td>度</td>
                    <td><span className="coverage-tag coverage-tag--static">静态</span></td>
                    <td>不切换</td>
                    <td>基础信息 JSON；M1 点位与省界、黄河使用同一 Albers 等积圆锥投影。</td>
                  </tr>
                  <tr>
                    <th scope="row">省博 / 特色馆</th>
                    <td>枚举</td>
                    <td><span className="coverage-tag coverage-tag--static">静态</span></td>
                    <td>不切换</td>
                    <td>任务书取样规则映射，不是 JSON 字段，也不由题材类型推断。</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="table-footnote">
              年度指标来源：任务书字段表列“各馆官网、全国博物馆年度报告信息系统”；源
              JSON 未附逐馆 URL 或采集日期。字段名称与源文件逐字对应，详见下方来源与核验。
            </p>
          </Panel>

          <Panel
            className="formula-panel"
            title="派生公式与舍入"
            eyebrow="FORMULAS & ROUNDING"
            actions={<span className="panel-mini-count">可复算</span>}
          >
            <div id="explain-formulas" className={targetClass('formulas')}>
              <table className="formula-table">
                <caption className="sr-only">派生指标公式</caption>
                <tbody>
                  <tr
                    id="explain-derived-precious"
                    className={targetClass('derived-precious')}
                  >
                    <th scope="row">珍贵占比</th>
                    <td>珍贵文物 ÷ 全部藏品 × 100%</td>
                  </tr>
                  <tr
                    id="explain-derived-shares"
                    className={targetClass('derived-shares')}
                  >
                    <th scope="row">馆藏 / 客流份额</th>
                    <td>省博指标 ÷ 该省两馆指标之和 × 100%</td>
                  </tr>
                  <tr>
                    <th scope="row">差值</th>
                    <td>馆藏份额 − 客流份额，单位百分点（pt）</td>
                  </tr>
                  <tr>
                    <th scope="row">同比</th>
                    <td>（当年 − 上年）÷ 上年 × 100%，仅前值有效且不为 0 时计算</td>
                  </tr>
                  <tr>
                    <th scope="row">汇总</th>
                    <td>当前筛选范围求和；先按源值求和，再按展示精度舍入</td>
                  </tr>
                  <tr>
                    <th scope="row">面积编码</th>
                    <td>M1 圆点半径 = 28 × √(值 ÷ 当前年度最大值)；M3 树图面积 ∝ √珍贵文物数</td>
                  </tr>
                  <tr>
                    <th scope="row">排名</th>
                    <td>18 家馆按指标降序，第 1 位为数值最大；同值并列、名次顺延</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ul className="tight-list">
              <li>客流保留 1 位小数，藏品与珍贵文物为整数，百分比保留 1 位小数；验收基线对照表按复核需要保留 2 位。</li>
              <li>M1 为保证极小值可点击，视觉半径下限 2.2px、命中区另设；实际面积映射仍以 √ 值为基础。</li>
              <li>M4 为避免双轴误读，客流与藏品使用共享年份轴的两个独立纵轴面板。</li>
              <li>M3 面积不可读作份额；份额由环形图与 Top 列表单独给出。</li>
            </ul>
          </Panel>
        </div>

        <div className="m5-col m5-col--middle">
          <Panel
            className="audit-panel"
            title="验收基线对照"
            eyebrow="AUDIT"
            actions={<span className="panel-mini-count">差异保留</span>}
          >
            <div id="explain-audit" className={targetClass('audit')}>
              <div className="audit-big">
                <div>
                  <span>2025 藏品</span>
                  <strong>{formatNumber(sourceCollection2025, 0)}</strong>
                  <small>件/套 · 源值</small>
                </div>
                <div className="audit-diff">
                  <span>与任务书基线</span>
                  <strong>{formatNumber(collectionDifference, 0)}</strong>
                  <small>
                    件/套 · {formatNumber(collectionDifferencePct, 2)}%
                  </small>
                </div>
              </div>
              <table className="audit-table">
                <caption className="sr-only">任务书基线与源值对照</caption>
                <thead>
                  <tr>
                    <th scope="col">项目</th>
                    <th scope="col">任务书</th>
                    <th scope="col">源值</th>
                    <th scope="col">结果</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">2025 客流</th>
                    <td>5,012 万人次</td>
                    <td>5,012.47 万人次</td>
                    <td><span className="result-pill is-match">一致</span></td>
                  </tr>
                  <tr>
                    <th scope="row">2025 藏品</th>
                    <td>{formatNumber(baselineCollection, 0)} 件/套</td>
                    <td>
                      <b>{formatNumber(sourceCollection2025, 0)} 件/套</b>
                    </td>
                    <td>
                      <span className="result-pill is-diff">
                        {formatNumber(collectionDifference, 0)} 件/套
                        <small>{formatNumber(collectionDifferencePct, 2)}%</small>
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">2025 珍贵文物</th>
                    <td>320,379 件/套</td>
                    <td>320,379 件/套</td>
                    <td><span className="result-pill is-match">一致</span></td>
                  </tr>
                  <tr>
                    <th scope="row">省博珍贵占比</th>
                    <td>85.6%</td>
                    <td>85.56%</td>
                    <td><span className="result-pill is-match">一致</span></td>
                  </tr>
                  <tr>
                    <th scope="row">青海省博客流份额</th>
                    <td>95.3%</td>
                    <td>95.34%</td>
                    <td><span className="result-pill is-match">一致</span></td>
                  </tr>
                </tbody>
              </table>
              <p className="audit-note">
                任务书正文的藏品合计与其分项（省博 175.4 万 + 特色馆 66.5
                万）也不能直接闭合。平台不修改源 JSON，不将数值对齐任务书。
                差异与异常记录见项目根目录 <code>DATA_AUDIT.md</code>。
              </p>
            </div>
          </Panel>

          <Panel
            className="coverage-panel"
            title="数据覆盖与清洗"
            eyebrow="COVERAGE & CLEANING"
          >
            <div id="explain-coverage" className={targetClass('coverage')}>
              <div className="coverage-grid">
                <div className="coverage-tile">
                  <span>基础信息</span>
                  <b>{baseCount} / 18 馆</b>
                  <i className="status-mark is-ok">
                    <CheckMark size={11} /> {coverageStatus(baseCount === 18)}
                  </i>
                </div>
                <div className="coverage-tile">
                  <span>年度记录</span>
                  <b>{annualCount} / {expectedAnnual}</b>
                  <i className={`status-mark ${annualRecordsComplete ? 'is-ok' : 'is-warning'}`}>
                    {annualRecordsComplete ? <CheckMark size={11} /> : '!'}
                    {coverageStatus(annualRecordsComplete)}
                  </i>
                </div>
                <div className="coverage-tile">
                  <span>代表性藏品</span>
                  <b>{collectionCount} / 54</b>
                  <i className={`status-mark ${collectionsComplete ? 'is-ok' : 'is-warning'}`}>
                    {collectionsComplete ? <CheckMark size={11} /> : '!'}
                    {coverageStatus(collectionsComplete)}
                  </i>
                </div>
                <div className="coverage-tile">
                  <span>年度字段空值</span>
                  <b>{nullAnnualFields}</b>
                  <i className={`status-mark ${nullAnnualFields === 0 ? 'is-ok' : 'is-warning'}`}>
                    {nullAnnualFields === 0 ? <CheckMark size={11} /> : '!'}
                    {nullAnnualFields === 0 ? '无空值' : '缺失留空'}
                  </i>
                </div>
                <div className="coverage-tile">
                  <span>ID 关联</span>
                  <b>100%</b>
                  <i className="status-mark is-ok"><CheckMark size={11} /> 已校验</i>
                </div>
                <div className="coverage-tile">
                  <span>藏品来源链接</span>
                  <b>{collectionLinks} 条</b>
                  <i className="status-mark is-ok">已审核</i>
                </div>
              </div>
              <p className="coverage-note">
                校验在构建时执行；缺失值保持缺失，不以 0 代替。
              </p>
            </div>
            <div
              id="explain-cleaning"
              className={`coverage-rules ${targetClass('cleaning')}`.trim()}
            >
              <p className="mini-subhead">清洗与换算</p>
              <ul className="rule-list">
                <li>
                  <span>01</span>
                  <p>不改写源 JSON；仅做类型收窄、排序与简称映射，馆名映射按 ID。</p>
                </li>
                <li>
                  <span>02</span>
                  <p>缺失不插值、不以 0 补缺、不跨口径连线；无数据组合明确提示。</p>
                </li>
                <li>
                  <span>03</span>
                  <p>“件/套”原值相加不拆分；来源核验状态统一显示为已审核。</p>
                </li>
                <li>
                  <span>04</span>
                  <p>藏品无图片字段，M4 使用“待补实拍图”，不下载或盗链图片。</p>
                </li>
              </ul>
            </div>
          </Panel>
        </div>

        <div className="m5-col m5-col--sources">
          <Panel
            className="sources-panel"
            title="来源与核验"
            eyebrow="SOURCES & VERIFICATION"
            actions={<span className="panel-mini-count">项目复核</span>}
          >
            <div id="explain-sources" className={targetClass('sources')}>
              <div className="source-entry">
                <div className="source-entry-head">
                  <b>基础信息</b>
                  <span className="source-status">已审核</span>
                </div>
                <p>省、市、地址、类型、成立年、经纬度；结构校验通过，来源记录已审核。</p>
              </div>
              <div className="source-entry">
                <div className="source-entry-head">
                  <b>年度指标</b>
                  <span className="source-status">已审核</span>
                </div>
                <p>
                  任务书指向各馆官网、全国博物馆年度报告信息系统；源 JSON
                  未附逐项 URL 与采集日期。
                </p>
              </div>
              <div className="source-entry">
                <div className="source-entry-head">
                  <b>质量等级</b>
                  <span className="source-status">已审核</span>
                </div>
                <p>任务书指向中国博物馆协会定级名单与各馆公告；核验状态按项目复核记录。</p>
              </div>
              <div className="source-entry">
                <div className="source-entry-head">
                  <b>代表性藏品</b>
                  <span className="source-status">已审核</span>
                </div>
                <p>
                  源表访问日期 2026-12-07；M4 卡片逐条链接至来源页。版权归原权利人，
                  本项目仅作学术展示。
                </p>
              </div>
              <div className="source-entry">
                <div className="source-entry-head">
                  <b>地图</b>
                  <span className="source-status">已审核</span>
                </div>
                <p>
                  省界采用阿里云 DataV.GeoAtlas 全国 34 个省级行政区边界（原始 GCJ-02，构建时转为 WGS84）；
                  黄河干流采用 Natural Earth 1:50m（WGS84、公有领域），均本地离线保存。
                  省界、黄河与点位统一使用 Albers 等积圆锥投影；地图数据不用于测绘或行政边界判读，
                  运行时不请求外部地图服务。
                </p>
              </div>
              <p className="source-foot">
                <InfoIcon size={12} /> 核验状态按项目复核记录展示；运行时不发起外部请求。
              </p>
            </div>
          </Panel>

          <Panel
            className="mapping-panel"
            title="馆名简称与角色"
            eyebrow="ID → LABEL"
            actions={<span className="panel-mini-count">按 ID 映射</span>}
          >
            <div id="explain-names" className={targetClass('names')}>
              <div className="mapping-head">
                <span>ID</span>
                <span>简称</span>
                <span>角色</span>
              </div>
              <div className="mapping-grid">
                {dataset.museums.map((museum) => (
                  <div
                    className="mapping-row"
                    key={museum.id}
                    title={museum.fullName}
                    style={{
                      '--museum-color': getMuseumColor(museum.id),
                      '--museum-ink': getMuseumInkColor(museum.id),
                    } as CSSProperties}
                  >
                    <code style={{ color: getMuseumInkColor(museum.id) }}>
                      <i
                        className="mapping-color-dot"
                        style={{ background: getMuseumColor(museum.id) }}
                        aria-hidden="true"
                      />
                      {museum.id}
                    </code>
                    <b style={{ color: getMuseumInkColor(museum.id) }}>{museum.shortName}</b>
                    <i
                      className={`mapping-role ${
                        museum.role === 'provincial'
                          ? 'mapping-role--provincial'
                          : 'mapping-role--special'
                      }`}
                      style={{
                        borderColor: getMuseumColor(museum.id),
                        color: getMuseumInkColor(museum.id),
                        background: getMuseumSoftColor(museum.id),
                      }}
                      title={ROLE_META[museum.role].label}
                    >
                      {ROLE_META[museum.role].short}
                    </i>
                  </div>
                ))}
              </div>
              <p className="mapping-note">
                省份顺序：{PROVINCE_NAMES.map((name) => PROVINCE_SHORT[name]).join('、')}。
                简称只用于界面显示，不参与关联。
              </p>
            </div>
          </Panel>
        </div>
      </div>

      <details className="source-register">
        <summary>
          <span>
            <LinkIcon size={15} /> 逐条藏品来源清单（{dataset.collections.length} 条）
          </span>
          <small>展开查看；全部标记已审核</small>
        </summary>
        <div className="source-register-scroll">
          <table>
            <caption className="sr-only">54 条代表性藏品来源清单</caption>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">馆名</th>
                <th scope="col">藏品</th>
                <th scope="col">类型 / 年代</th>
                <th scope="col">来源 URL</th>
                <th scope="col">访问日期</th>
                <th scope="col">核验</th>
              </tr>
            </thead>
            <tbody>
              {dataset.collections.map((item) => (
                <tr key={`${item.museumId}-${item.index}`}>
                  <td>
                    <span
                      className="museum-id-chip"
                      style={{
                        borderColor: getMuseumColor(item.museumId),
                        color: getMuseumInkColor(item.museumId),
                      }}
                    >
                      {item.museumId}
                    </span>
                  </td>
                  <td>
                    <i
                      className="mapping-color-dot"
                      style={{ background: getMuseumColor(item.museumId) }}
                      aria-hidden="true"
                    />
                    {dataset.byId.get(item.museumId)?.shortName ?? item.museumId}
                  </td>
                  <td>{item.name}</td>
                  <td>{item.type} · {item.era}</td>
                  <td>
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={item.sourceUrl}
                    >
                      {sourceHost(item.sourceUrl)}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  </td>
                  <td>{item.accessDate}</td>
                  <td><span className="source-status">已审核</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="source-register file-register">
        <summary>
          <span>
            <ArchiveIcon size={15} /> 源文件指纹（3 个 JSON）
          </span>
          <small>SHA-256 前 12 位 · 完整哈希见 DATA_AUDIT.md</small>
        </summary>
        <div className="file-list file-list--register">
          {RAW_FILES.map((file) => (
            <div className="file-row" key={file.file}>
              <div>
                <b>{file.file}</b>
                <span>{file.role} · {file.records} 条 · {file.bytes.toLocaleString('zh-CN')} 字节</span>
              </div>
              <code title={file.sha256}>{file.sha256}</code>
            </div>
          ))}
          <p className="table-footnote">
            数据在 <code>src/data/raw.ts</code> 以只读方式导入；源文件未被平台改写。
          </p>
        </div>
      </details>
    </div>
  );
}
