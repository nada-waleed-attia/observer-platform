<!-- EDIT BY NADA: Replace generic starter instructions with the verified frontend migration state; retain useful framework references below. -->
# Observer Fleet — Next.js frontend

<!-- EDIT BY NADA: Next.js is the sole approved frontend; Preview and its port-4174 comparison are retired and are not acceptance requirements. -->
<!-- EDIT BY NADA: Record the approved local entry repair without implying that backend integration or another migration is complete. -->
آخر تحديث للقرار: 2 ديسمبر 2026. هذا تطبيق Frontend مستقل باستخدام Next.js وReact وTypeScript وApp Router داخل `src/`. **Next.js هو المشروع الأساسي والوحيد المعتمد.** تُراجع الواجهة وسلوكها باختبارات ومراجعة Next.js؛ لا يُشغّل Preview القديم أو يُستخدم مرجعًا بصريًا، ومقارناته السابقة ليست شرط قبول. يُقرأ الكود داخل `../public/` وBackend لفهم عقود API والمصادقة والصلاحيات والسلوك الفعلي فقط.

## الحالة الحالية وحدودها

- تُراجع صفحة `/observer-reports.html` داخل Next.js. المقارنات القديمة ونتائج Preview محفوظة كسجل تاريخي فقط؛ لا يلزم تشغيل Preview أو المنفذ 4174. الاختبارات المستقلة وحدودها في [حالة الترحيل](docs/observer-reports-migration-status.md).
- لم يُختبر التكامل الفعلي مع Express أو جلسة `fms2go.sid` أو صلاحيات المستخدم أو ملفات Excel/PDF الحقيقية.
<!-- EDIT BY NADA: Preserve the existing report URL and keep unmigrated pages explicit. -->
- `/` يوجّه مؤقتًا بـHTTP 307 إلى `/observer-reports.html`؛ لا نسخة ثانية من الصفحة ولا Dashboard جديدة. لا توجد صفحة All Units أو New Installation Report منقولة داخل التطبيق. نموذج التركيبات داخل `../public/installations.html` بقي دون تعديل.
- لا يوجد Proxy أو Rewrite إلى Express في `next.config.ts`. إعداد `turbopack.root` يشير إلى مجلد التطبيق نفسه؛ هذا لا يربط `/api/` بالـBackend.
- موارد Chart.js وDataLabels المحلية تخص تحضير Staging خارج هذا المجلد. لا توجد VM أو MySQL اختبارية مجهّزة وفق آخر حالة معتمدة، والتشغيل التكاملي مؤجل.
- قبول الواجهة يعتمد مراجعة واختبارات Next.js؛ لا تُشترط مقارنة Preview. تكامل Express أو DB/خدمة خارجية يظل عملاً منفصلًا، وملف README نفسه لا يمنح تصريح تشغيل جديدًا.

## الملفات المهمة

<!-- EDIT BY NADA: Update entry/layout responsibilities after the local runtime repair. -->
| المسار | المسؤولية الحالية |
| --- | --- |
| `src/app/page.tsx` | تحويل `/` إلى صفحة Observer Reports الموجودة |
| `src/app/layout.tsx` و`globals.css` | Layout وأنماط مشتركة؛ أُزيل فقط تحميل خطّي Google غير المستخدمين |
| `src/app/observer-reports.html/page.tsx` | مسار الصفحة المنقولة وعنوانها |
| `src/features/observer-reports/` | React Sidebar وPortal لإطار العرض وروابط وتقارير الصفحة؛ CSS Module والشعار القديمان محفوظان دون استخدام في التصحيح |
| `public/observer-assets/` | نسخ محلية من CSS المعتمد والشعار وCairo وتراخيص الأصول؛ لا اعتماد تشغيلي على مسارات `../preview/` |
| `tests/observer-reports.test.mjs` | اختبارات منطق روابط التقارير دون خدمة |
| `tests/observer-reports.browser.cjs` | مقارنة متصفح؛ يبدأ خدمات محلية وChrome، فلا يُشغّل في مرحلة التوثيق |
| `tests/observer-reports.preview.browser.cjs` | مقارنة مباشرة مع Preview وNext القائمين؛ يبدأ Chrome مؤقتًا فقط ويعترض APIs قبل الإرسال |
| `docs/` | حالة الترحيل، مواصفات All Units، وشروط المراحل القادمة |

<!-- EDIT BY NADA: Remove stale external-font guidance after verifying the local-font build. -->
أُزيل إعداد `next/font/google` الخاص بـGeist وGeist Mono من `layout.tsx` بعد إزالة صفحة القالب من مسار الدخول؛ كان استخدامهما محصورًا في القالب. Observer Reports ما زالت تستخدم **Cairo المحلي** نفسه في Sidebar وإطار المحتوى، ولم تتغير CSS الصفحة أو أصولها. ملفات CSS وأصول القالب القديمة محفوظة. Build نجح في مراجعة 9 نوفمبر دون حاجة لجلب هذين الخطين.

## البيئة والإصدارات

<!-- EDIT BY NADA: Distinguish the previously approved toolchain from installed package metadata inspected during documentation. -->
بيئة Node المعتمدة سابقًا هي النسخة المحمولة `v24.22.2` مع npm `11.19.1`، من `D:\tools\node-v24-portable\node-v24.22.2-win-x64\`. لم تُشغّل أو تُغيّر بيئة Node في هذه المراجعة.

الإصدارات التالية قُرئت من بيانات الحزم المثبتة محليًا، وليست نتيجة Install أو تحديث جديد:

| الحزمة | الإصدار المثبت |
| --- | --- |
| Next.js / eslint-config-next | `16.4.5` / `16.4.5` |
| React / React DOM | `19.2.4` / `19.2.4` |
| TypeScript | `5.9.3` |
| ESLint | `9.39.5` |

مدير الحزم المعتمد لهذا التطبيق هو npm. `package.json` الحالي يعلن `dev` و`build` و`start` و`lint` فقط؛ لا يوجد script باسم `test`. كل التبعيات وملف Lock الخاص به داخل هذا المجلد.

## التشغيل المحلي المعتمد

قسم **Training workspace** وحساباته ولوحة **SIMULATION ONLY** لمحاكاة الرسائل والأجهزة مخفيون افتراضيًا من واجهة التشغيل، حتى عند استخدام الداتا التجريبية أو فتح تيكت محاكاة محفوظة. لإظهار أدوات التدريب في بيئة تدريب مخصصة فقط، شغّلي Next في وضع Development مع `NEXT_PUBLIC_OBSERVER_TRAINING_WORKSPACE=true` ومصدر البيانات `development-json`. لا تظهر أدوات التدريب في وضع Production حتى عند ضبط هذا المتغير.

<!-- EDIT BY NADA: Nada approved port 3000 for the local frontend diagnosis; production and backend execution remain excluded. -->
من داخل `next-frontend` وباستخدام Node وnpm المحمولين، أمر Dev المحلي هو:

```text
npm run dev -- --hostname 127.0.0.1 --port 3000
```

<!-- EDIT BY NADA: Distinguish this verified entry URL from the older comparison runner's port. -->
فُتح `http://localhost:3000/` في Chrome وانتهى عند `http://localhost:3000/observer-reports.html` برد 200. الاستماع مقصور على `127.0.0.1:3000`. خادم الفحص أُوقف بعد الاختبارات؛ أعيدي تشغيل الأمر لعرض الصفحة. المنفذ 3001 يخص أوامر وأدلة المقارنة السابقة؛ لم تُعدّل اختبارات المقارنة القديمة لتغيير مرجعها. لا حاجة لتعديل npm scripts أو PATH الدائم.

<!-- EDIT BY NADA: Record actual validation rather than copying an unrelated test count. -->
`npm run build` و`npm run lint` نجحا في المراجعة الحالية. فحص TypeScript استُخدم مع `--noEmit --incremental false`. لا يوجد script باسم `test`؛ نجحت الاختبارات الموجودة بأمر `node --test tests/observer-reports.test.mjs tests/observer-reports.preview.test.mjs`، وعددها 35. فحص التشغيل `node tests/local-runtime.browser.cjs` يحتاج خادم Next المحلي القائم فقط؛ لا يبدأ خدمات ولا يصطنع ردود API. تفاصيل الأدلة وحدودها في [تقرير التشغيل المحلي](docs/local-runtime-diagnostics.md).

<!-- EDIT BY NADA: Separate successful frontend navigation from failed/unavailable real API integration. -->
طلبات `/api/me` والتقارير والتصدير ما زالت 404 من Next المنفصل؛ لا Proxy أو Backend متصل. نجاح Build أو عرض الواجهة لا يعني نجاح Auth أو PDF أو Excel. ظهر `AGENTS.md` تلقائيًا من `next dev` وبقي محفوظًا، مثل ملفات `.next/` و`next-env.d.ts` المولّدة؛ لا حزم جديدة.

إعداد `NODE_OPTIONS=--use-system-ca`، عند الحاجة المعتمدة له، يظل للعملية فقط، دون تعطيل TLS أو تغيير إعدادات النظام الدائمة. لا ترسل طلبات APIs الحقيقية من Next المنفصل قبل اعتماد حل نفس النطاق والجلسة في Staging.

## الوثائق التالية

<!-- EDIT BY NADA: Optional Staging connection uses native Next rewrites; this documentation enables no connection. -->
الربط الاختياري مع Express جاهز ومعطّل افتراضيًا. `staging.env.example` مرجع خامل، وليس ملفًا يُحمّل تلقائيًا. بعد إثبات عزل Staging وموافقتها فقط، تُضبط `OBSERVER_EXPRESS_ORIGIN` و`OBSERVER_STAGING_ISOLATED=true` في عملية Next داخل نفس البيئة المعزولة. الهدف Loopback فقط، والمنفذ مختلف عن `PORT` الخاص بـNext. تبقى طلبات المتصفح `/api/...` وCookies كما هي؛ لا عناوين إنتاج أو تغيير CORS أو إعادة كتابة Cookie. بوابة البيئة ليست إثبات عزل بحد ذاتها، ولا تغيّر توجيه الصفحات القديمة.

اختبار القبول اليدوي الجاهز هو `node tests/staging-reports.acceptance.mjs`، ويتخطى التنفيذ افتراضيًا. لا يُفعّل `OBSERVER_RUN_STAGING_ACCEPTANCE=1` قبل موافقة التشغيل، وتوفير `OBSERVER_ACCEPTANCE_BASE_URL` وكوكيَي حسابَي الاختبار الاصطناعيين (`OBSERVER_STAGING_SESSION_COOKIE` و`OBSERVER_STAGING_NO_UNITS_COOKIE`) في العملية فقط، دون نسخها إلى الملفات. يفحص 401/403 والملفات الفعلية في الذاكرة ولا يسجّل Cookies أو بيانات التقارير. اختبارات Mock منفصلة في `tests/staging-connection.test.mjs` ولا تُعد إثبات اتصال حقيقي.

- [حالة Observer Reports وأدلة المطابقة وحدود التكامل](docs/observer-reports-migration-status.md).
- [مواصفات نقل All Units — تحضير فقط](docs/units-migration-spec.md).
- [قائمة فحص الترحيل واعتمادياته](docs/frontend-migration-checklist.md).
- [مصفوفة توافق وظائف Observer Reports](docs/observer-reports-compatibility-matrix.md).
- [تقرير التصحيح والملفات واللقطات ونتائج الاختبار غير المكتمل بصريًا](docs/observer-reports-correction-report.md).
- [سياسة Safe Migration & Archive لكل صفحات النظام](docs/safe-migration-archive-policy.md). لا توجد صفحة مؤهلة للأرشفة دون اعتماد ندى النهائي.
- [خطة VM الحالية](../staging/VM-ISOLATION-PLAN.md) و[توثيق موارد CDN المحلية](../staging/CDN-RESOURCES.md)؛ الروابط للقراءة ولا تمنح تصريح تجهيز أو تشغيل إضافيًا.

ملفات `.next/` و`node_modules/` و`.tsbuildinfo` وملفات البيئة مستثناة بقواعد Git الحالية. دليل المقارنة داخل `.next/diagnostics/` مولّد ومحلي وقد لا يوجد في Clone آخر؛ لا يُفترض أن وجود الاختبار وحده يعوّض غياب نتيجة تشغيله.

## مراجع القالب الأصلية

<!-- EDIT BY NADA: Preserve useful original documentation links; no deployment platform is selected by these references. -->
أصل القالب مرتبط بـ[`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app). بقيت المراجع المفيدة التالية من README الأصلي؛ لم تُفتح اتصالات إليها أثناء التوثيق:

- [Next.js Documentation](https://nextjs.org/docs) و[Learn Next.js](https://nextjs.org/learn).
- [Next.js GitHub repository](https://github.com/vercel/next.js).
- [Geist](https://vercel.com/font) وشرح [تحسين الخطوط](https://nextjs.org/docs/app/building-your-application/optimizing/fonts).
- [Deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) و[Vercel Platform](https://vercel.com/new?utm_source=create-next-app&utm_medium=default-template&filter=next.js&utm_campaign=create-next-app-readme) كمراجع القالب فقط؛ ليست قرار نشر أو تغييرًا لاستضافة cPanel الحالية.
#   o b s e r v e r - n e x t . j s  
 
