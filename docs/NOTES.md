# Catatan eksperimen SpendWise

Ini catatan kerjaku selama Sprint 2 sampai 5. Isinya jadi bahan untuk analisis kegagalan di `docs/EVALUATION.md` dan bagian 'Decisions and trade-offs' serta 'What failed or changed' di README. Tulis saat kejadiannya, jangan menunggu akhir, karena detailnya cepat terlupa.

## Cara memakai

- Satu entri per eksperimen, dengan angka sebelum dan sesudah.
- Jangan menghapus entri yang gagal. Eksperimen yang gagal sering jadi bahan terbaik untuk README.
- Kalau mengubah label di `data/ground_truth.csv`, catat di sini beserta alasannya.
- Jangan membuka atau mencatat hasil split `test` sebelum evaluasi final (F5.3).

## Ringkasan hasil evaluasi (split dev)

Tambah satu baris setiap menjalankan evaluasi.

| Tanggal | Label | Preset | Engine | Total benar | Tanggal benar | Merchant benar | CER | Detik per struk | Catatan |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | --- |
| 2026-11-27 | baseline-no-parser | none | tesseract | 0/30 (0.0%) | 0/15 (0.0%) | 0/14 (0.0%) | N/A | 2.421 | 30 struk, 0 failures; CER tidak tersedia karena 0 baris memiliki full_text |
| 2026-11-28 | parser-total | none | tesseract | 9/30 (30.0%) | 0/15 (0.0%) | 0/13 (0.0%) | N/A | 1.936 | parse_total v3; CORD 2/15, struk sendiri 7/15; 13 CORD kosong belum diselidiki |
| 2026-11-28 | parser-total | none | tesseract | 11/30 (36.7%) | 0/15 (0.0%) | 0/13 (0.0%) | N/A | 1.936 | parse_total v4;  13 CORD kosong sudah diselidiki |
| 2026-11-30 | parser-date | none | tesseract | 11/30 (36.7%) | 6/15 (40.0%) | 0/13 (0.0%) | N/A | 1.680 | parse_date v1; 9 salah: 1 tanggal salah (r002), 8 kosong (OCR tidak memuat tanggal) |
| 2026-11-30 | parser-merchant | none | tesseract | 11/30 (36.7%) | 6/15 (40.0%) | 6/13 (46.2%) | N/A | 1.909 | parse_merchant v1 dengan daftar merek; 7 salah semuanya karena header OCR rusak; belum diukur tanpa daftar merek |
| 2026-12-03 | none | none | tesseract | 11/30 (36.7%) | 6/15 (40.0%) | 6/13 (46.2%) | N/A | 1.695 | kerangka preprocess terpasang, semua langkah mati; angka sama dengan parser-merchant, jadi kerangka tidak mengubah perilaku |
| 2026-12-03 | p1-resize | p1-resize | tesseract | 7/30 (23.3%) | 4/15 (26.7%) | 7/13 (53.8%) | N/A | 2.340 | resize kotak 1600x1600; total dan tanggal turun, merchant naik |
| 2026-12-03 | p2-grayscale | p2-grayscale | tesseract | 8/30 (26.7%) | 5/15 (33.3%) | 4/13 (30.8%) | N/A | 1.783 | p1 + grayscale |
| 2026-12-03 | p3-denoise | p3-denoise | tesseract | 11/30 (36.7%) | 5/15 (33.3%) | 5/13 (38.5%) | N/A | 1.523 | p2 + denoise h=10 |
| 2026-12-03 | p4-crop | p4-crop | tesseract | 12/30 (40.0%) | 4/15 (26.7%) | 1/13 (7.7%) | N/A | 1.659 | p3 + perspective crop; total tertinggi, merchant runtuh |
| 2026-12-03 | p5-deskew | p5-deskew | tesseract | 6/30 (20.0%) | 3/15 (20.0%) | 2/13 (15.4%) | N/A | 1.455 | p4 + deskew; terburuk di semua kolom |
| 2026-12-03 | p6-threshold | p6-threshold | tesseract | 10/30 (33.3%) | 6/15 (40.0%) | 4/13 (30.8%) | N/A | 1.678 | p5 + adaptive threshold (blockSize 31, C 10) |
| 2026-12-04 | x2-p6-no-deskew | x2-p6-no-deskew | tesseract | 10/30 (33.3%) | 3/15 (20.0%) | 3/13 (23.1%) | N/A | 1.726 | p6 tanpa deskew; tanggal turun 6 ke 3 |
| 2026-12-04 | x3-p6-no-crop | x3-p6-no-crop | tesseract | 12/30 (40.0%) | 7/15 (46.7%) | 7/13 (53.8%) | N/A | 1.985 | p6 tanpa perspective crop; terbaik sejauh ini, 26 benar dari 58 |
| 2026-12-04 | x1a-resize-1200 | x1a-resize-1200 | tesseract | 8/30 (26.7%) | 5/15 (33.3%) | 6/13 (46.2%) | N/A | 2.999 | resize saja, lebar 1200 |
| 2026-12-04 | x1b-resize-2000 | x1b-resize-2000 | tesseract | 10/30 (33.3%) | 7/15 (46.7%) | 5/13 (38.5%) | N/A | 5.514 | resize saja, lebar 2000; 3x lebih lambat dari none |
| 2026-12-04 | p5-replicate | p5-deskew | tesseract | 6/30 (20.0%) | 3/15 (20.0%) | 2/13 (15.4%) | N/A | 1.661 | rerun p5; deskew.py belum diubah (masih BORDER_CONSTANT), hasil identik dengan p5 |
| 2026-12-04 | p6-replicate | p6-threshold | tesseract | 10/30 (33.3%) | 6/15 (40.0%) | 4/13 (30.8%) | N/A | 2.000 | rerun p6; kode sama, hasil identik dengan p6 |
| 2026-12-04 | x3-replicate | x3-p6-no-crop | tesseract | 12/30 (40.0%) | 7/15 (46.7%) | 7/13 (53.8%) | N/A | 2.228 | rerun x3; kode sama, hasil identik dengan x3 |
| 2026-12-04 | p5-border-replicate | p5-deskew | tesseract | 10/30 (33.3%) | 6/15 (40.0%) | 3/13 (23.1%) | N/A | 1.712 | deskew dengan BORDER_REPLICATE (kode baru); naik dari 11 ke 19 benar |
| 2026-12-04 | p6-border-replicate | p6-threshold | tesseract | 9/30 (30.0%) | 6/15 (40.0%) | 4/13 (30.8%) | N/A | 1.628 | kode baru; 19 benar, setara p6 lama (20) |
| 2026-12-04 | x3-border-replicate | x3-p6-no-crop | tesseract | 12/30 (40.0%) | 7/15 (46.7%) | 6/13 (46.2%) | N/A | 1.870 | kode baru; 25 benar, setara x3 lama (26) |
| 2026-12-04 | x5-no-resize-no-crop | x5-no-resize-no-crop | tesseract | 12/30 (40.0%) | 6/15 (40.0%) | 5/13 (38.5%) | N/A | 1.843 | grayscale, denoise, deskew (BORDER_REPLICATE), threshold; 23 benar, sama dengan none |
| 2026-12-04 | confidence-none | none | tesseract | 11/30 (36.7%) | 6/15 (40.0%) | 6/13 (46.2%) | N/A | 1.029 | confidence per field aktif; akurasi identik dengan baseline none, jadi fitur hanya menambah confidence. Brier merchant 0.181, tanggal 0.066, total 0.039 |
| 2026-12-04 | confidence-x5 | x5-no-resize-no-crop | tesseract | 12/30 (40.0%) | 6/15 (40.0%) | 5/13 (38.5%) | N/A | 1.142 | confidence per field aktif; akurasi identik dengan run x5 sebelumnya. Brier merchant 0.145, tanggal 0.088, total 0.126 |
| 2026-12-13 | tesseract-x5 | x5-no-resize-no-crop | tesseract | 12/30 (40.0%) | 6/15 (40.0%) | 5/13 (38.5%) | N/A | 1.010 | F4.4; identik dengan confidence-x5, jadi jalur Tesseract tidak berubah oleh F4.4 |
| 2026-12-13 | paddleocr-x5 | x5-no-resize-no-crop | paddleocr | 0/30 (0.0%) | 7/15 (46.7%) | 6/13 (46.2%) | N/A | 3.174 | total 0 karena parser tidak menemukan nominal di semua struk (terbukti lewat dump_text cord_0001: TOTAL dan nominalnya jadi dua baris terpisah di Paddle); bukan ukuran kemampuan baca Paddle |
| 2026-12-13 | tesseract-none | none | tesseract | 11/30 (36.7%) | 6/15 (40.0%) | 6/13 (46.2%) | N/A | 1.160 | F4.4; identik dengan confidence-none |
| 2026-12-13 | paddleocr-none | none | paddleocr | 0/30 (0.0%) | 8/15 (53.3%) | 7/13 (53.8%) | N/A | 3.290 | total 0 dengan sebab yang sama seperti paddleocr-x5 |
| 2026-12-13 | paddleocr-x5-rows | x5-no-resize-no-crop | paddleocr | 19/30 (63.3%) | 7/15 (46.7%) | 8/13 (61.5%) | N/A | 4.908 | kotak teks digabung jadi baris visual; total naik dari 0 ke 19; median detik 55% di atas run paddleocr-x5 sebelumnya (3.174) tanpa sebab yang terbukti (run pertama setelah container dibuat ulang), jangan dipakai sebagai angka kecepatan |
| 2026-12-13 | paddleocr-none-rows | none | paddleocr | 22/30 (73.3%) | 8/15 (53.3%) | 8/13 (61.5%) | N/A | 3.523 | kotak teks digabung jadi baris visual; total 22 lawan 11 untuk Tesseract none; none lebih baik daripada x5 untuk Paddle (total 22 lawan 19) |
| | | | | | | | | | |

## Templat entri

Salin blok ini untuk setiap eksperimen baru.

```text
### YYYY-MM-DD: judul singkat

- Yang diubah:
- Hipotesis (kenapa kukira ini membantu):
- Perintah atau konfigurasi:
- Hasil (sebelum ke sesudah):
- Yang kuamati (gambar, errors.csv):
- Keputusan (dipertahankan, dibuang, atau dicoba lagi dengan ...):
- Commit:
```

## Contoh entri (hanya ilustrasi, angkanya bukan hasil nyata)

```text
### 2026-12-01: adaptive threshold

- Yang diubah: mengaktifkan langkah adaptive_threshold dengan blockSize 31 dan C 10
- Hipotesis: bayangan di sudut foto membuat teks hilang, threshold adaptif akan menahannya
- Perintah atau konfigurasi: preset p6-threshold, split dev
- Hasil: total benar NN% ke NN%, tanggal benar NN% ke NN%
- Yang kuamati: struk yang berbayangan membaik, tapi struk thermal pudar justru kehilangan angka
- Keputusan: C diturunkan dan dicoba lagi; hasilnya dicatat di entri berikutnya
- Commit: abc1234

### 2026-11-28: parse_total

- Yang diubah: menulis parse_total. Baris yang memuat TOTAL atau kata BAYAR dijadikan kandidat, angka berbentuk uang paling kanan diambil, GRAND TOTAL diutamakan, dan baris SUBTOTAL, ITEM, QTY dilewati.
- Hipotesis: nominal total ada di baris yang memuat kata TOTAL, dan baris itu harus dibedakan dari subtotal dan jumlah barang.
- Perintah atau konfigurasi: pytest -k total; eval.ps1 -Label parser-total -Preset none -Split dev
- Hasil: kasus uji 14/19 lulus (versi 2) lalu 16/19 (versi 3). Evaluasi dev: total benar 0% ke <NN>%.
- Yang kuamati: (1) baris 'Total item: 15 Total Qty: 20' muncul setelah baris TOTAL sehingga angka 20 terambil (r012); (2) nominal ada di baris 'RP BAYAR' yang tidak memuat kata TOTAL, dan kata 'PRABAYAR' ikut cocok kalau BAYAR dicari sebagai potongan huruf (r009); (3) angka kecil seperti 2 diterima sebagai uang. Tiga kasus lain (r002, r006, r007) tidak bisa diperbaiki parser karena teks OCR tidak memuat nominalnya.
- Keputusan: versi 3 dipertahankan. r002, r006, r007 dipindah ke ocr/tests/fixtures/ocr_limited_cases.json dan dicoba lagi setelah preprocessing (F2.3).
- Commit: <hash dari git log --oneline -1>
```


### 2026-11-30: parse_date

- Yang diubah: menulis parse_date. Pola ISO, dd/mm/yyyy (pemisah / - .), dd/mm/yy, '29 Jun 2026', dan 'Mar 05, 2025'. Hari dibaca lebih dulu, tahun dua digit jadi 20xx, nama bulan Indonesia dan Inggris. Tanggal yang mustahil (hari 43) dan tahun di luar 2015 sampai 2035 dibuang, sehingga '2.1.10' (versi mesin kasir r010) tidak jadi tanggal.
- Hipotesis: tanggal transaksi hampir selalu ada di baris yang memuat pola tanggal, dan tanggal pertama yang valid menurut urutan baca adalah tanggal transaksi.
- Perintah atau konfigurasi: pytest -k date; eval.ps1 -Label parser-date -Preset none -Split dev
- Hasil: tanggal benar 0/15 (0.0%) ke 6/15 (40.0%). Total dan merchant tidak berubah.
- Yang kuamati: dari 9 yang salah, 8 kosong karena OCR tidak memuat tanggalnya (r001, r004, r006, r008, r010, r016, r024, r025). Satu salah dengan nilai valid: r002 dibaca 08-01-2028, aslinya 09-07-2026, yaitu tanggal di masa depan. Parser tidak bisa tahu itu salah; aturan DATE_IN_FUTURE di F3.1 yang akan menangkapnya.
- Keputusan: v1 dipertahankan. Semua kegagalan OCR dipindah ke ocr/tests/fixtures/ocr_limited_cases.json dan dicoba lagi setelah preprocessing (F2.3). Catatan: docstring parse_date menyebut 'utamakan tanggal transaksi dibanding jam cetak', padahal kodenya hanya mengambil tanggal valid pertama. Pilih satu: perbaiki kodenya atau ubah docstring.
- Commit: 401c0b6 (add date parser)

### 2026-11-30: parse_merchant

- Yang diubah: menulis parse_merchant di ocr/app/parser/merchant.py. (1) Cari merek terkenal (INDOMARET, ALFAMART, dst.) di 12 baris atas dan 12 baris bawah. (2) Kalau tidak ada, ambil baris pertama di header yang tampak seperti nama, yaitu bukan alamat, telepon, NPWP, atau kasir, dan sebelum baris pertama yang memuat jam, tanggal, atau nominal. (3) Buang cabang setelah ' - ' atau kata OP dan CABANG. (4) Kalau kandidat pertama diawali satu huruf lepas ('J BANGOR', sisa logo), pakai kandidat kedua yang lebih panjang.
- Hipotesis: nama toko ada di header sebelum tanggal pertama, dan merek besar yang hanya tercetak di footer (r009, r010) bisa dicari lewat daftar merek.
- Perintah atau konfigurasi: pytest -k merchant; eval.ps1 -Label parser-merchant -Preset none -Split dev
- Hasil: merchant benar 0/13 (0.0%) ke 6/13 (46.2%). Total dan tanggal tidak berubah (36.7% dan 40.0%). pytest: 96 lulus, 9 xfail (semuanya parse_items).
- Trade-off yang perlu diingat: daftar merek memuat INDOMARET, MIXUE, dan MIE GACOAN yang juga ada di label dev. Dua struk Indomaret (r009, r010) hanya benar karena daftar itu, jadi angka dev lebih optimis daripada kemampuan di struk baru. Ukur juga tanpa daftar merek (kosongkan KNOWN_BRANDS sementara) dan catat selisihnya.
- Yang kuamati: percobaan pertama 'pilih baris yang lebih panjang' salah memilih baris alamat di r006 ('A KERAVANG JANA BARAT'), jadi aturannya dipersempit ke kandidat yang diawali satu huruf lepas. Tiga struk tidak bisa diperbaiki parser karena OCR sendiri salah baca (r002 'KAKKON JAPANESE', r003 hanya '(MIX', r006 'GAcoAN'), dipindah ke ocr_limited_cases.json.
- Isi errors.csv: 7 merchant salah dan semuanya berisi nilai, bukan kosong. r002 'KAKKON JAPANESE', r003 'KI SINCE 1997 LEG CREAM & TEA', r006 'GACOAN', r008 'GACOAN P5', r016 'AK TAGTHAN "#K YD', r020 'CREA', r025 'SS STEAK 9'. Di semuanya, header memang sudah rusak di teks OCR; tidak ada yang disebabkan salah pilih baris. r009 dan r010 benar hanya karena daftar merek.
- Keputusan: v1 dipertahankan. Tidak menambah aturan khusus untuk 'GACOAN' atau 'STEAK' karena itu menyetel parser ke data dev, bukan memperbaiki penyebabnya. Penyebabnya ada di kualitas gambar, jadi dicoba lagi setelah preprocessing (F2.3). Catatan: karena yang salah selalu berisi nilai, bukan None, UI review harus menyorot field merchant yang confidence-nya rendah (F3.3).
- Commit: <hash dari git log --oneline -1>

### 2026-11-30: parse_items

- Yang diubah: menulis parse_items di ocr/app/parser/items.py (ParsedItem ikut pindah ke sana, tetap bisa diimpor dari app.parser). Lima bentuk baris: NAMA QTY TOTAL, NAMA QTY x HARGA (total dihitung qty x harga), NAMA HARGA QTY TOTAL, QTY NAMA TOTAL, dan nama di baris atas diikuti '1 X 132,000 132,000'. Ditambah BBM dua baris ('SHELL SUPER 15.50 L' lalu 'HARGA 15.000/L'). Baris TOTAL, TUNAI, CASH, KEMBALI, CHANGE, PPN, SERVICE, DISKON, dan sejenisnya tidak pernah jadi item. Baris yang tidak cocok bentuk mana pun dilewati, bukan ditebak.
- Hipotesis: item yang jelas bisa diambil dengan beberapa pola baris; lebih baik kehilangan satu item daripada mengarang item yang membuat validasi total vs item (F3.1) salah menandai error.
- Perintah atau konfigurasi: pytest (9 kasus xfail di parser_cases.json sekarang lulus, ditambah tests/test_items.py). Tidak ada metrik eval untuk item.
- Hasil: items 0/9 ke 9/9 pada kasus uji. Itu kasus sintetis, bukan ukuran akurasi di struk nyata.
- Yang kuamati: pada potongan OCR asli, r012 dan r004 terbaca sebagian (baris dengan noise seperti '> INARI TAHAGO SPICY 70,000' dan 'SAKURA BLOOM 45 ,000' terlewat), r010 terbaca satu item, dan r003 (Mixue) tidak menghasilkan item karena barisnya terpecah di OCR.
- Keputusan: dipertahankan. Akibatnya jumlah item sering lebih sedikit dari kenyataan, jadi aturan TOTAL_ITEMS_MISMATCH di F3.1 sebaiknya hanya menjadi warning bila daftar item kosong atau sangat tidak lengkap, bukan error yang memblokir Confirm. Putuskan itu di F3.1.
- Commit: <hash dari git log --oneline -1>

### 2026-12-03: ablation preprocessing p1 sampai p6

- Yang diubah: menulis enam langkah di ocr/app/preprocess/ (resize, grayscale, denoise, perspective_crop, deskew, adaptive_threshold). Preset kumulatif: p1 = resize, p2 = p1 + grayscale, dst. sampai p6. Parameter default: resize kotak 1600x1600, denoise h=10, crop margin 0.05, deskew maks 15 derajat, threshold blockSize 31 dan C 10.
- Hipotesis: tiap langkah merapikan gambar sehingga Tesseract membaca lebih baik, dan efeknya bisa diukur terpisah.
- Perintah atau konfigurasi: eval.ps1 -Label <preset> -Preset <preset> -Split dev, satu kali per preset. Split test tidak disentuh. pytest 150 lulus.
- Hasil (benar per kolom, split dev; satu struk = 3.3 poin total, 6.7 poin tanggal, 7.7 poin merchant):

| Preset | Total | Tanggal | Merchant | Jumlah benar (dari 58) | Perubahan langkah ini |
| --- | --- | --- | --- | ---: | ---: |
| none | 11/30 | 6/15 | 6/13 | 23 | |
| p1-resize | 7/30 | 4/15 | 7/13 | 18 | -5 |
| p2-grayscale | 8/30 | 5/15 | 4/13 | 17 | -1 |
| p3-denoise | 11/30 | 5/15 | 5/13 | 21 | +4 |
| p4-crop | 12/30 | 4/15 | 1/13 | 17 | -4 |
| p5-deskew | 6/30 | 3/15 | 2/13 | 11 | -6 |
| p6-threshold | 10/30 | 6/15 | 4/13 | 20 | +9 |

- Yang kuamati (dari errors.csv, belum dari gambar): (1) tidak ada preset yang mengalahkan none; yang terdekat p3 (21 vs 23) dan p6 (20 vs 23). (2) Langkah yang paling membantu: adaptive threshold (+9, total +4, tanggal +3, merchant +2), lalu denoise (+4). (3) Langkah yang paling memperburuk: deskew (-6; total 12 ke 6, r001 dan r004 jadi kosong). Perspective crop menurunkan merchant dari 5 ke 1 (r002 'ASHER PE', r006 dan r008 membaca baris alamat, r009 kehilangan INDOMARET); total naik 1 struk. (4) Resize turun 4 total dan 2 tanggal, tapi merchant naik 1. (5) Pola deskew -6 lalu threshold +9 hampir cermin; ini mungkin bukan deskew yang salah, melainkan sudut putih hasil rotasi (borderValue 255) yang membuat binarisasi bawaan Tesseract menganggap kertas berbayang sebagai tinta, yang sudah diwaspadai di perspective_crop. Threshold menghilangkan masalah itu. (6) Grayscale seharusnya nyaris tidak mengubah pembacaan Tesseract, tapi merchant bergeser -3; itu ukuran kasar noise evaluasi. Selisih 3 struk atau kurang tidak boleh dianggap bukti.
- Dugaan awal yang DIBANTAH: resize ke kotak 1600x1600 menyusutkan struk panjang sampai teks terlalu kecil. Ukuran foto dev ternyata kecil (tinggi x lebar: r001 1307x736, r002 dan r006 981x736, r009 1280x720), jadi p1 justru memperbesar 1.22 sampai 1.63 kali, bukan memperkecil.
- Pengamatan dari ukuran hasil (2026-12-04, belum dari gambar): (1) crop r001 menghasilkan kotak 1599x900 dari bingkai 1600x901, jadi praktis tidak memotong, hanya menambah margin 5%. (2) crop r002 mengubah bingkai 1600x1200 (potret) menjadi kotak sekitar 1319x1302 (hampir persegi), mencurigakan, dan merchant r002 jadi 'ASHER PE'. (3) crop r006 memotong lebar dari 1200 ke sekitar 1067 (kira-kira 11%), dan merchant jadi baris alamat. (4) deskew memutar r001 sekitar 4.75 derajat dan r009 sekitar 4.17 derajat (dihitung dari pertambahan ukuran kanvas), sedangkan r002 dan r006 tidak diputar; total r001 dan r009 hilang setelah diputar.
- Pengamatan dari gambar (2026-12-04, dilihat langsung): p4-crop r002 terlihat utuh dan proporsional; p4-crop r006 tidak terpotong di sisi kiri atau kanan; p5-deskew r001 punya segitiga putih di sudut. Jadi dugaan crop salah memotong atau salah memilih kontur (r002, r006) melemah: bentuk hasilnya benar, dan penurunan merchant di p4 belum terjelaskan oleh pemotongan. Penjelasan lain yang perlu diperiksa lewat dump_text (bandingkan 12 baris teratas p3 dan p4 untuk r006).
- Dugaan penyebab yang masih hidup: (a) deskew berlebih: baris 'Creamy Garlic Cheese' di p4-crop r001 diukur dengan Paint, selisih y 12 px pada lebar x 249 px (sekitar 2.8 derajat), jadi baris masih miring dan dugaan 'koreksi ganda' tidak terbukti, tapi deskew mengestimasi 4.75 derajat, mungkin berlebih 1 sampai 2 derajat (baris pendek, galat baca 2 px per ujung bisa menggeser sudut 1.8 sampai 3.7 derajat; ulangi pada baris terpanjang di p4 dan p5); (b) sudut putih hasil rotasi (borderValue 255) mengganggu binarisasi Tesseract (sudut putih terkonfirmasi ada; pengaruhnya ke akurasi belum diukur, uji dengan BORDER_REPLICATE). Tes sintetis di test_preprocess_steps.py lulus semua, jadi langkah bekerja di gambar sintetis tapi belum tentu di foto nyata.
- Keputusan: hasil dicatat apa adanya, termasuk langkah yang gagal. Belum ada preset yang dipilih sebagai default; none tetap yang terbaik. Percobaan lanjutan sebelum memilih: (1) lihat gambar hasil p1, p4, p5 lewat /ocr/preprocess untuk r001, r002, r006, r009; (2) resize dengan lebar saja pada dua ukuran (1200 dan 2000), karena lebar 1600 akan memperbesar foto 736 px sekitar 2.2 kali; (3) deskew dengan BORDER_REPLICATE; (4) preset tanpa deskew dan preset tanpa crop sebagai ablation leave-one-out; (5) grid kecil blockSize dan C untuk threshold. Semua diukur di dev saja.
- Commit: lihat entri berikutnya (perbaikan dan run ulang masuk PR yang sama)

### 2026-12-04: ablation lanjutan (leave-one-out dan ukuran resize)

- Yang diubah: empat preset baru di ocr/configs/: x2-p6-no-deskew (p6 tanpa deskew), x3-p6-no-crop (p6 tanpa crop), x1a-resize-1200 dan x1b-resize-2000 (hanya resize, lebar dikunci, tinggi sangat besar).
- Hipotesis: deskew dan crop adalah langkah yang merusak di p6; ukuran resize yang lebih kecil atau lebih besar dari kotak 1600 mungkin lebih baik.
- Perintah atau konfigurasi: eval.ps1 -Label <preset> -Preset <preset> -Split dev.
- Hasil (benar per kolom, jumlah dari 58 baris):

| Preset | Total | Tanggal | Merchant | Jumlah benar | Detik |
| --- | --- | --- | --- | ---: | ---: |
| none | 11/30 | 6/15 | 6/13 | 23 | 1.695 |
| p6-threshold | 10/30 | 6/15 | 4/13 | 20 | 1.678 |
| x2-p6-no-deskew | 10/30 | 3/15 | 3/13 | 16 | 1.726 |
| x3-p6-no-crop | 12/30 | 7/15 | 7/13 | 26 | 1.985 |
| p1-resize (kotak 1600) | 7/30 | 4/15 | 7/13 | 18 | 2.340 |
| x1a-resize-1200 | 8/30 | 5/15 | 6/13 | 19 | 2.999 |
| x1b-resize-2000 | 10/30 | 7/15 | 5/13 | 22 | 5.514 |

- Yang kuamati: (1) mematikan crop dari p6 menaikkan hasil 20 ke 26 (+6): crop adalah langkah paling merugikan di pipeline penuh, walau bentuk hasil crop terlihat benar di gambar. (2) Mematikan deskew dari p6 menurunkan hasil 20 ke 16 (-4): di pipeline penuh deskew justru membantu, sedangkan di p5 (tanpa threshold) ia merugikan (-6). Ini mendukung dugaan bahwa sudut putih hasil rotasi baru merusak kalau tidak diikuti threshold. (3) x3 adalah satu-satunya preset yang melewati none (26 vs 23), tapi selisih 3 dari 58 baris ada di rentang noise. (4) Resize tidak menolong pada ukuran apa pun: 1200 menghasilkan 19, 1600 menghasilkan 18, 2000 menghasilkan 22 (none 23), tidak monoton, dan makin besar makin lambat (5.5 detik di 2000). Foto dev sudah kecil (sekitar 736 px lebar), jadi memperbesarnya tidak menambah informasi.
- Catatan metodologi: sudah ada belasan konfigurasi yang dicoba di 30 struk dev yang sama. Memilih yang terbaik dari semuanya cenderung terlalu optimis (winner's curse); di split test hasilnya biasanya turun. Jadi x3 hanya kandidat, bukan kesimpulan.
- Keputusan: default tetap none (api memakai {}). x3 dibawa sebagai kandidat ke evaluasi final (F5.3), di mana none dan kandidat dijalankan sekali di split test. KOREKSI (2026-12-04): kalimat 'resize dikeluarkan dari kandidat' di sini salah. x3-p6-no-crop memuat resize (kotak 1600x1600), grayscale, denoise, deskew, dan threshold; hanya crop yang mati. Preset tanpa resize dan tanpa crop (x5-no-resize-no-crop) belum dijalankan. Belum dijalankan: deskew dengan BORDER_REPLICATE (dikerjakan di entri berikutnya).
- Commit: <hash, isi setelah commit>

### 2026-12-04: rerun p5, p6, x3 (bukan uji BORDER_REPLICATE)

- Yang diubah: tidak ada. Tiga run berlabel '-replicate' dimaksudkan menguji deskew dengan BORDER_REPLICATE, tapi deskew.py masih memakai BORDER_CONSTANT (tidak ada parameter border_mode), dan log build Docker menunjukkan COPY app berstatus CACHED. Jadi ketiganya menjalankan kode yang sama dengan run sebelumnya.
- Hasil: p5 (20.0%, 20.0%, 15.4%), p6 (33.3%, 40.0%, 30.8%), dan x3 (40.0%, 46.7%, 53.8%) identik di semua kolom dengan run pertamanya. Hanya detik per struk berubah (p6 1.678 ke 2.000, x3 1.985 ke 2.228).
- Yang kuamati: (1) evaluasi deterministik: dengan kode dan preset sama, angka akurasi sama persis, jadi selisih antar preset bukan kebetulan antar run; sisa ketidakpastiannya berasal dari jumlah struk yang kecil (30 total, 15 tanggal, 13 merchant). (2) Waktu per struk berubah sampai 20% tanpa perubahan kode (beban komputer), jadi selisih waktu kecil tidak boleh dibaca sebagai efek langkah; hanya selisih besar (resize 2000: 5.5 detik) yang nyata.
- Keputusan: label '-replicate' dibiarkan sebagai catatan jujur (jangan dihapus). Uji BORDER_REPLICATE yang sebenarnya dijalankan setelah deskew.py diubah, dengan label baru p5-border-replicate, p6-border-replicate, x3-border-replicate.
- Commit: <hash, isi setelah commit>

### 2026-12-04: deskew dengan BORDER_REPLICATE (uji yang sebenarnya)

- Yang diubah: deskew.py. _rotate menerima parameter border_mode (default BORDER_CONSTANT, jadi estimasi sudut tidak berubah) dan step memakai BORDER_REPLICATE, sehingga sudut kanvas hasil rotasi mengulang piksel tepi, bukan putih 255. Log build: COPY app tidak lagi CACHED. pytest 150 lulus (pytest 8.3.4 di .venv).
- Hipotesis: sudut putih hasil rotasi membuat binarisasi bawaan Tesseract menganggap kertas berbayang sebagai tinta; tanpa sudut putih, deskew berhenti merusak.
- Perintah atau konfigurasi: eval.ps1 -Label <p5|p6|x3>-border-replicate -Preset <p5-deskew|p6-threshold|x3-p6-no-crop> -Split dev.
- Hasil (benar per kolom, jumlah dari 58):

| Preset | Kode lama (BORDER_CONSTANT) | Kode baru (BORDER_REPLICATE) |
| --- | --- | --- |
| p5-deskew | 6/30, 3/15, 2/13 = 11 | 10/30, 6/15, 3/13 = 19 |
| p6-threshold | 10/30, 6/15, 4/13 = 20 | 9/30, 6/15, 4/13 = 19 |
| x3-p6-no-crop | 12/30, 7/15, 7/13 = 26 | 12/30, 7/15, 6/13 = 25 |

- Yang kuamati: (1) p5 naik dari 11 ke 19 (+8), jauh di atas noise: hipotesis sudut putih terbukti. (2) p6 dan x3 berubah -1, yaitu noise: dengan threshold, sudut putih sudah dinetralkan, jadi perbaikan border tidak berpengaruh di sana. (3) REVISI kesimpulan ablation 2026-12-03: kenaikan +9 'adaptive threshold' sebagian besar adalah kompensasi bug border deskew. Dengan kode baru p5 = 19 dan p6 = 19, jadi threshold netral (total -1, tanggal 0, merchant +1). (4) Selisih per langkah, kumulatif, kode baru: resize -5, grayscale -1, denoise +4, crop -4, deskew +2, threshold 0. Leave-one-out dari p6 baru (19): tanpa crop 25 (+6), tanpa deskew 16 (deskew membantu +3). (5) Dugaan 'koreksi ganda' (crop lalu deskew) tidak didukung: begitu border benar, deskew membantu.
- Jawaban untuk M2: langkah yang paling membantu adalah denoise (+4 kumulatif), lalu deskew (+2 kumulatif, +3 leave-one-out). Langkah yang justru memperburuk: perspective crop (-4 kumulatif dan -6 leave-one-out, dua pengukuran searah), dan resize di semua ukuran yang dicoba (-1 sampai -5). Penyebab crop belum diketahui, karena bentuk hasil crop terlihat benar (r002, r006). Belum dijalankan: crop margin 0 dan perbandingan dump_text p3 versus p4.
- Keputusan: BORDER_REPLICATE dipertahankan (p5 +8, p6 dan x3 tidak berubah berarti). Default tetap none. Kandidat dengan kode baru: x3 (25 benar) melawan none (23); selisih 2, di bawah aturan minimal 3 sampai 4, jadi ini BUKAN bukti bahwa preprocessing membantu pada struk dev. x3 masih memuat resize yang terbukti merugikan sendirian, jadi x5-no-resize-no-crop (grayscale, denoise, deskew, threshold) dijalankan sekali: kalau hasilnya tidak lebih rendah dari x3 lebih dari 2 baris, pakai x5 sebagai kandidat (lebih sederhana dan lebih cepat). Kandidat dan none dijalankan sekali di split test pada F5.3, tanpa dipilih ulang setelah melihat angkanya.
- Catatan kecil: docstring deskew.step masih menulis 'The canvas grows so no corner is cut off'; perlu ditambah bahwa sudutnya diisi dengan mengulang piksel tepi, bukan putih.
- Commit: <hash, isi setelah commit>

### 2026-12-04: x5 tanpa resize dan tanpa crop

- Yang diubah: preset baru x5-no-resize-no-crop (grayscale, denoise, deskew dengan BORDER_REPLICATE, adaptive threshold). Aturan pemilihan kandidat ditetapkan sebelum run: pakai x5 kalau tidak lebih rendah dari x3 (25 benar) lebih dari 2 baris.
- Hasil: total 12/30 (40.0%), tanggal 6/15 (40.0%), merchant 5/13 (38.5%) = 23 benar dari 58. x3 = 25, none = 23 (11, 6, 6). 1.843 detik per struk (none 1.695, selisih di rentang noise waktu).
- Yang kuamati: x5 hanya 2 baris di bawah x3, jadi memenuhi aturan, dan resize memang tidak diperlukan. Tapi x5 sama dengan none dalam jumlah benar: total +1, tanggal sama, merchant -1. Pada struk dev yang sudah kecil dan bersih, preprocessing tidak menghasilkan perbaikan yang bisa dibedakan dari noise.
- Keputusan: kandidat untuk F5.3 adalah x5 (lebih sederhana dari x3). Default tetap none (api memakai {}). Di F5.3 none dan x5 dijalankan masing-masing satu kali di split test, dan hasilnya dilaporkan apa adanya walau x5 tidak lebih baik. Tidak ada percobaan preprocessing lagi di dev, supaya tidak makin menyesuaikan diri ke 30 struk yang sama.
- Commit: <hash, isi setelah commit>

### 2026-12-04: confidence per field (min kata pada field, dibatasi cek format)

- Yang diubah: confidence merchant, tanggal, total, dan tiap item tidak lagi 0.0. TesseractEngine mengembalikan baris dan kata (teks dan confidence 0-1, confidence negatif diabaikan), dengan raw_text = gabungan teks baris. Parser punya varian `*_with_source` yang juga mengembalikan baris dan rentang kata sumber; fungsi lama tidak berubah dan test memastikan hasilnya sama. Rumus: confidence = minimum confidence kata yang membentuk nilai itu (bukan seluruh baris), dibatasi 0.3 kalau format tidak valid (tanggal mustahil, total <= 0) atau merchant berasal dari fallback (bukan merek atau aturan header). Item memakai minimum dari semua baris yang berkontribusi dan ditandai `confidenceCalibrated: false`. Laporan kalibrasi (tiga bin kasar dan Brier) ditambahkan ke eval, hanya untuk split dev.
- Hipotesis: satu digit yang ragu menurunkan confidence field itu, sedangkan rata-rata per baris menutupinya. Cek format menangkap nilai yang mustahil.
- Perintah atau konfigurasi: pytest (157 lulus, 6 test baru di test_confidence.py); `docker compose up -d --build ocr`, lalu eval.ps1 -Label confidence-none -Preset none dan -Label confidence-x5 -Preset x5-no-resize-no-crop, split dev.
- Hasil: akurasi tidak berubah (none 36.7/40.0/46.2, x5 40.0/40.0/38.5). Kalibrasi dev:

| Preset | Field | Brier | Bin 0-0.33 (n, akurasi) | Bin 0.33-0.67 | Bin 0.67-1 |
| --- | --- | ---: | --- | --- | --- |
| none | Merchant | 0.181 | 11, 36.4% | 0 | 2, 100% |
| none | Tanggal | 0.066 | 8, 0.0% | 0 | 7, 85.7% |
| none | Total | 0.039 | 17, 0.0% | 1, 0.0% | 12, 91.7% |
| x5 | Merchant | 0.145 | 11, 27.3% | 0 | 2, 100% |
| x5 | Tanggal | 0.088 | 10, 10.0% | 1, 100% | 4, 100% |
| x5 | Total | 0.126 | 15, 6.7% | 2, 50.0% | 13, 76.9% |

- Yang kuamati: (1) Tanggal dan total memisahkan benar dari salah dengan baik. Kalau field di bawah 0.67 disorot, di none: tanggal menangkap 8 dari 9 yang salah dan 0 dari 6 yang benar ikut tersorot; total menangkap 18 dari 19 yang salah dan 0 dari 11 yang benar. Di x5: tanggal 9 dari 9 salah dan 2 dari 6 benar ikut; total 15 dari 18 salah dan 2 dari 12 benar ikut. (2) Merchant lemah: 11 dari 13 masuk bin terendah (rata-rata 0.23, hampir semuanya dibatasi 0.3 karena fallback). Menyorot di bawah 0.67 menangkap semua yang salah (7 dari 7 di none, 8 dari 8 di x5) tetapi juga 4 dari 6 yang benar (none) dan 3 dari 5 (x5), jadi lebih dari separuh yang benar ikut tersorot. Confidence merchant praktis hanya berarti 'cocok daftar merek atau bukan'; di dalam bin terendah akurasinya (36.4% dan 27.3%) tidak jauh dari akurasi keseluruhan. (3) Bin terendah total berisi 17 (none) dan 15 (x5) prediksi dengan rata-rata 0.01 dan 0.03: kemungkinan besar sebagian besar bukan 'confidence rendah' melainkan total kosong (None, confidence 0.0). Jadi pemisahan yang bagus itu sebagian hanya berarti 'tidak ada nilai'. Perlu dicek di .json atau errors.csv berapa yang None sebelum menyimpulkan lebih jauh. (4) Ada kegagalan yang tidak tertangkap: di x5, 3 dari 13 total di bin tertinggi salah (akurasi 76.9% padahal rata-rata confidence 0.91: terlalu percaya diri), dan di none 1 tanggal salah di bin tertinggi. Ini kasus digit salah baca dengan confidence tinggi yang sudah diperkirakan. (5) Brier none lebih rendah dari x5 untuk total (0.039 lawan 0.126), tapi selisih ini muncul dari 30 baris dan tidak mengubah pilihan kandidat (aturan sudah ditetapkan sebelumnya).
- Batas kesimpulan: n per field hanya 13-15 (satu struk = 7-8 poin di bin), bin hanya tiga, dan confidence item belum bisa dikalibrasi karena belum ada label item. Angka kalibrasi dibaca sebagai arah, bukan ukuran pasti. Merchant fallback selalu masuk bin terendah karena batas 0.3, jadi kalibrasi merchant sebagian ditentukan aturan, bukan confidence Tesseract.
- Keputusan: rumus tidak disetel ulang berdasarkan angka ini. Threshold LOW_CONFIDENCE_FIELD (F3.1 dan F3.3) sementara 0.5, bisa diubah lewat konfigurasi. Nilai ini berada di bin tengah yang kosong, jadi setara dengan batas 0.33 atau 0.67 pada data ini. Statusnya belum terbukti: aturan awal (menangkap sebagian besar yang salah dengan paling banyak separuh yang benar ikut tersorot) terpenuhi untuk tanggal dan total di dua preset, tidak terpenuhi untuk merchant (67% dan 60% yang benar ikut tersorot). Akibatnya UI review akan menyorot merchant jauh lebih sering dari tanggal dan total; itu diterima karena akurasi merchant memang hanya 38-46%. Total kosong (None) sebaiknya diperlakukan sebagai 'wajib diisi', bukan 'confidence rendah'. Jangan menyentuh split test untuk menyetel threshold.
- Catatan operasional: `eval.ps1` memakai `docker compose exec`, yaitu container yang sudah berjalan. `docker compose build` saja tidak mengganti container; pakai `docker compose up -d --build ocr`. Dua run pertama hari ini tanpa langkah itu memakai kode lama (laporan tidak punya bagian kalibrasi); file eval-results berlabel confidence-* bertanda waktu 11:55-12:15 berasal dari kode lama dan diabaikan.
- Commit: <hash, isi setelah commit>

### 2026-12-05: aturan validasi (F3.1)

- Yang diubah: tujuh aturan di `api/src/modules/validation/rules/` sebagai fungsi murni (menerima receipt, item, field OCR, dan `now`), registry di `validation.service.ts`, semua ambang di `validation.config.ts`. Warnings dihitung saat `GET /receipts/:id` dibaca dan oleh worker setelah menyimpan; hasilnya tidak disimpan. Error memblokir Confirm (dipakai di F3.2), warning hanya disorot.
- Hipotesis: salah baca OCR yang tampak benar (total 4.750.000 padahal 47.500, tanggal 2028 padahal 2026) bisa ditangkap oleh aturan kewajaran, tanpa perlu confidence.
- Perintah atau konfigurasi: `npm test`, `npx tsc --noEmit`, `npm run lint` di `api/`. Tes ditulis dulu dan gagal karena aturan masih stub, lalu aturan diisi sampai hijau.
- Hasil: 56 tes lulus di 7 file, 25 di antaranya tes validasi; `tsc` dan `eslint --max-warnings=0` bersih. Lint sempat menemukan satu type assertion yang tidak perlu di `low-confidence-field.rule.ts` dan sudah dihapus.
- Nilai ambang dan alasannya:
  - `TOTAL_ITEMS_ROUNDING_TOLERANCE = 100` rupiah: menutup pembulatan ke 100 terdekat (selisih paling besar 50). Diskon, PPN, service charge, dan voucher sengaja tidak ditoleransi di v1, jadi struk sah dengan diskon bisa kena error ini dan harus dibereskan user di layar review (F3.2).
  - `MAXIMUM_TOTAL = 50_000_000`: batas wajar untuk struk belanja pribadi; di atasnya hanya warning.
  - `MAXIMUM_AGE_DAYS = 730`: sesuai SPEC (dua tahun), warning.
  - `FUTURE_TOLERANCE_HOURS = 9`: tanggal disimpan sebagai tengah malam UTC (`@db.Date`). Tanpa margin, struk bertanggal hari ini di Indonesia (UTC+7 sampai +9) terbaca 'masa depan' selama 7 sampai 9 jam dan Confirm terblokir. Ada tes khusus untuk kasus ini.
  - `CONFIDENCE_THRESHOLD = 0.5`: sementara, belum terbukti (lihat entri confidence per field).
- Keputusan desain: (1) item kosong atau total `null` melewati `TOTAL_ITEMS_MISMATCH`, karena parser item sering melewatkan baris; jumlah item yang lebih kecil dari total belum tentu salah baca. (2) Total `null` dianggap wajib diisi dan dilaporkan oleh `TOTAL_NON_POSITIVE`; tanpa itu struk tanpa total lolos semua aturan. (3) Tanggal `null` tidak diperiksa (OCR sering kosong), merchant kosong hanya warning. (4) `DATE_TOO_OLD` membandingkan dalam milidetik supaya tepat di batas lolos. (5) `LOW_CONFIDENCE_FIELD` hanya untuk merchant, tanggal, dan total yang punya nilai; confidence item tidak dipakai karena belum terkalibrasi.
- Batas yang diketahui: (1) setelah user mengoreksi field di F3.2, `LOW_CONFIDENCE_FIELD` masih memakai confidence OCR lama; putuskan apakah dilewati untuk field yang punya Correction. (2) Error item-total harus bisa dibereskan user lewat PATCH atau PUT items, kalau tidak struk dengan diskon tidak pernah bisa dikonfirmasi. (3) Toleransi 100 belum diuji pada struk nyata selain cek manual di bawah.
- Cek manual (r002 dan r006 dari split dev, lewat `POST /receipts` lalu `GET /receipts/:id` pada stack Docker): r002 menghasilkan `DATE_IN_FUTURE` (tanggal terbaca 2028-01-08, error), `TOTAL_ITEMS_MISMATCH` (jumlah item 1128125 vs total 1495000, error), dan `LOW_CONFIDENCE_FIELD` untuk `merchantName` ('KAKKON JAPANESE', salah baca) dan `totalAmount`. r006 menghasilkan `TOTAL_NON_POSITIVE` ('Total is missing', error, karena OCR tidak membaca total) dan `LOW_CONFIDENCE_FIELD` untuk `merchantName` ('GACOAN', fallback); tidak ada warning tanggal karena tanggal null tidak diperiksa, dan tidak ada `TOTAL_ITEMS_MISMATCH` karena item kosong dan total null melewati aturan itu. Semua sesuai rancangan. r019 tidak diuji; batas toleransi 100 hanya diuji lewat tes unit.
- Yang kuamati dari cek manual: (1) pada r002 selisih item dan total 366875 (jumlah item lebih kecil dari total). Dari angka ini tidak bisa dibedakan apakah item hilang atau total salah baca, jadi `TOTAL_ITEMS_MISMATCH` pada struk dengan item terbaca sebagian bisa menyala walau yang salah adalah item; user perlu melihat daftar item dan total di layar review (F3.2). (2) Total `null` (r006) memang tertangkap karena dianggap wajib; tanpa keputusan itu r006 lolos semua aturan kecuali confidence merchant. (3) Tanggal `null` tidak diperiksa, jadi struk tanpa tanggal tidak mendapat warning apa pun; pertimbangkan apakah ini perlu aturan di sprint berikutnya (data dev: 8 dari 15 tanggal kosong). (4) Upload API memakai field multipart `file`, dan port host API di mesin ini 3001 (`API_HOST_PORT`).
- Commit: <hash, isi setelah commit>

### 2026-12-13: PaddleOCR melawan Tesseract (F4.4), sebelum kotak teks digabung jadi baris

- Yang diubah: PaddleOcrEngine (lazy load, profile `paddle`, service `ocr-paddle`). `eval.ps1` dan `dump_text.ps1` memilih service sesuai engine. Image Paddle butuh `libgl1`, `libglib2.0-0`, dan `libgomp1`; tanpa itu `import cv2` gagal dengan `libGL.so.1` (paddleocr 2.9.1 menarik opencv-python non-headless).
- Hipotesis: PaddleOCR (deteksi PP-OCRv3, rekognisi PP-OCRv4, bahasa en) membaca foto struk lebih baik daripada Tesseract ind+eng.
- Perintah atau konfigurasi: `eval.ps1 -Label <engine>-<preset> -Engine <engine> -Preset <x5-no-resize-no-crop atau none> -Split dev`. Split test tidak disentuh.
- Hasil (benar per kolom, split dev):

| Engine | Preset | Total | Tanggal | Merchant | Detik (median) |
| --- | --- | --- | --- | --- | ---: |
| tesseract | x5 | 12/30 | 6/15 | 5/13 | 1.010 |
| paddleocr | x5 | 0/30 | 7/15 | 6/13 | 3.174 |
| tesseract | none | 11/30 | 6/15 | 6/13 | 1.160 |
| paddleocr | none | 0/30 | 8/15 | 7/13 | 3.290 |

- Yang kuamati: (1) Dua run Tesseract identik dengan run sebelumnya, jadi perubahan F4.4 tidak mengubah jalur Tesseract. (2) Total Paddle 0/30 di kedua preset: kolom `predicted` di errors.csv kosong untuk semua struk dan confidence total 0.00 di 30 struk. Parser tidak menemukan nominal sama sekali, jadi ini bukan salah baca. Dugaan: Paddle mengembalikan satu baris per kotak teks, sehingga label TOTAL (kiri) dan nominalnya (kanan) menjadi dua baris terpisah, sedangkan `parse_total` mensyaratkan keduanya ada di satu baris. Tesseract dengan psm 6 sudah mengelompokkan per baris. Dugaan ini terbukti lewat `eval.dump_text cord_0001.png --preset none` (total diharapkan 85000): Paddle mengeluarkan '85,000' dan 'TOTAL' sebagai dua baris terpisah, dan nominal muncul sebelum labelnya karena y-min kotak nominal sedikit lebih kecil; Tesseract mengeluarkan satu baris 'TOTAL 85, 000'. Jadi angka 0% mengukur cara baris dibentuk, bukan kemampuan baca Paddle. Brier total 0.000 di Paddle adalah artefak (semua prediksi kosong), bukan kalibrasi yang bagus. (3) Tanggal dan merchant Paddle lebih tinggi 1 sampai 2 struk (none: 8 lawan 6 dari 15, 7 lawan 6 dari 13; x5: 7 lawan 6, 6 lawan 5). Itu di bawah batas 3 sampai 4 struk, jadi belum terbukti. (4) Paddle sekitar 3 kali lebih lambat (median 3.2 sampai 3.3 detik lawan 1.0 sampai 1.2). Pada satu struk langkah rekognisi memakan 43 detik (x5) dan 31 detik (none), jadi ada ekor lambat yang tidak terlihat di median. (5) Preprocessing x5 tidak membantu Paddle: none sama atau lebih baik 1 struk, di rentang noise. (6) Model Paddle diunduh saat pertama dipakai ke dalam container (bukan ke image), dan unduhan pertama sempat gagal 2 kali karena DNS sebelum berhasil.
- Keputusan: angka total Paddle tidak dipakai sebagai kesimpulan perbandingan. Langkah berikutnya: gabungkan kotak yang sebaris di PaddleOcrEngine (toleransi berdasarkan tinggi kotak, bukan y persis), jalankan ulang dua run Paddle, dan catat sebagai baris baru (baris di atas tetap).
- Commit: <hash, isi setelah commit>

### 2026-12-13: PaddleOCR setelah kotak teks digabung jadi baris (F4.4)

- Yang diubah: `PaddleOcrEngine._parse_lines` menggabungkan kotak yang sebaris. Kotak diurutkan menurut titik tengah vertikal; kotak baru memulai baris baru bila titik tengahnya lebih dari setengah median tinggi kotak di bawah kotak pertama baris itu. Dalam satu baris kata diurutkan dari kiri ke kanan dan setiap kata tetap membawa confidence kotaknya; confidence total adalah rata-rata semua kata. Tiga tes baru (penggabungan label dan nominal, jitter vertikal, baris berbeda tetap terpisah): pytest 166 lolos, 1 dilewati.
- Hipotesis: setelah baris dibentuk seperti Tesseract, parser menemukan TOTAL dan nominalnya, sehingga total Paddle tidak lagi 0.
- Perintah atau konfigurasi: sama seperti entri sebelumnya, label `paddleocr-x5-rows` dan `paddleocr-none-rows`. Aturan penggabungan ditulis satu kali, tidak disetel berulang di dev. Split test tidak disentuh. Perbaikan ini muncul setelah aku melihat angka dev, jadi angka dev bukan lagi bukti yang sepenuhnya independen.
- Hasil (split dev, Failures 0 di keempat run):

| Engine | Preset | Total | Tanggal | Merchant | Detik (median) |
| --- | --- | --- | --- | --- | ---: |
| tesseract | x5 | 12/30 (40.0%) | 6/15 | 5/13 | 1.010 |
| paddleocr | x5 | 19/30 (63.3%) | 7/15 | 8/13 | 4.908 |
| tesseract | none | 11/30 (36.7%) | 6/15 | 6/13 | 1.160 |
| paddleocr | none | 22/30 (73.3%) | 8/15 | 8/13 | 3.523 |

- Yang kuamati: (1) Dugaan penyebab terbukti dan perbaikannya bekerja: `cord_0001` sekarang menghasilkan 'TOTAL 85,000' dan item bersama harganya dalam satu baris, dan total Paddle naik dari 0/30 ke 19/30 (x5) dan 22/30 (none). (2) Total adalah satu-satunya selisih yang jelas: Paddle unggul 7 struk (x5) dan 11 struk (none) dari 30, di atas batas 3 sampai 4 struk. Merchant unggul 3 (x5) dan 2 (none) dari 13, di batas atau di bawahnya. Tanggal unggul 1 sampai 2 dari 15, di rentang noise. (3) Tanggal: 7 dari 15 struk berlabel jatuh di bin confidence terendah dengan akurasi 0% di keempat run Paddle (kemungkinan besar tanpa tanggal terdeteksi, belum dicek di errors.csv); Tesseract punya 8 (none) dan 10 (x5) di bin yang sama. Sebabnya belum diselidiki dan mungkin di parser atau data, bukan di engine. (4) Preprocessing x5 merugikan Paddle: total 19 lawan 22 (selisih 3, di batas), tanggal 7 lawan 8; dugaannya binarisasi tidak berguna untuk model jaringan saraf. Preset yang kupilih sebagai kandidat F5.3 (x5) ditetapkan untuk Tesseract; kalau Paddle kelak dipakai, presetnya perlu keputusan sendiri. (5) Paddle sekitar 3 kali lebih lambat dari Tesseract pada run none (3.5 lawan 1.2 detik). Angka 4.908 di run x5 tidak dipakai: 55% di atas run x5 sebelum penggabungan baris tanpa sebab yang terbukti. Satu struk dengan 61 kotak memakan 36 detik di tahap rekognisi (run none). (6) Brier total Paddle (0.132 dan 0.067) tidak sebanding dengan Tesseract (0.126 dan 0.039): Paddle memberi confidence per baris yang dipakai ulang untuk semua kata, Tesseract per kata. Tidak dipakai untuk perbandingan.
- Batasan: n kecil (30, 15, 13); belum diuji pada split test; baris yang miring bisa terbelah bila kemiringan melebihi setengah tinggi kotak; tes baru belum menutup arah kebalikan (kotak nominal dengan y-min lebih kecil daripada labelnya), kasus itu hanya terbukti lewat dump_text `cord_0001`.
- Keputusan: Paddle masuk sebagai engine opsional (default tetap Tesseract). Perbandingan memakai angka dev di atas dengan batasannya. Jangan menjadikan Paddle default sebelum ada evaluasi di split test dan keputusan soal kecepatan.
- Commit: cc31db0 (F4.4 di-merge ke main)

### 2026-12-15: klasifikasi kategori (F4.5): aturan, model, dan hybrid

- Yang diubah: `ocr/ml/train_category.py` (TF-IDF karakter 2 sampai 4 + LogisticRegression dengan `class_weight="balanced"`), endpoint `POST /category/predict`, ekspor kata kunci ke `ocr/ml/keywords.json`, dan `CATEGORY_STRATEGY=rules|model|hybrid` di api (default `rules`). Strategi `hybrid` (aturan dulu, model hanya bila aturan tidak menemukan kata kunci) ditambahkan setelah melihat hasil pertama, jadi sifatnya post hoc.
- Data: `data/category_labels.csv`, 392 baris: 278 nama item CORD, 21 nama merchant, 93 baris sintetis. Label dan baris sintetis dibuat oleh Claude dari arti teks (bukan dari keluaran `categorize()`), 22 baris yang tidak jelas dihapus. Label ini bukan buatanku; kalau nanti kutinjau, tanggal dan hasil tinjauan dicatat di entri berikutnya.
- Hipotesis: model teks karakter mengenali kategori lebih baik daripada daftar kata kunci, terutama untuk nama item berbahasa Inggris atau singkatan.
- Perintah atau konfigurasi: `docker compose exec ocr python ml/train_category.py`; seed 42; split 20% stratified (79 baris uji); cross-validation 5 lipat x 10 ulangan (50 fold) dengan fold yang sama untuk ketiga prediktor.
- Hasil (cross-validation 50 fold):

| Prediktor | Macro-F1 | Akurasi |
| --- | --- | --- |
| Aturan kata kunci | 0,455 ± 0,072 | 0,253 |
| TF-IDF + LogisticRegression | 0,377 ± 0,083 | 0,782 |
| Hybrid (post hoc) | 0,563 ± 0,072 | 0,836 |

  Selisih macro-F1 model dikurangi aturan: -0,078, model menang di 12 dari 50 fold. Hybrid dikurangi aturan: +0,108, menang di 50 dari 50 fold. Pada split uji tunggal (79 baris): selalu menebak makanan 0,734 akurasi dan 0,121 macro-F1; model 0,810 dan 0,522; hybrid 0,835 dan 0,618; aturan pada seluruh 392 baris 0,253 dan 0,480.
- Yang kuamati: (1) Aturan hanya mengenali sekitar 14,5% baris makanan (recall makanan 0,145): hampir semua baris makanan jatuh ke Lainnya, karena kata kunci berbahasa Indonesia sedangkan banyak nama item CORD berbahasa Inggris atau singkatan. Ini kelemahan aturan itu sendiri, bukan hanya pembanding. (2) Akurasi menyesatkan: menebak makanan untuk semua baris sudah 0,734 pada split uji, jadi akurasi model 0,810 hanya sekitar 8 poin di atasnya. (3) Split uji tunggal terlalu menguntungkan model (macro-F1 0,522 di sana, 0,377 di cross-validation); tiap kategori kecil hanya punya 3 sampai 4 baris uji. (4) Model hampir tidak belajar kategori minoritas, recall rata-rata di cross-validation: Belanja Harian 0,005, Kesehatan 0,135, Lainnya 0,000, Transportasi 0,387, Tagihan 0,467, Hiburan 0,535, Makanan 0,974. Aturan lebih baik di semua kategori non-makanan kecuali Hiburan. (5) Hybrid memperbaiki recall Belanja Harian (0,41), Transportasi (0,81), Tagihan (0,68), Hiburan (0,62), dan Makanan (0,97), tapi Lainnya tetap 0,00. Recall Lainnya 0,90 milik aturan hanya karena Lainnya adalah fallback-nya, dan hybrid menimpa fallback itu. Lainnya terlalu heterogen (pajak, pakaian, lilin) untuk dipelajari dari 20 baris. (6) Baris sintetis menguntungkan aturan: akurasi aturan 0,538 pada baris sintetis lawan 0,164 pada baris nyata (seluruh data). (7) Hampir semua baris nyata adalah makanan, jadi akurasi baris nyata model (0,95) pada dasarnya sama dengan menebak makanan.
- Batasan: label dibuat oleh Claude; hanya 3 sampai 4 baris uji per kategori kecil; kembaran hampir sama ('Thai Tea', 'THAI TEA', 'Thai Iced T.') belum dibersihkan, hanya duplikat persis yang dibuang; hybrid dipilih setelah melihat hasil di data yang sama sehingga angkanya optimistis; model yang disimpan dilatih pada 392 baris termasuk baris uji; belum diuji pada struk baru; di api satu panggilan HTTP per item tanpa batas waktu.
- Keputusan: default tetap `rules`. `hybrid` tersedia sebagai opsi eksperimen dan tidak dijadikan default sebelum dikonfirmasi pada sekitar 50 baris dari struk nyata yang tidak dipakai melatih atau memilih. Daftar kata kunci tidak diubah selama eksperimen; memperluas kata kunci Makanan & Minuman (nama Inggris) adalah pekerjaan terpisah dan harus diukur ulang.
- Commit: PR feat/category-classifier (F4.5)

## Kegagalan berulang

Isi saat kamu menemukan pola di `errors.csv`. Tiga sampai lima penyebab terbanyak akan jadi bagian 'Error analysis' di `docs/EVALUATION.md`.

| Penyebab | Contoh struk | Seberapa sering | Yang sudah dicoba | Hasilnya |
| --- | --- | --- | --- | --- |
| Kertas thermal pudar | | | | |
| Lipatan atau kerutan | | | | |
| Bayangan | | | | |
| Pantulan cahaya | | | | |
| Font sangat kecil | | | | |
| Foto miring | | | | |
| TUNAI atau KEMBALI tertukar dengan total | | | | |

## Cek konsistensi label

- Tanggal relabel 5 struk acak:
- Jumlah jawaban yang berbeda dari label pertama:
- Aturan di `docs/LABELING.md` yang diperjelas karena itu:

## Pertanyaan terbuka

- (tulis hal yang belum kamu pahami atau ingin diuji nanti)

## Bahan untuk README

Isi sambil jalan, lalu rapikan menjadi tulisanmu sendiri di akhir.

- Satu hal yang tidak berjalan seperti rencana, dan apa yang kuubah:
- Keputusan penting dan alasannya (pilihan, alternatif, alasan, biayanya):
- Temuan yang mengejutkan:
- Langkah yang malah memperburuk hasil, dan dugaan penyebabnya:

## Log pelabelan

### 2026-11-26: label 25 struk sendiri

- Yang diubah: menambah `r001`–`r025` ke `data/ground_truth.csv`. Split struk sendiri 15 dev dan 10 test, jadi gabungan dengan CORD tepat 30 dev dan 20 test.
- Split `test` struk sendiri: `r002`, `r004`, `r009`, `r011`, `r013`, `r015`, `r017`, `r019`, `r021`, `r023`. Dipilih sebelum ada hasil OCR apa pun untuk struk sendiri, supaya `test` berisi campuran struk kusut, miring, bayangan, dan satu minimarket. Dua struk Mie Gacoan (`r006`, `r008`) sengaja sama-sama di `dev`.
- Label dibuat dari bacaan foto oleh Claude, bukan dari keluaran OCR, tapi **belum kuverifikasi ke kertas atau foto asli**. Verifikasi dulu sebelum menjalankan eval.
- Keputusan pelabelan baru ditulis di `docs/LABELING.md`.
- `full_text` belum diisi untuk struk mana pun. Perlu sekitar 10 struk, ditranskripsi dari kertas.
- Run `eval-results/20261125-181033-baseline` memakai split `test` (baris CORD saja, 10 struk) dengan hasil total 0% karena parser belum ada. Dicatat supaya jujur di README, dan `test` sebaiknya tidak dijalankan lagi sampai evaluasi final.
- Yang perlu dicek ulang: jumlah item `r019` (aku hitung 108.800, total tercetak 108.500), tanggal `r011` (`6/4/23`, dibaca 6 April 2023), `r024` (merchant sengaja kosong karena logo memuat beberapa merek), dan `r017` (dilabeli `RAMEN1`, tapi header menulis `RAMEN1 OP SEMARANG`, jadi kemiripan merchant bisa di bawah ambang 0,8).

### 2026-11-28: tukar split karena kasus uji memakai struk test

- Masalah: kasus uji parser dibuat dari r002, r004, r009, dan r011, yang saat itu ada di split test. Teks dan jawabannya sudah dipakai untuk menyusun aturan, jadi split test terkontaminasi.
- Tindakan: r002, r004, r009, r011 dipindah ke dev. Empat struk dev yang belum pernah kulihat teks OCR-nya dipilih acak dengan Get-Random dan dipindah ke test: <r... r... r... r...>.
- Split test struk sendiri sekarang: <daftar 10 struk>.
- Dampak: belum pernah ada hasil evaluasi test untuk struk sendiri, jadi tidak ada angka yang terkontaminasi. Run test 2026-11-25 hanya memuat baris CORD dan hasilnya kosong.
- Pelajaran: kasus uji dan aturan parser hanya dibuat dari struk dev. Ini perlu disebut di docs/EVALUATION.md.


## 2026-12-14: category check
Valid rows: 392
  Makanan & Minuman     289
  Transportasi           17
  Belanja Harian         17
  Kesehatan              17
  Hiburan                16
  Tagihan                16
  Lainnya                20
Test split at 20%: about 78 rows (one row is about 1.3 points)