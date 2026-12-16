const $ = id => document.getElementById(id);
const quran = $('quran');

const PRAYER_NAMES = {
  Fajr: 'الفجر',
  Dhuhr: 'الظهر',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء'
};

const BASE_RECITERS = [
  {
    id: 'afs',
    name: 'مشاري راشد العفاسي',
    qdcId: 7,
    moshaf: [{ name: 'حفص عن عاصم', server: 'https://server8.mp3quran.net/afs/', surah_total: 114 }]
  },
  {
    id: 'minsh',
    name: 'محمد صديق المنشاوي',
    qdcId: 161,
    moshaf: [{ name: 'حفص عن عاصم (مرتل)', server: 'https://server11.mp3quran.net/minsh/', surah_total: 114 }]
  },
  {
    id: 'husr',
    name: 'محمود خليل الحصري',
    qdcId: 6,
    moshaf: [{ name: 'حفص عن عاصم', server: 'https://server13.mp3quran.net/husr/', surah_total: 114 }]
  },
  {
    id: 'basit',
    name: 'عبد الباسط عبد الصمد',
    qdcId: 2,
    moshaf: [{ name: 'حفص عن عاصم (مجود)', server: 'https://server7.mp3quran.net/basit/', surah_total: 114 }]
  },
  {
    id: 'maher',
    name: 'ماهر المعيقلي',
    qdcId: 9,
    moshaf: [{ name: 'حفص عن عاصم', server: 'https://server12.mp3quran.net/maher/', surah_total: 114 }]
  },
  {
    id: 'sudes',
    name: 'عبد الرحمن السديس',
    qdcId: 3,
    moshaf: [{ name: 'حفص عن عاصم', server: 'https://server11.mp3quran.net/sds/', surah_total: 114 }]
  }
];

const APPLE_GREETINGS = [
  { word: 'مرحباً', lang: 'العربية' },
  { word: 'Hello', lang: 'English' },
  { word: 'Bonjour', lang: 'Français' },
  { word: 'Hola', lang: 'Español' },
  { word: 'Merhaba', lang: 'Türkçe' },
  { word: 'Selamat Datang', lang: 'Bahasa Indonesia' },
  { word: 'خوش آمدید', lang: 'اردو' },
  { word: 'Willkommen', lang: 'Deutsch' },
  { word: 'Ciao', lang: 'Italiano' },
  { word: 'こんにちは', lang: '日本語' },
  { word: '안녕하세요', lang: '한국어' },
  { word: 'Добро пожаловать', lang: 'Русский' }
];

const DAWAH_ITEMS = [
  { q: '﴿ فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ ﴾', s: 'سورة البقرة · آية ١٥٢' },
  { q: '﴿ وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ﴾', s: 'سورة البقرة · آية ١٨٦' },
  { q: '﴿ فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا ﴾', s: 'سورة الشرح · آية ٥–٦' },
  { q: '﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾', s: 'سورة طه · آية ١١٤' },
  { q: '﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾', s: 'سورة الرعد · آية ٢٨' }
];

const SPEEDS = [1, 1.25, 1.5, 0.75];

let surahs = [];
let reciters = [];
let rec = null;
let mos = null;
let current = null;
let timings = null;
let audioRequested = false;
let sourceList = [];
let sourceIndex = 0;
let switchingSource = false;

// بيانات التزامن والتظليل
let ayahSegments = [];
let activeAyahNumber = null;
let syncOffsetSec = -5; // يبدأ تلقائياً على -5.0 ثانية
let usingExactTimings = false;
let timingsRequestToken = 0;

const norm = str => str
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[ٱأإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim();

const toAr = num => String(num).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const pad3 = num => String(num).padStart(3, '0');

const fmtTime = sec => {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

/* ---------------- ضبط مزامنة التظليل ---------------- */
function refreshSyncStatus(){
  const prefix = syncOffsetSec > 0 ? '+' : (syncOffsetSec < 0 ? '-' : '');
  const absVal = toAr(Math.abs(syncOffsetSec).toFixed(1));
  if ($('syncLabel')) {
    $('syncLabel').textContent = `إزاحة: ${prefix}${absVal} ثانية`;
  }
  if ($('syncModeLabel')) {
    $('syncModeLabel').textContent = usingExactTimings ? 'توقيت فعلي للآيات' : 'تتبع متوازن للسورة';
  }
}

function shiftSync(deltaSec){
  syncOffsetSec = +(syncOffsetSec + deltaSec).toFixed(1);
  activeAyahNumber = null;
  refreshSyncStatus();
  if (isFinite(quran.duration) && quran.duration > 0) {
    syncHighlightWithAudio();
  }
}

$('syncSlower')?.addEventListener('click', () => shiftSync(-1));
$('syncFaster')?.addEventListener('click', () => shiftSync(1));

function resolveReciterQdcId(){
  if (rec && rec.qdcId) return rec.qdcId;
  const n = norm(rec?.name || '');
  if (n.includes('عفاسي')) return 7;
  if (n.includes('منشاوي')) return 161;
  if (n.includes('حصري')) return 6;
  if (n.includes('باسط')) return 2;
  if (n.includes('معيقلي')) return 9;
  if (n.includes('سديس')) return 3;
  return 7;
}

function createEstimatedSegments(ayahs){
  const weights = ayahs.map(a => {
    const cleanLen = (a.text || '').trim().length;
    return Math.pow(Math.max(cleanLen, 12), 1.08);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
  let running = 0;

  return ayahs.map((a, idx) => {
    const startRatio = running / totalWeight;
    running += weights[idx];
    const endRatio = running / totalWeight;
    return {
      ayah: a.numberInSurah,
      startRatio,
      endRatio,
      startSec: null,
      endSec: null
    };
  });
}

async function loadVerseTimingsInBackground(surahNum, ayahs){
  const token = ++timingsRequestToken;
  usingExactTimings = false;
  ayahSegments = createEstimatedSegments(ayahs);
  refreshSyncStatus();

  const qdcId = resolveReciterQdcId();
  try {
    const resp = await fetch(`https://api.quran.com/api/v4/chapter_recitations/${qdcId}/${surahNum}?segments=false`);
    if (!resp.ok || token !== timingsRequestToken) return;
    const data = await resp.json();
    const list = data?.audio_file?.timestamps;
    if (!Array.isArray(list) || !list.length || token !== timingsRequestToken) return;

    const totalMs = Number(data?.audio_file?.duration) || Number(list[list.length - 1]?.timestamp_to) || 1;
    const mapped = list
      .map(item => {
        const key = String(item.verse_key || '');
        const ayahNum = Number(key.split(':')[1] || item.verse_number);
        const fromMs = Number(item.timestamp_from);
        const toMs = Number(item.timestamp_to);
        return { ayah: ayahNum, fromMs, toMs };
      })
      .filter(x => x.ayah > 0 && isFinite(x.fromMs) && isFinite(x.toMs) && x.toMs >= x.fromMs);

    if (mapped.length && token === timingsRequestToken) {
      ayahSegments = mapped.map(m => ({
        ayah: m.ayah,
        startSec: m.fromMs / 1000,
        endSec: m.toMs / 1000,
        startRatio: m.fromMs / totalMs,
        endRatio: m.toMs / totalMs
      }));
      usingExactTimings = true;
      activeAyahNumber = null;
      refreshSyncStatus();
    }
  } catch (_) {
    if (token === timingsRequestToken) {
      usingExactTimings = false;
      refreshSyncStatus();
    }
  }
}

function findCurrentAyah(timeSec, durSec){
  if (!ayahSegments.length) return null;
  const effectiveSec = Math.max(0, timeSec + syncOffsetSec);

  if (usingExactTimings && ayahSegments[0].startSec !== null) {
    const exactMatch = ayahSegments.find(seg => effectiveSec >= seg.startSec && effectiveSec <= seg.endSec);
    if (exactMatch) return exactMatch.ayah;
    if (effectiveSec < ayahSegments[0].startSec) return ayahSegments[0].ayah;
    const tail = ayahSegments[ayahSegments.length - 1];
    if (effectiveSec > tail.endSec) return tail.ayah;
  }

  if (isFinite(durSec) && durSec > 0) {
    const ratio = Math.min(Math.max(effectiveSec / durSec, 0), 0.9999);
    const estMatch = ayahSegments.find(seg => ratio >= seg.startRatio && ratio < seg.endRatio);
    if (estMatch) return estMatch.ayah;
  }

  return null;
}

function applyAyahHighlight(ayahNum){
  if (activeAyahNumber === ayahNum) return;
  activeAyahNumber = ayahNum;

  document.querySelectorAll('#text .ayah-span.active').forEach(node => {
    node.classList.remove('active');
  });

  if (!ayahNum) return;
  const el = document.querySelector(`#text .ayah-span[data-ayah-block="${ayahNum}"]`);
  if (el) {
    el.classList.add('active');
    const container = $('reader');
    const offsetTop = el.offsetTop - container.offsetTop;
    const targetScroll = offsetTop - container.clientHeight * 0.35;
    container.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
  }
}

function syncHighlightWithAudio(){
  if (!isFinite(quran.duration) || quran.duration <= 0) return;
  const ayahNum = findCurrentAyah(quran.currentTime, quran.duration);
  if (ayahNum) {
    applyAyahHighlight(ayahNum);
  }
}

/* ---------------- مصادر الصوت والمشغل ---------------- */
function getSourcesForSurah(surahNum){
  const fileName = pad3(surahNum) + '.mp3';
  const sources = [];

  if (mos && mos.server) {
    const baseUrl = mos.server.endsWith('/') ? mos.server : mos.server + '/';
    sources.push({
      url: baseUrl + fileName,
      label: rec ? `${rec.name} · ${mos.name}` : mos.name,
      backup: false
    });
  }

  BASE_RECITERS.forEach((baseRec, idx) => {
    const altUrl = baseRec.moshaf[0].server + fileName;
    if (!sources.some(item => item.url === altUrl)) {
      sources.push({
        url: altUrl,
        label: idx === 0 ? `${baseRec.name} (بديل مباشر)` : `${baseRec.name} (بديل إضافي)`,
        backup: true
      });
    }
  });

  return sources;
}

function setPlayerBarVisible(visible){
  $('playerBar').classList.toggle('show', Boolean(visible));
  document.body.classList.toggle('player-active', Boolean(visible));
}

function setNowDisplay(text, isBackup){
  $('now').innerHTML = text + (isBackup ? ' <span id="note">(بديل تلقائي)</span>' : '');
}

function loadSourceAt(idx, shouldPlay, seekSec = 0){
  if (!sourceList.length) return;
  if (idx >= sourceList.length) {
    setNowDisplay('تعذّر تشغيل الصوت حالياً، جرّب شيخاً آخر أو تأكد من الإنترنت', true);
    return;
  }

  sourceIndex = idx;
  const item = sourceList[idx];
  setNowDisplay(item.label, item.backup);

  switchingSource = true;
  quran.src = item.url;
  quran.load();

  const onLoaded = () => {
    quran.removeEventListener('loadedmetadata', onLoaded);
    switchingSource = false;
    if (seekSec && isFinite(seekSec) && seekSec > 0 && seekSec < quran.duration) {
      quran.currentTime = seekSec;
    }
    syncHighlightWithAudio();
  };
  quran.addEventListener('loadedmetadata', onLoaded);

  if (shouldPlay) {
    quran.play().catch(() => {
      if (!switchingSource && sourceIndex + 1 < sourceList.length) {
        loadSourceAt(sourceIndex + 1, true, seekSec);
      }
    });
  } else {
    switchingSource = false;
  }
}

/* ---------------- شاشة الترحيب ---------------- */
let greetTimer = null;
let progressTimer = null;

function finishAppleWelcome(){
  clearInterval(greetTimer);
  clearInterval(progressTimer);
  $('appleWelcome').classList.add('done');
}

(function initWelcomeScreen(){
  let idx = 0;
  const textEl = $('appleHelloText');
  const langEl = $('appleHelloLang');
  textEl.textContent = APPLE_GREETINGS[0].word;
  langEl.textContent = APPLE_GREETINGS[0].lang;

  greetTimer = setInterval(() => {
    idx = (idx + 1) % APPLE_GREETINGS.length;
    textEl.classList.add('swap');
    setTimeout(() => {
      textEl.textContent = APPLE_GREETINGS[idx].word;
      langEl.textContent = APPLE_GREETINGS[idx].lang;
      textEl.classList.remove('swap');
    }, 240);
  }, 950);

  let pct = 0;
  const barEl = $('appleProgressBar');
  progressTimer = setInterval(() => {
    pct += 2.5;
    barEl.style.width = Math.min(pct, 100) + '%';
    if (pct >= 100) {
      setTimeout(finishAppleWelcome, 250);
    }
  }, 150);
})();

$('skipWelcomeBtn').onclick = finishAppleWelcome;

/* ---------------- السور وعرض المصحف ---------------- */
async function loadSurahs(){
  try {
    const res = await fetch('https://api.alquran.cloud/v1/surah');
    surahs = (await res.json()).data;
    renderList($('q').value);
  } catch (_) {
    $('list').innerHTML = '<p class="msg">تعذّر تحميل السور. تأكد من الاتصال بالإنترنت.</p>';
  }
}

function renderList(term){
  const t = norm(term || '');
  const filtered = surahs.filter(s =>
    !t ||
    norm(s.name).includes(t) ||
    String(s.number) === t ||
    s.englishName.toLowerCase().includes(t.toLowerCase())
  );

  $('list').innerHTML = filtered.length
    ? filtered.map(s => `
      <div class="s ${current === s.number ? 'on' : ''}" data-n="${s.number}">
        <div class="n">${toAr(s.number)}</div>
        <div>${s.name.replace('سُورَةُ ', '')}<small>${s.numberOfAyahs} آية · ${s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}</small></div>
      </div>
    `).join('')
    : '<p class="msg">لا توجد سورة بهذا الاسم.</p>';
}

$('q').oninput = e => renderList(e.target.value);
$('list').onclick = e => {
  const row = e.target.closest('.s');
  if (row) openSurah(+row.dataset.n, false);
};

function showAudioPrompt(surahName){
  if (!current || audioRequested) {
    $('audioPrompt').classList.remove('show');
    return;
  }
  const label = surahName ? `${surahName} — دوس هنا لو عايز تشغل الصوت بتاع السورة` : 'دوس هنا لو عايز تشغل الصوت بتاع السورة';
  $('audioPromptText').textContent = label;
  $('audioPrompt').classList.add('show');
}

$('audioPromptBtn').onclick = () => {
  if (!current) return;
  audioRequested = true;
  setPlayerBarVisible(true);
  $('audioPrompt').classList.remove('show');
  sourceList = getSourcesForSurah(current);
  loadSourceAt(0, true, 0);
};

async function openSurah(surahNum, autoPlay){
  current = surahNum;
  activeAyahNumber = null;
  applyAyahHighlight(null);
  audioRequested = Boolean(autoPlay);
  setPlayerBarVisible(audioRequested);
  renderList($('q').value);

  const surahTitle = surahs[surahNum - 1]?.name || `سورة رقم ${toAr(surahNum)}`;
  $('title').textContent = surahTitle;
  $('pTitle').textContent = surahTitle;
  $('bsm').textContent = '';
  $('text').innerHTML = '<p class="msg">جارٍ التحميل…</p>';

  sourceList = getSourcesForSurah(surahNum);
  if (autoPlay) {
    loadSourceAt(0, true, 0);
  } else {
    quran.pause();
    if (sourceList[0]) {
      sourceIndex = 0;
      quran.src = sourceList[0].url;
      setNowDisplay(sourceList[0].label, sourceList[0].backup);
    }
  }
  showAudioPrompt(surahTitle);

  try {
    const selectedLang = $('langSelect').value;
    const isArabic = selectedLang === 'ar.uthmani';
    const edition = isArabic ? 'quran-uthmani' : selectedLang;

    const resp = await fetch(`https://api.alquran.cloud/v1/surah/${surahNum}/${edition}`);
    const data = (await resp.json()).data;
    const ayahs = data.ayahs || [];

    loadVerseTimingsInBackground(surahNum, ayahs);

    const textBox = $('text');
    if (isArabic) {
      textBox.className = 'moshaf-page';
      textBox.setAttribute('dir', 'rtl');

      const showBasmalah = surahNum !== 9;
      const basmalahText = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
      $('bsm').innerHTML = showBasmalah
        ? basmalahText + (surahNum === 1 ? ` <span class="a">${toAr(1)}</span>` : '')
        : '';

      textBox.innerHTML = ayahs.map(a => {
        let verseBody = a.text.replace(/^\uFEFF/, '').trim();
        if (showBasmalah && a.numberInSurah === 1) {
          if (surahNum === 1) return '';
          const parts = verseBody.split(/\s+/);
          if (norm(parts[0]) === 'بسم') {
            verseBody = parts.slice(4).join(' ');
          }
        }
        return `<span class="ayah-span" data-ayah-block="${a.numberInSurah}">${verseBody} <span class="a" data-ayah="${a.numberInSurah}" title="الآية ${toAr(a.numberInSurah)}">${toAr(a.numberInSurah)}</span></span>`;
      }).join(' ');
    } else {
      $('bsm').innerHTML = '';
      const isRtl = selectedLang.startsWith('ar.') || selectedLang.startsWith('ur.');
      textBox.className = 'moshaf-page foreign-page';
      textBox.setAttribute('dir', isRtl ? 'rtl' : 'ltr');

      textBox.innerHTML = ayahs.map(a =>
        `<span class="ayah-span" data-ayah-block="${a.numberInSurah}">${a.text.trim()} <span class="a" data-ayah="${a.numberInSurah}" title="الآية ${toAr(a.numberInSurah)}">${a.numberInSurah}</span></span>`
      ).join(' ');
    }

    $('reader').scrollTop = 0;
  } catch (_) {
    $('text').innerHTML = '<p class="msg">تعذّر تحميل النص.</p>';
  }
}

$('langSelect').onchange = () => {
  if (current) openSurah(current, false);
};

$('text').onclick = async e => {
  const badge = e.target.closest('.a[data-ayah]');
  if (!badge || !current) return;

  const ayahNum = Number(badge.dataset.ayah);
  audioRequested = true;
  setPlayerBarVisible(true);
  $('audioPrompt').classList.remove('show');
  applyAyahHighlight(ayahNum);

  $('pTitle').textContent = `${surahs[current - 1]?.name || ''} — آية ${toAr(ayahNum)}`;
  setNowDisplay('جارٍ تحميل صوت الآية…', false);

  try {
    const resp = await fetch(`https://api.alquran.cloud/v1/ayah/${current}:${ayahNum}/ar.alafasy`);
    const info = (await resp.json()).data;
    if (info && info.audio) {
      usingExactTimings = false;
      refreshSyncStatus();
      ayahSegments = [{ ayah: ayahNum, startRatio: 0, endRatio: 1, startSec: null, endSec: null }];
      quran.src = info.audio;
      setNowDisplay(`مشاري العفاسي · آية ${toAr(ayahNum)}`, false);
      quran.play().catch(() => {});
    }
  } catch (_) {
    sourceList = getSourcesForSurah(current);
    loadSourceAt(0, true, 0);
  }
};

/* ---------------- أحداث عنصر الصوت ---------------- */
quran.addEventListener('timeupdate', () => {
  if (isFinite(quran.duration) && quran.duration > 0) {
    const pct = (quran.currentTime / quran.duration) * 1000;
    $('seek').value = pct;
    $('seek').style.setProperty('--v', (pct / 10) + '%');
    $('tCur').textContent = fmtTime(quran.currentTime);
    $('tDur').textContent = fmtTime(quran.duration);
    syncHighlightWithAudio();
  }
});

quran.addEventListener('seeked', syncHighlightWithAudio);

quran.addEventListener('play', () => {
  $('pp').textContent = '⏸';
  $('eq').classList.add('on');
  syncHighlightWithAudio();
});

quran.addEventListener('pause', () => {
  $('pp').textContent = '▶';
  $('eq').classList.remove('on');
});

quran.addEventListener('error', () => {
  if (switchingSource || !current) return;
  const resumePlay = !quran.paused || audioRequested;
  if (sourceIndex + 1 < sourceList.length) {
    loadSourceAt(sourceIndex + 1, resumePlay, quran.currentTime || 0);
  } else {
    setNowDisplay('تعذّر تشغيل الصوت من السيرفر حالياً', true);
  }
});

quran.addEventListener('ended', () => {
  applyAyahHighlight(null);
  if (current && current < 114) {
    openSurah(current + 1, true);
  }
});

$('pp').onclick = () => {
  if (!quran.src && current) {
    sourceList = getSourcesForSurah(current);
    loadSourceAt(0, true, 0);
    return;
  }
  quran.paused ? quran.play().catch(() => {}) : quran.pause();
};

$('prev').onclick = () => {
  if (current > 1) openSurah(current - 1, true);
};

$('next').onclick = () => {
  if (current < 114) openSurah(current + 1, true);
};

$('seek').oninput = e => {
  if (isFinite(quran.duration) && quran.duration > 0) {
    quran.currentTime = (e.target.value / 1000) * quran.duration;
    syncHighlightWithAudio();
  }
};

$('vol').oninput = e => {
  const level = e.target.value / 100;
  quran.volume = level;
  quran.muted = level === 0;
  $('mute').textContent = quran.muted ? '🔇' : '🔊';
  e.target.style.setProperty('--v', e.target.value + '%');
};
$('vol').style.setProperty('--v', '100%');

$('mute').onclick = () => {
  quran.muted = !quran.muted;
  $('mute').textContent = quran.muted ? '🔇' : '🔊';
};

let speedIndex = 0;
$('spd').onclick = () => {
  speedIndex = (speedIndex + 1) % SPEEDS.length;
  quran.playbackRate = SPEEDS[speedIndex];
  $('spd').textContent = SPEEDS[speedIndex] + '×';
};

/* ---------------- الشيوخ والروايات ---------------- */
async function loadReciters(){
  reciters = BASE_RECITERS.map((item, idx) => ({ ...item, id: item.id || ('base_' + idx) }));
  fillReciters('');
  pickReciter(reciters[0].id);

  try {
    const resp = await fetch('https://www.mp3quran.net/api/v3/reciters?language=ar');
    const apiItems = ((await resp.json()).reciters || []).filter(x => x.moshaf && x.moshaf.length);
    if (apiItems.length) {
      const seen = new Set(reciters.map(x => norm(x.name)));
      const extra = apiItems.filter(x => !seen.has(norm(x.name)));
      reciters = [...reciters, ...extra];
      fillReciters($('rq').value);
      if (rec) $('reciter').value = rec.id;
    }
  } catch (_) {}
}

function fillReciters(term){
  const t = norm(term || '');
  const list = reciters.filter(r => !t || norm(r.name).includes(t));
  $('reciter').innerHTML = list.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
  if (rec && list.some(r => String(r.id) === String(rec.id))) {
    $('reciter').value = rec.id;
  }
  $('rcount').textContent = `${toAr(list.length)} شيخ`;
}

function pickReciter(id){
  rec = reciters.find(r => String(r.id) === String(id)) || reciters[0];
  if (!rec) return;
  $('reciter').value = rec.id;
  $('moshaf').innerHTML = rec.moshaf.map((m, idx) =>
    `<option value="${idx}">${m.name} (${toAr(m.surah_total || 114)} سورة)</option>`
  ).join('');

  let idx = rec.moshaf.findIndex(m => m.name.includes('حفص') && m.name.includes('مرتل'));
  if (idx < 0) idx = rec.moshaf.findIndex(m => m.name.includes('حفص'));
  setMoshaf(idx < 0 ? 0 : idx);
}

function setMoshaf(idx){
  if (!rec || !rec.moshaf[idx]) return;
  mos = rec.moshaf[idx];
  $('moshaf').value = idx;
  renderList($('q').value);

  if (current) {
    const pos = quran.currentTime || 0;
    const shouldPlay = !quran.paused || audioRequested;
    sourceList = getSourcesForSurah(current);
    loadSourceAt(0, shouldPlay, pos);
    showAudioPrompt(surahs[current - 1]?.name || '');

    const currentAyahs = Array.from(document.querySelectorAll('#text .ayah-span')).map((el, i) => ({
      numberInSurah: Number(el.dataset.ayahBlock) || (i + 1),
      text: el.textContent || ''
    }));
    if (currentAyahs.length) {
      loadVerseTimingsInBackground(current, currentAyahs);
    }
  } else {
    setNowDisplay(`${rec.name} · ${mos.name}`, false);
  }
}

$('rq').oninput = e => fillReciters(e.target.value);
$('reciter').onchange = e => pickReciter(e.target.value);
$('moshaf').onchange = e => setMoshaf(+e.target.value);

/* ---------------- مواقيت الصلاة ---------------- */
async function loadTimings(url){
  try {
    const resp = await fetch(url);
    timings = (await resp.json()).data.timings;
    renderPrayers();
    tickPrayers();
  } catch (_) {
    $('prayers').innerHTML = '<p class="msg" style="grid-column:1/-1">تعذّر تحميل المواقيت.</p>';
  }
}

const byCityUrl = () =>
  `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent($('city').value)}&country=${encodeURIComponent($('country').value)}&method=5`;

$('load').onclick = () => loadTimings(byCityUrl());
$('geo').onclick = () => navigator.geolocation?.getCurrentPosition(
  pos => loadTimings(`https://api.aladhan.com/v1/timings?latitude=${pos.coords.latitude}&longitude=${pos.coords.longitude}&method=5`),
  () => alert('لم نتمكن من تحديد موقعك. اكتب المدينة يدويًا.')
);

const getPrayerRows = () => Object.keys(PRAYER_NAMES).map(key => ({
  key,
  time: timings[key].slice(0, 5)
}));

function renderPrayers(){
  if (!timings) return;
  $('prayers').innerHTML = getPrayerRows().map(p =>
    `<div class="p" id="p-${p.key}"><b>${PRAYER_NAMES[p.key]}</b><span>${toAr(p.time)}</span></div>`
  ).join('');
}

function tickPrayers(){
  if (!timings) return;
  const now = new Date();
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let nextPrayer = null;

  for (const p of getPrayerRows()) {
    const [h, m] = p.time.split(':').map(Number);
    const sec = h * 3600 + m * 60;
    if (sec > nowSec && !nextPrayer) {
      nextPrayer = { ...p, sec };
    }
  }

  document.querySelectorAll('.p').forEach(el => el.classList.remove('next'));

  if (nextPrayer) {
    $(`p-${nextPrayer.key}`)?.classList.add('next');
    const diff = nextPrayer.sec - nowSec;
    const pad2 = n => String(n).padStart(2, '0');
    const hStr = toAr(pad2(Math.floor(diff / 3600)));
    const mStr = toAr(pad2(Math.floor((diff % 3600) / 60)));
    const sStr = toAr(pad2(diff % 60));
    $('count').innerHTML = `باقي على صلاة ${PRAYER_NAMES[nextPrayer.key]}: <bdi dir="ltr">${hStr}:${mStr}:${sStr}</bdi>`;
  } else {
    $('count').textContent = 'انتهت صلوات اليوم، الفجر غدًا بإذن الله';
  }
}

setInterval(tickPrayers, 1000);

/* ---------------- السبحة الإلكترونية ---------------- */
let tasbeehCount = Number(localStorage.getItem('tasbeeh_count') || 0);

function getActiveDhikr(){
  return $('dhikrSelect').value === 'custom'
    ? ($('customDhikr').value.trim() || 'ذِكْر')
    : $('dhikrSelect').value;
}

function updateTasbeehUI(){
  localStorage.setItem('tasbeeh_count', tasbeehCount);
  $('tasbeehCount').textContent = toAr(tasbeehCount);
  $('activeDhikr').textContent = getActiveDhikr();
}

$('dhikrSelect').onchange = () => {
  $('customDhikr').style.display = $('dhikrSelect').value === 'custom' ? 'block' : 'none';
  updateTasbeehUI();
};

$('customDhikr').oninput = updateTasbeehUI;
$('tasbeehTap').onclick = () => { tasbeehCount++; updateTasbeehUI(); };
$('tasbeehMinus').onclick = () => { if (tasbeehCount > 0) { tasbeehCount--; updateTasbeehUI(); } };
$('tasbeehReset').onclick = () => { tasbeehCount = 0; updateTasbeehUI(); };
updateTasbeehUI();

/* ---------------- الرسائل الدعوية ---------------- */
let dawahIndex = 0;

function renderDawahItem(){
  const item = DAWAH_ITEMS[dawahIndex % DAWAH_ITEMS.length];
  $('dawahText').textContent = item.q;
  $('dawahSource').textContent = item.s;
}

$('nextDawah').onclick = () => { dawahIndex++; renderDawahItem(); };
$('copyDawah').onclick = () => {
  const item = DAWAH_ITEMS[dawahIndex % DAWAH_ITEMS.length];
  navigator.clipboard?.writeText(`${item.q}\n${item.s}`).catch(() => {});
};
renderDawahItem();

/* ---------------- بدء التشغيل ---------------- */
refreshSyncStatus();
loadSurahs();
loadReciters();
loadTimings(byCityUrl());