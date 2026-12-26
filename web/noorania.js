'use strict';
/*
 * رفيق — القاعدة النورانية: تعلّم قراءة القرآن من الصفر في 17 درساً
 * - شاشات: الدروس ← الدرس (شبكة مجموعاته، أو «اختبرني») ← المقطع (استمع، كرّر، سجّل وقارن، أتقنته) ← نهاية الدرس.
 * - المحتوى والتقدّم في core/noorania.js، والصوت والتسجيل في noorania-audio.js. التقدّم يُزامَن (infra/toolsync.js).
 * - مخفية عن المستخدمين حتى يكتمل صوت القارئ: NOORANIA_LIVE. قبل تفعيلها: tests/unit/noorania.test.js يتأكد من الصوت كله ومن إذن الميكروفون.
 * يعتمد على: tools.js و ui/common.js (PLAY_IC, STOP_IC) و app.js (S, render, esc, toast, haptic, TICK).
 */
const NOORANIA_LIVE = false;
const nooraniaOn = () => NOORANIA_LIVE || !!window.RAFIQ_DEMO;
let nqData = null, nqLessons = null, nqLoading = null, nqFail = false;
function loadNoorania() {
  if (nqData) return Promise.resolve(nqData);
  if (nqLoading) return nqLoading;
  nqLoading = Promise.all([fetch('data/noorania.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status))), nqLoadIndex()])
    .then(([d]) => { nqData = d; nqLessons = Noorania.lessons(d); return d; })
    .catch(e => { nqLoading = null; throw e; });
  return nqLoading;
}
const nqUI = { lesson: 0, group: -1, v: 0, quiz: null, end: false, peaks: {} };   // group -1: شبكة الدرس
const NQ_MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';

/* ---------- التقدّم ---------- */
const nqKey = () => 'rafiq.noorania.' + (S.session ? S.session.user.id : 'anon');
function nqDoc() { let d = null; try { d = JSON.parse(localStorage.getItem(nqKey())); } catch (e) { d = null; } return Noorania.clean(d); }
function nqSave(d) { try { localStorage.setItem(nqKey(), JSON.stringify(d)); } catch (e) { toast('تعذّر الحفظ على هذا الجهاز'); return; } ToolSync.touch('noorania'); }
// صفّها في «أدوات الرحلة»، وسطر الدعوة في فهرس المصحف
function nooraniaRow() {
  if (!nooraniaOn()) return '';
  const d = nqDoc(), n = Noorania.LESSONS.filter(l => Noorania.tally(d, l).full).length;
  return `<button class="tl-row" data-tool="noorania" aria-label="القاعدة النورانية"><span class="tl-ic sm">${toolIcon('noorania')}</span>
    <span class="tl-row-text"><b>القاعدة النورانية</b><small>تعلّم قراءة القرآن من الصفر</small></span>${d.at ? `<span class="nq-n">${n} / ${Noorania.LESSONS.length}</span>` : ''}<span class="tl-chev" aria-hidden="true">‹</span></button>`;
}
const nooraniaHint = () => (nooraniaOn() ? '<button class="link-btn nq-hint" data-tool="noorania">تتعلّم القراءة؟ ابدأ بالقاعدة النورانية ‹</button>' : '');

/* ---------- أجزاء ---------- */
const nqTop = (back, right = '') => `<div class="topbar"><button class="circle-btn" data-nq="${back}" aria-label="رجوع">›</button><span class="nq-pos">${right}</span><span style="width:44px"></span></div>`;
const nqGlyph = (t, g) => `<span class="nq-g${g && g.quran ? ' q' : ''}" data-raw>${esc(t)}</span>`;
const nqNote = '<p class="footnote">اقرأ على معلّم أو من يُتقن التلاوة إن استطعت، فالتطبيق يعينك على التكرار ولا يصحّح نطقك.</p>';
const nqBtn = (act, icon, label, on = false, dis = false) => `<button class="nq-ctl${on ? ' on' : ''}" data-nq="${act}" ${dis ? 'disabled' : ''}><i>${icon}</i><small>${label}</small></button>`;

/* ---------- الشاشات ---------- */
function nqHome() {
  const d = nqDoc(), at = d.at ? nqLessons[d.at[0] - 1] : null, next = at && !Noorania.tally(d, at).full ? at : nqLessons.find(l => !Noorania.tally(d, l).full) || nqLessons[0];
  const t = Noorania.tally(d, next), started = !!d.at;
  const row = l => { const x = Noorania.tally(d, l); return `<button class="tl-row nq-row" data-nq="lesson" data-n="${l.n}"><span class="nw-n${x.full ? ' done' : ''}">${x.full ? '✓' : l.n}</span>
    <span class="tl-row-text"><b>${l.name}</b><small>${l.sub}</small></span><span class="nq-n">${x.done && !x.full ? `${x.done} / ${x.total}` : ''}</span></button>`; };
  return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">القاعدة النورانية</h1><p class="subtitle">تعلّم قراءة القرآن من الصفر، 17 درساً</p>
  <button class="nq-hero" data-nq="lesson" data-n="${next.n}" ${started ? 'data-resume="1"' : ''}><small>${started ? 'تابع من حيث وقفت' : 'ابدأ من هنا'}</small><b>${next.n} · ${next.name}</b>
    <span class="ss-bar" aria-hidden="true"><i style="width:${Math.round(t.done / t.total * 100)}%"></i></span><span class="nq-go">${started ? 'أكمل الدرس' : 'ابدأ'}</span></button>
  ${Noorania.STAGES.map((s, i) => `<section class="tools-group"><h2>${s}</h2><div class="tl-list">${nqLessons.filter(l => l.stage === i).map(row).join('')}</div></section>`).join('')}
  <p class="footnote">ترتيب الدروس للشيخ نور محمد حقاني. والكلمات من ${esc(nqData.source)}.</p>`;
}
function nqLessonHTML(l) {
  const d = nqDoc(), quiz = nqAudio.index && l.n !== 17;
  const cells = l.groups.map((g, i) => { const s = Noorania.state(d, l.n, i); return `<button class="nq-cell${s === 1 ? ' ok' : s === 2 ? ' rv' : ''}" data-nq="group" data-i="${i}" aria-label="${esc(g.name || g.g)}${s === 1 ? '، أتقنته' : s === 2 ? '، يحتاج مراجعة' : ''}">${nqGlyph(g.g, g)}</button>`; }).join('');
  const wide = l.groups[0].aya ? 'aya' : l.groups[0].syl || l.n === 3 ? 'words' : '';
  return `${nqTop('home', `الدرس ${l.n}`)}<h1 class="large-title">${l.name}</h1><p class="subtitle">${l.sub}</p>
  ${quiz ? `<div class="seg two nq-seg" role="group"><button data-nq="tab" data-v="" aria-pressed="${!nqUI.quiz}">الدرس</button><button data-nq="tab" data-v="quiz" aria-pressed="${!!nqUI.quiz}">اختبرني</button></div>` : ''}
  ${nqUI.quiz ? nqQuizHTML() : `<div class="nq-grid ${wide}">${cells}</div>
  <p class="nq-key"><span><i class="ok"></i>أتقنته</span><span><i class="rv"></i>يحتاج مراجعة</span></p>${l.n === 1 ? '<p class="nq-key">الحروف المفخّمة: خ ص ض غ ط ق ظ</p>' : ''}${nqNote}`}`;
}
function nqQuizHTML() {
  const q = nqUI.quiz;
  return `<div class="nq-quiz"><p>استمع، ثم اختر ما سمعته</p>${nqBtn('quiz-play', PLAY_IC, 'استمع', nqAudio.playing === 'quiz')}
    <div class="nq-opts">${q.opts.map((o, i) => `<button class="nq-cell${q.picked !== null && o === q.right ? ' ok' : q.picked === i ? ' no' : ''}" data-nq="answer" data-i="${i}" ${q.picked !== null ? 'disabled' : ''}>${nqGlyph(o.t, o)}</button>`).join('')}</div>
    ${q.picked === null ? '' : `<p class="nq-said" role="status">${q.opts[q.picked] === q.right ? 'أحسنت' : 'الصحيح باللون الذهبي، وأضفناه إلى المراجعة'}</p><button class="primary" data-nq="quiz-next">التالي</button>`}</div>`;
}
const nqWave = (p, who) => `<span class="nq-wave ${who}" aria-hidden="true">${(p || Array(36).fill(0.08)).map(x => `<i style="height:${Math.max(8, Math.round(x * 100))}%"></i>`).join('')}</span>`;
function nqItemHTML(l) {
  const g = l.groups[nqUI.group], v = g.v[nqUI.v], s = Noorania.state(nqDoc(), l.n, nqUI.group), id = v.clip, play = nqAudio.playing, mine = !!nqAudio.mineUrl;
  const has = nqAudio.index, syl = id ? nqSylCount(id) : 0;
  return `${nqTop('lesson-back', `${nqUI.group + 1} من ${l.groups.length}`)}
  <div class="nq-card${g.aya ? ' aya' : ''}">${nqGlyph(v.t, g)}${g.name && l.n <= 2 ? `<p class="nq-name">${g.name}</p>` : ''}${g.heavy ? '<span class="nq-chip">مفخّم</span>' : ''}${g.sub ? `<small>${esc(g.sub)}</small>` : ''}</div>
  ${g.forms ? `<div class="nq-forms">${g.forms.map((f, i) => `<span><b data-raw>${f}</b><small>${['أول', 'وسط', 'آخر'][i]}</small></span>`).join('')}</div>` : ''}
  ${g.v.length > 1 ? `<div class="nq-forms" role="group" aria-label="الأشكال">${g.v.map((x, i) => `<button data-nq="v" data-i="${i}" aria-pressed="${i === nqUI.v}">${nqGlyph(x.t, g)}</button>`).join('')}</div>` : ''}
  ${v.say ? `<button class="nq-say" data-nq="spell"><small>التهجّي</small><span>${v.say} ← <b>${v.t}</b></span></button>` : ''}
  ${g.syl && g.syl.length > 1 ? `<div class="nq-syl" aria-label="مقاطع الكلمة">${g.syl.map((x, i) => (syl ? `<button data-nq="syl" data-i="${i}" aria-pressed="${play === `${id}-s${i + 1}`}">${x}</button>` : `<span>${x}</span>`)).join('')}</div>` : ''}
  <div class="nq-ctls">${nqBtn('play', PLAY_IC, 'استمع', play === 'one')}${nqBtn('repeat', PLAY_IC, 'كرّر 3', play === 'rep')}${nqBtn('record', nqAudio.recording ? STOP_IC : NQ_MIC, nqAudio.recording ? 'أوقف' : 'سجّل صوتك', nqAudio.recording)}</div>
  ${has ? '' : '<p class="nq-wait">صوت القارئ قيد التسجيل، ويُضاف قريباً بإذن الله.</p>'}
  ${mine ? `<div class="nq-cmp"><h2>قارن</h2><button data-nq="play" ${has ? '' : 'disabled'}><b>القارئ</b>${nqWave(nqUI.peaks.r, 'r')}${PLAY_IC}</button><button data-nq="mine"><b>أنت</b>${nqWave(nqUI.peaks.m, 'm')}${PLAY_IC}</button>
    <small>تسجيلك في هذه الشاشة فقط: لا يُحفظ ولا يُرفع.</small></div>` : ''}
  <div class="nq-two"><button class="ss-btn${s === 2 ? ' on' : ''}" data-nq="mark" data-s="2" aria-pressed="${s === 2}">يحتاج مراجعة</button><button class="ss-btn${s === 1 ? ' on' : ''}" data-nq="mark" data-s="1" aria-pressed="${s === 1}">أتقنته ✓</button></div>
  <div class="nq-two"><button class="ss-btn" data-nq="step" data-d="-1" ${nqUI.group ? '' : 'disabled'}>السابق</button><button class="ss-btn wide" data-nq="step" data-d="1">${nqUI.group === l.groups.length - 1 ? 'إنهاء' : 'التالي'}</button></div>`;
}
function nqEndHTML(l) {
  const d = nqDoc(), rv = l.groups.map((g, i) => [g, i]).filter(([, i]) => Noorania.state(d, l.n, i) === 2), t = Noorania.tally(d, l), next = nqLessons[l.n];
  return `${nqTop('lesson-back')}<div class="nq-card end"><span class="nq-tick">${TICK}</span><h1>${t.full ? `أتممت درس ${l.name}` : `وصلت إلى آخر ${l.name}`}</h1><p>${t.full ? 'تقبّل الله منك' : `أتقنت ${t.done} من ${t.total}`}</p></div>
  ${rv.length ? `<div class="panel"><h3>راجع هذه قبل الدرس التالي</h3><div class="nq-grid">${rv.slice(0, 15).map(([g, i]) => `<button class="nq-cell rv" data-nq="group" data-i="${i}">${nqGlyph(g.g, g)}</button>`).join('')}</div></div>` : ''}
  <div class="nq-two"><button class="ss-btn" data-nq="again">أعد الدرس</button>${next ? `<button class="ss-btn wide" data-nq="lesson" data-n="${next.n}">${next.name} ‹</button>` : '<button class="ss-btn wide" data-nq="home">كل الدروس</button>'}</div>${nqNote}`;
}
function renderNoorania() {
  if (!nqData) {
    loadNoorania().then(() => { if (nqOpen()) render(); }).catch(() => { nqFail = true; if (nqOpen()) render(); });
    return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
      <h1 class="large-title">القاعدة النورانية</h1><p class="subtitle">${nqFail ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const l = nqLessons[nqUI.lesson - 1];
  return !l ? nqHome() : nqUI.end ? nqEndHTML(l) : nqUI.group >= 0 ? nqItemHTML(l) : nqLessonHTML(l);
}
const nqOpen = () => view === 'tools' && toolState.open === 'noorania';
Object.assign(TOOLS_BY_ID.noorania, { ready: true, render: renderNoorania, onRender: open => {
  if (open || !(nqUI.lesson || nqAudio.playing || nqAudio.mineUrl || nqAudio.recording)) return;
  nqStop(); nqForget(); Object.assign(nqUI, { lesson: 0, group: -1, v: 0, quiz: null, end: false });
} });

/* ---------- التفاعل ---------- */
const nqRedraw = () => { if (nqOpen()) render(); };
function nqGo(patch) {   // شاشة أخرى: يتوقف الصوت ويُنسى التسجيل
  nqStop(); nqForget();
  Object.assign(nqUI, { v: 0, quiz: null, end: false, peaks: {} }, patch);
  if (nqUI.lesson && nqUI.group >= 0) nqSave({ ...nqDoc(), at: [nqUI.lesson, nqUI.group, Date.now()] });
  render(); window.scrollTo(0, 0);
}
function nqQuiz() { nqUI.quiz = { ...Noorania.question(nqLessons[nqUI.lesson - 1], Math.random), picked: null }; }
const nqQuizPlay = () => nqPlay([nqUI.quiz.right.clip], { key: 'quiz', onChange: nqRedraw });
async function nqCompare() {   // بعد التسجيل: شكل الصوتين
  nqRedraw();
  if (!nqAudio.mineUrl) return;
  const v = nqLessons[nqUI.lesson - 1].groups[nqUI.group].v[nqUI.v], url = nqAudio.mineUrl;
  const [m, r] = await Promise.all([nqPeaks(url), v.clip && nqHas(v.clip) ? nqPeaks(`${NQ_BASE}${v.clip}.mp3`) : null]);
  if (url === nqAudio.mineUrl) { nqUI.peaks = { m, r }; nqRedraw(); }
}
onToolClick('noorania', e => {
  const b = e.target.closest('[data-nq]');
  if (!b || !nqLessons) return;
  const l = nqLessons[nqUI.lesson - 1], g = l && l.groups[nqUI.group], v = g && g.v[nqUI.v], i = Number(b.dataset.i), ids = v && (v.clip ? [v.clip] : v.spell);
  switch (b.dataset.nq) {
    case 'home': nqGo({ lesson: 0, group: -1 }); return;
    case 'lesson': { const at = nqDoc().at, n = Number(b.dataset.n), back = b.dataset.resume && at && at[0] === n && at[1] < nqLessons[n - 1].groups.length; nqGo({ lesson: n, group: back ? at[1] : -1 }); return; }
    case 'lesson-back': nqGo({ group: -1 }); return;
    case 'again': nqGo({ group: 0 }); return;
    case 'group': nqGo({ group: i }); return;
    case 'step': { const n = nqUI.group + Number(b.dataset.d); if (n >= l.groups.length) nqGo({ end: true }); else if (n >= 0) nqGo({ group: n }); return; }
    case 'v': nqStop(); nqForget(); nqUI.v = i; nqUI.peaks = {}; render(); if (nqHas(g.v[i].clip)) nqPlay([g.v[i].clip], { key: 'one', onChange: nqRedraw }); return;
    case 'play': if (nqAudio.playing === 'one') { nqStop(); render(); } else nqPlay(ids, { key: 'one', onChange: nqRedraw }); return;
    case 'repeat': if (nqAudio.playing === 'rep') { nqStop(); render(); } else nqPlay(ids, { key: 'rep', times: 3, onChange: nqRedraw }); return;
    case 'spell': nqPlay(v.spell, { key: 'spell', onChange: nqRedraw }); return;
    case 'syl': nqPlay([`${v.clip}-s${i + 1}`], { onChange: nqRedraw }); return;
    case 'record': nqRecord(nqCompare); return;
    case 'mine': nqPlayMine(nqRedraw); return;
    case 'mark': { const d = nqDoc(), s = Number(b.dataset.s); haptic(); nqSave(Noorania.mark(d, l.n, nqUI.group, Noorania.state(d, l.n, nqUI.group) === s ? 0 : s, Date.now())); render(); return; }
    case 'tab': nqStop(); if (b.dataset.v) { nqQuiz(); render(); nqQuizPlay(); } else { nqUI.quiz = null; render(); } return;
    case 'quiz-play': nqQuizPlay(); return;
    case 'answer': { const q = nqUI.quiz; q.picked = i; if (q.opts[i] !== q.right) nqSave(Noorania.mark(nqDoc(), l.n, q.right.g, 2, Date.now())); render(); return; }
    case 'quiz-next': nqQuiz(); render(); nqQuizPlay(); return;
    default:
  }
});
