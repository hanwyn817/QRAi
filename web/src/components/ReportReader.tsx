import { Button, ProgressBar } from "@fluentui/react-components";
import { Modal } from "./Modal";
import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRegular, BookOpenRegular, TextBulletListTreeRegular, SubtractRegular, PanelLeftContractRegular, PanelLeftExpandRegular, AddRegular } from "@fluentui/react-icons";

type Chapter = { node: HTMLElement; label: string; level: number };

// Keep the rendered Markdown intact while the toolbar and outline update.
const ReportBody = React.memo(function ReportBody({ html }: { html: string }) {
  return <article className="markdown-body" dangerouslySetInnerHTML={{ __html: html }}/>;
});

export function ReportReader({ html }: { html: string }) {
  const sidebar = useRef<HTMLElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const lastJump = useRef<{ index: number; y: number } | null>(null);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [size, setSize] = useState(16);
  const [wide, setWide] = useState(false);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const root = paper.current!;
    const headings = Array.from(root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"));
    if (headings[0]?.tagName === "H1" && headings.length > 1 &&
        !headings.slice(1).some(node => node.tagName === "H1")) headings.shift();
    setChapters(headings.map(node => ({
      node, label: node.innerText.trim(), level: Number(node.tagName.slice(1))
    })).filter(item => item.label));
  }, [html]);

  useEffect(() => {
    const root = paper.current!;
    const bar = toolbar.current!;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = bar.getBoundingClientRect().bottom;
      const bounds = root.getBoundingClientRect();
      const range = bounds.height - (window.innerHeight - top);
      const percent = range <= 0 ? 100 : Math.round(100 * (top - bounds.top) / range);
      setProgress(Math.min(100, Math.max(0, percent)));
      let current = 0;
      for (let i = 0; i < chapters.length; i++) {
        if (chapters[i].node.getBoundingClientRect().top > top + 32) break;
        current = i;
      }
      if (range > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        current = Math.max(0, chapters.length - 1);
      }
      // Several chapters may share the same scroll position near the end.
      if (lastJump.current?.y !== window.scrollY) lastJump.current = null;
      setActive(lastJump.current?.index ?? current);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const measure = () => {
      setOverflow(Array.from(root.querySelectorAll("table")).some(t => t.scrollWidth > t.clientWidth + 1));
      schedule();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(bar);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
    };
  }, [chapters, size]);

  useEffect(() => {
    const selected = sidebar.current?.querySelector<HTMLElement>("[aria-current]");
    if (!selected) return;
    const nav = selected.parentElement!;
    const item = selected.getBoundingClientRect();
    const list = nav.getBoundingClientRect();
    if (item.top < list.top) nav.scrollTop += item.top - list.top;
    if (item.bottom > list.bottom) nav.scrollTop += item.bottom - list.bottom;
  }, [active, wide]);

  const jump = (chapter: Chapter) => {
    setDialogOpen(false);
    const bar = toolbar.current!;
    const offset = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight + 20;
    window.scrollBy({ top: chapter.node.getBoundingClientRect().top - offset });
    const index = chapters.indexOf(chapter);
    lastJump.current = { index, y: window.scrollY };
    setActive(index);
  };

  const base = Math.min(...chapters.map(item => item.level));
  const outline = (
    <nav className="chapter-list" aria-label="报告目录">
      {chapters.map((chapter, index) => (
        <Button appearance="subtle" key={index} aria-current={index === active ? "location" : undefined}
          style={{ paddingLeft: 14 + Math.min(3, chapter.level - base) * 16 }}
          onClick={() => jump(chapter)}>{chapter.label}</Button>
      ))}
    </nav>
  );

  return (
    <div className={`reader ${wide || !chapters.length ? "expanded" : ""}`}>
      {!!chapters.length && !wide && (
        <aside className="reader-side" ref={sidebar}>
          <h2><TextBulletListTreeRegular fontSize={18}/>报告目录</h2>
          {outline}
          <div className="reading-progress">
            <span>阅读进度</span><strong>{progress}%</strong>
            <ProgressBar aria-label="阅读进度" max={100} value={progress}/>
          </div>
        </aside>
      )}
      <div className="reader-paper">
        <div className="reader-toolbar" ref={toolbar}>
          <h2><BookOpenRegular fontSize={18}/>报告正文</h2>
          {!!chapters.length && <>
            <Button appearance="subtle" className="desktop-outline" onClick={() => setWide(!wide)}>
              {wide ? <PanelLeftExpandRegular fontSize={17}/> : <PanelLeftContractRegular fontSize={17}/>}
              {wide ? "显示目录" : "收起目录"}
            </Button>
            <Button appearance="subtle" className="mobile-outline" onClick={() => setDialogOpen(true)}>
              <TextBulletListTreeRegular fontSize={18}/>目录
            </Button>
          </>}
          <div className="font-controls" role="group" aria-label="正文字号">
            <Button appearance="subtle" aria-label="缩小字号" title="缩小字号" disabled={size <= 14} onClick={() => setSize(size - 1)}><SubtractRegular fontSize={16}/></Button>
            <Button appearance="subtle" aria-label="重置字号" title="重置字号" onClick={() => setSize(16)}>{size}px</Button>
            <Button appearance="subtle" aria-label="放大字号" title="放大字号" disabled={size >= 22} onClick={() => setSize(size + 1)}><AddRegular fontSize={16}/></Button>
          </div>
          <Button appearance="subtle" title="返回顶部" aria-label="返回顶部" onClick={() => { lastJump.current = null; setActive(0); window.scrollTo({ top: 0 }); }}><ArrowUpRegular fontSize={18}/></Button>
        </div>
        {overflow && <div className="table-tip">宽表格可左右滚动查看完整内容</div>}
        <div className="reader-content" ref={paper} style={{ fontSize: size }}>
          <ReportBody html={html}/>
        </div>
      </div>
      <Modal open={dialogOpen} onClose={() => setDialogOpen(false)} title="报告目录" closeLabel="关闭目录" className="chapter-dialog">
        {outline}
      </Modal>
    </div>
  );
}
