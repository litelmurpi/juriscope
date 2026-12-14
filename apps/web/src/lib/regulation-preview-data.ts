import type { RegulationChangeStatus, RegulationKindCode } from "./regulation-catalog";

export interface PreviewTreeArticle {
  id: string;
  label: string;
  added?: number;
  removed?: number;
  badge?: "M" | "A" | "D";
}

export interface PreviewTreeChapter {
  id: string;
  title: string;
  articles: PreviewTreeArticle[];
}

export interface PreviewDiffSegment {
  text: string;
  highlight?: "del" | "add";
}

export interface PreviewDiffLine {
  type: "context" | "del" | "add";
  oldLine?: number;
  newLine?: number;
  segments: PreviewDiffSegment[];
}

export interface PreviewDiffHunk {
  id: string;
  articleId: string;
  chapterHeading?: string;
  header: string;
  lines: PreviewDiffLine[];
}

export interface PreviewRelationItem {
  kind: string;
  code: string;
  description: string;
  href?: string;
}

export interface PreviewHistoryItem {
  code: string;
  date: string;
  status: string;
  summary: string;
}

export interface OriginalSheetVersion {
  fileName: string;
  stateHeader: string;
  formalTitle: string;
  formalAbout: string;
  footerLeft: string;
  footerPage: string;
}

export interface RegulationPreviewDoc {
  docKey: string;
  catalogId: string;
  slugs: Record<string, string>;
  kindCode: RegulationKindCode;
  kindLabel: string;
  shortCode: string;
  kicker: string;
  title: string;
  status: RegulationChangeStatus;
  headerMeta: {
    numberYear: string;
    dateInfo: string;
    changeRelation: string;
  };
  totalArticlesCount: number;
  summary: string;
  perspectives: {
    warga: string;
    umkm: string;
    pekerja: string;
    mahasiswa: string;
  };
  workingTree: {
    addedTotal: number;
    removedTotal: number;
    subtitle: string;
    chapters: PreviewTreeChapter[];
  };
  documentSheet: {
    fileName: string;
    pageLabel: string;
    stateHeader: string;
    formalTitle: string;
    formalAbout: string;
    footerLeft: string;
    footerPage: string;
    oldVersion: OriginalSheetVersion;
    newVersion: OriginalSheetVersion;
    hunks: PreviewDiffHunk[];
  };
  identity: {
    jenis: string;
    nomorTahun: string;
    diundangkan: string;
    instansi: string;
    sumberResmi: string;
    jdihUrl: string;
  };
  relations: PreviewRelationItem[];
  history: PreviewHistoryItem[];
}

export const REGULATION_PREVIEW_DOCS: RegulationPreviewDoc[] = [
  {
    docKey: "pdp",
    catalogId: "pp-20-2025-pdp",
    slugs: {
      "pdp-12": "pasal-12",
      "pdp-12a": "pasal-12a",
    },
    kindCode: "pp",
    kindLabel: "Peraturan Pemerintah",
    shortCode: "PP 18/2025",
    kicker: "PERATURAN PEMERINTAH REPUBLIK INDONESIA",
    title: "Perlindungan Data Pribadi bagi Penyelenggara Layanan Digital",
    status: "Diubah",
    headerMeta: {
      numberYear: "Nomor 18 Tahun 2025",
      dateInfo: "Ditetapkan 4 Maret 2025",
      changeRelation: "Diubah oleh PP 20/2025",
    },
    totalArticlesCount: 87,
    summary:
      "Perubahan melalui PP 20/2025 memperpanjang batas waktu pelaporan insiden kebocoran data dari 3 hari menjadi 14 hari kalender melalui kanal elektronik, serta menyisipkan kewajiban audit keamanan tahunan bagi penyelenggara berskala besar.",
    perspectives: {
      warga:
        "Pengguna layanan digital perlu memperhatikan bahwa pemberitahuan kebocoran data kini memiliki tenggat maksimal 14 hari kalender sejak insiden diketahui.",
      umkm:
        "Usaha rintisan dan UMKM digital di bawah ambang 100.000 pengguna tidak dibebani kewajiban audit independen tahunan Pasal 12A.",
      pekerja:
        "Tim keamanan informasi wajib menyiapkan prosedur pelaporan insiden elektronik dan publikasi ringkasan audit tahunan di laman resmi.",
      mahasiswa:
        "Cermati pergeseran frasa pemberitahuan tertulis 3 hari menjadi pemberitahuan elektronik 14 hari kalender dalam kaitannya dengan Pasal 46 UU PDP.",
    },
    workingTree: {
      addedTotal: 5,
      removedTotal: 3,
      subtitle: "PP 18/2025 → PP 20/2025 (6 diubah)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Ketentuan Umum",
          articles: [
            { id: "pasal-5", label: "Pasal 5 · Definisi", added: 1, removed: 1, badge: "M" },
          ],
        },
        {
          id: "bab-2",
          title: "BAB II · Kewajiban Penyelenggara",
          articles: [
            { id: "pasal-11", label: "Pasal 11 · Keamanan Sistem" },
            { id: "pasal-12", label: "Pasal 12 · Pelaporan Insiden", added: 1, removed: 1, badge: "M" },
            { id: "pasal-12a", label: "Pasal 12A · Audit Tahunan", added: 2, badge: "A" },
            { id: "pasal-13", label: "Pasal 13 · Pemberitahuan" },
          ],
        },
        {
          id: "bab-3",
          title: "BAB III · Hak Subjek Data",
          articles: [
            { id: "pasal-19", label: "Pasal 19 · Penghapusan Data", removed: 2, badge: "D" },
          ],
        },
        {
          id: "bab-4",
          title: "BAB IV · Sanksi Administratif",
          articles: [
            { id: "pasal-34", label: "Pasal 34 · Denda Administratif", added: 2, removed: 1, badge: "M" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "PP_18_2025_Konsolidasi.pdf",
      pageLabel: "Hal. 4 / 28",
      stateHeader: "PRESIDEN REPUBLIK INDONESIA",
      formalTitle: "PERATURAN PEMERINTAH NOMOR 18 TAHUN 2025",
      formalAbout: "TENTANG PERLINDUNGAN DATA PRIBADI BAGI PENYELENGGARA LAYANAN DIGITAL",
      footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 45",
      footerPage: "- 4 -",
      oldVersion: {
        fileName: "PP_18_2025_Asli.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN PEMERINTAH NOMOR 18 TAHUN 2025",
        formalAbout: "TENTANG PERLINDUNGAN DATA PRIBADI BAGI PENYELENGGARA LAYANAN DIGITAL",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 45",
        footerPage: "- 4 -",
      },
      newVersion: {
        fileName: "PP_20_2025_Perubahan.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN PEMERINTAH NOMOR 20 TAHUN 2025",
        formalAbout:
          "TENTANG PERUBAHAN ATAS PERATURAN PEMERINTAH NOMOR 18 TAHUN 2025 TENTANG PERLINDUNGAN DATA PRIBADI BAGI PENYELENGGARA LAYANAN DIGITAL",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 68",
        footerPage: "- 4 -",
      },
      hunks: [
        {
          id: "hunk-pdp-12",
          articleId: "pasal-12",
          chapterHeading: "BAB II — KEWAJIBAN PENYELENGGARA LAYANAN DIGITAL",
          header: "@@ -41,5 +41,6 @@ Pasal 11 - Pasal 12 (Diubah oleh PP 20/2025)",
          lines: [
            {
              type: "context",
              oldLine: 41,
              newLine: 41,
              segments: [
                {
                  text: "Pasal 11 — (1) Setiap penyelenggara layanan digital wajib menerapkan enkripsi dan pengendalian akses berlapis terhadap data pribadi.",
                },
              ],
            },
            {
              type: "context",
              oldLine: 42,
              newLine: 42,
              segments: [
                {
                  text: "Pasal 12 — (1) Dalam hal terjadi kegagalan perlindungan data pribadi, penyelenggara wajib menyampaikan pemberitahuan kepada subjek data dan kementerian.",
                },
              ],
            },
            {
              type: "del",
              oldLine: 43,
              segments: [
                { text: "(2) Pemberitahuan tertulis wajib disampaikan paling lambat " },
                { text: "3 (tiga) hari", highlight: "del" },
                { text: " sejak kegagalan perlindungan data pribadi diketahui." },
              ],
            },
            {
              type: "add",
              newLine: 43,
              segments: [
                { text: "(2) Pemberitahuan elektronik wajib disampaikan paling lambat " },
                { text: "14 (empat belas) hari kalender", highlight: "add" },
                { text: " sejak kegagalan perlindungan data pribadi diketahui." },
              ],
            },
            {
              type: "context",
              oldLine: 44,
              newLine: 44,
              segments: [
                {
                  text: "(3) Pemberitahuan sebagaimana dimaksud pada ayat (2) memuat jenis data yang terdampak serta langkah penanganan insiden.",
                },
              ],
            },
          ],
        },
        {
          id: "hunk-pdp-12a",
          articleId: "pasal-12a",
          header: "@@ -45,0 +45,2 @@ Pasal 12A (Disisipkan oleh PP 20/2025 · Pasal Baru)",
          lines: [
            {
              type: "add",
              newLine: 45,
              segments: [
                {
                  text: "Pasal 12A — (1) Penyelenggara layanan digital yang mengelola lebih dari 100.000 (seratus ribu) pengguna wajib melaksanakan audit keamanan independen paling sedikit 1 (satu) kali dalam 12 (dua belas) bulan.",
                },
              ],
            },
            {
              type: "add",
              newLine: 46,
              segments: [
                {
                  text: "(2) Ringkasan hasil audit sebagaimana dimaksud pada ayat (1) wajib dipublikasikan secara terbuka pada laman resmi penyelenggara.",
                },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Peraturan Pemerintah (PP)",
      nomorTahun: "Nomor 18 Tahun 2025",
      diundangkan: "10 Maret 2025",
      instansi: "Kementerian Komunikasi & Digital",
      sumberResmi: "LNRI Tahun 2025 Nomor 45",
      jdihUrl: "https://peraturan.bpk.go.id",
    },
    relations: [
      {
        kind: "DIUBAH OLEH",
        code: "PP 20/2025",
        description: "Perubahan batas waktu pelaporan insiden dan audit keamanan tahunan",
      },
      {
        kind: "MELAKSANAKAN",
        code: "UU 27/2022",
        description: "Undang-Undang Pelindungan Data Pribadi",
      },
    ],
    history: [
      {
        code: "PP 20/2025",
        date: "2 Mei 2025",
        status: "Perubahan Pertama (Berlaku)",
        summary:
          "Mengubah Pasal 5, Pasal 12, Pasal 34, mencabut Pasal 19 ayat (3)-(4), serta menyisipkan Pasal 12A.",
      },
      {
        code: "PP 18/2025",
        date: "4 Maret 2025",
        status: "Naskah Awal",
        summary: "Penetapan aturan pelaksana perlindungan data pribadi bagi penyelenggara layanan digital.",
      },
    ],
  },
  {
    docKey: "umkm",
    catalogId: "perda-7-2025-umkm",
    slugs: {
      "umkm-4": "pasal-4",
      "umkm-7": "pasal-7",
    },
    kindCode: "perda",
    kindLabel: "Peraturan Daerah",
    shortCode: "Perda 7 Tahun 2025",
    kicker: "RANCANGAN PERATURAN DAERAH",
    title: "Penataan Usaha Mikro, Kecil, dan Perubahan Tarif Retribusi Kios Daerah",
    status: "Rancangan",
    headerMeta: {
      numberYear: "Nomor 7 Tahun 2025",
      dateInfo: "Draf Uji Publik 28 Mei 2025",
      changeRelation: "Mengubah Perda 3/2020",
    },
    totalArticlesCount: 34,
    summary:
      "Draf revisi Perda mengubah ketentuan penyediaan tempat usaha bagi pedagang kecil dari kewajiban pemerintah daerah (`wajib`) menjadi bersifat opsional (`dapat`), sekaligus menaikkan tarif retribusi kios dari Rp25.000 menjadi Rp40.000 per bulan.",
    perspectives: {
      warga:
        "Warga dapat mencermati potensi berkurangnya jaminan ruang usaha terpadu bagi pedagang kecil di fasilitas publik daerah.",
      umkm:
        "Pedagang mikro perlu mengantisipasi kenaikan biaya retribusi kios sebesar Rp15.000 per bulan serta ketidakpastian alokasi lapak resmi.",
      pekerja:
        "Pekerja kios dan penjaga gerai perlu memeriksa apakah lokasi tempat kerjanya termasuk dalam zona penataan ulang daerah.",
      mahasiswa:
        "Perubahan modalitas normatif `wajib` menjadi `dapat` pada Pasal 4 adalah contoh klasik pelemahan norma kewajiban pelayanan publik.",
    },
    workingTree: {
      addedTotal: 3,
      removedTotal: 2,
      subtitle: "Perda 3/2020 → Draf Perda 7/2025 (2 diubah)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Ketentuan Umum",
          articles: [{ id: "pasal-1", label: "Pasal 1 · Pengertian Usaha Mikro" }],
        },
        {
          id: "bab-2",
          title: "BAB II · Fasilitasi Tempat Usaha",
          articles: [
            { id: "pasal-3", label: "Pasal 3 · Lokasi Binaan" },
            { id: "pasal-4", label: "Pasal 4 · Penyediaan Kios", added: 1, removed: 1, badge: "M" },
          ],
        },
        {
          id: "bab-3",
          title: "BAB III · Retribusi Daerah",
          articles: [
            { id: "pasal-7", label: "Pasal 7 · Tarif Kios Bulanan", added: 1, removed: 1, badge: "M" },
            { id: "pasal-7a", label: "Pasal 7A · Pembayaran Non-Tunai", added: 1, badge: "A" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "Draf_Perda_7_2025_UMKM.pdf",
      pageLabel: "Hal. 3 / 14",
      stateHeader: "PEMERINTAH DAERAH",
      formalTitle: "RANCANGAN PERATURAN DAERAH NOMOR 7 TAHUN 2025",
      formalAbout: "TENTANG PENATAAN USAHA MIKRO, KECIL, DAN RETRIBUSI KIOS DAERAH",
      footerLeft: "Lembaran Daerah Tahun 2025 — Naskah Uji Publik",
      footerPage: "- 3 -",
      oldVersion: {
        fileName: "Perda_3_2020_UMKM.pdf",
        stateHeader: "PEMERINTAH DAERAH",
        formalTitle: "PERATURAN DAERAH NOMOR 3 TAHUN 2020",
        formalAbout: "TENTANG PEMBERDAYAAN DAN PENATAAN USAHA MIKRO, KECIL, DAN RETRIBUSI KIOS",
        footerLeft: "Lembaran Daerah Tahun 2020 Nomor 12",
        footerPage: "- 3 -",
      },
      newVersion: {
        fileName: "Draf_Perda_7_2025_UMKM.pdf",
        stateHeader: "PEMERINTAH DAERAH",
        formalTitle: "RANCANGAN PERATURAN DAERAH NOMOR 7 TAHUN 2025",
        formalAbout: "TENTANG PENATAAN USAHA MIKRO, KECIL, DAN RETRIBUSI KIOS DAERAH",
        footerLeft: "Lembaran Daerah Tahun 2025 — Naskah Uji Publik",
        footerPage: "- 3 -",
      },
      hunks: [
        {
          id: "hunk-umkm-4",
          articleId: "pasal-4",
          chapterHeading: "BAB II — FASILITASI DAN PENATAAN TEMPAT USAHA",
          header: "@@ -14,3 +14,3 @@ Pasal 3 - Pasal 4 (Perubahan Modalitas Kewajiban)",
          lines: [
            {
              type: "context",
              oldLine: 14,
              newLine: 14,
              segments: [
                {
                  text: "Pasal 3 — Pemerintah daerah menetapkan kawasan penataan pedagang kecil sesuai rencana tata ruang wilayah.",
                },
              ],
            },
            {
              type: "del",
              oldLine: 15,
              segments: [
                { text: "Pasal 4 — (1) Pemerintah daerah " },
                { text: "wajib", highlight: "del" },
                {
                  text: " menyediakan tempat usaha bagi pedagang kecil pada setiap kawasan pasar rakyat.",
                },
              ],
            },
            {
              type: "add",
              newLine: 15,
              segments: [
                { text: "Pasal 4 — (1) Pemerintah daerah " },
                { text: "dapat", highlight: "add" },
                {
                  text: " menyediakan tempat usaha bagi pedagang kecil pada setiap kawasan pasar rakyat sesuai kemampuan keuangan daerah.",
                },
              ],
            },
          ],
        },
        {
          id: "hunk-umkm-7",
          articleId: "pasal-7",
          chapterHeading: "BAB III — TARIF RETRIBUSI PEMAKAIAN KIOS",
          header: "@@ -26,3 +26,4 @@ Pasal 7 - Pasal 7A (Penyesuaian Tarif Bulanan)",
          lines: [
            {
              type: "del",
              oldLine: 26,
              segments: [
                { text: "Pasal 7 — Biaya penggunaan kios ditetapkan sebesar " },
                { text: "Rp25.000 (dua puluh lima ribu rupiah)", highlight: "del" },
                { text: " per bulan untuk setiap pedagang." },
              ],
            },
            {
              type: "add",
              newLine: 26,
              segments: [
                { text: "Pasal 7 — Biaya penggunaan kios ditetapkan sebesar " },
                { text: "Rp40.000 (empat puluh ribu rupiah)", highlight: "add" },
                { text: " per bulan untuk setiap pedagang." },
              ],
            },
            {
              type: "add",
              newLine: 27,
              segments: [
                {
                  text: "Pasal 7A — Pembayaran retribusi kios dilaksanakan secara elektronik melalui kanal pembayaran daerah.",
                },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Peraturan Daerah (Perda)",
      nomorTahun: "Rancangan Nomor 7 Tahun 2025",
      diundangkan: "Tahap Uji Publik (Mei 2025)",
      instansi: "Pemerintah Daerah & DPRD",
      sumberResmi: "Portal Partisipasi JDIHN",
      jdihUrl: "https://jdihn.go.id",
    },
    relations: [
      {
        kind: "MENGUBAH",
        code: "Perda 3/2020",
        description: "Peraturan Daerah tentang Pemberdayaan dan Penataan UMKM",
      },
      {
        kind: "MELAKSANAKAN",
        code: "UU 1/2022",
        description: "Hubungan Keuangan antara Pemerintah Pusat dan Pemerintahan Daerah",
      },
    ],
    history: [
      {
        code: "Draf Perda 7/2025",
        date: "28 Mei 2025",
        status: "Uji Publik",
        summary: "Revisi ketentuan penyediaan kios Pasal 4 dan penyesuaian tarif retribusi Pasal 7.",
      },
      {
        code: "Perda 3/2020",
        date: "12 Agustus 2020",
        status: "Berlaku Saat Ini",
        summary: "Menetapkan kewajiban penyediaan ruang usaha pedagang kecil dan tarif Rp25.000/bulan.",
      },
    ],
  },
  {
    docKey: "nib",
    catalogId: "uu-4-2025-umkm",
    slugs: {
      "nib-4": "pasal-4",
    },
    kindCode: "uu",
    kindLabel: "Undang-Undang",
    shortCode: "UU 4/2025",
    kicker: "UNDANG-UNDANG REPUBLIK INDONESIA",
    title: "Kemudahan Perizinan Berusaha Berbasis Risiko untuk Usaha Mikro dan Kecil",
    status: "Baru",
    headerMeta: {
      numberYear: "Nomor 4 Tahun 2025",
      dateInfo: "Ditetapkan 18 April 2025",
      changeRelation: "Melengkapi PP 7/2021",
    },
    totalArticlesCount: 52,
    summary:
      "Menyederhanakan penerbitan Nomor Induk Berusaha (NIB) satu pintu bagi pelaku usaha mikro dan kecil berisiko rendah tanpa pungutan biaya verifikasi lapangan.",
    perspectives: {
      warga:
        "Masyarakat yang baru merintis usaha rumahan dapat memperoleh legalitas usaha secara daring tanpa birokrasi berlapis.",
      umkm:
        "Pelaku usaha mikro berisiko rendah cukup menggunakan NIB sebagai identitas sekaligus izin operasional tunggal bebas biaya.",
      pekerja:
        "Kepastian izin usaha mikro membuka akses pendaftaran program jaminan sosial ketenagakerjaan bagi pekerja usaha kecil.",
      mahasiswa:
        "Bandingkan rezim perizinan berbasis risiko ini dengan penyederhanaan standar usaha pada klaster kemudahan berusaha sebelumnya.",
    },
    workingTree: {
      addedTotal: 4,
      removedTotal: 1,
      subtitle: "Standar Lama → UU 4/2025 (Perizinan Satu Pintu)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Klasifikasi Risiko UMK",
          articles: [{ id: "pasal-2", label: "Pasal 2 · Kriteria Risiko Rendah" }],
        },
        {
          id: "bab-2",
          title: "BAB II · Penerbitan NIB Satu Pintu",
          articles: [
            { id: "pasal-4", label: "Pasal 4 · Bebas Biaya Verifikasi", added: 2, removed: 1, badge: "M" },
            { id: "pasal-5", label: "Pasal 5 · Pernyataan Mandiri Halal & K3L", added: 2, badge: "A" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "UU_4_2025_Perizinan_UMK.pdf",
      pageLabel: "Hal. 2 / 19",
      stateHeader: "PRESIDEN REPUBLIK INDONESIA",
      formalTitle: "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 4 TAHUN 2025",
      formalAbout: "TENTANG KEMUDAHAN PERIZINAN BERUSAHA BERBASIS RISIKO UNTUK USAHA MIKRO DAN KECIL",
      footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 38",
      footerPage: "- 2 -",
      oldVersion: {
        fileName: "PP_7_2021_Perizinan_UMKM.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN PEMERINTAH NOMOR 7 TAHUN 2021",
        formalAbout: "TENTANG KEMUDAHAN, PELINDUNGAN, DAN PEMBERDAYAAN KOPERASI DAN USAHA MIKRO, KECIL, DAN MENENGAH",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2021 Nomor 17",
        footerPage: "- 2 -",
      },
      newVersion: {
        fileName: "UU_4_2025_Perizinan_UMK.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 4 TAHUN 2025",
        formalAbout: "TENTANG KEMUDAHAN PERIZINAN BERUSAHA BERBASIS RISIKO UNTUK USAHA MIKRO DAN KECIL",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 38",
        footerPage: "- 2 -",
      },
      hunks: [
        {
          id: "hunk-nib-4",
          articleId: "pasal-4",
          chapterHeading: "BAB II — PENERBITAN NOMOR INDUK BERUSAHA SATU PINTU",
          header: "@@ -10,3 +10,4 @@ Pasal 4 - Pasal 5 (Penyederhanaan Verifikasi Lapangan)",
          lines: [
            {
              type: "context",
              oldLine: 9,
              newLine: 9,
              segments: [
                {
                  text: "Pasal 2 — Usaha mikro dengan tingkat bahaya keselamatan rendah diklasifikasikan sebagai kegiatan berusaha berisiko rendah.",
                },
              ],
            },
            {
              type: "del",
              oldLine: 10,
              segments: [
                { text: "Pasal 4 — (1) Penerbitan izin operasional usaha mikro berisiko rendah memerlukan " },
                { text: "pemeriksaan lapangan terlebih dahulu dan biaya administrasi daerah", highlight: "del" },
                { text: "." },
              ],
            },
            {
              type: "add",
              newLine: 10,
              segments: [
                {
                  text: "Pasal 4 — (1) Penerbitan Nomor Induk Berusaha bagi usaha mikro berisiko rendah berlaku otomatis melalui sistem satu pintu ",
                },
                { text: "tanpa biaya verifikasi lapangan", highlight: "add" },
                { text: "." },
              ],
            },
            {
              type: "add",
              newLine: 11,
              segments: [
                {
                  text: "Pasal 5 — Pembinaan standar keselamatan dan kesehatan lingkungan dilaksanakan pasca-terbit oleh perangkat daerah secara berkala.",
                },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Undang-Undang (UU)",
      nomorTahun: "Nomor 4 Tahun 2025",
      diundangkan: "18 April 2025",
      instansi: "Sekretariat Negara RI",
      sumberResmi: "LNRI Tahun 2025 Nomor 38",
      jdihUrl: "https://peraturan.bpk.go.id",
    },
    relations: [
      {
        kind: "MELENGKAPI",
        code: "PP 7/2021",
        description: "Kemudahan, Pelindungan, dan Pemberdayaan Koperasi dan UMKM",
      },
      {
        kind: "DASAR HUKUM",
        code: "UU 20/2008",
        description: "Undang-Undang tentang Usaha Mikro, Kecil, dan Menengah",
      },
    ],
    history: [
      {
        code: "UU 4/2025",
        date: "18 April 2025",
        status: "Disahkan & Berlaku",
        summary: "Pengesahan mekanisme NIB satu pintu bebas biaya verifikasi bagi usaha mikro berisiko rendah.",
      },
    ],
  },
  {
    docKey: "kerja",
    catalogId: "permenaker-9-2025-platform",
    slugs: {
      "kerja-5": "pasal-5",
      "kerja-9": "pasal-9",
    },
    kindCode: "permen",
    kindLabel: "Peraturan Menteri",
    shortCode: "Permenaker 9/2025",
    kicker: "PERATURAN MENTERI KETENAGAKERJAAN REPUBLIK INDONESIA",
    title: "Standar Perlindungan Kerja dan Jaminan Sosial bagi Pekerja Kemitraan Platform Digital",
    status: "Berlaku",
    headerMeta: {
      numberYear: "Nomor 9 Tahun 2025",
      dateInfo: "Ditetapkan 29 Maret 2025",
      changeRelation: "Menggantikan Pedoman 2021",
    },
    totalArticlesCount: 41,
    summary:
      "Mewajibkan platform digital menyerahkan rincian potongan pendapatan secara otomatis di setiap pembayaran serta memperpanjang masa pengajuan banding penonaktifan akun mitra dari 7 hari menjadi 14 hari.",
    perspectives: {
      warga:
        "Konsumen layanan transportasi dan pengantaran daring mendapat kepastian standar jam kerja aman bagi pengemudi.",
      umkm:
        "Mitra merchant UMKM memperoleh kejelasan skema bagi hasil dan rincian biaya layanan platform.",
      pekerja:
        "Mitra pengemudi dan kurir berhak menerima rincian potongan di setiap pencairan dana dan memiliki waktu 14 hari untuk mengajukan banding.",
      mahasiswa:
        "Regulasi ini memperkuat pelindungan hubungan kemitraan digital melalui transparansi algoritmik dan hak koreksi.",
    },
    workingTree: {
      addedTotal: 3,
      removedTotal: 2,
      subtitle: "Pedoman 2021 → Permenaker 9/2025 (4 diubah)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Transparansi Pendapatan",
          articles: [
            { id: "pasal-4", label: "Pasal 4 · Komponen Tarif Dasar" },
            { id: "pasal-5", label: "Pasal 5 · Rincian Potongan", added: 1, removed: 1, badge: "M" },
          ],
        },
        {
          id: "bab-2",
          title: "BAB II · Pelindungan & Banding Mitra",
          articles: [
            { id: "pasal-8", label: "Pasal 8 · Jaminan Kecelakaan Kerja", added: 1, badge: "A" },
            { id: "pasal-9", label: "Pasal 9 · Tenggat Banding Akun", added: 1, removed: 1, badge: "M" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "Permenaker_9_2025_Pekerja_Platform.pdf",
      pageLabel: "Hal. 5 / 16",
      stateHeader: "MENTERI KETENAGAKERJAAN REPUBLIK INDONESIA",
      formalTitle: "PERATURAN MENTERI KETENAGAKERJAAN NOMOR 9 TAHUN 2025",
      formalAbout: "TENTANG STANDAR PERLINDUNGAN KERJA DAN JAMINAN SOSIAL PEKERJA KEMITRAAN PLATFORM DIGITAL",
      footerLeft: "Berita Negara Republik Indonesia Tahun 2025 Nomor 112",
      footerPage: "- 5 -",
      oldVersion: {
        fileName: "Permenaker_5_2021_Kemitraan.pdf",
        stateHeader: "MENTERI KETENAGAKERJAAN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN MENTERI KETENAGAKERJAAN NOMOR 5 TAHUN 2021",
        formalAbout: "TENTANG PEDOMAN HUBUNGAN KERJA KEMITRAAN LAYANAN BERBASIS APLIKASI",
        footerLeft: "Berita Negara Republik Indonesia Tahun 2021 Nomor 84",
        footerPage: "- 5 -",
      },
      newVersion: {
        fileName: "Permenaker_9_2025_Pekerja_Platform.pdf",
        stateHeader: "MENTERI KETENAGAKERJAAN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN MENTERI KETENAGAKERJAAN NOMOR 9 TAHUN 2025",
        formalAbout: "TENTANG STANDAR PERLINDUNGAN KERJA DAN JAMINAN SOSIAL PEKERJA KEMITRAAN PLATFORM DIGITAL",
        footerLeft: "Berita Negara Republik Indonesia Tahun 2025 Nomor 112",
        footerPage: "- 5 -",
      },
      hunks: [
        {
          id: "hunk-kerja-5",
          articleId: "pasal-5",
          chapterHeading: "BAB I — TRANSPARANSI PERHITUNGAN PENDAPATAN MITRA",
          header: "@@ -18,3 +18,3 @@ Pasal 4 - Pasal 5 (Transparansi Rincian Potongan)",
          lines: [
            {
              type: "context",
              oldLine: 18,
              newLine: 18,
              segments: [
                {
                  text: "Pasal 4 — Penyelenggara platform wajib menginformasikan formula tarif dasar dan biaya layanan secara jelas di aplikasi mitra.",
                },
              ],
            },
            {
              type: "del",
              oldLine: 19,
              segments: [
                { text: "Pasal 5 — Platform menyampaikan rincian potongan pendapatan " },
                { text: "atas permintaan pekerja", highlight: "del" },
                { text: "." },
              ],
            },
            {
              type: "add",
              newLine: 19,
              segments: [
                { text: "Pasal 5 — Platform wajib menyampaikan rincian potongan pendapatan secara otomatis " },
                { text: "pada setiap pembayaran", highlight: "add" },
                { text: "." },
              ],
            },
          ],
        },
        {
          id: "hunk-kerja-9",
          articleId: "pasal-9",
          chapterHeading: "BAB II — MEKANISME KEBERATAN DAN BANDING PENONAKTIFAN AKUN",
          header: "@@ -31,2 +31,2 @@ Pasal 9 (Perpanjangan Batas Waktu Banding)",
          lines: [
            {
              type: "del",
              oldLine: 31,
              segments: [
                {
                  text: "Pasal 9 — Pekerja kemitraan dapat mengajukan banding penonaktifan akun dalam waktu paling lambat ",
                },
                { text: "7 (tujuh) hari", highlight: "del" },
                { text: " sejak pemberitahuan diterima." },
              ],
            },
            {
              type: "add",
              newLine: 31,
              segments: [
                {
                  text: "Pasal 9 — Pekerja kemitraan dapat mengajukan banding penonaktifan akun dalam waktu paling lambat ",
                },
                { text: "14 (empat belas) hari", highlight: "add" },
                { text: " sejak pemberitahuan diterima." },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Peraturan Menteri",
      nomorTahun: "Nomor 9 Tahun 2025",
      diundangkan: "29 Maret 2025",
      instansi: "Kementerian Ketenagakerjaan RI",
      sumberResmi: "BNRI Tahun 2025 Nomor 112",
      jdihUrl: "https://jdih.kemnaker.go.id",
    },
    relations: [
      {
        kind: "MELAKSANAKAN",
        code: "UU 13/2003",
        description: "Undang-Undang Ketenagakerjaan beserta perubahannya",
      },
      {
        kind: "TERKAIT",
        code: "PP 44/2015",
        description: "Penyelenggaraan Program Jaminan Kecelakaan Kerja dan Jaminan Kematian",
      },
    ],
    history: [
      {
        code: "Permenaker 9/2025",
        date: "29 Maret 2025",
        status: "Berlaku",
        summary:
          "Mewajibkan rincian potongan otomatis Pasal 5 dan memperpanjang waktu banding Pasal 9 menjadi 14 hari.",
      },
    ],
  },
  {
    docKey: "pajak",
    catalogId: "perpres-12-2025-pajak",
    slugs: {
      "pajak-8": "pasal-8",
    },
    kindCode: "perpres",
    kindLabel: "Peraturan Presiden",
    shortCode: "Perpres 12/2025",
    kicker: "PERATURAN PRESIDEN REPUBLIK INDONESIA",
    title: "Tata Kelola Pemungutan Pajak Transaksi Digital dan Layanan Kesehatan Daring",
    status: "Berlaku",
    headerMeta: {
      numberYear: "Nomor 12 Tahun 2025",
      dateInfo: "Ditetapkan 14 Februari 2025",
      changeRelation: "Mengubah Perpres 68/2021",
    },
    totalArticlesCount: 29,
    summary:
      "Menetapkan ambang batas pelaporan transaksi bagi pelaku perdagangan melalui sistem elektronik (PMSE) sekaligus mengecualikan pungutan pajak tambahan pada layanan konsultasi telemedisin dasar.",
    perspectives: {
      warga:
        "Pasien pengguna layanan konsultasi telemedisin dasar tidak dikenai tambahan pungutan biaya administrasi perpajakan digital.",
      umkm:
        "Pelaku toko daring skala mikro di bawah ambang omzet tahunan dikecualikan dari penunjukan pemungut otomatis.",
      pekerja:
        "Tenaga medis dan penyedia layanan kesehatan daring memperoleh kepastian klasifikasi layanan bebas pungutan dasar.",
      mahasiswa:
        "Menarik dikaji sebagai instrumen insentif fiskal selektif pada sektor kesehatan masyarakat digital.",
    },
    workingTree: {
      addedTotal: 2,
      removedTotal: 1,
      subtitle: "Perpres 68/2021 → Perpres 12/2025 (2 diubah)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Ambang Batas PMSE",
          articles: [{ id: "pasal-6", label: "Pasal 6 · Kriteria Pemungut" }],
        },
        {
          id: "bab-2",
          title: "BAB II · Pengecualian Layanan Dasar",
          articles: [
            { id: "pasal-8", label: "Pasal 8 · Layanan Telemedisin Dasar", added: 2, removed: 1, badge: "M" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "Perpres_12_2025_Pajak_Digital.pdf",
      pageLabel: "Hal. 3 / 11",
      stateHeader: "PRESIDEN REPUBLIK INDONESIA",
      formalTitle: "PERATURAN PRESIDEN REPUBLIK INDONESIA NOMOR 12 TAHUN 2025",
      formalAbout: "TENTANG TATA KELOLA PEMUNGUTAN PAJAK TRANSAKSI DIGITAL DAN LAYANAN KESEHATAN DARING",
      footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 21",
      footerPage: "- 3 -",
      oldVersion: {
        fileName: "Perpres_68_2021_PMSE.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN PRESIDEN REPUBLIK INDONESIA NOMOR 68 TAHUN 2021",
        formalAbout: "TENTANG PEMUNGUTAN PAJAK TRANSAKSI PERDAGANGAN MELALUI SISTEM ELEKTRONIK",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2021 Nomor 164",
        footerPage: "- 3 -",
      },
      newVersion: {
        fileName: "Perpres_12_2025_Pajak_Digital.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "PERATURAN PRESIDEN REPUBLIK INDONESIA NOMOR 12 TAHUN 2025",
        formalAbout: "TENTANG TATA KELOLA PEMUNGUTAN PAJAK TRANSAKSI DIGITAL DAN LAYANAN KESEHATAN DARING",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2025 Nomor 21",
        footerPage: "- 3 -",
      },
      hunks: [
        {
          id: "hunk-pajak-8",
          articleId: "pasal-8",
          chapterHeading: "BAB II — PENGECUALIAN LAYANAN KESEHATAN DASAR DARING",
          header: "@@ -22,2 +22,3 @@ Pasal 8 (Pengecualian Telemedisin Dasar)",
          lines: [
            {
              type: "context",
              oldLine: 21,
              newLine: 21,
              segments: [
                {
                  text: "Pasal 6 — Pelaku usaha perdagangan melalui sistem elektronik yang melampaui ambang nilai transaksi tahunan ditunjuk sebagai pemungut.",
                },
              ],
            },
            {
              type: "del",
              oldLine: 22,
              segments: [
                { text: "Pasal 8 — Seluruh transaksi jasa layanan konsultasi daring melalui platform elektronik " },
                { text: "dikenakan pemungutan tarif standar tanpa pengecualian sektor", highlight: "del" },
                { text: "." },
              ],
            },
            {
              type: "add",
              newLine: 22,
              segments: [
                { text: "Pasal 8 — (1) Jasa konsultasi medis tingkat pertama dan telemedisin dasar " },
                { text: "dikecualikan dari pemungutan tambahan transaksi elektronik", highlight: "add" },
                { text: "." },
              ],
            },
            {
              type: "add",
              newLine: 23,
              segments: [
                {
                  text: "(2) Daftar fasilitas penyelenggara telemedisin dasar diverifikasi bersama Kementerian Kesehatan.",
                },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Peraturan Presiden (Perpres)",
      nomorTahun: "Nomor 12 Tahun 2025",
      diundangkan: "14 Februari 2025",
      instansi: "Kementerian Keuangan RI",
      sumberResmi: "LNRI Tahun 2025 Nomor 21",
      jdihUrl: "https://peraturan.bpk.go.id",
    },
    relations: [
      {
        kind: "MELAKSANAKAN",
        code: "UU 7/2021",
        description: "Undang-Undang Harmonisasi Peraturan Perpajakan",
      },
      {
        kind: "TERKAIT",
        code: "UU 17/2023",
        description: "Undang-Undang Kesehatan (Penyelenggaraan Telemedisin)",
      },
    ],
    history: [
      {
        code: "Perpres 12/2025",
        date: "14 Februari 2025",
        status: "Berlaku",
        summary: "Penetapan ambang batas pelaporan PMSE dan pengecualian layanan telemedisin dasar.",
      },
    ],
  },
  {
    docKey: "ite",
    catalogId: "uu-ite-2024-pengguna",
    slugs: {
      "ite-3": "pasal-3",
      "ite-6": "pasal-6",
    },
    kindCode: "uu",
    kindLabel: "Undang-Undang",
    shortCode: "UU 1/2024",
    kicker: "UNDANG-UNDANG REPUBLIK INDONESIA",
    title: "Revisi Undang-Undang Informasi dan Transaksi Elektronik tentang Hak Pengguna Digital",
    status: "Diubah",
    headerMeta: {
      numberYear: "Nomor 1 Tahun 2024",
      dateInfo: "Ditetapkan 2 Januari 2024",
      changeRelation: "Mengubah UU 11/2008 & UU 19/2016",
    },
    totalArticlesCount: 54,
    summary:
      "Memperkuat pelindungan pengguna layanan digital dengan mengubah pemberitahuan alasan pembatasan akun dari opsional (`dapat`) menjadi kewajiban (`wajib`), serta memangkas tenggat jawaban pengaduan dari 14 hari kerja menjadi 7 hari kerja.",
    perspectives: {
      warga:
        "Pengguna yang akunnya dibatasi secara sepihak kini berhak penuh memperoleh penjelasan tertulis mengenai alasan pembatasan.",
      umkm:
        "Pelaku usaha yang bergantung pada akun toko daring mendapat kepastian penyelesaian sanggahan lebih cepat dalam 7 hari kerja.",
      pekerja:
        "Kreator dan pekerja digital dapat menuntut klarifikasi resmi apabila akses akun kerjanya ditangguhkan oleh penyelenggara sistem.",
      mahasiswa:
        "Perubahan modalitas `dapat` menjadi `wajib` pada Pasal 3 menegaskan akuntabilitas penyelenggara sistem elektronik terhadap hak pengguna.",
    },
    workingTree: {
      addedTotal: 2,
      removedTotal: 2,
      subtitle: "UU 19/2016 → UU 1/2024 (2 pasal pratinjau)",
      chapters: [
        {
          id: "bab-1",
          title: "BAB I · Akuntabilitas Sistem Elektronik",
          articles: [
            { id: "pasal-3", label: "Pasal 3 · Alasan Pembatasan Akun", added: 1, removed: 1, badge: "M" },
            { id: "pasal-4", label: "Pasal 4 · Keamanan Penyelenggaraan" },
          ],
        },
        {
          id: "bab-2",
          title: "BAB II · Penyelesaian Pengaduan",
          articles: [
            { id: "pasal-6", label: "Pasal 6 · Tenggat Jawaban Pengaduan", added: 1, removed: 1, badge: "M" },
          ],
        },
      ],
    },
    documentSheet: {
      fileName: "UU_1_2024_ITE_Konsolidasi.pdf",
      pageLabel: "Hal. 6 / 24",
      stateHeader: "PRESIDEN REPUBLIK INDONESIA",
      formalTitle: "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 1 TAHUN 2024",
      formalAbout:
        "TENTANG PERUBAHAN KEDUA ATAS UNDANG-UNDANG NOMOR 11 TAHUN 2008 TENTANG INFORMASI DAN TRANSAKSI ELEKTRONIK",
      footerLeft: "Lembaran Negara Republik Indonesia Tahun 2024 Nomor 1",
      footerPage: "- 6 -",
      oldVersion: {
        fileName: "UU_19_2016_ITE.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 19 TAHUN 2016",
        formalAbout:
          "TENTANG PERUBAHAN ATAS UNDANG-UNDANG NOMOR 11 TAHUN 2008 TENTANG INFORMASI DAN TRANSAKSI ELEKTRONIK",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2016 Nomor 251",
        footerPage: "- 6 -",
      },
      newVersion: {
        fileName: "UU_1_2024_ITE.pdf",
        stateHeader: "PRESIDEN REPUBLIK INDONESIA",
        formalTitle: "UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 1 TAHUN 2024",
        formalAbout:
          "TENTANG PERUBAHAN KEDUA ATAS UNDANG-UNDANG NOMOR 11 TAHUN 2008 TENTANG INFORMASI DAN TRANSAKSI ELEKTRONIK",
        footerLeft: "Lembaran Negara Republik Indonesia Tahun 2024 Nomor 1",
        footerPage: "- 6 -",
      },
      hunks: [
        {
          id: "hunk-ite-3",
          articleId: "pasal-3",
          chapterHeading: "BAB I — HAK PENGGUNA DAN AKUNTABILITAS PENYELENGGARA",
          header: "@@ -12,3 +12,3 @@ Pasal 3 - Pasal 4 (Kewajiban Pemberitahuan Pembatasan Akun)",
          lines: [
            {
              type: "del",
              oldLine: 12,
              segments: [
                { text: "Pasal 3 — Penyelenggara sistem elektronik " },
                { text: "dapat", highlight: "del" },
                { text: " memberitahukan alasan pembatasan akun kepada pengguna." },
              ],
            },
            {
              type: "add",
              newLine: 12,
              segments: [
                { text: "Pasal 3 — Penyelenggara sistem elektronik " },
                { text: "wajib", highlight: "add" },
                { text: " memberitahukan alasan pembatasan akun secara jelas kepada pengguna." },
              ],
            },
            {
              type: "context",
              oldLine: 13,
              newLine: 13,
              segments: [
                {
                  text: "Pasal 4 — Penyelenggara menyediakan kanal pengajuan keberatan yang dapat diakses pengguna tanpa dipungut biaya.",
                },
              ],
            },
          ],
        },
        {
          id: "hunk-ite-6",
          articleId: "pasal-6",
          chapterHeading: "BAB II — TENGGAT PENANGANAN PENGADUAN PENGGUNA",
          header: "@@ -24,2 +24,2 @@ Pasal 6 (Percepatan Tenggat Jawaban Pengaduan)",
          lines: [
            {
              type: "del",
              oldLine: 24,
              segments: [
                { text: "Pasal 6 — Pengaduan pengguna dijawab oleh penyelenggara paling lambat dalam " },
                { text: "14 (empat belas) hari kerja", highlight: "del" },
                { text: " sejak pengaduan diterima." },
              ],
            },
            {
              type: "add",
              newLine: 24,
              segments: [
                {
                  text: "Pasal 6 — Pengaduan pengguna wajib dijawab oleh penyelenggara paling lambat dalam ",
                },
                { text: "7 (tujuh) hari kerja", highlight: "add" },
                { text: " sejak pengaduan diterima." },
              ],
            },
          ],
        },
      ],
    },
    identity: {
      jenis: "Undang-Undang (UU)",
      nomorTahun: "Nomor 1 Tahun 2024",
      diundangkan: "2 Januari 2024",
      instansi: "DPR RI & Pemerintah RI",
      sumberResmi: "LNRI Tahun 2024 Nomor 1",
      jdihUrl: "https://peraturan.bpk.go.id/Details/274494/uu-no-1-tahun-2024",
    },
    relations: [
      {
        kind: "MENGUBAH",
        code: "UU 11/2008",
        description: "Undang-Undang Informasi dan Transaksi Elektronik",
      },
      {
        kind: "MENGUBAH",
        code: "UU 19/2016",
        description: "Perubahan Pertama atas UU Informasi dan Transaksi Elektronik",
      },
    ],
    history: [
      {
        code: "UU 1/2024",
        date: "2 Januari 2024",
        status: "Perubahan Kedua (Berlaku)",
        summary:
          "Mempertegas kewajiban pemberitahuan alasan pembatasan akun dan memangkas tenggat jawaban pengaduan menjadi 7 hari kerja.",
      },
      {
        code: "UU 19/2016",
        date: "25 November 2016",
        status: "Perubahan Pertama",
        summary: "Penyesuaian ketentuan hak untuk dilupakan dan penafsiran pasal penghinaan elektronik.",
      },
    ],
  },
];

export function getAllPreviewSlugs(): string[] {
  return REGULATION_PREVIEW_DOCS.flatMap((doc) => Object.keys(doc.slugs));
}

export function findPreviewBySlug(slug: string): {
  doc: RegulationPreviewDoc;
  initialArticleId: string;
} | null {
  for (const doc of REGULATION_PREVIEW_DOCS) {
    const articleId = doc.slugs[slug];
    if (articleId) {
      return { doc, initialArticleId: articleId };
    }
  }
  return null;
}

const PASAL_LINE_RE = /^Pasal\s+(\d+[A-Za-z]*)\b/i;

export function parseArticleIdFromText(text: string): string | null {
  const match = PASAL_LINE_RE.exec(text.trim());
  if (!match?.[1]) return null;
  return `pasal-${match[1].toLowerCase()}`;
}

/** Groups diff lines per article for one side ("old" drops additions, "new" drops deletions). */
export function buildArticleLinesBySide(
  hunks: PreviewDiffHunk[],
  side: "old" | "new",
): Map<string, { lines: string[]; chapterHeading?: string }> {
  const map = new Map<string, { lines: string[]; chapterHeading?: string }>();

  for (const hunk of hunks) {
    let currentArticleId = hunk.articleId;
    for (const line of hunk.lines) {
      const plainText = line.segments.map((seg) => seg.text).join("");
      const detectedId = parseArticleIdFromText(plainText);
      if (detectedId) {
        currentArticleId = detectedId;
      }
      if (side === "old" ? line.type === "add" : line.type === "del") {
        continue;
      }
      const existing = map.get(currentArticleId);
      if (existing) {
        existing.lines.push(plainText);
      } else {
        map.set(currentArticleId, {
          lines: [plainText],
          chapterHeading: hunk.chapterHeading,
        });
      }
    }
  }

  return map;
}

/** "pasal-7a" -> "7A". */
export function previewArticleNumber(articleId: string): string {
  return articleId.replace(/^pasal-/i, "").toUpperCase();
}

/**
 * Resolves a preview article for discussion refs (preview/<docKey>#pasal-N).
 * Only articles listed in the working tree or present in the diff text are accepted.
 */
export function findPreviewArticle(docKey: string, articleId: string) {
  const doc = REGULATION_PREVIEW_DOCS.find((item) => item.docKey === docKey);
  if (!doc) return null;
  const treeArticle = doc.workingTree.chapters
    .flatMap((chapter) => chapter.articles)
    .find((article) => article.id === articleId);
  const lines = buildArticleLinesBySide(doc.documentSheet.hunks, "new").get(articleId)?.lines ?? [];
  if (!treeArticle && lines.length === 0) return null;
  const slugs = Object.entries(doc.slugs);
  const slug = slugs.find(([, id]) => id === articleId)?.[0] ?? slugs[0]?.[0];
  if (!slug) return null;
  return {
    doc,
    articleId,
    slug,
    label: `Pasal ${previewArticleNumber(articleId)}`,
    text: lines.join("\n").trim() || treeArticle?.label || `Pasal ${previewArticleNumber(articleId)}`,
  };
}
