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
- Dugaan penyebab (belum diverifikasi): (a) resize ke kotak 1600x1600 menyusutkan struk panjang dan sempit sampai teks terlalu kecil, sedangkan docstring menyarankan mengunci lebar saja dengan tinggi sangat besar; (b) deskew sebaiknya memakai tepi replikasi, bukan putih; (c) crop memotong bagian atas atau bawah struk yang kertasnya tidak terdeteksi penuh. Tes sintetis di test_preprocess_steps.py lulus semua, jadi langkah bekerja di gambar sintetis tapi belum tentu di foto nyata.
- Keputusan: hasil dicatat apa adanya, termasuk langkah yang gagal. Belum ada preset yang dipilih sebagai default; none tetap yang terbaik. Percobaan lanjutan sebelum memilih: (1) lihat gambar hasil p1, p4, p5 lewat /ocr/preprocess untuk r001, r002, r006, r009; (2) resize lebar saja (width 1600, height sangat besar); (3) deskew dengan BORDER_REPLICATE; (4) preset tanpa deskew dan preset tanpa crop sebagai ablation leave-one-out; (5) grid kecil blockSize dan C untuk threshold. Semua diukur di dev saja.
- Commit: <hash, isi setelah commit>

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
