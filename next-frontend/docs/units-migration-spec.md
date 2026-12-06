<!-- EDIT BY NADA: Preview-specific visual requirements below are historical and superseded by the Next.js-only project decision. -->
# مواصفات نقل All Units — تحضير فقط

<!-- EDIT BY NADA: This old specification is not an active requirement to run Preview or compare against it. -->
قرار 2 ديسمبر 2026: Preview القديم والمنفذ 4174 ملغيان؛ لا تُنفّذ متطلبات التصميم والمقارنة الخاصة به. أي عمل مستقبلي على All Units يحتاج إعادة تحديد نطاقه ومراجعته داخل Next.js وموافقة مستقلة. يُحتفظ بهذا المستند كسجل تاريخي لعقود وسلوك المصدر القديم، ولا يمنح إذن تنفيذ.

تاريخ المراجعة الأصلية: 8 نوفمبر 2026. كان المسار المقترح `/units.html`، ولم يبدأ نقل الصفحة في وقت كتابة المواصفة. تُقرأ `../../public/units.html` لفهم API وسلوك الإنتاج القديم فقط. [سياسة الأرشفة](safe-migration-archive-policy.md) هي السياسة الحالية.

## جرد المرجع المرئي التاريخي (ليس متطلبًا ساريًا)

<!-- EDIT BY NADA: These Preview additions supersede the old visual inventory below, not the real API contracts. -->
المصادر هي `preview/transform.mjs` و`preview/preview.css` و`preview/green-pages-theme.css` و`preview/units-theme.css` و`preview/units.js` و`preview/page-behaviors.js`، وليس ملف HTML وحده.

- Sidebar مشتركة فاتحة، شعار Observer الكامل دون إطار، Cairo محلي، وSVG من Lucide.
- خلفية Sage وعاجية وذهبية مع Glows وContours وPerspective Grid وحركات واحترام Reduced Motion.
- بطاقات All units وOnline وOffline القابلة لاختيار الفلتر، والعنوان والوصف المعتمدان.
- Search وConnection status مع Online، وBattery Down دون Zero-only، وأربع طرق ترتيب وReset filters.
- Dropdowns بارزة مخصصة، Sort قابلة للتمرير، وإغلاق القوائم والتعامل مع Focus.
- Fleet directory وعدّاد النتائج، أزرار التصدير في شريط الجدول، Sticky Headers، تمرير داخلي، صفوف قابلة للاستخدام بالكيبورد، وتنسيق التاريخ و`—` للقراءات المفقودة.
- اختيار العربية/الإنجليزية قبل التنزيل المباشر من Fleet directory؛ لا خلط هذا التدفق مع View-first في Observer Reports.
- Breakpoints الخاصة بـPreview في shell و`units-theme.css` هي المرجع، بما فيها 1250 و1050 و720px و720px للسايدبار؛ اختبارات الطباعة مستقلة.

المرجع الوظيفي المرئي لا يجعل CSV/HTML أو بيانات Preview الاصطناعية صادرات إنتاج حقيقية. يلزم عند نقل الصفحة لاحقًا ربط الفلاتر والترتيب واللغة بالقدرات المثبتة في API أو توثيق الفرق والحصول على قرار مستقل. لا يبدأ هذا النقل قبل مراجعة Observer Reports.

## جرد التصميم القديم — للفهم التاريخي فقط

| العنصر | الموجود في المصدر الذي يجب الحفاظ عليه |
| --- | --- |
| المستند | `lang="en"`، عنوان المتصفح `Observer Operation Dashboard`، وH1 ظاهر `All Units` |
| البنية | خلفية CSS وشبكة وزخرفتا `.ambient`، ثم `.page` وHeader وأزراره، معلومات الطباعة، الفلاتر، والجدول؛ لا Sidebar في هذا الملف |
| الشعار | `/assets/logo-icon.png` داخل `.brand-logo`؛ يجب حسم تقديم نفس الأصل في Next لاحقًا دون تغيير إنتاج |
| الخط | `Inter, Arial, Helvetica, sans-serif`؛ لا يوجد تحميل خط خارجي صريح في HTML نفسه، فيعتمد الخط الفعلي على توفره والفallback |
| ألوان أساسية | `--bg:#050a12`، `--text:#edf7ff`، `--muted:#8191a5`، `--cyan:#48d8ff`، `--blue:#3d8bff`، `--green:#35dfa0`، `--red:#ff5e70`، `--orange:#ffad5c` |
| اللوحات | `rgba(11,20,32,0.84)` و`rgba(15,27,43,0.78)`؛ الحدود والظلال والتدرجات تحفظ بالقيم الأصلية كاملة، لا بالملخص فقط |
| CSS وJavaScript | مضمّنان في HTML؛ لا مكتبة Frontend خارجية أو Chart.js محمّلة في هذه الصفحة |
| الاتجاه | الإنجليزية والاتجاه الافتراضي؛ لا يوجد تبديل لغة أو RTL مستقل في الصفحة |

هذا الجدول يصف HTML القديم ولا يحدد الشكل المستهدف. عند اختلافه عن Preview، تُحفظ خلفيات Preview وCairo وSidebar والأيقونات والقوائم المعتمدة بدل نقل الشكل القديم. تبقى ملاحظات API والتصدير التالية دليلًا على حدود السلوك الفعلي لا أمرًا بإلغاء تحسينات Preview.

## الاستجابة والطباعة القديمة — ليست قبولًا للتصميم الجديد

- عند `max-width:1150px` يتحول Header إلى عمود وتتغير محاذاة الأزرار.
- عند `max-width:720px` تتغير أبعاد الصفحة والشعار والعنوان، وتصبح الأزرار عمودين والفلاتر عمودية بعرض كامل.
- عند `max-width:430px` تصبح الأزرار عمودًا واحدًا.
- توجد قواعد `@media print` و`@page` لـA4 landscape بهامش `10mm`، وخلفية بيضاء وألوان طباعة محددة، مع إخفاء الأزرار والفلاتر والزخارف.
- المقارنة المستقبلية تشمل الحدود السابقة وما قبلها وبعدها، Overflow الجدول، وطباعة متعددة الصفحات؛ لم تُنشأ صور أو Print Preview جديدة في هذه المرحلة.

## العناصر والإجراءات

<!-- EDIT BY NADA: Preserve existing actions, even where labels or behavior differ from prior Preview requests. -->
| العنصر | السلوك الحالي |
| --- | --- |
| User chip | يبدأ بـ`...` ثم يعرض `displayName (role)` من `/api/me` |
| Summary | تنقل كامل إلى `/index.html` |
| SMS وManage Users | مخفيان افتراضيًا، يظهران لـ`role === 'admin'` فقط؛ وجهتاهما `/sms.html` و`/admin-users.html` |
| Wialon Reports | يظهر لـAdmin أو `permissions.wialonReports`؛ الوجهة `/wialon-reports.html` |
| Maintenance | يظهر لـAdmin أو `permissions.maintenance`؛ الوجهة `/maintenance.html` |
| Export Excel | تنقل إلى `/api/reports/export?filter=all` |
| Battery=0 Excel | تنقل إلى `/api/reports/export?filter=battery0`؛ ما زال هذا الزر موجودًا رغم حذف اختيار 0V من فلتر البطارية |
| Export PDF | يحدّث تاريخ وإحصائيات الطباعة من كل `units` ثم يستدعي `window.print()`؛ ليس تنزيل PDF من Backend |
| Logout | `POST /api/logout` دون Body، ثم `/login.html` بعد اكتمال الطلب؛ لا معالجة خطأ محلية مستقلة في الدالة |
| صف الجدول | ينقل إلى `/unit.html?id={unit.id}` |

لا يُحوّل التنقل الكامل إلى Next client routing تلقائيًا؛ وجهات HTML القديمة يجب أن تبقى قابلة للوصول وفق التوجيه المعتمد لاحقًا. لا تُنشأ صفحات تلك الوجهات ضمن نقل All Units.

## دورة البيانات والمصادقة في Frontend

1. تبدأ IIFE باستدعاء `checkAuth()` الذي يرسل `GET /api/me`.
2. أي استجابة غير ناجحة أو خطأ في الطلب/قراءة البيانات يؤدي إلى `/login.html`. الاستجابة الناجحة تتوقع `data.user` وتستخدمه لإظهار الأزرار المذكورة.
3. إذا عاد مستخدم، تُقرأ `filter` من Query Parameters، ثم يُستدعى `loadData()` لطلب `GET /api/dashboard`.
4. عند 401 ينتقل إلى Login. أي HTTP غير ناجح آخر يمر إلى حالة خطأ تحميل الجدول. كذلك `!data.success && data.error` يسبب خطأ؛ لا يجوز إعادة تفسير هذا الشرط بصمت.
5. تُسند `units = data.units || []`، ثم يُعاد رسم الجدول. لا Timer أو Refresh دوري أو Pagination أو Sort مستقل في JavaScript الحالي.

هذه ملاحظة لسلوك Frontend فقط؛ إظهار زر أو إخفاؤه ليس إثبات صلاحية Backend. لا تضيف الوثيقة شرط `permissions.units` إلى Frontend لأنه غير موجود صراحةً في `checkAuth()`؛ يجب اختبار حماية Endpoints كما هي لاحقًا.

### عقود البيانات المستخدمة

| المصدر | ما يقرأه الكود |
| --- | --- |
| `GET /api/me` | `data.user.displayName`، `role`، و`permissions.wialonReports` و`permissions.maintenance` عند وجود permissions |
| `GET /api/dashboard` | `data.success` و`data.error` و`data.units` |
| كل وحدة | `id`, `accountGroup`, `name`, `isOffline`, `lastMessageTime`, `location`, `offlineDays`, `batteryVolts`, `deviceBatteryVolts` |

لا توجد Bodies لطلبات القراءة أو Payload للتصدير. الاستدعاءات نسبية وبخيارات fetch الافتراضية من نفس Origin، دون Authorization Header أو نسخ Cookie في الكود. هذه حقول يستهلكها Frontend، وليست Schema مؤكدة لكل استجابة أو عقدًا جديدًا للـBackend. أنواعها وقابلية null وحقولها الاختيارية تحتاج تثبيتًا قبل اعتماد Types نهائية، دون الاتصال بالإنتاج.

## الفلاتر والروابط

- الحالة تعرض `All Status` و`Offline (>6h)` فقط؛ عند الاختيار تُفلتر محليًا بواسطة `u.isOffline`، ولا تحسب الصفحة مهلة الست ساعات بنفسها.
- فلتر البطارية يعرض `Battery: All` فقط حاليًا. ما زال الكود يحتوي فرع `bt === '0v'` غير متاح عبر الخيارات الظاهرة؛ يوثّق دون إعادة إضافته أو تنظيفه ضمن النقل.
- البحث محلي عند كل إدخال، بعد `trim().toLowerCase()`، ويطابق الاسم والحساب والموقع ووقت آخر رسالة ونص Online/Offline المشتق.
- `?filter=offline` يحدد فلتر الحالة قبل تحميل البيانات. `?filter=battery0` يحدد البطارية على `all` وفق التعليق الحالي. القيم الأخرى لا تغيّر الافتراضيات.
- في HTML القديم الفلاتر لا تكتب Query Parameters جديدة ولا تغير روابط Excel. **هذا ليس شرطًا لإلغاء تجربة Preview**: Preview يرسل connection/battery/search/sort مع اختيار اللغة والتنزيل المباشر. عند نقل All Units لاحقًا يُراجع دعم كل Parameter في Backend ويُوثق أي نقص، دون اختراع دعم أو نقل CSV التجريبي كأنه XLSX.

## الجدول وحالات الصفحة

ترتيب الأعمدة: `#`، `Account`، `Unit Name`، `Status`، `Last Message`، `Location`، `Offline Days`، `Battery`، `Device Battery`.

- الترقيم `idx + 1` بعد الفلترة؛ ترتيب الوحدات يبقى ترتيب Array الواردة دون Sort إضافي.
- الحالة من `isOffline`، وقراءة البطارية تُعرض مع ` V`. صنف `batt-zero` يُحسب بواسطة `Number(batteryVolts) === 0`؛ لا تُبدل معالجة null أو النصوص دون قرار مستقل.
- `escapeHTML` يحوّل null/undefined إلى نص فارغ في الحقول التي يستعملها: الحساب والاسم ووقت آخر رسالة والموقع. بقية القيم تُدرج كما في المصدر؛ لا تُخترع قراءة أو fallback موحد أثناء النقل.
- الحالة الأولية `Loading...`، وبعد خطأ تحميل `Error loading fleet data` مع `console.error`، وبعد صفر نتائج `No data found`؛ كلها صف يمتد على الأعمدة التسعة.
- `exportPDF()` يحسب إجماليات كل Array وليس Array المفلترة. محتوى الجدول يظل مرسومًا وفق الفلاتر الحالية؛ هذا اختلاف قائم بين محتوى الطباعة والإجماليات، يحتاج قرارًا منفصلًا إن أُريد تغييره.

## الاعتماديات وخطة النقل اللاحقة

<!-- EDIT BY NADA: Separate independent preparation from shared integration acceptance; implementation still needs approval. -->
لا تستورد All Units كود Observer Reports ولا تحتاج مكوّنه لعرضها. يمكن تحضيرها بصورة مستقلة، لكن `/api/reports/export` والجلسة والنطاق والتنقل إلى Dashboard اعتماديات مشتركة لم تُعتمد تكامليًا بعد. كذلك فتح Unit Detail لا يمكن اعتباره ناجحًا في نطاق Staging الحالي الذي يستبعد `/api/units/:id`.

بعد موافقة نقل منفصلة، سيكون التصور صفحة عند `/units.html` وFeature محصور بها، بتصميم Preview وروابط API المتحقق منها، والاستفادة من Shell المعتمدة لاحقًا دون تغيير Auth أو كسر Observer Reports. هذا تصور فقط؛ لا توجد صفحة Units جديدة داخل Next الآن.

تسلسل الاعتماد المقترح:

1. تثبيت مرجع HTML/CSS والأصل وبصماته، وحسم أنواع الحقول والحالات القديمة دون إصلاح ضمني.
2. اعتماد نطاق ملفات التنفيذ وخطة اختبارات منطق ببيانات اصطناعية محصورة بالاختبارات؛ لا mock لبيانات حقيقية داخل الصفحة.
3. تنفيذ محلي لاحقًا بعد الموافقة، ثم مقارنة أصل/نسخة لكل Role وفلتر وحالة وخطأ وتنقل وطباعة، بإذن تشغيل منفصل عند الحاجة.
4. إبقاء اعتماد الجلسات والصلاحيات والتصدير الفعلي معلقًا حتى اكتمال عزل Staging وتوجيه نفس النطاق وموافقة التكامل. لا تُوسع API Allowlist أو يُغيّر Backend لإجبار الاختبار على النجاح.

لم يُنفّذ أي بند ترحيل أو اختبار جديد في هذه الوثيقة؛ لا يُعلن اكتمال All Units قبل قبول التصميم والسلوك والتكامل المطلوب.
