import { Button, Card, Field, Input, MessageBar, MessageBarBody } from "@fluentui/react-components";
import { EyeRegular, EyeOffRegular } from "@fluentui/react-icons";
import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export default function Login({ creating = false }: { creating?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [adminKey, setAdminKey] = useState("");
  const { login, register } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const err = creating ? await register(email, password, adminKey || undefined) : await login(email, password);
    setLoading(false);
    if (err) {
      setError(err);
      return;
    }
    navigate(location.state?.from ?? "/", { replace: true, state: location.state });
  };

  return (
    <div className="auth-page">
      <Card className="auth-card">
        <Link className="back-home" to="/"><img width="32" src="/mark.svg" alt="" />返回工作台</Link>
        <h1>{creating ? "创建 QRAi 账户" : "欢迎回到 QRAi"}</h1>
        <p className="muted">{creating ? "开启你的风险评估项目，模板与报告集中管理。" : "进入质量风险评估工作台，继续你的评估项目。"}</p>
        <form onSubmit={handleSubmit} className="form">
          <Field label="邮箱" required>
            <Input size="large" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" type="email" required/>
          </Field>
          <Field label={creating ? "密码（至少 6 位）" : "密码"} required>
            <Input size="large" value={password} onChange={e => setPassword(e.target.value)}
              autoComplete={creating ? "new-password" : "current-password"} minLength={creating ? 6 : undefined}
              type={visible ? "text" : "password"} required contentAfter={
                <Button type="button" appearance="subtle" aria-label={visible ? "隐藏密码" : "显示密码"}
                  icon={visible ? <EyeOffRegular/> : <EyeRegular/>} onClick={() => setVisible(!visible)}/>
              }/>
          </Field>
          {creating && <Field label="管理员密钥（可选）">
            <Input size="large" value={adminKey} onChange={e => setAdminKey(e.target.value)} type="password"/>
          </Field>}
          {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
          <Button size="large" appearance="primary" type="submit" disabled={loading}>
            {creating ? (loading ? "创建中..." : "创建账户") : (loading ? "登录中..." : "登录")}
          </Button>
        </form>
        <div className="auth-footer">
          <span>{creating ? "已有账号？" : "还没有账号？"}</span>
          <Link state={location.state} to={creating ? "/login" : "/register"}>{creating ? "立即登录" : "创建账户"}</Link>
        </div>
      </Card>
    </div>
  );
}
