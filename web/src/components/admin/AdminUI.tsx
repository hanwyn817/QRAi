import { Button, MessageBar, MessageBarBody, MessageBarActions, SearchBox } from "@fluentui/react-components";
import { Modal } from "../Modal";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRightRegular, ArrowDownloadRegular, MailInboxRegular, AddRegular, ArrowUploadRegular, DismissRegular } from "@fluentui/react-icons";
import { Link } from "react-router-dom";
import type { ApiResponse } from "../../lib/api";

export function formatMinute(value?: string | null) {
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

export const plans = [
  { value: "free", label: "Free" },
  { value: "pro", label: "Pro" },
  { value: "max", label: "Max" }
] as const;

export function useAdminList<T>(fetchList: () => Promise<ApiResponse<T>>) {
  const [data, setData] = useState<T | null>(null);
  const [pending, setPending] = useState(true);
  const [failure, setFailure] = useState("");
  const [query, setQuery] = useState("");
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const current = ++sequence.current;
    setPending(true);
    const result = await fetchList();
    if (current !== sequence.current) return;
    setPending(false);
    if (result.data) setData(result.data);
    setFailure(result.data ? "" : result.error || "列表加载失败");
  }, [fetchList]);
  useEffect(() => {
    reload();
    return () => { sequence.current++; };
  }, [reload]);
  const matches = (...values: (string | null)[]) =>
    values.some(value => value?.toLowerCase().includes(query.trim().toLowerCase()));
  return { data, reload, matches, list: { pending, failure, query, setQuery, reload } };
}

export function AdminHeader({ title, description, create, onCreate, disabled, transfer, warning }: {
  title: string; description: string; create: string; onCreate: () => void; disabled: boolean;
  transfer?: { onImport: React.ChangeEventHandler<HTMLInputElement>; onExport: () => void };
  warning?: string;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <header>
      <nav aria-label="所在位置" className="crumbs"><Link to="/">工作台</Link><ChevronRightRegular fontSize={15}/>{title}</nav>
      <div className="admin-heading">
        <div><h1>{title}</h1><p>{description}</p></div>
        <div>
          <div className="admin-tools">
            {transfer && <>
              <input hidden ref={file} type="file" accept="application/json" onChange={transfer.onImport}/>
              <Button className="secondary" disabled={disabled} onClick={() => file.current?.click()} title="导入 JSON"><ArrowUploadRegular/>导入</Button>
              <Button className="secondary" disabled={disabled} onClick={transfer.onExport} title="导出全部 JSON"><ArrowDownloadRegular/>导出</Button>
            </>}
            <Button appearance="primary" onClick={onCreate} disabled={disabled}><AddRegular/>{create}</Button>
          </div>
          {warning && <small className="export-warning">{warning}</small>}
        </div>
      </div>
    </header>
  );
}

type ListProps = {
  list: ReturnType<typeof useAdminList>["list"];
  label: string; placeholder: string; total: number; count: number;
  reset?: () => void; filters?: React.ReactNode; children: React.ReactNode;
};

export function AdminList({ list, label, placeholder, total, count, reset, filters, children }: ListProps) {
  const { pending, failure, query, setQuery, reload } = list;
  return (
    <section className="admin-sheet" aria-busy={pending}>
      <div className="list-head">
        <h2>{label}<span>{count === total ? total : `${count} / ${total}`}</span></h2>
        <div className="list-filters">
          {filters}
          <SearchBox className="admin-search" aria-label={placeholder} placeholder={placeholder} value={query} onChange={(_, data) => setQuery(data.value)}/>
        </div>
      </div>
      {failure && <div className="list-state" role="alert">{failure}<Button onClick={reload}>重新加载</Button></div>}
      {count ? children : !failure && <div className="list-state" role="status">
        <MailInboxRegular fontSize={34}/>
        {pending ? "正在加载…" : !total ? "暂无记录" : <>没有匹配的记录
          <Button className="secondary" onClick={() => { setQuery(""); reset?.(); }}>清空筛选</Button>
        </>}
      </div>}
    </section>
  );
}

export function Feedback({ error, notice, dismiss }: { error: string | null; notice: string | null; dismiss: () => void }) {
  if (!error && !notice) return null;
  return (
    <MessageBar className="admin-message" intent={error ? "error" : "success"} role={error ? "alert" : "status"}>
      <MessageBarBody>{error || notice}</MessageBarBody>
      <MessageBarActions containerAction={<Button appearance="subtle" onClick={dismiss} aria-label="关闭提示" icon={<DismissRegular/>}/>}/>
    </MessageBar>
  );
}

export function AdminDialog({ title, submit, onSave, onCancel, busy, error, children, wide }: {
  title: string; submit: string; onSave: () => void; onCancel: () => void;
  busy: boolean; error: string | null; children: React.ReactNode; wide?: boolean;
}) {
  return (
    <Modal open className={wide ? "admin-dialog large" : "admin-dialog"} title={title} busy={busy} onClose={onCancel}>
      <form onSubmit={e => { e.preventDefault(); if (!busy) onSave(); }}>
        <fieldset disabled={busy}>{children}</fieldset>
        {error && <div role="alert" className="error">{error}</div>}
        <footer>
          <Button type="button" className="secondary" disabled={busy} onClick={onCancel}>取消</Button>
          <Button type="submit" appearance="primary" disabled={busy}>{busy ? "处理中…" : submit}</Button>
        </footer>
      </form>
    </Modal>
  );
}
