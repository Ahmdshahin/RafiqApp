// رفيق — دالة ملء مربعات المساجد (Supabase Edge Function)
// يستدعيها التطبيق بأرقام مربعات ناقصة أو قديمة، فتردّ فوراً وتملؤها في الخلفية من OpenStreetMap.
//   • تحجز المربع (mosque_cell_claim)، ثم تجلب مساجده كلها، وتقارنها بما عندنا (Mosques.diff)، وتطبّق الفرق (mosque_cell_apply)
//   • ردّ ناقص أو عدد انخفض فجأة: لا نغيّر شيئاً ونحاول لاحقاً. ولا يُحذف مسجد أبداً.
//   • بلا حساب (Verify JWT مغلق): لا تستقبل إلا أرقام مربعات، ولا تعرف المستخدم ولا موقعه. الحدود في mosque_cell_claim.
// الملفان mosques.js و overpass.js مولَّدان من web/ (مشتركان مع التطبيق): عدّل المصدر ثم node tools/sync-shared.mjs
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import Mosques from './mosques.js';
import Overpass from './overpass.js';

// المفتاح السري الجديد، أو service_role القديم إن لم يوجد (القديم يتوقف بنهاية ٢٠٢٦)
const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supa = createClient(Deno.env.get('SUPABASE_URL')!, key);

const MAX_CELLS = 4;           // في الطلب الواحد: ٤ × ٣٠ ثانية ضمن مهلة الدالة (١٥٠ ثانية)
const ASK = { budget: 30000, hedge: 12000, whole: true, headers: { 'User-Agent': 'mosque-cells/1.0' } };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST' };

async function fill(cell: string) {
  const { data: old, error } = await supa.rpc('mosque_cell_claim', { p_cell: cell });
  if (error) throw new Error(error.message);
  if (!old) return 'skipped';
  const found = Mosques.parse(await Overpass.run(Mosques.boxQuery(Mosques.cellBox(cell)!, 25), ASK));
  // مبنى على الحدّ يظهر في استعلام المربعين: يتبع المربع الذي فيه مركزه
  const change = Mosques.diff(old, found.filter((m: any) => Mosques.cellOf(m.lat, m.lng) === cell));
  if (!change) return 'suspicious';
  const res = await supa.rpc('mosque_cell_apply', { p_cell: cell, p_upsert: change.upsert, p_missing: change.missing, p_replaced: change.replaced });
  if (res.error) throw new Error(res.error.message);
  return `+${change.upsert.length} -${change.missing.length} ~${change.replaced.length}`;
}
async function fillAll(cells: string[]) {
  for (const cell of cells) {
    try { console.log(cell, await fill(cell)); } catch (e) { console.error(cell, String(e)); }
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const body = await req.json().catch(() => null);
  const asked: unknown[] = Array.isArray(body?.cells) ? body.cells : [];
  const cells = [...new Set(asked)].filter((c): c is string => typeof c === 'string' && !!Mosques.cellBox(c)).slice(0, MAX_CELLS);
  if (!cells.length) return Response.json({ error: 'cells' }, { status: 400, headers: CORS });
  (globalThis as any).EdgeRuntime.waitUntil(fillAll(cells));
  return Response.json({ queued: cells.length }, { status: 202, headers: CORS });
});
