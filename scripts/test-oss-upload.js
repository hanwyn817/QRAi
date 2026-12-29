import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import OSS from "ali-oss";
import { OssBucket } from "../src/oss";
import { putR2Json, putR2Text } from "../src/api/utils";

// Exercise ali-oss's file/path handling, stopping before any network request.
const client = new OSS({ bucket: "qrai-test", accessKeyId: "test", accessKeySecret: "test" });
const uploads = [];
client.request = async params => {
  uploads.push(params);
  return { res: { status: 200 } };
};
const bucket = new OssBucket(client);
const template = readFileSync(new URL("../resources/example/v1/template.md", import.meta.url), "utf8");
await putR2Text(bucket, "templates/example.md", template);
await putR2Json(bucket, "report.json", { title: "纯化水" });
assert.equal(uploads.length, 2);
assert.deepEqual(uploads[0].content, Buffer.from(template));
assert.equal(uploads[0].headers["Content-Type"], "text/plain; charset=utf-8");
assert.deepEqual(JSON.parse(uploads[1].content.toString("utf8")), { title: "纯化水" });
assert.equal(uploads[1].headers["Content-Type"], "application/json; charset=utf-8");
console.log("OSS uploads passed");
