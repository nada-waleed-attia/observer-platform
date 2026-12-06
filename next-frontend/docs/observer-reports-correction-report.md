<!-- EDIT BY NADA: Actual correction delivery record, failed strict visual gate, and complete file inventory. -->
# Observer Reports — تقرير التصحيح

<!-- EDIT BY NADA: This historical report's failed Preview pixel gate is retired and is not a current acceptance requirement. -->
قرار 2 ديسمبر 2026: Next.js هو المشروع الأساسي والوحيد المعتمد. لا تُشغّل Preview أو تعِد المقارنة البصرية معه؛ تقييم الواجهة الحالية يكون من خلال Next.js واختباراته. تبقى نتائج هذا التقرير كسجل تاريخي، وتظل قيود Backend منفصلة عن قبول الواجهة.

## نتيجة التسليم التاريخية وحدود الاعتماد آنذاك

نُفّذ تصحيح واجهة Observer Reports داخل Next فقط وفق مرجع Preview الفاتح. **هذا ليس إعلان اكتمال الترحيل**: بوابة Pixel-level فشلت، وحدود Offline/Group/Sensor والتكامل الحقيقي معلّقة. لا يبدأ All Units ولا أرشفة حتى مراجعة ندى وموافقتها.

## الملفات التي تغيرت

كل المسارات التالية داخل `next-frontend/`، ولم تُحذف أو تُنقل ملفات. README والوثائق السابقة حُدّثت لتصحيح المرجع البصري، مع إبقاء أدلة المقارنة القديمة موصوفة كتاريخية فقط.

| المسار | العملية |
| --- | --- |
| `README.md` | تعديل |
| `docs/frontend-migration-checklist.md` | تعديل |
| `docs/observer-reports-compatibility-matrix.md` | إضافة |
| `docs/observer-reports-correction-report.md` | إضافة |
| `docs/observer-reports-migration-status.md` | تعديل |
| `docs/safe-migration-archive-policy.md` | إضافة |
| `docs/units-migration-spec.md` | تعديل |
| `public/observer-assets/LUCIDE-LICENSE.txt` | إضافة |
| `public/observer-assets/cairo-OFL.txt` | إضافة |
| `public/observer-assets/cairo-variable.ttf` | إضافة |
| `public/observer-assets/frame.css` | إضافة |
| `public/observer-assets/green-pages-theme.css` | إضافة |
| `public/observer-assets/observe-logo.png` | إضافة |
| `public/observer-assets/observer-reports-theme.css` | إضافة |
| `public/observer-assets/report-structure.css` | إضافة |
| `public/observer-assets/shell.css` | إضافة |
| `src/features/observer-reports/ObserverIcon.tsx` | إضافة |
| `src/features/observer-reports/ObserverReports.tsx` | تعديل |
| `src/features/observer-reports/ObserverSidebar.tsx` | إضافة |
| `src/features/observer-reports/ReportFrame.tsx` | إضافة |
| `src/features/observer-reports/report-links.ts` | تعديل |
| `tests/helpers/cdp-pipe.cjs` | إضافة |
| `tests/observer-reports.preview.browser.cjs` | إضافة |
| `tests/observer-reports.preview.test.mjs` | إضافة |

## الاختبارات واللقطات

- ESLint: Exit 0، دون أخطاء أو تحذيرات في التشغيل النهائي المسجل.
- TypeScript: `--noEmit --incremental false`، Exit 0.
- اختبارات Node للروابط والأصول: 35/35 ناجحة، Exit 0.
- اختبار المتصفح المباشر: 13 مقارنة و15 تحقق تفاعل؛ الوظائف المحلية المعترضة ناجحة، لكن `visualPassed=false` و`passed=false`، **Exit 1**.
- Console/JavaScript errors: 0؛ Warnings: 0؛ أخطاء HTTP للأصول: 0؛ وجهات خارجية مرصودة: 0. لم يُمرّر أي طلب Backend حقيقي.
- عُزل GET /api/me وPOST /api/logout بردود اختبار فقط، وليست مستخدمين أو صلاحيات حقيقية داخل التطبيق.
- لم يُشغّل Build أو Express أو قاعدة بيانات أو تكامل خارجي. استُخدم خادما Preview وNext الموجودان مسبقًا، وأُغلق Chrome الذي بدأه الاختبار فقط.

دليل التشغيل الأخير:
[results.json](../.next/diagnostics/observer-reports-preview-1794151811199/results.json)

| الحالة | Preview | Next |
| --- | --- | --- |
| Desktop 1440 | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-1440-preview.png) | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-1440-next.png) |
| Desktop 1040 — صفر اختلافات في هذا التشغيل | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-1040-preview.png) | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-1040-next.png) |
| Mobile 390 | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-390-preview.png) | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/normal-390-next.png) |
| Menu مفتوحة | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/mobile-menu-open-preview.png) | [صورة](../.next/diagnostics/observer-reports-preview-1794151811199/mobile-menu-open-next.png) |

[حوار فرق Offline قبل فتح Backend](../.next/diagnostics/observer-reports-preview-1794151811199/offline-compatibility-notice.png)

الأدلة تحت `.next/` محلية ومتجاهلة في Git؛ لا تُحذف ولا تُعامل كملفات مصدر أو ضمان لمتصفحات أخرى.

## الاختلاف البصري المسجل تاريخيًا (ليس شرط قبول)

الاختبار الصارم ما زال يفشل. في Preview تغير ارتفاع Native Battery Select بين 40 و49px عبر حالات التشغيل؛ Next غالبًا 49px، وينتج عن ذلك فرق حتى 9px في ارتفاع/إزاحة البطاقات التالية. اشتباه تأثير تحميل Cairo وNative Controls لا يكفي لإعلان أنه فرق غير قابل للإصلاح. توجد أيضًا فروق Raster في حالات Hover/Focus حتى عندما تتطابق الأنماط والقياسات المختارة. لا تُخفى هذه الفروق، ولا عتبة تقريبية بديلة عن شرط صفر Pixels.

كان هذا الفرق يحتاج متابعة أو اعتمادًا صريحًا وقت كتابة التقرير. شرط المقارنة أُلغي لاحقًا؛ لا يلزم إصلاح فرق Preview أو تشغيله لقبول Next.js. لم يُحتفظ بفرض ارتفاع 40px لأنه قصّ نص Cairo.

## الفروق الوظيفية والقرارات

تفصيل كل وظيفة في [مصفوفة التوافق](observer-reports-compatibility-matrix.md).

- Offline في المرجع 12 ساعة، لكن Backend أكثر من 6؛ الحوار يوضح ذلك قبل أي فتح.
- Group في المرجع إجماليات، وBackend ترتيب صفوف فقط؛ لا يُقدّم كأنه نفس التقرير.
- Sensor API لا يعادل مرشحات وأعمدة وعارض Preview؛ تُعرض الحدود ولا تُخترع قراءات.
- التصدير يبقى XLSX/PDF فعليًا عبر العقود الأصلية عند الاتصال لاحقًا؛ لا CSV أو HTML تجريبي متخفٍ كملف إنتاج.
- Sidebar يقرأ المستخدم الحقيقي فقط؛ القراءة والفشل والأدوار وLogout اختُبرت بردود Mock في المتصفح دون إرسالها.
- قارئ التقارير المعتمد واللغة وRTL والتنزيل الصحيح المفلتر تحتاج نطاقًا مستقلًا لتأكيد مصدر البيانات؛ لا تعديل Backend أو Proxy ضمن هذا التسليم.

## بصمات الأصول والاستثناءات

الأصول التالية نُسخت دون تغيير من المصدر المحلي الذي يستخدمه Preview، وتحققت اختبارات التطابق:

| الأصل | SHA-256 |
| --- | --- |
| `observe-logo.png` | `2806df7d928dc028aa12176d7767986475fda57626e31e2236292794a8c3b8d6` |
| `cairo-variable.ttf` | `667c987182391c91f4e57a2f455b1794fb5e3ee6ca4ef3383e86bb690fa9c964` |
| `cairo-OFL.txt` | `a4554e1799d42e1405924b61eb0e0722ae1623b1f1f07f995348f96c496362a9` |

لا تُضاف تعليقات داخل PNG أو TTF أو نص ترخيص Cairo المنسوخ كي تبقى البايتات مطابقة. التعديلات المصدرية وCSS وMarkdown تحتوي تعليقات `EDIT BY NADA`. لا تنزيل أو تثبيت حزم أو تغيير إعداد Node/TLS/Proxy.

## الأرشفة وحماية المشروع

[Safe Migration & Archive](safe-migration-archive-policy.md) معتمدة كسياسة لكل الصفحات. لم تُنقل أو تُحذف أو تُؤرشف ملفات، ولم تُستبدل صفحة الإنتاج. تعتمد أي أرشفة مستقبلية على فحص الروابط والاعتماديات ثم موافقة نقل مستقلة. كان Preview يقرأ صفحات من `public/` وقت كتابة التقرير؛ هذا الاعتماد التاريخي لم يعد معيارًا أو شرطًا لمشروع Next.

المقارنة النهائية للبصمات وحالة Git تُعرض في تسليم العمل. تظل التعديلات السابقة في Backend وملفات Staging محفوظة دون تغيير من هذا التصحيح؛ لا Commit أو Reset أو Stash.

<!-- EDIT BY NADA: Final integrity and whitespace evidence; preserve upstream license bytes rather than silently rewriting them. -->
الجرد النهائي: 6 ملفات سابقة عُدّلت و18 ملفًا أُضيفت، وكلها داخل Next؛ 165 ملفًا سابقًا بقيت ببصماتها، دون حذف أو نقل أو تعديل خارج النطاق. الفرع `migration/nextjs-foundation`، وGit ما زال يعرض التعديلات السابقة ومجلدي Next/Staging غير المتتبعين دون Commit أو Stash أو Reset.

`git diff --check` نجح بـExit 0. فحص الملفات الجديدة منفصلًا وجد مسافة في نهاية سطر 21 من `public/observer-assets/cairo-OFL.txt`؛ هي موجودة في الترخيص الأصلي وتُركت للحفاظ على البصمة. لا مسافات زائدة أو Conflict Markers في ملفات المصدر والتوثيق الجديدة الأخرى. لا يمثل استثناء ترخيص منسوخ صلاحية لتنسيقه أو تعديل مصدره.
