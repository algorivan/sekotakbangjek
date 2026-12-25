# SEKOTAK BANG JEK (`sekotakbangjek`)

🎮 **Main Live Online (GitHub Pages):** https://algorivan.me/sekotakbangjek/

Game party multiplayer interaktif bergaya **Jackbox Party Pack** dengan nuansa **Retro Y2K Warnet Billing & TV Tabung (CRT)** serta konteks budaya pop, meme, dan tren lokal Indonesia periode **2000–2026**.

## 3 Mini-Game dalam 1 Lobby (+ Mode Marathon)

1. **BACOTAN** *(ala Quiplash)* — Adu jawaban kocak/pedas 1v1 + bonus **SAPU BERSIH! (+500)** + Babak Final **BACOTAN PAMUNGKAS (2X)** dengan medali Emas/Perak/Perunggu.
2. **NGIBUL** *(ala Fibbage)* — Fakta/berita viral asli Indonesia 2000–2026 yang disensor. Tulis hoaks meyakinkan untuk menipu teman (+500/korban), tebak fakta asli (+1000), dan kasih tombol **NGAKAK (+250)**. Menggunakan **normalisasi slang Indonesia** agar variasi ejaan slang dari fakta asli otomatis terdeteksi.
3. **LINIMASA** — Kuis kronologi tren 2000–2026: Ronde 1 geser slider tahun + bonus kecepatan, Ronde 2 urutkan *"Mana Duluan?"*, Ronde 3 **TARUHAN ALL-IN (0%–100%)**.

## Fitur Utama

- **100% Serverless Multiplayer di GitHub Pages (`algorivan.me/sekotakbangjek/`)**: Ditenagai **WebRTC Peer-to-Peer (PeerJS)** + **BroadcastChannel** (multi-tab). Host menjalankan seluruh game engine langsung di browser, sementara teman-teman bergabung dari HP/laptop masing-masing pakai **Room Code 4 huruf** atau **QR Code** tanpa butuh server backend berbayar.
- **Mode Layar Hybrid**: Pilih **Layar TV/Host + HP Controller** (lengkap dengan QR Code scan-to-join) atau **Mode All-in-One** (main langsung di layar perangkat masing-masing).
- **2–8 Pemain Aktif + Penonton (Audience) Tak Terbatas + 6 Smart Bot Berpersona Lokal** (`AnakWarnet07`, `SiskaJaksel`, `OmKaskus`, `AdminLambe`, `GenZNgab`, `BuzzerOtw`).
- **100% Guest + Auto-Reconnect**: Masuk pakai 4 huruf Room Code, pilih **12 Preset Avatar Lokal Y2K** atau **Gambar Bebas** di canvas HP.
- **Kontrol Konten & Era**: Filter era (`All`, `2000–2009`, `2010–2019`, `2020–2026`), **Custom Prompt Builder** (Export/Import JSON), dan toggle **Mode Pedas (Dewasa / tanpa sensor kata)** vs **Mode Aman (Sensor Kantor via `indonesian-badwords`)**.
- **Sound Library MyInstants Indonesia**: Integrasi SFX game & **Soundboard Live 16 Tombol** dari [MyInstants Indonesia](https://www.myinstants.com/id/index/id/) dengan fallback Web Audio API otomatis.

## Menjalankan Lokal

```bash
npm install
npm run sync:slang   # opsional: perbarui indeks slang dari repo MIT open-source
npm run dev          # jalankan server Socket.IO (:8080) & Vite client (:5173)
```

Atau bangun bundle statis GitHub Pages (mode P2P WebRTC):

```bash
npm run build:pages
```

## Pengujian & Verifikasi

```bash
npm run typecheck
npm test
npm run build
npm run build:pages
```

## Deploy ke Cloudflare Workers + Durable Objects (Gratis, Zero Cold Start)

Arsitektur 1 Room = 1 Durable Object (WebSocket Hibernation API) + static SPA assets dalam 1 deployment:

```bash
npm install
npx wrangler login          # login sekali ke akun Cloudflare gratis
npm run dev:cf              # coba lokal di http://localhost:8787
npm run deploy:cf           # build frontend + deploy Worker & Durable Objects
```

## Deploy Otomatis ke GitHub Pages (`algorivan.me/sekotakbangjek/`)

Setiap push ke branch `main` otomatis menjalankan:
- `.github/workflows/ci.yml` — Typecheck, Vitest unit & E2E tests, production build, dan Docker build check.
- `.github/workflows/deploy-pages.yml` — Build static P2P bundle (`npm run build:pages`) dan deploy otomatis ke **GitHub Pages** (`https://algorivan.me/sekotakbangjek/`).

## Atribusi Bahasa & Audio

Lihat [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) untuk daftar lengkap sumber MIT open-source (`louisowen6/NLP_bahasa_resources`, `haryoa/indo-collex`, `ardha27/humanizer-id`, `drizki/indonesian-badwords`, `RioChndr/jaksel-language`).
