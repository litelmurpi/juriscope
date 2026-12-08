export type RegulationKindCode =
  | "uu"
  | "pp"
  | "perpres"
  | "perppu"
  | "permen"
  | "perda";

export type RegulationChangeStatus = "Diubah" | "Baru" | "Berlaku" | "Rancangan";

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
