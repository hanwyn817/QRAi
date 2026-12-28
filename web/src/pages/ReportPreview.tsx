import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Cpu, Download, FileDown, FileText, Layers3, RefreshCw } from "lucide-react";
import { ReportReader } from "../components/ReportReader";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { renderMarkdown } from "../lib/markdown";

type ReportInfo = {
  id: string;
  project_id: string;
  project_title?: string | null;
  version: number;
  status: string;
  created_at: string;
  error_message: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  model_name?: string | null;
};

function formatMinute(value?: string | null) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export default function ReportPreview() {
  const { id } = useParams();
  return <ReportView key={id} reportId={id ?? ""}/>;
}

function ReportView({ reportId }: { reportId: string }) {
  const apiBase = import.meta.env.VITE_API_BASE ?? "";

  const [report, setReport] = useState<ReportInfo | null>(null);
  const [content, setContent] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [exportLink, setExportLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const reportHtml = useMemo(() => (content ? renderMarkdown(content) : ""), [content]);

  const loadReport = async () => {
    if (!reportId) {
      setLoading(false);
      setMessage("报告 ID 无效");
      return;
    }
    setLoading(true);
    setMessage(null);
    setExportLink(null);
    const result = await api.getReport(reportId, true);
    setLoading(false);
    if (result.error || !result.data) {
      setMessage(result.error ?? "报告加载失败");
      return;
    }
    setReport(result.data.report as ReportInfo);
    setContent(result.data.content ?? "");
  };

  useEffect(() => {
    loadReport();
  }, [reportId]);

  const handleExport = async () => {
    if (!reportId) {
      return;
    }
    setExporting(true);
    setMessage(null);
    const result = await api.exportReport(reportId, "docx");
    setExporting(false);
    if (result.error || !result.data) {
      setMessage(result.error ?? "导出失败");
      return;
    }
    setExportLink(`${apiBase}/api/exports/${result.data.id}/download`);
  };

  const tokenSummary = report
    ? `总计 ${report.total_tokens ?? "-"}（提示 ${report.prompt_tokens ?? "-"} / 生成 ${
        report.completion_tokens ?? "-"
      }）`
    : "-";
  const reportTitleBase = report?.project_title?.trim() ?? "";
  const titleSuffix = reportTitleBase.endsWith("报告") ? "" : "报告";
  const fullTitle = reportTitleBase ? `${reportTitleBase}${titleSuffix}` : "报告";

  const statusLabels: Record<string, string> = {
    completed: "已完成", running: "生成中", pending: "排队中", failed: "生成失败", aborted: "已停止"
  };

  useEffect(() => {
    if (!report) return;
    const previous = document.title;
    document.title = `${fullTitle} · V${report.version} | QRAi`;
    return () => { document.title = previous; };
  }, [report, fullTitle]);

  if (!report) {
    return (
      <section className="report-state" role="status">
        <FileText size={30}/>
        {loading ? "正在加载报告…" : message}
        {!loading && <><button onClick={loadReport}>重新加载</button><Link to="/">返回工作台</Link></>}
      </section>
    );
  }

  return (
    <div className="report-page">
      <nav className="crumbs" aria-label="所在位置">
        <Link to="/">工作台</Link><ChevronRight size={15}/>
        <Link to={`/projects/${report.project_id}`}>项目详情</Link><ChevronRight size={15}/>报告预览
      </nav>
      <header className="report-heading">
        <div className="report-title">
          <h1>{fullTitle}</h1>
          <span className="version-tag">V{report.version}</span>
          <span className={`report-state-tag ${report.status}`}>{statusLabels[report.status] ?? report.status}</span>
        </div>
        <div className="report-exports">
          {exportLink && <a href={exportLink} target="_blank" rel="noreferrer"><Download size={16}/>下载导出文件</a>}
          <button onClick={handleExport} disabled={loading || exporting}>
            <FileDown size={17}/>{exporting ? "导出中…" : "导出 Word"}
          </button>
        </div>
        <div className="report-facts">
          <span><CalendarDays/>生成于 {formatMinute(report.created_at)}</span>
          <span><Cpu/>模型 {report.model_name ?? "-"}</span>
          <span><Layers3/>Token {tokenSummary}</span>
        </div>
      </header>
      {message && <div className="error" role="alert">{message}</div>}
      {report.error_message && <div className="error" role="alert">{report.error_message}</div>}
      {content ? <ReportReader html={reportHtml}/> : (
        <section className="report-state" role="status">
          <FileText size={30}/>
          {loading ? "正在刷新…" : report.status === "running" ? "报告生成中，请稍后刷新" : "暂无报告内容"}
          <button className="ghost" onClick={loadReport} disabled={loading || exporting}><RefreshCw size={16}/>刷新报告</button>
        </section>
      )}
    </div>
  );
}
