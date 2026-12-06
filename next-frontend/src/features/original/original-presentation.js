// EDIT BY NADA: Preview-matched structure and English presentation for isolated original pages.
window.startOriginalPresentation = kind => {
  const translations = new Map([
    ["تقارير التركيبات الجديدة", "New installation reports"],
    ["سجل التركيبات", "Installation reports"],
    ["إدارة ومتابعة تقارير تركيب أجهزة المركبات", "Create and track vehicle device installation reports"],
    ["＋ تقرير تركيب جديد", "New installation report"],
    ["كل الشركات", "All companies"],
    ["اختر الشركة...", "Select a company…"],
    ["بحث بالاسم / رقم التقرير...", "Search by company, report number or vehicle…"],
    ["من تاريخ", "From date"],
    ["إلى تاريخ", "To date"],
    ["↻ تحديث", "Refresh"],
    ["جارِ تحميل التقارير...", "Loading reports…"],
    ["لا توجد تقارير تركيب بعد", "No installation reports yet"],
    ["لا توجد نتائج مطابقة لبحثك", "No reports match your filters"],
    ["تعذر تحميل التقارير", "Unable to load reports"],
    ["تقرير تركيب جديد", "New installation report"],
    ["المركبات والأجهزة", "Vehicles & devices"],
    ["0 مركبة", "0 vehicles"],
    ["مركبة #", "Vehicle "],
    ["＋ إضافة مركبة", "Add vehicle"],
    ["الشركة *", "Company"],
    ["تاريخ التركيب *", "Installation date"],
    ["اسم الموظف *", "Employee name"],
    ["المسمى الوظيفي *", "Job title"],
    ["اسم الفني القائم بالتركيب", "Installation technician name"],
    ["مثال: فني تركيبات", "Example: Installation technician"],
    ["التوقيع الإلكتروني *", "Electronic signature"],
    ["لم يتم التوقيع", "Not signed"],
    ["ارسم توقيعك هنا", "Draw your signature here"],
    ["استخدم الماوس أو إصبعك للتوقيع", "Use your mouse or finger to sign"],
    ["مسح التوقيع", "Clear signature"],
    ["حفظ التقرير", "Save report"],
    ["امسح الباركود / QR الخاص بالـ IMEI", "Scan the IMEI barcode / QR code"],
    ["إلغاء", "Cancel"],
    ["مصدر بيانات العربية *", "Vehicle data source"],
    ["من Wialon", "From Wialon"],
    ["إدخال يدوي", "Manual entry"],
    ["رقم / اسم العربية *", "Vehicle number / name"],
    ["اختر العربية...", "Select a vehicle…"],
    ["اسم / رقم العربية *", "Vehicle name / number"],
    ["مثال: Toyota Corolla - ABC 123", "Example: Toyota Corolla - ABC 123"],
    ["Unit ID يدوي *", "Manual unit ID"],
    ["مثال: MANUAL-001", "Example: MANUAL-001"],
    ["يمكنك كتابة أي ID مميز للعربية", "Enter any unique vehicle ID"],
    ["رقم الـ IMEI الخاص بالجهاز", "Device IMEI number"],
    ["مسح", "Scan"],
    ["الرقم التسلسلي للجهاز", "Device serial number"],
    ["ملاحظات هذه العربية", "Vehicle notes"],
    ["تفاصيل التركيب / الملاحظات...", "Installation details / notes…"],
    ["صور الصيانة / التركيب", "Installation photos"],
    ["عرض PDF", "View PDF"],
    ["تحميل PDF", "Download PDF"],
    ["حذف", "Delete"],
    ["بواسطة:", "Created by:"],
    ["جارِ حفظ التقرير...", "Saving report…"],
    ["من فضلك أكمل كل الحقول المطلوبة", "Complete all required fields"],
    ["من فضلك وقّع إلكترونيًا قبل الحفظ", "Add an electronic signature before saving"],
    ["تعذر الاتصال بالسيرفر", "Unable to connect to the server"],
    ["حدث خطأ أثناء الحفظ", "Something went wrong while saving"],
    ["تعذر الحذف", "Unable to delete"],
    ["هل تريد حذف هذا التقرير نهائيًا؟", "Delete this report permanently?"],
    ["تعذر تشغيل الكاميرا: ", "Unable to start the camera: "],
    ["× إزالة", "Remove"],
    ["✓ تم التوقيع", "Signed"],
    ["Serial Number (SIM)", "Device serial number"],
    ["SIM Number", "SIM mobile number"],
    ["يجب أن يحتوي التقرير على مركبة واحدة على الأقل", "Keep at least one vehicle in the report."],
    ["Observer Fleet · تقارير الصيانة", "Observer Fleet · Operation Report"],
    ["إدارة عمليات الصيانة واستبدال أجهزة التتبع الميدانية", "Field maintenance & tracking device replacements"],
    ["سجل عمليات الصيانة", "Operation Report"],
    ["تابع عمليات الاستبدال والفحص وسجّل تفاصيل كل مركبة وأجهزة التتبع المرتبطة بها.", "Track inspections and device replacements, with a complete record for every vehicle."],
    ["إنشاء تقرير صيانة", "New Operation Report"],
    ["تقرير صيانة جديد", "New Operation Report"],
    ["سجّل الجهاز القديم اللي اتشال والجديد اللي اتركب بدله", "Record the removed device and its replacement, then add photos and technician details."],
    ["الشركة (الاسم الذي سيظهر عليه التقرير) *", "Company shown on the report *"],
    ["تاريخ الصيانة *", "Operation date *"],
    ["↻ تحديث السجل", "Refresh reports"],
    ["جارِ التحميل...", "Loading reports…"],
    ["لا توجد تقارير صيانة بعد", "No Operation Reports yet"],
    ["لا توجد نتائج مطابقة لبحثك", "No reports match your filters"],
    ["تعذر تحميل التقارير", "Unable to load reports"],
    ["اسم الموظف *", "Technician name *"],
    ["اسم الفني القائم بالصيانة", "Technician full name"],
    ["مثال: فني صيانة", "Example: Field technician"],
    ["بيانات الفني", "Technician details"],
    ["الأجهزة", "Vehicles & devices"],
    ["＋ إضافة عربية", "Add vehicle"],
    ["جارِ الحفظ...", "Saving report…"],
    ["رقم / اسم العربية *", "Vehicle number / name *"],
    ["اختر العربية...", "Select a vehicle…"],
    ["اكتب اسم/رقم العربية يدويًا", "Enter vehicle name / number"],
    ["✎ إدخال يدوي", "Manual entry"],
    ["📋 اختيار من القائمة", "Choose from list"],
    ["هتكتب اسم العربية بنفسك بدل ما تختارها من القايمة", "Enter a vehicle name when it is unavailable in the list."],
    ["الجهاز القديم (المُستبدَل)", "Removed device"],
    ["الجهاز الجديد (المركَّب)", "Replacement device"],
    ["IMEI الجهاز القديم", "Removed device IMEI"],
    ["IMEI الجهاز الجديد", "Replacement device IMEI"],
    ["الرقم التسلسلي القديم", "Removed device serial number"],
    ["الرقم التسلسلي الجديد", "Replacement device serial number"],
    ["ملاحظات هذه العربية", "Vehicle notes"],
    ["تفاصيل الصيانة / سبب الاستبدال...", "Operation details / reason for replacement…"],
    ["صور الصيانة الخاصة بهذه العربية", "Vehicle operation photos"],
    ["📷 امسح الباركود / الـ QR الخاص بالـ IMEI", "Scan the IMEI barcode / QR code"],
    ["📷 مسح", "Scan"],
    ["✕ إزالة", "Remove"],
    ["يجب أن يحتوي التقرير على عربية واحدة على الأقل", "Keep at least one vehicle in the report."],
    ["من فضلك أكمل كل الحقول المطلوبة", "Complete all required fields."],
    ["من فضلك اكتب اسم العربية لكل صف مُدخَل يدويًا", "Enter a vehicle name for every manual entry."],
    ["من فضلك اختر عربية لكل صف، أو استخدم الإدخال اليدوي", "Select a vehicle for each row or use manual entry."],
    ["هل تريد حذف هذا التقرير نهائيًا؟", "Delete this report permanently?"],
    ["تعذر الحذف", "Unable to delete report"],
    ["حدث خطأ أثناء الحفظ", "Unable to save report"],
    ["تعذر الاتصال بالسيرفر", "Unable to connect to the server"],
    ["◫ عرض PDF", "View PDF"],
    ["↓ تحميل PDF", "Download PDF"],
    ["قديم", "Removed"],
    ["جديد", "Replacement"],
    ["رجوع", "Dashboard"],
    ["عربية ", "Vehicle "]
  ]);
  const translate = value => {
    let text = String(value ?? "");
    const trimmed = text.trim();
    if (translations.has(trimmed)) text = text.replace(trimmed, translations.get(trimmed));
    [...translations.entries()].sort((left, right) => right[0].length - left[0].length).forEach(([from, to]) => {
      if (from.length >= 5 && text.includes(from)) text = text.split(from).join(to);
    });
    return text
      .replace(/من فضلك أكمل بيانات العربية اليدوية في المركبة #(\d+)/g, "Complete the manual vehicle data for vehicle #$1")
      .replace(/من فضلك اختر عربية للمركبة #(\d+)/g, "Select a vehicle for vehicle #$1")
      .replace(/مركبة #(\d+)/g, "Vehicle details")
      .replace(/(\d+) مركبات/g, "$1 vehicles")
      .replace(/(\d+) مركبة/g, (_, count) => `${count} ${count === "1" ? "vehicle" : "vehicles"}`);
  };
  const translateTree = root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.parentElement.closest("script,style,textarea,input")) node.nodeValue = translate(node.nodeValue);
    }
    root.querySelectorAll("input,textarea,select,button,[title],[aria-label]").forEach(node => {
      ["placeholder", "title", "aria-label"].forEach(attribute => {
        if (node.hasAttribute(attribute)) node.setAttribute(attribute, translate(node.getAttribute(attribute)));
      });
    });
  };
  const setLabel = (button, label) => {
    if (!button) return;
    const prefix = button.textContent.trim().match(/^[+←↻✕✓↓◫📷✎📋×]+/u)?.[0] || "";
    button.textContent = `${prefix ? `${prefix} ` : ""}${label}`;
  };
  const updateCount = (container, count, label) => {
    const total = container?.querySelectorAll(label === "request" ? ".request" : ".report-card").length || 0;
    count.textContent = `${total} ${label}${total === 1 ? "" : "s"}`;
  };
  const formSection = (className, title, description) => {
    const section = document.createElement("section");
    section.className = `original-form-section ${className}`;
    section.innerHTML = `<div class="original-form-section-heading"><h4>${title}</h4><p>${description}</p></div>`;
    return section;
  };
  const header = document.querySelector("header");
  const container = document.querySelector(".container");
  if (!header || !container) return;
  document.documentElement.lang = "en";
  document.documentElement.dir = "ltr";
  document.title = kind === "maintenance" ? "Maintenance Requests" : kind === "installations" ? "Observer Fleet · Installations" : "Observer Fleet · Operation Report";

  if (kind === "maintenance") {
    const page = document.createElement("main");
    page.className = "mt-page";
    header.before(page);
    page.append(header, container);
    const title = header.querySelector("h1");
    if (title) title.textContent = "Maintenance Requests";
    const brand = document.createElement("div");
    brand.className = "mt-brand";
    brand.innerHTML = '<img class="mt-brand-logo" src="__OBSERVER_LOGO__" alt="Observer"><div class="mt-brand-copy"><span class="mt-eyebrow">OBSERVER FLEET</span></div>';
    brand.querySelector(".mt-brand-copy").append(title);
    const subtitle = document.createElement("p");
    subtitle.textContent = "Keep your fleet ready for the road.";
    brand.querySelector(".mt-brand-copy").append(subtitle);
    header.prepend(brand);
    setLabel(header.querySelector(".back-btn"), "Dashboard");
    const hero = document.createElement("section");
    hero.className = "mt-hero";
    hero.innerHTML = '<div class="mt-hero-copy"><span class="mt-eyebrow">FLEET CARE · SERVICE DESK</span><h2>Every request.<br>One clear journey.</h2><p>Report a problem, follow the repair and keep the conversation in one place.</p></div><div class="mt-service-art" aria-hidden="true"><span class="mt-art-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4l-3 3-3-3z"/></svg></span><span class="mt-art-small">✓</span><span class="mt-art-truck">↗</span></div>';
    header.after(hero);
    const top = container.querySelector(".top");
    top.querySelector("h2").textContent = "Service requests";
    const count = document.createElement("span");
    count.className = "mt-result-count";
    count.setAttribute("role", "status");
    top.append(count);
    hero.querySelector(".mt-hero-copy").append(container.querySelector(".new-btn"));
    setLabel(hero.querySelector(".new-btn"), "New request");
    const filters = container.querySelector(".filters");
    const searchField = document.createElement("div");
    searchField.className = "mt-search-field";
    searchField.innerHTML = '<label for="mt-search">Search requests</label><input id="mt-search" type="search" placeholder="Request, vehicle or customer…" autocomplete="off">';
    filters.prepend(searchField);
    [["statusFilter", "Request status"], ["priorityFilter", "Priority"]].forEach(([id, label]) => {
      const select = document.getElementById(id);
      if (!select) return;
      const field = document.createElement("div");
      field.className = "mt-field";
      const caption = document.createElement("label");
      caption.htmlFor = id;
      caption.textContent = label;
      select.before(field);
      field.append(caption, select);
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "mt-reset";
    reset.textContent = "Reset filters";
    reset.addEventListener("click", () => {
      document.getElementById("mt-search").value = "";
      document.getElementById("statusFilter").value = "";
      document.getElementById("priorityFilter").value = "";
      window.loadRequests?.();
    });
    filters.append(reset);
    const search = document.getElementById("mt-search");
    const requests = document.getElementById("requests");
    const applySearch = () => {
      const query = search.value.trim().toLocaleLowerCase();
      const cards = [...requests.querySelectorAll(".request")];
      let visible = 0;
      cards.forEach(card => {
        card.hidden = !card.textContent.toLocaleLowerCase().includes(query);
        if (!card.hidden) visible++;
      });
      count.textContent = `${visible} request${visible === 1 ? "" : "s"}`;
      requests.querySelector(".mt-search-empty")?.remove();
      if (query && cards.length && visible === 0) {
        const empty = document.createElement("p");
        empty.className = "empty mt-search-empty";
        empty.textContent = "No requests match your search. Try another vehicle or request number.";
        requests.append(empty);
      }
    };
    search.addEventListener("input", applySearch);
    requests.addEventListener("keydown", event => {
      const card = event.target.closest(".request");
      if (card && ["Enter", " "].includes(event.key)) {
        event.preventDefault();
        card.click();
      }
    });
    document.addEventListener("DOMContentLoaded", () => {
      if (typeof window.renderRequest === "function" && !window.renderRequest.__presentation) {
        const render = window.renderRequest;
        const enhanced = request => {
          const template = document.createElement("template");
          template.innerHTML = render(request);
          const card = template.content.firstElementChild;
          if (card) {
            card.tabIndex = 0;
            card.setAttribute("role", "button");
            card.setAttribute("aria-label", `Open ${request.requestNumber}: ${request.title}`);
            const vehicles = card.querySelector(".vehicles");
            if (vehicles) {
              vehicles.textContent = vehicles.textContent.replace("🚗", "").trim();
              vehicles.insertAdjacentHTML("afterbegin", '<svg class="mt-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14l1-6-2-5H6l-2 5 1 6Z"/><path d="M4 11h16M7 17v2m10-2v2M7 14h.01M17 14h.01"/></svg>');
            }
            const meta = card.querySelector(".meta");
            if (meta) {
              const customer = document.createElement("span");
              customer.textContent = request.customerName || request.createdByName || "—";
              const date = document.createElement("time");
              date.dateTime = request.createdAt || "";
              date.textContent = request.createdAt ? new Date(request.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
              meta.replaceChildren(customer, date);
            }
            const open = document.createElement("span");
            open.className = "mt-card-open";
            open.innerHTML = 'View request <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
            card.append(open);
          }
          return card?.outerHTML || "";
        };
        enhanced.__presentation = true;
        window.renderRequest = enhanced;
      }
      if (typeof window.loadRequests === "function" && !window.loadRequests.__presentation) {
        const load = window.loadRequests;
        const enhancedLoad = async (...args) => {
          await load(...args);
          requests.querySelectorAll(".request").forEach((card, index) => card.style.setProperty("--mt-order", Math.min(index, 8)));
          applySearch();
        };
        enhancedLoad.__presentation = true;
        window.loadRequests = enhancedLoad;
      }
      new MutationObserver(applySearch).observe(requests, { childList: true, subtree: true });
    });
  } else if (kind === "installations") {
    const page = document.createElement("main");
    page.className = "ir-page";
    header.before(page);
    page.append(header, container);
    const brandTitle = header.querySelector(".brand h1");
    if (brandTitle) brandTitle.textContent = "Observer";
    const brandSub = header.querySelector(".brand span");
    if (brandSub) brandSub.textContent = "New installation reports";
    setLabel(header.querySelector(".back-btn"), "Dashboard");
    const pageTitle = container.querySelector(".page-title");
    if (pageTitle) {
      const hero = document.createElement("section");
      hero.className = "ir-hero";
      hero.innerHTML = '<div class="ir-hero-copy"><span class="ir-eyebrow">FLEET OPERATIONS · COMMISSIONING</span><div class="ir-hero-title"></div><div class="ir-hero-stats"><span id="ir-report-count">0 reports</span><span id="ir-vehicle-count">0 vehicles tracked</span></div></div><div class="ir-art" aria-hidden="true"><span class="ir-art-card">✓</span><span class="ir-art-scan">◎</span><span class="ir-art-truck">↗</span></div>';
      pageTitle.before(hero);
      hero.querySelector(".ir-hero-title").append(pageTitle.querySelector("h2"), pageTitle.querySelector("p"), pageTitle.querySelector(".new-btn"));
      pageTitle.remove();
      const description = hero.querySelector("p");
      if (description) description.textContent = "Capture every device installation with clear vehicle details, photos and sign-off.";
      setLabel(hero.querySelector(".new-btn"), "New installation report");
    }
    container.querySelector(".container")?.classList.add("ir-content");
    const modal = document.getElementById("report-modal");
    const form = document.getElementById("report-form");
    const modalContent = modal?.querySelector(".modal-content");
    const modalHeader = modal?.querySelector(".modal-header");
    if (modal && form && modalContent && modalHeader) {
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "ir-form-title");
      const modalTitle = modalHeader.querySelector("h3");
      if (modalTitle) {
        modalTitle.id = "ir-form-title";
        const eyebrow = document.createElement("span");
        eyebrow.className = "original-form-eyebrow";
        eyebrow.textContent = "OBSERVER · INSTALLATION RECORD";
        modalTitle.before(eyebrow);
        const description = document.createElement("p");
        description.id = "ir-form-description";
        description.textContent = "Record the installation, add vehicle and device details, then sign to confirm.";
        modalTitle.after(description);
        modal.setAttribute("aria-describedby", description.id);
      }
      const close = modalHeader.querySelector(".close-btn");
      if (close) close.setAttribute("aria-label", "Close installation report");
      const companyRow = document.getElementById("f-company")?.closest(".field-row");
      if (companyRow) {
        const section = formSection("ir-installation-section", "Installation details", "Choose the company and date for this installation.");
        companyRow.before(section);
        section.append(companyRow);
      }
      const vehicleBox = form.querySelector(".vehicles-box");
      if (vehicleBox) {
        vehicleBox.classList.add("ir-form-section");
        const heading = formSection("", "Vehicles & devices", "Select a Wialon unit or enter a vehicle manually.").firstElementChild;
        const title = vehicleBox.querySelector(".vehicle-title strong");
        if (title && heading) title.replaceWith(heading);
      }
      const employeeRow = document.getElementById("f-employee-name")?.closest(".field-row");
      if (employeeRow) {
        const section = formSection("ir-technician-section", "Technician details", "Who completed this installation?");
        employeeRow.before(section);
        section.append(employeeRow);
      }
      const signature = form.querySelector(".signature-card");
      if (signature) {
        const section = formSection("ir-signature-section", "Confirm installation", "Sign below to complete the installation record.");
        signature.before(section);
        section.append(signature);
      }
      const submit = document.getElementById("submit-btn");
      if (submit) {
        submit.setAttribute("form", "report-form");
        const footer = document.createElement("div");
        footer.className = "original-modal-footer";
        footer.innerHTML = '<p>Complete the installation details and add an electronic signature.</p><div class="original-modal-actions"><button type="button" class="original-cancel">Cancel</button></div>';
        footer.querySelector(".original-modal-actions").append(submit);
        footer.querySelector(".original-cancel").addEventListener("click", () => window.closeNewReportModal());
        modalContent.append(footer);
      }
      const scroll = document.createElement("div");
      scroll.className = "original-modal-scroll";
      const error = document.getElementById("form-error");
      if (error) error.setAttribute("role", "alert");
      modalContent.insertBefore(scroll, modalContent.querySelector(".original-modal-footer"));
      if (error) scroll.append(error);
      scroll.append(form);
    }
    const reports = document.getElementById("reports-list");
    const updateInstallationStats = () => {
      const cards = [...(reports?.querySelectorAll(".report-card") || [])];
      const reportCount = document.getElementById("ir-report-count");
      const vehicleCount = document.getElementById("ir-vehicle-count");
      if (reportCount) reportCount.textContent = `${cards.length} report${cards.length === 1 ? "" : "s"}`;
      if (vehicleCount) {
        const vehicles = cards.reduce((sum, card) => sum + card.querySelectorAll(".vehicle-chip,.vehicle-item").length, 0);
        vehicleCount.textContent = `${vehicles} vehicle${vehicles === 1 ? "" : "s"} tracked`;
      }
    };
    if (reports) new MutationObserver(updateInstallationStats).observe(reports, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", updateInstallationStats);
  } else {
    const page = document.createElement("main");
    page.className = "op-page";
    header.before(page);
    page.append(header, container);
    setLabel(header.querySelector(".back-btn"), "Dashboard");
    const brandTitle = header.querySelector(".brand h1");
    if (brandTitle) brandTitle.textContent = "Operation Report";
    const top = container.querySelector(".top");
    if (top) {
      top.classList.add("op-hero");
      const content = top.querySelector(".hero-content") || top;
      content.classList.add("op-hero-copy");
      const title = content.querySelector("h2");
      if (title) title.innerHTML = "Every replacement.<br>Fully recorded.";
      const eyebrow = content.querySelector(".eyebrow");
      if (eyebrow) eyebrow.textContent = "FIELD SERVICE · DEVICE HISTORY";
      const description = content.querySelector("p") || document.createElement("p");
      description.textContent = "Track inspections and device replacements, with a complete record for every vehicle.";
      content.append(description, top.querySelector(".new-btn"));
      const art = document.createElement("div");
      art.className = "op-art";
      art.setAttribute("aria-hidden", "true");
      art.innerHTML = "<span>✓</span>";
      top.append(art);
      setLabel(top.querySelector(".new-btn"), "New Operation Report");
    }
    const filters = container.querySelector(".filters");
    if (filters) {
      const heading = document.createElement("div");
      heading.className = "op-list-heading";
      heading.innerHTML = '<h2>Maintenance history</h2><span id="op-report-count" role="status">0 reports</span>';
      filters.before(heading);
      [["filter-company", "Company"], ["filter-search", "Search reports"], ["filter-date-from", "From date"], ["filter-date-to", "To date"]].forEach(([id, label]) => {
        const control = document.getElementById(id);
        if (!control || control.closest(".op-filter-field")) return;
        const wrapper = document.createElement("label");
        wrapper.className = "op-filter-field";
        const caption = document.createElement("span");
        caption.textContent = label;
        control.before(wrapper);
        wrapper.append(caption, control);
      });
    }
    const reports = document.getElementById("reports-list");
    const count = document.getElementById("op-report-count");
    const updateReports = () => updateCount(reports, count, "report");
    if (reports && count) new MutationObserver(updateReports).observe(reports, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", updateReports);
    const modal = document.getElementById("report-modal");
    const form = document.getElementById("report-form");
    const modalContent = modal?.querySelector(".modal-content");
    const modalHeader = modal?.querySelector(".modal-header");
    if (modal && form && modalContent && modalHeader) {
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "op-form-title");
      const modalTitle = modalHeader.querySelector("h3");
      if (modalTitle) {
        modalTitle.id = "op-form-title";
        const eyebrow = document.createElement("span");
        eyebrow.className = "original-form-eyebrow";
        eyebrow.textContent = "OBSERVER · MAINTENANCE RECORD";
        modalTitle.before(eyebrow);
        const description = modalHeader.querySelector("p");
        if (description) {
          description.id = "op-form-description";
          modal.setAttribute("aria-describedby", description.id);
        }
      }
      const close = modalHeader.querySelector(".close-btn");
      if (close) close.setAttribute("aria-label", "Close Operation Report");
      const companyRow = document.getElementById("f-company")?.closest(".field-row");
      if (companyRow) {
        const section = formSection("op-company-section", "Operation details", "Choose the company and date for this service report.");
        companyRow.before(section);
        section.append(companyRow);
      }
      const vehiclesBox = form.querySelector(".vehicles-box");
      if (vehiclesBox) {
        vehiclesBox.classList.add("op-form-section");
        const heading = formSection("", "Vehicles & devices", "Record each vehicle and its removed and replacement devices.").firstElementChild;
        vehiclesBox.prepend(heading);
      }
      const employeeRow = document.getElementById("f-employee-name")?.closest(".field-row");
      if (employeeRow) {
        const section = formSection("op-technician-section", "Technician details", "Who completed this maintenance work?");
        employeeRow.before(section);
        section.append(employeeRow);
      }
      const submit = document.getElementById("submit-btn");
      if (submit) {
        submit.setAttribute("form", "report-form");
        const footer = document.createElement("div");
        footer.className = "original-modal-footer";
        footer.innerHTML = '<p>Complete the operation details before saving this report.</p><div class="original-modal-actions"><button type="button" class="original-cancel">Cancel</button></div>';
        footer.querySelector(".original-modal-actions").append(submit);
        footer.querySelector(".original-cancel").addEventListener("click", () => window.closeNewReportModal());
        modalContent.append(footer);
      }
      const scroll = document.createElement("div");
      scroll.className = "original-modal-scroll";
      const error = document.getElementById("form-error");
      if (error) error.setAttribute("role", "alert");
      modalContent.insertBefore(scroll, modalContent.querySelector(".original-modal-footer"));
      if (error) scroll.append(error);
      scroll.append(form);
    }
  }

  const originalAlert = window.alert.bind(window);
  const originalConfirm = window.confirm.bind(window);
  const originalPrompt = window.prompt.bind(window);
  window.alert = message => originalAlert(translate(message));
  window.confirm = message => originalConfirm(translate(message));
  window.prompt = (message, value) => originalPrompt(translate(message), value);
  translateTree(document.body);
  new MutationObserver(records => records.forEach(record => {
    record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) translateTree(node);
      else if (node.nodeType === Node.TEXT_NODE) node.nodeValue = translate(node.nodeValue);
    });
  })).observe(document.body, { childList: true, subtree: true });
}
