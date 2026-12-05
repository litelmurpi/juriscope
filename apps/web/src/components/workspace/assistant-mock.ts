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

export type AssistantInlineSegment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "citation"; label: string; href: string };

export type AssistantContentBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; segments: AssistantInlineSegment[] }
  | { type: "ordered-list"; items: AssistantInlineSegment[][] };

export type AssistantMessageWithBlocks = ChatMessage & {
  blocks?: AssistantContentBlock[];
};

export interface AssistantMockThread {
  id: string;
  title: string;
  regulationLabel: string;
  context: AssistantMockContext;
  messages: AssistantMessageWithBlocks[];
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
  label: "Penataan UMKM, Pasal 4 (Versi lama)",
  href: "/pasal/umkm-4",
  side: "before",
  quote: umkmPasal4.before,
};

const CITATION_UMKM_4_AFTER: SourceCitation = {
  unitId: "umkm-4",
  label: "Penataan UMKM, Pasal 4 (Versi baru)",
  href: "/pasal/umkm-4",
  side: "after",
  quote: umkmPasal4.after,
};

const CITATION_UMKM_7_BEFORE: SourceCitation = {
  unitId: "umkm-7-before",
  label: "Penataan UMKM, Pasal 7 (Versi lama)",
  href: "/pasal/umkm-7",
  side: "before",
  quote: umkmPasal7.before,
};

const CITATION_UMKM_7_AFTER: SourceCitation = {
  unitId: "umkm-7",
  label: "Penataan UMKM, Pasal 7 (Versi baru)",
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

function segmentsToPlainText(segments: AssistantInlineSegment[]): string {
  return segments
    .map((seg) =>
      seg.type === "citation" ? `(${seg.label})` : seg.text,
    )
    .join("");
}

export function blocksToPlainText(
  blocks: AssistantContentBlock[] | undefined,
  fallbackContent: string,
): string {
  if (!blocks || blocks.length === 0) return fallbackContent;
  return blocks
    .map((block) => {
      if (block.type === "heading") return block.text;
      if (block.type === "paragraph") return segmentsToPlainText(block.segments);
      return block.items
        .map((item, idx) => `${idx + 1}. ${segmentsToPlainText(item)}`)
        .join("\n");
    })
    .join("\n\n");
}

const UMKM_PASAL_4_STRUCTURED_BLOCKS: AssistantContentBlock[] = [
  {
    type: "heading",
    text: "I. Apakah pemerintah daerah tetap wajib menyediakan tempat usaha?",
  },
  {
    type: "paragraph",
    segments: [
      { type: "bold", text: "Tidak lagi otomatis wajib." },
      {
        type: "text",
        text: " Dalam teks rancangan terbaru, kata \"wajib\" pada ketentuan penyediaan tempat usaha bagi pedagang kecil diganti menjadi \"dapat\". Pergeseran kata modal ini mengubah keharusan hukum menjadi kewenangan pilihan bagi pemerintah daerah. (",
      },
      {
        type: "citation",
        label: "Penataan UMKM, Pasal 4",
        href: "/pasal/umkm-4",
      },
      { type: "text", text: ")" },
    ],
  },
  {
    type: "paragraph",
    segments: [
      {
        type: "bold",
        text: "Implikasinya berbeda bagi pedagang kecil yang bergantung pada fasilitas publik.",
      },
      {
        type: "text",
        text: " Pada rumusan awal, pemerintah daerah memiliki kewajiban langsung menyediakan lokasi usaha, sedangkan pada rumusan revisi pelaksanaannya bergantung pada kebijakan daerah dan ketersediaan program setempat. (",
      },
      {
        type: "citation",
        label: "Perbandingan Pasal 4 Versi Lama & Baru",
        href: "/pasal/umkm-4",
      },
      { type: "text", text: ")" },
    ],
  },
  {
    type: "heading",
    text: "II. Langkah dan hal yang perlu dicermati pedagang kecil",
  },
  {
    type: "ordered-list",
    items: [
      [
        {
          type: "bold",
          text: "Periksa kembali apakah penyediaan tempat usaha masuk dalam rencana daerah.",
        },
        {
          type: "text",
          text: " Karena bersifat pilihan, pastikan ada ketentuan turunan atau jadwal penataan kios yang menetapkan lokasi dan kriteria penerima secara tertulis. (",
        },
        {
          type: "citation",
          label: "Penataan UMKM, Pasal 4",
          href: "/pasal/umkm-4",
        },
        { type: "text", text: ")" },
      ],
      [
        {
          type: "bold",
          text: "Hitung ulang beban biaya sewa atau retribusi kios bulanan.",
        },
        {
          type: "text",
          text: " Selain perubahan kewajiban penyediaan tempat usaha, ketentuan tarif kios pada pasal terkait turut mengalami penyesuaian dari Rp25.000 menjadi Rp40.000 per bulan. (",
        },
        {
          type: "citation",
          label: "Penataan UMKM, Pasal 7",
          href: "/pasal/umkm-7",
        },
        { type: "text", text: ")" },
      ],
      [
        {
          type: "bold",
          text: "Ajukan usulan redaksi sebelum rancangan disahkan.",
        },
        {
          type: "text",
          text: " Masyarakat dan pelaku UMKM dapat mengusulkan penambahan kriteria objektif kapan pemerintah daerah harus menyediakan tempat usaha atau mempertahankan kata \"wajib\".",
        },
      ],
    ],
  },
  {
    type: "paragraph",
    segments: [
      { type: "bold", text: "Kesimpulannya:" },
      {
        type: "text",
        text: " perubahan \"wajib\" menjadi \"dapat\" pada Pasal 4 mengurangi kepastian hak atas penyediaan tempat usaha bagi pedagang kecil, sekaligus berjalan beriringan dengan kenaikan tarif kios di Pasal 7. Pastikan membaca naskah lengkap pasal sumber dan peraturan pelaksananya sebelum menyampaikan masukan.",
      },
    ],
  },
];

const UMKM_TARIF_KIOS_BLOCKS: AssistantContentBlock[] = [
  {
    type: "heading",
    text: "I. Berapa perubahan tarif penggunaan kios pada Pasal 7?",
  },
  {
    type: "paragraph",
    segments: [
      { type: "bold", text: "Tarif naik Rp15.000 per bulan." },
      {
        type: "text",
        text: " Pada ketentuan awal, biaya penggunaan kios ditetapkan sebesar Rp25.000 per bulan untuk setiap pedagang, lalu meningkat menjadi Rp40.000 per bulan pada naskah revisi. (",
      },
      {
        type: "citation",
        label: "Penataan UMKM, Pasal 7",
        href: "/pasal/umkm-7",
      },
      { type: "text", text: ")" },
    ],
  },
  {
    type: "heading",
    text: "II. Dampak anggaran dan hal yang perlu dicek",
  },
  {
    type: "ordered-list",
    items: [
      [
        {
          type: "bold",
          text: "Tambahkan selisih Rp15.000 ke perhitungan biaya operasional bulanan.",
        },
        {
          type: "text",
          text: " Kenaikan berlaku bagi setiap pedagang yang menggunakan kios sesuai rumusan pasal contoh. (",
        },
        {
          type: "citation",
          label: "Penataan UMKM, Pasal 7",
          href: "/pasal/umkm-7",
        },
        { type: "text", text: ")" },
      ],
      [
        {
          type: "bold",
          text: "Periksa apakah tersedia keringanan atau pengecualian tarif.",
        },
        {
          type: "text",
          text: " Hubungkan pembacaan tarif ini dengan ketentuan penyediaan tempat usaha bagi pedagang kecil di pasal sebelumnya. (",
        },
        {
          type: "citation",
          label: "Penataan UMKM, Pasal 4",
          href: "/pasal/umkm-4",
        },
        { type: "text", text: ")" },
      ],
    ],
  },
  {
    type: "paragraph",
    segments: [
      { type: "bold", text: "Kesimpulannya:" },
      {
        type: "text",
        text: " Pasal 7 menetapkan kenaikan retribusi kios sebesar 60% dari Rp25.000 menjadi Rp40.000 per bulan. Pelaku usaha perlu memeriksa jadwal mulai berlaku dan ketentuan keringanan pada naskah resmi daerah.",
      },
    ],
  },
];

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
        content: "Apa dampak perubahan Pasal 4 untuk pedagang kecil?",
        createdAt: "2026-12-05T10:00:00.000Z",
      },
      {
        id: "mock-a-1",
        sessionId: "mock-dampak-pasal-4",
        ownerId: "mock-owner",
        role: "assistant",
        content: blocksToPlainText(UMKM_PASAL_4_STRUCTURED_BLOCKS, ""),
        blocks: UMKM_PASAL_4_STRUCTURED_BLOCKS,
        mode: "ai",
        citations: [CITATION_UMKM_4_BEFORE, CITATION_UMKM_4_AFTER, CITATION_UMKM_7_AFTER],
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
        content: blocksToPlainText(UMKM_TARIF_KIOS_BLOCKS, ""),
        blocks: UMKM_TARIF_KIOS_BLOCKS,
        mode: "ai",
        citations: [CITATION_UMKM_7_BEFORE, CITATION_UMKM_7_AFTER],
        createdAt: "2026-12-05T09:15:04.000Z",
      },
    ],
  },
];

export type MockReplyResult =
  | {
      ok: true;
      content: string;
      blocks: AssistantContentBlock[];
      citations: SourceCitation[];
    }
  | { ok: false; error: string };

export function shouldSimulateMockFailure(question: string): boolean {
  return /\b(gagal|error|putus)\b/i.test(question);
}

function buildMockAnswer(
  question: string,
  context: AssistantMockContext | null,
): {
  content: string;
  blocks: AssistantContentBlock[];
  citations: SourceCitation[];
} {
  const lower = `${question} ${context?.label ?? ""}`.toLowerCase();

  if (lower.includes("tarif") || lower.includes("kios") || lower.includes("pasal 7")) {
    return {
      content: blocksToPlainText(UMKM_TARIF_KIOS_BLOCKS, ""),
      blocks: UMKM_TARIF_KIOS_BLOCKS,
      citations: [CITATION_UMKM_7_BEFORE, CITATION_UMKM_7_AFTER],
    };
  }

  if (lower.includes("ite") || lower.includes("akun") || lower.includes("pengaduan")) {
    const blocks: AssistantContentBlock[] = [
      {
        type: "heading",
        text: "I. Kewajiban pemberitahuan alasan pembatasan akun",
      },
      {
        type: "paragraph",
        segments: [
          { type: "bold", text: "Pemberitahuan menjadi wajib." },
          {
            type: "text",
            text: " Penyelenggara yang membatasi akun pengguna harus menyampaikan alasannya, menggantikan kata \"dapat\" pada versi sebelumnya. (",
          },
          { type: "citation", label: "Revisi UU ITE, Pasal 3", href: "/pasal/ite-3" },
          { type: "text", text: ")" },
        ],
      },
      {
        type: "heading",
        text: "II. Perubahan tenggat jawaban pengaduan",
      },
      {
        type: "ordered-list",
        items: [
          [
            { type: "bold", text: "Tenggat dipersingkat dari 14 menjadi 7 hari kerja." },
            {
              type: "text",
              text: " Hitung batas waktu sejak pengaduan resmi diterima oleh penyelenggara. (",
            },
            { type: "citation", label: "Revisi UU ITE, Pasal 6", href: "/pasal/ite-6" },
            { type: "text", text: ")" },
          ],
          [
            { type: "bold", text: "Simpan bukti tanggal pengaduan." },
            {
              type: "text",
              text: " Catat tanggal penerimaan untuk memantau apakah jawaban melampaui batas 7 hari kerja.",
            },
          ],
        ],
      },
      {
        type: "paragraph",
        segments: [
          { type: "bold", text: "Kesimpulannya:" },
          {
            type: "text",
            text: " revisi Pasal 3 dan Pasal 6 memperkuat hak pengguna atas kejelasan alasan pembatasan akun serta mempercepat tenggat tanggapan pengaduan.",
          },
        ],
      },
    ];
    return {
      content: blocksToPlainText(blocks, ""),
      blocks,
      citations: [CITATION_ITE_3_AFTER, CITATION_ITE_6_AFTER],
    };
  }

  if (lower.includes("pekerja") || lower.includes("platform") || lower.includes("potongan")) {
    const blocks: AssistantContentBlock[] = [
      {
        type: "heading",
        text: "I. Transparansi rincian potongan pendapatan",
      },
      {
        type: "paragraph",
        segments: [
          { type: "bold", text: "Rincian wajib diberikan pada setiap pembayaran." },
          {
            type: "text",
            text: " Platform tidak lagi menunggu permintaan pekerja untuk membuka rincian potongan pendapatan. (",
          },
          {
            type: "citation",
            label: "Perlindungan pekerja digital, Pasal 5",
            href: "/pasal/kerja-5",
          },
          { type: "text", text: ")" },
        ],
      },
      {
        type: "paragraph",
        segments: [
          { type: "bold", text: "Kesimpulannya:" },
          {
            type: "text",
            text: " pekerja platform memperoleh transparansi otomatis setiap kali menerima pembayaran dan waktu banding lebih panjang sesuai ketentuan lanjutan.",
          },
        ],
      },
    ];
    return {
      content: blocksToPlainText(blocks, ""),
      blocks,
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
      : [CITATION_UMKM_4_BEFORE, CITATION_UMKM_4_AFTER, CITATION_UMKM_7_AFTER];

  return {
    content: blocksToPlainText(UMKM_PASAL_4_STRUCTURED_BLOCKS, ""),
    blocks: UMKM_PASAL_4_STRUCTURED_BLOCKS,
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
    blocks: answer.blocks,
    citations: answer.citations,
  };
}
