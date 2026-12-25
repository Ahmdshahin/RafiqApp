// يولّد نسخة الخادم من الملفات المشتركة بين التطبيق ودوال الخادم، مثل:
//   web/core/reminders.js  →  supabase/functions/push-reminders/reminders.js (+ export default)
// شغّله بعد أي تعديل في الملف المصدر:  node tools/sync-shared.mjs
// وtests/unit/push.test.js يفشل إن نسي أحد التوليد.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SHARED = [
  { src: 'web/core/reminders.js', out: 'supabase/functions/push-reminders/reminders.js', name: 'Reminders' },
  { src: 'web/core/khatma.js', out: 'supabase/functions/push-reminders/khatma.js', name: 'Khatma' },
  { src: 'web/core/habits.js', deps: ['web/core/dates.js'], out: 'supabase/functions/push-reminders/habits.js', name: 'Habits' },   // deps: تُضمّ قبله في الملف نفسه
  { src: 'web/core/hilal.js', deps: ['web/core/dates.js'], out: 'supabase/functions/push-reminders/hilal.js', name: 'Hilal' },
  { src: 'web/core/digits.js', out: 'supabase/functions/push-reminders/digits.js', name: 'Digits' },
  { src: 'web/core/step.js', deps: ['web/core/dates.js'], out: 'supabase/functions/push-reminders/step.js', name: 'Step' },
  { src: 'web/core/mosques.js', out: 'supabase/functions/mosque-cells/mosques.js', name: 'Mosques' },
  { src: 'web/infra/overpass.js', out: 'supabase/functions/mosque-cells/overpass.js', name: 'Overpass' },
];
const HEAD = src => `// مولَّد من ${src} بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.\n`;
const read = f => readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n').trimEnd();
export const generate = ({ src, deps = [], name }) =>
  HEAD([...deps, src].join(' و ')) + [...deps, src].map(read).join('\n\n') + `\nexport default ${name};\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const f of SHARED) {
    writeFileSync(join(root, f.out), generate(f));
    console.log(`✓ ${f.out}`);
  }
}
