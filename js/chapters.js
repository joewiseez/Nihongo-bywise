// Struktur jalur belajar Nihongo-bywise: khusus JLPT N5.
// Urutan bab: hiragana, katakana, tata bahasa, kosakata, angka & kata
// bilangan, percakapan, membaca & mendengarkan, dan kanji terakhir.
//
// Tiap pelajaran punya:
// - items: soal kuisnya (format sama seperti yang dipakai runQuiz di app.js)
// - mastery: { store, keys } untuk menghitung kemajuan dari stats yang sudah ada
// - material: halaman materi yang dibuka tombol "Pelajari materi"
import {
  HIRAGANA, KATAKANA, HIRAGANA_DAKUTEN, HIRAGANA_YOON,
  KATAKANA_DAKUTEN, KATAKANA_YOON, KANJI, GRAMMAR, VOCAB,
  NUMBERS, NUMBER_GROUPS, CONVERSATIONS, COUNTERS, READINGS,
} from './data.js';

const kanaItems = (set, kind) => set.map(([jp, ro]) => ({ q: jp, a: ro, opts: kind }));
const vocabItems = (words) => words.map((w) => ({ q: w.jp, a: w.id, opts: 'vocab' }));
const vocabByCats = (cats) => VOCAB.filter((w) => cats.includes(w.cat));
const grammarByPatterns = (patterns) =>
  patterns.map((p) => GRAMMAR.find((g) => g.pattern === p)).filter(Boolean);
const grammarItems = (list) => list.map((g) => ({ q: g.pattern, a: g.meaning, opts: 'grammar' }));

function kanaChapter(id, title, glyph, color, mode, sets, store) {
  const kinds = mode === 'hiragana'
    ? { basic: 'kana', dakuten: 'kana-ext', yoon: 'kana-ext' }
    : { basic: 'katakana', dakuten: 'katakana-ext', yoon: 'katakana-ext' };
  const parts = [
    ['basic', 'Huruf dasar', sets.basic, 'Baca dan kenali huruf dasarnya'],
    ['dakuten', 'Dakuten', sets.dakuten, 'Huruf bersuara dan setengah bersuara'],
    ['yoon', 'Kombinasi', sets.yoon, 'Gabungan dengan huruf kecil ya, yu, yo'],
  ];
  return {
    id, title, glyph, color,
    sub: `Kuasai huruf ${title.toLowerCase()} langkah demi langkah`,
    lessons: parts.map(([sec, label, set, sub]) => ({
      id: `${id}-${sec}`,
      title: `${title} ${label.toLowerCase()}`,
      sub,
      glyph,
      items: kanaItems(set, kinds[sec]),
      mastery: { store, keys: set.map(([jp]) => jp) },
      material: { tab: 'kana', kanaMode: mode, kanaSection: sec },
    })),
  };
}

// Satu kelompok kosakata bisa jadi beberapa pelajaran kalau katanya banyak,
// supaya tiap pelajaran tetap ringan (maksimal sekitar 30 kata).
function vocabLessons(id, title, sub, cats) {
  const words = vocabByCats(cats);
  const parts = Math.max(1, Math.ceil(words.length / 30));
  const size = Math.ceil(words.length / parts);
  return Array.from({ length: parts }, (_, i) => {
    const slice = words.slice(i * size, (i + 1) * size);
    return {
      id: parts > 1 ? `${id}-${i + 1}` : id,
      title: parts > 1 ? `${title} ${i + 1}` : title,
      sub, glyph: '語',
      items: vocabItems(slice),
      mastery: { store: 'vocabMastered', keys: slice.map((w) => w.jp) },
      material: { tab: 'vocab' },
    };
  });
}

function grammarLesson(id, title, sub, patterns) {
  const list = grammarByPatterns(patterns);
  return {
    id, title, sub, glyph: '文',
    items: grammarItems(list),
    mastery: { store: 'grammarMastered', keys: list.map((g) => g.pattern) },
    material: { tab: 'grammar' },
  };
}

function counterItems(counterNames) {
  return COUNTERS.filter((c) => counterNames.includes(c.counter))
    .flatMap((c) => c.examples.map(([jp, ro, id]) => ({
      q: jp, a: ro, opts: 'counter', sub: `${c.counter} — ${id}`,
    })));
}
function counterLesson(id, title, sub, counterNames) {
  const items = counterItems(counterNames);
  return {
    id, title, sub, glyph: '数',
    items,
    mastery: { store: 'counterKnown', keys: items.map((it) => it.q) },
    material: { tab: 'counters' },
  };
}

function kanjiLesson(id, title, sub, chars) {
  const list = [...chars]
    .map((ch) => KANJI.find((k) => k.k === ch)).filter(Boolean);
  return {
    id, title, sub, glyph: '漢',
    items: list.map((k) => ({ q: k.k, a: k.mean, opts: 'kanji' })),
    mastery: { store: 'kanjiKnown', keys: list.map((k) => k.k) },
    material: { tab: 'kanji' },
  };
}

const listenVocab = (cats) => vocabByCats(cats)
  .map((w) => ({ q: w.jp, a: w.id, opts: 'vocab', listen: true }));

export const CHAPTERS = [
  kanaChapter('bab1-hiragana', 'Hiragana', 'あ', '#433bff', 'hiragana',
    { basic: HIRAGANA, dakuten: HIRAGANA_DAKUTEN, yoon: HIRAGANA_YOON }, 'kanaKnown'),
  kanaChapter('bab2-katakana', 'Katakana', 'ア', '#7c3aed', 'katakana',
    { basic: KATAKANA, dakuten: KATAKANA_DAKUTEN, yoon: KATAKANA_YOON }, 'katakanaKnown'),
  {
    id: 'bab3-tata-bahasa', title: 'Tata Bahasa', glyph: '文', color: '#0e7490',
    sub: 'Semua pola kalimat dasar N5, dari partikel sampai bentuk て',
    lessons: [
      grammarLesson('grammar-dasar', 'Kalimat dasar',
        'です, pertanyaan, dan penanda topik',
        ['です / ます', 'は', 'か', 'も', 'ね / よ', 'じゃないです', 'でした']),
      grammarLesson('grammar-partikel', 'Partikel inti',
        'が, を, に, へ, で, と, の, から〜まで',
        ['が', 'を', 'に', 'へ', 'で', 'と', 'の', 'から〜まで']),
      grammarLesson('grammar-tunjuk', 'Penunjuk & keberadaan',
        'これ/それ/あれ, tempat, dan ada/tidak ada',
        ['これ/それ/あれ', 'ここ/そこ/あそこ', 'この / その / あの / どの', 'あります/います', '〜や〜など']),
      grammarLesson('grammar-kerja-sopan', 'Kata kerja sopan',
        'Bentuk ます, negatif, lampau, dan ajakan',
        ['〜ません', '〜ました / 〜ませんでした', '辞書形 (bentuk kamus)', '〜ない', '〜ましょう', '〜ましょうか', '〜ませんか']),
      grammarLesson('grammar-bentuk-te', 'Bentuk て',
        'Permintaan, izin, larangan, dan sedang melakukan',
        ['〜て (bentuk て)', '〜てください', '〜ないでください', '〜ている', '〜てもいい', '〜てはいけない', '〜てから']),
      grammarLesson('grammar-ingin-bisa', 'Keinginan & kemampuan',
        'Ingin, suka, pandai, bisa, dan menjadi',
        ['〜たい', '〜がほしい', '〜がすき / きらい', '〜がじょうず / へた', '〜ことができる', '〜になる']),
      grammarLesson('grammar-sifat', 'Kata sifat & perbandingan',
        'Sifat い dan な, negatif, lampau, lebih, paling',
        ['kata sifat な', '〜くないです', '〜かったです', '〜より', '〜の中で一番', '〜すぎる']),
      grammarLesson('grammar-waktu-urutan', 'Waktu, urutan & alasan',
        'Sebelum, sesudah, pengalaman, jam, dan kira-kira',
        ['〜まえに', '〜あとで', '〜たり〜たりする', '〜たことがある', '〜から', '〜じ / 〜ふん / 〜はん', 'ぐらい / くらい', 'だれか / なにか', 'なにも〜ない / だれも〜ない']),
    ],
  },
  {
    id: 'bab4-kosakata', title: 'Kosakata N5', glyph: '語', color: '#17724a',
    sub: 'Kata sehari-hari N5 per tema, dari sapaan sampai kata sifat',
    lessons: [
      ...vocabLessons('vocab-sapaan-orang', 'Sapaan & orang',
        'Menyapa dan menyebut orang', ['Dasar', 'Ungkapan', 'Orang']),
      ...vocabLessons('vocab-keluarga', 'Keluarga',
        'Anggota keluarga dan panggilan', ['Keluarga']),
      ...vocabLessons('vocab-tubuh', 'Tubuh & kesehatan',
        'Anggota tubuh dan kondisi badan', ['Tubuh', 'Kesehatan']),
      ...vocabLessons('vocab-makanan', 'Makanan & minuman',
        'Makanan, minuman, dan bahan dapur', ['Makanan']),
      ...vocabLessons('vocab-tempat', 'Tempat & kota',
        'Tempat yang sering dikunjungi', ['Tempat']),
      ...vocabLessons('vocab-transportasi', 'Transportasi & arah',
        'Kendaraan dan penunjuk arah', ['Transportasi', 'Arah']),
      ...vocabLessons('vocab-sekolah-kerja', 'Sekolah & pekerjaan',
        'Belajar dan dunia kerja', ['Sekolah', 'Kerja']),
      ...vocabLessons('vocab-rumah', 'Rumah & benda',
        'Perabot, benda, dan elektronik', ['Rumah Tangga', 'Benda', 'Elektronik']),
      ...vocabLessons('vocab-pakaian', 'Pakaian & belanja',
        'Baju, belanja, dan uang', ['Pakaian', 'Belanja']),
      ...vocabLessons('vocab-waktu', 'Waktu, hari & bulan',
        'Kata waktu yang dipakai setiap hari', ['Waktu', 'Hari', 'Bulan']),
      ...vocabLessons('vocab-alam', 'Alam, cuaca & hewan',
        'Cuaca, musim, alam, dan hewan', ['Alam', 'Cuaca', 'Musim', 'Hewan']),
      ...vocabLessons('vocab-warna-tanya', 'Warna, angka & kata tanya',
        'Warna dasar dan kata untuk bertanya', ['Warna', 'Angka', 'Kata Tanya']),
      ...vocabLessons('vocab-keterangan', 'Kata keterangan',
        'Kata penghubung dan penegas dasar', ['Kata Keterangan']),
      ...vocabLessons('vocab-kata-kerja', 'Kata kerja',
        'Kata kerja sehari-hari N5', ['Kata Kerja']),
      ...vocabLessons('vocab-kata-sifat', 'Kata sifat',
        'Kata sifat い dan な', ['Sifat']),
    ],
  },
  {
    id: 'bab5-angka', title: 'Angka & Kata Bilangan', glyph: '数', color: '#be185d',
    sub: 'Angka 1–100 dan kata bilangan untuk menghitung benda',
    lessons: [
      ...NUMBER_GROUPS.map(([a, b], i) => {
        const nums = NUMBERS.slice(a - 1, b);
        return {
          id: `angka-${a}-${b}`,
          title: `Angka ${a}–${b}`,
          sub: `Membaca angka ${a} sampai ${b}`,
          glyph: '数',
          items: nums.map((n) => ({ q: n.kanji, a: n.ro, opts: 'number' })),
          mastery: { store: 'numberKnown', keys: nums.map((n) => n.num) },
          material: { tab: 'numbers', numberSection: i },
        };
      }),
      counterLesson('counter-benda', 'Menghitung benda',
        '〜つ, 〜まい, 〜ほん, 〜こ untuk benda',
        ['〜つ', '〜まい', '〜ほん', '〜こ']),
      counterLesson('counter-orang', 'Menghitung orang & lainnya',
        '〜にん orang, 〜だい mesin, 〜ひき hewan, 〜さつ buku',
        ['〜にん', '〜だい', '〜ひき', '〜さつ']),
      counterLesson('counter-kali-umur', 'Kali & umur',
        '〜かい untuk frekuensi, 〜さい untuk umur',
        ['〜かい', '〜さい']),
      counterLesson('counter-waktu-uang', 'Waktu & uang',
        'Tahun, bulan, hari, jam, menit, dan yen',
        ['〜ねん / 〜かげつ / 〜にち', '〜じ / 〜ふん / 〜はん', '〜えん']),
    ],
  },
  {
    id: 'bab6-percakapan', title: 'Percakapan', glyph: '会', color: '#334155',
    sub: 'Dialog situasi sehari-hari, dengarkan dan pahami artinya',
    lessons: CONVERSATIONS.map((c, i) => ({
      id: `percakapan-${i}`,
      title: c.title,
      sub: `Dialog: ${c.title.toLowerCase()}`,
      glyph: c.icon && c.icon.length === 1 ? c.icon : '会',
      items: c.lines.map((l) => ({ q: l.jp, a: l.id, opts: 'conversation' })),
      mastery: { store: 'conversationKnown', keys: [i] },
      material: { tab: 'conversation-detail', conversationIndex: i },
    })),
  },
  {
    id: 'bab7-baca-dengar', title: 'Membaca & Mendengarkan', glyph: '読', color: '#9a3412',
    sub: 'Bacaan pendek dan latihan dengar seperti di ujian N5',
    lessons: [
      ...READINGS.map((r, i) => ({
        id: `bacaan-${i}`,
        title: `Bacaan: ${r.title}`,
        sub: 'Baca teksnya, lalu jawab pertanyaannya',
        glyph: r.glyph || '読',
        items: r.questions.map((qq) => ({
          q: qq.q, a: qq.a, opts: 'reading', sub: r.text, wrong: qq.wrong,
        })),
        mastery: { store: 'lessonsDone', keys: [`bacaan-${i}`] },
        material: { tab: 'reading', readingIndex: i },
      })),
      {
        id: 'dengar-kata', title: 'Mendengarkan: kata sehari-hari',
        sub: 'Dengarkan katanya, pilih artinya',
        glyph: '聞',
        items: listenVocab(['Makanan', 'Tempat', 'Keluarga']),
        mastery: { store: 'vocabMastered', keys: vocabByCats(['Makanan', 'Tempat', 'Keluarga']).map((w) => w.jp) },
        material: { tab: 'vocab' },
      },
      {
        id: 'dengar-kerja-sifat', title: 'Mendengarkan: kata kerja & sifat',
        sub: 'Dengarkan katanya, pilih artinya',
        glyph: '聞',
        items: listenVocab(['Kata Kerja', 'Sifat']),
        mastery: { store: 'vocabMastered', keys: vocabByCats(['Kata Kerja', 'Sifat']).map((w) => w.jp) },
        material: { tab: 'vocab' },
      },
      {
        id: 'dengar-percakapan', title: 'Mendengarkan: kalimat percakapan',
        sub: 'Dengarkan kalimatnya, pilih artinya',
        glyph: '聞',
        items: CONVERSATIONS.flatMap((c) => c.lines
          .map((l) => ({ q: l.jp, a: l.id, opts: 'conversation', listen: true }))),
        mastery: { store: 'conversationKnown', keys: CONVERSATIONS.map((_, i) => i) },
        material: { tab: 'conversations' },
      },
    ],
  },
  {
    id: 'bab8-kanji', title: 'Kanji', glyph: '漢', color: '#b42f2f',
    sub: 'Pelatihan terakhir: kanji dasar N5 per tema',
    lessons: [
      kanjiLesson('kanji-angka', 'Kanji angka & uang',
        'Angka satu sampai sepuluh ribu dan yen', '一二三四五六七八九十百千万円'),
      kanjiLesson('kanji-hari', 'Kanji hari',
        'Matahari, bulan, dan unsur nama hari', '日月火水木金土'),
      kanjiLesson('kanji-waktu', 'Kanji waktu',
        'Tahun, jam, menit, pagi, malam, dan lainnya', '年時分半今午前後毎週朝晩夜昨明間'),
      kanjiLesson('kanji-orang', 'Kanji orang & keluarga',
        'Orang, ayah, ibu, saudara, teman, guru', '人男女父母兄姉弟妹友先生子名'),
      kanjiLesson('kanji-alam-tubuh', 'Kanji alam & tubuh',
        'Gunung, sungai, laut, hujan, mata, tangan', '山川田海空雨天気花口目耳手足'),
      kanjiLesson('kanji-tempat', 'Kanji tempat & arah',
        'Atas, bawah, kanan, kiri, arah mata angin, stasiun', '上下中左右東西南北外国駅店電車道社'),
      kanjiLesson('kanji-sekolah', 'Kanji sekolah & bahasa',
        'Sekolah, bahasa, menulis, membaca, mendengar', '学校教語話書読聞本何'),
      kanjiLesson('kanji-kerja', 'Kanji kata kerja',
        'Pergi, datang, melihat, membeli, makan, minum', '行来帰見買飲食会休入出立'),
      kanjiLesson('kanji-sifat', 'Kanji kata sifat',
        'Besar, kecil, tinggi, baru, lama, warna', '大小高安新古長白黒赤青多少'),
    ],
  },
];

export const ALL_LESSONS = CHAPTERS.flatMap((chapter, chapterIndex) =>
  chapter.lessons.map((lesson, lessonIndex) =>
    ({ chapter, chapterIndex, lesson, lessonIndex })));
