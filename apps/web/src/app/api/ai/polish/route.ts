import { z } from "zod";
import { generateGrounded } from "@/lib/ai";
import { resolveArticlePair } from "@/lib/workspace/article-source";
import { aiPolishRequestSchema, type aiPolishResponseSchema } from "@/lib/workspace/contract";
import { parseJson, withUser, workspaceJson } from "@/lib/workspace/http";
import { cleanComment } from "@/lib/workspace/participation";

const resultSchema = z.object({ polishedText: z.string().trim().min(10).max(1500) });

export function POST(request: Request) {
  return withUser(request, async () => {
    const input = await parseJson(request, aiPolishRequestSchema);
    if (input instanceof Response) return input;
    const fields = cleanComment({ body: input.draft });
    if (fields instanceof Response) return fields;

    const draft = fields.body!;
    const resolved = await resolveArticlePair(input.articleRef);
    if (resolved instanceof Response && resolved.status === 404) return resolved;
    const output = resolved instanceof Response ? undefined : await generateGrounded(resultSchema,
      "Sunting draf ke dalam bahasa formal RDPU. Pertahankan sikap dan maksud penulis. " +
        "Jangan menambah fakta, tuntutan, kutipan, atau usulan substansi. Kembalikan polishedText saja.",
      resolved.sources, { draft });
    const edited = output && cleanComment({ body: output.polishedText });
    if (edited && !(edited instanceof Response) && edited.body) {
      return workspaceJson<z.infer<typeof aiPolishResponseSchema>>({
        mode: "ai", polishedText: edited.body, notice: "Tinjau draf sebelum menyimpan atau menerbitkannya.",
      });
    }

    const subject = resolved instanceof Response ? "pasal yang dipilih" : resolved.after.label;
    const formal = "Dengan hormat, saya menyampaikan masukan atas " + subject + " sebagai berikut. " + draft;
    return workspaceJson<z.infer<typeof aiPolishResponseSchema>>({
      mode: "fallback", polishedText: formal.length <= 1500 ? formal : draft,
      notice: "AI sedang tidak tersedia. Tinjau dan sunting draf sebelum menyimpan atau menerbitkannya.",
    });
  });
}
