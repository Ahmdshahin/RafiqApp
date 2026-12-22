// قواعد الختمة الجماعية كما تفرضها القاعدة (supabase/khatma.sql): الحجز، والحدود، والدعوات، والخصوصية، والإشعارات
//   deno run -A tests/khatma/sql.ts
import { boot, id } from './db.ts';
const { db, as, rpc } = await boot();
const u = (n: number) => (fn: string, p = {}) => rpc('authenticated', id(n), fn, p);
const [ahmed, mona, khaled, sara] = [1, 2, 3, 4].map(u);
const err = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e: any) { return e.message as string; } };
let failed = 0;
const check = (n: string, ok: boolean, d: unknown = '') => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} ${n}${ok ? '' : ' — ' + JSON.stringify(d)}`); };
const make = (who: typeof ahmed, o = {}) => who('khatma_create', { p_name: 'ختمة العيلة', p_split: 30, p_due: '2027-03-05', p_return_days: 3, p_max: 10, ...o });
const notices = async (n: number) => (await rpc('service_role', '', 'khatma_notices_due')).filter((x: any) => x.user_id === id(n)).map((x: any) => x.kind).join(' ');

const k = await make(ahmed), K = { p_id: k.id };
check('الإنشاء: صاحبها عضو، والرابط جاهز', k.isOwner && k.members === 1 && k.done === 0 && k.token.length === 16 && k.free === 30, k);
check('اسم قصير مرفوض', await err(make(ahmed, { p_name: ' ا ' })) === 'name');

// الرابط
const peek = await rpc('anon', '', 'khatma_peek', { p_token: k.token });
check('الرابط بلا حساب: الاسم والتقدّم فقط', peek.name === 'ختمة العيلة' && peek.ownerName === 'أحمد' && !peek.member && !('people' in peek) && !('token' in peek), peek);
check('رابط خاطئ', await err(rpc('anon', '', 'khatma_peek', { p_token: 'x' })) === 'link');
check('الانضمام بلا حساب ممنوع', /permission denied/.test(await err(rpc('anon', '', 'khatma_join', { p_token: k.token }))));
await mona('khatma_join', { p_token: k.token });
check('الانضمام بالرابط، ومرتين بلا تكرار', (await mona('khatma_join', { p_token: k.token })).members === 2);
check('غير العضو لا يرى الختمة ولا يحجز', await err(khaled('khatma_get', K)) === 'gone' && await err(khaled('khatma_part', { ...K, p_n: 1, p_action: 'take' })) === 'gone');

// الحجز
const part = (who: typeof ahmed, n: number, a: string, x = K) => who('khatma_part', { ...x, p_n: n, p_action: a });
const g = await part(mona, 19, 'take');
check('حجز جزء', g.mine.join() === '19' && g.free === 29);
check('جزء محجوز لا يأخذه غيره', await err(part(ahmed, 19, 'take')) === 'taken');
check('رقم خارج التقسيم', await err(part(ahmed, 31, 'take')) === 'unknown');
check('لا يُتمّ أحد جزء غيره', await err(part(ahmed, 19, 'done')) === 'not_yours');
await part(mona, 19, 'done');
check('المقروء لا يُعاد حجزه ولا يرجعه صاحب الختمة', await err(part(ahmed, 19, 'take')) === 'taken' && await err(part(ahmed, 19, 'drop')) === 'not_yours');
check('التراجع عن الإتمام', (await part(mona, 19, 'undo')).mine.join() === '19');
await part(mona, 19, 'done');
await part(mona, 5, 'take');
check('صاحب الختمة يُرجع جزءاً محجوزاً', !(await part(ahmed, 5, 'drop')).parts.some((p: any) => p.n === 5));
await part(mona, 6, 'take');
const back = (h: number, n: number) => db.query('update public.khatma_parts set taken_at = now() - make_interval(hours => $1) where n = $2', [h, n]);
await back(47, 6); check('قبل موعد التذكير: لا إشعار', await notices(2) === '');
await back(49, 6); await notices(2);
check('الجزء المتأخر: تذكير واحد قبل عودته بيوم', await notices(2) === 'late', await notices(2));
await back(73, 6);
check('انتهت المدة: يعود متاحاً ويأخذه غيره', !(await mona('khatma_get', K)).mine.length && (await part(ahmed, 6, 'take')).mine.join() === '6');
check('ومن انتهت مدته لا يُتمّه بعد أن أخذه غيره', await err(part(mona, 6, 'done')) === 'not_yours');

// اسم المستخدم: يُنشأ وحده، ويُغيَّر مرة ثم كل ٦٠ يوماً
const find = (who: typeof ahmed, q: string) => who('khatma_find', { p_q: q });
const name = (who: typeof ahmed, u: string) => who('khatma_username', { p_username: u });
const my = async (who: typeof ahmed) => (await who('khatma_home')).me;
check('يُنشأ تلقائياً من الاسم الأول، بلا اسم العائلة', (await my(khaled)).username === 'khaled' && (await my(khaled)).username === 'khaled', await my(khaled));
check('الاسم نفسه لشخص آخر: معه رقم', (await db.query("update auth.users set raw_user_meta_data = '{\"first_name\":\"خالد\",\"last_name\":\"النجار\"}' where id = $1", [id(15)]), /^khaled\d{4}$/.test((await my(u(15))).username)));
const latin = async (s: string) => (await db.query('select public.khatma_latin($1) as r', [s])).rows.map((r: any) => r.r)[0];
check('التحويل للإنجليزية', (await latin('أحمد شاهين')) === 'ahmed_shahin' && (await latin('  Sara  ')) === 'sara' && (await latin('مُصطفى غنيم')) === 'mostafa_ghnim' && (await latin('😀')) === '', await latin('مُصطفى غنيم'));
for (const [n, meta] of [[16, '{}'], [17, '{"first_name":"😀"}'], [18, '{"first_name":"admin"}']] as const) await db.query('update auth.users set raw_user_meta_data = $2 where id = $1', [id(n), JSON.parse(meta)]);
check('بلا اسم صالح: اسم عام برقم، لا من البريد', (await Promise.all([16, 17, 18].map(async n => (await my(u(n))).username))).every(x => /^user\d{4}$/.test(x)));
check('مرفوض: مسافات أو عربي أو رقم في أوله أو محجوز', (await Promise.all(['a b c', 'خالد', '9ali', 'ab'].map(x => err(name(khaled, x))))).every(x => x === 'username') && await err(name(khaled, 'admin')) === 'username_taken');
await my(ahmed); check('مأخوذ', await err(name(khaled, '@Ahmed')) === 'username_taken');
check('المحاولات الفاشلة لا تستهلك التغيير', (await my(khaled)).nextChange === null);
const c1 = (await name(khaled, ' @Khaled.N_1 ')).me;
check('أول تغيير فوراً، برموز وبلا فرق في حالة الحروف', c1.username === 'khaled.n_1' && !!c1.nextChange, c1);
check('الثاني قبل ٦٠ يوماً مرفوض، وحفظ الاسم نفسه مقبول', await err(name(khaled, 'khaled_2')) === 'username_wait' && await err(name(khaled, 'khaled.n_1')) === 'ok');
const ago = (d: number) => db.query('update public.khatma_users set changed_at = now() - make_interval(days => $1) where user_id = $2', [d, id(3)]);
await ago(59); check('بعد ٥٩ يوماً: لا', await err(name(khaled, 'khaled_n')) === 'username_wait');
await ago(61); check('بعد ٦١ يوماً: نعم، ثم ينتظر من جديد', (await name(khaled, 'khaled_n')).me.username === 'khaled_n' && await err(name(khaled, 'khaled_3')) === 'username_wait');

// البحث باسم المستخدم
check('لا أحد يظهر في البحث افتراضياً', (await find(ahmed, 'khaled_n')).length === 0 && await err(ahmed('khatma_invite', { ...K, p_username: 'khaled_n' })) === 'user');
await khaled('khatma_me', { p_findable: true });
const f = await find(ahmed, '@KHA');
check('بعد السماح: الاسم الأول واسم المستخدم فقط', JSON.stringify(f) === '[{"name":"خالد","username":"khaled_n"}]', f);
check('حرفان لا يكفيان، ولا رموز بحث، ولا يجد نفسه', !(await find(ahmed, 'kh')).length && !(await find(ahmed, '%__')).length && !(await find(khaled, 'khaled')).length);

// الدعوات
check('غير صاحب الختمة لا يدعو ولا يدير', await err(mona('khatma_invite', { ...K, p_username: 'khaled_n' })) === 'gone' && await err(mona('khatma_manage', { ...K, p_action: 'delete' })) === 'gone');
let o = await ahmed('khatma_invite', { ...K, p_username: 'khaled_n' });
check('الدعوة تصل، ومعها إشعار', o.invites[0].status === 'pending' && (await khaled('khatma_home')).invites[0].from === 'أحمد' && await notices(3) === 'invite');
await ahmed('khatma_manage', { ...K, p_action: 'cancel', p_ref: o.invites[0].id });
check('إلغاء الدعوة يلغي إشعارها', (await khaled('khatma_home')).invites.length === 0 && await notices(3) === '');
await ahmed('khatma_invite', { ...K, p_username: 'khaled_n' });
check('إلغاء ثم إعادة: لا إشعار ثانٍ', await notices(3) === '');
await khaled('khatma_answer', { ...K, p_accept: false });
o = await ahmed('khatma_get', K);
check('الرفض: يظهر «لم يقبل» بلا إشعار، ولا يُدعى ثانية', o.invites[0].status === 'declined' && await notices(1) === '' && await err(ahmed('khatma_invite', { ...K, p_username: 'khaled_n' })) === 'declined');
check('الأعضاء لا يرون الدعوات', (await mona('khatma_get', K)).invites === null);
await sara('khatma_me', { p_findable: true });
await ahmed('khatma_invite', { ...K, p_username: 'sara' });
await sara('khatma_answer', { ...K, p_accept: false, p_block: true });
const s = await sara('khatma_home');
check('الرفض مع الحظر: لا يجدها ولا يدعوها', s.me.blocked[0].name === 'أحمد' && (await ahmed('khatma_find', { p_q: 'sara' })).length === 0 && await err(ahmed('khatma_invite', { ...K, p_username: 'sara' })) === 'user');
check('رفع الحظر', (await sara('khatma_unblock', { p_ref: s.me.blocked[0].id })).me.blocked.length === 0 && (await ahmed('khatma_find', { p_q: 'sara' })).length === 1);

// الإدارة
await khaled('khatma_join', { p_token: k.token });
await part(khaled, 8, 'take'); await part(khaled, 9, 'take'); await part(khaled, 9, 'done');
const kid = (await ahmed('khatma_get', K)).people.find((p: any) => p.name === 'خالد').id;
o = await ahmed('khatma_manage', { ...K, p_action: 'ban', p_ref: kid });
check('الإخراج: المحجوز يعود والمقروء يبقى', !o.parts.some((p: any) => p.n === 8) && o.parts.some((p: any) => p.n === 9 && p.done) && o.members === 2);
check('المحظور لا يعود بالرابط ولا تظهر عنده', await err(khaled('khatma_join', { p_token: k.token })) === 'banned' && (await khaled('khatma_home')).khatmas.length === 0);
const t2 = (await ahmed('khatma_manage', { ...K, p_action: 'new_link' })).token;
check('تغيير الرابط يوقف القديم', t2 !== k.token && await err(rpc('anon', '', 'khatma_peek', { p_token: k.token })) === 'link');
await ahmed('khatma_manage', { ...K, p_action: 'stop_link' });
check('إيقاف الرابط', await err(sara('khatma_join', { p_token: t2 })) === 'link');
check('صاحب الختمة لا يخرج منها', await err(ahmed('khatma_leave', K)) === 'unknown');
await part(mona, 11, 'take');
await mona('khatma_leave', K);
check('الخروج: المحجوز يعود', !(await ahmed('khatma_get', K)).parts.some((p: any) => p.n === 11) && await err(mona('khatma_get', K)) === 'gone');

// الحدود
const small = await make(ahmed, { p_max: 2 });
await mona('khatma_join', { p_token: small.token });
check('أقصى عدد للمشاركين', await err(sara('khatma_join', { p_token: small.token })) === 'full');
for (let i = 0; i < 10; i++) await make(sara);
check('١٠ ختمات نشطة على الأكثر: إنشاءً وانضماماً', await err(make(sara)) === 'limit' && await err(sara('khatma_join', { p_token: (await make(u(5))).token })) === 'limit');
await db.query('update public.khatmas set finished_at = now() where owner = $1 and id = (select id from public.khatmas where owner = $1 limit 1)', [id(4)]);
check('المنتهية لا تُحسب', await err(make(sara)) === 'ok');

// الختام
const e = await make(ahmed, { p_split: 60, p_return_days: null }), E = { p_id: e.id };
await mona('khatma_join', { p_token: e.token });
await mona('khatma_prefs', { ...E, p_done: true, p_late: true, p_end: true });
await db.query("insert into public.khatma_parts (khatma_id, n, user_id, done_at) select $1, g, $2, now() from generate_series(1, 58) g", [e.id, id(1)]);
await db.exec('delete from public.khatma_notices');
await part(ahmed, 59, 'take', E); await part(ahmed, 59, 'done', E);
check('إشعار الإتمام لمن اختاره', await notices(2) === 'done' && await notices(1) === '');
await part(mona, 60, 'take', E); const fin = await part(mona, 60, 'done', E);
check('الجزء الأخير يختم، والإشعار لبقية الأعضاء', !!fin.finishedAt && await notices(1) === 'end' && fin.people.find((p: any) => p.name === 'أحمد').done === 59, fin.people);
check('بعد الختام: لا حجز ولا تراجع ولا انضمام', await err(part(ahmed, 1, 'undo', E)) === 'finished' && await err(khaled('khatma_join', { p_token: e.token })) === 'finished');
const again = await make(ahmed, { p_copy: e.id });
check('ختمة جديدة بنفس الأعضاء: دعوة لا إضافة', again.members === 1 && again.invites[0].name === 'منى' && (await mona('khatma_home')).invites.length === 1);
check('ولا ينسخ أحد أعضاء ختمة غيره', await err(make(mona, { p_copy: e.id })) === 'gone');

// الخصوصية والصلاحيات
const all = JSON.stringify([await mona('khatma_get', E), await mona('khatma_home'), await ahmed('khatma_get', { p_id: again.id })]);
check('لا يخرج رقم حساب ولا بريد', !/00000000-0000-4000-8000|@example/.test(all));
const denied = async (role: string, q: string) => /permission denied/.test(await err(as(role, id(1), q)));
const tables = ['khatmas', 'khatma_users', 'khatma_blocks', 'khatma_members', 'khatma_parts', 'khatma_invites', 'khatma_notices'];
for (const role of ['anon', 'authenticated']) {
  const open = []; for (const t of tables) if (!await denied(role, `select * from public.${t}`) || !await denied(role, `delete from public.${t}`)) open.push(t);
  check(`${role}: لا وصول مباشر لأي جدول`, !open.length, open);
}
const can = async (role: string) => (await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'khatma%' and has_function_privilege($1, oid, 'execute') order by 1`, [role])).rows.map((r: any) => r.proname);
check('الزائر يستدعي khatma_peek فقط', (await can('anon')).join() === 'khatma_peek', await can('anon'));
check('المستخدم لا يستدعي الدوال الداخلية', (await can('authenticated')).length === 15, await can('authenticated'));
await db.query('delete from auth.users where id = $1', [id(1)]);
const orphan = await mona('khatma_get', E);
check('حذف حساب صاحب الختمة: تبقى للأعضاء، والمقروء بلا اسم', orphan.done === 60 && orphan.ownerName === null && orphan.parts[0].name === null);

console.log(failed ? `\n${failed} فشل` : '\n✓ كل الفحوص نجحت');
Deno.exit(failed ? 1 : 0);
