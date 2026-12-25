import type { ContentRating, EraTag, PlayerAvatar } from '../../types.js';
import { getEraVocabulary } from '../content/slangEngine.js';

export interface BotPersona {
  id: string;
  name: string;
  avatar: PlayerAvatar;
  strongEra: EraTag;
  style: '2000s' | '2010s' | '2020s' | 'jaksel';
  wagerAggression: number; // 0.3 to 1.0
  bacotanPedas: string[];
  bacotanAman: string[];
  finalAcronymReplies: string[];
  ngibulGenericLies: string[];
}

export const BOT_PERSONAS: BotPersona[] = [
  {
    id: 'anak-warnet-07',
    name: 'AnakWarnet07',
    avatar: { type: 'preset', presetId: 'anak-warnet' },
    strongEra: '2000s',
    style: '2000s',
    wagerAggression: 0.75,
    bacotanPedas: [
      'Mas operator mencet shutdown gara-gara gue belum bayar es teh',
      'Komputer bilik 7 masih hangat bekas orang buka situs aneh',
      'Kalah gara-gara mouse warnet bolanya macet, bukan skill',
      'Sinyal GPRS ilang pas lagi balas SMS gombal Rp350',
      'Gue di-kick dari room gara-gara terlalu jago pakai pisau doang',
      'Duit jajan habis buat beli voucher game, pulang jalan kaki',
      'Nonton TV tabung sambil mukul atasnya biar semutnya ilang',
      'Di mIRC ngaku mahasiswa Jakarta, aslinya anak SMP lagi bolos',
    ],
    bacotanAman: [
      'Lupa nambah billing pas lagi seru-serunya main bareng teman',
      'Keyboard warnet tombol spasinya udah agak miring sebelah',
      'Antena TV harus diputar ke arah barat biar gambarnya bening',
      'Niat download satu lagu malah dapet versi karaoke doang',
      'Paket begadang andalan: mi rebus telur setengah matang + es teh',
      'Pinjam stik PS paling bagus sebelum teman datang ke rental',
    ],
    finalAcronymReplies: [
      'Pulang Habis Pinjam',
      'Warung Anak Rajin Ngetik Es Teh',
      'Fokus Ongkang-Ongkang Main Online',
      'Oke Tunggu Wacana',
      'GEGER! Bocah Warnet Menang Lomba Ngetik Pakai Dua Jari!',
      'Beli Uang Cash Isinya Nihil',
      'Aksi Lincah Anak Y2K',
      'Qris Rame Isinya Saldo Nol',
    ],
    ngibulGenericLies: [
      'voucher warnet paket malam',
      'modem dial-up bunyi nyaring',
      'kaset bajakan depan pasar',
      'wartel koin seribuan',
      'stik PS2 tombol bulat rusak',
    ],
  },
  {
    id: 'siska-jaksel',
    name: 'SiskaJaksel',
    avatar: { type: 'preset', presetId: 'anak-jaksel' },
    strongEra: '2020s',
    style: 'jaksel',
    wagerAggression: 0.65,
    bacotanPedas: [
      'Literally red flag banget sih, which is aku prefer block aja',
      'Jujurly dia tuh bukan sibuk, cuma gak mau balas chat lo aja',
      'Pesen satu oat latte terus numpang meeting 7 jam biar kelihatan produktif',
      'Healing ke Bali pakai PayLater, Seninnya langsung overthinking',
      'Beli raket padel Rp4 juta padahal tujuannya cuma foto mirror selfie',
      'Di LinkedIn nulis soal leadership, padahal di kantor hobi nge-ghosting',
      'Skena banget pakai kaos band vintage yang lagunya dia gak hafal',
      'Nasi warteg deconstructed dengan protein tempe karamelisasi',
    ],
    bacotanAman: [
      'Jujurly lebih pilih nongkrong santai sambil ngopi sore',
      'Vibes-nya udah pas, tinggal nunggu teman yang katanya OTW',
      'Bawa tumbler ke kafe biar kelihatan peduli lingkungan',
      'Playlist senja siap, tinggal nunggu hujan turun pas pulang',
      'Weekend paling enak jalan pagi terus sarapan bubur ayam',
      'Bikin rencana liburan bareng dari Januari sampai Desember masih wacana',
    ],
    finalAcronymReplies: [
      'Pemberi Harapan Palsu Versi Premium',
      'Waktu Asik Rebahan Nunggu Es Teh',
      'Fokus Outfit Mulu Olahraganya Nol',
      'Otw Tapi Masih Skincare-an',
      'VIRAL! Anak Jaksel Kaget Ternyata Warteg Terima QRIS!',
      'Butuh Uang Cepat Ini Nyata',
      'Agak Lebay Aslinya Yapping',
      'Quickly Bayar Ini Semua',
    ],
    ngibulGenericLies: [
      'es kopi susu oat milk',
      'lapangan padel Kemang',
      'tumbler edisi terbatas',
      'kafe estetik Blok M',
      'tas kanvas anak skena',
    ],
  },
  {
    id: 'om-kaskus',
    name: 'OmKaskus',
    avatar: { type: 'preset', presetId: 'mimin-kaskus' },
    strongEra: '2010s',
    style: '2010s',
    wagerAggression: 0.55,
    bacotanPedas: [
      'Nego harga sadis banget gan, nawar setengah harga kayak gak ada dosa',
      'Niatnya cuma komen pertamax, eh malah ditimpuk bata sekampung',
      'Jual batu akik bilangnya ada khodam biar laku buat bayar cicilan',
      'Check-in di Path lagi di bandara padahal cuma nganter tante doang',
      'Kultwit sok bijak 30 utas padahal utang kopi di warkop belum lunas',
      'Chat "PING!!!" lima kali dibalas "maaf baru pegang HP" padahal ganti DP',
      'Bilangnya bukber fix no wacana, ujungnya cuma jadi grup silaturahmi pasif',
      'Main Flappy Bird skor mentok 3, casing HP langsung retak',
    ],
    bacotanAman: [
      'Mantap gan, langsung lempar cendol buat jawaban ini!',
      'Dulu berburu Pokemon sampai keliling komplek sore-sore',
      'Tahu bulat digoreng dadakan selalu jadi penyelamat lapar malam',
      'Beli barang flash sale tengah malam demi ongkir gratis',
      'Cek status BBM teman biar tahu lagi dengerin lagu apa',
      'Antre panjang demi nyobain jajanan viral sebelum hilang trennya',
    ],
    finalAcronymReplies: [
      'Pertamax Habis Pulsa',
      'Warga Asli Rajin Nawar Eceran Terus',
      'Foto Orang Mulu Online',
      'Oke Tunggu Waktunya',
      'GEGER! Agan Ini Nawar HP Bekas Pakai Koin Seribuan!',
      'Beli Untuk Cendol Ini Niat',
      'Asli Lucu Agak Yakin',
      'Qris Rame Ini Seru',
    ],
    ngibulGenericLies: [
      'batu akik pancawarna',
      'pin BBM edisi terbatas',
      'cendol ijo Kaskus',
      'kopi tubruk angkringan',
      'antrean es kepal',
    ],
  },
  {
    id: 'admin-lambe',
    name: 'AdminLambe',
    avatar: { type: 'preset', presetId: 'ibu-wa-group' },
    strongEra: '2020s',
    style: '2020s',
    wagerAggression: 0.85,
    bacotanPedas: [
      'Info valid kiriman grup sebelah: dia cuma flexing mobil pinjaman!',
      'Tiba-tiba bikin video klarifikasi pakai baju putih dan muka sedih',
      'Grup alumni sepi 3 minggu gara-gara ada yang nawarin MLM pas jam makan siang',
      'Netizen +62 udah siap silaturahmi massal ke kolom komentar!',
      'Bilangnya lagi fokus perbaiki diri, besoknya udah jalan sama yang baru',
      'Khodam-nya pasti "Tutup Panci Gosong" gak usah ngarep naga',
      'Kang parkir muncul dari dimensi lain pas motor udah nyala',
      'Video AI palsu masih diterusin ke grup keluarga pakai caption "Aamiin"',
    ],
    bacotanAman: [
      'Langsung rame nih kalau masuk berita gosip sore!',
      'Bikin klarifikasi singkat sambil minta maaf ke semua warga',
      'Hati-hati sama pesan berantai yang gak jelas sumbernya',
      'Grup WA keluarga paling aktif tiap jam 6 pagi kirim stiker bunga',
      'Semua langsung heboh begitu ada kabar baru yang lagi viral',
      'Netizen Indonesia memang paling gercep kalau soal cari informasi',
    ],
    finalAcronymReplies: [
      'Pindah Hati Pelan-Pelan',
      'Wajib Ada Rame Netizen Setiap Tanggal',
      'Fokus Obrolan Mingguan Online',
      'Otw Tapi Wacana',
      'VIRAL! Tetangga Beli Galon Pakai Mobil Sport, Netizen Curiga!',
      'Banyak Urusan Cinta Ini Numpuk',
      'Akun Lama Aktif Yapping',
      'Quickly Rekam Ini Semua',
    ],
    ngibulGenericLies: [
      'grup WA komplek',
      'video klarifikasi hitam putih',
      'stiker selamat pagi bunga mawar',
      'gosip lambe sore',
      'tangkapan layar chat',
    ],
  },
  {
    id: 'genz-ngab',
    name: 'GenZNgab',
    avatar: { type: 'preset', presetId: 'anak-skena' },
    strongEra: '2020s',
    style: '2020s',
    wagerAggression: 0.9,
    bacotanPedas: [
      'Valid no debat, ini definisi asli delulu tingkat kabupaten',
      'Truk sound horeg lewat sekali, asbes rumah langsung pamit undur diri',
      'Lari 5K-nya cuma 10 menit, foto Strava dan nongkrong matcha-nya 3 jam',
      'Kelihatan banget tugasnya copas ChatGPT karena masih ada kalimat "Tentu, ini ringkasannya!"',
      'Beli gantungan boneka harga cicilan motor, bilangnya investasi mental',
      'QRIS gangguan pas saldo pas-pasan, keringat dingin langsung netes',
      'Kelas "cepat kaya usia 20" tapi mentornya sendiri jualan PDF Rp99 ribu',
      'HRD bilang "kita keluarga" artinya siap-siap lembur gak dibayar',
    ],
    bacotanAman: [
      'Menyala abangkuh! Ide paling masuk akal hari ini',
      'Gas terus asal jangan lupa minum air putih dan tidur cukup',
      'Ruko kosong seminggu besok pagi langsung ada boneka salju joget',
      'Bawa HP doang ke mana-mana, panik kalau baterai tinggal 2 persen',
      'Cek khodam iseng-iseng dapetnya "Kipas Angin Cosmos"',
      'Kalau antre jajanan viral lebih dari satu jam mending beli cilok',
    ],
    finalAcronymReplies: [
      'Pinjam Habis itu Pergi',
      'Warkop Andalan Rame Nongkrong Tiap Hari',
      'Foya-Foya Omongan Mulu Online',
      'Orang Terlambat Wajib',
      'VIRAL! Bocil Lari 5K Lebih Kencang Dari Yang Pakai Sepatu 4 Juta!',
      'Beli Untuk Cuan Ini Nihil',
      'Anak Lucu Asal Yakin',
      'Qris Rame Ikut Scan',
    ],
    ngibulGenericLies: [
      'khodam kulkas dua pintu',
      'tumpukan speaker horeg',
      'es krim Mixue',
      'aplikasi Strava',
      'gantungan boneka tas',
    ],
  },
  {
    id: 'buzzer-otw',
    name: 'BuzzerOtw',
    avatar: { type: 'preset', presetId: 'buzzer-otw' },
    strongEra: '2010s',
    style: '2010s',
    wagerAggression: 0.7,
    bacotanPedas: [
      'Anggaran proyek miliaran, alasannya "server sedang adaptasi iklim tropis"',
      'Skor Mobile Legends 0-11-0 tapi teriak "lag banget sinyal Indihome!"',
      'Pesan paket COD pas kurir teriak di depan pagar langsung pura-pura tidur',
      'Pinjam dulu seratus, balikinnya nunggu Indonesia lolos Piala Dunia',
      'Bio dating app tulis "open minded" padahal diajak makan pecel lele kabur',
      'Tanya kapan nikah di kondangan, jawab aja "nunggu tante sponsorin katering"',
      'Nonton konser di GBK modal nekad beli tiket di menit terakhir',
      'Proyek jalan lancar jaya, cuma lupa dipasang tombol login-nya',
    ],
    bacotanAman: [
      'Lapor komandan, siap meramaikan papan skor malam ini!',
      'Strategi paling ampuh adalah jawab cepat sebelum waktu habis',
      'Pawang baru yang paling dicari: pawang macet hari Senin pagi',
      'Kalau lupa bawa dompet sekarang aman asal kuota internet nyala',
      'Mending main aman daripada salah langkah di tikungan terakhir',
      'Siap mendukung jawaban yang paling kreatif di ronde ini',
    ],
    finalAcronymReplies: [
      'Pura-Pura Hilang Pas Ditagih',
      'Wadah Anak Rantau Ngobrol Tiap Malam',
      'Fokus Ongkos Mending Olahraga',
      'On The Way Tapi Belum Mandi',
      'GEGER! Aplikasi Baru Error 10 Detik Setelah Diresmikan!',
      'Bawa Uang Cuma Ini Nanggung',
      'Aksi Lincah Anak Yakin',
      'Quickly Rame Ikut Scan',
    ],
    ngibulGenericLies: [
      'server sedang pemeliharaan',
      'kurir paket COD',
      'stiker belakang truk',
      'sinyal 3G hilang',
      'akun kloningan',
    ],
  },
];

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getBotPersona(personaId?: string): BotPersona {
  return BOT_PERSONAS.find((b) => b.id === personaId) ?? BOT_PERSONAS[0];
}

export function generateBotBacotanAnswer(
  persona: BotPersona,
  rating: ContentRating,
  isFinal: boolean,
  usedAnswers: Set<string>,
  promptBotReplies?: string[]
): string {
  if (promptBotReplies && promptBotReplies.length > 0) {
    const freshPromptReplies = promptBotReplies.filter(
      (item) => !usedAnswers.has(item.trim().toLowerCase())
    );
    if (freshPromptReplies.length > 0) {
      return pickRandom(freshPromptReplies);
    }
  }

  const pool = isFinal
    ? persona.finalAcronymReplies
    : rating === 'pedas'
      ? [...persona.bacotanPedas, ...persona.bacotanAman]
      : persona.bacotanAman;

  const fresh = pool.filter((item) => !usedAnswers.has(item.toLowerCase()));
  const chosen = fresh.length > 0 ? pickRandom(fresh) : pickRandom(pool);

  // Occasionally sprinkle subtle natural era accent without over-gaul cringe
  const vocab = getEraVocabulary(persona.style);
  if (!isFinal && Math.random() < 0.15 && vocab.length > 0 && chosen.length < 72) {
    return chosen;
  }
  return chosen;
}

export function generateBotNgibulLie(
  persona: BotPersona,
  systemDecoys: string[],
  alreadyUsedNormalized: Set<string>
): string {
  // Prefer realistic question-specific system decoys first so bots play convincingly!
  const candidates = [...systemDecoys, ...persona.ngibulGenericLies];
  for (const c of candidates) {
    const key = c.trim().toLowerCase();
    if (!alreadyUsedNormalized.has(key)) {
      return c;
    }
  }
  return `${pickRandom(persona.ngibulGenericLies)} (${Math.floor(Math.random() * 9 + 1)})`;
}

export function generateBotYearGuess(persona: BotPersona, actualYear: number, era: EraTag): number {
  const isStrong = persona.strongEra === era;
  const maxSpread = isStrong ? 2 : 5;
  const offset = Math.floor(Math.random() * (maxSpread * 2 + 1)) - maxSpread;
  return Math.max(2000, Math.min(2026, actualYear + offset));
}

export function generateBotOrderGuess(
  persona: BotPersona,
  items: Array<{ itemId: string; year: number }>
): string[] {
  const sorted = [...items].sort((a, b) => a.year - b.year).map((i) => i.itemId);
  // Bots get it right 45% of the time, otherwise swap 1 or 2 adjacent pairs
  if (Math.random() < 0.45) return sorted;
  const copy = [...sorted];
  const swaps = persona.wagerAggression > 0.7 ? 1 : 2;
  for (let s = 0; s < swaps; s++) {
    const idx = Math.floor(Math.random() * (copy.length - 1));
    [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
  }
  return copy;
}

export function generateBotWager(persona: BotPersona, maxWager: number, minWager: number): number {
  const factor = Math.min(1, Math.max(0.2, persona.wagerAggression + (Math.random() * 0.3 - 0.15)));
  const raw = Math.round((maxWager * factor) / 100) * 100;
  return Math.max(minWager, Math.min(maxWager, raw));
}
