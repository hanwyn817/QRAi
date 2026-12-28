import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, FileText, FolderOpen, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

type Project = NonNullable<Awaited<ReturnType<typeof api.listProjects>>["data"]>["projects"][number];
type Panel = "guide" | "create" | Project;

function formatMinute(value?: string | null) {
  if (!value) return "尚未生成报告";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", {
    dateStyle: "short", timeStyle: "short"
  });
}

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(true);
  const [listError, setListError] = useState("");
  const [title, setTitle] = useState<string>(location.state?.draft ?? "");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setPending(true);
    api.listProjects().then(({ data, error }) => {
      if (!active) return;
      setProjects(data?.projects ?? []);
      setListError(error ?? "");
      setPending(false);
    });
    return () => { active = false; };
  }, [user, refresh]);

  useEffect(() => {
    if (user && location.state?.draft) {
      setPanel("create");
      navigate("/", { replace: true, state: null });
    }
  }, [user, location.state, navigate]);

  useEffect(() => {
    setError("");
    if (panel) {
      dialog.current?.showModal();
      input.current?.focus();
    } else {
      dialog.current?.close();
    }
  }, [panel]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!panel || panel === "guide" || busy) return;
    if (panel === "create" && !title.trim()) {
      setError("请输入项目名称");
      input.current?.focus();
      return;
    }
    if (!user) {
      navigate("/login", { state: { from: "/", draft: title.trim() } });
      return;
    }
    setBusy(true);
    setError("");
    if (panel === "create") {
      const result = await api.createProject(title.trim());
      if (result.data) navigate(`/projects/${result.data.id}`);
      else setError(result.error ?? "创建失败");
    } else {
      const result = await api.deleteProject(panel.id);
      if (result.error) setError(result.error);
      else {
        setProjects(items => items.filter(item => item.id !== panel.id));
        setPanel(null);
      }
    }
    setBusy(false);
  }

  const filtered = projects.filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="dashboard">
      <section className="hero-card">
        <h1><span>AI</span> 驱动的<wbr/>质量风险评估</h1>
        <p>依据 ICH 与 GMP 规范，智能分析质量风险，快速生成专业评估报告。</p>
        <div className="hero-actions">
          <button disabled={authLoading} onClick={() => setPanel("create")}><Plus size={19}/>新建评估项目</button>
          <button className="outline" onClick={() => setPanel("guide")}><BookOpen size={18}/>使用指南</button>
        </div>
      </section>
      <section className="workspace">
        <div className="workspace-heading">
          <h2><FolderOpen size={23}/>我的项目</h2>
          {user && projects.length > 0 && (
            <label className="search"><Search size={17}/>
              <input type="search" aria-label="搜索项目" placeholder="搜索项目名称" value={query} onChange={e => setQuery(e.target.value)}/>
            </label>
          )}
        </div>
        {authLoading || (user && pending) ? <div className="placeholder" role="status">正在加载项目…</div>
          : !user ? (
            <div className="placeholder">
              <img src="/folder.svg" width="138" alt=""/>
              <h3>登录后查看你的项目</h3>
              <p>集中管理评估项目，随时查看历史报告和版本。</p>
              <Link to="/login">立即登录 <ArrowRight size={16}/></Link>
            </div>
          ) : listError ? <div className="placeholder" role="alert">{listError}<button onClick={() => setRefresh(n => n + 1)}>重新加载</button></div>
          : !projects.length ? <div className="placeholder"><h3>还没有评估项目</h3><button onClick={() => setPanel("create")}>创建第一个项目</button></div>
          : !filtered.length ? <div className="placeholder">未找到匹配的项目<button className="outline" onClick={() => setQuery("")}>清空搜索</button></div>
          : <div className="project-grid">
            {filtered.map(project => (
              <article key={project.id} className="project-card">
                <Link to={`/projects/${project.id}`}>
                  <FileText size={22}/>
                  <h3>{project.title}</h3>
                  <span>{project.status === "completed" ? "已完成" : project.status === "draft" ? "草稿" : project.status} · {project.report_count ?? 0} 个版本</span>
                  <small>最近完成　{formatMinute(project.latest_completed_at)}</small>
                </Link>
                <button className="icon-btn" aria-label={`删除项目 ${project.title}`} onClick={() => setPanel(project)}><Trash2 size={17}/></button>
              </article>
            ))}
          </div>}
      </section>
      <dialog ref={dialog} aria-labelledby="panel-title" onCancel={e => busy ? e.preventDefault() : setPanel(null)}>
        <button className="icon-btn" aria-label="关闭" disabled={busy} onClick={() => setPanel(null)}><X size={20}/></button>
        <h2 id="panel-title">{panel === "guide" ? "使用指南" : panel === "create" ? "新建评估项目" : "删除项目？"}</h2>
        {panel === "guide" ? <>
          <ol>
            <li>填写项目名称，登录后确认创建。</li>
            <li>选择报告模板，填写评估范围和相关信息，可上传参考资料。</li>
            <li>选择模型并生成报告，核对风险分析与控制措施。历史版本可在项目内查看。</li>
          </ol>
          <button onClick={() => setPanel("create")}>新建评估项目</button>
        </> : panel && <form onSubmit={submit}>
          {panel === "create" ? <>
            <label>项目名称
              <input ref={input} disabled={busy} required placeholder="例如：固体制剂车间洁净区风险评估" value={title}
                onChange={e => { setTitle(e.target.value); setError(""); }}/>
            </label>
            {!user && <p className="muted">登录后将保留项目名称，确认后即可创建。</p>}
          </> : <p>项目「{panel.title}」的所有报告和设置将一并删除，且无法恢复。</p>}
          {error && <p role="alert" className="error">{error}</p>}
          <footer>
            <button type="button" disabled={busy} className="outline" onClick={() => setPanel(null)}>取消</button>
            <button disabled={busy || authLoading} className={panel === "create" ? "" : "remove"}>
              {busy ? "处理中…" : panel !== "create" ? "确认删除" : user ? "创建项目" : "登录并继续"}
            </button>
          </footer>
        </form>}
      </dialog>
    </div>
  );
}
