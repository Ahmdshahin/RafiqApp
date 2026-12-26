'use strict';
/*
 * رفيق — صوت القاعدة النورانية: تشغيل مقاطع القارئ، وتسجيل صوت المتعلّم للمقارنة.
 * - المقاطع audio/noorania/<القسم-الرقم>.mp3، وفهرسها index.json يولّده tools/noorania/cut.py من تسجيل القارئ.
 * - تسجيل المتعلّم في الذاكرة فقط: لا يُحفظ ولا يُرفع، ويزول بالخروج من المقطع.
 * يعتمد على infra/audio.js (AudioFocus) و app.js (toast).
 */
const NQ_BASE = 'audio/noorania/';
const nqAudio = { index: null, el: null, token: 0, playing: '', rec: null, mine: null, mineUrl: '', recording: false };

// { clips: { '04-001': 1، '10-003': عدد مقاطع الكلمة } } أو null ما دام الصوت لم يُضف
function nqLoadIndex() {
  if (nqAudio.index) return Promise.resolve(nqAudio.index);
  return fetch(NQ_BASE + 'index.json').then(r => (r.ok ? r.json() : null)).then(j => { nqAudio.index = j && j.clips ? j.clips : null; return nqAudio.index; }).catch(() => null);
}
const nqHas = id => !!(nqAudio.index && nqAudio.index[id.replace(/-s\d+$/, '')]);
const nqSylCount = id => (nqAudio.index && nqAudio.index[id] > 1 ? nqAudio.index[id] : 0);

function nqStop() {
  nqAudio.token++;
  if (nqAudio.el) { nqAudio.el.onended = nqAudio.el.onerror = null; nqAudio.el.pause(); }
  nqAudio.playing = '';
  AudioFocus.release('noorania');
}
function nqPlaySrc(src, token) {
  return new Promise((resolve, reject) => {
    if (token !== nqAudio.token) { reject(new Error('stopped')); return; }
    const el = nqAudio.el || (nqAudio.el = new Audio());
    el.onended = resolve; el.onerror = () => reject(new Error('audio'));
    el.src = src;
    el.play().catch(reject);
  });
}
// يشغّل قائمة أصوات بالتتابع، times مرات. key: ما يُميَّز في الشاشة أثناء التشغيل. onChange: عند البدء والانتهاء
async function nqPlay(ids, { times = 1, key = '', gap = 250, onChange = () => {} } = {}) {
  if (!ids.every(nqHas)) { toast('الصوت قيد التسجيل، ويُضاف قريباً بإذن الله'); return; }
  nqStop();
  AudioFocus.claim('noorania', nqStop);
  const token = nqAudio.token;
  nqAudio.playing = key || ids[0]; onChange();
  try {
    for (let i = 0; i < times; i++) {
      for (const id of ids) { await nqPlaySrc(`${NQ_BASE}${id}.mp3`, token); await new Promise(r => setTimeout(r, gap)); }
      if (i < times - 1) await new Promise(r => setTimeout(r, 700));
    }
  } catch (e) { if (e.message === 'audio') toast('تعذّر تشغيل الصوت. تحقق من الاتصال'); }
  if (token === nqAudio.token) { nqStop(); onChange(); }
}

/* ---------- صوتك ---------- */
const nqCanRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
function nqForget() {
  if (nqAudio.recording) nqRecordStop();
  if (nqAudio.mineUrl) URL.revokeObjectURL(nqAudio.mineUrl);
  nqAudio.mine = null; nqAudio.mineUrl = '';
}
async function nqRecord(onChange) {
  if (nqAudio.recording) { nqRecordStop(); return; }
  if (!nqCanRecord()) { toast('التسجيل غير متاح في هذا المتصفح'); return; }
  nqStop(); nqForget();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { toast('لم يُسمح بالميكروفون. فعّله من إعدادات المتصفح لتسجيل صوتك'); return; }
  const rec = new MediaRecorder(stream), parts = [], token = nqAudio.token;
  Object.assign(nqAudio, { rec, recording: true });
  AudioFocus.claim('noorania', nqStop);
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  rec.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    clearTimeout(rec._t);
    Object.assign(nqAudio, { rec: null, recording: false });
    AudioFocus.release('noorania');
    if (parts.length && token === nqAudio.token) { nqAudio.mine = new Blob(parts, { type: rec.mimeType }); nqAudio.mineUrl = URL.createObjectURL(nqAudio.mine); }
    onChange();
  };
  rec.start(); rec._t = setTimeout(nqRecordStop, 15000);   // لا يبقى الميكروفون مفتوحاً
  onChange();
}
function nqRecordStop() { if (nqAudio.rec && nqAudio.rec.state !== 'inactive') nqAudio.rec.stop(); }
async function nqPlayMine(onChange) {
  if (!nqAudio.mineUrl) return;
  nqStop(); AudioFocus.claim('noorania', nqStop);
  const token = nqAudio.token;
  nqAudio.playing = 'mine'; onChange();
  try { await nqPlaySrc(nqAudio.mineUrl, token); } catch (e) { /* توقف */ }
  if (token === nqAudio.token) { nqStop(); onChange(); }
}
// شكل الصوت: n عمود من 0 إلى 1
async function nqPeaks(src, n = 36) {
  try {
    const buf = await (await fetch(src)).arrayBuffer(), Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const data = (await new Ctx(1, 1, 44100).decodeAudioData(buf)).getChannelData(0), step = Math.max(1, Math.floor(data.length / n)), out = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 8) m = Math.max(m, Math.abs(data[j])); out.push(m); }
    const top = Math.max(...out, 0.01);
    return out.map(x => x / top);
  } catch (e) { return null; }
}
