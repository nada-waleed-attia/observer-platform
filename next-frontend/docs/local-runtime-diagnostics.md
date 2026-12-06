<!-- EDIT BY NADA: Actual inspected state, local validation, unmocked API failures and explicit migration boundaries. -->
# التشغيل المحلي وتشخيص API وPDF — 9 نوفمبر 2026

<!-- EDIT BY NADA: This is a historical run report; its open Preview-comparison gate was superseded on 2 December 2026. -->
قرار 2 ديسمبر 2026: Next.js هو المشروع الأساسي والوحيد المعتمد. إشارات هذا التقرير إلى انتظار مطابقة Preview كانت تصف الحالة وقت الفحص فقط؛ لا تُشغّل Preview ولا تعتبر المقارنة شرط قبول حاليًا. تبقى نتائج API والتكامل المذكورة هنا تاريخية ولا تُستبدل بادعاء نجاح Backend.

أُصلح مدخل Next فقط. التكامل الحقيقي وPDF/Excel غير مكتملين، وصفحة New Installation Report بقيت دون تعديل أو ترحيل بناءً على توضيح ندى.

## الحالة التي فُحصت

- الجذر `D:\word-observe\project`، والفرع `migration/nextjs-foundation`.
- قبل العمل: 8 ملفات Backend معدّلة سابقًا، وملفات عزل و`staging/` و`next-frontend/` غير متتبعة؛ لم تُحذف أو تُستبدل تغييراتها.
- حُفظ جرد SHA-256 في ذاكرة جلسة الفحص لـ189 ملفًا سابقًا، مع حالة Git؛ لا Commit أو Stash أو Reset.
- لا يوجد دليل في هذه النسخة على تقرير «20 ملفًا و77 اختبارًا». `package.json` يعلن `dev/build/start/lint` فقط، والاختبارات الموجودة 35، لا `npm run test`.
- Node المحمول `v24.22.2`، npm `11.19.1`، Next/eslint-config-next `16.4.5`، React/React DOM `19.2.4`، TypeScript `5.9.3`، ESLint `9.39.5`. نجح `npm ls --depth=0` دون Install.

## الملفات اليدوية

| الملف داخل next-frontend | السبب |
| --- | --- |
| `src/app/page.tsx` | تحويل مدخل `/` إلى المسار الموجود باستخدام `redirect()`، دون تكرار صفحة التقرير |
| `src/app/layout.tsx` | إزالة تحميل Geist/Geist Mono الخارجيين الخاصين بالقالب؛ Cairo المحلي وCSS التقرير لم يتغيرا |
| `tests/helpers/cdp-pipe.cjs` | السماح بـlocalhost و127.0.0.1 داخل متصفح الاختبار فقط، مع إبقاء حظر بقية الأسماء؛ لا تعديل DNS أو Proxy النظام |
| `tests/local-runtime.browser.cjs` | فحص تحويل فعلي وموارد وLayouts وفشل API المحلي دون Mock responses أو تشغيل Backend |
| `README.md` | تحديث المنفذ والمدخل والخطوط وأوامر التحقق والقيود الفعلية |
| `docs/observer-reports-migration-status.md` | سجل حالة المقارنة والتكامل آنذاك؛ بوابة Preview أُلغيت لاحقًا |
| `docs/local-runtime-diagnostics.md` | هذا التقرير |

تعليقات `EDIT BY NADA` ملاصقة للتعديلات المصدرية والوثائق. لم يتغير `package.json` أو أي Lockfile أو Next config أو CSS/أصول التقرير أو كود API/Auth.

## المدخل وتشغيله

```powershell
# EDIT BY NADA: Use the existing portable toolchain for this PowerShell process only.
$env:PATH = 'D:\tools\node-v24-portable\node-v24.22.2-win-x64;' + $env:PATH
npm run dev -- --hostname 127.0.0.1 --port 3000
```

المتصفح فُتح من `http://localhost:3000/` وانتهى عند `http://localhost:3000/observer-reports.html`، بعد 307 إلى المسار الأصلي ثم 200. هذا تحويل مدخل الواجهة، وليس صفحة Login أو تغييرًا في مصادقة النظام. ملفات القالب القديمة بقيت على القرص دون استخدامها عند `/`.

<!-- EDIT BY NADA: Record both owned runs and the final verified shutdown. -->
بدأ Next محليًا فقط: الجولة الأولى PID الأب 16120 والابن 18400، والجولة النهائية 4228 والابن 20688. لم يبدأ Express أو أي Backend. أُوقفت عمليتا Next المملوكتان لكل جولة بعد الفحص، وتحقق خلو المنفذ 3000 من الاستماع. لم تتوقف أي عملية للمستخدم.

## سبب فشل API

<!-- EDIT BY NADA: Keep the observed 404 as a historical finding and identify the current session implementation. -->
في تشغيل التشخيص التاريخي، لوحظ طلب GET `/api/me` مع `credentials: same-origin` ورُصدت استجابة 404 HTML؛ وكان `ObserverSidebar.tsx` هو مصدر الطلب الذي حدده ذلك التشغيل. القراءة الحالية للجلسة تتم عبر `ReportSession` و`report-api`. `report-links.ts` يولّد طلبات التقارير النسبية. Next لا يملك Route Handlers لها، و`next.config.ts` لا يربطها بـExpress؛ لذلك وصلت طلبات ذلك التشغيل إلى Next:3000 بدلًا من بيانات Express. المسارات والأسماء نفسها موجودة بالفعل في `routes/auth.js` و`routes/reports.js` ومركبة في `FMS.js`؛ لم يُحمّل أو يُنفّذ أي منها.

| طلب محلي فعلي | النتيجة |
| --- | --- |
| GET `/api/me` | 404، `text/html; charset=utf-8` |
| GET `/api/reports/view?filter=all&view=unit` | 404 HTML |
| GET `/api/reports/view?filter=offline&view=unit` | 404 HTML |
| GET `/api/reports/export?filter=all&format=pdf&view=unit` | 404 HTML، دون Content-Disposition |
| GET `/api/reports/export?filter=all&format=xlsx&view=unit` | 404 HTML، دون Content-Disposition |

لم تُختلق ردود API أو حساب Admin. رسالة تعذر قراءة الجلسة بقيت ظاهرة، ولم تظهر صلاحيات إدارية مفترضة. يلزم Express معزول وقاعدة/جلسات اختبار وحساب بصلاحية `units` وحل Same Origin معتمد مستقلًا قبل إثبات 401/403 والتقارير الحقيقية. لم يُضف Proxy أو Origin أو Cookie أو إعداد استضافة، ولم يُجر أي اتصال إنتاجي.

## PDF وExcel

- زر PDF في All Units يسير وفق تجربة Preview المعتمدة: يفتح `/api/reports/view?filter=all&view=unit` أولًا، وليس تنزيل PDF مباشرًا. الاختبار سجّل وجهة `window.open` فقط؛ هذا ليس اختبار استجابة PDF أو نافذة التقرير الحقيقية.
- Offline يفتح حوار الفرق المعروف بين حد Preview البالغ 12 ساعة وBackend البالغ أكثر من 6 ساعات قبل متابعة العارض. لم يتغير تعريف Offline.
- التحميل الحقيقي المتاح بالعقد: `/api/reports/export?...&format=pdf`، والمسار البديل `/api/reports/export-pdf?filter=...`. كود Express يستخدم PDFKit و`application/pdf` و`attachment; filename=...pdf`. Excel يستخدم ExcelJS وMIME XLSX وAttachment. هذه نتائج قراءة كود، وليست ملفات نزّلت فعليًا.
- لا يستخدم كود Next الحالي `window.print()` لصناعة PDF، ولا يولّد ملفًا محليًا مزيفًا. لا تعديل على شروط الفلترة أو توليد الملفات.
- روابط تنزيل العارض الذي يولّده Backend تمرر `filter` فقط في مواضع فُحصت؛ الحفاظ على `view/battery` بالكامل يحتاج مراجعة منفصلة لذلك العارض. لا يُصلح ذلك بتغيير Backend ضمن هذه المهمة.
- **PDF وExcel الحقيقيان ما زالا غير متحققين**: الاستجابات المحلية HTML 404 وليست PDF/XLSX. فحص البايتات والأسماء والرؤوس والتصفية والبيانات مؤجل إلى Staging المعزولة المعتمدة.

## الاختبارات والأدلة

<!-- EDIT BY NADA: Keep the observed API resource error visible instead of describing all Console output as clean. -->
| الفحص | الأمر/المنهج | النتيجة |
| --- | --- | --- |
| ESLint | `npm run lint` دون --fix | Exit 0 |
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit --incremental false` | Exit 0 |
| اختبارات العقود والأصول | `node --test tests/observer-reports.test.mjs tests/observer-reports.preview.test.mjs` | 35/35، Exit 0؛ ليست تكامل Backend |
| Build | `npm run build`، Telemetry معطّل للعملية | Exit 0؛ `/` و`/_not-found` و`/observer-reports.html` |
| المتصفح المحلي | `node tests/local-runtime.browser.cjs` | Exit 0 لفحوص الواجهة فقط؛ `integrationVerified=false`, `realPdfVerified=false` |
| Layout والتفاعلات | 360،390،768،1024،1440px | عنوان الصفحة وCairo وMenu؛ لا Horizontal Overflow؛ خيارات Battery الثلاثة تغيّر Query فعلًا، وFocus ينتقل إلى حوار Offline |
| موارد الصفحة | CSS/JS/صور/Cairo/favicon | أخطاء HTTP للأصول: 0؛ استثناءات JavaScript وconsole.error: 0؛ سجل Chrome للشبكة فيه خطأ واحد `/api/me` 404؛ وجهات خارجية مرصودة: 0 |
| API | طلبات Next الفعلية في الجدول أعلاه | فشل/غير متاح، وليست Passed |
| مقارنة Preview بالبكسل | لم تُعد في تلك الجولة | كانت معلقة وقتها؛ لم تعد معيار قبول بعد قرار Next.js-only |

<!-- EDIT BY NADA: Point to the final run including Chrome resource-console and live React Battery changes. -->
الدليل النهائي: [results.json](../.next/diagnostics/local-runtime-1794222947100/results.json)، [Desktop](../.next/diagnostics/local-runtime-1794222947100/report-1440.png)، [Mobile](../.next/diagnostics/local-runtime-1794222947100/report-390.png). الأدلة مولّدة محليًا ومتجاهلة في Git، ولا يُفترض توافرها في Clone آخر. المحاكاة Desktop Chrome بعرض شاشة صغير؛ ليست Safari/iOS أو اختبار Touch حقيقيًا.

فشل أول تشغيلين لفحص المتصفح بسبب قاعدة Resolver داخل أداة الفحص كانت تحجب حتى Loopback؛ ظهر `net::ERR_NAME_NOT_RESOLVED`، وصُححت القاعدة في Helper فقط. ظلت سجلات الفشل محفوظة. لا علاقة لذلك بمسارات Express أو DNS النظام. النتيجة المعتمدة هنا هي التشغيل النهائي المربوط أعلاه.

لا يُعتمد سجل المقارنة السابق `observer-reports-preview-1794154783394/results.json` رغم احتوائه على `visualPassed=true`: تجربة `fromSurface:false` أعادت صور نافذة Headless فارغة، فنتيجتها غير صالحة للمطابقة. الاختبار الحالي للمقارنة يستخدم `fromSurface:true` ويرفض الصور الفارغة/غير المطابقة لأبعاد الصفحة؛ لم يُخفّض معيار الصفر Pixels ولم تُعتمد الصفحة. هذه الجولة لا تحول تاريخ المقارنة السابق إلى نجاح.

## الملفات التلقائية والحماية

`next dev` أنشأ `AGENTS.md` تلقائيًا داخل Next. قُرئت تعليماته ودليل Next المثبت، ولم يُحذف أو يُعدّل يدويًا. `next-env.d.ts` انتقل تلقائيًا إلى مراجع `.next/dev/types/` أثناء Dev، كما تولدت مخرجات Build/Dev/Cache/اللقطات والسجلات تحت `.next/`. لا تعليقات يدوية داخل الملفات المولّدة ولا محاولة لتنظيفها.

New Installation Report هي Modal تبدأ بـ`openNewReportModal()` داخل `../public/installations.html`، وتصميم Preview المرتبط بها في `../preview/installations-workspace.*`. لم يبدأ نقلها إلى Next؛ لم يُعدّل أي ملف منها، ولا QR/توقيع/رفع صور/حفظ تقرير.

Backend وقاعدة البيانات وAuth/الجلسات والصلاحيات والإنتاج وPreview وStaging لم تُعدّل أو تُشغّل في هذه المهمة. لا Install/Update أو API إنتاجية أو SMS/WhatsApp/Wialon. لا حذف أو نقل أو أرشفة؛ موافقة ندى لازمة لأي عمل تالٍ.

<!-- EDIT BY NADA: End-of-task source integrity relative to the resumed-work baseline, not relative to already-dirty HEAD. -->
## Git وبصمات النطاق

مقارنة الجرد بعد التنفيذ: 189 ملفًا سابقًا، بقي 184 منها بنفس SHA-256، وتغيرت خمسة ملفات موجودة داخل Next فقط. أُضيف ملفا اختبار/تقرير يدويًا و`AGENTS.md` تلقائيًا، فأصبح الجرد 192. لا ملفات محذوفة، ولا أي فرق بصمة خارج `next-frontend/`. تغييرات Backend الثمانية السابقة وكل ملفات العزل/Preview/الإنتاج السابقة محفوظة كما كانت. `package.json` وLockfiles و`next.config.ts` لم تتغير.

للتتبع، SHA-256 بعد إصلاح المدخل:

| الملف | SHA-256 |
| --- | --- |
| `src/app/page.tsx` | `eccb2ec6f6b6007476e9b19b556d4551e77c709f6fd80802db0d9b0ae30447e4` |
| `src/app/layout.tsx` | `27b58e9f0cec4939859c33c922175c73b002f10e5e941a1cc4c23f97a3f2bb53` |

الفرع بقي `migration/nextjs-foundation`. Git يعرض تعديلات Backend السابقة ومجلدي Next/Staging والملفات الجديدة السابقة غير المتتبعة؛ لا Commit أو Stash أو Reset أو تغيير فرع. الملفات المولدة المتجاهلة تحت `.next/` و`next-env.d.ts` خارج جرد Git المذكور ومذكورة أعلاه صراحةً.

<!-- EDIT BY NADA: Final checks include untracked manual files, which git diff --check alone cannot cover. -->
نجح `git diff --check` بـExit 0، ونجح فحص المسافات النهائية وConflict Markers للملفات اليدوية السبعة، بما فيها غير المتتبعة. تحقق في النهاية: عدد عمليات Node الأربع المملوكة للفحص المتبقية 0، وعدد مستمعي المنفذ 3000 يساوي 0. لم تُحذف ملفات Cache أو Build أو لقطات أو سجلات.
