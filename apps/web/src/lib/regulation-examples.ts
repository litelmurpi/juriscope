export const regulationExamples = {
  umkm: {
    title: 'Penataan UMKM',
    kind: 'perda',
    year: 2025,
    category: 'Daerah', status: 'Rancangan',
    topics: 'Perda retribusi perizinan izin usaha mikro kecil penataan kios',
    summary: 'Penyediaan tempat usaha dan perubahan tarif kios.',
    articles: [
      {
        number: 4,
        severity: 'Kritis',
        before: 'Pemerintah daerah wajib menyediakan tempat usaha bagi pedagang kecil.',
        after: 'Pemerintah daerah dapat menyediakan tempat usaha bagi pedagang kecil.',
        title: 'Kewajiban menjadi pilihan',
        note: 'Penyediaan tempat usaha tidak lagi diwajibkan dalam versi baru.',
        perspectives: {
          warga: 'Warga bisa menanyakan kapan pemerintah daerah akan menyediakan tempat usaha.',
          umkm: 'Pedagang kecil perlu mengecek apakah tempat usaha tetap disediakan di daerahnya.',
          pekerja: 'Pekerja di kios bisa meninjau apakah tempat kerja mereka masuk rencana penataan.',
          mahasiswa: 'Bandingkan pasal ini dengan ayat yang menjelaskan kriteria penyediaan tempat usaha.'
        }
      },
      {
        number: 7,
        before: 'Biaya penggunaan kios ditetapkan sebesar Rp25.000 per bulan untuk setiap pedagang.',
        after: 'Biaya penggunaan kios ditetapkan sebesar Rp40.000 per bulan untuk setiap pedagang.',
        title: 'Retribusi naik Rp15.000',
        note: 'Tarif bulanan naik dari Rp25.000 menjadi Rp40.000.',
        perspectives: {
          warga: 'Perubahan ini berlaku untuk penggunaan kios yang disebut dalam contoh.',
          umkm: 'Pedagang perlu menambah Rp15.000 per bulan dalam anggaran biaya kios.',
          pekerja: 'Tarif ditagihkan kepada pedagang yang menggunakan kios.',
          mahasiswa: 'Periksa tarif bersama ketentuan tentang pengecualian tarif.'
        }
      }
    ]
  },
  ite: {
    title: 'Revisi UU ITE',
    kind: 'uu',
    year: 2024,
    category: 'Nasional', status: 'Rancangan',
    topics: 'Undang-Undang Informasi dan Transaksi Elektronik hak pengguna pengaduan',
    summary: 'Alasan pembatasan akun dan tenggat jawaban pengaduan.',
    articles: [
      {
        number: 3,
        before: 'Penyelenggara dapat memberitahukan alasan pembatasan akun kepada pengguna.',
        after: 'Penyelenggara wajib memberitahukan alasan pembatasan akun kepada pengguna.',
        title: 'Pemberitahuan menjadi wajib',
        note: 'Penyelenggara harus menyampaikan alasan pembatasan akun pada versi baru.',
        perspectives: {
          warga: 'Pengguna yang akunnya dibatasi berhak menerima alasannya dalam contoh ini.',
          umkm: 'Alasan pembatasan dapat membantu pedagang menyiapkan pengaduan atas akun usahanya.',
          pekerja: 'Pemberitahuan memberi pekerja konteks saat akses ke akun dibatasi.',
          mahasiswa: 'Telusuri cara dan tenggat pemberitahuan pada ketentuan terkait.'
        }
      },
      {
        number: 6,
        before: 'Pengaduan pengguna dijawab dalam 14 hari kerja sejak diterima.',
        after: 'Pengaduan pengguna dijawab dalam 7 hari kerja sejak diterima.',
        title: 'Tenggat jawaban dipersingkat',
        note: 'Waktu menjawab pengaduan berkurang dari 14 menjadi 7 hari kerja.',
        perspectives: {
          warga: 'Simpan tanggal pengaduan diterima untuk menghitung tenggat jawabannya.',
          umkm: 'Pedagang dapat memakai tenggat baru untuk menindaklanjuti pengaduannya.',
          pekerja: 'Hitung tenggat berdasarkan hari kerja sejak pengaduan diterima.',
          mahasiswa: 'Bedakan tenggat menjawab pengaduan dan tenggat menyelesaikan pengaduan.'
        }
      }
    ]
  },
  kerja: {
    title: 'Perlindungan pekerja digital',
    kind: 'permen',
    year: 2026,
    category: 'Nasional', status: 'Rancangan',
    topics: 'Ketenagakerjaan pekerja platform gig mitra upah perlindungan',
    summary: 'Rincian potongan pendapatan dan tenggat banding pekerja platform.',
    articles: [
      {
        number: 5,
        before: 'Platform menyampaikan rincian potongan pendapatan atas permintaan pekerja.',
        after: 'Platform menyampaikan rincian potongan pendapatan pada setiap pembayaran.',
        title: 'Rincian diberikan saat pembayaran',
        note: 'Pekerja mendapat rincian potongan pada setiap pembayaran di versi baru.',
        perspectives: {
          warga: 'Pasal ini mengatur informasi pembayaran yang disampaikan kepada pekerja.',
          umkm: 'Periksa apakah aturan berlaku pada jenis kerja dan platform yang digunakan.',
          pekerja: 'Cocokkan rincian potongan dengan nilai bersih yang diterima.',
          mahasiswa: 'Perhatikan perubahan dari pemberitahuan atas permintaan menjadi pemberitahuan rutin.'
        }
      },
      {
        number: 9,
        before: 'Pekerja dapat mengajukan banding dalam 7 hari sejak pemberitahuan.',
        after: 'Pekerja dapat mengajukan banding dalam 14 hari sejak pemberitahuan.',
        title: 'Waktu banding bertambah',
        note: 'Pekerja memiliki waktu 14 hari untuk banding pada versi baru.',
        perspectives: {
          warga: 'Tenggat dihitung sejak pemberitahuan, sesuai bunyi contoh pasal.',
          umkm: 'Jika bekerja lewat platform, catat tanggal pemberitahuan untuk menghitung tenggat.',
          pekerja: 'Siapkan dokumen pendukung dan kirim banding sebelum batas 14 hari.',
          mahasiswa: 'Periksa apakah ketentuan lain mendefinisikan hari kalender atau hari kerja.'
        }
      }
    ]
  }
};
