import { Button, Card, Tab, TabList } from "@fluentui/react-components";
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRegular, ArrowRightRegular, CheckmarkRegular, ClockRegular, BrainCircuitRegular, GaugeRegular, LockClosedRegular, ShieldCheckmarkRegular, PeopleRegular } from "@fluentui/react-icons";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

const TIERS = [
  {
    id: "free", name: "Free", price: "0", highlight: "适合试用",
    features: ["基础模型访问", "每月有限评估次数", "基础模板库"]
  },
  {
    id: "pro", name: "Pro", price: "199", highlight: "适合小团队",
    features: ["更丰富模型访问", "更高评估配额", "模板与报告高级管理"]
  },
  {
    id: "max", name: "Max", price: "499", highlight: "适合企业",
    features: ["全量模型访问", "更高并发与配额", "专属支持与审计"]
  }
] as const;

type Plan = typeof TIERS[number]["id"];
type ModelTiers = Record<Plan, string[]>;

const COMPARISON = [
  { label: "模型范围", icon: BrainCircuitRegular, values: [
    "基础模型",
    <>基础模型<span className="scope-extra"> + Pro 专属</span></>,
    <>Pro 模型<span className="scope-extra"> + Max 专属</span></>
  ] },
  { label: "评估配额", icon: GaugeRegular, values: ["低", "中", "高"] },
  { label: "团队协作", icon: PeopleRegular, values: ["基础", "标准", "高级"] },
  { label: "支持与审计", icon: ShieldCheckmarkRegular, values: ["无", "标准", "专属"] }
];

function TierArt({ layers }: { layers: number }) {
  return (
    <div aria-hidden="true" className="tier-art">
      {Array.from({ length: layers }, (_, i) => <span key={i} style={{ bottom: 15 + i * 13 }}/>)}
    </div>
  );
}

function ModelList() {
  const { user, loading } = useAuth();
  const [models, setModels] = useState<ModelTiers | null>(null);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setFailure(false);
    api.listModelTiers().then(({ data }) => {
      if (!active) return;
      if (!data?.tiers) {
        setFailure(true);
        return;
      }
      const { free, pro, max } = data.tiers;
      const freeSet = new Set(free);
      const proSet = new Set(pro);
      setModels({
        free,
        pro: pro.filter(name => !freeSet.has(name)),
        max: max.filter(name => !proSet.has(name))
      });
    });
    return () => { active = false; };
  }, [user, attempt]);

  if (!loading && !user) {
    return (
      <div className="plan-message">
        <LockClosedRegular fontSize={16}/>登录后可查看各等级的模型清单
        <Link to="/login" state={{ from: "/pricing" }}>登录查看<ArrowRightRegular fontSize={15}/></Link>
      </div>
    );
  }
  if (failure) {
    return <div className="plan-message" role="alert">模型清单加载失败<Button appearance="subtle" onClick={() => setAttempt(n => n + 1)}>重新加载</Button></div>;
  }
  if (!models) return <div role="status" className="plan-message">正在加载模型清单…</div>;

  return (
    <details className="model-scope" open>
      <summary>模型清单</summary>
      <div>
        {TIERS.map(({ id, name }) => (
          <section key={id}>
            <h3>{id === "free" ? "基础模型" : `${name} 专属模型`}</h3>
            {models[id].length > 0 ? <ul>{models[id].map(model => <li key={model}>{model}</li>)}</ul>
              : <span>{id === "free" ? "暂无可用模型" : "暂无专属模型"}</span>}
          </section>
        ))}
      </div>
    </details>
  );
}

export default function Pricing() {
  const { user } = useAuth();
  const current = user ? user.plan ?? "free" : null;
  const comparison = useRef<HTMLElement>(null);
  const [focus, setFocus] = useState<Plan | null>(null);
  const [mobilePlan, setMobilePlan] = useState<Plan | null>(null);
  const visible = mobilePlan ?? current ?? "free";

  const compare = (id: Plan) => {
    setFocus(id);
    comparison.current?.focus({ preventScroll: true });
    comparison.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  };

  return (
    <div className="pricing-page">
      <header className="pricing-heading">
        <h1>价格与权益</h1>
        <p>按团队规模和评估需求，对比各等级的模型、配额与服务。</p>
      </header>
      <TabList selectedValue={visible} aria-label="查看方案" className="plan-switch">
        {TIERS.map(tier => (
          <Tab key={tier.id} value={tier.id} onClick={() => { setMobilePlan(tier.id); setFocus(null); }}>
            {tier.name}
          </Tab>
        ))}
      </TabList>
      <div className="plan-grid">
        {TIERS.map((tier, i) => (
          <Card key={tier.id} className={`tier ${tier.id}`} data-visible={visible === tier.id}>
            <TierArt layers={i + 1}/>
            <h2>{tier.name}{tier.id === current && <small>当前方案</small>}</h2>
            <p>{tier.highlight}</p>
            <div className="tier-price"><span>¥</span>{tier.price}<small>/ 月</small></div>
            <ul>
              {tier.features.map(feature => <li key={feature}><CheckmarkRegular fontSize={16}/>{feature}</li>)}
            </ul>
            <Button appearance={tier.id === "pro" ? "primary" : "outline"} aria-label={`查看 ${tier.name} 权益对比`} onClick={() => compare(tier.id)}>
              查看权益对比<ArrowDownRegular fontSize={16}/>
            </Button>
          </Card>
        ))}
      </div>
      <p className="availability"><ClockRegular fontSize={15}/>方案开通功能即将上线</p>
      <section className="benefits" ref={comparison} tabIndex={-1} aria-label="权益对比">
        <header>
          <h2>权益对比</h2>
          {focus ? <Button appearance="subtle" onClick={() => setFocus(null)}>取消高亮</Button> : <span>点击方案名称高亮该列</span>}
        </header>
        <table>
          <thead>
            <tr>
              <th scope="col">权益</th>
              {TIERS.map(tier => (
                <th scope="col" key={tier.id} className={focus === tier.id ? "chosen" : ""}>
                  <Button appearance="subtle" aria-pressed={focus === tier.id} onClick={() => { setMobilePlan(tier.id); setFocus(focus === tier.id ? null : tier.id); }}>{tier.name}</Button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map(({ label, icon: Icon, values }) => (
              <tr key={label}>
                <th scope="row"><span><Icon fontSize={17}/>{label}</span></th>
                {TIERS.map(({ id }, i) => <td key={id} className={focus === id ? "chosen" : ""}>{values[i]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <ModelList key={user?.id}/>
      </section>
    </div>
  );
}
