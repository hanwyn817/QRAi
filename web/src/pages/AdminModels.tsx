import { Button, Checkbox, Field, Input, Select } from "@fluentui/react-components";
import { BrainCircuitRegular, EditRegular, StarRegular, DeleteRegular } from "@fluentui/react-icons";
import React, { useState } from "react";
import { AdminDialog, AdminHeader, AdminList, Feedback, formatMinute, useAdminList, plans } from "../components/admin/AdminUI";
import { api } from "../lib/api";

const CATEGORY_OPTIONS = [
  { value: "text" as const, label: "文本生成模型", hint: "用于报告生成与评估推理" },
  { value: "embedding" as const, label: "Embedding 模型", hint: "用于向量检索与上下文构建" },
  { value: "rerank" as const, label: "Rerank 模型", hint: "用于候选排序（预留）" }
];
type AdminModel = NonNullable<Awaited<ReturnType<typeof api.listAdminModels>>["data"]>["models"][number];

const emptyModel = {
  name: "", category: "text" as AdminModel["category"], modelName: "", baseUrl: "",
  apiKey: "", isDefault: false, allowedPlans: ["free"] as AdminModel["allowed_plans"]
};

export default function AdminModels() {
  const { data, reload: loadModels, list, matches } = useAdminList(api.listAdminModels);
  const models = data?.models ?? [];
  const [creating, setCreating] = useState(false);
  const [category, setCategory] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyModel);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeModels = models.filter(model => model.is_active);
  const closeForm = () => {
    setForm(emptyModel);
    setEditingId(null);
    setCreating(false);
    setError(null);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.modelName.trim() || !form.baseUrl.trim() || (!editingId && !form.apiKey.trim())) {
      setError(editingId ? "请完整填写模型名称、标识与 Base URL" : "请完整填写模型名称、标识、Base URL 与 API Key");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const payload = {
      name: form.name.trim(),
      category: form.category,
      modelName: form.modelName.trim(),
      baseUrl: form.baseUrl.trim(),
      isDefault: form.isDefault,
      allowedPlans: form.allowedPlans
    };
    const apiKey = form.apiKey.trim();
    const result = editingId
      ? await api.updateModel(editingId, apiKey ? { ...payload, apiKey } : payload)
      : await api.createModel({ ...payload, apiKey });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(editingId ? "模型已更新" : "模型已保存");
    closeForm();
    await loadModels();
  };

  const togglePlan = (
    plans: Array<"free" | "pro" | "max">,
    plan: "free" | "pro" | "max"
  ) => {
    if (plans.includes(plan)) {
      const next = plans.filter((item) => item !== plan);
      return next.length > 0 ? next : plans;
    }
    return [...plans, plan];
  };

  const handleEditStart = (model: AdminModel) => {
    setEditingId(model.id);
    setForm({
      name: model.name,
      category: model.category,
      modelName: model.model_name,
      baseUrl: model.base_url,
      apiKey: "",
      isDefault: model.is_default,
      allowedPlans: model.allowed_plans.length > 0 ? model.allowed_plans : ["free"]
    });
    setError(null);
    setNotice(null);
  };

  const handleSetDefault = async (modelId: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.updateModel(modelId, { isDefault: true });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("默认模型已更新");
    await loadModels();
  };

  const handleDelete = async (modelId: string, modelName: string) => {
    if (!window.confirm(`确认删除模型「${modelName}」？删除后不可恢复。`)) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.deleteModel(modelId);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("模型已删除");
    await loadModels();
  };

  const handleExport = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.exportAdminModels();
    setLoading(false);
    if (!result.data) {
      setError(result.error ?? "模型导出失败");
      return;
    }
    const payload = { models: result.data.models };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `models-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("模型已导出");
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
    const rawModels = Array.isArray((payload as { models?: unknown } | null)?.models)
      ? ((payload as { models: Array<Record<string, unknown>> }).models ?? [])
      : null;
    if (!rawModels || rawModels.some(item => !item || typeof item !== "object")) {
      setLoading(false);
      setError("导入文件缺少 models 字段");
      return;
    }
    const modelsPayload = rawModels.map((model) => ({
      name: typeof model.name === "string" ? model.name : "",
      category: model.category as "text" | "embedding" | "rerank",
      model_name: typeof model.model_name === "string" ? model.model_name : typeof model.modelName === "string" ? model.modelName : "",
      base_url: typeof model.base_url === "string" ? model.base_url : typeof model.baseUrl === "string" ? model.baseUrl : "",
      api_key: typeof model.api_key === "string" ? model.api_key : typeof model.apiKey === "string" ? model.apiKey : "",
      is_default: typeof model.is_default === "boolean" ? model.is_default : typeof model.isDefault === "boolean" ? model.isDefault : undefined,
      is_active: typeof model.is_active === "boolean" ? model.is_active : typeof model.isActive === "boolean" ? model.isActive : undefined,
      allowed_plans: Array.isArray(model.allowed_plans)
        ? (model.allowed_plans as Array<"free" | "pro" | "max">)
        : Array.isArray(model.allowedPlans)
          ? (model.allowedPlans as Array<"free" | "pro" | "max">)
          : undefined
    }));
    const result = await api.importAdminModels({ models: modelsPayload });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice(`模型已导入（${result.data?.count ?? 0} 条）`);
    await loadModels();
  };

  const visible = activeModels.filter(model => (!category || model.category === category) &&
    matches(model.name, model.model_name, model.base_url));
  const busy = loading || list.pending;
  const dismiss = () => { setError(null); setNotice(null); };
  const options = CATEGORY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>);

  return (
    <div className="admin-page">
      <AdminHeader title="模型管理" description="配置 OpenAI 兼容模型，按类别指定默认模型和可用等级。"
        create="新增模型" onCreate={() => { dismiss(); setCreating(true); }} disabled={busy}
        transfer={{ onImport: handleImportFile, onExport: handleExport }} warning="导出的 JSON 含明文 API Key，请妥善保管。"/>
      {!creating && !editingId && <Feedback error={error} notice={notice} dismiss={dismiss}/>}
      <AdminList list={list} label="模型列表" total={activeModels.length} count={visible.length}
        placeholder="搜索名称、标识或地址" reset={() => setCategory("")}
        filters={<Select aria-label="筛选类别" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">全部类别</option>{options}
        </Select>}>
        {CATEGORY_OPTIONS.map(group => {
          const items = visible.filter(item => item.category === group.value);
          const defaultModel = activeModels.find(item => item.category === group.value && item.is_default);
          if (!items.length) return null;
          return (
            <section key={group.value} className="model-group">
              <header>
                <h3>{group.label}</h3><span>{group.hint}</span>
                <span>默认模型　{defaultModel?.name ?? "未设置"}</span>
              </header>
              <ul>{items.map(item => (
                <li key={item.id}>
                  <div className="identity">
                    <span className={`symbol ${item.category}`}><BrainCircuitRegular/></span>
                    <div><strong>{item.name}</strong><small>{item.model_name}</small></div>
                  </div>
                  <div className="endpoint">{item.base_url}<small>API Key　{item.api_key_masked || "已保存"}</small></div>
                  <div>
                    <div className="level-tags">{(item.allowed_plans.length ? item.allowed_plans : ["free"]).map(plan =>
                      <span key={plan}>{plan}</span>)}</div>
                    <small>更新于 {formatMinute(item.updated_at)}</small>
                  </div>
                  <div className="row-actions">
                    <Button appearance="subtle" className={item.is_default ? "default-model" : ""} disabled={busy || item.is_default}
                      onClick={() => handleSetDefault(item.id)}><StarRegular/>{item.is_default ? "默认" : "设为默认"}</Button>
                    <Button appearance="subtle" disabled={busy} onClick={() => handleEditStart(item)}><EditRegular/>编辑</Button>
                    <Button appearance="subtle" className="remove" disabled={busy} onClick={() => handleDelete(item.id, item.name)}><DeleteRegular/>删除</Button>
                  </div>
                </li>
              ))}</ul>
            </section>
          );
        })}
      </AdminList>
      {(creating || editingId) && <AdminDialog title={editingId ? "编辑模型" : "新增模型"} busy={loading}
        submit={editingId ? "保存修改" : "保存模型"} onSave={handleSave} onCancel={closeForm} error={error}>
        <div className="admin-pair">
          <Field label="模型名称"><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></Field>
          <Field label="模型类别"><Select value={form.category} onChange={e => setForm({ ...form, category: e.target.value as AdminModel["category"] })}>{options}</Select></Field>
        </div>
        <Field label="模型标识"><Input value={form.modelName} placeholder="例如 gpt-4o-mini" onChange={e => setForm({ ...form, modelName: e.target.value })}/></Field>
        <Field label="Base URL"><Input value={form.baseUrl} placeholder="https://api.openai.com/v1" onChange={e => setForm({ ...form, baseUrl: e.target.value })}/></Field>
        <Field label={<>API Key{editingId && "（留空保持不变）"}</>}><Input type="password" autoComplete="new-password" value={form.apiKey}
          onChange={e => setForm({ ...form, apiKey: e.target.value })}/></Field>
        <div className="plan-checks" role="group" aria-label="可用等级">
          可用等级
          {plans.map(plan => (
            <Checkbox key={plan.value} label={plan.label} checked={form.allowedPlans.includes(plan.value)}
              disabled={form.allowedPlans.length === 1 && form.allowedPlans.includes(plan.value)}
              onChange={() => setForm({ ...form, allowedPlans: togglePlan(form.allowedPlans, plan.value) })}/>
          ))}
        </div>
        <Checkbox label="设为该类别的默认模型" checked={form.isDefault} onChange={e => setForm({ ...form, isDefault: e.target.checked })}/>
        <small>使用 /chat/completions 与 /embeddings 接口。</small>
      </AdminDialog>}
    </div>
  );
}
