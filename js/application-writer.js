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
  return new Intl.DateTimeFormat("bn-BD", options).format(date);
}
function banglaDateThenWeekday(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  const weekday = new Intl.DateTimeFormat("bn-BD", { weekday: "long" }).format(date);
  return `${banglaDate(value)}, ${weekday}`;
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
});
$("leaveRangeStart").min = localIso(today);
$("leaveRangeStart").addEventListener("change", (event) => { $("leaveEnd").min = event.target.value || localIso(today); });

$("buildLeaveApplication").addEventListener("click", () => {
  const formDate = $("applicationDate").value;
  const multiple = $("multipleLeaveDays").checked;
  const start = multiple ? $("leaveRangeStart").value : $("leaveStart").value;
  const end = multiple ? $("leaveEnd").value : start;
  const person = (window.casualLeavePeople || []).find((item) => item.id === peopleSelect.value);
  if (!formDate || !person || !start || (multiple && !end)) {
    alert("আবেদনের তারিখ, শিক্ষক/কর্মচারী এবং ছুটির তারিখ নির্বাচন করুন।");
    return;
  }
  if (end < start) { alert("ছুটির শেষ তারিখ শুরুর তারিখের আগে হতে পারবে না।"); return; }
  const startDateText = banglaDateThenWeekday(start);
  const endDateText = banglaDateThenWeekday(end);
  const rangeSentence = multiple
    ? `আগামী ${startDateText} থেকে ${endDateText} পর্যন্ত প্রতিষ্ঠানে উপস্থিত থাকতে পারব না।`
    : `আগামী ${startDateText}-এ প্রতিষ্ঠানে উপস্থিত থাকতে পারব না।`;
  const dayCount = Math.round((new Date(`${end}T12:00:00`) - new Date(`${start}T12:00:00`)) / 86400000) + 1;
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
    <p class="letter-body">যথাযথ সম্মান প্রদর্শনপূর্বক বিনীত নিবেদন এই যে, আমি <strong>${escapeHtml(person.name)}</strong>, আপনার প্রতিষ্ঠানে ${escapeHtml(designationWithSubject ? `${designationWithSubject} হিসেবে` : "কর্মচারী হিসেবে")} কর্মরত আছি। আমি ব্যক্তিগত কারণে ${rangeSentence}</p>
    <p class="letter-body">অতএব, মহোদয়ের নিকট বিনীত প্রার্থনা, আমাকে ${leaveDuration} জন্য নৈমিত্তিক ছুটি প্রদান করে বাধিত করবেন।</p>
    <div class="signoff"><p class="signoff-intro">বিনীত নিবেদক</p><div class="signature-line"></div><p>${escapeHtml(person.name)}</p><p>${escapeHtml(designationWithSubject)}</p><p>মোবাইল: ${escapeHtml(banglaDigits(person.phone || ""))}</p><p>তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ</p><p>টেঙ্গুরী, কেন্দুয়া, নেত্রকোণা।</p></div>`;
  preview.hidden = false;
  $("printLeaveApplication").hidden = false;
  preview.scrollIntoView({ behavior: "smooth", block: "nearest" });
});
$("printLeaveApplication").addEventListener("click", async () => {
  const printFrame = document.createElement("iframe");
  printFrame.title = "আবেদনপত্র প্রিন্ট";
  printFrame.setAttribute("aria-hidden", "true");
  printFrame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none";
  document.body.append(printFrame);
  const printWindow = printFrame.contentWindow;
  const fontUrl = new URL("fonts/kalpurush.ttf", window.location.href).href;
  printWindow.document.open();
  printWindow.document.write(`<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>নৈমিত্তিক ছুটির আবেদন</title><style>@font-face{font-family:Kalpurush;src:url("${fontUrl}") format("truetype");font-display:swap} @page{size:A4 portrait;margin:18mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#202b36;font-family:Kalpurush,serif!important}body{padding:0}.leave-preview{display:block!important;visibility:visible!important;width:100%;margin:0;padding:0;border:0;border-radius:0;background:#fff;box-shadow:none;font-size:14pt;line-height:1.8;text-align:left!important}.leave-preview *{text-align:left!important}.leave-preview .letter-body{text-align:justify!important}.application-date{margin:0 0 9mm}.recipient{margin:0 0 8mm}.letter-title{margin:0 0 4mm;font-weight:700}.salutation{margin-top:12mm;font-weight:400!important}.letter-body{margin:0 0 4mm}.signoff{width:max-content;max-width:100%;margin:22mm 0 0;text-align:left!important}.signoff-intro{margin-top:10mm!important}.signature-line{width:48mm;margin:11mm 0 3mm;border-top:1px solid #394b5b}.signoff p{margin:0}.signoff .signature-line{margin-top:11mm!important}@media screen{body{padding:12mm;background:#eef2f6}.leave-preview{max-width:210mm;margin:auto;padding:18mm 20mm;border:1px solid #d6e0e9;box-shadow:0 4px 20px #183d6318}}</style></head><body><article class="leave-preview">${preview.innerHTML}</article></body></html>`);
  printWindow.document.close();
  await new Promise((resolve) => printWindow.setTimeout(resolve, 350));
  try { await printWindow.document.fonts.ready; } catch { /* Continue with the available font. */ }
  if (!printWindow.closed) {
    printWindow.addEventListener("afterprint", () => printFrame.remove(), { once: true });
    printWindow.focus();
    printWindow.print();
  }
});
window.addEventListener("afterprint", () => document.body.classList.remove("application-printing"));
