import defaultTemplate from "../../../resources/default-template.md?raw";
import { Button, Field, Input, Tab, TabList, Table, TableBody, TableHeader, TableRow, TableCell, TableHeaderCell, Textarea } from "@fluentui/react-components";
import { CloudArrowUpRegular, CopyRegular, DocumentTextRegular, EditRegular, DeleteRegular } from "@fluentui/react-icons";
import { renderMarkdown } from "../lib/markdown";
import React, { useState } from "react";
import { AdminDialog, AdminHeader, AdminList, Feedback, formatMinute, useAdminList } from "../components/admin/AdminUI";
import { api } from "../lib/api";

export default function AdminTemplates() {
  const { data, reload: loadTemplates, list, matches } = useAdminList(api.listTemplates);
  const templates = data?.templates ?? [];
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editContent, setEditContent] = useState("");
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUpload = async () => {
    if (!name.trim() || !file) {
      setError("请填写模板名称并选择文件");
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const form = new FormData();
    form.append("name", name.trim());
    form.append("description", description.trim());
    form.append("file", file);
    const result = await api.uploadTemplate(form);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setName("");
    setDescription("");
    setFile(null);
    setCreating(false);
    setNotice("模板已上传");
    await loadTemplates();
  };

  const handleEditStart = async (id: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.getTemplate(id);
    setLoading(false);
    if (!result.data) {
      setError(result.error ?? "模板加载失败");
      return;
    }
    setEditingId(id);
    setEditName(result.data.name);
    setEditDescription(result.data.description ?? "");
    setEditContent(result.data.content ?? "");
    setPreview(false);
  };

  const handleEditCancel = () => {
    setEditingId(null);
    setEditName("");
    setEditDescription("");
    setEditContent("");
  };

  const handleEditSave = async () => {
    if (!editingId) {
      return;
    }
    if (!editName.trim()) {
      setError("模板名称不能为空");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.updateTemplate(editingId, {
      name: editName.trim(),
      description: editDescription.trim(),
      content: editContent
    });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("模板已更新");
    handleEditCancel();
    await loadTemplates();
  };

  const handleDuplicate = async (id: string, templateName: string) => {
    if (!window.confirm(`确认复制模板「${templateName}」？`)) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.duplicateTemplate(id);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("模板副本已创建");
    await loadTemplates();
  };

  const handleDelete = async (id: string, templateName: string) => {
    if (!window.confirm(`确认删除模板「${templateName}」？删除后不可恢复。`)) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.deleteTemplate(id);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("模板已删除");
    await loadTemplates();
  };

  const handleExport = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.exportTemplates();
    setLoading(false);
    if (!result.data) {
      setError(result.error ?? "模板导出失败");
      return;
    }
    const payload = { templates: result.data.templates };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `templates-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("模板已导出");
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!selected) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    let payload: unknown = null;
    try {
      const text = await selected.text();
      payload = JSON.parse(text);
    } catch {
      setLoading(false);
      setError("导入文件不是有效的 JSON");
      return;
    }
    const templates = Array.isArray((payload as { templates?: unknown } | null)?.templates)
      ? ((payload as { templates: Array<{ name: string; description?: string | null; content: string }> }).templates ?? [])
      : null;
    if (!templates) {
      setLoading(false);
      setError("导入文件缺少 templates 字段");
      return;
    }
    const result = await api.importTemplates({ templates });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(`模板已导入（${result.data?.count ?? 0} 条）`);
    await loadTemplates();
  };

  const items = templates.filter(t => matches(t.name, t.description, t.id));
  const dismiss = () => { setError(null); setNotice(null); };
  const busy = loading || list.pending;

  return (
    <div className="admin-page">
      <AdminHeader title="模板管理" description="维护项目可选的 Markdown 报告模板。" create="上传模板"
        disabled={busy} onCreate={() => { dismiss(); setCreating(true); }}
        transfer={{ onImport: handleImportFile, onExport: handleExport }}/>
      {!creating && !editingId && <Feedback notice={notice} error={error} dismiss={dismiss}/>}
      <details className="admin-sheet preset-template">
        <summary>默认模板（中英双语） · 网站预设</summary>
        <p>未另选模板的项目会自动使用以下正文。预设模板只读，不参与导入和导出。</p>
        <pre>{defaultTemplate}</pre>
      </details>
      <AdminList label="自定义模板" list={list} total={templates.length} count={items.length} placeholder="搜索名称、描述或 ID">
        <Table className="admin-table templates">
          <TableHeader><TableRow><TableHeaderCell>模板名称</TableHeaderCell><TableHeaderCell>描述</TableHeaderCell><TableHeaderCell>更新时间</TableHeaderCell><TableHeaderCell>操作</TableHeaderCell></TableRow></TableHeader>
          <TableBody>{items.map(item => (
            <TableRow key={item.id}>
              <TableCell><div className="identity"><span className="symbol"><DocumentTextRegular/></span>
                <div><strong>{item.name}</strong><small>{item.id}</small></div>
              </div></TableCell>
              <TableCell data-title="描述">{item.description || "暂无描述"}</TableCell>
              <TableCell data-title="更新时间">{formatMinute(item.updated_at)}</TableCell>
              <TableCell><div className="row-actions">
                <Button appearance="subtle" disabled={busy} onClick={() => handleEditStart(item.id)}><EditRegular/>编辑</Button>
                <Button appearance="subtle" disabled={busy} onClick={() => handleDuplicate(item.id, item.name)}><CopyRegular/>复制</Button>
                <Button appearance="subtle" className="remove" disabled={busy} onClick={() => handleDelete(item.id, item.name)}><DeleteRegular/>删除</Button>
              </div></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </AdminList>
      {creating && <AdminDialog title="上传模板" submit="确认上传" onSave={handleUpload}
        busy={loading} error={error} onCancel={() => { dismiss(); setCreating(false); setName(""); setDescription(""); setFile(null); }}>
        <Field label="模板名称"><Input value={name} onChange={e => setName(e.target.value)}/></Field>
        <Field label="模板描述"><Input value={description} placeholder="选填，说明适用场景" onChange={e => setDescription(e.target.value)}/></Field>
        <label className="template-file"><CloudArrowUpRegular/>
          <strong>{file?.name || "点击选择或拖入 Markdown 文件"}</strong>
          <small>仅支持 .md 文件</small>
          <input type="file" aria-label="Markdown 文件" accept=".md" onChange={e => setFile(e.target.files?.[0] ?? null)}/>
        </label>
      </AdminDialog>}
      {editingId && <AdminDialog title="编辑模板" submit="保存修改" wide onSave={handleEditSave}
        busy={loading} error={error} onCancel={() => { dismiss(); handleEditCancel(); }}>
        <div className="admin-pair">
          <Field label="模板名称"><Input value={editName} onChange={e => setEditName(e.target.value)}/></Field>
          <Field label="模板描述"><Input value={editDescription} onChange={e => setEditDescription(e.target.value)}/></Field>
        </div>
        <div>
          <TabList className="view-options" selectedValue={preview ? "preview" : "edit"} aria-label="模板视图">
            <Tab value="edit" onClick={() => setPreview(false)}>编辑正文</Tab>
            <Tab value="preview" onClick={() => setPreview(true)}>预览</Tab>
          </TabList>
          {preview ? <div className="template-body markdown-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(editContent) }}/>
            : <Textarea resize="vertical" className="template-body" aria-label="模板内容" value={editContent} onChange={e => setEditContent(e.target.value)}/>}
        </div>
      </AdminDialog>}
    </div>
  );
}
