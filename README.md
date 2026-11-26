# SemiAutomatic-Issue-Response (SIGAP)

Implementasi awal SIGAP untuk pilot isu Telkom University (kasus: polemik wisuda di dalam tenda).
Enam lapis: pengumpulan data multimodal, analyzer isu, pemetaan stakeholder, knowledge graph konteks,
agen rekomendasi berbasis retrieval dengan sitasi, dan review manusia dengan audit trail.

Sistem ini **hanya membaca** media sosial dan **hanya memberi rekomendasi**. Tidak ada posting otomatis.

## Yang benar-benar berjalan di versi Vercel ini

| Lapis | Status |
|---|---|
| Brand24 | Live lewat API resmi (`api-data.brand24.com`, header `X-Api-Key`): `daily-metrics`, `most-followers`, `mentions/count` per isu, dan daftar `mentions` |
| Instagram | Live lewat Instagram Graph API: `ig_hashtag_search` → `recent_media` |
| YouTube | Live lewat YouTube Data API v3: `search.list` + `commentThreads` |
| Portal berita | Live lewat Google News RSS, tanpa kunci |
| X, TikTok | Lewat Brand24 (API langsung X berbayar; TikTok Research API terbatas) |
| ASR video, OCR gambar | **Belum**: butuh worker di server sendiri (Whisper, PaddleOCR) |
| Analyzer | Kamus kata bahasa Indonesia (pengganti sementara IndoBERT); label sentimen Brand24 dipakai bila ada |
| Knowledge graph | `data/kg.json` (9 dokumen contoh, edit sesuai SK/SOP asli) |
| Agen LLM | Groq atau API lain yang kompatibel OpenAI; setiap sitasi diperiksa terhadap dokumen yang di-retrieve |
| Audit trail | Tersimpan di browser (localStorage). Untuk dipakai bersama tim perlu database (lihat Rencana) |

Tanpa kunci API apa pun, aplikasi tetap jalan dengan data demo, dan tombol "Ambil data live" mengambil berita dari Google News.

## Deploy ke Vercel

1. Vercel → **Add New → Project** → import repo `kemaswiharja/SemiAutomatic-Issue-Response`.
2. Framework preset: **Other**. Build command dan output directory dikosongkan.
3. **Settings → Environment Variables**: isi variabel dari `.env.example` yang dibutuhkan, lalu **Redeploy**.

### Environment variables

| Variabel | Wajib? | Keterangan |
|---|---|---|
| `ACCESS_CODE` | Disarankan | Kode yang harus dimasukkan pengguna sebelum memanggil API. Tanpa ini siapa pun yang tahu URL bisa memakai kuota Brand24/LLM Abang |
| `QUERY` | Tidak | Kata kunci default |
| `BRAND24_API_KEY`, `BRAND24_PROJECT_ID` | Untuk Brand24 | Kunci dari app.brand24.com (akses API: paket Business + add-on, atau Enterprise). Project ID ada di URL proyek |
| `BRAND24_DAYS` | Tidak | Rentang hari, maks. 31 (default 14) |
| `BRAND24_SEARCH` | Tidak | Filter tambahan dengan sintaks panel Brand24, misalnya `tenda {OR} wisuda` |
| `IG_ACCESS_TOKEN`, `IG_USER_ID` | Untuk Instagram | Token akun Instagram Business/Creator yang tersambung ke Facebook Page; aplikasi Meta harus lolos App Review untuk *Instagram Public Content Access* |
| `IG_HASHTAGS` | Tidak | Dipisah koma, tanpa `#`. Ingat batas 30 hashtag unik per 7 hari |
| `YOUTUBE_API_KEY` | Untuk YouTube | Dari Google Cloud Console, aktifkan YouTube Data API v3 |
| `GROQ_API_KEY` | Untuk agen LLM | Atau `LLM_API_KEY` + `LLM_BASE_URL` untuk penyedia lain |
| `LLM_MODEL` | Tidak | Default `llama-3.3-70b-versatile` |

## Batasan yang perlu diketahui

- **Instagram**: `recent_media` hanya mengembalikan media publik 24 jam terakhir, dan username pengunggah tidak dibagikan. Ambil data rutin, atau andalkan Brand24 untuk Instagram.
- **Brand24**: field daftar mention dipetakan secara defensif (`text`/`content`/`title`, `author`, `date`, `sentiment`). Bila Brand24 mengembalikan nama field lain, sesuaikan di `api/_connectors.js`. Status setiap konektor ditampilkan di panel Sumber data.
- **Vercel**: fungsi berhenti setelah 60 detik dan tidak bisa menjalankan Whisper, PaddleOCR, model IndoBERT, atau Neo4j.
- **Privasi**: nama akun individu disamarkan (hash) sebelum sampai ke dasbor; nama media tetap ditampilkan.

## Pengembangan lokal

```bash
node tests/run.js                 # 12 tes fungsi server, API eksternal ditiru
MOCK=1 node tests/devserver.js    # buka http://localhost:8787 (API tiruan)
node tests/devserver.js           # memakai kunci di environment
```

Tidak ada dependensi npm.

## Struktur

```
index.html, app.js      Dasbor enam lapis
data/demo.json          Data sintetis kasus wisuda di tenda
data/kg.json            Dokumen knowledge graph (contoh)
api/collect.js          Menjalankan semua konektor, normalisasi, klasifikasi
api/recommend.js        Agen RAG + pemeriksa sitasi
api/status.js           Konektor mana yang aktif (tanpa membuka nilai rahasia)
api/_connectors.js      Brand24, Instagram, YouTube, Google News
api/_lib.js             Klasifikasi, pseudonimisasi, kode akses
```

## Rencana ke sistem penuh

Server sendiri (Ubuntu + Docker): PostgreSQL + pgvector (unggahan, audit trail bersama, embedding),
Redis + Celery (penjadwalan konektor), faster-whisper + ffmpeg (ASR), PaddleOCR (OCR),
model IndoBERT (sentimen, sikap, emosi), Neo4j atau Apache AGE (knowledge graph), dan Keycloak (peran Humas/pimpinan/Ilkom).
