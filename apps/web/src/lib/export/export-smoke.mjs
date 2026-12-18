import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDocumentProxy } from "unpdf";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3267");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const pdf = "/api/export/rdpu/pdf?";
const card = "/api/og/fact-card?";
const target = "akn/id/act/uu/2008/11#pasal-27";

async function call(path, status, { cookie, json } = {}) {
  const headers = new Headers({ Origin: base.origin });
  if (cookie) headers.set("Cookie", cookie);
  if (json) headers.set("Content-Type", "application/json");
  const response = await fetch(new URL(path, base), {
    method: json ? "POST" : "GET", headers, body: JSON.stringify(json),
  });
  assert.equal(response.status, status, path);
  return response;
}

async function signUp() {
  const response = await call("/api/auth/sign-up/email", 200, {
    json: { name: "Warga Uji", email: randomUUID() + "@example.test", password: randomUUID() },
  });
  return response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
}

async function readPdf(response, minimumPages = 1) {
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.match(response.headers.get("content-disposition"), /^attachment;/);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString("ascii"), "%PDF-");
  const document = await getDocumentProxy(bytes);
  try {
    assert(document.numPages >= minimumPages);
    const text = [];
    for (let page = 1; page <= document.numPages; page++) {
      const contents = await (await document.getPage(page)).getTextContent();
      const lines = contents.items.flatMap((item) => "str" in item ? [item.str] : []);
      assert(lines.includes(page + " / " + document.numPages));
      text.push(...lines);
    }
    return text.join(" ");
  } finally {
    await document.destroy();
  }
}

for (const query of ["", "target=bad", "comparisonId=bad", "before=x&before=y"]) {
  await call(pdf + query, 400);
}
for (const query of ["", "ref=bad", "ref=bad&ref=bad", "ref=" + encodeURIComponent(target) + "&before=bad", "comparisonId=" + randomUUID()]) {
  await call(card + query, 400);
}

const [cookie, other] = await Promise.all([signUp(), signUp()]);
const provisions = Array.from({ length: 12 }, (_, index) => "Pasal " + (index + 1) + "\nPenyedia wajib melapor.").join("\n\n");
const { comparison } = await (await call("/api/comparisons", 201, {
  cookie, json: {
    title: "Perbandingan pribadi", source: "paste", oldLabel: "Lama", newLabel: "Baru",
    oldText: provisions, newText: provisions.replaceAll("wajib", "dapat"),
  },
})).json();
const privateUrl = pdf + new URLSearchParams({ comparisonId: comparison.id });
await call(privateUrl, 401);
await call(privateUrl, 404, { cookie: other });
const privateText = await readPdf(await call(privateUrl, 200, { cookie }), 2);
assert.match(privateText, /Perbandingan pribadi/);
assert.match(privateText, /Penyedia wajib melapor/);
assert.match(privateText, /Penyedia dapat melapor/);

const marker = randomUUID().split("-")[0];
const publishedBody = "Perjelas cakupan perlindungan warga " + marker;
const draftBody = "Komentar warga rahasia " + marker;
const proposal = "Perjelas cakupan usulan " + marker;
const draftOnly = "Draf terbatas " + marker;
for (const [body, proposed_text] of [[publishedBody, proposal], [draftBody, draftOnly]]) {
  const record = await (await call("/api/comments", 201, {
    cookie, json: { target, stance: "Usul Revisi", body, proposed_text },
  })).json();
  if (proposed_text === proposal) {
    await call("/api/comments/" + record.id + "/publish", 200, { cookie, json: { confirm: true } });
  }
}
const publicText = await readPdf(await call(pdf + new URLSearchParams({ target }), 200));
assert.match(publicText, /Klaster masukan publik/);
assert(publicText.includes(publishedBody));
assert(publicText.includes(proposal));
assert(!publicText.includes(draftBody));
assert(!publicText.includes(draftOnly));

for (const query of [
  { ref: target },
  { ref: "akn/id/act/uu/2016/19#pasal-i", before: target },
]) {
  const png = await call(card + new URLSearchParams(query), 200);
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.match(png.headers.get("content-disposition"), /^attachment;/);
  const image = Buffer.from(await png.arrayBuffer());
  assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
}
console.log("RDPU PDF: multi-page files, published proposals only, owner access and guest/non-owner denial.");
console.log("Fact card PNG: single and paired extracts, signature, content type and 1200 × 630 dimensions. Invalid requests return 400.");
