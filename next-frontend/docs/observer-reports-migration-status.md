<!-- EDIT BY NADA: Next.js-only acceptance supersedes the retired Preview comparison gate; prior results remain historical evidence. -->
# حالة Observer Reports بعد تصحيح المرجع

<!-- EDIT BY NADA: The old pixel-comparison result is not a current acceptance criterion. -->
آخر تحديث للقرار: 2 ديسمبر 2026. **Next.js هو المشروع الأساسي والوحيد المعتمد.** تقييم Observer Reports يتم من خلال تنفيذ Next.js واختباراته ومراجعته؛ لا يُشغّل Preview القديم ولا تُطلب مطابقة بصرية معه. نتائج المقارنة السابقة محفوظة تاريخيًا فقط. حدود تكامل Express والجلسات والتنزيل الحقيقي تظل منفصلة عن قبول واجهة Next.

<!-- EDIT BY NADA: New runtime verification supplements historical visual evidence without replacing its acceptance gate. -->
سجل 9 نوفمبر 2026 (تاريخي): أُصلح مسار الدخول المحلي `/` ليحوّل إلى `/observer-reports.html` على المنفذ 3000، وتأكد الرابط النهائي في Chrome. سُجل نجاح Lint وTypeScript وBuild و35 اختبارًا وفحوص Layout. طلبات API الحقيقية إلى Next المحلي أعادت 404؛ لم يُختبر Express أو PDF/XLSX الحقيقيان. عدم إجراء مقارنة Preview في تلك الجولة لم يعد يترك بوابة قبول مفتوحة. التفاصيل التاريخية في [تشخيص التشغيل المحلي](local-runtime-diagnostics.md).

## المرجع والحدود

مرجع التنفيذ والقبول الحالي هو صفحة Next.js ومكوناتها واختباراتها. Preview القديم والمنفذ 4174 ملغيان ولا يُستخدمان للتطوير أو المقارنة أو القبول. أسماء ملفات Preview الواردة في سجلات المقارنة أدناه محفوظة لأغراض التتبع التاريخي فقط.

لا توجد استيرادات Runtime من Preview؛ نُسخت CSS والأصول المرئية المراجعة داخل `next-frontend/public/observer-assets/` فقط. المصدر القديم وPreview لم يُعدلا، ولا بيانات Fixtures أو Bridge أو Mock Provider داخل التطبيق. <!-- EDIT BY NADA: Keep the approved reference boundary explicit. -->

## الملفات والمسؤوليات

| المسار داخل Next | المسؤولية |
| --- | --- |
| `src/app/observer-reports.html/page.tsx` | نفس Route وMetadata؛ لم يتغير |
| `src/features/observer-reports/ObserverReports.tsx` | البطاقات المعتمدة، Battery، View-first، وحوار الفروق؛ تُعرض مباشرة داخل `OperationalLayout` دون iframe |
| `ObserverSidebar.tsx` في نفس Feature | جزء من التنفيذ السابق وقد حُذف. تتولى `AllUnitsSidebar` حاليًا مسؤولية التنقل والـSidebar، وتتولى `ReportSession` و`report-api` قراءة الجلسة وتدفق Logout الحالي. <!-- EDIT BY NADA: Distinguish the deleted sidebar from current navigation and session ownership. --> |
| `ReportFrame.tsx` | تنفيذ iframe/Portal تاريخي غير مستخدم في المعمارية الحالية |
| `ObserverIcon.tsx` | SVG Lucide المراجعة نفسها، دون مكتبة جديدة |
| `report-links.ts` | العقود القائمة وخيارات Battery وروابط العرض/التصدير |
| `public/observer-assets/` | Shell وثيمات CSS الحالية وشعار Observer وCairo وتراخيصهما؛ ملفات Frame منفصلة عن المسار النشط |
| `tests/observer-reports.preview.test.mjs` | فحوص Next مستقلة عن Preview أو أي خدمة؛ الاسم تاريخي |
| `tests/observer-reports.preview.browser.cjs` و`tests/helpers/cdp-pipe.cjs` | مقارنة تاريخية متقاعدة تتطلب Preview:4174؛ ليست جزءًا من اختبار Next أو شرط قبول، ولم تُحذف |
| `tests/observer-reports.browser.cjs` | مقارنة تاريخية مع HTML القديم دون Preview:4174؛ ليست اختبارًا مستقلًا لواجهة Next ولا شرط قبول حاليًا |
| `docs/observer-reports-compatibility-matrix.md` | حدود كل وظيفة والقرارات المطلوبة |
| `docs/safe-migration-archive-policy.md` | سياسة كل الصفحات؛ لا عملية نقل أو حذف |

المسار النشط يعرض التقارير مباشرة داخل مستند Next.js عبر `OperationalLayout`؛ لا ينشئ iframe ولا يستخدم `ReportFrame`. كان `ReportFrame` وملفات Frame المرتبطة به جزءًا من تنفيذ سابق، وما زالت الإشارات التاريخية محفوظة لأغراض التوثيق. CSS Module والشعار المضمّن القديمان والاختبارات التاريخية محفوظة دون حذف؛ لم يعودا مرجعًا بصريًا أو اعتمادًا للتصميم الجديد. التطبيق لا يحمّل سكربتات Preview أو HTML نتائج Backend داخل iframe. <!-- EDIT BY NADA: Clarify current direct rendering while preserving implementation history. -->

## ما تغير في الواجهة

- خلفيات فاتحة وعاجية وأخضر، Cairo محلي، Sidebar ثابتة للمقاسات الكبيرة وقائمة Menu للموبايل، وشعار كامل دون Tile.
- نفس SVG والبطاقات والظلال والتدرجات والحدود والتأثيرات، مع قواعد Reduced Motion.
- إزالة Coming Soon وFooter والوصف الصغير تحت العنوان وNEW وSensor tags، كما في Preview.
- Battery بثلاثة نطاقات: Down تحت 8000V حرفيًا مع الصفر، Zero، وLow موجب تحت 8000V.
- وصف Offline أكثر من 12 ساعة محفوظ من المرجع؛ لا يُدّعى أن Backend يطبّق هذا الحد.
- Sensor Overview يذكر “Show all sensor values across all units”، وزر “Sensor Report”.
- أزرار Excel/PDF في البطاقات تفتح التقرير أولًا؛ التنزيل الحقيقي يبقى عبر عقود Express.

## العقود الفعلية والفروق الظاهرة للمستخدم

| الوظيفة | الوجهة/الحد |
| --- | --- |
| All Units | `/api/reports/view?filter=all&view=unit`، ووضع Group يحافظ على العقد القائم |
| Battery | `/api/reports/view?filter=battery&view=unit&battery=down` مع zero/low حسب الاختيار |
| Offline | `/api/reports/view?filter=offline&view=unit`؛ تعريف Backend أكثر من 6 ساعات |
| Sensor | `/api/reports/view-sensors`؛ عارض Backend غير مطابق لمرشحات وأعمدة Preview |
| التصدير الحقيقي | `/api/reports/export` و`/api/reports/export-sensors` بصيغ xlsx/pdf القائمة |
| الجلسة/الخروج | GET `/api/me` وPOST `/api/logout`؛ لا تغيير Cookies أو Middleware أو المصادقة |
| العودة | تنقل كامل إلى `/index.html`؛ لا Proxy أو Rewrite |

الضغط على Offline أو Group أو Sensor يوضح فرق Backend في حوار قبل التنقل، مع Cancel وفتح التقرير الحالي. عند الضغط على Export مع فرق، يظل تنزيل الملف الحالي الحقيقي خيارًا صريحًا بعد التنبيه. لم تُنشأ وحدات أو بيانات قراءة، ولا ملفات CSV تجريبية متخفية كـXLSX.

Group في Backend يرتّب الوحدات ولا يقدّم تجميع Preview. Sensor لا يدعم نفس multi-select/Schema/ترتيب الحسابات. القارئ الفاتح واللغة وRTL في Preview ليسا منتقلين إلى APIs الحالية. تفاصيل كل قرار في [مصفوفة التوافق](observer-reports-compatibility-matrix.md).

## النتائج المحلية الفعلية

الأدلة الجديدة: `.next/diagnostics/observer-reports-preview-1794151811199/results.json`. الملفات مولّدة ومتجاهلة في Git؛ لا يُفترض وجودها في Clone آخر.

| الفحص | النتيجة |
| --- | --- |
| ESLint دون --fix | Exit 0، دون Errors أو Warnings في آخر تشغيل |
| TypeScript --noEmit --incremental false | Exit 0 |
| اختبارات الروابط والأصول | 35 ناجحة، 0 فشل؛ تشمل 12 فحصًا جديدًا و23 فحص عقد تاريخيًا |
| تفاعلات المتصفح | 15 تحققًا ناجحًا من التحكم والتنقل وMenu وBattery والتحذيرات والجلسة/Logout بـMock اختباري فقط |
| مقارنة Preview التاريخية | 13 حالة؛ فشل إجمالي صارم مسجل (Exit 1). النتيجة تاريخية وليست معيار قبول حاليًا |
| JavaScript/Console errors | 0 في سجل الاختبار |
| طلبات Backend حقيقية/وجهات خارجية مرصودة | 0؛ استدعاءات الجلسة والخروج اعترضت قبل الإرسال |
| Build | لم يُشغّل في هذه المرحلة؛ لا اتصال خارجي لجلب خطوط القالب |

المقاسات: 1440 و1040 و900 و720 و640 و390px، Menu مفتوحة، Hover للسايدبار والبطاقة وأزرار العرض/Excel، Focus وReduced Motion. التحقق Headless Chrome مع `mobile:false`؛ ليس اختبار Safari/iOS أو Touch حقيقيًا.

<!-- EDIT BY NADA: Historical measurements below are not current Next.js acceptance criteria. -->
في آخر تشغيل تاريخي حقق عرض 1040px صفر Pixels مختلفة وصفر فروق قياس. ظهرت فروق في حالات أخرى، منها ارتفاع Select وRaster. هذه الملاحظات تشرح نتيجة المقارنة القديمة فقط؛ لا يلزم إصلاحها أو إعادة المقارنة لقبول Next.js.

سُجل تاريخيًا أن فرض ارتفاع 40px قصّ نص Cairo. لا يُطلب تغيير التصميم أو تشغيل Preview لإعادة إنتاج هذه النتيجة.

الاختبارات تبدأ Chrome مؤقتًا فقط وتستخدم الخادمين الموجودين أصلًا؛ لا تشغّل Express أو Next أو DB. Mock `/api/me` و`/api/logout` محصوران في الاختبار، ولا يمنحان دليلًا على صلاحيات/جلسات حقيقية. لم تُختبر محتويات التقارير أو تنزيلات XLSX/PDF الحقيقية.

## الدليل التاريخي المحفوظ

`.next/diagnostics/observer-reports-1794127614056/results.json` سجل 25 مقارنة و23 تفاعلًا ناجحًا مقابل HTML القديم. هذه الأدلة لم تُحذف، لكنها **ليست دليل مطابقة Preview**. المقارنات الأقدم الفاشلة والجديدة الفاشلة محفوظة كذلك؛ لا انتقاء لصور ناجحة وحدها.

## حدود العمل المتبقية (منفصلة عن قبول واجهة Next.js)

1. أي مراجعة مستقبلية لتصميم أو تفاعل Observer Reports تكون داخل Next.js ولا تعتمد على Preview.
2. حدود Backend في Offline/Group/Sensor والتكامل الحقيقي والجلسات والتنزيلات تبقى أعمال تكامل منفصلة؛ لا تُنسب إلى اختبار الواجهة المحلي.
3. أعمال All Units أو الأرشفة تحتاج نطاقًا وموافقة مستقلين، ولا تتوقف على مقارنة Preview.
