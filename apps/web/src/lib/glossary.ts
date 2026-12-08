export type GlossaryCategoryId =
  | "jenis-peraturan"
  | "hierarki"
  | "kode-nomor"
  | "struktur-pasal"
  | "lembaga-proses"
  | "istilah-juriscope";

export interface GlossaryCategory {
  id: GlossaryCategoryId;
  title: string;
  description: string;
}

export interface GlossaryEntry {
  id: string;
  term: string;
  expansion: string;
  category: GlossaryCategoryId;
  description: string;
  example?: string;
  exampleLabel?: "Contoh" | "Contoh ilustrasi" | "Contoh format" | "Contoh uji formil";
}

export interface HierarchyLevel {
  order: number;
  label: string;
  shortLabel: string;
  entryId: string;
  secondaryEntryId?: string;
  note: string;
}

export const GLOSSARY_CATEGORIES: readonly GlossaryCategory[] = [
  {
    id: "jenis-peraturan",
    title: "Jenis peraturan",
    description: "Singkatan bentuk peraturan dari tingkat konstitusi, undang-undang, hingga peraturan daerah dan draf rancangan.",
  },
  {
    id: "hierarki",
    title: "Hierarki peraturan",
    description: "Urutan kekuatan hukum berdasarkan Pasal 7 ayat (1) UU No. 12 Tahun 2011 sebagaimana diubah dengan UU No. 15 Tahun 2019 dan UU No. 13 Tahun 2022.",
  },
  {
    id: "kode-nomor",
    title: "Cara membaca kode & nomor",
    description: "Arti angka, tahun, media pengundangan resmi, dan singkatan Latin yang sering muncul dalam kutipan peraturan.",
  },
  {
    id: "struktur-pasal",
    title: "Struktur pasal & naskah",
    description: "Susunan bagian di dalam naskah peraturan Indonesia, selaras dengan cara Juriscope memecah BAB hingga Huruf.",
  },
  {
    id: "lembaga-proses",
    title: "Lembaga & proses",
    description: "Lembaga pembentuk dan penguji peraturan, portal resmi, serta tahapan partisipasi publik.",
  },
  {
    id: "istilah-juriscope",
    title: "Istilah di Juriscope",
    description: "Arti kata modal hukum dan penanda perubahan yang perlu dicermati di Juriscope.",
  },
] as const;

export const REGULATION_HIERARCHY: readonly HierarchyLevel[] = [
  {
    order: 1,
    label: "Undang-Undang Dasar Negara Republik Indonesia Tahun 1945",
    shortLabel: "UUD 1945",
    entryId: "uud-1945",
    note: "Hukum dasar tertinggi; semua peraturan di bawahnya wajib selaras dengan UUD 1945.",
  },
  {
    order: 2,
    label: "Ketetapan Majelis Permusyawaratan Rakyat",
    shortLabel: "TAP MPR",
    entryId: "tap-mpr",
    note: "Ketetapan MPR Sementara dan Ketetapan MPR yang masih berlaku.",
  },
  {
    order: 3,
    label: "Undang-Undang / Peraturan Pemerintah Pengganti Undang-Undang",
    shortLabel: "UU / Perppu",
    entryId: "uu",
    secondaryEntryId: "perppu",
    note: "Dibentuk DPR bersama Presiden, atau ditetapkan Presiden dalam kegentingan memaksa.",
  },
  {
    order: 4,
    label: "Peraturan Pemerintah",
    shortLabel: "PP",
    entryId: "pp",
    note: "Ditetapkan Presiden untuk menjalankan perintah Undang-Undang.",
  },
  {
    order: 5,
    label: "Peraturan Presiden",
    shortLabel: "Perpres",
    entryId: "perpres",
    note: "Ditetapkan Presiden untuk menjalankan peraturan lebih tinggi atau urusan pemerintahan.",
  },
  {
    order: 6,
    label: "Peraturan Daerah Provinsi",
    shortLabel: "Perda Provinsi",
    entryId: "perda-provinsi",
    note: "Berlaku di wilayah provinsi, dibentuk DPRD Provinsi bersama Gubernur.",
  },
  {
    order: 7,
    label: "Peraturan Daerah Kabupaten/Kota",
    shortLabel: "Perda Kabupaten/Kota",
    entryId: "perda-kabupaten-kota",
    note: "Berlaku di wilayah kabupaten atau kota, dibentuk DPRD Kabupaten/Kota bersama Bupati atau Wali Kota.",
  },
] as const;

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // Jenis peraturan
  {
    id: "uud-1945",
    term: "UUD 1945",
    expansion: "Undang-Undang Dasar Negara Republik Indonesia Tahun 1945",
    category: "jenis-peraturan",
    description: "Hukum dasar tertulis (konstitusi) yang menjadi sumber hukum tertinggi di Indonesia. Seluruh peraturan di bawahnya tidak boleh bertentangan dengan UUD 1945.",
    example: "Pasal 28F UUD 1945 menjamin hak setiap orang untuk berkomunikasi dan memperoleh informasi.",
  },
  {
    id: "tap-mpr",
    term: "TAP MPR",
    expansion: "Ketetapan Majelis Permusyawaratan Rakyat",
    category: "jenis-peraturan",
    description: "Ketetapan MPR Sementara dan Ketetapan MPR yang masih berlaku sesuai Ketetapan MPR No. I/MPR/2003, menempati urutan kedua di bawah UUD 1945.",
    example: "TAP MPR No. XI/MPR/1998 tentang Penyelenggara Negara yang Bersih dan Bebas KKN.",
  },
  {
    id: "uu",
    term: "UU",
    expansion: "Undang-Undang",
    category: "jenis-peraturan",
    description: "Peraturan tingkat nasional yang dibentuk oleh DPR dengan persetujuan bersama Presiden untuk mengatur hal-hal pokok yang mengikat seluruh warga.",
    example: "UU No. 1 Tahun 2024 tentang Perubahan Kedua atas UU Informasi dan Transaksi Elektronik (UU ITE).",
  },
  {
    id: "perppu",
    term: "Perppu",
    expansion: "Peraturan Pemerintah Pengganti Undang-Undang",
    category: "jenis-peraturan",
    description: "Peraturan setingkat UU yang ditetapkan langsung oleh Presiden dalam hal ihwal kegentingan yang memaksa, dan wajib diajukan ke DPR pada masa sidang berikutnya untuk disetujui atau ditolak.",
    example: "Perppu No. 2 Tahun 2022 tentang Cipta Kerja.",
  },
  {
    id: "pp",
    term: "PP",
    expansion: "Peraturan Pemerintah",
    category: "jenis-peraturan",
    description: "Peraturan yang ditetapkan oleh Presiden untuk menjalankan Undang-Undang sebagaimana mestinya agar ketentuan UU bisa diterapkan secara teknis.",
    example: "PP No. 35 Tahun 2021 tentang Perjanjian Kerja Waktu Tertentu, Alih Daya, Waktu Kerja dan Waktu Istirahat, dan Pemutusan Hubungan Kerja.",
  },
  {
    id: "perpres",
    term: "Perpres",
    expansion: "Peraturan Presiden",
    category: "jenis-peraturan",
    description: "Peraturan yang ditetapkan oleh Presiden untuk menjalankan perintah peraturan perundang-undangan yang lebih tinggi atau menyelenggarakan kekuasaan pemerintahan.",
    example: "Perpres No. 95 Tahun 2018 tentang Sistem Pemerintahan Berbasis Elektronik.",
  },
  {
    id: "permen",
    term: "Permen",
    expansion: "Peraturan Menteri",
    category: "jenis-peraturan",
    description: "Peraturan teknis yang ditetapkan oleh menteri sesuai urusan kementeriannya berdasarkan perintah peraturan lebih tinggi atau kewenangan jabatannya.",
    example: "Permenkominfo No. 5 Tahun 2020 tentang Penyelenggara Sistem Elektronik Lingkup Privat.",
  },
  {
    id: "perda-provinsi",
    term: "Perda Provinsi",
    expansion: "Peraturan Daerah Provinsi",
    category: "jenis-peraturan",
    description: "Peraturan yang berlaku di wilayah provinsi, dibentuk oleh DPRD Provinsi dengan persetujuan bersama Gubernur.",
    exampleLabel: "Contoh ilustrasi",
    example: "Perda Provinsi tentang Pengelolaan Sampah.",
  },
  {
    id: "perda-kabupaten-kota",
    term: "Perda Kabupaten/Kota",
    expansion: "Peraturan Daerah Kabupaten/Kota",
    category: "jenis-peraturan",
    description: "Peraturan yang berlaku di wilayah kabupaten atau kota, dibentuk oleh DPRD Kabupaten/Kota dengan persetujuan bersama Bupati atau Wali Kota.",
    exampleLabel: "Contoh ilustrasi",
    example: "Perda Kota tentang Retribusi Daerah dan Penataan UMKM.",
  },
  {
    id: "perkada",
    term: "Perkada (Pergub / Perbup / Perwali)",
    expansion: "Peraturan Kepala Daerah: Peraturan Gubernur, Peraturan Bupati, atau Peraturan Wali Kota",
    category: "jenis-peraturan",
    description: "Peraturan pelaksanaan yang ditetapkan langsung oleh kepala daerah untuk menjalankan Perda atau kuasa peraturan perundang-undangan yang lebih tinggi.",
    exampleLabel: "Contoh ilustrasi",
    example: "Pergub tentang tata cara perizinan berusaha di tingkat provinsi.",
  },
  {
    id: "ruu",
    term: "RUU",
    expansion: "Rancangan Undang-Undang",
    category: "jenis-peraturan",
    description: "Draf atau naskah awal Undang-Undang yang masih dalam tahap pengusulan atau pembahasan di DPR sebelum disahkan menjadi UU.",
    exampleLabel: "Contoh ilustrasi",
    example: "RUU tentang Perubahan atas UU Ketenagakerjaan.",
  },
  {
    id: "rpp",
    term: "RPP",
    expansion: "Rancangan Peraturan Pemerintah",
    category: "jenis-peraturan",
    description: "Draf Peraturan Pemerintah yang masih disusun atau diharmonisasi pemerintah sebelum ditetapkan Presiden menjadi PP resmi.",
    exampleLabel: "Contoh ilustrasi",
    example: "RPP tentang Pelindungan Data Pribadi.",
  },
  {
    id: "raperda",
    term: "Raperda",
    expansion: "Rancangan Peraturan Daerah",
    category: "jenis-peraturan",
    description: "Draf Peraturan Daerah Provinsi atau Kabupaten/Kota yang sedang disusun atau dibahas antara Kepala Daerah dan DPRD sebelum ditetapkan menjadi Perda.",
    exampleLabel: "Contoh ilustrasi",
    example: "Raperda tentang Penataan Ruang dan Usaha Mikro.",
  },

  // Hierarki
  {
    id: "hierarki-peraturan",
    term: "Tata urutan peraturan",
    expansion: "Hierarki menurut Pasal 7 ayat (1) UU No. 12 Tahun 2011",
    category: "hierarki",
    description: "Prinsip bahwa peraturan yang lebih rendah tidak boleh bertentangan dengan peraturan yang lebih tinggi. Jika bertentangan, aturan yang lebih tinggi mengesampingkan aturan di bawahnya.",
    example: "Perda Kabupaten/Kota tidak boleh memuat aturan yang bertentangan dengan PP atau UU di atasnya.",
  },
  {
    id: "peraturan-pasal-8",
    term: "Peraturan di luar daftar utama",
    expansion: "Peraturan yang diakui dalam Pasal 8 UU No. 12 Tahun 2011",
    category: "hierarki",
    description: "Selain 7 tingkatan utama di Pasal 7, peraturan dari menteri, kepala daerah, lembaga negara (seperti MK, MA, BI, atau OJK), serta peraturan desa diakui mengikat sepanjang diperintahkan peraturan lebih tinggi atau dibuat sesuai kewenangan.",
    example: "Permen dan Perkada memperoleh daya ikat hukum melalui ketentuan Pasal 8 ini.",
  },

  // Cara membaca kode & nomor
  {
    id: "format-nomor-tahun",
    term: "UU No. 11 Tahun 2020",
    expansion: "Format penulisan resmi jenis, nomor urut, dan tahun",
    category: "kode-nomor",
    description: "Menyebutkan jenis peraturan (UU), nomor urut pengesahan dalam satu tahun kalender (11), dan tahun pengesahan (2020), diikuti kata \"tentang\" yang merangkum pokok bahasannya.",
    example: "UU No. 11 Tahun 2020 tentang Cipta Kerja.",
  },
  {
    id: "format-ringkas",
    term: "PP 35/2021",
    expansion: "Penulisan ringkas nomor dan tahun peraturan",
    category: "kode-nomor",
    description: "Bentuk singkat dari penyebutan lengkap Peraturan Pemerintah Nomor 35 Tahun 2021. Format \"Jenis Nomor/Tahun\" sering digunakan dalam ringkasan dan pencarian agar cepat dibaca.",
    example: "UU 12/2011 berarti Undang-Undang Nomor 12 Tahun 2011.",
  },
  {
    id: "ln",
    term: "LN",
    expansion: "Lembaran Negara Republik Indonesia",
    category: "kode-nomor",
    description: "Media pengundangan resmi pemerintah pusat yang memuat UU, Perppu, PP, Perpres, dan peraturan lain yang diharuskan diundangkan dalam Lembaran Negara (Pasal 82 UU 12/2011) agar berlaku dan mengikat sejak diundangkan.",
    example: "UU No. 13 Tahun 2022 diundangkan dalam LN Republik Indonesia Tahun 2022 Nomor 143.",
  },
  {
    id: "tln",
    term: "TLN",
    expansion: "Tambahan Lembaran Negara Republik Indonesia",
    category: "kode-nomor",
    description: "Dokumen pelengkap Lembaran Negara yang memuat naskah Penjelasan resmi—baik Penjelasan Umum maupun Penjelasan Pasal Demi Pasal—dari suatu UU, Perppu, PP, atau Perpres yang dimuat dalam Lembaran Negara.",
    example: "Penjelasan UU No. 13 Tahun 2022 dimuat dalam TLN Republik Indonesia Nomor 6801.",
  },
  {
    id: "bn",
    term: "BN",
    expansion: "Berita Negara Republik Indonesia",
    category: "kode-nomor",
    description: "Media pengundangan resmi untuk peraturan menteri, peraturan lembaga/badan negara, serta pengumuman resmi yang tidak dimuat dalam Lembaran Negara.",
    exampleLabel: "Contoh format",
    example: "BN Republik Indonesia Tahun [Tahun] Nomor [Nomor].",
  },
  {
    id: "ld",
    term: "LD",
    expansion: "Lembaran Daerah",
    category: "kode-nomor",
    description: "Media pengundangan resmi di tingkat provinsi atau kabupaten/kota untuk mengundangkan Peraturan Daerah (Perda) agar mulai berlaku di daerah tersebut.",
    exampleLabel: "Contoh format",
    example: "LD Provinsi/Kabupaten/Kota [Nama Daerah] Tahun [Tahun] Nomor [Nomor].",
  },
  {
    id: "jo",
    term: "jo.",
    expansion: "Juncto (berhubungan dengan / dibaca bersama)",
    category: "kode-nomor",
    description: "Istilah Latin dalam rujukan hukum yang menandakan satu pasal atau aturan dibaca dan diterapkan bersama dengan pasal atau aturan lain yang disebut sesudahnya.",
    example: "Pasal 27A jo. Pasal 45 ayat (4) UU ITE (sebagaimana diubah dengan UU No. 1 Tahun 2024).",
  },
  {
    id: "stdd",
    term: "s.t.d.d.",
    expansion: "Sebagaimana telah diubah dengan",
    category: "kode-nomor",
    description: "Penanda dalam kutipan peraturan untuk menunjukkan bahwa peraturan awal tersebut telah mengalami perubahan oleh peraturan yang disebut setelahnya.",
    example: "UU No. 11 Tahun 2008 s.t.d.d. UU No. 19 Tahun 2016.",
  },
  {
    id: "stdtd",
    term: "s.t.d.t.d.",
    expansion: "Sebagaimana telah beberapa kali diubah terakhir dengan (singkatan tidak resmi)",
    category: "kode-nomor",
    description: "Singkatan tidak baku yang kerap dipakai dalam kutipan ringkas untuk frasa resmi \"sebagaimana telah beberapa kali diubah terakhir dengan\". Menunjuk langsung pada peraturan perubahan yang paling baru saat suatu aturan direvisi lebih dari satu kali.",
    example: "UU No. 12 Tahun 2011 sebagaimana telah beberapa kali diubah terakhir dengan UU No. 13 Tahun 2022.",
  },

  // Struktur pasal
  {
    id: "bab",
    term: "BAB",
    expansion: "Kelompok pokok dalam batang tubuh peraturan",
    category: "struktur-pasal",
    description: "Pembagian terbesar dalam batang tubuh peraturan yang menghimpun pasal-pasal bertema sama, biasanya ditulis dengan angka Romawi (BAB I, BAB II).",
    example: "BAB I Ketentuan Umum.",
  },
  {
    id: "bagian",
    term: "Bagian",
    expansion: "Subkelompok di dalam BAB",
    category: "struktur-pasal",
    description: "Unit di bawah BAB yang memecah tema besar menjadi subtopik lebih rinci, ditulis menggunakan kata bilangan tingkat seperti Bagian Kesatu dan Bagian Kedua.",
    example: "Bagian Kedua Kewajiban Penyelenggara Sistem Elektronik.",
  },
  {
    id: "paragraf",
    term: "Paragraf",
    expansion: "Subkelompok di dalam Bagian",
    category: "struktur-pasal",
    description: "Unit di bawah Bagian untuk menghimpun beberapa pasal dengan topik sangat spesifik, ditandai dengan angka Arab seperti Paragraf 1 dan Paragraf 2.",
    example: "Paragraf 1 Hak Pengguna.",
  },
  {
    id: "pasal",
    term: "Pasal",
    expansion: "Satuan norma hukum utama",
    category: "struktur-pasal",
    description: "Unit aturan dasar dalam peraturan yang memuat satu pokok norma. Ditulis berurutan dengan angka Arab; pasal sisipan hasil revisi biasa diberi huruf kapital di belakangnya.",
    example: "Pasal 4 atau Pasal 27A.",
  },
  {
    id: "ayat",
    term: "Ayat",
    expansion: "Rincian norma di dalam satu Pasal",
    category: "struktur-pasal",
    description: "Pembagian kalimat aturan di dalam satu Pasal yang diberi nomor di dalam tanda kurung, seperti (1), (2), dan (3).",
    example: "Pasal 27 ayat (1) merujuk pada poin bernomor (1) di Pasal 27.",
  },
  {
    id: "huruf",
    term: "Huruf",
    expansion: "Perincian daftar memakai huruf kecil",
    category: "struktur-pasal",
    description: "Rincian syarat, jenis, atau unsur di bawah Pasal atau Ayat yang ditandai dengan huruf kecil berurutan (a., b., c.).",
    example: "Pasal 7 ayat (1) huruf c.",
  },
  {
    id: "angka",
    term: "Angka",
    expansion: "Perincian daftar memakai angka Arab",
    category: "struktur-pasal",
    description: "Perincian lebih lanjut di bawah Huruf—atau daftar istilah pada Pasal Ketentuan Umum—yang ditandai dengan angka 1., 2., 3. tanpa tanda kurung.",
    example: "Pasal 1 angka 3 UU 12/2011.",
  },
  {
    id: "penjelasan",
    term: "Penjelasan",
    expansion: "Tafsir resmi pembentuk peraturan",
    category: "struktur-pasal",
    description: "Bagian setelah batang tubuh yang memuat latar belakang penyusunan (Penjelasan Umum) dan keterangan maksud pasal tertentu (Penjelasan Pasal Demi Pasal).",
    example: "Penjelasan membantu membaca batasan istilah yang tidak dirinci di dalam pasal.",
  },
  {
    id: "ketentuan-peralihan",
    term: "Ketentuan Peralihan",
    expansion: "Aturan masa transisi menuju peraturan baru",
    category: "struktur-pasal",
    description: "Pasal-pasal menjelang akhir peraturan yang mengatur nasib izin, perjanjian, atau proses hukum yang sudah ada saat peraturan lama berganti menjadi peraturan baru.",
    example: "Izin usaha yang terbit sebelum peraturan ini berlaku tetap diakui sampai masa berlakunya habis.",
  },
  {
    id: "ketentuan-penutup",
    term: "Ketentuan Penutup",
    expansion: "Bagian akhir batang tubuh peraturan",
    category: "struktur-pasal",
    description: "Pasal paling akhir dalam batang tubuh yang umumnya menetapkan pencabutan aturan lama, instansi pelaksana, serta tanggal mulai berlakunya peraturan baru.",
    example: "Peraturan ini mulai berlaku pada tanggal diundangkan.",
  },

  // Lembaga & proses
  {
    id: "dpr",
    term: "DPR",
    expansion: "Dewan Perwakilan Rakyat",
    category: "lembaga-proses",
    description: "Lembaga legislatif nasional yang memegang kekuasaan membentuk Undang-Undang bersama Presiden serta mengawasi jalannya pemerintahan.",
  },
  {
    id: "dpd",
    term: "DPD",
    expansion: "Dewan Perwakilan Daerah",
    category: "lembaga-proses",
    description: "Lembaga perwakilan daerah tingkat nasional yang dapat mengajukan serta ikut membahas RUU tertentu yang berkaitan dengan otonomi daerah dan hubungan pusat-daerah.",
  },
  {
    id: "dprd",
    term: "DPRD",
    expansion: "Dewan Perwakilan Rakyat Daerah",
    category: "lembaga-proses",
    description: "Lembaga perwakilan rakyat di tingkat provinsi atau kabupaten/kota yang bersama Kepala Daerah membahas dan menyetujui Raperda menjadi Perda.",
  },
  {
    id: "mk",
    term: "MK",
    expansion: "Mahkamah Konstitusi",
    category: "lembaga-proses",
    description: "Lembaga peradilan yang berwenang menguji kesesuaian Undang-Undang terhadap UUD 1945, memutus sengketa kewenangan lembaga negara, dan memutus perselisihan hasil pemilu.",
  },
  {
    id: "ma",
    term: "MA",
    expansion: "Mahkamah Agung",
    category: "lembaga-proses",
    description: "Lembaga peradilan tertinggi yang juga berwenang menguji peraturan perundang-undangan di bawah Undang-Undang (seperti PP, Perpres, Permen, dan Perda) terhadap Undang-Undang.",
  },
  {
    id: "prolegnas",
    term: "Prolegnas",
    expansion: "Program Legislasi Nasional",
    category: "lembaga-proses",
    description: "Instrumen perencanaan penyusunan Undang-Undang yang disusun bersama oleh DPR, DPD, dan Pemerintah untuk jangka menengah maupun daftar prioritas tahunan.",
  },
  {
    id: "rdpu",
    term: "RDPU",
    expansion: "Rapat Dengar Pendapat Umum",
    category: "lembaga-proses",
    description: "Forum resmi di DPR atau DPRD untuk mendengarkan masukan, keberatan, maupun usulan tertulis dari warga, akademisi, dan komunitas terhadap suatu rancangan peraturan.",
    example: "Surat masukan yang diekspor dari Juriscope disusun agar siap dikirim ke forum RDPU.",
  },
  {
    id: "jdih",
    term: "JDIH",
    expansion: "Jaringan Dokumentasi dan Informasi Hukum",
    category: "lembaga-proses",
    description: "Portal dan jaringan resmi pemerintah yang menyediakan naskah peraturan secara terbuka, seperti JDIH BPK (peraturan.bpk.go.id), JDIH DPR, dan JDIHN BPHN (jdihn.go.id).",
  },
  {
    id: "uji-materi",
    term: "Uji Materiil & Uji Formil (Judicial Review)",
    expansion: "Pengujian substansi atau prosedur pembentukan peraturan ke pengadilan",
    category: "lembaga-proses",
    description: "Permohonan pengujian peraturan ke pengadilan: uji materiil menguji kesesuaian isi/substansi pasal terhadap peraturan lebih tinggi, sedangkan uji formil menguji tata cara atau prosedur pembentukannya. Pengujian UU terhadap UUD 1945 diajukan ke MK, sedangkan pengujian peraturan di bawah UU terhadap UU diajukan ke MA.",
    exampleLabel: "Contoh uji formil",
    example: "Putusan MK No. 91/PUU-XVIII/2020 menegaskan kewajiban partisipasi publik yang bermakna dalam proses pembentukan UU.",
  },
  {
    id: "omnibus-law",
    term: "Omnibus Law",
    expansion: "Metode penggabungan dan revisi banyak peraturan sekaligus",
    category: "lembaga-proses",
    description: "Teknik penyusunan peraturan yang mengubah, menghapus, atau menyatukan materi dari beberapa peraturan berbeda ke dalam satu naskah baru (diakui resmi dalam UU No. 13 Tahun 2022).",
  },

  // Istilah di Juriscope
  {
    id: "wajib",
    term: "Wajib",
    expansion: "Kata modal kewajiban yang disertai sanksi",
    category: "istilah-juriscope",
    description: "Dalam pedoman perancangan peraturan (Lampiran II UU No. 12 Tahun 2011), kata \"wajib\" menyatakan keharusan yang disertai sanksi apabila tidak dipenuhi. Di Juriscope, pemindai aturan mendeteksi pergeseran kata modal berpasangan antara \"wajib\" dan \"dapat\".",
    exampleLabel: "Contoh ilustrasi",
    example: "\"Pemerintah daerah wajib menyediakan tempat usaha\" berubah menjadi \"dapat menyediakan\".",
  },
  {
    id: "harus",
    term: "Harus",
    expansion: "Kata modal pemenuhan syarat atau tata cara",
    category: "istilah-juriscope",
    description: "Dalam pedoman perancangan peraturan (Lampiran II UU No. 12 Tahun 2011), kata \"harus\" menyatakan pemenuhan syarat: tidak ada sanksi bila diabaikan, tetapi hak atau manfaat yang diatur tidak diperoleh. Di Juriscope, pemindai aturan mendeteksi pergeseran berpasangan antara \"harus\" dan \"dimungkinkan\".",
    exampleLabel: "Contoh ilustrasi",
    example: "\"Pemohon harus melampirkan dokumen syarat usaha untuk memperoleh izin.\"",
  },
  {
    id: "dapat",
    term: "Dapat",
    expansion: "Kata modal kebolehan atau kewenangan fakultatif",
    category: "istilah-juriscope",
    description: "Menyatakan kebolehan atau sifat pilihan bagi pihak yang disebut untuk melakukan atau tidak melakukan suatu tindakan. Di Juriscope, pemindai aturan mendeteksi pergeseran berpasangan antara \"wajib\" dan \"dapat\".",
    exampleLabel: "Contoh ilustrasi",
    example: "\"Pemerintah daerah dapat menyediakan tempat usaha bagi pedagang kecil.\"",
  },
  {
    id: "dilarang",
    term: "Dilarang",
    expansion: "Kata modal larangan tegas",
    category: "istilah-juriscope",
    description: "Menutup ruang suatu perbuatan agar tidak dilakukan. Di Juriscope, pemindai aturan mendeteksi pergeseran berpasangan antara \"dilarang\" dan \"dikecualikan\" yang dapat mempersempit cakupan larangan.",
    exampleLabel: "Contoh ilustrasi",
    example: "Perubahan dari \"dilarang\" menjadi \"dikecualikan\" menuntut pembaca memeriksa syarat pengecualiannya.",
  },
  {
    id: "pasal-karet",
    term: "Pasal karet",
    expansion: "Rumusan pasal yang multitafsir dan longgar",
    category: "istilah-juriscope",
    description: "Sebutan untuk pasal yang menggunakan frasa terlalu umum—seperti \"sebagaimana mestinya\", \"pihak tertentu\", \"kepentingan umum\", atau \"jika diperlukan\"—sehingga penafsirannya mudah melebar.",
    exampleLabel: "Contoh ilustrasi",
    example: "Frasa \"pihak tertentu\" tanpa penjelasan siapa yang dimaksud di dalam pasal.",
  },
  {
    id: "perlu-diwaspadai",
    term: "Perlu Diwaspadai",
    expansion: "Penanda perubahan yang perlu dicermati di Juriscope",
    category: "istilah-juriscope",
    description: "Label di Juriscope saat pemindai aturan menemukan perubahan dengan tingkat perhatian sedang hingga tinggi: pergeseran pasangan kata modal (wajib ↔ dapat, harus ↔ dimungkinkan, dilarang ↔ dikecualikan), frasa multitafsir, atau perubahan angka sanksi, denda, dan tarif.",
  },
  {
    id: "lihat-perubahan",
    term: "Lihat Perubahan",
    expansion: "Tampilan perbandingan teks lama dan baru",
    category: "istilah-juriscope",
    description: "Tampilan di Juriscope yang menyandingkan versi lama dan versi baru pasal secara berdampingan maupun gabungan, menyorot kata yang dihapus dan ditambahkan.",
  },
] as const;

export function getGlossaryCategoriesWithEntries(): Array<{
  category: GlossaryCategory;
  entries: GlossaryEntry[];
}> {
  return GLOSSARY_CATEGORIES.map((category) => ({
    category,
    entries: GLOSSARY_ENTRIES.filter((entry) => entry.category === category.id),
  }));
}
