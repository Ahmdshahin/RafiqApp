'use strict';
/*
 * رفيق — مزامنة تقدّم الأدوات مع الحساب (جدول tool_state — انظر supabase/tool-state.sql):
 *   المصحف (الختمة، العلامات، موضع القراءة، الحفظ، القارئ)، الأربعون النووية (المحفوظ)، المكتبة (موضع القراءة)،
 *   وأذكار المسبحة التي أضافها المستخدم، وعاداته (تعريفها فقط؛ تسجيلها في سجل اليوم).
 * - كل أداة نسخة كاملة واحدة، والأحدث يفوز (core/merge.js: Merge.tool). إلا ما له دمج في MERGE: لا يضيع ما أُضيف على أي جهاز.
 * - الأداة تستدعي ToolSync.touch('quran') بعد كل حفظ؛ ووقت آخر تعديل يُحفظ على الجهاز (rafiq.toolsU.<id>).
 * - جهاز جديد بلا تقدّم يأخذ نسخة الخادم ولا يمسحها. وتقدّم محفوظ قبل هذه الميزة يُعدّ أقدم من أي نسخة على الخادم،
 *   فإن لم يكن على الخادم شيء يُرفع، وإن كان لا يُمسح (يبقى كما هو حتى يتغيّر على أحد الجهازين).
 * - أي خطأ هنا (الجدول غير موجود، انقطاع) لا يوقف مزامنة الأيام والإعدادات أبداً.
 * يعتمد على: infra/store.js (S)، core/merge.js؛ و sync.js تستدعي sync(db) و wipe(db).
 * عدّاد المسبحة لا يُزامَن: ليوم واحد، وما يسجّله يصل للحساب عبر جدول اليوم (أذكارها المضافة تُزامَن).
 */
const ToolSync = (() => {
  const TOOLS = {
    quran: id => 'rafiq.quran.' + id,
    nawawi: id => 'rafiq.nawawi.' + id,
    library: id => 'rafiq.library.' + id,
    tasbeehMine: id => 'rafiq.tasbeehMine.' + id,   // أذكار المسبحة التي أضافها المستخدم
    habits: id => 'rafiq.habits.' + id,             // عاداتي
    noorania: id => 'rafiq.noorania.' + id,         // القاعدة النورانية
  };
  // دمج عنصراً عنصراً: (نسخة، نسخة أو null) ← نسخة بترتيب ثابت
  const MERGE = { habits: (a, b) => Habits.merge(a, b), noorania: (a, b) => Noorania.merge(a, b) };
  const uid = () => (S.session ? S.session.user.id : null);
  const metaKey = id => 'rafiq.toolsU.' + id;
  function meta(id) {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(metaKey(id))); } catch (e) { m = null; }
    return m && typeof m === 'object' ? m : {};
  }
  function saveMeta(id, m) { try { localStorage.setItem(metaKey(id), JSON.stringify(m)); } catch (e) { /* لا شيء */ } }
  function readLocal(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }

  // تقدّم محلي قديم (قبل هذه الميزة) بلا وقت: نعطيه أقدم وقت ممكن (1) ليُرفع إن لم يكن على الخادم شيء
  function localU(id, m, name) {
    if (m[name]) return m[name];
    return readLocal(TOOLS[name](id)) !== null ? 1 : 0;
  }

  return {
    TOOLS: Object.keys(TOOLS),
    // بعد كل حفظ في أداة متزامنة
    touch(name) {
      const id = uid();
      if (!id || !TOOLS[name]) return;
      const m = meta(id);
      m[name] = Date.now();
      saveMeta(id, m);
      // لا نطلب مزامنة هنا: القراءة تحفظ عند كل صفحة، وسحب الأيام كلها مع كل صفحة مكلف.
      // يُرفع التقدّم مع المزامنة التالية (فتح التطبيق، العودة إليه، أو أي تسجيل في جدول اليوم).
    },
    // حذف تقدّم أداة من الجهاز مع وقتها (فلا تُرفع من جديد)
    drop(name) {
      const id = uid(), m = meta(id);
      delete m[name];
      saveMeta(id, m);
      try { localStorage.removeItem(TOOLS[name](id || 'anon')); } catch (e) { /* لا شيء */ }
    },
    // تُستدعى من Sync.run بعد مزامنة الأيام؛ تعيد true إن تغيّر شيء على الجهاز
    async sync(db) {
      const id = uid();
      if (!id || !db) return false;
      try {
        const { data, error } = await db.from('tool_state').select('key,data,client_updated_at').eq('user_id', id);
        if (error) throw error;
        const remote = Object.fromEntries((data || []).map(r => [r.key, r]));
        const m = meta(id), before = { ...m }, up = [];
        let changed = false;
        for (const name of Object.keys(TOOLS)) {
          const r = remote[name], lu = localU(id, m, name), ru = r ? Number(r.client_updated_at) || 0 : 0;
          const act = Merge.tool(lu, ru);
          const mine = act !== 'same' && r && MERGE[name] ? readLocal(TOOLS[name](id)) : null;
          if (mine) {
            const both = MERGE[name](mine, r.data), text = JSON.stringify(both), differs = x => JSON.stringify(MERGE[name](x, null)) !== text;
            if (differs(mine)) { localStorage.setItem(TOOLS[name](id), text); changed = true; }
            if (differs(r.data)) up.push({ user_id: id, key: name, data: both, client_updated_at: Math.max(lu, ru + 1) });
            else m[name] = ru;
            continue;
          }
          if (act === 'take') {
            try { localStorage.setItem(TOOLS[name](id), JSON.stringify(r.data)); } catch (e) { continue; }
            m[name] = ru; changed = true;
          } else if (act === 'push') {
            const local = readLocal(TOOLS[name](id));
            if (local === null) continue;
            up.push({ user_id: id, key: name, data: local, client_updated_at: lu });
          }
        }
        if (up.length) {
          const { error: e2 } = await db.from('tool_state').upsert(up, { onConflict: 'user_id,key' });
          if (e2) throw e2;
          for (const row of up) m[row.key] = row.client_updated_at;
        }
        if (uid() === id) {
          const now = meta(id);
          for (const n of Object.keys(now)) if (now[n] !== before[n]) m[n] = now[n];   // تعديل أثناء الرفع: يبقى بانتظار المزامنة التالية
          saveMeta(id, m);
        }
        return changed;
      } catch (err) {
        console.warn('ToolSync:', err && (err.message || err.code));   // لا يوقف مزامنة الأيام
        return false;
      }
    },
    // حذف بيانات الحساب من الخادم (مع حذف الأيام والإعدادات)
    async wipe(db) {
      const id = uid();
      if (!id || !db) return;
      try { await db.from('tool_state').delete().eq('user_id', id); } catch (e) { /* الجدول قد لا يكون موجوداً */ }
    },
  };
})();
