import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import app from "../src/api/index";
import { createEnv } from "../src/env";
import { computeRpnLevel } from "../src/api/workflow";
import { initializeExample } from "../src/example";

const dir = mkdtempSync(join(tmpdir(), "qrai-test-"));
process.env.DB_PATH = join(dir, "test.sqlite");
process.env.LOCAL_STORAGE_PATH = join(dir, "files");
process.env.APP_ENV = "local";
process.env.ADMIN_BOOTSTRAP_KEY = "test";
const db = new Database(process.env.DB_PATH);
const migrate = name => db.exec(readFileSync(new URL("../migrations/" + name + ".sql", import.meta.url), "utf8"));
migrate("0001_init");
migrate("0002_indexes");
db.exec("INSERT INTO users(id,email,password_hash,password_salt,created_at) VALUES ('old','old','','','')");
migrate("0003_example");
const env = createEnv();
initializeExample(env, "old");
assert.equal(db.prepare("SELECT COUNT(*) FROM projects").pluck().get(), 0);

async function api(path, cookie = "", body, method = body ? "POST" : "GET", status = 200) {
  const response = await app.request("/api/" + path, {
    method, headers: {cookie, "Content-Type": "application/json"}, body: JSON.stringify(body)
  }, env);
  if (response.status !== status) assert.fail(path + ": " + response.status + " " + await response.text());
  if (path.endsWith("/download")) return Buffer.from(await response.arrayBuffer());
  return {...await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0]};
}
const password = "test-password";
const admin = await api("auth/register", "", {email:"a@example.com", password, adminKey:"test"});
const user = await api("auth/register", "", {email:"b@example.com", password});
const managed = await api("admin/users", admin.cookie, {email:"c@example.com", password});
const find = id => db.prepare("SELECT * FROM projects WHERE owner_id=?").all(id);
for (const account of [admin,user,managed]) {
  assert.equal(find(account.id).length, 1);
  assert.equal(find(account.id)[0].is_example, 1);
}
// Fail after the project and files have been inserted, then retry on first visit.
db.exec("CREATE TRIGGER fail_sample BEFORE INSERT ON reports BEGIN SELECT RAISE(ABORT, 'test rollback'); END");
const log = console.error;
let retried;
try {
  console.error = (...args) => assert.match(String(args[2]), /test rollback/);
  retried = await api("auth/register", "", {email:"retry@example.com", password});
} finally {
  console.error = log;
  db.exec("DROP TRIGGER fail_sample");
}
assert.equal(find(retried.id).length,0);
assert.equal((await api("projects",retried.cookie)).projects.length,1);
assert.equal((await api("projects",retried.cookie)).projects.length,1);
const quota = () => db.prepare("SELECT remaining FROM user_quotas WHERE user_id=?").pluck().get(user.id);
const path = "projects/" + find(user.id)[0].id;
const cookie = user.cookie;
assert.equal((await api("projects",cookie)).projects.length,1);
const detail = await api(path,cookie);
assert.equal(detail.inputs.process_steps.length,12);
assert.equal(detail.inputs.template_id,null);
assert.equal(detail.files.length,8);
assert.equal(detail.reports.length,1);
for (const file of detail.files) {
  const download = path + "/files/" + file.id + "/download";
  await api(download,admin.cookie,undefined,"GET",404);
  const bytes = await api(download,cookie);
  assert.equal(bytes.subarray(0,2).toString(),file.type === "sop" ? "PK" : "%P");
}
const reportPath = "reports/" + detail.reports[0].id;
const report = await api(reportPath+"?includeContent=1",cookie);
assert.equal(report.data.scored_items.length,36);
for (const row of report.data.scored_items) {
  assert.equal(row.rpn,row.s*row.p*row.d);
  assert.equal(row.level,computeRpnLevel(row.rpn));
  assert.ok(report.content.includes(row.failure_mode));
  if (row.rpn >= 54) assert.ok(report.data.actions.some(a => a.id === row.action));
}
const exported = await api(reportPath+"/exports",cookie,{format:"docx"});
assert.equal((await api("exports/"+exported.id+"/download",cookie)).subarray(0,2).toString(),"PK");
assert.equal(quota(),3);
await api(path+"/inputs",cookie,{scope:"范围修改测试"},"PATCH");
db.exec("INSERT INTO models VALUES ('m','mock','text','mock','https://example.invalid','test',1,1,'',''); INSERT INTO model_access VALUES ('m','free')");
const prompts = [];
globalThis.fetch = async (_,init) => {
  const prompt = JSON.parse(init.body).messages.at(-1).content;
  prompts.push(prompt);
  const content = prompts.length === 1 ? JSON.stringify({items:[{
    risk_id:"placeholder",dimension_type:"process_flow",dimension:detail.inputs.process_steps[0].step_name,
    dimension_id:"step_1",failure_mode:"测试失效",consequence:"测试后果"
  }]}) : prompts.length === 2 ? JSON.stringify({rows:[{
    risk_id:prompt.match(/"risk_id"\s*:\s*"([0-9a-f-]{36})"/)[1],
    s:1,p:1,d:1,s_reason:"轻微",p_reason:"极少",d_reason:"明显"
  }]}) : "## 模拟生成结果";
  return Response.json({choices:[{message:{content}}]});
};
const next = await api(path+"/reports",cookie,{});
assert.equal(next.version,2);
assert.equal(quota(),2);
assert.ok(prompts[0].includes("范围修改测试"));
assert.ok(prompts[0].includes("SOP-"));
const generated = await api("reports/"+next.id+"?includeContent=1",cookie);
assert.equal(generated.data.context.retrievalMeta.sopTextCount,5);
assert.equal(generated.data.context.retrievalMeta.literatureTextCount,3);
assert.equal((await api(reportPath+"?includeContent=1",cookie)).content,report.content);
await api(path+"/files/"+detail.files[0].id,cookie,undefined,"DELETE");
assert.equal((await api(path,cookie)).files.length,7);
await api(path,cookie,undefined,"DELETE");
assert.equal((await api("projects",cookie)).projects.length,0);
const other = await api("projects/"+find(admin.id)[0].id,admin.cookie);
assert.equal(other.files.length,8);
assert.equal(other.inputs.scope,detail.inputs.scope);
assert.equal((await api("reports/"+other.reports[0].id+"?includeContent=1",admin.cookie)).content,report.content);
for (const f of other.files) assert.ok((await api("projects/"+other.project.id+"/files/"+f.id+"/download",admin.cookie)).length);
db.close();
env.DB.close();
rmSync(dir,{recursive:true,force:true});
console.log("Example lifecycle passed");
