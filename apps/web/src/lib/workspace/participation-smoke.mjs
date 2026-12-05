import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3266");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const target = "akn/id/act/uu/2008/11#pasal-27";
const thread = "/api/comments?target=" + encodeURIComponent(target);
const comments = "/api/comments";

async function call(path, status, { method = "GET", cookie, json } = {}) {
  const headers = new Headers({ Origin: base.origin });
  if (cookie) headers.set("Cookie", cookie);
  if (json !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(new URL(path, base), {
    method, headers, body: JSON.stringify(json),
  });
  assert([status].flat().includes(response.status), `${method} ${path}: expected ${status}, received ${response.status}`);
  return { body: await response.json(), response };
}

async function signUp() {
  const { response } = await call("/api/auth/sign-up/email", 200, {
    method: "POST",
    json: { name: "Warga Uji", email: randomUUID() + "@example.test", password: randomUUID() },
  });
  return response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
}

const cookie = await signUp();
const other = await signUp();
const input = {
  target, stance: "Usul Revisi", body: "Perjelas perlindungan data pribadi warga.",
  proposed_text: "Perjelas ruang lingkup perlindungan data pribadi.",
};
const { body: draft } = await call(comments, 201, { method: "POST", cookie, json: input });
const comment = comments + "/" + draft.id;
assert.equal(draft.status, "draft");
assert.equal(draft.href, "/regulasi/" + target);
assert.equal(draft.stance, "suggestion");
assert(!(await call(thread, 200)).body.items.some(({ id }) => id === draft.id));
assert((await call("/api/activity", 200, { cookie })).body.items.some(({ id, status }) => id === draft.id && status === "draft"));
await call(comment + "/upvote", 404, { method: "POST", cookie: other });
await call(comment, 404, { method: "PATCH", cookie: other, json: { body: input.body } });
await call(comment, 404, { method: "DELETE", cookie: other });
assert.equal((await call(comment, 200, {
  method: "PATCH", cookie, json: { body: "<b>Perjelas perlindungan data pribadi warga.</b>" },
})).body.body, input.body);
await call(comment + "/publish", 400, { method: "POST", cookie, json: { confirm: false } });
await call(comment + "/publish", 404, { method: "POST", cookie: other, json: { confirm: true } });
const publish = () => call(comment + "/publish", 200, { method: "POST", cookie, json: { confirm: true } });
const [published, retry] = await Promise.all([publish(), publish()]);
assert.equal(published.body.publishedAt, retry.body.publishedAt);
const visible = (await call(thread, 200)).body;
assert(visible.items.some(({ id, status }) => id === draft.id && status === "published"));
assert(visible.clusters.some(({ commentIds }) => commentIds.includes(draft.id)));
await call(comment, 404, { method: "DELETE", cookie });
await call(comments, 400, { method: "POST", cookie, json: { ...input, body: "Ini kalimat terlarang dengan kata bangsat." } });
await call(comments, 400, { method: "POST", cookie, json: { ...input, target: randomUUID() } });
await call(comments, 401, { method: "POST", json: input });
const vote = (sessionCookie) => call(comment + "/upvote", 200, { method: "POST", cookie: sessionCookie });
const toggles = await Promise.all([vote(other), vote(other)]);
assert.deepEqual(toggles.map(({ body }) => body.upvotes).sort(), [0, 1]);
assert.deepEqual((await vote(other)).body, { voted: true, upvotes: 1 });
assert.deepEqual((await vote(cookie)).body, { voted: true, upvotes: 2 });
assert.deepEqual((await vote(other)).body, { voted: false, upvotes: 1 });

const faster = await Promise.all(Array.from({ length: 5 }, () =>
  call(comments, [201, 429], { method: "POST", cookie, json: input })));
const accepted = faster.filter(({ response }) => response.status === 201);
assert.equal(accepted.length, 4);
const removed = accepted[0].body.id;
await call(comments + "/" + removed, 200, { method: "DELETE", cookie });
await call(comments, 429, { method: "POST", cookie, json: input });
assert(!(await call("/api/activity", 200, { cookie })).body.items.some(({ id }) => id === removed));
console.log("Participation: draft privacy, explicit publish, article links, clustering, concurrent votes and rate limit");

const oldText = "Pasal 4\nPenyedia wajib melapor.\n\nPasal 5\nRahasia di luar pilihan.";
const newText = "Pasal 4\nPenyedia dapat melapor.\n\nPasal 5\nRahasia di luar pilihan.";
const { body: { comparison, analysis } } = await call("/api/comparisons", 201, {
  method: "POST", cookie, json: { title: "Perbandingan uji", source: "paste", oldLabel: "Lama", newLabel: "Baru", oldText, newText },
});
const sessions = "/api/chat/sessions";
const chatInput = {
  context: { kind: "comparison", ref: comparison.id, unitId: analysis.units[0].id, selectedText: "Penyedia wajib melapor." },
};
await call(sessions, 401, { method: "POST", json: chatInput });
await call(sessions, 404, { method: "POST", cookie: other, json: chatInput });
await call(sessions, 400, { method: "POST", cookie, json: {
  context: { ...chatInput.context, selectedText: "Teks buatan yang bukan sumber" },
} });
const { body: session } = await call(sessions, 201, { method: "POST", cookie, json: chatInput });
const chat = sessions + "/" + session.id;
const question = { content: "Apa yang berubah pada pasal ini?" };
await call(chat, 404, { cookie: other });
await call(chat + "/messages", 401, { method: "POST", json: question });
await call(chat + "/messages", 404, { method: "POST", cookie: other, json: question });
const { body: answer } = await call(chat + "/messages", 200, { method: "POST", cookie, json: question });
assert.equal(answer.mode, "fallback");
assert.match(answer.message.content, /wajib/i);
assert.match(answer.message.content, /dapat/i);
assert.doesNotMatch(answer.message.content, /Rahasia di luar pilihan/);
assert.equal(answer.citations[0].unitId, analysis.units[0].id);
const { body: history } = await call(chat, 200, { cookie });
assert.deepEqual(history.messages.map(({ role }) => role), ["user", "assistant"]);
assert.deepEqual(history.messages[1].citations, answer.citations);
assert.equal((await call("/api/workspace/summary", 200, { cookie })).body.lastChat.id, session.id);

const { body: explanation } = await call("/api/ai/explain", 200, {
  method: "POST", json: { articleRef: target, persona: "warga" },
});
assert.equal(explanation.mode, "fallback");
assert.equal(explanation.sourceKind, "official");
assert.equal(explanation.citations[0].unitId, target);
const passage = explanation.citations[0].quote.trim();
const { body: articleChat } = await call(sessions, 201, {
  method: "POST", cookie, json: { context: { kind: "article", ref: target, selectedText: passage } },
});
const { body: articleAnswer } = await call(sessions + "/" + articleChat.id + "/messages", 200, {
  method: "POST", cookie, json: question,
});
assert.equal(articleAnswer.mode, "fallback");
assert.equal(articleAnswer.citations[0].unitId, target);
assert.equal(articleAnswer.citations[0].quote, passage.replace(/\s+/g, " "));

for (const articleRef of ["ite-3", "umkm-4", "kerja-5"]) {
  const request = { method: "POST", json: { articleRef, persona: "umkm" } };
  const [{ body: example }, { body: repeated }] = await Promise.all([
    call("/api/ai/explain", 200, request), call("/api/ai/explain", 200, request),
  ]);
  assert.equal(example.sourceKind, "example");
  assert.equal(example.mode, "fallback");
  assert.equal(example.citations.length, 2);
  assert.deepEqual(example, repeated);
  assert.deepEqual((await call("/api/ai/explain", 200, request)).body, example);
}
await call("/api/ai/polish", 401, {
  method: "POST", json: { articleRef: target, draft: input.body },
});
const { body: polished } = await call("/api/ai/polish", 200, {
  method: "POST", cookie, json: { articleRef: target, draft: input.body },
});
assert.equal(polished.mode, "fallback");
assert(polished.polishedText.includes(input.body));
console.log("Assistant and AI: private history, grounded source citation, no-key fallbacks and dashboard summary");

const rdpu = "/api/export/rdpu";
const { body: publicExport } = await call(rdpu + "?target=" + encodeURIComponent(target), 200);
assert.equal(publicExport.articles[0].articleRef, target);
assert.equal(publicExport.summary.articleCount, 1);
assert.equal(publicExport.articles[0].before, null);
assert(publicExport.articles[0].after);
assert(publicExport.articles[0].clusters.some(({ commentIds }) => commentIds.includes(draft.id)));
assert(publicExport.articles[0].proposals.some(({ commentId }) => commentId === draft.id));
assert(!publicExport.articles[0].proposals.some(({ commentId }) => accepted.some(({ body }) => body.id === commentId)));
const privateExport = rdpu + "?comparisonId=" + comparison.id;
await call(privateExport, 401);
await call(privateExport, 404, { cookie: other });
const { body: { articles } } = await call(privateExport, 200, { cookie });
assert.equal(articles.length, 1);
assert.match(articles[0].before, /wajib/);
assert.match(articles[0].after, /dapat/);
assert.deepEqual(articles[0].clusters, []);
console.log("RDPU: public published comments only, private before/after export and access denial");
