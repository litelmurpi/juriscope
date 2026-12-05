import { regulationExamples } from "@/lib/regulation-examples";
import type { ChatMessage, SourceCitation } from "@/lib/workspace/contract";

export interface AssistantMockContext {
  label: string;
  href?: string;
  selectedText?: string;
}

export interface AssistantStarterPrompt {
  id: string;
  label: string;
}

export interface AssistantMockThread {
  id: string;
  title: string;
  regulationLabel: string;
  context: AssistantMockContext;
  messages: ChatMessage[];
}

export const ASSISTANT_STARTER_PROMPTS: AssistantStarterPrompt[] = [
  {
    id: "umkm-pasal-4",
    label: "Apa dampak perubahan Pasal 4 untuk pedagang kecil?",
  },
  {
    id: "umkm-modal-shift",
    label: "Mengapa kata wajib menjadi dapat perlu diwaspadai?",
  },
  {
    id: "umkm-pasal-7",
    label: "Bagaimana aturan tarif kios pada Pasal 7?",
  },
];

const umkmPasal4 = regulationExamples.umkm.articles[0];
const umkmPasal7 = regulationExamples.umkm.articles[1];
const itePasal3 = regulationExamples.ite.articles[0];
const itePasal6 = regulationExamples.ite.articles[1];
const kerjaPasal5 = regulationExamples.kerja.articles[0];

const CITATION_UMKM_4_BEFORE: SourceCitation = {
  unitId: "umkm-4",
  label: "Penataan UMKM, Pasal 4",
  href: "/pasal/umkm-4",
  side: "before",
  quote: umkmPasal4.before,
};

const CITATION_UMKM_4_AFTER: SourceCitation = {
  unitId: "umkm-4",
  label: "Penataan UMKM, Pasal 4",
  href: "/pasal/umkm-4",
  side: "after",
  quote: umkmPasal4.after,
};

const CITATION_UMKM_7_AFTER: SourceCitation = {
  unitId: "umkm-7",
  label: "Penataan UMKM, Pasal 7",
  href: "/pasal/umkm-7",
  side: "after",
  quote: umkmPasal7.after,
};

const CITATION_ITE_3_AFTER: SourceCitation = {
  unitId: "ite-3",
  label: "Revisi UU ITE, Pasal 3",
  href: "/pasal/ite-3",
  side: "after",
  quote: itePasal3.after,
};

const CITATION_ITE_6_AFTER: SourceCitation = {
  unitId: "ite-6",
  label: "Revisi UU ITE, Pasal 6",
  href: "/pasal/ite-6",
  side: "after",
  quote: itePasal6.after,
};

const CITATION_KERJA_5_AFTER: SourceCitation = {
  unitId: "kerja-5",
  label: "Perlindungan pekerja digital, Pasal 5",
  href: "/pasal/kerja-5",
  side: "after",
  quote: kerjaPasal5.after,
};

export const ASSISTANT_MOCK_THREADS: AssistantMockThread[] = [
  {
    id: "mock-dampak-pasal-4",
    title: "Dampak Pasal 4",
    regulationLabel: "Penataan UMKM",
    context: {
      label: "Penataan UMKM, Pasal 4",
      href: "/pasal/umkm-4",
    },
    messages: [
      {
        id: "mock-u-1",
        sessionId: "mock-dampak-pasal-4",
        ownerId: "mock-owner",
        role: "user",
        content: "Apa dampaknya untuk pedagang kecil?",
        createdAt: "2026-12-05T10:00:00.000Z",
      },
      {
        id: "mock-a-1",
        sessionId: "mock-dampak-pasal-4",
        ownerId: "mock-owner",
        role: "assistant",
        content:
          "Teks revisi mengubah kata \"wajib\" menjadi \"dapat\", sehingga pemerintah daerah diberi pilihan dalam menyediakan tempat usaha bagi pedagang kecil. Pelaku UMKM perlu memastikan apakah penyediaan tempat usaha tetap tercantum dalam rencana daerah.",
        mode: "ai",
        citations: [CITATION_UMKM_4_BEFORE, CITATION_UMKM_4_AFTER],
        createdAt: "2026-12-05T10:00:05.000Z",
      },
    ],
  },
  {
    id: "mock-tarif-kios",
    title: "Perubahan tarif kios",
    regulationLabel: "Penataan UMKM",
    context: {
      label: "Penataan UMKM, Pasal 7",
      href: "/pasal/umkm-7",
    },
    messages: [
      {
        id: "mock-u-2",
        sessionId: "mock-tarif-kios",
        ownerId: "mock-owner",
        role: "user",
        content: "Berapa kenaikan biaya penggunaan kios di Pasal 7?",
        createdAt: "2026-12-05T09:15:00.000Z",
      },
      {
        id: "mock-a-2",
        sessionId: "mock-tarif-kios",
        ownerId: "mock-owner",
        role: "assistant",
        content:
          "Biaya penggunaan kios naik dari Rp25.000 menjadi Rp40.000 per bulan untuk setiap pedagang (selisih Rp15.000 per bulan).",
        mode: "ai",
        citations: [CITATION_UMKM_7_AFTER],
        createdAt: "2026-12-05T09:15:04.000Z",
      },
    ],
  },
];

export type MockReplyResult =
  | { ok: true; content: string; citations: SourceCitation[] }
  | { ok: false; error: string };

export function shouldSimulateMockFailure(question: string): boolean {
  return /\b(gagal|error|putus)\b/i.test(question);
}

function buildMockAnswer(
  question: string,
  context: AssistantMockContext | null,
): { content: string; citations: SourceCitation[] } {
  const lower = `${question} ${context?.label ?? ""}`.toLowerCase();

  if (lower.includes("tarif") || lower.includes("kios") || lower.includes("pasal 7")) {
    return {
      content:
        "Pada contoh Pasal 7 Penataan UMKM, tarif penggunaan kios berubah dari Rp25.000 menjadi Rp40.000 per bulan untuk setiap pedagang. Pelaku usaha kecil perlu memperhitungkan tambahan biaya Rp15.000 per bulan serta memeriksa ketentuan pengecualian tarif jika tersedia.",
      citations: [
        {
          unitId: "umkm-7-before",
          label: "Penataan UMKM, Pasal 7",
          href: "/pasal/umkm-7",
          side: "before",
          quote: umkmPasal7.before,
        },
        CITATION_UMKM_7_AFTER,
      ],
    };
  }

  if (lower.includes("ite") || lower.includes("akun") || lower.includes("pengaduan")) {
    return {
      content:
        "Pada contoh Revisi UU ITE, penyelenggara wajib memberitahukan alasan pembatasan akun kepada pengguna (sebelumnya hanya \"dapat\"), dan tenggat menjawab pengaduan dipersingkat dari 14 hari kerja menjadi 7 hari kerja sejak pengaduan diterima.",
      citations: [CITATION_ITE_3_AFTER, CITATION_ITE_6_AFTER],
    };
  }

  if (lower.includes("pekerja") || lower.includes("platform") || lower.includes("potongan")) {
    return {
      content:
        "Pada contoh Perlindungan pekerja digital Pasal 5, platform menyampaikan rincian potongan pendapatan pada setiap pembayaran (sebelumnya hanya atas permintaan pekerja), sehingga pekerja dapat langsung mencocokkan nilai bersih yang diterima.",
      citations: [CITATION_KERJA_5_AFTER],
    };
  }

  const contextCitation: SourceCitation[] =
    context?.href && context.selectedText
      ? [
          {
            unitId: "selected-context",
            label: context.label,
            href: context.href,
            side: "after",
            quote: context.selectedText.slice(0, 560),
          },
        ]
      : [CITATION_UMKM_4_BEFORE, CITATION_UMKM_4_AFTER];

  if (lower.includes("wajib") || lower.includes("dapat") || lower.includes("diwaspadai")) {
    return {
      content:
        "Pergeseran kata \"wajib\" menjadi \"dapat\" mengubah kewajiban hukum menjadi kewenangan pilihan. Pada Pasal 4 Penataan UMKM, penyediaan tempat usaha bagi pedagang kecil tidak lagi bersifat keharusan mutlak bagi pemerintah daerah, sehingga kepastian pelaksanaannya perlu dicermati.",
      citations: contextCitation,
    };
  }

  return {
    content: context
      ? `Berdasarkan rujukan ${context.label}, teks revisi memberi ruang pilihan bagi pemerintah daerah dalam menyediakan tempat usaha bagi pedagang kecil. Buka rujukan di bawah untuk membandingkan rumusan versi lama dan versi baru.`
      : "Teks revisi memberi pemerintah daerah pilihan untuk menyediakan tempat usaha bagi pedagang kecil (kata \"wajib\" berubah menjadi \"dapat\"). Buka rujukan Pasal 4 untuk memeriksa rumusan lengkap kedua versi.",
    citations: contextCitation,
  };
}

export async function generateMockAssistantReply(options: {
  question: string;
  context: AssistantMockContext | null;
  attempt: number;
  forceFail?: boolean;
  delayMs?: number;
}): Promise<MockReplyResult> {
  const { question, context, attempt, forceFail = false, delayMs = 700 } = options;

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (forceFail || (attempt === 1 && shouldSimulateMockFailure(question))) {
    return {
      ok: false,
      error:
        "Contoh jawaban gagal dimuat. Pertanyaan Anda tetap tersimpan di percakapan, silakan coba lagi.",
    };
  }

  const answer = buildMockAnswer(question, context);
  return {
    ok: true,
    content: answer.content,
    citations: answer.citations,
  };
}
