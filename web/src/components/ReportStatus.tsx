import { Badge } from "@fluentui/react-components";

export function ReportStatus({ status, children }: { status: string; children: string }) {
  const color = status === "completed" ? "success" : status === "failed" ? "danger"
    : status === "running" ? "brand" : "informative";
  return <Badge appearance="tint" color={color}>{children}</Badge>;
}
