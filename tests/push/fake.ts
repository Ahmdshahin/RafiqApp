// قاعدة بيانات وهمية في الذاكرة بنفس سلاسل الاستعلام التي تستعملها الدالة
export const DB: Record<string, any[]> = { push_subscriptions: [], day_records: [], user_settings: [], push_sent: [], tool_state: [] };
export const SENT: any[] = [];
class Q {
  t: string; f: ((r: any) => boolean)[] = []; cnt = false;
  constructor(t: string) { this.t = t; }
  select(_c?: string, o?: any) { if (o && o.count) this.cnt = true; return this; }
  eq(k: string, v: any) { this.f.push(r => r[k] === v); return this; }
  gte(k: string, v: any) { this.f.push(r => r[k] >= v); return this; }
  lte(k: string, v: any) { this.f.push(r => r[k] <= v); return this; }
  like(k: string, p: string) { const re = new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); this.f.push(r => re.test(r[k])); return this; }
  not(k: string, op: string, p: string) { if (op !== 'like') throw new Error('not: ' + op); const re = new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); this.f.push(r => !re.test(r[k])); return this; }
  rows() { return DB[this.t].filter(r => this.f.every(f => f(r))); }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] || null, error: null }); }
  then(res: any, rej: any) { const rows = this.rows(); return Promise.resolve(this.cnt ? { count: rows.length, error: null } : { data: rows, error: null }).then(res, rej); }
  insert(row: any) { if (this.t === 'push_sent' && DB.push_sent.some(r => r.sub_id === row.sub_id && r.key === row.key)) return Promise.resolve({ error: { code: '23505' } }); DB[this.t].push(row); return Promise.resolve({ error: null }); }
  delete() { return this; }
}
export const fakeSupa = { from: (t: string) => new Q(t), rpc: (fn: string) => Promise.resolve(DB[fn] ? { data: DB[fn] } : {}) };   // DB.khatma_notices_due: إشعارات الختمة
export const fakePush = { sendNotification: (_s: any, payload: string) => { SENT.push(JSON.parse(payload)); return Promise.resolve(); } };
