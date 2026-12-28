import { Badge, Button } from "@fluentui/react-components";
import React from "react";
import { ChevronRightRegular, HistoryRegular, SaveRegular } from "@fluentui/react-icons";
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
        <Link to="/">工作台</Link><ChevronRightRegular fontSize={15}/>项目详情
      </nav>
      <div className="project-header">
        <div className="project-title">
          <h1>{title}</h1>
          <Badge appearance="tint" color={isStreaming ? "brand" : status === "completed" ? "success" : "informative"}>
            {isStreaming ? "评估中" : status === "completed" ? "已完成" : status === "draft" ? "草稿" : status}
          </Badge>
        </div>
        <div className="header-actions">
          {dirty && <small>有未保存的更改</small>}
          <a href="#versions"><HistoryRegular fontSize={16}/>报告版本 ({reportCount})</a>
          {!isStreaming && <Button disabled={loading} onClick={onSaveAll}><SaveRegular fontSize={16}/>保存设置</Button>}
        </div>
      </div>
    </header>
  );
}
