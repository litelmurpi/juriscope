import { z } from "zod";
import { articleRefPattern, previewArticleRefPattern } from "./article-reference";

export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 50_000;

export const idSchema = z.string().uuid();
const timestampSchema = z.string().datetime();
const titleSchema = z.string().trim().min(1).max(200);
const labelSchema = z.string().trim().min(1).max(200);
export const documentTextSchema = z.string().max(MAX_TEXT_LENGTH).refine((text) => text.trim().length > 0);
export const localHrefSchema = z.string().max(2048).regex(/^\/(?!\/)[^\\\u0000-\u0020\u007f]*$/);
export const frbrSchema = z.string().max(181).regex(/^\/?akn\/id\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+$/i);
const regulationRefSchema = z.union([frbrSchema, z.string().max(512).regex(/^[\p{L}\p{N}][\p{L}\p{N}._~-]*$/u)]);

export const sandboxErrorCodeSchema = z.enum([
  "file_too_large", "unsupported_format", "scanned_or_empty_pdf", "text_too_long", "empty_input",
]);
export const workspaceErrorCodeSchema = z.enum([
  ...sandboxErrorCodeSchema.options,
  "invalid_request", "auth_required", "not_found", "storage_unavailable", "internal_error",
  "prohibited_content", "rate_limited", "source_unavailable",
]);
export const workspaceErrorSchema = z.object({
  code: workspaceErrorCodeSchema,
  side: z.enum(["old", "new"]).optional(),
  oldText: documentTextSchema.optional(),
  newText: documentTextSchema.optional(),
});

export const diffSegmentSchema = z.object({ type: z.enum(["equal", "add", "del"]), value: z.string() });
export const riskFlagSchema = z.object({
  code: z.enum(["MODAL_SHIFT", "AMBIGUOUS_PHRASE", "SANCTION_CHANGE"]),
  severity: z.enum(["low", "medium", "high"]),
  message: z.string(),
});
export const comparisonStatsSchema = z.object({
  changedUnits: z.number().int().nonnegative(),
  added: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
  riskCount: z.number().int().nonnegative(),
});
export const analysisUnitSchema = z.object({
  id: z.string(),
  label: z.string(),
  chapterLabel: z.string().nullable(),
  changeType: z.enum(["unchanged", "modified", "added", "removed"]),
  oldText: z.string(),
  newText: z.string(),
  segments: z.array(diffSegmentSchema),
  risks: z.array(riskFlagSchema),
});
export const sandboxAnalyzeRequestSchema = z.object({ oldText: z.string(), newText: z.string() }).strict();
const pdfFileSchema = z.custom<File>((value) => typeof File !== "undefined" && value instanceof File);
export const sandboxMultipartRequestSchema = z.object({
  oldText: z.string().optional(),
  newText: z.string().optional(),
  oldFile: pdfFileSchema.optional(),
  newFile: pdfFileSchema.optional(),
}).strict().refine(({ oldText, newText, oldFile, newFile }) =>
  !(oldFile && oldText !== undefined) && !(newFile && newText !== undefined));
export const sandboxAnalyzeResponseSchema = z.object({
  oldText: documentTextSchema,
  newText: documentTextSchema,
  noChanges: z.boolean(),
  stats: comparisonStatsSchema,
  units: z.array(analysisUnitSchema),
});

export const comparisonSourceSchema = z.enum(["paste", "pdf", "regulation"]);
const comparisonInputSchema = z.object({
  title: titleSchema,
  source: comparisonSourceSchema,
  oldLabel: labelSchema,
  newLabel: labelSchema,
  oldText: documentTextSchema,
  newText: documentTextSchema,
  regulationRef: regulationRefSchema.optional(),
}).strict();
export const comparisonCreateRequestSchema = comparisonInputSchema.extend({
  // Optional client retry key. Use the response ID to open the saved comparison.
  id: idSchema.optional(),
  stats: comparisonStatsSchema.optional(),
}).refine(({ source, regulationRef }) => (source === "regulation") === Boolean(regulationRef));
export const comparisonUpdateRequestSchema = z.object({
  title: titleSchema.optional(),
  oldLabel: labelSchema.optional(),
  newLabel: labelSchema.optional(),
}).strict().refine((input) => Object.keys(input).length > 0);
export const comparisonSchema = comparisonInputSchema.extend({
  id: idSchema,
  stats: comparisonStatsSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export const comparisonListResponseSchema = z.object({ items: z.array(comparisonSchema) });
export const comparisonDetailResponseSchema = z.object({ comparison: comparisonSchema, analysis: sandboxAnalyzeResponseSchema });

export const collectionKindSchema = z.enum(["regulation", "document", "comparison", "saved_result"]);
const collectionLabels = { title: titleSchema, subtitle: z.string().trim().max(300).optional() };
export const collectionTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("regulation"), frbr: frbrSchema, ...collectionLabels }).strict(),
  z.object({ kind: z.literal("document"), refId: idSchema, ...collectionLabels }).strict(),
  z.object({ kind: z.literal("comparison"), refId: idSchema, ...collectionLabels }).strict(),
  z.object({ kind: z.literal("saved_result"), refId: idSchema, ...collectionLabels }).strict(),
]);
export const collectionCreateRequestSchema = collectionTargetSchema;
export const collectionItemSchema = z.object({
  id: idSchema,
  kind: collectionKindSchema,
  refId: idSchema.optional(),
  frbr: frbrSchema.optional(),
  ...collectionLabels,
  href: localHrefSchema,
  createdAt: timestampSchema,
}).refine(({ kind, refId, frbr }) => kind === "regulation" ? !!frbr && !refId : !!refId && !frbr);
export const collectionQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  kind: collectionKindSchema.optional(),
});
export const collectionListResponseSchema = z.object({ items: z.array(collectionItemSchema) });
export const deleteResponseSchema = z.object({ success: z.literal(true) });

export const uploadCreateRequestSchema = z.object({
  // Optional client retry key. Use the response ID to open the saved upload.
  id: idSchema.optional(),
  filename: z.string().trim().min(1).max(255).regex(/^[^/\\\u0000-\u001f\u007f]+$/),
  sizeBytes: z.number().int().positive().max(MAX_PDF_BYTES),
  extractedText: documentTextSchema,
}).strict();
export const uploadSchema = uploadCreateRequestSchema.extend({ id: idSchema, createdAt: timestampSchema });

export const commentStatusSchema = z.enum(["draft", "published"]);
export const commentStanceSchema = z.enum(["support", "oppose", "suggestion"]);
export const commentSchema = z.object({
  id: idSchema,
  articleId: z.string().min(1).max(512),
  href: localHrefSchema,
  authorName: z.string(),
  stance: commentStanceSchema,
  body: z.string().min(10).max(1500),
  proposedText: z.string().max(1500).optional(),
  upvotes: z.number().int().nonnegative(),
  status: commentStatusSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  publishedAt: timestampSchema.nullable(),
});
export const commentVoteSchema = z.object({ id: idSchema, commentId: idSchema, userId: idSchema, createdAt: timestampSchema });
export const activityResponseSchema = z.object({ items: z.array(commentSchema) });

// Canonical ref, e.g. akn/id/act/uu/2014/28#pasal-42 or #pasal-27a-ayat-1-huruf-b.
export const articleRefSchema = z.string().trim().max(240)
  .regex(articleRefPattern)
  .transform((ref) => ref.replace(/^\//, "").toLowerCase());
// Discussion targets: official refs plus local preview refs (preview/<docKey>#pasal-N).
export const discussionArticleRefSchema = z.union([
  articleRefSchema,
  z.string().trim().max(240).regex(previewArticleRefPattern).transform((ref) => ref.toLowerCase()),
]);
const submittedStanceSchema = z.union([commentStanceSchema, z.enum(["Dukung", "Usul Revisi", "Tolak"])])
  .transform((stance) => {
    if (stance === "Dukung") return "support";
    if (stance === "Usul Revisi") return "suggestion";
    if (stance === "Tolak") return "oppose";
    return stance;
  });
const commentFields = z.object({
  stance: submittedStanceSchema,
  body: commentSchema.shape.body.trim(),
  proposed_text: z.string().trim().max(1500).nullable().optional(),
}).strict();
export const commentCreateRequestSchema = commentFields.extend({ target: discussionArticleRefSchema });
export const commentUpdateRequestSchema = commentFields.partial().refine((input) => Object.keys(input).length > 0);
export const commentPublishRequestSchema = z.object({ confirm: z.literal(true) }).strict();
export const commentQuerySchema = z.object({ target: discussionArticleRefSchema });
export const commentClusterSchema = z.object({
  keywords: z.array(z.string()),
  commentIds: z.array(idSchema),
  excerpt: z.string().max(240),
});
export const commentThreadResponseSchema = z.object({
  items: z.array(commentSchema.extend({ status: z.literal("published") })),
  clusters: z.array(commentClusterSchema),
  hasMore: z.boolean(),
});
export const commentToggleVoteResponseSchema = z.object({ voted: z.boolean(), upvotes: z.number().int().nonnegative() });

const legacyChatContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("general") }).strict(),
  z.object({ kind: z.literal("article"), href: localHrefSchema, articleId: z.string().min(1).max(512) }).strict(),
  z.object({ kind: z.literal("comparison"), comparisonId: idSchema, unitId: z.string().min(1).max(512).optional() }).strict(),
]);
const selectionSchema = z.string().trim().min(1).max(MAX_TEXT_LENGTH);
export const chatReferenceContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("article"), ref: articleRefSchema, selectedText: selectionSchema }).strict(),
  z.object({ kind: z.literal("comparison"), ref: idSchema, selectedText: selectionSchema, unitId: z.string().min(1).max(512).optional() }).strict(),
]);
export const chatContextSchema = z.union([legacyChatContextSchema, chatReferenceContextSchema]);
export const chatCreateRequestSchema = z.object({ title: titleSchema, context: legacyChatContextSchema }).strict();
export const chatStartRequestSchema = z.union([
  chatCreateRequestSchema,
  z.object({ title: titleSchema.optional(), context: chatReferenceContextSchema }).strict(),
]);
export const chatSessionSchema = z.object({
  title: titleSchema,
  context: chatContextSchema,
  id: idSchema,
  ownerId: idSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export const sourceCitationSchema = z.object({
  unitId: z.string().min(1),
  label: z.string().min(1),
  href: z.union([localHrefSchema, z.string().max(2048).refine((value) => {
    const url = URL.parse(value);
    return !!url && url.protocol === "https:" &&
      (url.hostname.endsWith(".go.id") || url.hostname === "pasal.id") &&
      !url.username && !url.password && !url.port && !/[\\\u0000-\u0020\u007f]/.test(value);
  })]),
  side: z.enum(["before", "after"]),
  quote: z.string().min(1).max(600),
});
export const answerModeSchema = z.enum(["ai", "fallback"]);
export const chatAnswerReasonSchema = z.enum([
  "out-of-scope",
  "ai-limited",
  "ai-unavailable",
  "limited",
  "no-source",
  "unavailable",
]);
const chatAnswerMetadataSchema = z.object({
  mode: answerModeSchema,
  citations: z.array(sourceCitationSchema),
  reason: chatAnswerReasonSchema.optional(),
});

/** True only when a fallback message carries a grounded source summary (excludes no-source states). */
export function hasFallbackSourceSummary(message: {
  mode?: "ai" | "fallback";
  reason?: z.infer<typeof chatAnswerReasonSchema>;
  citations?: unknown[];
}): boolean {
  if (message.mode !== "fallback" || !message.citations?.length) return false;
  return message.reason !== "out-of-scope" &&
    message.reason !== "no-source" &&
    message.reason !== "limited" &&
    message.reason !== "unavailable";
}

/** Hides feedback/copy/download action buttons on out-of-scope or no-source error replies. */
export function shouldShowAssistantActions(message: {
  mode?: "ai" | "fallback";
  reason?: z.infer<typeof chatAnswerReasonSchema>;
  citations?: unknown[];
}): boolean {
  if (message.reason === "out-of-scope") return false;
  if (message.mode === "fallback" && !message.citations?.length) return false;
  return true;
}
export const chatMessageSchema = z.object({
  id: idSchema,
  sessionId: idSchema,
  ownerId: idSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: timestampSchema,
}).merge(chatAnswerMetadataSchema.partial());
export const chatMessageRequestSchema = z.object({
  content: z.string().trim().min(1).max(2000).refine((text) => !text.includes("\0")),
}).strict();
export const chatMessageResponseSchema = chatAnswerMetadataSchema.extend({ message: chatMessageSchema });
export const chatDetailResponseSchema = z.object({ session: chatSessionSchema, messages: z.array(chatMessageSchema) });

export const personaSchema = z.enum(["warga", "mahasiswa", "pekerja", "umkm"]);
export const diffContextStatusSchema = z.enum(["modified", "added", "deleted"]);
export const aiExplainRequestSchema = z.object({
  articleRef: z.union([articleRefSchema, z.string().regex(/^(?:ite|umkm|kerja)-\d+$/)]),
  beforeArticleRef: articleRefSchema.optional(),
  diffStatus: diffContextStatusSchema.optional(),
  opponentFrbr: frbrSchema.optional(),
  beforeVersion: z.string().trim().max(120).optional(),
  afterVersion: z.string().trim().max(120).optional(),
  persona: personaSchema,
}).strict().refine(({ articleRef, beforeArticleRef, diffStatus, opponentFrbr }) => (!beforeArticleRef && !diffStatus && !opponentFrbr) || articleRef.includes("#"));
export const aiExplanationSchema = z.object({
  summary: z.string(),
  impact: z.string(),
  watchOut: z.array(z.string()),
  citations: z.array(sourceCitationSchema),
});
export const aiExplainResponseSchema = aiExplanationSchema.extend({
  mode: z.enum(["ai", "cache", "fallback"]),
  sourceKind: z.enum(["official", "example"]),
  changes: z.array(diffSegmentSchema),
  risks: z.array(riskFlagSchema),
  notice: z.string(),
});
export const aiPolishRequestSchema = z.object({
  articleRef: discussionArticleRefSchema,
  draft: commentSchema.shape.body.trim(),
}).strict();
export const aiPolishResponseSchema = z.object({
  mode: answerModeSchema,
  polishedText: z.string().max(1500),
  notice: z.string(),
});

// Repeat target for up to 10 units of one official regulation, or pass a saved comparisonId.
export const rdpuExportQuerySchema = z.union([
  z.object({
    targets: z.array(articleRefSchema).min(1).max(10),
    before: articleRefSchema.optional(),
    diffStatus: diffContextStatusSchema.optional(),
    opponentFrbr: frbrSchema.optional(),
    beforeVersion: z.string().trim().max(120).optional(),
    afterVersion: z.string().trim().max(120).optional(),
  }).strict()
    .refine(({ targets, before }) => (!before || targets.length === 1)
      && new Set(targets).size === targets.length
      && new Set(targets.map((target) => target.split("#")[0])).size === 1),
  z.object({ comparisonId: idSchema }).strict(),
]);
const rdpuArticleSchema = z.object({
  unitId: z.string(),
  label: z.string(),
  articleRef: articleRefSchema.nullable(),
  href: localHrefSchema,
  before: z.string().nullable(),
  after: z.string().nullable(),
  risks: z.array(riskFlagSchema),
  clusters: z.array(commentClusterSchema),
  proposals: z.array(z.object({ commentId: idSchema, text: z.string() })),
  hasMoreComments: z.boolean(),
  citations: z.array(sourceCitationSchema),
});
export const rdpuExportResponseSchema = z.object({
  regulation: z.object({
    title: z.string(),
    ref: frbrSchema.nullable(),
    status: z.string().nullable(),
    sourceUrl: z.string().url().nullable(),
    beforeLabel: z.string().nullable(),
    afterLabel: z.string(),
  }),
  summary: z.object({
    articleCount: z.number().int().nonnegative(),
    riskCount: z.number().int().nonnegative(),
  }),
  articles: z.array(rdpuArticleSchema),
});
export const workspaceSummaryResponseSchema = z.object({
  lastComparison: z.object({
    ...comparisonSchema.omit({ oldText: true, newText: true }).shape,
    preview: z.array(diffSegmentSchema),
  }).nullable(),
  collectionCount: z.number().int().nonnegative(),
  recentCollection: z.array(collectionItemSchema),
  recentActivity: z.array(commentSchema),
  lastChat: chatSessionSchema.pick({ id: true, title: true }).nullable(),
});

export type WorkspaceErrorCode = z.infer<typeof workspaceErrorCodeSchema>;
export type WorkspaceError = z.infer<typeof workspaceErrorSchema>;
export type SandboxAnalyzeRequest = z.infer<typeof sandboxAnalyzeRequestSchema>;
export type SandboxAnalyzeResponse = z.infer<typeof sandboxAnalyzeResponseSchema>;
export type AnalysisUnit = z.infer<typeof analysisUnitSchema>;
export type ComparisonStats = z.infer<typeof comparisonStatsSchema>;
export type ComparisonSource = z.infer<typeof comparisonSourceSchema>;
export type ComparisonCreateRequest = z.infer<typeof comparisonCreateRequestSchema>;
export type ComparisonUpdateRequest = z.infer<typeof comparisonUpdateRequestSchema>;
export type Comparison = z.infer<typeof comparisonSchema>;
export type ComparisonListResponse = z.infer<typeof comparisonListResponseSchema>;
export type ComparisonDetailResponse = z.infer<typeof comparisonDetailResponseSchema>;
export type CollectionKind = z.infer<typeof collectionKindSchema>;
export type CollectionCreateRequest = z.infer<typeof collectionCreateRequestSchema>;
export type CollectionItem = z.infer<typeof collectionItemSchema>;
export type CollectionQuery = z.infer<typeof collectionQuerySchema>;
export type CollectionListResponse = z.infer<typeof collectionListResponseSchema>;
export type UploadCreateRequest = z.infer<typeof uploadCreateRequestSchema>;
export type Upload = z.infer<typeof uploadSchema>;
export type Comment = z.infer<typeof commentSchema>;
export type CommentVote = z.infer<typeof commentVoteSchema>;
export type ActivityResponse = z.infer<typeof activityResponseSchema>;
export type ChatContext = z.infer<typeof chatContextSchema>;
export type ChatCreateRequest = z.infer<typeof chatCreateRequestSchema>;
export type ChatSession = z.infer<typeof chatSessionSchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatDetailResponse = z.infer<typeof chatDetailResponseSchema>;
export type ChatAnswerMetadata = z.infer<typeof chatAnswerMetadataSchema>;
export type ChatAnswerReason = z.infer<typeof chatAnswerReasonSchema>;
export type SourceCitation = z.infer<typeof sourceCitationSchema>;
export type AiExplanation = z.infer<typeof aiExplanationSchema>;
export type CachedAiExplanation = AiExplanation & { mode?: "ai" | "fallback" };
export type WorkspaceSummaryResponse = z.infer<typeof workspaceSummaryResponseSchema>;
