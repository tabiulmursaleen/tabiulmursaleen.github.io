const $ = (id) => document.getElementById(id);
const writer = $("application-writer");
const peopleSelect = $("applicantSelect");
const directoryStatus = $("directoryStatus");
const preview = $("leaveApplicationPreview");
const today = new Date();
const localIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
$("applicationDate").value = localIso(today);
$("leaveStart").min = localIso(today);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}
function banglaDigits(value) {
  return String(value ?? "").replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}
function banglaDate(value, withWeekday = false) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  const options = { day: "numeric", month: "long", year: "numeric" };
  if (withWeekday) options.weekday = "long";
  return `${new Intl.DateTimeFormat("bn-BD", options).format(date)} ইং`;
}
function banglaDateThenWeekday(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  const weekday = new Intl.DateTimeFormat("bn-BD", { weekday: "long" }).format(date);
  return `${banglaDate(value)}, ${weekday}`;
}
function countLeaveCalendarDays(start, end) {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);
  const cursor = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const lastDay = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.floor((lastDay - cursor.getTime()) / 86400000) + 1;
}
function syncCalendarDateDisplays() {
  document.querySelectorAll('input.site-calendar-native[type="date"]').forEach((field) => {
    const visibleField = field.parentElement.querySelector(".site-calendar-value");
    if (visibleField && field.value) visibleField.value = banglaDate(field.value);
  });
}
async function mergePublicDirectory(base) {
  const merged = new Map(base.map((person) => [person.id, { ...person }]));
  const [{ collection, getDocs, query, where }, { db }] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js"),
    import("./firebase-config.js")
  ]);
  const snapshot = await getDocs(query(collection(db, "directoryPeople"), where("published", "==", true)));
    snapshot.docs.forEach((entry) => {
      const data = entry.data();
      if (!(["teacher", "staff"].includes(data.personType))) return;
      const id = entry.id.split("__").slice(1).join("__") || data.id || entry.id;
      if (data.deleted) { merged.delete(id); return; }
      merged.set(id, { ...merged.get(id), ...data, id });
    });
  return [...merged.values()];
}
function fillPeople(people) {
  const current = peopleSelect.value;
  peopleSelect.replaceChildren(new Option("শিক্ষক/কর্মচারী নির্বাচন করুন", ""));
  people.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "bn"));
  people.forEach((person) => {
    if (!person.name) return;
    const typeLabel = person.personType === "staff" || person.id?.startsWith("staff-") ? "কর্মচারী" : "শিক্ষক";
    peopleSelect.add(new Option(`${person.name} — ${typeLabel}`, person.id));
  });
  if (people.some((person) => person.id === current)) peopleSelect.value = current;
  directoryStatus.hidden = true;
  window.casualLeavePeople = people;
}

const staticPeople = [
  ...(window.teachersData || []).map((person) => ({ ...person, personType: "teacher" })),
  ...(window.staffMembersData || []).map((person) => ({ ...person, personType: "staff" }))
];
fillPeople(staticPeople);
mergePublicDirectory(staticPeople).then(fillPeople).catch((error) => {
  console.warn("সর্বশেষ জনবল তালিকা লোড হয়নি; সংরক্ষিত তালিকা ব্যবহার করা হচ্ছে।", error);
  directoryStatus.textContent = "সর্বশেষ জনবল তালিকা লোড করা যায়নি; বর্তমানে সাইটে থাকা তালিকা ব্যবহার করুন।";
  directoryStatus.hidden = false;
});

const openWriterLink = $("openApplicationWriter");
if (openWriterLink) openWriterLink.addEventListener("click", () => {
  writer.classList.add("is-open");
  setTimeout(() => writer.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
});
document.querySelectorAll("[data-application-type]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-application-type]").forEach((item) => item.classList.toggle("active", item === button));
  const casual = button.dataset.applicationType === "casual";
  $("casualLeaveEditor").hidden = !casual;
  $("otherApplicationPanel").hidden = casual;
  preview.hidden = true;
  preview.classList.remove("other-application-preview");
  $("applicationOutputActions").hidden = casual;
}));
$("otherApplicationDate").value = localIso(today);
const otherFontSizeInput = $("otherFontSize");
const otherFontSizeToggle = $("otherFontSizeToggle");
const otherFontSizeMenu = $("otherFontSizeMenu");
const casualFontSizeInput = $("casualFontSize");
const fontSizeControls = [
  { input: otherFontSizeInput, toggle: otherFontSizeToggle, menu: otherFontSizeMenu },
  { input: casualFontSizeInput, toggle: $("casualFontSizeToggle"), menu: $("casualFontSizeMenu") }
];
function getFontSizePx(input) {
  const entered = Number.parseFloat(input.value);
  return Math.max(6, Math.min(72, Number.isFinite(entered) ? entered : 16));
}
fontSizeControls.forEach(({ input, toggle, menu }) => {
  const applyFontSize = () => { input.value = String(getFontSizePx(input)); };
  input.addEventListener("change", applyFontSize);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyFontSize();
      input.blur();
    }
  });
  toggle.addEventListener("click", () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute("aria-expanded", String(!menu.hidden));
  });
  menu.querySelectorAll("[data-font-size]").forEach((option) => option.addEventListener("click", () => {
    input.value = option.dataset.fontSize;
    applyFontSize();
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    saveApplicationDraft();
  }));
});
document.addEventListener("click", (event) => {
  if (event.target.closest(".other-font-size-control")) return;
  fontSizeControls.forEach(({ toggle, menu }) => {
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  });
});
$("otherShowHeader").addEventListener("change", (event) => {
  $("otherPaperHeader").hidden = !event.currentTarget.checked;
});
[
  ["otherMediumToggle", "otherMediumWrap", "otherAttentionToggle", "otherAttentionWrap"],
  ["otherAttentionToggle", "otherAttentionWrap", "otherMediumToggle", "otherMediumWrap"]
].forEach(([toggleId, fieldId, otherToggleId, otherFieldId]) => {
  const toggle = $(toggleId);
  const field = $(fieldId);
  const otherToggle = $(otherToggleId);
  const otherField = $(otherFieldId);
  toggle.addEventListener("change", () => {
    if (toggle.checked) otherToggle.checked = false;
    field.hidden = !toggle.checked;
    otherField.hidden = !otherToggle.checked;
  });
});
document.querySelectorAll(".other-paragraph").forEach((field) => field.addEventListener("input", () => {
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
}));
$("multipleLeaveDays").addEventListener("change", (event) => {
  const multiple = event.target.checked;
  $("leaveStartWrap").hidden = multiple;
  $("leaveStart").disabled = multiple;
  $("leaveStart").required = !multiple;
  $("leaveRangeStartWrap").hidden = !multiple;
  $("leaveEndWrap").hidden = !multiple;
  $("leaveRangeStart").disabled = !multiple;
  $("leaveEnd").disabled = !multiple;
  $("leaveRangeStart").required = multiple;
  $("leaveEnd").required = multiple;
  if (!multiple) { $("leaveRangeStart").value = ""; $("leaveEnd").value = ""; }
  syncLeaveDateMinimums();
});
$("leaveRangeStart").min = localIso(today);
$("leaveRangeStart").addEventListener("change", syncLeaveDateMinimums);
$("leaveStart").addEventListener("change", syncLeaveDateMinimums);
$("leaveEnd").addEventListener("change", syncLeaveDateMinimums);
const usedLeaveApproval = $("usedLeaveApproval");
const advanceLeaveApplication = $("advanceLeaveApplication");
function syncLeaveDateMinimums() {
  const boundary = localIso(new Date());
  const usedLeave = usedLeaveApproval.checked;
  const fields = [$("leaveStart"), $("leaveRangeStart"), $("leaveEnd")];
  fields.forEach((field) => {
    field.removeAttribute("min");
    field.removeAttribute("max");
    if (usedLeave) field.max = boundary;
    else field.min = boundary;
    if (field.value && (usedLeave ? field.value > boundary : field.value < boundary)) field.value = "";
  });
  const rangeStart = $("leaveRangeStart").value;
  if (rangeStart) $("leaveEnd").min = usedLeave ? rangeStart : (rangeStart > boundary ? rangeStart : boundary);
}
[usedLeaveApproval, advanceLeaveApplication].forEach((checkbox) => checkbox.addEventListener("change", () => {
  const otherCheckbox = checkbox === usedLeaveApproval ? advanceLeaveApplication : usedLeaveApproval;
  if (checkbox.checked) otherCheckbox.checked = false;
  else if (!otherCheckbox.checked) checkbox.checked = true;
  syncLeaveDateMinimums();
}));
syncLeaveDateMinimums();

$("buildLeaveApplication").addEventListener("click", () => {
  preview.classList.remove("other-application-preview");
  const formDate = $("applicationDate").value;
  const multiple = $("multipleLeaveDays").checked;
  const start = multiple ? $("leaveRangeStart").value : $("leaveStart").value;
  const end = multiple ? $("leaveEnd").value : start;
  const leaveReason = $("leaveReason").value;
  const person = (window.casualLeavePeople || []).find((item) => item.id === peopleSelect.value);
  if (!formDate || !person || !start || (multiple && !end) || !leaveReason) {
    alert("আবেদনের তারিখ, শিক্ষক/কর্মচারী, ছুটির কারণ এবং ছুটির তারিখ নির্বাচন করুন।");
    return;
  }
  if (end < start) { alert("ছুটির শেষ তারিখ শুরুর তারিখের আগে হতে পারবে না।"); return; }
  const usedLeave = usedLeaveApproval.checked;
  const boundary = localIso(new Date());
  if (usedLeave ? (start > boundary || end > boundary) : (start < boundary || end < boundary)) {
    alert(usedLeave ? "ভোগকৃত ছুটির তারিখ আজ বা তার আগের হতে হবে।" : "অগ্রিম ছুটির তারিখ আজ বা তার পরের হতে হবে।");
    return;
  }
  const startDateText = banglaDateThenWeekday(start);
  const endDateText = banglaDateThenWeekday(end);
  const leaveDateWord = start < formDate ? "বিগত" : "আগামী";
  const rangeSentence = usedLeave
    ? (multiple
      ? `${leaveReason} ${leaveDateWord} ${startDateText} থেকে ${endDateText} পর্যন্ত আমি প্রতিষ্ঠানে উপস্থিত থাকতে পারিনি।`
      : `${leaveReason} ${leaveDateWord} ${startDateText}-এ আমি প্রতিষ্ঠানে উপস্থিত থাকতে পারিনি।`)
    : (multiple
      ? `${leaveReason} ${leaveDateWord} ${startDateText} থেকে ${endDateText} পর্যন্ত আমার ছুটির প্রয়োজন।`
      : `${leaveReason} ${leaveDateWord} ${startDateText}-এ আমার ছুটির প্রয়োজন।`);
  const dayCount = countLeaveCalendarDays(start, end);
  const leaveDuration = multiple ? `উক্ত ${new Intl.NumberFormat("bn-BD").format(dayCount)} দিনের` : "উক্ত দিনের";
  const designation = person.designation || person.role || "";
  const subject = person.personType === "teacher" ? String(person.subject || person.subjectName || "").trim() : "";
  const designationWithSubject = subject ? `${designation} (${subject})` : designation;
  const receiver = $("recipientRole").value;
  preview.innerHTML = `
    <p class="application-date">তারিখ: ${escapeHtml(banglaDate(formDate))}</p>
    <div class="recipient">বরাবর<br>${escapeHtml(receiver)}<br>তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ<br>টেঙ্গুরী, কেন্দুয়া, নেত্রকোণা।</div>
    <p class="letter-title">বিষয়: নৈমিত্তিক ছুটির আবেদন।</p>
    <p class="letter-title salutation">জনাব,</p>
    <p class="letter-body">যথাযথ সম্মান প্রদর্শনপূর্বক বিনীত নিবেদন এই যে, আমি <strong>${escapeHtml(person.name)}</strong>, আপনার প্রতিষ্ঠানে ${escapeHtml(designationWithSubject ? `${designationWithSubject} হিসেবে` : "কর্মচারী হিসেবে")} কর্মরত আছি। ${rangeSentence}</p>
    <p class="letter-body">অতএব, মহোদয়ের নিকট বিনীত প্রার্থনা, আমাকে ${leaveDuration} জন্য নৈমিত্তিক ছুটি প্রদান করে বাধিত করবেন।</p>
    <div class="signoff"><p class="signoff-intro">বিনীত নিবেদক</p><div class="signature-line"></div><p>${escapeHtml(person.name)}</p><p>${escapeHtml(designationWithSubject)}</p><p>মোবাইল: ${escapeHtml(banglaDigits(person.phone || ""))}</p><p>তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ</p><p>টেঙ্গুরী, কেন্দুয়া, নেত্রকোণা।</p></div>`;
  preview.hidden = false;
  $("applicationOutputActions").hidden = false;
  preview.scrollIntoView({ behavior: "smooth", block: "nearest" });
});
function makeOtherPrintablePaper() {
  const paper = $("otherApplicationPaper").cloneNode(true);
  paper.style.fontSize = `${getFontSizePx(otherFontSizeInput)}px`;
  const hasPadHeader = $("otherShowHeader").checked;
  paper.classList.toggle("with-pad-header", hasPadHeader);
  paper.querySelectorAll(".other-paper-header img").forEach((image) => {
    image.src = new URL(image.getAttribute("src"), window.location.href).href;
  });
  paper.querySelectorAll(".site-calendar-control").forEach((wrapper) => {
    const nativeDate = wrapper.querySelector('input[type="date"]');
    if (nativeDate) wrapper.replaceWith(nativeDate);
    else wrapper.remove();
  });
  paper.querySelectorAll(".other-optional-toggle").forEach((toggle) => toggle.remove());
  paper.querySelector(".other-font-size-control")?.remove();
  paper.querySelector(".other-date-line > span")?.remove();
  [["otherMediumToggle", "otherMediumWrap", "otherMedium", "মাধ্যম"], ["otherAttentionToggle", "otherAttentionWrap", "otherAttention", "দৃষ্টি আকর্ষণ"]].forEach(([toggleId, fieldId, inputId, label]) => {
    const row = paper.querySelector(`#${fieldId}`);
    const value = $(inputId).value.trim();
    if (!$(toggleId).checked || !value) row?.remove();
    else if (row) {
      row.hidden = false;
      row.insertBefore(document.createTextNode(`${label}: `), row.firstChild);
    }
  });
  paper.querySelectorAll("input, textarea").forEach((field) => {
    const output = document.createElement("span");
    output.className = `print-field ${field.tagName === "TEXTAREA" ? "print-paragraph" : ""} ${field.id ? `field-${field.id}` : ""}`;
    output.textContent = field.type === "date" && field.value ? banglaDate(field.value) : (field.value || "\u00a0");
    field.replaceWith(output);
  });
  return paper.outerHTML;
}
function getCurrentApplication() {
  const isOther = !$("otherApplicationPanel").hidden;
  const hasPadHeader = isOther && $("otherShowHeader").checked;
  const fontSizePt = Number((getFontSizePx(isOther ? otherFontSizeInput : casualFontSizeInput) * 0.75).toFixed(2));
  const casualSubject = preview.querySelector(".letter-title")?.textContent.replace(/^বিষয়:\s*/, "").replace(/[।.\s]+$/, "").trim();
  const enteredSubject = isOther ? $("otherSubject").value.trim() : casualSubject;
  const fallbackName = isOther ? "অন্যান্য আবেদনপত্র" : "নৈমিত্তিক ছুটির আবেদন";
  const fileBase = (enteredSubject || fallbackName)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/[. ]+$/, "")
    .trim()
    .slice(0, 120) || fallbackName;
  return {
    isOther,
    markup: isOther ? makeOtherPrintablePaper() : preview.innerHTML,
    className: isOther ? "other-letter-page" : "leave-preview",
    hasPadHeader,
    fontSizePt,
    fileBase
  };
}
async function getPadHeaderDataUrl() {
  const response = await fetch(new URL("images/office-pad-header.jpeg", window.location.href));
  if (!response.ok) throw new Error("প্যাডের হেডার লোড করা যায়নি।");
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function embedPadHeader(markup) {
  if (!$("otherShowHeader").checked) return markup;
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  const image = holder.querySelector(".other-paper-header img");
  if (image) image.src = await getPadHeaderDataUrl();
  return holder.innerHTML;
}
function padHeaderBleedStyles() {
  return "@page{margin:0}article.other-letter-page,.other-letter-page.with-pad-header{max-width:none!important;margin:0!important}.other-letter-page.with-pad-header{padding:0 20mm!important}.other-letter-page.with-pad-header .other-paper-header{width:calc(100% + 40mm)!important;margin:0 -20mm 8mm!important}";
}
function saveApplicationBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function base64FromBytes(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}
function applicationPrintStyles(isOther, fontSource) {
  const pageMargin = "20mm";
  return `@font-face{font-family:Kalpurush;src:${fontSource} format("truetype");font-weight:normal;font-style:normal}@page{size:A4 portrait;margin:${pageMargin}}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#202b36;font-family:Kalpurush,serif!important}.leave-preview{display:block;width:100%;margin:0;padding:0;border:0;border-radius:0;background:#fff;box-shadow:none;font-size:13pt;line-height:1.8;text-align:left!important}.leave-preview *{text-align:left!important}.leave-preview .letter-body{text-align:justify!important}.application-date{margin:0 0 9mm}.recipient{margin:0 0 8mm}.letter-title{margin:0 0 4mm;font-weight:700}.salutation{margin-top:12mm;font-weight:400!important}.letter-body{margin:0 0 4mm}.signoff{width:max-content;max-width:100%;margin:22mm 0 0;text-align:left!important}.signoff-intro{margin-top:10mm!important}.signature-line{width:48mm;margin:11mm 0 3mm;border-top:1px solid #394b5b}.signoff p{margin:0}.signoff .signature-line{margin-top:11mm!important}.other-letter-page{width:100%;font-size:10pt;line-height:1.4}.other-date-line{display:block;text-align:left;margin:0 0 5mm}.other-recipient{margin-bottom:4mm}.other-recipient span{display:block}.other-recipient .print-field{display:block;width:max-content;min-width:65mm;max-width:100%;min-height:5mm;border-bottom:.2mm dotted #8799aa}.other-routing-line{margin:0 0 2mm}.field-otherMedium,.field-otherAttention{min-width:42mm}.other-subject-line{margin:2mm 0 4mm}.other-salutation{margin:0 0 3mm}.print-field{display:inline-block;min-width:35mm;min-height:5mm;border-bottom:.2mm dotted #8799aa;vertical-align:baseline}.field-otherApplicationDate{min-width:32mm}.field-otherSubject{min-width:90mm}.print-paragraph{display:block;width:100%;min-height:27mm;margin:0 0 3mm;white-space:pre-wrap;overflow-wrap:anywhere;border-bottom:.2mm dotted #a9b5c0}.field-otherPrayer{min-height:20mm}.other-signoff{width:max-content;max-width:100%;margin:8mm 0 0}.other-signoff p{margin:0}.other-signature-line{width:42mm;margin:5mm 0 2mm;border-top:.25mm solid #394b5b}.other-signoff .print-field{display:block;width:max-content;min-width:42mm;max-width:100%;min-height:4.5mm}.other-paragraph-label{display:block;margin:8px 0 5px;font-weight:700}.other-letter-page,.other-letter-page *{break-inside:avoid;page-break-inside:avoid}`;
}
function applicationPrintOverrides() {
  return ".leave-preview{font-size:12pt!important}.other-letter-page{font-size:12pt!important}.other-paper-header{margin:0 0 8mm!important}.other-paper-header img{display:block;width:100%;height:auto}.print-field,.other-recipient .print-field,.print-paragraph{border:0!important}.print-paragraph{text-align:justify!important}.other-subject-line{margin:10mm 0!important;font-weight:700!important}.other-subject-line strong{font-weight:700!important}.other-signoff{margin-top:30mm!important}.other-signature-line{margin-top:15mm!important}";
}
let kalpurushFontDataUrl;
async function getKalpurushFontDataUrl() {
  if (kalpurushFontDataUrl) return kalpurushFontDataUrl;
  const response = await fetch(new URL("fonts/kalpurush.ttf", window.location.href));
  if (!response.ok) throw new Error("কালপুরুষ ফন্টটি পাওয়া যায়নি।");
  const bytes = new Uint8Array(await response.arrayBuffer());
  kalpurushFontDataUrl = `url(data:font/ttf;base64,${base64FromBytes(bytes)})`;
  return kalpurushFontDataUrl;
}
async function createKalpurushDocx(html, pageMarginMm) {
  if (!window.JSZip) throw new Error("Word ফাইল তৈরির ব্যবস্থা লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।");
  const fontResponse = await fetch(new URL("fonts/kalpurush.ttf", window.location.href));
  if (!fontResponse.ok) throw new Error("কালপুরুষ ফন্টটি পাওয়া যায়নি।");
  const fontBytes = new Uint8Array(await fontResponse.arrayBuffer());
  const guid = crypto.randomUUID().toUpperCase();
  const fontKeyBytes = guid.replace(/-/g, "").match(/.{2}/g).map((part) => parseInt(part, 16));
  const obfuscatedFont = fontBytes.slice();
  for (let index = 0; index < Math.min(32, obfuscatedFont.length); index++) obfuscatedFont[index] ^= fontKeyBytes[15 - (index % 16)];
  const zip = new window.JSZip();
  const pageMarginTwips = Math.round(pageMarginMm * 1440 / 25.4);
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/word/afchunk.html" ContentType="text/html"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:altChunk r:id="rIdHtml"/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${pageMarginTwips}" w:right="${pageMarginTwips}" w:bottom="${pageMarginTwips}" w:left="${pageMarginTwips}"/></w:sectPr></w:body></w:document>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdHtml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk" Target="afchunk.html"/><Relationship Id="rIdFontTable" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/></Relationships>`);
  zip.file("word/fontTable.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:font w:name="Kalpurush"><w:family w:val="auto"/><w:embedRegular r:id="rIdFont" w:fontKey="{${guid}}"/></w:font></w:fonts>`);
  zip.file("word/_rels/fontTable.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/Kalpurush.odttf"/></Relationships>`);
  zip.file("word/afchunk.html", html);
  zip.file("word/fonts/Kalpurush.odttf", obfuscatedFont);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
document.getElementById("downloadApplicationWord").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const { isOther, markup, className, fileBase, hasPadHeader } = getCurrentApplication();
  if (!isOther && !preview.innerHTML.trim()) return alert("আগে আবেদন তৈরি করুন।");
  button.disabled = true;
  try {
    const bleedHeaderStyles = hasPadHeader ? padHeaderBleedStyles() : "";
    const styles = (applicationPrintStyles(isOther, "url(\"fonts/Kalpurush.odttf\")") + applicationPrintOverrides() + bleedHeaderStyles).replace(/@font-face\{[^}]+\}/, "");
    const wordMarkup = isOther ? await embedPadHeader(markup) : markup;
    const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${fileBase}</title><style>${styles}body{mso-ascii-font-family:Kalpurush;mso-hansi-font-family:Kalpurush;mso-bidi-font-family:Kalpurush}</style></head><body><article class="${className}">${wordMarkup}</article></body></html>`;
    const blob = await createKalpurushDocx(html, hasPadHeader ? 0 : 20);
    saveApplicationBlob(blob, `${fileBase}.docx`);
  } catch (error) {
    alert(error.message || "Word ফাইল তৈরি করা যায়নি।");
  } finally {
    button.disabled = false;
  }
});
document.getElementById("downloadApplicationPdf").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const { isOther, markup, className, fileBase, hasPadHeader, fontSizePt } = getCurrentApplication();
  if (!isOther && !preview.innerHTML.trim()) return alert("আগে আবেদন তৈরি করুন।");
  button.disabled = true;
  let page;
  try {
    if (!window.htmlToImage || !window.jspdf?.jsPDF) throw new Error("PDF তৈরির ব্যবস্থা লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।");
    const fontSource = await getKalpurushFontDataUrl();
    const pageMargin = hasPadHeader ? 0 : 20;
    const bleedHeaderStyles = hasPadHeader ? padHeaderBleedStyles() : "";
    const fontSizeStyles = isOther ? `.other-letter-page{font-size:${fontSizePt}pt!important}` : `.leave-preview{font-size:${fontSizePt}pt!important}`;
    const pageStyles = applicationPrintStyles(isOther, fontSource) + applicationPrintOverrides() + fontSizeStyles + bleedHeaderStyles;
    page = document.createElement("div");
    page.className = "application-pdf-page";
    page.style.cssText = `position:fixed;left:0;top:0;width:210mm;height:297mm;padding:${pageMargin}mm;overflow:hidden;z-index:-1;background:#fff;color:#202b36;font-family:Kalpurush,serif;visibility:visible;opacity:1;pointer-events:none`;
    page.innerHTML = `<style>${pageStyles}.application-pdf-page{width:210mm;height:297mm;padding:${pageMargin}mm;overflow:hidden;background:#fff;color:#202b36;font-family:Kalpurush,serif}.application-pdf-page .salutation{margin-top:16mm!important}.application-pdf-page .leave-preview .letter-title:not(.salutation){margin-top:10mm!important}.application-pdf-page .leave-preview .signoff-intro{margin-top:35mm!important}.application-pdf-page .other-date-line{margin-bottom:3mm!important}.application-pdf-page .other-recipient{margin-top:0!important}.application-pdf-page .other-salutation{margin-top:4mm!important}.application-pdf-page .other-signoff{margin-top:30mm!important}</style><article class="${className}">${markup}</article>`;
    if (isOther) {
      const dateRow = page.querySelector(".other-date-size-row");
      const dateLine = dateRow?.querySelector(".other-date-line");
      if (dateRow && dateLine) dateRow.replaceWith(dateLine);
      dateLine?.style.setProperty("display", "block", "important");
      dateLine?.style.setProperty("grid-template-rows", "none", "important");
      dateLine?.style.setProperty("gap", "0", "important");
      dateLine?.style.setProperty("margin", "0 0 3mm", "important");
      dateLine?.style.setProperty("color", "#000", "important");
      page.querySelector(".other-recipient")?.style.setProperty("margin-top", "0", "important");
    }
    document.body.append(page);
    const article = page.querySelector("article");
    const pdfFontSize = `${fontSizePt}pt`;
    article.style.setProperty("font-size", pdfFontSize, "important");
    article.style.setProperty("line-height", isOther ? "1.4" : "1.8", "important");
    if (isOther) {
      const otherPaper = article.querySelector(".other-letter-page");
      otherPaper?.style.setProperty("font-size", pdfFontSize, "important");
      otherPaper?.style.setProperty("line-height", "1.4", "important");
    }
    const exportFontSize = `${fontSizePt}pt`;
    article.style.setProperty("font-size", exportFontSize, "important");
    if (isOther) article.querySelector(".other-letter-page")?.style.setProperty("font-size", exportFontSize, "important");
    await document.fonts?.load?.(`${exportFontSize} Kalpurush`, article.textContent || "বাংলা আবেদনপত্র");
    await Promise.all(Array.from(article.querySelectorAll("img"), (image) => image.decode().catch(() => {})));
    const canvas = await window.htmlToImage.toCanvas(page, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true, fontEmbedCSS: `@font-face{font-family:Kalpurush;src:${fontSource} format("truetype");font-style:normal;font-weight:400}`, style: { left: "0px", top: "0px", position: "fixed", width: "210mm", height: "297mm", zIndex: "auto", padding: `${pageMargin}mm`, overflow: "hidden", backgroundColor: "#fff", visibility: "visible", opacity: "1", transform: "none" } });
    if (canvas.width < 100 || canvas.height < 100 || canvas.toDataURL("image/png").length < 10000) throw new Error("PDF-এ লেখা তৈরি হয়নি। আবার চেষ্টা করুন।");
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 210, 297, undefined, "FAST");
    const pdfBytes = pdf.output("arraybuffer");
    if (!(pdfBytes instanceof ArrayBuffer) && !ArrayBuffer.isView(pdfBytes)) {
      throw new Error("PDF ফাইল তৈরি হয়নি। আবার চেষ্টা করুন।");
    }
    saveApplicationBlob(new Blob([pdfBytes], { type: "application/pdf" }), `${fileBase}.pdf`);
  } catch (error) {
    console.error("Application PDF generation failed", error);
    alert(error.message || "PDF ডাউনলোড করা যায়নি।");
  } finally {
    page?.remove();
    button.disabled = false;
  }
});
$("printLeaveApplication").addEventListener("click", async () => {
  const isOtherApplication = !$("otherApplicationPanel").hidden;
  const { fileBase, hasPadHeader, fontSizePt } = getCurrentApplication();
  let printableMarkup = preview.innerHTML;
  let printableClass = "leave-preview";
  if (isOtherApplication) {
    printableMarkup = makeOtherPrintablePaper();
    printableClass = "other-letter-page";
  }
  const printFrame = document.createElement("iframe");
  printFrame.title = fileBase;
  printFrame.setAttribute("aria-hidden", "true");
  printFrame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none";
  document.body.append(printFrame);
  const printWindow = printFrame.contentWindow;
  const fontUrl = new URL("fonts/kalpurush.ttf", window.location.href).href;
  printWindow.document.open();
  const bleedHeaderStyles = hasPadHeader ? padHeaderBleedStyles() : "";
  const fontSizeStyles = isOtherApplication ? `.other-letter-page{font-size:${fontSizePt}pt!important}` : `.leave-preview{font-size:${fontSizePt}pt!important}`;
  const printStyles = applicationPrintStyles(isOtherApplication, `url("${fontUrl}")`) + applicationPrintOverrides() + fontSizeStyles + bleedHeaderStyles;
  const printableHtml = `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(fileBase)}</title><style>${printStyles}</style></head><body><article class="${printableClass}">${printableMarkup}</article></body></html>`;
  printWindow.document.write(printableHtml);
  printWindow.document.close();
  await new Promise((resolve) => printWindow.setTimeout(resolve, 350));
  await Promise.all(Array.from(printWindow.document.images, (image) => image.decode().catch(() => {})));
  try { await printWindow.document.fonts.ready; } catch { /* Continue with the available font. */ }
  if (!printWindow.closed) {
    printWindow.addEventListener("afterprint", () => printFrame.remove(), { once: true });
    printWindow.focus();
    printWindow.print();
  }
});
window.addEventListener("afterprint", () => document.body.classList.remove("application-printing"));
const applicationDraftKey = "tmn-application-writer-draft-v1";
const leaveTypeDefaultKey = "tmn-leave-type-default-used-v1";
const applicationDraftControls = Array.from(writer.querySelectorAll("#casualLeaveEditor input, #casualLeaveEditor select, #casualLeaveEditor textarea, #otherApplicationPanel input, #otherApplicationPanel select, #otherApplicationPanel textarea"));
function saveApplicationDraft() {
  try {
    const fields = {};
    applicationDraftControls.forEach((field) => {
      fields[field.id] = field.type === "checkbox" ? field.checked : field.value;
    });
    const activeType = document.querySelector("[data-application-type].active")?.dataset.applicationType || "casual";
    localStorage.setItem(applicationDraftKey, JSON.stringify({ fields, activeType }));
  } catch (error) {
    console.warn("আবেদনের খসড়া এই ব্রাউজারে সংরক্ষণ করা যায়নি।", error);
  }
}
function restoreApplicationDraft() {
  let draft;
  try { draft = JSON.parse(localStorage.getItem(applicationDraftKey) || "null"); }
  catch { return; }
  let applyNewLeaveDefault = false;
  try { applyNewLeaveDefault = localStorage.getItem(leaveTypeDefaultKey) !== "1"; } catch { /* Use the page default. */ }
  if (!draft || !draft.fields) {
    if (applyNewLeaveDefault) {
      try { localStorage.setItem(leaveTypeDefaultKey, "1"); } catch { /* The page default is already selected. */ }
    }
    return;
  }
  if (applyNewLeaveDefault) {
    draft.fields.usedLeaveApproval = true;
    draft.fields.advanceLeaveApplication = false;
  }
  const activeTypeButton = document.querySelector(`[data-application-type="${draft.activeType === "other" ? "other" : "casual"}"]`);
  activeTypeButton?.click();
  applicationDraftControls.forEach((field) => {
    if (!(field.id in draft.fields)) return;
    if (field.id === "applicationDate" || field.id === "otherApplicationDate") return;
    const value = draft.fields[field.id];
    if (field.type === "checkbox") field.checked = Boolean(value);
    else if (field.tagName === "SELECT") {
      if (Array.from(field.options).some((option) => option.value === value)) field.value = value;
    } else if (typeof value === "string") field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
  if (applyNewLeaveDefault) {
    try { localStorage.setItem(leaveTypeDefaultKey, "1"); } catch { /* Keep the default for the current page. */ }
  }
}
restoreApplicationDraft();
syncCalendarDateDisplays();
applicationDraftControls.forEach((field) => {
  field.addEventListener("input", saveApplicationDraft);
  field.addEventListener("change", saveApplicationDraft);
});
document.querySelectorAll("[data-application-type]").forEach((button) => button.addEventListener("click", saveApplicationDraft));
window.addEventListener("pagehide", saveApplicationDraft);
