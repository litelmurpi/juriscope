export type RegulationKindCode =
  | "uu"
  | "pp"
  | "perpres"
  | "perppu"
  | "permen"
  | "perda";

export type RegulationChangeStatus = "Diubah" | "Baru" | "Berlaku" | "Rancangan" | "Dicabut";

export interface RegulationChangeItem {
  id: string;
  kindCode: RegulationKindCode;
  kicker: string;
  title: string;
  summary: string;
  status: RegulationChangeStatus;
  issuer: string;
  dateLabel: string;
  updatedAt: string;
  href: string;
  topics: string[];
  hasComparison?: boolean;
}

export interface RegulationCategoryItem {
  code: RegulationKindCode;
  title: string;
  count: string;
  subtitle: string;
  searchQuery: string;
}

export const POPULAR_TOPICS = [
  "Upah & Ketenagakerjaan",
  "Properti & Pertanahan",
  "Pajak Digital",
  "Pendidikan",
  "Kesehatan",
] as const;

export const TOPIC_SEARCH_QUERIES: Record<(typeof POPULAR_TOPICS)[number], string> = {
  "Upah & Ketenagakerjaan": "ketenagakerjaan",
  "Properti & Pertanahan": "pertanahan",
  "Pajak Digital": "pajak",
  Pendidikan: "pendidikan",
  Kesehatan: "kesehatan",
};

const TOPIC_KEYWORDS: Record<(typeof POPULAR_TOPICS)[number], string[]> = {
  "Upah & Ketenagakerjaan": [
    "upah",
    "pengupahan",
    "ketenagakerjaan",
    "tenaga kerja",
    "pekerja",
    "buruh",
    "mitra",
    "platform",
    "cipta kerja",
    "pesangon",
  ],
  "Properti & Pertanahan": [
    "tanah",
    "pertanahan",
    "properti",
    "rumah susun",
    "perumahan",
    "tata ruang",
    "bangunan",
    "agraria",
    "hak milik",
    "hak guna",
    "pendaftaran tanah",
    "atr/bpn",
  ],
  "Pajak Digital": [
    "pajak",
    "perpajakan",
    "ppn",
    "pph",
    "transaksi digital",
    "perdagangan elektronik",
    "elektronik",
    "digital",
    "data pribadi",
    "cukai",
  ],
  Pendidikan: [
    "pendidikan",
    "sisdiknas",
    "sekolah",
    "guru",
    "dosen",
    "mahasiswa",
    "perguruan tinggi",
    "kurikulum",
    "standar nasional pendidikan",
    "beasiswa",
  ],
  Kesehatan: [
    "kesehatan",
    "telemedisin",
    "rumah sakit",
    "medis",
    "kedokteran",
    "tenaga kesehatan",
    "puskesmas",
    "obat",
    "farmasi",
    "jkn",
  ],
};

export function normalizeKindCode(rawKind: string, title = ""): RegulationKindCode {
  const combined = `${rawKind} ${title}`.toLocaleLowerCase("id-ID");
  if (
    combined.includes("perppu") ||
    combined.includes("pengganti undang-undang") ||
    combined.includes("pengganti uu")
  ) {
    return "perppu";
  }
  if (combined.includes("perpres") || combined.includes("peraturan presiden")) {
    return "perpres";
  }
  if (
    combined.includes("permen") ||
    combined.includes("peraturan menteri") ||
    combined.includes("peraturan badan") ||
    combined.includes("peraturan lembaga")
  ) {
    return "permen";
  }
  if (combined.includes("perda") || combined.includes("peraturan daerah")) {
    return "perda";
  }
  if (
    rawKind.trim().toLocaleLowerCase("id-ID") === "pp" ||
    combined.includes("peraturan pemerintah")
  ) {
    return "pp";
  }
  if (
    rawKind.trim().toLocaleLowerCase("id-ID") === "uu" ||
    combined.includes("undang-undang")
  ) {
    return "uu";
  }
  return "uu";
}

export function inferTopicsForRegulation(text: string): string[] {
  const normalized = text.toLocaleLowerCase("id-ID");
  const matched: string[] = [];
  for (const topic of POPULAR_TOPICS) {
    const keywords = TOPIC_KEYWORDS[topic];
    if (keywords.some((kw) => normalized.includes(kw))) {
      matched.push(topic);
    }
  }
  return matched;
}

export function matchesRegulationTopic(
  item: Pick<RegulationChangeItem, "title" | "summary" | "kicker" | "issuer" | "topics">,
  topic: string,
): boolean {
  if (item.topics.includes(topic)) return true;
  if (!(topic in TOPIC_KEYWORDS)) return false;
  const keywords = TOPIC_KEYWORDS[topic as (typeof POPULAR_TOPICS)[number]];
  const haystack = `${item.title} ${item.summary} ${item.kicker} ${item.issuer}`.toLocaleLowerCase(
    "id-ID",
  );
  return keywords.some((kw) => haystack.includes(kw));
}

export function normalizeRegulationHrefKey(href: string): string {
  return href.split(/[?#]/)[0].trim().toLocaleLowerCase("id-ID");
}

const FULL_ID_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatIsoToFullIndonesianDate(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(trimmed);
  if (!isoMatch) return null;
  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  if (year < 1945 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return FULL_ID_DATE_FORMATTER.format(date);
}

export function extractFullIndonesianDate(
  dateLabel?: string | null,
  updatedAt?: string | null,
): string | null {
  const rawLabel = dateLabel?.trim() ?? "";
  const isYearOnlyLabel =
    !rawLabel || /^tahun\s+\d{4}$/i.test(rawLabel) || /^arsip resmi$/i.test(rawLabel);

  if (updatedAt && !isYearOnlyLabel) {
    const formatted = formatIsoToFullIndonesianDate(updatedAt);
    if (formatted) return formatted;
  }

  const isoFormatted = formatIsoToFullIndonesianDate(rawLabel);
  if (isoFormatted) return isoFormatted;

  const idDateMatch =
    /\b(\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4})\b/i.exec(
      rawLabel,
    );
  if (idDateMatch) {
    return idDateMatch[1];
  }

  if (updatedAt && !rawLabel && !/^\d{4}-01-01$/.test(updatedAt.trim())) {
    const formatted = formatIsoToFullIndonesianDate(updatedAt);
    if (formatted) return formatted;
  }

  return null;
}

export function normalizeDisplayDateLabel(
  dateLabel?: string | null,
  updatedAt?: string | null,
  year?: number | null,
): string {
  const full = extractFullIndonesianDate(dateLabel, updatedAt);
  if (full) return full;

  const rawLabel = dateLabel?.trim() ?? "";
  if (rawLabel) return rawLabel;
  if (typeof year === "number" && Number.isFinite(year)) return `Tahun ${year}`;
  return "Arsip Resmi";
}

const PRESERVED_LEGAL_ACRONYMS = new Set([
  "UU",
  "PP",
  "RI",
  "UMKM",
  "UMK",
  "BUMN",
  "BUMD",
  "APBN",
  "APBD",
  "ASN",
  "PNS",
  "TNI",
  "POLRI",
  "KPK",
  "BPJS",
  "OJK",
  "BI",
  "DPR",
  "DPD",
  "MPR",
  "DPRD",
  "MK",
  "MA",
  "PT",
  "CV",
  "NIB",
  "NIK",
  "NPWP",
  "PPN",
  "PPH",
  "ITE",
  "HAM",
  "KTP",
  "SIM",
  "BPN",
  "ATR",
  "IKN",
  "SDA",
  "SDM",
  "TIK",
  "AI",
  "BPHN",
  "JDIH",
  "DKI",
  "DIY",
  "PDP",
  "JKN",
  "PKWT",
  "KUHP",
  "KUHAP",
  "OSS",
]);

function normalizeClauseCasing(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim().replace(/\.+$/, "");
  if (!cleaned) return "";

  const letters = cleaned.replace(/[^A-Za-z]/g, "");
  const upperLetters = cleaned.replace(/[^A-Z]/g, "");
  const isMostlyUpper = letters.length > 0 && upperLetters.length / letters.length > 0.7;

  if (!isMostlyUpper) {
    return cleaned.charAt(0).toLocaleLowerCase("id-ID") + cleaned.slice(1);
  }

  return cleaned
    .split(" ")
    .map((word) => {
      const stripped = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      if (stripped && PRESERVED_LEGAL_ACRONYMS.has(stripped.toUpperCase())) {
        return word.toUpperCase();
      }
      return word.toLocaleLowerCase("id-ID");
    })
    .join(" ");
}

function isGenericSummary(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^cocok dengan\b/i.test(trimmed)) return true;
  if (/^dokumen resmi\b/i.test(trimmed)) return true;
  if (
    /^(undang-undang|peraturan pemerintah|peraturan presiden|perppu|peraturan menteri|peraturan daerah|peraturan badan|peraturan lembaga|uu|pp|perpres|permen|perda)$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return false;
}

export function buildRegulationChangeSummary(input: {
  href: string;
  title: string;
  summary?: string | null;
  status: RegulationChangeStatus;
}): string {
  const key = normalizeRegulationHrefKey(input.href);
  const curated = REGULATION_CHANGES.find(
    (entry) => normalizeRegulationHrefKey(entry.href) === key,
  );
  if (curated && curated.summary.trim().length > 0) {
    return curated.summary;
  }

  if (input.summary && !isGenericSummary(input.summary)) {
    return input.summary.trim();
  }

  const tentangMatch = /\btentang\s+(.+)$/i.exec(input.title);
  if (tentangMatch && tentangMatch[1]) {
    const rawClause = tentangMatch[1].trim();
    const amendmentMatch =
      /^perubahan(?:\s+(?:pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kedelapan|kesembilan|kesepuluh))?\s+atas\s+(.+)$/i.exec(
        rawClause,
      );
    if (amendmentMatch && amendmentMatch[1]) {
      const target = normalizeClauseCasing(amendmentMatch[1]);
      return `Memperbarui ketentuan pada ${target}.`;
    }

    const subject = normalizeClauseCasing(rawClause);
    if (subject) {
      if (input.status === "Diubah") {
        return `Mengatur ketentuan mengenai ${subject} yang telah mengalami perubahan.`;
      }
      if (input.status === "Rancangan") {
        return `Memuat ketentuan mengenai ${subject} yang perlu ditinjau status perubahannya.`;
      }
      return `Mengatur ketentuan mengenai ${subject}.`;
    }
  }

  if (input.status === "Diubah") {
    return "Memuat ketentuan peraturan yang telah mengalami perubahan dari versi sebelumnya.";
  }
  if (input.status === "Rancangan") {
    return "Memuat ketentuan peraturan yang perlu ditinjau status perubahan dan keberlakuannya.";
  }
  return "Memuat ketentuan peraturan resmi yang tersedia untuk ditinjau per pasal.";
}

export function findCatalogDateByHref(
  href: string,
): { updatedAt: string; dateLabel: string } | null {
  const key = normalizeRegulationHrefKey(href);
  const matched = REGULATION_CHANGES.find(
    (entry) => normalizeRegulationHrefKey(entry.href) === key,
  );
  if (!matched) return null;
  return {
    updatedAt: matched.updatedAt,
    dateLabel: normalizeDisplayDateLabel(matched.dateLabel, matched.updatedAt),
  };
}

export function mapSearchResultToChangeItem(
  result: {
    id?: string;
    href: string;
    title: string;
    kind: string;
    year: number | null;
    description: string;
    kicker?: string;
    status?: RegulationChangeStatus;
    issuer?: string;
    dateLabel?: string;
    updatedAt?: string;
    hasComparison?: boolean;
  },
  normalizedHref?: string,
): RegulationChangeItem {
  const kindCode = normalizeKindCode(result.kind, result.title);
  const resolvedHref = normalizedHref ?? result.href;
  const catalogDate = findCatalogDateByHref(resolvedHref);
  const summary =
    result.description && result.description.trim().length > 0
      ? result.description
      : `Dokumen resmi ${result.kind.toUpperCase()} yang tersedia untuk ditinjau per pasal.`;
  const issuer = result.issuer ?? "Pemerintah Republik Indonesia";
  const kicker =
    result.kicker ?? `${result.kind.toUpperCase()}${result.year ? ` · ${result.year}` : ""}`;
  const updatedAt =
    result.updatedAt ??
    catalogDate?.updatedAt ??
    (typeof result.year === "number" && Number.isFinite(result.year)
      ? `${String(result.year).padStart(4, "0")}-01-01`
      : "1900-01-01");
  const dateLabel = normalizeDisplayDateLabel(
    catalogDate?.dateLabel ?? result.dateLabel,
    result.updatedAt ?? catalogDate?.updatedAt,
    result.year,
  );

  return {
    id: result.id ?? normalizeRegulationHrefKey(resolvedHref),
    kindCode,
    kicker,
    title: result.title,
    summary,
    status: result.status ?? "Berlaku",
    issuer,
    dateLabel,
    updatedAt,
    href: resolvedHref,
    topics: inferTopicsForRegulation(`${result.title} ${summary} ${kicker} ${issuer}`),
    hasComparison: result.hasComparison ?? true,
  };
}

export const REGULATION_CHANGES: RegulationChangeItem[] = [
  {
    id: "perda-7-2025-umkm",
    kindCode: "perda",
    kicker: "PERATURAN DAERAH · NO. 7 · 2025",
    title:
      "Penataan Usaha Mikro, Kecil, dan Perubahan Tarif Retribusi Kios Daerah",
    summary:
      "Mengubah ketentuan penyediaan tempat usaha pedagang kecil dari kewajiban menjadi pilihan serta menyesuaikan tarif penggunaan kios bulanan.",
    status: "Rancangan",
    issuer: "Pemerintah Daerah",
    dateLabel: "Uji publik 28 Mei 2025",
    updatedAt: "2025-05-28",
    href: "/pasal/umkm-7",
    topics: ["Perizinan UMKM"],
    hasComparison: true,
  },
  {
    id: "pp-20-2025-pdp",
    kindCode: "pp",
    kicker: "PERATURAN PEMERINTAH · NO. 20 · 2025",
    title:
      "Perubahan atas PP Nomor 18 Tahun 2025 tentang Perlindungan Data Pribadi bagi Penyelenggara Layanan Digital",
    summary:
      "Memperpanjang batas waktu pelaporan insiden kebocoran data dari 3 hari menjadi 14 hari serta menambah kewajiban audit keamanan tahunan.",
    status: "Diubah",
    issuer: "Kementerian Komunikasi dan Digital",
    dateLabel: "Ditetapkan 2 Mei 2025",
    updatedAt: "2025-05-02",
    href: "/pasal/pdp-12",
    topics: ["Perlindungan Data Pribadi", "Pajak Digital"],
    hasComparison: true,
  },
  {
    id: "uu-4-2025-umkm",
    kindCode: "uu",
    kicker: "UNDANG-UNDANG · NO. 4 · 2025",
    title:
      "Kemudahan Perizinan Berusaha Berbasis Risiko untuk Usaha Mikro dan Kecil",
    summary:
      "Menyederhanakan pendaftaran Nomor Induk Berusaha (NIB) satu pintu bagi usaha mikro berisiko rendah tanpa biaya verifikasi lapangan.",
    status: "Baru",
    issuer: "Sekretariat Negara RI",
    dateLabel: "Ditetapkan 18 April 2025",
    updatedAt: "2025-04-18",
    href: "/pasal/nib-4",
    topics: ["Perizinan UMKM"],
    hasComparison: true,
  },
  {
    id: "permenaker-9-2025-platform",
    kindCode: "permen",
    kicker: "PERATURAN MENTERI KETENAGAKERJAAN · NO. 9 · 2025",
    title:
      "Standar Perlindungan Kerja dan Jaminan Sosial bagi Pekerja Kemitraan Platform Digital",
    summary:
      "Mengatur transparansi perhitungan tarif, batas jam kerja aman, serta kepesertaan jaminan kecelakaan kerja bagi mitra pengemudi dan kurir.",
    status: "Berlaku",
    issuer: "Kementerian Ketenagakerjaan",
    dateLabel: "Ditetapkan 29 Maret 2025",
    updatedAt: "2025-03-29",
    href: "/pasal/kerja-5",
    topics: ["Upah & Ketenagakerjaan"],
    hasComparison: true,
  },
  {
    id: "perpres-12-2025-pajak",
    kindCode: "perpres",
    kicker: "PERATURAN PRESIDEN · NO. 12 · 2025",
    title:
      "Tata Kelola Pemungutan Pajak Transaksi Digital dan Layanan Kesehatan Daring",
    summary:
      "Menetapkan ambang batas pelaporan transaksi bagi pelaku perdagangan elektronik serta pengecualian pungutan layanan telemedisin dasar.",
    status: "Berlaku",
    issuer: "Kementerian Keuangan RI",
    dateLabel: "Ditetapkan 14 Februari 2025",
    updatedAt: "2025-02-14",
    href: "/pasal/pajak-8",
    topics: ["Pajak Digital", "Kesehatan"],
    hasComparison: true,
  },
  {
    id: "pp-28-2024-kesehatan",
    kindCode: "pp",
    kicker: "PERATURAN PEMERINTAH · NO. 28 · 2024",
    title:
      "Peraturan Pelaksanaan Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan",
    summary:
      "Mengatur standar pelayanan fasilitas kesehatan, penyelenggaraan rekam medis elektronik, perizinan tenaga medis, dan layanan telemedisin nasional.",
    status: "Berlaku",
    issuer: "Kementerian Kesehatan RI",
    dateLabel: "Ditetapkan 26 Juli 2024",
    updatedAt: "2024-07-26",
    href: "/pasal/akn/id/act/pp/2024/28",
    topics: ["Kesehatan"],
    hasComparison: true,
  },
  {
    id: "uu-ite-2024-pengguna",
    kindCode: "uu",
    kicker: "UNDANG-UNDANG · NO. 1 · 2024",
    title:
      "Revisi Undang-Undang Informasi dan Transaksi Elektronik tentang Hak Pengguna Digital",
    summary:
      "Mewajibkan penyelenggara menyampaikan alasan pembatasan akun dan mempersingkat tenggat jawaban pengaduan dari 14 menjadi 7 hari kerja.",
    status: "Diubah",
    issuer: "Dewan Perwakilan Rakyat RI",
    dateLabel: "Ditetapkan 2 Januari 2024",
    updatedAt: "2024-01-02",
    href: "/pasal/ite-3",
    topics: ["Perlindungan Data Pribadi"],
    hasComparison: true,
  },
  {
    id: "pp-51-2023-pengupahan",
    kindCode: "pp",
    kicker: "PERATURAN PEMERINTAH · NO. 51 · 2023",
    title: "Perubahan atas PP Nomor 36 Tahun 2021 tentang Pengupahan",
    summary:
      "Memperbarui formula penyesuaian upah minimum provinsi dan kabupaten/kota dengan memperhitungkan inflasi, pertumbuhan ekonomi, dan indeks tertentu.",
    status: "Diubah",
    issuer: "Kementerian Ketenagakerjaan",
    dateLabel: "Ditetapkan 10 November 2023",
    updatedAt: "2023-11-10",
    href: "/pasal/akn/id/act/pp/2023/51",
    topics: ["Upah & Ketenagakerjaan"],
    hasComparison: true,
  },
  {
    id: "uu-17-2023-kesehatan",
    kindCode: "uu",
    kicker: "UNDANG-UNDANG · NO. 17 · 2023",
    title: "Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan",
    summary:
      "Mengonsolidasikan tata kelola sistem kesehatan nasional, penyederhanaan izin praktik tenaga kesehatan, serta transformasi layanan kesehatan primer.",
    status: "Baru",
    issuer: "DPR RI & Pemerintah RI",
    dateLabel: "Ditetapkan 8 Agustus 2023",
    updatedAt: "2023-08-08",
    href: "/pasal/akn/id/act/uu/2023/17",
    topics: ["Kesehatan"],
    hasComparison: true,
  },
  {
    id: "perppu-2-2022-ciptaker",
    kindCode: "perppu",
    kicker: "PERPPU · NO. 2 · 2022",
    title:
      "Peraturan Pemerintah Pengganti Undang-Undang Nomor 2 Tahun 2022 tentang Cipta Kerja",
    summary:
      "Mengatur ulang ketentuan perjanjian kerja waktu tertentu, formula pengupahan, kemudahan perizinan properti, serta pengelolaan bank tanah nasional.",
    status: "Diubah",
    issuer: "Presiden Republik Indonesia",
    dateLabel: "Ditetapkan 30 Desember 2022",
    updatedAt: "2022-12-30",
    href: "/pasal/akn/id/act/perppu/2022/2",
    topics: ["Upah & Ketenagakerjaan", "Properti & Pertanahan"],
    hasComparison: true,
  },
  {
    id: "pp-4-2022-pendidikan",
    kindCode: "pp",
    kicker: "PERATURAN PEMERINTAH · NO. 4 · 2022",
    title:
      "Perubahan atas PP Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan",
    summary:
      "Menyesuaikan cakupan muatan wajib Pancasila dalam kurikulum pendidikan dasar hingga perguruan tinggi serta penguatan asesmen nasional.",
    status: "Diubah",
    issuer: "Kementerian Pendidikan, Kebudayaan, Riset, dan Teknologi",
    dateLabel: "Ditetapkan 12 Januari 2022",
    updatedAt: "2022-01-12",
    href: "/pasal/akn/id/act/pp/2022/4",
    topics: ["Pendidikan"],
    hasComparison: true,
  },
  {
    id: "pp-18-2021-pertanahan",
    kindCode: "pp",
    kicker: "PERATURAN PEMERINTAH · NO. 18 · 2021",
    title:
      "Hak Pengelolaan, Hak Atas Tanah, Satuan Rumah Susun, dan Pendaftaran Tanah",
    summary:
      "Mengatur pemberian hak guna bangunan dan hak pakai atas ruang bawah tanah maupun satuan rumah susun serta sertipikat tanah elektronik.",
    status: "Berlaku",
    issuer: "Kementerian ATR/BPN",
    dateLabel: "Ditetapkan 2 Februari 2021",
    updatedAt: "2021-02-02",
    href: "/pasal/akn/id/act/pp/2021/18",
    topics: ["Properti & Pertanahan"],
    hasComparison: true,
  },
  {
    id: "uu-20-2003-sisdiknas",
    kindCode: "uu",
    kicker: "UNDANG-UNDANG · NO. 20 · 2003",
    title:
      "Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional",
    summary:
      "Menetapkan kerangka hak warga negara memperoleh pendidikan bermutu, wajib belajar, standar pendidik, serta tata kelola pendanaan pendidikan.",
    status: "Berlaku",
    issuer: "DPR RI & Pemerintah RI",
    dateLabel: "Ditetapkan 8 Juli 2003",
    updatedAt: "2003-07-08",
    href: "/pasal/akn/id/act/uu/2003/20",
    topics: ["Pendidikan"],
    hasComparison: true,
  },
];

export const REGULATION_CATEGORIES: RegulationCategoryItem[] = [
  {
    code: "uu",
    title: "Undang-Undang (UU)",
    count: "1.842 dokumen",
    subtitle: "Hierarki nasional",
    searchQuery: "Undang-Undang",
  },
  {
    code: "pp",
    title: "Peraturan Pemerintah (PP)",
    count: "4.910 dokumen",
    subtitle: "Aturan pelaksana UU",
    searchQuery: "Peraturan Pemerintah",
  },
  {
    code: "perpres",
    title: "Peraturan Presiden (Perpres)",
    count: "2.615 dokumen",
    subtitle: "Kebijakan eksekutif",
    searchQuery: "Peraturan Presiden",
  },
  {
    code: "perppu",
    title: "Perppu",
    count: "218 dokumen",
    subtitle: "Kegentingan memaksa",
    searchQuery: "Perppu",
  },
  {
    code: "permen",
    title: "Peraturan Menteri / Lembaga",
    count: "14.320 dokumen",
    subtitle: "Teknis sektoral",
    searchQuery: "Peraturan Menteri",
  },
  {
    code: "perda",
    title: "Peraturan Daerah (Perda)",
    count: "8.450 dokumen",
    subtitle: "Provinsi & Kab/Kota",
    searchQuery: "Peraturan Daerah",
  },
];
