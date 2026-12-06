import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Document, Page, Text, renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";

const base = new URL(process.argv[2] ?? "http://localhost:3000");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "Use a disposable local database and server");
const noStorage = process.argv.includes("--no-storage");

async function call(path, status, { method = "GET", cookie, json, form } = {}) {
  const headers = new Headers({ Origin: base.origin });
  if (cookie) headers.set("Cookie", cookie);
  if (json !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(new URL(path, base), {
    method, headers, body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
  const allowed = Array.isArray(status) ? status : [status];
  assert(allowed.includes(response.status), `${method} ${path}: expected ${allowed.join(" or ")}, received ${response.status}`);
  return { body: await response.json(), response };
}

const oldText = "Pasal 4\nPenyedia wajib melapor.";
const newText = "Pasal 4\nPenyedia dapat melapor.";
const multipartText = (text) => text.replaceAll("\n", "\r\n");
const analyze = "/api/sandbox/analyze";
const { body: analysis } = await call(analyze, 200, { method: "POST", json: { oldText, newText } });
assert.equal(analysis.noChanges, false);
assert.equal(analysis.stats.riskCount, 1);
assert(analysis.units[0].segments.some(({ type, value }) => type === "del" && value === "wajib"));
assert(analysis.units[0].segments.some(({ type, value }) => type === "add" && value === "dapat"));
assert.equal((await call(analyze, 200, { method: "POST", json: { oldText, newText: oldText } })).body.noChanges, true);

const oversized = new FormData();
oversized.set("oldText", oldText);
oversized.set("newFile", new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "application/pdf" }), "too-large.pdf");
assert.deepEqual((await call(analyze, 413, { method: "POST", form: oversized })).body, {
  code: "file_too_large", side: "new", oldText: multipartText(oldText),
});

const pdf = await renderToBuffer(createElement(Document, null,
  createElement(Page, null, createElement(Text, null, "Pasal 4 Penyedia wajib melapor.")),
));
const extracted = new FormData();
extracted.set("oldFile", new Blob([pdf], { type: "application/pdf" }), "version.pdf");
extracted.set("newText", newText);
const { body: pdfResult } = await call(analyze, 200, { method: "POST", form: extracted });
assert.match(pdfResult.oldText, /Penyedia wajib melapor/);
assert.equal(pdfResult.newText, multipartText(newText));

for (const [form, code, status] of [
  [new FormData(), "unsupported_format", 415],
  [new FormData(), "scanned_or_empty_pdf", 422],
]) {
  const bytes = code === "unsupported_format" ? Buffer.from("plain text") :
    await renderToBuffer(createElement(Document, null, createElement(Page, null)));
  form.set("newFile", new Blob([bytes], { type: "application/pdf" }), "version.pdf");
  form.set("oldText", oldText);
  assert.deepEqual((await call(analyze, status, { method: "POST", form })).body, { code, side: "new", oldText: multipartText(oldText) });
}
assert.equal((await call(analyze, 422, { method: "POST", json: { oldText: "a".repeat(50_001), newText } })).body.code, "text_too_long");
assert.equal((await call(analyze, 422, { method: "POST", json: { oldText: "", newText } })).body.code, "empty_input");
console.log("Sandbox: 200 text/PDF/identical, 413 oversize, 415 unsupported, 422 scanned/empty/long");

const summaryPath = "/api/workspace/summary";
const demoPath = "/api/auth/sign-in/demo";
if (process.argv.includes("--demo-unavailable")) {
  const { body, response } = await call(demoPath, 503, { method: "POST", json: {} });
  assert.equal(body.code, "demo_unavailable");
  assert.equal(response.headers.get("set-cookie"), null);
  console.log("Demo login unavailable: 503 and no session cookie");
} else if (noStorage) {
  for (const path of [summaryPath, "/api/comparisons", "/api/collection", "/api/activity"]) {
    assert.deepEqual((await call(path, 503)).body, { code: "storage_unavailable" });
  }
  console.log("Without DATABASE_URL: public Sandbox works and private routes return 503");
} else {
  function cookiesFrom(response) {
    const cookie = response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    assert(cookie.length > 0, "Better Auth must issue a cookie");
    return cookie;
  }

  async function signUp(name) {
    const { response } = await call("/api/auth/sign-up/email", 200, {
      method: "POST", json: { name, email: randomUUID() + "@example.test", password: randomUUID() },
    });
    return cookiesFrom(response);
  }

  const cookieA = await signUp("Pemilik Test");
  const cookieB = await signUp("Pengguna Lain");
  const demoEmail = process.env.DEMO_LOGIN_EMAIL?.trim().toLowerCase();
  assert(demoEmail, "Set DEMO_LOGIN_EMAIL to the seeded tester email");
  const demoUsers = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const { response } = await call(demoPath, 200, { method: "POST", json: {} });
    const { body } = await call("/api/auth/get-session", 200, { cookie: cookiesFrom(response) });
    assert.equal(body.user.email, demoEmail);
    assert.equal(body.user.isDemo, true);
    assert.equal(body.user.role, "citizen");
    demoUsers.push(body.user.id);
  }
  assert.equal(demoUsers[0], demoUsers[1]);

  const emptySummary = { lastComparison: null, lastChat: null, collectionCount: 0, recentCollection: [], recentActivity: [] };
  assert.deepEqual((await call(summaryPath, 200, { cookie: cookieA })).body, emptySummary);
  assert.deepEqual((await call("/api/activity", 200, { cookie: cookieA })).body, { items: [] });

  const requestId = randomUUID();
  const input = { id: requestId, title: "Perbandingan Pasal 4", source: "paste", oldLabel: "Lama", newLabel: "Baru", oldText, newText };
  const save = () => call("/api/comparisons", 201, { method: "POST", cookie: cookieA, json: input });
  const [first, ...retries] = await Promise.all(Array.from({ length: 4 }, save));
  const id = first.body.comparison.id;
  assert.notEqual(id, requestId);
  for (const retry of retries) assert.deepEqual(first.body, retry.body);
  assert.equal(first.body.comparison.stats.riskCount, 1);
  const comparisonPath = "/api/comparisons/" + id;
  assert.equal((await call(comparisonPath, 200, { cookie: cookieA })).body.comparison.newText, newText);
  assert.equal((await call("/api/comparisons", 200, { cookie: cookieA })).body.items.length, 1);

  const renamed = { title: "Hasil Pasal 4" };
  assert.equal((await call(comparisonPath, 200, { method: "PATCH", cookie: cookieA, json: renamed })).body.title, renamed.title);
  const { body: summary } = await call(summaryPath, 200, { cookie: cookieA });
  assert.equal(summary.lastComparison.id, id);
  assert.equal(summary.lastComparison.preview.length, 2);
  assert.equal(summary.collectionCount, 1);
  const saved = summary.recentCollection[0];
  assert.equal(saved.href, "/bandingkan/" + id);
  assert.equal(saved.title, renamed.title);
  assert.equal((await call("/api/collection?q=PASAL&kind=comparison", 200, { cookie: cookieA })).body.items[0].id, saved.id);
  assert.deepEqual((await call("/api/collection?q=none", 200, { cookie: cookieA })).body.items, []);
  assert.deepEqual((await call(summaryPath, 200, { cookie: cookieB })).body, emptySummary);

  const uploadInput = { id: randomUUID(), filename: "version.pdf", sizeBytes: pdf.length, extractedText: pdfResult.oldText };
  const uploadDocument = () => call("/api/uploads", [200, 201], { method: "POST", cookie: cookieA, json: uploadInput });
  const [uploaded, ...uploadRetries] = await Promise.all(Array.from({ length: 4 }, uploadDocument));
  assert.equal([uploaded, ...uploadRetries].filter(({ response }) => response.status === 201).length, 1);
  const upload = uploaded.body;
  for (const retry of uploadRetries) assert.deepEqual(upload, retry.body);
  const uploadPath = "/api/uploads/" + upload.id;
  assert.deepEqual((await call(uploadPath, 200, { cookie: cookieA })).body, upload);
  const collectionInput = { kind: "document", title: "Versi lama", refId: upload.id };
  const { body: document } = await call("/api/collection", 201, { method: "POST", cookie: cookieA, json: collectionInput });
  assert.equal(document.href, "/bandingkan?upload=" + upload.id);
  assert.equal((await call("/api/collection", 200, { method: "POST", cookie: cookieA, json: collectionInput })).body.id, document.id);

  const context = { kind: "comparison", comparisonId: id, unitId: analysis.units[0].id };
  const chatInput = { title: "Obrolan Pasal 4", context };
  const { body: chat } = await call("/api/chat/sessions", 201, { method: "POST", cookie: cookieA, json: chatInput });
  const chatPath = "/api/chat/sessions/" + chat.id;
  assert.deepEqual((await call(chatPath, 200, { cookie: cookieA })).body, { session: chat, messages: [] });
  assert.deepEqual((await call(summaryPath, 200, { cookie: cookieA })).body.lastChat, { id: chat.id, title: chat.title });

  for (const [path, method, json] of [
    [comparisonPath, "GET"], [comparisonPath, "PATCH", renamed], [comparisonPath, "DELETE"],
    ["/api/collection/" + saved.id, "DELETE"], ["/api/collection", "POST", collectionInput],
    [uploadPath, "GET"], [chatPath, "GET"], ["/api/chat/sessions", "POST", chatInput],
  ]) {
    assert.deepEqual((await call(path, 404, { method, json, cookie: cookieB })).body, { code: "not_found" });
    assert.deepEqual((await call(path, 401, { method, json })).body, { code: "auth_required" });
  }
  assert.deepEqual((await call("/api/collection", 200, { cookie: cookieB })).body, { items: [] });
  const savedByB = await call("/api/comparisons", 201, { method: "POST", cookie: cookieB, json: input });
  assert.notEqual(savedByB.body.comparison.id, id);
  for (const path of [summaryPath, "/api/activity"]) {
    assert.deepEqual((await call(path, 401)).body, { code: "auth_required" });
  }
  assert.deepEqual((await call(comparisonPath, 200, { method: "DELETE", cookie: cookieA })).body, { success: true });
  assert.deepEqual((await call("/api/collection/" + saved.id, 404, { method: "DELETE", cookie: cookieA })).body, { code: "not_found" });
  assert.deepEqual((await call("/api/collection/" + document.id, 200, { method: "DELETE", cookie: cookieA })).body, { success: true });
  console.log("Workspace: email/demo sessions, create/retry/read/rename/delete, summary, collection, upload and chat");
  console.log("Access: 404 for user B and 401 without a session");
}
