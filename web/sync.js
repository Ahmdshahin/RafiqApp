'use strict';
/*
 * مزامنة السجلات مع Supabase — «الجهاز أولاً»:
 * كل تعديل يُحفظ فوراً على الجهاز ويُعلَّم «بانتظار الرفع»، ثم يُرفع بعد ثانية ونصف.
 * عند كل مزامنة: نسحب من الخادم ← ندمج ← نرفع ما تبقّى.
 * حل التعارض لكل يوم على حدة: الأحدث تعديلاً يفوز (client_updated_at).
 * بلا إنترنت: تبقى التعديلات على الجهاز وتُرفع تلقائياً عند عودة الاتصال.
 *
 * يعتمد على: Auth.client، والمتغيّر العام S، والدوال save / render / settingsHash من app.js.
 * الجداول: انظر supabase/schema.sql
 */
const Sync = (() => {
  const state = { status: 'idle', at: 0, error: '' }; // idle | syncing | synced | offline | setup | error
  let timer = null;
  let running = null;
  let again = false;
  let listening = false;

  const db = () => Auth.client;
  const uid = () => (S.session && S.session.user ? S.session.user.id : null);
  const pendingCount = () => Object.keys(S.pending || {}).length + (S.pendingSettings ? 1 : 0);

  function statusText() {
    const n = Object.keys(S.pending || {}).length;
    const waiting = n ? ` · بانتظار رفع ${n} ${n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? 'أيام' : 'يوماً'}` : '';
    switch (state.status) {
      case 'syncing': return 'جارٍ المزامنة…';
      case 'synced': {
        const t = new Date(state.at);
        return `متزامن · آخر مزامنة ${typeof FMT_TIME !== 'undefined' ? FMT_TIME.format(t) : `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`}${waiting}`;
      }
      case 'offline': return `بلا اتصال — ستتم المزامنة عند عودة الإنترنت${waiting}`;
      case 'setup': return 'قاعدة البيانات لم تُجهَّز بعد: شغّل ملف supabase/schema.sql في Supabase';
      case 'error': return `تعذّرت المزامنة، ستُعاد المحاولة تلقائياً${waiting}`;
      default: return `لم تتم المزامنة بعد${waiting}`;
    }
  }

  function setStatus(status, error) {
    state.status = status;
    state.error = error || '';
    if (status === 'synced') state.at = Date.now();
    const card = document.getElementById('syncCard');
    if (card && typeof syncCardHTML === 'function') { card.outerHTML = syncCardHTML(); return; }
    const el = document.getElementById('syncStatus');
    if (el) {
      el.textContent = statusText();
      el.dataset.state = status;
    }
  }

  function classify(err) {
    const code = String((err && err.code) || '');
    const msg = String((err && err.message) || '').toLowerCase();
    if (code === '42P01' || code === 'PGRST205' || code === 'PGRST202' || msg.includes('could not find the table') || msg.includes('does not exist')) return 'setup';
    if (!navigator.onLine || msg.includes('fetch') || msg.includes('network')) return 'offline';
    return 'error';
  }

  async function pull() {
    const id = uid();
    let changed = false;

    const { data: st, error: e1 } = await db().from('user_settings')
      .select('settings,start_date,client_updated_at').eq('user_id', id).maybeSingle();
    if (e1) throw e1;
    if (st) {
      if ((st.client_updated_at || 0) > (S.settingsU || 0)) {
        S.settings = Object.assign({}, S.settings, st.settings || {});
        S.settingsU = st.client_updated_at;
        S.pendingSettings = false;
        changed = true;
      }
      if (st.start_date && st.start_date < S.startDate) { S.startDate = st.start_date; changed = true; }
    } else {
      S.pendingSettings = true; // أول مزامنة لهذا الحساب
    }

    for (let from = 0; ; from += 1000) {
      const { data, error } = await db().from('day_records')
        .select('day,data,client_updated_at').eq('user_id', id).order('day').range(from, from + 999);
      if (error) throw error;
      for (const r of data) {
        const local = S.days[r.day];
        const lu = local ? (local.u || 0) : 0;
        const ru = Number(r.client_updated_at) || 0;
        if (ru > lu) {
          const d = r.data || {};
          S.days[r.day] = { v: d.v || {}, u: ru };
          if (d.excuse) S.days[r.day].excuse = true;
          if (d.excuseOff) S.days[r.day].excuseOff = true;
          if (d.travel) S.days[r.day].travel = true;
          if (d.r && typeof d.r === 'object') S.days[r.day].r = d.r;
          delete S.pending[r.day];
          if (r.day < S.startDate) S.startDate = r.day;
          changed = true;
        } else if (ru === lu) {
          delete S.pending[r.day];
        }
      }
      if (data.length < 1000) break;
    }

    if (changed) S._sh = settingsHash(); // تغيير قادم من الخادم لا يُعلَّم «بانتظار الرفع»
    return changed;
  }

  async function push() {
    const id = uid();
    const keys = Object.keys(S.pending || {});
    for (let i = 0; i < keys.length; i += 500) {
      const rows = keys.slice(i, i + 500).map(k => {
        const d = S.days[k] || { v: {} };
        const data = { v: d.v || {} };
        if (d.excuse) data.excuse = true;
        if (d.excuseOff) data.excuseOff = true;   // انتهاء أيام العذر في هذا اليوم
        if (d.travel) data.travel = true;
        if (d.r) data.r = d.r;   // محاسبة الليل
        return { user_id: id, day: k, data, client_updated_at: d.u || Date.now() };
      });
      const { error } = await db().from('day_records').upsert(rows, { onConflict: 'user_id,day' });
      if (error) throw error;
      for (const r of rows) {
        const d = S.days[r.day];
        // لا نمسح العلامة إن تغيّر اليوم أثناء الرفع
        if (!d || (d.u || 0) <= r.client_updated_at) delete S.pending[r.day];
      }
    }

    if (S.pendingSettings) {
      const u = S.settingsU || Date.now();
      const { error } = await db().from('user_settings').upsert({
        user_id: id, settings: S.settings, start_date: S.startDate, client_updated_at: u,
      }, { onConflict: 'user_id' });
      if (error) throw error;
      if ((S.settingsU || 0) <= u) S.pendingSettings = false;
    }
  }

  function run() {
    if (!uid() || !db()) return Promise.resolve();
    if (typeof authLost !== 'undefined' && authLost) return Promise.resolve();   // الحساب يحتاج إعادة ربط: لا مزامنة حتى ذلك
    if (running) { again = true; return running; }
    clearTimeout(timer);
    setStatus('syncing');
    const forUser = uid();
    running = (async () => {
      try {
        const changed = await pull();
        await push();
        if (uid() !== forUser) return; // خرج المستخدم أثناء المزامنة
        save();
        setStatus('synced');
        if (changed) render();
      } catch (err) {
        if (uid() !== forUser) return;
        const kind = classify(err);
        setStatus(kind, err && err.message);
        save();
        if (kind === 'error') schedule(30000);
      } finally {
        running = null;
        if (again) { again = false; schedule(800); }
      }
    })();
    return running;
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(run, ms === undefined ? 1500 : ms);
  }

  function listen() {
    if (listening) return;
    listening = true;
    window.addEventListener('online', () => { if (uid()) run(); });
    window.addEventListener('offline', () => { if (uid()) setStatus('offline'); });
    document.addEventListener('visibilitychange', () => {
      // عند العودة للتطبيق: نسحب ما تغيّر من أجهزة أخرى (بحد أدنى 30 ثانية بين كل سحب)
      if (document.visibilityState === 'visible' && uid() && Date.now() - state.at > 30000) run();
    });
  }

  return {
    state,
    statusText,
    pendingCount,

    start() {
      listen();
      state.status = 'idle';
      return run();
    },

    schedule,
    now: run,

    // يرفع ما تبقّى قبل الخروج (بحد أقصى 4 ثوانٍ)
    flush() {
      if (!uid() || !pendingCount()) return Promise.resolve();
      return Promise.race([run(), new Promise(resolve => setTimeout(resolve, 4000))]);
    },

    stop() {
      clearTimeout(timer);
      state.status = 'idle';
      state.at = 0;
    },

    // يحذف كل سجلات الحساب من الخادم
    async wipeRemote() {
      const id = uid();
      if (!id || !db()) return;
      const r1 = await db().from('day_records').delete().eq('user_id', id);
      if (r1.error && classify(r1.error) !== 'setup') throw r1.error;
      const r2 = await db().from('user_settings').delete().eq('user_id', id);
      if (r2.error && classify(r2.error) !== 'setup') throw r2.error;
    },
  };
})();
