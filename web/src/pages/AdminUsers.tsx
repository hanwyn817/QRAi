import { Button, Field, Input, Select, Table, TableBody, TableHeader, TableRow, TableCell, TableHeaderCell } from "@fluentui/react-components";
import { DeleteRegular } from "@fluentui/react-icons";
import React, { useState } from "react";
import { AdminDialog, AdminHeader, AdminList, Feedback, formatMinute, useAdminList, plans } from "../components/admin/AdminUI";
import { api } from "../lib/api";

type AdminUser = NonNullable<Awaited<ReturnType<typeof api.listUsers>>["data"]>["users"][number];

function formatDate(value?: string | null) {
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
    day: "2-digit"
  }).format(date);
}

function formatQuotaRemaining(user: AdminUser) {
  if (user.plan === "max" || user.quota_is_unlimited) {
    return "不限";
  }
  if (typeof user.quota_remaining === "number") {
    return `${user.quota_remaining}`;
  }
  return "-";
}

export default function AdminUsers() {
  const { data, reload: loadUsers, list, matches } = useAdminList(api.listUsers);
  const users = data?.users ?? [];
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState({ email: "", password: "", plan: "free" as AdminUser["plan"] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quotaEdits, setQuotaEdits] = useState<Record<string, string>>({});

  const handleCreate = async () => {
    if (!form.email.trim() || !form.password.trim()) {
      setError("请输入邮箱与初始密码");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.createUser({
      email: form.email.trim(),
      password: form.password.trim(),
      plan: form.plan
    });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setForm({ email: "", password: "", plan: "free" });
    setCreating(false);
    setNotice("用户已创建");
    await loadUsers();
  };

  const handlePlanChange = async (user: AdminUser, plan: AdminUser["plan"]) => {
    if (!window.confirm(`将「${user.email}」的等级变更为 ${plan.toUpperCase()}？剩余次数将按新等级重置。`)) return;
    const userId = user.id;
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.updateUserPlan(userId, plan);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    clearQuota(userId);
    setNotice("用户等级已更新");
    await loadUsers();
  };

  const handleDelete = async (userId: string, email: string) => {
    if (!window.confirm(`确认删除用户「${email}」？该用户的所有项目和报告也将被删除，且无法恢复。`)) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.deleteUser(userId);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotice("用户已删除");
    await loadUsers();
  };

  const handleQuotaUpdate = async (userId: string) => {
    const raw = quotaEdits[userId] ?? users.find(u => u.id === userId)?.quota_remaining ?? 0;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
      setError("剩余次数必须为非负整数");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await api.updateUserQuotaRemaining(userId, value);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    clearQuota(userId);
    setNotice("剩余次数已更新");
    await loadUsers();
  };

  const clearQuota = (id: string) => {
    setQuotaEdits(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const items = users.filter(u => matches(u.email) && (!filter || filter === u.plan));
  const busy = loading || list.pending;
  const dismiss = () => { setError(null); setNotice(null); };
  const options = plans.map(plan => <option key={plan.value} value={plan.value}>{plan.label}</option>);

  return (
    <div className="admin-page">
      <AdminHeader title="用户管理" description="管理用户等级和评估次数。切换等级会按新等级重置配额。" create="新增用户"
        disabled={busy} onCreate={() => { dismiss(); setCreating(true); }}/>
      {!creating && <Feedback error={error} notice={notice} dismiss={dismiss}/>}
      <AdminList label="用户列表" list={list} total={users.length} count={items.length} placeholder="搜索邮箱"
        reset={() => setFilter("")} filters={
          <Select aria-label="筛选等级" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">全部等级</option>{options}
          </Select>
        }>
        <Table className="admin-table users">
          <TableHeader><TableRow><TableHeaderCell>用户 / 创建时间</TableHeaderCell><TableHeaderCell>等级</TableHeaderCell><TableHeaderCell>项目数</TableHeaderCell><TableHeaderCell>剩余次数</TableHeaderCell><TableHeaderCell>截止日期</TableHeaderCell><TableHeaderCell>操作</TableHeaderCell></TableRow></TableHeader>
          <TableBody>{items.map(user => (
            <TableRow key={user.id}>
              <TableCell><div className="identity">
                <span className="symbol avatar">{user.email.slice(0,1).toUpperCase()}</span>
                <div><strong>{user.email}</strong><small>{user.role === "admin" && <b>管理员</b>}{formatMinute(user.created_at)}</small></div>
              </div></TableCell>
              <TableCell data-title="等级"><Select aria-label={`${user.email} 的等级`} value={user.plan} disabled={busy}
                onChange={e => handlePlanChange(user, e.target.value as AdminUser["plan"])}>{options}</Select></TableCell>
              <TableCell data-title="项目数">{user.project_count ?? 0}</TableCell>
              <TableCell data-title="剩余次数">
                {user.plan === "max" || user.quota_is_unlimited ? "不限" :
                  <form className="quota" onSubmit={e => { e.preventDefault(); handleQuotaUpdate(user.id); }}>
                    <Input type="number" min="0" step="1" aria-label={`${user.email} 的剩余次数`} disabled={busy}
                      value={quotaEdits[user.id] ?? user.quota_remaining ?? 0}
                      onChange={e => setQuotaEdits(prev => ({ ...prev, [user.id]: e.target.value }))}/>
                    <Button type="submit" appearance="subtle" disabled={busy}>更新次数</Button>
                    {quotaEdits[user.id] !== undefined && <small>当前 {formatQuotaRemaining(user)}</small>}
                  </form>}
              </TableCell>
              <TableCell data-title="截止日期">{formatDate(user.quota_cycle_end)}</TableCell>
              <TableCell><div className="row-actions">
                <Button appearance="subtle" className="remove" disabled={busy || user.role === "admin"}
                  title={user.role === "admin" ? "管理员账号不可删除" : undefined}
                  onClick={() => handleDelete(user.id, user.email)}><DeleteRegular/>删除</Button>
              </div></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </AdminList>
      {creating && <AdminDialog title="新增用户" submit="创建用户" busy={loading} onSave={handleCreate} error={error}
        onCancel={() => { dismiss(); setCreating(false); setForm({ email: "", password: "", plan: "free" }); }}>
        <Field label="邮箱"><Input autoComplete="off" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></Field>
        <Field label="初始密码"><Input type="password" autoComplete="new-password" value={form.password}
          onChange={e => setForm({ ...form, password: e.target.value })}/></Field>
        <Field label="等级"><Select value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value as AdminUser["plan"] })}>{options}</Select></Field>
      </AdminDialog>}
    </div>
  );
}
