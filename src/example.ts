import { readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Bucket, Env } from "./api/types";
import { normalizeProcessSteps } from "./api/services/core";

const prefix = "example/v1/";
const root = new URL("../resources/", import.meta.url);

// Versioned assets stay in the application image. Only links belong to users.
export function withExampleAssets(storage: Bucket): Bucket {
  return {
    async get(key) {
      if (!key.startsWith("example/")) return storage.get(key);
      if (!/^example\/v\d+\/[\w-]+\.[a-z]+$/.test(key)) return null;
      const bytes = await readFile(new URL(key, root));
      return {
        body: bytes,
        text: async () => bytes.toString("utf8"),
        arrayBuffer: async () => Uint8Array.from(bytes).buffer,
        writeHttpMetadata() {}
      };
    },
    async put(key, value, options) {
      if (key.startsWith("example/")) throw new Error("Read-only example asset");
      await storage.put(key, value, options);
    },
    async delete(key) {
      if (!key.startsWith("example/")) await storage.delete(key);
    }
  };
}

interface Example {
  title: string;
  scope: string;
  objective: string;
  background: string;
  steps: string[];
  files: { type: "sop" | "literature"; filename: string; asset: string }[];
}

function loadExample(): Example {
  const data: Example = JSON.parse(readFileSync(new URL(prefix + "project.json", root), "utf8"));
  const files = data.files.flatMap(f => [f.asset, f.asset.split(".")[0] + ".txt"]);
  for (const file of [...files, "report.md", "report.json", "template.md"]) {
    if (!statSync(new URL(prefix + file, root)).size) throw new Error("Empty asset: " + file);
  }
  return data;
}

let example: Example | undefined;

export function initializeExample(env: Env, userId: string) {
  try {
    env.DB.transaction(execute => {
      if (!execute("UPDATE users SET example_pending = 0 WHERE id = ? AND example_pending = 1", userId)) return;
      const data = example ??= loadExample();
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const steps = normalizeProcessSteps(data.steps.map(step_name => ({ step_name })));
      execute(`INSERT INTO projects (id,title,status,owner_id,created_at,updated_at,is_example)
        VALUES (?,?,'completed',?,?,?,1)`, id, data.title, userId, now, now);
      execute(`INSERT INTO project_inputs (project_id,scope,objective,background,risk_method,eval_tool,process_steps,updated_at)
        VALUES (?,?,?,?,'流程法','FMEA',?,?)`, id, data.scope, data.objective, data.background, JSON.stringify(steps), now);
      for (const file of data.files) {
        execute(`INSERT INTO project_files (id,project_id,type,filename,file_key,text_key,status,created_at)
          VALUES (?,?,?,?,?,?,'parsed',?)`, crypto.randomUUID(), id, file.type, file.filename,
          prefix + file.asset, prefix + file.asset.split(".")[0] + ".txt", now);
      }
      execute(`INSERT INTO reports (id,project_id,version,status,template_snapshot_key,md_key,json_key,created_by,created_at,model_name)
        VALUES (?,?,1,'completed',?,?,?,?,?,'QRAi 示例')`, crypto.randomUUID(), id,
        prefix + "template.md", prefix + "report.md", prefix + "report.json", userId, now);
    });
  } catch (error) {
    // The transaction also restores the pending flag. Retry on the next project list.
    console.error("Failed to initialize example project", userId, error);
  }
}
