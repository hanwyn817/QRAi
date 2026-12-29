import defaultTemplate from "../../../resources/default-template.md?raw";
import { ReportStatus } from "../components/ReportStatus";
import { Button, Field, MessageBar, MessageBarBody, MessageBarActions, Select, Tab, TabList, Textarea } from "@fluentui/react-components";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardTextLtrRegular, AttachRegular, DocumentTextRegular, SparkleRegular, HistoryRegular, OpenRegular, DeleteRegular, DismissRegular, ChevronRightRegular } from "@fluentui/react-icons";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { extractTextFromFile } from "../lib/fileText";
import { renderMarkdown } from "../lib/markdown";
import { ReportHeader } from "../components/project/ReportHeader";
import { ModelSettings } from "../components/project/ModelSettings";
import { UploadPanel } from "../components/project/UploadPanel";
import { ProjectSettings } from "../components/project/ProjectSettings";
import { GenerationPanel, type RunPhase, type WorkflowStepStatus } from "../components/project/GenerationPanel";

const RISK_METHODS = ["五因素法", "流程法"];
const EVAL_TOOLS = [
  { value: "FMEA", label: "FMEA", disabled: false },
  { value: "FMECA", label: "FMECA（暂未开放）", disabled: true },
  { value: "HAZOP", label: "HAZOP（暂未开放）", disabled: true }
];
const ALLOWED_EVAL_TOOLS = new Set(["FMEA"]);

const normalizeEvalTool = (value: string | null | undefined) => {
  return value && ALLOWED_EVAL_TOOLS.has(value) ? value : "FMEA";
};
const formatProcessSteps = (steps?: Array<{ step_name: string }> | null) => {
  if (!steps || steps.length === 0) {
    return "";
  }
  return steps.map((step) => step.step_name).filter(Boolean).join("\n");
};
const parseProcessStepsText = (value: string) => {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((stepName, index) => ({
      step_id: `step_${index + 1}`,
      step_name: stepName
    }));
};
const WORKFLOW_STEPS = [
  { id: "context", label: "准备上下文" },
  { id: "hazard_identification", label: "危害源识别" },
  { id: "fmea_scoring", label: "风险评价" },
  { id: "action_generation", label: "风险控制" },
  { id: "control_plan", label: "制定控制计划" },
  { id: "rendering", label: "报告渲染" }
];
const VISIBLE_STEP_IDS = new Set(WORKFLOW_STEPS.map((step) => step.id));
type StepOutput = { raw: string; parsed: any | null };

function formatMinute(value?: string | null) {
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

const computeRpnLevel = (s?: number | null, p?: number | null, d?: number | null) => {
  if (!s || !p || !d) {
    return { rpn: null, level: null };
  }
  const rpn = s * p * d;
  let level = "极低";
  if (rpn >= 108) {
    level = "高";
  } else if (rpn >= 54) {
    level = "中";
  } else if (rpn >= 27) {
    level = "低";
  }
  return { rpn, level };
};

export default function ProjectDetail() {
  const { id } = useParams();
  const projectId = id ?? "";
  const apiBase = import.meta.env.VITE_API_BASE ?? "";

  const [section, setSection] = useState<"info" | "files" | "template">("info");
  const [loadError, setLoadError] = useState("");
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [templateSource, setTemplateSource] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [templatePending, setTemplatePending] = useState(false);
  const [templateRetry, setTemplateRetry] = useState(0);
  const [isExample, setIsExample] = useState(false);
  const [projectTitle, setProjectTitle] = useState("");
  const [status, setStatus] = useState("");
  const [inputs, setInputs] = useState({
    scope: "",
    background: "",
    objective: "",
    riskMethod: "五因素法",
    evalTool: "FMEA",
    processStepsText: "",
    templateId: "",
    textModelId: ""
  });
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; description: string | null }>>([]);
  const [models, setModels] = useState<
    Array<{ id: string; name: string; category: "text" | "embedding" | "rerank"; model_name: string; is_default: boolean }>
  >([]);
  const [modelDefaults, setModelDefaults] = useState<{ text: string | null; embedding: string | null; rerank: string | null }>({
    text: null,
    embedding: null,
    rerank: null
  });
  const [templateDraft, setTemplateDraft] = useState("");
  const [files, setFiles] = useState<Array<{ id: string; type: string; filename: string; status: string }>>([]);
  const [reports, setReports] = useState<
    Array<{
      id: string;
      version: number;
      status: string;
      created_at: string;
      prompt_tokens: number | null;
      completion_tokens: number | null;
      total_tokens: number | null;
      model_name?: string | null;
    }>
  >([]);
  const [phase, setPhase] = useState<RunPhase | null>(null);
  const isStreaming = phase === "connecting" || phase === "queued" || phase === "running" || phase === "stopping";
  const [run, setRun] = useState<{ started: number; model: string; version?: number; reportId?: string }>({ started: 0, model: "" });
  const [runDetail, setRunDetail] = useState("");
  const [tokens, setTokens] = useState<number | null>(null);
  const [streamContent, setStreamContent] = useState("");
  const [stepOutputs, setStepOutputs] = useState<Record<string, StepOutput>>({});
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [reviewStep, setReviewStep] = useState<string | null>(null);
  const activeStepId = reviewStep ?? currentStep;
  const [contextStageMessage, setContextStageMessage] = useState<string | null>(null);
  const [contextStageLog, setContextStageLog] = useState<string[]>([]);
  const [contextEvidence, setContextEvidence] = useState<
    Array<{ source: string; content: string; score: number; filename?: string | null }>
  >([]);
  const [contextMeta, setContextMeta] = useState<{
    usedEmbedding: boolean;
    sopTextCount: number;
    literatureTextCount: number;
    evidenceChunkCount: number;
  } | null>(null);
  const [workflowSteps, setWorkflowSteps] = useState(
    WORKFLOW_STEPS.map((step) => ({ ...step, status: "pending" as WorkflowStepStatus }))
  );
  const [uploadState, setUploadState] = useState({
    sop: { total: 0, done: 0, active: false },
    literature: { total: 0, done: 0, active: false }
  });
  const [dragOver, setDragOver] = useState({ sop: false, literature: false });
  const [message, setMessage] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [highlightedReportId, setHighlightedReportId] = useState<string | null>(null);
  const stepTimes = useRef<Record<string, { start: number; end?: number }>>({});
  const abortControllerRef = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const normalizeContextStage = (message: string): string | null => {
    if (!message) {
      return null;
    }
    const trimmed = message.trim();
    if (!trimmed) {
      return null;
    }
    if (trimmed.startsWith("向量检索失败")) {
      return "关键词检索中...";
    }
    const allowed = ["向量化中...", "向量检索中...", "关键词检索中...", "上下文拼装中..."];
    return allowed.includes(trimmed) ? trimmed : null;
  };

  const activeOutputLength = useMemo(() => {
    if (!activeStepId || activeStepId === "rendering") {
      return streamContent.length;
    }
    return stepOutputs[activeStepId]?.raw.length ?? 0;
  }, [activeStepId, stepOutputs, streamContent]);

  const timing = activeStepId ? stepTimes.current[activeStepId] : undefined;
  const seconds = timing ? Math.max(0.5, ((timing.end ?? Date.now()) - timing.start) / 1000) : 0;
  const speed = seconds ? (activeOutputLength / seconds).toFixed(1) : "0";

  const selectedTemplate = useMemo(() => {
    return templates.find((template) => template.id === inputs.templateId) ?? null;
  }, [templates, inputs.templateId]);
  const textModels = useMemo(() => models.filter((model) => model.category === "text"), [models]);
  const resolvedTextModelId = useMemo(() => {
    if (inputs.textModelId && textModels.some((model) => model.id === inputs.textModelId)) {
      return inputs.textModelId;
    }
    if (modelDefaults.text && textModels.some((model) => model.id === modelDefaults.text)) {
      return modelDefaults.text;
    }
    return textModels[0]?.id ?? "";
  }, [inputs.textModelId, modelDefaults.text, textModels]);
  const startDisabled = loading || !resolvedTextModelId || templatePending || !!templateError;
  const draftChanged = templateDraft !== templateSource;
  const editInput = (key: keyof typeof inputs, value: string) => {
    setInputs(prev => ({ ...prev, [key]: value }));
    setDirty(true);
    if (message === "设置已保存") setMessage(null);
  };

  useEffect(() => {
    if (!dirty && !draftChanged && !isStreaming) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    // Router links don't trigger beforeunload. Keep in-page jumps and new tabs available.
    const confirmExit = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target === "_blank" || link.pathname === location.pathname) return;
      const prompt = isStreaming ? "评估进行中，确定离开当前页面？" : "离开后将丢失未保存的修改，确定离开？";
      if (!window.confirm(prompt)) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", confirmExit, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", confirmExit, true);
    };
  }, [dirty, draftChanged, isStreaming]);

  const streamHtml = useMemo(() => renderMarkdown(streamContent), [streamContent]);
  const activeStepLabel = useMemo(() => {
    return WORKFLOW_STEPS.find((step) => step.id === activeStepId)?.label ?? "";
  }, [activeStepId]);

  const activeStructuredOutput = useMemo(() => {
    if (!activeStepId || activeStepId === "rendering") {
      return null;
    }
    return stepOutputs[activeStepId]?.parsed ?? null;
  }, [activeStepId, stepOutputs]);

  const activeRaw = activeStepId ? stepOutputs[activeStepId]?.raw : undefined;
  const activePartialOutput = useMemo(() => {
    if (!activeStepId || activeStepId === "rendering") {
      return null;
    }
    const raw = activeRaw ?? "";
    if (!raw) {
      return null;
    }
    const extractObjects = (text: string) => {
      const objects: Array<Record<string, any>> = [];
      const stack: number[] = [];
      let inString = false;
      let escaped = false;
      for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === "\\") {
          if (inString) {
            escaped = true;
          }
          continue;
        }
        if (char === "\"") {
          inString = !inString;
          continue;
        }
        if (inString) {
          continue;
        }
        if (char === "{") {
          stack.push(i);
        } else if (char === "}") {
          const start = stack.pop();
          if (start !== undefined) {
            const fragment = text.slice(start, i + 1);
            try {
              const parsed = JSON.parse(fragment);
              if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                objects.push(parsed as Record<string, any>);
              }
            } catch {
              // ignore
            }
          }
        }
      }
      const openStart = stack.length ? stack[stack.length - 1] : -1;
      let openRowFragment = "";
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const fragment = text.slice(stack[i]);
        if (fragment.includes("\"actions\"") && (fragment.includes("\"hazard\"") || fragment.includes("\"risk_id\""))) {
          openRowFragment = fragment;
          break;
        }
      }
      return {
        objects,
        openFragment: openStart >= 0 ? text.slice(openStart) : "",
        openRowFragment
      };
    };

    const readStringValue = (fragment: string, key: string) => {
      const keyIndex = fragment.lastIndexOf(`"${key}"`);
      if (keyIndex === -1) {
        return null;
      }
      let cursor = fragment.indexOf(":", keyIndex);
      if (cursor === -1) {
        return null;
      }
      cursor += 1;
      while (cursor < fragment.length && /\s/.test(fragment[cursor])) {
        cursor += 1;
      }
      if (fragment[cursor] !== "\"") {
        return null;
      }
      cursor += 1;
      let value = "";
      let escaped = false;
      for (; cursor < fragment.length; cursor += 1) {
        const ch = fragment[cursor];
        if (escaped) {
          value += ch;
          escaped = false;
          continue;
        }
        if (ch === "\\") {
          escaped = true;
          continue;
        }
        if (ch === "\"") {
          break;
        }
        value += ch;
      }
      return value || null;
    };

    const readNumberValue = (fragment: string, key: string) => {
      const keyIndex = fragment.lastIndexOf(`"${key}"`);
      if (keyIndex === -1) {
        return null;
      }
      let cursor = fragment.indexOf(":", keyIndex);
      if (cursor === -1) {
        return null;
      }
      const match = fragment.slice(cursor + 1).match(/-?\d+/);
      if (!match) {
        return null;
      }
      const num = Number(match[0]);
      return Number.isFinite(num) ? num : null;
    };

    const parseActionDrafts = (fragment: string) => {
      if (!fragment) {
        return [];
      }
      const actionsIndex = fragment.lastIndexOf("\"actions\"");
      if (actionsIndex === -1) {
        return [];
      }
      let cursor = fragment.indexOf("[", actionsIndex);
      if (cursor === -1) {
        return [];
      }
      const actionFragments: Array<{ fragment: string; partial: boolean }> = [];
      let inString = false;
      let escaped = false;
      let arrayDepth = 0;
      let braceDepth = 0;
      let current = "";
      for (let i = cursor; i < fragment.length; i += 1) {
        const char = fragment[i];
        if (escaped) {
          if (braceDepth > 0) {
            current += char;
          }
          escaped = false;
          continue;
        }
        if (char === "\\") {
          if (inString) {
            if (braceDepth > 0) {
              current += char;
            }
            escaped = true;
          }
          continue;
        }
        if (char === "\"") {
          inString = !inString;
          if (braceDepth > 0) {
            current += char;
          }
          continue;
        }
        if (inString) {
          if (braceDepth > 0) {
            current += char;
          }
          continue;
        }
        if (char === "[") {
          arrayDepth += 1;
          continue;
        }
        if (char === "]") {
          if (braceDepth > 0) {
            current += char;
          }
          arrayDepth = Math.max(arrayDepth - 1, 0);
          if (arrayDepth === 0) {
            break;
          }
          continue;
        }
        if (arrayDepth >= 1) {
          if (char === "{") {
            if (braceDepth === 0) {
              current = "{";
            } else {
              current += char;
            }
            braceDepth += 1;
            continue;
          }
          if (char === "}") {
            if (braceDepth > 0) {
              current += char;
              braceDepth -= 1;
              if (braceDepth === 0) {
                actionFragments.push({ fragment: current, partial: false });
                current = "";
              }
            }
            continue;
          }
          if (braceDepth > 0) {
            current += char;
          }
        }
      }
      if (braceDepth > 0 && current) {
        actionFragments.push({ fragment: current, partial: true });
      }
      return actionFragments
        .map(({ fragment: actionFragment, partial }) => {
          const type = readStringValue(actionFragment, "type");
          const action_text = readStringValue(actionFragment, "action_text");
          if (!type && !action_text) {
            return null;
          }
          return { type, action_text, _partial: partial };
        })
        .filter(Boolean) as Array<{ type: string | null; action_text: string | null; _partial: boolean }>;
    };

    const buildDraft = (fragment: string) => {
      if (!fragment) {
        return null;
      }
      if (activeStepId === "hazard_identification") {
        const draft = {
          dimension: readStringValue(fragment, "dimension"),
          failure_mode: readStringValue(fragment, "failure_mode"),
          consequence: readStringValue(fragment, "consequence")
        };
        return draft.dimension || draft.failure_mode || draft.consequence ? { ...draft, _partial: true } : null;
      }
      if (activeStepId === "fmea_scoring") {
        const draft = {
          s: readNumberValue(fragment, "s"),
          s_reason: readStringValue(fragment, "s_reason"),
          p: readNumberValue(fragment, "p"),
          p_reason: readStringValue(fragment, "p_reason"),
          d: readNumberValue(fragment, "d"),
          d_reason: readStringValue(fragment, "d_reason")
        };
        return draft.s || draft.s_reason || draft.p || draft.p_reason || draft.d || draft.d_reason
          ? { ...draft, _partial: true }
          : null;
      }
      if (activeStepId === "action_generation") {
        const actions = parseActionDrafts(fragment);
        const draft = {
          risk_id: readStringValue(fragment, "risk_id"),
          hazard: readStringValue(fragment, "hazard"),
          s: readNumberValue(fragment, "s"),
          p: readNumberValue(fragment, "p"),
          d: readNumberValue(fragment, "d"),
          rpn: readNumberValue(fragment, "rpn"),
          level: readStringValue(fragment, "level"),
          actions
        };
        return draft.hazard ||
          draft.s ||
          draft.p ||
          draft.d ||
          draft.rpn ||
          draft.level ||
          draft.actions.length > 0
          ? { ...draft, _partial: true }
          : null;
      }
      if (activeStepId === "control_plan") {
        const draft = {
          type: readStringValue(fragment, "type"),
          action_text: readStringValue(fragment, "action_text"),
          owner_role: readStringValue(fragment, "owner_role"),
          owner_dept: readStringValue(fragment, "owner_dept"),
          planned_date: readStringValue(fragment, "planned_date")
        };
        return draft.type || draft.action_text || draft.owner_role || draft.owner_dept || draft.planned_date
          ? { ...draft, _partial: true }
          : null;
      }
      return null;
    };

    const { objects, openFragment, openRowFragment } = extractObjects(raw);
    const draftFragment = activeStepId === "action_generation" ? openRowFragment || openFragment : openFragment;
    const draft = buildDraft(draftFragment);
    if (activeStepId === "hazard_identification") {
      const items = objects.filter((obj) => "failure_mode" in obj && "consequence" in obj && "dimension" in obj);
      const uniq = new Map<string, Record<string, any>>();
      items.forEach((item) => {
        const key = `${item.dimension ?? ""}|${item.failure_mode ?? ""}|${item.consequence ?? ""}`;
        if (!uniq.has(key)) {
          uniq.set(key, item);
        }
      });
      const results = Array.from(uniq.values());
      return { items: draft ? [...results, draft] : results };
    }
    if (activeStepId === "fmea_scoring") {
      const rows = objects.filter((obj) => "s" in obj && "p" in obj && "d" in obj);
      const uniq = new Map<string, Record<string, any>>();
      rows.forEach((row) => {
        const key = String(row.risk_id ?? `${row.s}-${row.p}-${row.d}`);
        if (!uniq.has(key)) {
          uniq.set(key, row);
        }
      });
      const results = Array.from(uniq.values());
      return { rows: draft ? [...results, draft] : results };
    }
    if (activeStepId === "action_generation") {
      const rows = objects.filter((obj) => "hazard" in obj && ("s" in obj || "p" in obj || "d" in obj));
      const uniq = new Map<string, Record<string, any>>();
      rows.forEach((row, index) => {
        const key = String(row.risk_id ?? row.hazard ?? index);
        if (!uniq.has(key)) {
          uniq.set(key, row);
        }
      });
      let results = Array.from(uniq.values());
      if (draft) {
        const draftKey = String((draft as any).risk_id ?? (draft as any).hazard ?? results.length);
        const findIndex = results.findIndex(
          (row, index) => String((row as any).risk_id ?? (row as any).hazard ?? index) === draftKey
        );
        if (findIndex >= 0) {
          const base = results[findIndex] ?? {};
          const merged: any = { ...base, ...draft };
          merged.actions =
            (draft as any).actions && (draft as any).actions.length > 0
              ? (draft as any).actions
              : (base as any).actions ?? [];
          merged.s = (draft as any).s ?? (base as any).s;
          merged.p = (draft as any).p ?? (base as any).p;
          merged.d = (draft as any).d ?? (base as any).d;
          merged.rpn = (draft as any).rpn ?? (base as any).rpn;
          merged.level = (draft as any).level ?? (base as any).level;
          results = [...results];
          results[findIndex] = merged;
        } else {
          results = [...results, draft];
        }
      }
      return { rows: results };
    }
    if (activeStepId === "control_plan") {
      const rows = objects.filter((obj) => Array.isArray((obj as any).actions));
      const uniq = new Map<string, Record<string, any>>();
      rows.forEach((row) => {
        const key = String(row.risk_id ?? rows.indexOf(row));
        if (!uniq.has(key)) {
          uniq.set(key, row);
        }
      });
      const results = Array.from(uniq.values());
      return draft ? [...results, { actions: [draft], _partial: true }] : results;
    }
    return null;
  }, [activeStepId, activeRaw]);

  const sopProgress = uploadState.sop.total
    ? Math.round((uploadState.sop.done / uploadState.sop.total) * 100)
    : 0;
  const literatureProgress = uploadState.literature.total
    ? Math.round((uploadState.literature.done / uploadState.literature.total) * 100)
    : 0;

  useEffect(() => {
    if (!highlightedReportId) {
      return;
    }
    const timer = window.setTimeout(() => {
      setHighlightedReportId(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [highlightedReportId]);

  const loadProject = async (initial = false) => {
    if (!projectId) {
      return;
    }
    const result = await api.getProject(projectId);
    if (!result.data) {
      if (initial) setLoadError(result.error ?? "项目加载失败");
      else setMessage(result.error ?? "项目刷新失败");
      return;
    }
    setIsExample(!!result.data.project.is_example);
    setProjectTitle(result.data.project.title);
    setStatus(result.data.project.status);
    setFiles(result.data.files);
    setReports(result.data.reports);
    // Refreshing files and versions must preserve edits in the form.
    if (!initial) return result.data.reports;
    setReady(true);
    setLoadError("");
    setInputs({
      scope: result.data.inputs?.scope ?? "",
      background: result.data.inputs?.background ?? "",
      objective: result.data.inputs?.objective ?? "",
      riskMethod: result.data.inputs?.risk_method ?? "五因素法",
      evalTool: normalizeEvalTool(result.data.inputs?.eval_tool),
      processStepsText: formatProcessSteps(result.data.inputs?.process_steps),
      templateId: result.data.inputs?.template_id ?? "",
      textModelId: result.data.inputs?.text_model_id ?? ""
    });
  };

  const loadTemplates = async () => {
    const result = await api.listTemplates();
    if (result.error) setMessage(result.error);
    if (result.data) {
      setTemplates(result.data.templates);
    }
  };

  const loadModels = async () => {
    const result = await api.listModels();
    if (result.error) setMessage(result.error);
    if (result.data) {
      setModels(result.data.models);
      setModelDefaults(result.data.defaults);
    }
  };

  useEffect(() => {
    loadProject(true);
    loadTemplates();
    loadModels();
  }, [projectId]);

  useEffect(() => {
    const storedTemplate = inputs.templateId && inputs.templateId !== "__none__";
    const initialContent = inputs.templateId ? "" : defaultTemplate;
    setTemplateSource(initialContent);
    setTemplateDraft(initialContent);
    setTemplateError("");
    setTemplatePending(Boolean(storedTemplate));
    if (!storedTemplate) return;
    let active = true;
    api.getTemplate(inputs.templateId).then(({ data, error }) => {
      if (!active) return;
      setTemplatePending(false);
      if (!data) {
        setTemplateError(error ?? "无法加载所选模板");
        return;
      }
      setTemplateDraft(data.content);
      setTemplateSource(data.content);
    });
    return () => { active = false; };
  }, [inputs.templateId, templateRetry]);

  useEffect(() => {
    if (!resolvedTextModelId) {
      return;
    }
    if (inputs.textModelId && textModels.some((model) => model.id === inputs.textModelId)) {
      return;
    }
    setInputs((prev) => ({ ...prev, textModelId: resolvedTextModelId }));
  }, [inputs.textModelId, resolvedTextModelId, textModels]);

  const resetWorkflowSteps = () => {
    setWorkflowSteps(WORKFLOW_STEPS.map((step) => ({ ...step, status: "pending" as WorkflowStepStatus })));
  };

  const updateWorkflowStep = (stepId: string, status: WorkflowStepStatus) => {
    setWorkflowSteps((prev) =>
      prev.map((step) => (step.id === stepId ? { ...step, status } : step))
    );
  };

  const renderStructuredTable = () => {
    const output = activeStructuredOutput ?? activePartialOutput;
    if (activeStepId === "context") {
      return (
        <div className="context-evidence">
          {!contextMeta && <div className="stream-hint">
            {isStreaming && currentStep === "context" ? contextStageMessage || "正在整理评估资料…" : "暂无检索结果"}
          </div>}
          {contextStageLog.length > 0 ? (
            <div className="context-stage-log">
              {contextStageLog.map((item, index) => (
                <span key={`${item}-${index}`} className="context-stage-pill">
                  {item}
                </span>
              ))}
            </div>
          ) : null}
          {contextMeta ? (
            <div className="context-meta muted">
              {contextMeta.usedEmbedding ? "向量化检索" : "关键词检索"} · SOP 文本 {contextMeta.sopTextCount} · 文献文本{" "}
              {contextMeta.literatureTextCount} · 证据片段 {contextMeta.evidenceChunkCount}
            </div>
          ) : null}
          {contextEvidence.length > 0 ? (
            <div className="context-evidence-list">
              {contextEvidence.map((item, index) => (
                <div key={`${item.source}-${index}`} className="context-evidence-item">
                  <div className="context-evidence-meta">
                    <span className="pill">{item.source === "sop" ? "SOP" : "文献"}</span>
                    <span className="muted">
                      相似度 {item.score.toFixed(3)} ·{" "}
                      {item.filename && item.filename.trim() ? item.filename.trim() : "未知文件"}
                    </span>
                  </div>
                  <div className="context-evidence-content">{item.content}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      );
    }
    const generating = isStreaming && workflowSteps.some(step => step.id === activeStepId && step.status === "running");
    if (!output) {
      if (!generating) return <div className="stream-hint">该步骤暂无可展示的结果。</div>;
      return (
        <div className="stream-hint">
          {activeStepLabel ? `${activeStepLabel} 输出生成中...` : "结构化输出生成中..."}
        </div>
      );
    }
    if (activeStepId === "hazard_identification") {
      const items = Array.isArray((output as any).items) ? (output as any).items : [];
      if (items.length === 0) {
        return <div className="stream-hint">{generating ? "正在输出危害源识别结果…" : "暂无危害源识别结果"}</div>;
      }
      return (
        <table className="workflow-table">
          <thead>
            <tr>
              <th>序号</th>
              <th>风险维度</th>
              <th>风险点/失效模式</th>
              <th>潜在后果</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item: any, index: number) => (
              <tr key={`${item?.risk_id ?? index}`} className={item?._partial ? "partial" : ""}>
                <td>{index + 1}</td>
                <td>{item?.dimension ?? "-"}</td>
                <td>{item?.failure_mode ?? (item?._partial ? "…" : "-")}</td>
                <td>{item?.consequence ?? (item?._partial ? "…" : "-")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (activeStepId === "fmea_scoring") {
      const rows = Array.isArray((output as any).rows) ? (output as any).rows : [];
      if (rows.length === 0) {
        return <div className="stream-hint">{generating ? "正在输出 FMEA 评分…" : "暂无 FMEA 评分"}</div>;
      }
      return (
        <table className="workflow-table">
          <thead>
            <tr>
              <th>序号</th>
              <th>S</th>
              <th>S理由</th>
              <th>P</th>
              <th>P理由</th>
              <th>D</th>
              <th>D理由</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row: any, index: number) => (
              <tr key={`${row?.risk_id ?? index}`} className={row?._partial ? "partial" : ""}>
                <td>{index + 1}</td>
                <td>{row?.s ?? "-"}</td>
                <td>{row?.s_reason ?? (row?._partial ? "…" : "-")}</td>
                <td>{row?.p ?? "-"}</td>
                <td>{row?.p_reason ?? (row?._partial ? "…" : "-")}</td>
                <td>{row?.d ?? "-"}</td>
                <td>{row?.d_reason ?? (row?._partial ? "…" : "-")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (activeStepId === "action_generation") {
      const rows = Array.isArray((output as any)?.rows) ? (output as any).rows : [];
      const stepStatus = workflowSteps.find((step) => step.id === "action_generation")?.status ?? "pending";
      if (rows.length === 0) {
        return (
          <div className="stream-hint">
            {stepStatus === "done" ? "未识别需要控制的风险项。" : generating ? "正在输出风险控制结果…" : "暂无风险控制结果"}
          </div>
        );
      }
      return (
        <table className="workflow-table">
          <thead>
            <tr>
              <th>序号</th>
              <th>危害源</th>
              <th>控制措施</th>
              <th>S</th>
              <th>P</th>
              <th>D</th>
              <th>RPN</th>
              <th>等级</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row: any, index: number) => {
              const actions = Array.isArray(row?.actions) ? row.actions : [];
              const sValue = Number(row?.s);
              const pValue = Number(row?.p);
              const dValue = Number(row?.d);
              const computed = computeRpnLevel(
                Number.isFinite(sValue) ? sValue : null,
                Number.isFinite(pValue) ? pValue : null,
                Number.isFinite(dValue) ? dValue : null
              );
              const rpnValue = row?.rpn ?? computed.rpn;
              const levelValue = row?.level ?? computed.level;
              return (
                <tr key={`${row?.risk_id ?? index}`} className={row?._partial ? "partial" : ""}>
                  <td>{index + 1}</td>
                  <td>{row?.hazard ?? (row?._partial ? "…" : "-")}</td>
                  <td>
                    {actions.length > 0
                      ? actions.map((action: any, actionIndex: number) => (
                        <div key={`${index}-${actionIndex}`}>
                          {actionIndex + 1}.{" "}
                          {action?.action_text
                            ? `${action.action_text}${action._partial ? "…" : ""}`
                            : row?._partial
                              ? "…"
                              : "-"}
                        </div>
                      ))
                      : row?._partial
                        ? "…"
                        : "-"}
                  </td>
                  <td>{row?.s ?? (row?._partial ? "…" : "-")}</td>
                  <td>{row?.p ?? (row?._partial ? "…" : "-")}</td>
                  <td>{row?.d ?? (row?._partial ? "…" : "-")}</td>
                  <td>{rpnValue ?? (row?._partial ? "…" : "-")}</td>
                  <td>{levelValue ?? (row?._partial ? "…" : "-")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      );
    }
    if (activeStepId === "control_plan") {
      const rows = Array.isArray(output as any) ? (output as any) : [];
      const stepStatus = workflowSteps.find((step) => step.id === "control_plan")?.status ?? "pending";
      const flattened: Array<{ seq: number; action: any; partial?: boolean }> = [];
      rows.forEach((entry: any, index: number) => {
        const actions = Array.isArray(entry?.actions) ? entry.actions : [];
        actions.forEach((action: any) => {
          flattened.push({ seq: index + 1, action, partial: Boolean(entry?._partial || action?._partial) });
        });
      });
      if (flattened.length === 0) {
        return (
          <div className="stream-hint">
            {stepStatus === "done" ? "暂无控制计划可生成。" : generating ? "正在输出控制计划…" : "暂无控制计划"}
          </div>
        );
      }
      return (
        <table className="workflow-table">
          <thead>
            <tr>
              <th>序号</th>
              <th>动作类型</th>
              <th>措施</th>
              <th>责任角色</th>
              <th>责任部门</th>
              <th>计划完成</th>
            </tr>
          </thead>
          <tbody>
            {flattened.map((item, index) => (
              <tr key={`${item.seq}-${index}`} className={item.partial ? "partial" : ""}>
                <td>{item.seq}</td>
                <td>{item.action?.type ?? "-"}</td>
                <td>{item.action?.action_text ?? (item.partial ? "…" : "-")}</td>
                <td>{item.action?.owner_role ?? (item.partial ? "…" : "-")}</td>
                <td>{item.action?.owner_dept ?? (item.partial ? "…" : "-")}</td>
                <td>{item.action?.planned_date ?? (item.partial ? "…" : "-")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    return <div className="stream-hint">该阶段暂无可展示的结构化输出。</div>;
  };

  const handleSaveAll = async () => {
    if (!projectId) return false;
    const { processStepsText, ...settings } = inputs;
    setLoading(true);
    const result = await api.updateProjectInputs(projectId, {
      ...settings,
      processSteps: parseProcessStepsText(processStepsText)
    });
    setLoading(false);
    if (result.error) {
      setMessage(result.error);
      return false;
    }
    setDirty(false);
    setMessage("设置已保存");
    return true;
  };

  const handleTemplateSelect = (templateId: string) => {
    if (inputs.templateId === templateId) return;
    if (draftChanged && !window.confirm("切换模板会清除当前的正文修改，是否继续？")) return;
    editInput("templateId", templateId);
  };

  const handleUploadFiles = async (type: "sop" | "literature", fileList: FileList) => {
    if (!projectId) {
      return;
    }
    const filesArray = Array.from(fileList);
    if (filesArray.length === 0) {
      return;
    }
    const extractSummaries: Array<{
      name: string;
      meta: {
        type: string;
        extractedChars: number;
        pageCount?: number;
        emptyPages?: number;
        workerFallback?: boolean;
        errors?: string[];
      };
    }> = [];
    const emptyExtracts: Array<{
      name: string;
      meta: {
        type: string;
        extractedChars: number;
        pageCount?: number;
        emptyPages?: number;
        workerFallback?: boolean;
        errors?: string[];
      };
    }> = [];
    setLoading(true);
    setMessage(null);
    setUploadState((prev) => ({
      ...prev,
      [type]: { total: filesArray.length, done: 0, active: true }
    }));
    const failures: string[] = [];
    for (const file of filesArray) {
      let extractedText = "";
      try {
        const result = await extractTextFromFile(file);
        extractedText = result.text;
        extractSummaries.push({ name: file.name, meta: result.meta });
        if (!result.text.trim()) {
          emptyExtracts.push({ name: file.name, meta: result.meta });
        }
      } catch (error) {
        extractedText = "";
        const meta = {
          type: "unknown",
          extractedChars: 0,
          errors: [error instanceof Error ? error.message : "提取失败"]
        };
        extractSummaries.push({ name: file.name, meta });
        emptyExtracts.push({
          name: file.name,
          meta
        });
      }
      const form = new FormData();
      form.append("file", file);
      form.append("type", type);
      if (extractedText) {
        form.append("extractedText", extractedText);
      }
      const result = await api.uploadProjectFile(projectId, form);
      if (result.error) {
        failures.push(`${file.name}：${result.error}`);
      }
      setUploadState((prev) => ({
        ...prev,
        [type]: {
          ...prev[type],
          done: Math.min(prev[type].done + 1, prev[type].total)
        }
      }));
    }
    setLoading(false);
    setUploadState((prev) => ({
      ...prev,
      [type]: { ...prev[type], active: false }
    }));
    const totalExtractedChars = extractSummaries.reduce((total, item) => total + (item.meta.extractedChars || 0), 0);
    let message = `已上传 ${filesArray.length - failures.length} 个文件，提取 ${totalExtractedChars} 个字符`;
    if (emptyExtracts.length > 0) {
      const detail = emptyExtracts
        .map((item) => {
          const meta = item.meta;
          const parts = [
            meta.type === "pdf" && meta.pageCount ? `页数 ${meta.pageCount}` : null,
            `字符 ${meta.extractedChars}`,
            meta.workerFallback ? "已回退" : null,
            meta.errors && meta.errors.length > 0 ? `错误 ${meta.errors.join(" | ")}` : null
          ].filter(Boolean);
          return `${item.name}（${parts.join("，")}）`;
        })
        .join("；");
      message += `；以下文件未提取到可检索文本，将不会参与检索：${detail}`;
    }
    setMessage(failures.length ? `上传失败：${failures.join("；")}。${message}` : message);
    await loadProject();
  };

  const handleDeleteFile = async (fileId: string, filename: string) => {
    if (!projectId) {
      return;
    }
    if (!window.confirm(`确认删除 ${filename} ?`)) {
      return;
    }
    setLoading(true);
    const result = await api.deleteProjectFile(projectId, fileId);
    setLoading(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    await loadProject();
  };

  const handleCreateReport = async () => {
    if (!projectId) {
      return;
    }
    if (!resolvedTextModelId) {
      setMessage("暂无可用模型，请联系管理员配置默认模型。");
      return;
    }
    if (dirty && !(await handleSaveAll())) return;
    setLoading(true);
    setPhase("connecting");
    setRun({ started: Date.now(), model: textModels.find(model => model.id === resolvedTextModelId)?.name ?? "" });
    setRunDetail("");
    setTokens(null);
    setQuotaInfo(null);
    setStreamContent("");
    setStepOutputs({});
    setCurrentStep(null);
    setReviewStep(null);
    setContextStageMessage(null);
    setContextStageLog([]);
    setContextEvidence([]);
    setContextMeta(null);
    resetWorkflowSteps();
    stepTimes.current = {};
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    setMessage(null);
    let reportId: string | undefined;
    let lastStep: string | undefined;
    let finished = false;

    const finish = (outcome: "completed" | "failed" | "interrupted" | "stopped", detail = "") => {
      if (finished || abortControllerRef.current !== abortController) return;
      finished = true;
      abortControllerRef.current = null;
      if (lastStep && stepTimes.current[lastStep]) stepTimes.current[lastStep].end ??= Date.now();
      setLoading(false);
      setRunDetail(detail);
      setPhase(outcome);
      if (outcome === "completed") {
        if (reportId) setHighlightedReportId(reportId);
        setWorkflowSteps(prev => prev.map(step => step.status === "running" ? { ...step, status: "done" } : step));
      }
    };

    try {
      const response = await fetch(`${apiBase}/api/projects/${projectId}/reports/stream`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateContent: templateDraft, textModelId: resolvedTextModelId }),
        signal: abortController.signal
      });

      if (!response.ok || !response.body) {
        const text = await response.text();
        let reason = text;
        try {
          reason = JSON.parse(text)?.error || text;
        } catch {
          // Some upstream errors are plain text.
        }
        finish("failed", reason || "启动评估失败");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const handleEvent = (raw: string) => {
        const lines = raw.split(/\r?\n/);
        let eventName = "message";
        let data = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          }
          if (line.startsWith("data:")) {
            data += line.slice(5).trim();
          }
        }
        if (!data) {
          return;
        }
        let payload: any = null;
        try {
          payload = JSON.parse(data);
        } catch {
          payload = null;
        }
        if (!payload) {
          return;
        }
        if (finished || abortController.signal.aborted) return;
        if (eventName === "queued" || eventName === "start" || eventName === "done") {
          if (typeof payload.reportId === "string") reportId = payload.reportId;
          setRun(prev => ({ ...prev, reportId, version: payload.version ?? prev.version }));
        }
        if (eventName === "queued") {
          const position = Number(payload.position ?? 0);
          const totalQueued = Number(payload.totalQueued ?? 0);
          const concurrency = Number(payload.concurrency ?? 0);
          const positionLabel = position > 0 ? `当前排队第 ${position} 位` : "已进入排队";
          const concurrencyLabel = concurrency > 0 ? `并发上限 ${concurrency}` : "不限并发";
          const totalLabel = totalQueued > 0 ? `队列中共有 ${totalQueued} 个任务` : "";
          const detail = [positionLabel, concurrencyLabel, totalLabel].filter(Boolean).join("，");
          setPhase("queued");
          setRunDetail(detail);
          return;
        }
        if (eventName === "start") {
          setPhase("running");
          setRunDetail("");
          const quota = payload.quota as {
            remaining?: number | null;
            cycleEnd?: string;
            isUnlimited?: boolean;
          } | null;
          if (quota) {
            const remainingLabel =
              quota.isUnlimited ? "不限" : typeof quota.remaining === "number" ? `${quota.remaining}` : "-";
            const cycleEndLabel = quota.cycleEnd ? formatDate(quota.cycleEnd) : "-";
            if (cycleEndLabel && cycleEndLabel !== "-") {
              setQuotaInfo(`截至 ${cycleEndLabel} 剩余 ${remainingLabel} 次`);
            } else {
              setQuotaInfo(`剩余 ${remainingLabel} 次`);
            }
          }
        }
        if (eventName === "step") {
          const stepId = typeof payload.step === "string" ? payload.step : "";
          const status =
            payload.status === "running" || payload.status === "done" || payload.status === "error"
              ? (payload.status as WorkflowStepStatus)
              : null;
          if (!stepId || !status) {
            return;
          }
          if (!VISIBLE_STEP_IDS.has(stepId)) {
            return;
          }
          updateWorkflowStep(stepId, status);
          if (status === "running") {
            lastStep = stepId;
            setCurrentStep(stepId);
            stepTimes.current[stepId] = { start: Date.now() };
            if (stepId === "context") setContextStageMessage(null);
          } else if (stepTimes.current[stepId]) {
            stepTimes.current[stepId].end = Date.now();
          }
          return;
        }
        if (eventName === "delta") {
          const delta = typeof payload.delta === "string" ? payload.delta : "";
          if (!delta) {
            return;
          }
          setStreamContent(prev => prev + delta);
          return;
        }
        if (eventName === "llm") {
          const delta = typeof payload.delta === "string" ? payload.delta : "";
          const stepId = typeof payload.step === "string" ? payload.step : "";
          if (!delta) {
            return;
          }
          setStepOutputs((prev) => {
            const current = prev[stepId] ?? { raw: "", parsed: null };
            const raw = current.raw + delta;
            let parsed = current.parsed;
            if (!parsed) {
              try {
                parsed = JSON.parse(raw);
              } catch {
                parsed = null;
              }
            }
            return { ...prev, [stepId]: { raw, parsed } };
          });
          return;
        }
        if (eventName === "context") {
          const messageText = typeof payload.message === "string" ? payload.message : "";
          if (!messageText) {
            return;
          }
          const normalized = normalizeContextStage(messageText);
          if (normalized) {
            setContextStageMessage(normalized);
            setContextStageLog((prev) => {
              if (prev[prev.length - 1] === normalized) {
                return prev;
              }
              return [...prev, normalized];
            });
          }
          return;
        }
        if (eventName === "context_stages") {
          const rawMessages = Array.isArray(payload.messages) ? (payload.messages as unknown[]) : [];
          const messages = rawMessages.filter((item): item is string => typeof item === "string");
          if (messages.length === 0) {
            return;
          }
          const normalized = messages
            .map((item) => normalizeContextStage(item))
            .filter((item): item is string => Boolean(item));
          const latest = normalized[normalized.length - 1] ?? null;
          if (latest) {
            setContextStageMessage(latest);
          }
          if (normalized.length > 0) {
            setContextStageLog(normalized);
          }
          return;
        }
        if (eventName === "context_evidence") {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setContextEvidence(items);
          return;
        }
        if (eventName === "context_meta") {
          const usedEmbedding = Boolean(payload.usedEmbedding);
          const sopTextCount = Number(payload.sopTextCount ?? 0);
          const literatureTextCount = Number(payload.literatureTextCount ?? 0);
          const evidenceChunkCount = Number(payload.evidenceChunkCount ?? 0);
          setContextMeta({
            usedEmbedding,
            sopTextCount,
            literatureTextCount,
            evidenceChunkCount
          });
          return;
        }
        if (eventName === "usage" || eventName === "done") {
          const total = payload.usage?.total_tokens ?? payload.total_tokens;
          if (typeof total === "number") setTokens(total);
        }
        if (eventName === "done") {
          finish("completed");
          void loadProject();
        }
        if (eventName === "error") {
          finish("failed", typeof payload.message === "string" ? payload.message : "未收到错误详情");
          void loadProject();
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        abortController.signal.throwIfAborted();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf("\n\n");
        let boundarySize = 2;
        const crlfBoundary = buffer.indexOf("\r\n\r\n");
        if (crlfBoundary !== -1 && (boundary === -1 || crlfBoundary < boundary)) {
          boundary = crlfBoundary;
          boundarySize = 4;
        }
        while (boundary !== -1) {
          const chunk = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + boundarySize);
          handleEvent(chunk);
          boundary = buffer.indexOf("\n\n");
          boundarySize = 2;
          const nextCrlf = buffer.indexOf("\r\n\r\n");
          if (nextCrlf !== -1 && (boundary === -1 || nextCrlf < boundary)) {
            boundary = nextCrlf;
            boundarySize = 4;
          }
        }
      }
      if (!finished) {
        finish("interrupted", "未收到完成通知，请查看报告版本确认结果。");
        void loadProject();
      }
    } catch (error) {
      if (abortControllerRef.current !== abortController || finished) return;
      if (!abortController.signal.aborted) {
        finish("interrupted", "无法继续接收输出，请检查网络并查看报告版本。");
        void loadProject();
        return;
      }
      // Cancelling the HTTP stream is asynchronous on the server. A report may
      // have finished before the disconnect arrived, so check its actual status.
      for (const delay of [150, 400, 900]) {
        await new Promise(resolve => window.setTimeout(resolve, delay));
        if (abortControllerRef.current !== abortController) return;
        const versions = await loadProject();
        const saved = versions?.find(item => item.id === reportId);
        if (saved?.status === "aborted") {
          finish("stopped", "本页保留已收到的内容，未生成完整报告。");
          return;
        }
        if (saved?.status === "completed" || saved?.status === "failed") {
          finish(saved.status, saved.status === "completed" ? "停止前报告已生成，请查看完整报告。" : "请查看报告版本了解详情。");
          return;
        }
        if (!reportId) break;
      }
      finish("interrupted", "已断开预览，尚未确认服务端是否停止。请刷新报告版本核对结果。");
    }
  };

  const handleStopReport = () => {
    const controller = abortControllerRef.current;
    if (!controller || controller.signal.aborted) return;
    setPhase("stopping");
    setRunDetail("");
    controller.abort();
  };

  const handleDeleteReport = async (reportId: string, version: number) => {
    if (!window.confirm(`确认删除版本 ${version} ?`)) {
      return;
    }
    setLoading(true);
    let result = await api.deleteReport(reportId);
    if (result.error === "评估进行中，无法删除") {
      setLoading(false);
      const force = window.confirm("该版本标记为运行中，是否强制删除？");
      if (!force) {
        return;
      }
      setLoading(true);
      result = await api.deleteReport(reportId, true);
    }
    setLoading(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    await loadProject();
  };

  if (!ready) {
    return <div className="empty" role="status">
      {loadError || "正在加载项目…"}
      {loadError && <p><Link className="link" to="/">返回工作台</Link>　<Button appearance="subtle" onClick={() => loadProject(true)}>重试</Button></p>}
    </div>;
  }

  const sections = [
    { id: "info", label: "评估信息", icon: ClipboardTextLtrRegular },
    { id: "files", label: "参考资料", icon: AttachRegular },
    { id: "template", label: "报告模板", icon: DocumentTextRegular }
  ] as const;
  const selectSection = (next: typeof section) => {
    setSection(next);
    requestAnimationFrame(() => document.getElementById("editor")?.scrollIntoView({ block: "start" }));
  };
  const exampleReport = isExample && reports.find(r => r.version === 1 && r.model_name === "QRAi 示例");
  const statusLabels: Record<string, string> = {
    completed: "已完成", running: "生成中", failed: "失败", aborted: "已停止", pending: "待处理"
  };

  return (
    <div className="project-detail">
      <ReportHeader title={projectTitle} status={status} loading={loading} dirty={dirty}
        isStreaming={isStreaming} reportCount={reports.length} onSaveAll={handleSaveAll}/>
      {isExample && !isStreaming && <MessageBar className="example-notice" layout="multiline">
        <MessageBarBody>
          示例项目 · 案例与企业资料均为虚构，仅供学习。重新生成按套餐计次。
          {exampleReport && <a href={`/reports/${exampleReport.id}`} target="_blank" rel="noopener noreferrer">
            免费查看示例报告 <OpenRegular fontSize={14}/>
          </a>}
        </MessageBarBody>
      </MessageBar>}
      {message && <MessageBar className="project-notice" role="status">
        <MessageBarBody>{message}</MessageBarBody>
        <MessageBarActions containerAction={
          <Button appearance="subtle" aria-label="关闭提示" onClick={() => setMessage(null)} icon={<DismissRegular/>}/>
        }/>
      </MessageBar>}

      {phase && <GenerationPanel key={run.started} {...run} phase={phase}
        steps={workflowSteps} current={currentStep} selected={reviewStep} review={setReviewStep}
        detail={runDetail} quota={quotaInfo} tokens={tokens} chars={activeOutputLength} speed={speed}
        onStop={handleStopReport} onClose={() => setPhase(null)}>
        {activeStepId === "rendering" ? streamContent
          ? <div className="markdown-body" dangerouslySetInnerHTML={{ __html: streamHtml }}/>
          : <div className="stream-hint">{isStreaming ? "报告生成中…" : "暂无报告内容"}</div>
          : renderStructuredTable()}
      </GenerationPanel>}

      {!isStreaming && <div className="project-layout">
        <section id="editor" className="sheet">
          <TabList selectedValue={section} className="editor-nav" aria-label="项目内容">
            {sections.map(({ id, label, icon: Icon }) => (
              <Tab key={id} value={id} icon={<Icon/>} onClick={() => setSection(id)}>
                {label}
              </Tab>
            ))}
          </TabList>
          <fieldset disabled={loading} className="editor-body" aria-label={sections.find(item => item.id === section)?.label}>
            {section === "info" && <ProjectSettings inputs={inputs} onInputChange={editInput}
              riskMethods={RISK_METHODS} evalTools={EVAL_TOOLS}/>}
            {section === "files" && <div className="uploads">
              {(["sop", "literature"] as const).map(type => (
                <UploadPanel projectId={projectId} key={type} type={type} disabled={loading}
                  title={type === "sop" ? "SOP 文件" : "文献资料"}
                  description={type === "sop" ? "用于了解现有控制措施与管理规定。" : "用于识别风险点与控制措施。"}
                  files={files} dragOver={dragOver[type]} uploadState={uploadState[type]}
                  progress={type === "sop" ? sopProgress : literatureProgress}
                  onDragChange={(key, active) => setDragOver(prev => ({ ...prev, [key]: active }))}
                  onDropFiles={handleUploadFiles} onDeleteFile={handleDeleteFile}/>
              ))}
            </div>}
            {section === "template" && <div className="template-workspace">
              <Field label="报告模板">
                <Select value={inputs.templateId} onChange={e => handleTemplateSelect(e.target.value)}>
                  <option value="">默认模板（中英双语）</option>
                  <option value="__none__">不使用模板</option>
                  {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
              </Field>
              {selectedTemplate?.description && <p>{selectedTemplate.description}</p>}
              {!inputs.templateId && <p>使用网站预设的中英双语章节标题，可按本次评估需要修改正文。</p>}
              {templateError && <div role="alert">{templateError} <Button onClick={() => setTemplateRetry(n => n + 1)}>重试</Button></div>}
              <Field label="模板正文">
                <Textarea resize="vertical" value={templateDraft} disabled={templatePending || !!templateError}
                  onChange={e => setTemplateDraft(e.target.value)}
                  placeholder={templatePending ? "正在载入模板…" : "选择上方模板或输入自定义内容"}/>
              </Field>
              <p>保存设置仅记录模板选择。正文修改用于本次评估，离开页面后不会保留。</p>
              {draftChanged && <Button onClick={() => {
                if (window.confirm("放弃正文修改并恢复原文？")) setTemplateDraft(templateSource);
              }}>恢复原文</Button>}
            </div>}
          </fieldset>
        </section>

        <aside className="sheet assessment-summary">
          <h2><SparkleRegular fontSize={20}/>评估配置</h2>
          <ModelSettings models={textModels} value={resolvedTextModelId} disabled={loading}
            onChange={value => editInput("textModelId", value)}/>
          <dl>
            <div><dt>识别方法</dt><dd>{inputs.riskMethod}</dd></div>
            <div><dt>评估工具</dt><dd>{inputs.evalTool}</dd></div>
            <div><dt>参考资料</dt><dd><Button appearance="subtle" onClick={() => selectSection("files")}>{files.length} 个文件<ChevronRightRegular fontSize={15}/></Button></dd></div>
            <div><dt>报告模板</dt><dd><Button appearance="subtle" onClick={() => selectSection("template")}>
              {templateError ? "加载失败" : draftChanged ? "已自定义" : inputs.templateId === "__none__" ? "不使用模板" : selectedTemplate?.name || (inputs.templateId ? "加载中…" : "默认模板（中英双语）")}<ChevronRightRegular fontSize={15}/>
            </Button></dd></div>
          </dl>
          {!resolvedTextModelId && <p>暂无可用模型，请联系管理员配置。</p>}
          {templateError && <p>请重新加载或更换报告模板。</p>}
          <Button appearance="primary" className="run" onClick={handleCreateReport} disabled={startDisabled}>
            <SparkleRegular fontSize={17}/>{dirty ? "保存并开始评估" : "开始评估"}
          </Button>
          <small>每次评估会生成新的报告版本</small>
        </aside>
      </div>}

      <section className="sheet history" id="versions">
        <h2><HistoryRegular fontSize={20}/>报告版本 <small>{reports.length}</small></h2>
        {phase === "interrupted" && <Button onClick={() => loadProject()}>刷新报告版本</Button>}
        {!reports.length && <div className="no-versions"><DocumentTextRegular fontSize={23}/>暂无报告，开始评估后可在这里查看历史版本。</div>}
        {reports.map(report => (
          <article key={report.id} className={highlightedReportId === report.id ? "new-version" : ""}>
            <a href={`/reports/${report.id}`} target="_blank" rel="noopener noreferrer">
              <strong>版本 {report.version}<OpenRegular fontSize={15}/></strong>
              <ReportStatus status={report.status}>{statusLabels[report.status] ?? report.status}</ReportStatus>
              <time>{formatMinute(report.created_at)}</time>
              {report.model_name && <span>{report.model_name}</span>}
              <span>Token {report.total_tokens ?? "—"}
                {report.prompt_tokens || report.completion_tokens
                  ? `（输入 ${report.prompt_tokens ?? "—"} / 输出 ${report.completion_tokens ?? "—"}）` : ""}
              </span>
            </a>
            <Button appearance="subtle" disabled={loading} aria-label={`删除版本 ${report.version}`} onClick={() => handleDeleteReport(report.id, report.version)}>
              <DeleteRegular fontSize={16}/>
            </Button>
          </article>
        ))}
      </section>
    </div>
  );
}
