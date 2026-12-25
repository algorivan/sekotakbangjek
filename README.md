# SEKOTAK BANG JEK (`sekotakbangjek`)

Game party multiplayer interaktif bergaya **Jackbox Party Pack** dengan nuansa **Retro Y2K Warnet Billing & TV Tabung (CRT)** serta konteks budaya pop, meme, dan tren lokal Indonesia periode **2000–2026**.

## 3 Mini-Game dalam 1 Lobby (+ Mode Marathon)

1. **BACOTAN** *(ala Quiplash)* — Adu jawaban kocak/pedas 1v1 + bonus **SAPU BERSIH! (+500)** + Babak Final **BACOTAN PAMUNGKAS (2X)** dengan medali Emas/Perak/Perunggu.
2. **NGIBUL** *(ala Fibbage)* — Fakta/berita viral asli Indonesia 2000–2026 yang disensor. Tulis hoaks meyakinkan untuk menipu teman (+500/korban), tebak fakta asli (+1000), dan kasih tombol **NGAKAK (+250)**. Menggunakan **normalisasi slang Indonesia** agar variasi ejaan slang dari fakta asli otomatis terdeteksi.
3. **LINIMASA** — Kuis kronologi tren 2000–2026: Ronde 1 geser slider tahun + bonus kecepatan, Ronde 2 urutkan *"Mana Duluan?"*, Ronde 3 **TARUHAN ALL-IN (0%–100%)**.

## Fitur Utama

- **Mode Layar Hybrid**: Pilih **Layar TV/Host + HP Controller** (lengkap dengan QR Code scan-to-join) atau **Mode All-in-One** (main langsung di layar perangkat masing-masing tanpa share screen).
- **2–8 Pemain Aktif + Penonton (Audience) Tak Terbatas + 6 Smart Bot Berpersona Lokal** (`AnakWarnet07`, `SiskaJaksel`, `OmKaskus`, `AdminLambe`, `GenZNgab`, `BuzzerOtw`).
- **100% Guest + Auto-Reconnect**: Masuk pakai 4 huruf Room Code & `sessionToken` lokal, pilih **12 Preset Avatar Lokal Y2K** atau **Gambar Bebas** di canvas HP.
- **Kontrol Konten & Era**: Filter era (`All`, `2000–2009`, `2010–2019`, `2020–2026`), **Custom Prompt Builder** (Export/Import JSON), dan toggle **Mode Pedas (Dewasa / tanpa sensor kata)** vs **Mode Aman (Sensor Kantor via `indonesian-badwords`)**.
- **Sound Library MyInstants Indonesia**: Integrasi SFX game & **Soundboard Live 16 Tombol** dari [MyInstants Indonesia](https://www.myinstants.com/id/index/id/) via proxy caching `/api/sfx/:id` dengan fallback Web Audio API otomatis.

## Menjalankan Lokal

```bash
npm install
npm run sync:slang   # opsional: perbarui indeks slang dari repo MIT open-source
npm run dev          # jalankan server (:8080) & Vite client (:5173)
```

Atau jalankan production bundle tunggal pada port `8080`:

```bash
npm run build
npm start
```

## Pengujian & Verifikasi

```bash
npm run typecheck
npm test
npm run build
```

## Deploy ke Google Cloud Run & GitHub Actions

Repository ini sudah dilengkapi `.github/workflows/ci.yml` dan `.github/workflows/deploy-cloudrun.yml`.
Untuk mengaktifkan deploy otomatis ke **Google Cloud Run** (`asia-southeast2` Jakarta) tiap kali push ke `main`, tambahkan GitHub Actions Secrets berikut di `Settings → Secrets and variables → Actions`:

- `GCP_PROJECT_ID` — ID proyek Google Cloud Anda.
- **Opsi 1 (Direkomendasikan — Workload Identity Federation)**:
  - `GCP_WORKLOAD_IDENTITY_PROVIDER`
  - `GCP_SERVICE_ACCOUNT`
- **Opsi 2 (Service Account JSON)**:
  - `GCP_SA_KEY`

> **Catatan Socket.IO di Cloud Run**: Workflow memakai `--session-affinity --timeout=3600 --max-instances=1` agar koneksi WebSocket panjang stabil dan seluruh pemain dalam satu Room Code terhubung ke instance yang sama.

## Atribusi Bahasa & Audio

Lihat [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) untuk daftar lengkap sumber MIT open-source (`louisowen6/NLP_bahasa_resources`, `haryoa/indo-collex`, `ardha27/humanizer-id`, `drizki/indonesian-badwords`, `RioChndr/jaksel-language`).
