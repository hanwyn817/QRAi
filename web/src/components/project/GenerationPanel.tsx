import { Button, ProgressBar, Spinner, useModalAttributes } from "@fluentui/react-components";
import { Modal } from "../Modal";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PulseRegular, ErrorCircleRegular, ArrowDownRegular, CheckmarkRegular, CheckmarkCircleRegular, StopRegular, ClockRegular, OpenRegular, FullScreenMaximizeRegular, FullScreenMinimizeRegular, PauseRegular, SquareRegular, DismissRegular } from "@fluentui/react-icons";

export type WorkflowStepStatus = "pending" | "running" | "done" | "error";
export type RunPhase = "connecting" | "queued" | "running" | "stopping" | "stopped" | "completed" | "failed" | "interrupted";

interface WorkflowStep {
  id: string;
  status: WorkflowStepStatus;
  label: string;
}

interface GenerationPanelProps {
  phase: RunPhase;
  started: number;
  version?: number;
  reportId?: string;
  model: string;
  quota: string | null;
  detail: string;
  steps: WorkflowStep[];
  current: string | null;
  selected: string | null;
  review: (step: string | null) => void;
  chars: number;
  speed: string;
  tokens: number | null;
  onStop: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

const labels: Record<RunPhase, string> = {
  connecting: "正在连接评估服务", queued: "排队中", running: "评估中", stopping: "正在确认停止状态",
  stopped: "评估已停止", completed: "评估完成", failed: "评估失败", interrupted: "连接已中断"
};

function Timer({ started, live }: { started: number; live: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!live) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [started, live]);
  const seconds = Math.max(0, Math.floor((now - started) / 1000));
  return <span className="run-time"><ClockRegular fontSize={15}/>{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</span>;
}

export function GenerationPanel({
  phase, started, version, reportId, model, quota, detail, steps, current, selected,
  review, chars, speed, tokens, onStop, onClose, children
}: GenerationPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { modalAttributes } = useModalAttributes({ trapFocus: true, legacyTrapFocus: true });
  const live = ["connecting", "queued", "running", "stopping"].includes(phase);
  const waiting = phase === "connecting" || phase === "queued";
  const done = steps.filter(step => step.status === "done").length;
  const viewed = steps.find(step => step.id === (selected ?? current));
  const running = steps.find(step => step.id === current);
  const following = selected === null;
  const statusText = phase === "running" && running ? running.label :
    !live ? (running ? `最后步骤 · ${running.label}` : "尚未进入评估步骤") : labels[phase];

  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, [started]);

  useEffect(() => {
    if (!live) setDialogOpen(false);
  }, [live]);

  useEffect(() => {
    if (!expanded) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !dialogOpen) setExpanded(false);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", escape);
    };
  }, [expanded, dialogOpen]);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [viewed?.id]);

  useLayoutEffect(() => {
    const el = body.current;
    if (el && following && live) el.scrollTop = el.scrollHeight;
  }, [following, live, chars, expanded, viewed?.id]);

  function follow() {
    review(null);
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }

  return (
    <section ref={panel} tabIndex={-1} {...(expanded ? modalAttributes : {})}
      role={expanded ? "dialog" : undefined} aria-modal={expanded || undefined}
      aria-label="评估预览" className={`generation sheet ${phase} ${expanded ? "expanded" : ""}`}>
      <header className="run-head">
        <div className="run-title">
          <span className="run-symbol" aria-hidden="true">
            {live ? <PulseRegular/> : phase === "completed" ? <CheckmarkCircleRegular/> : phase === "stopped" ? <StopRegular/> : <ErrorCircleRegular/>}
          </span>
          <div className="run-heading">
            <h2>{live ? "实时生成预览" : labels[phase]}</h2>
            <div className="run-meta">
              {version != null && <span>版本 {version}</span>}
              <span>{model}</span><Timer started={started} live={live}/>
              {quota && <span>{quota}</span>}
              {tokens != null && <span>{tokens.toLocaleString()} Token</span>}
            </div>
          </div>
        </div>
        <div className="run-actions">
          {live ? (
            <Button className="stop" disabled={phase === "stopping"} onClick={() => setDialogOpen(true)}>
              <SquareRegular fontSize={14}/>{phase === "stopping" ? "停止中…" : "停止评估"}
            </Button>
          ) : phase === "completed" && reportId ? (
            <a className="open-report" href={`/reports/${reportId}`} target="_blank" rel="noopener noreferrer">查看报告<OpenRegular fontSize={15}/></a>
          ) : null}
          {(live || current || expanded) && <Button appearance="subtle" className="run-icon" aria-label={expanded ? "退出放大" : "放大预览"} title={expanded ? "退出放大" : "放大预览"}
            onClick={() => setExpanded(!expanded)}>{expanded ? <FullScreenMinimizeRegular fontSize={18}/> : <FullScreenMaximizeRegular fontSize={18}/>}</Button>}
          {!live && <Button appearance="subtle" className="run-icon" title="关闭预览，返回项目设置" aria-label="关闭预览" onClick={onClose}><DismissRegular fontSize={19}/></Button>}
        </div>
      </header>

      <div className="run-progress" aria-live="polite">
        <div><span>{live && <Spinner size="extra-tiny"/>}{statusText}</span>
          <span>已完成 {done} / {steps.length} 步</span>
        </div>
        <ProgressBar thickness="large" aria-label="评估步骤进度" value={done} max={steps.length}/>
        {detail && <p>{detail}</p>}
      </div>

      {(live || current) && <div className="run-grid">
        <nav aria-label="评估步骤" className="run-steps">
          {steps.map((step, index) => {
            const state = step.status === "running" && !live ? phase : step.status;
            const text = state === "done" ? "已完成" : state === "pending" ? (live ? "待执行" : "未执行")
              : state === "running" ? "进行中" : state === "stopped" ? "已停止" : state === "interrupted" ? "已中断" : "异常";
            return (
              <Button appearance="subtle" key={step.id} className={`run-step ${state}`} disabled={state === "pending"}
                aria-pressed={viewed?.id === step.id} onClick={() => review(step.id)}>
                <span>{state === "done" ? <CheckmarkRegular fontSize={16}/> : state === "running" ? <Spinner size="extra-tiny" appearance="inverted"/> : index + 1}</span>
                <strong>{step.label}<small>{text}</small></strong>
              </Button>
            );
          })}
        </nav>

        <div className="run-output">
          <header>
            <h3>{viewed?.label ?? "评估进度"}</h3>
            {live && current && <Button onClick={() => following ? review(current) : follow()}>
              {following ? <><PauseRegular fontSize={14}/>暂停跟随</> : <><ArrowDownRegular fontSize={15}/>跟随最新</>}
            </Button>}
            {!live && !following && selected !== current && <Button onClick={() => review(null)}>返回最后一步</Button>}
          </header>
          <div ref={body} className="stream-body" tabIndex={0} aria-label="步骤输出" onScroll={event => {
            const el = event.currentTarget;
            if (live && current && following && el.scrollHeight - el.clientHeight - el.scrollTop > 30) review(current);
          }}>
            {!viewed ? <div className="run-wait">
              {waiting ? <Spinner size="medium"/> : <PulseRegular fontSize={30}/>}
              <strong>{waiting ? phase === "queued" ? "等待空闲评估位置" : "正在准备评估…" : labels[phase]}</strong>
              <span>{waiting ? "开始后会自动显示各步骤的输出。" : "暂无步骤输出"}</span>
            </div> : children}
          </div>
          <footer>
            <span>{waiting ? "等待评估开始" : live && following ? "自动跟随" : live ? "已暂停跟随，评估仍在进行" : "步骤回顾"}</span>
            {chars > 0 && <span>{chars.toLocaleString()} 字符 · {speed} 字符/秒</span>}
          </footer>
        </div>
      </div>}
      <Modal open={dialogOpen && live} className="stop-dialog" onClose={() => setDialogOpen(false)}
        title={phase === "queued" ? "退出评估队列？" : "停止本次评估？"}>
        <p>{waiting ? "确认后将取消本次请求。" : "停止后无法从当前步骤继续。已收到的内容可在本页回看。"}已扣除的评估次数不会退回。</p>
        <footer>
          <Button onClick={() => setDialogOpen(false)}>{phase === "queued" ? "继续等待" : "继续评估"}</Button>
          <Button className="confirm-stop" disabled={!live || phase === "stopping"} onClick={() => { setDialogOpen(false); onStop(); }}>确认停止</Button>
        </footer>
      </Modal>
    </section>
  );
}
