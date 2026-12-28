import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, Download, Inbox, Plus, Search, Upload, X } from "lucide-react";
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
      <nav aria-label="所在位置" className="crumbs"><Link to="/">工作台</Link><ChevronRight size={15}/>{title}</nav>
      <div className="admin-heading">
        <div><h1>{title}</h1><p>{description}</p></div>
        <div>
          <div className="admin-tools">
            {transfer && <>
              <input hidden ref={file} type="file" accept="application/json" onChange={transfer.onImport}/>
              <button className="secondary" disabled={disabled} onClick={() => file.current?.click()} title="导入 JSON"><Upload/>导入</button>
              <button className="secondary" disabled={disabled} onClick={transfer.onExport} title="导出全部 JSON"><Download/>导出</button>
            </>}
            <button onClick={onCreate} disabled={disabled}><Plus/>{create}</button>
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
          <label className="admin-search"><Search/>
            <input type="search" aria-label={placeholder} placeholder={placeholder} value={query} onChange={e => setQuery(e.target.value)}/>
          </label>
        </div>
      </div>
      {failure && <div className="list-state" role="alert">{failure}<button onClick={reload}>重新加载</button></div>}
      {count ? children : !failure && <div className="list-state" role="status">
        <Inbox size={34}/>
        {pending ? "正在加载…" : !total ? "暂无记录" : <>没有匹配的记录
          <button className="secondary" onClick={() => { setQuery(""); reset?.(); }}>清空筛选</button>
        </>}
      </div>}
    </section>
  );
}

export function Feedback({ error, notice, dismiss }: { error: string | null; notice: string | null; dismiss: () => void }) {
  if (!error && !notice) return null;
  return (
    <div className={error ? "admin-message problem" : "admin-message"} role={error ? "alert" : "status"}>
      {!error && <CheckCircle2/>}{error || notice}
      <button className="plain" onClick={dismiss} aria-label="关闭提示"><X/></button>
    </div>
  );
}

export function AdminDialog({ title, submit, onSave, onCancel, busy, error, children, wide }: {
  title: string; submit: string; onSave: () => void; onCancel: () => void;
  busy: boolean; error: string | null; children: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog className={wide ? "admin-dialog large" : "admin-dialog"} ref={ref} aria-label={title}
      onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }}>
      <form onSubmit={e => { e.preventDefault(); if (!busy) onSave(); }}>
        <header><h2>{title}</h2><button type="button" className="plain" aria-label="关闭" disabled={busy} onClick={onCancel}><X/></button></header>
        <fieldset disabled={busy}>{children}</fieldset>
        {error && <div role="alert" className="error">{error}</div>}
        <footer>
          <button type="button" className="secondary" disabled={busy} onClick={onCancel}>取消</button>
          <button disabled={busy}>{busy ? "处理中…" : submit}</button>
        </footer>
      </form>
    </dialog>
  );
}
