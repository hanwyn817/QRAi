import { Field, Select, Textarea } from "@fluentui/react-components";
import React from "react";
import { OptionsRegular } from "@fluentui/react-icons";

export interface ProjectInputs {
  scope: string;
  background: string;
  objective: string;
  riskMethod: string;
  evalTool: string;
  processStepsText: string;
  templateId: string;
  textModelId: string;
}

interface ProjectSettingsProps {
  inputs: ProjectInputs;
  onInputChange: (key: keyof ProjectInputs, value: string) => void;
  riskMethods: string[];
  evalTools: { value: string; label: string; disabled: boolean }[];
}

const fields = [
  ["scope", "评估范围", "描述本次评估覆盖的工艺、区域或系统"],
  ["objective", "评估目标", "说明需要识别的风险或期望达成的目标"],
  ["background", "背景信息", "补充产品类型、生产环境、现有控制措施及本次评估的起因"]
] as const;

export function ProjectSettings({ inputs, onInputChange, riskMethods, evalTools }: ProjectSettingsProps) {
  return (
    <div className="assessment-fields">
      {fields.map(([key, title, placeholder]) => (
        <Field label={title} key={key} className={key === "background" ? "wide" : ""}>
          <Textarea resize="vertical" value={inputs[key]} placeholder={placeholder} onChange={e => onInputChange(key, e.target.value)}/>
        </Field>
      ))}
      <h3 className="wide"><OptionsRegular fontSize={18}/>评估方法</h3>
      <Field label="危害源识别方法">
        <Select value={inputs.riskMethod} onChange={e => onInputChange("riskMethod", e.target.value)}>
          {riskMethods.map(method => <option key={method}>{method}</option>)}
        </Select>
      </Field>
      <Field label="风险评估工具">
        <Select value={inputs.evalTool} onChange={e => onInputChange("evalTool", e.target.value)}>
          {evalTools.map(tool => <option key={tool.value} value={tool.value} disabled={tool.disabled}>{tool.label}</option>)}
        </Select>
      </Field>
      {inputs.riskMethod.includes("流程") && (
        <Field className="wide" label="流程步骤（每行一个）">
          <Textarea resize="vertical" value={inputs.processStepsText} onChange={e => onInputChange("processStepsText", e.target.value)}
            placeholder={"原料接收\n生产准备\n生产操作\n成品放行"}/>
        </Field>
      )}
    </div>
  );
}
