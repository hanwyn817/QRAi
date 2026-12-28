import React from "react";
import { ChevronRight, History, Save } from "lucide-react";
import { Link } from "react-router-dom";

interface ReportHeaderProps {
  title: string;
  status: string;
  loading: boolean;
  dirty: boolean;
  isStreaming: boolean;
  reportCount: number;
  onSaveAll: () => void;
}

export function ReportHeader({ title, status, loading, dirty, isStreaming, reportCount, onSaveAll }: ReportHeaderProps) {
  return (
    <header>
      <nav className="crumbs" aria-label="所在位置">
        <Link to="/">工作台</Link><ChevronRight size={15}/>项目详情
      </nav>
      <div className="project-header">
        <div className="project-title">
          <h1>{title}</h1>
          <span className={isStreaming ? "live" : status}>
            {isStreaming ? "评估中" : status === "completed" ? "已完成" : status === "draft" ? "草稿" : status}
          </span>
        </div>
        <div className="header-actions">
          {dirty && <small>有未保存的更改</small>}
          <a href="#versions"><History size={16}/>报告版本 ({reportCount})</a>
          {!isStreaming && <button className="subtle" disabled={loading} onClick={onSaveAll}><Save size={16}/>保存设置</button>}
        </div>
      </div>
    </header>
  );
}
