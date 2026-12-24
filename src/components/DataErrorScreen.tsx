import type { AuditFinding } from '../data/types';
import { RAW_FILES } from '../data/raw';

export function DataErrorScreen({
  message,
  findings,
}: {
  message: string;
  findings: AuditFinding[];
}) {
  return (
    <div className="fatal-screen">
      <main className="fatal-card">
        <p className="page-kicker">
          <span className="page-code">DATA</span>
          <span className="kicker-rule" aria-hidden="true" />
          数据读取失败
        </p>
        <h1>无法载入馆藏数据</h1>
        <p className="fatal-message">{message}</p>
        <div className="fatal-paths">
          <strong>请确认以下文件位于项目根目录：</strong>
          {RAW_FILES.map((file) => (
            <code key={file.file}>{file.file}</code>
          ))}
          <p>
            也可把文件放在可访问的位置后，同步更新
            <code> src/data/raw.ts </code>
            中的导入路径。
          </p>
        </div>
        <div className="fatal-list">
          <strong>诊断信息</strong>
          {findings.length ? (
            findings.map((finding, index) => (
              <div className="fatal-row" key={`${finding.code}-${index}`}>
                <span className={`audit-pill audit-pill--${finding.level}`}>
                  {finding.level === 'error'
                    ? '错误'
                    : finding.level === 'warning'
                      ? '警告'
                      : '提示'}
                </span>
                <div>
                  <b>{finding.title}</b>
                  <p>{finding.detail}</p>
                </div>
              </div>
            ))
          ) : (
            <p>未返回更多错误。请打开浏览器控制台查看异常堆栈。</p>
          )}
        </div>
        <p className="fatal-foot">
          平台不会用示例数字替代真实数据。修复源文件或字段映射后刷新页面即可。
        </p>
      </main>
    </div>
  );
}
