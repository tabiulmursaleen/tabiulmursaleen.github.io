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
  preview.hidden = true;
  preview.classList.remove("other-application-preview");
  $("applicationOutputActions").hidden = casual;
}));
$("otherApplicationDate").value = localIso(today);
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
});
$("leaveRangeStart").min = localIso(today);
$("leaveRangeStart").addEventListener("change", (event) => { $("leaveEnd").min = event.target.value || localIso(today); });

$("buildLeaveApplication").addEventListener("click", () => {
  preview.classList.remove("other-application-preview");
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
  $("applicationOutputActions").hidden = false;
  preview.scrollIntoView({ behavior: "smooth", block: "nearest" });
});
function makeOtherPrintablePaper() {
  const paper = $("otherApplicationPaper").cloneNode(true);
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
  return {
    isOther,
    markup: isOther ? makeOtherPrintablePaper() : preview.innerHTML,
    className: isOther ? "other-letter-page" : "leave-preview",
    fileBase: isOther ? "আবেদনপত্র" : "নৈমিত্তিক-ছুটির-আবেদন"
  };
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
  const pageMargin = isOther ? "12mm" : "18mm";
  return `@font-face{font-family:Kalpurush;src:${fontSource} format("truetype");font-weight:normal;font-style:normal}@page{size:A4 portrait;margin:${pageMargin}}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#202b36;font-family:Kalpurush,serif!important}.leave-preview{display:block;width:100%;margin:0;padding:0;border:0;border-radius:0;background:#fff;box-shadow:none;font-size:14pt;line-height:1.8;text-align:left!important}.leave-preview *{text-align:left!important}.leave-preview .letter-body{text-align:justify!important}.application-date{margin:0 0 9mm}.recipient{margin:0 0 8mm}.letter-title{margin:0 0 4mm;font-weight:700}.salutation{margin-top:12mm;font-weight:400!important}.letter-body{margin:0 0 4mm}.signoff{width:max-content;max-width:100%;margin:22mm 0 0;text-align:left!important}.signoff-intro{margin-top:10mm!important}.signature-line{width:48mm;margin:11mm 0 3mm;border-top:1px solid #394b5b}.signoff p{margin:0}.signoff .signature-line{margin-top:11mm!important}.other-letter-page{width:100%;font-size:11pt;line-height:1.4}.other-date-line{display:block;text-align:right;margin:0 0 5mm}.other-recipient{margin-bottom:4mm}.other-recipient span{display:block}.other-recipient .print-field{display:block;width:max-content;min-width:65mm;max-width:100%;min-height:5mm;border-bottom:.2mm dotted #8799aa}.other-subject-line{margin:0 0 4mm}.other-salutation{margin:0 0 3mm}.print-field{display:inline-block;min-width:35mm;min-height:5mm;border-bottom:.2mm dotted #8799aa;vertical-align:baseline}.field-otherApplicationDate{min-width:32mm}.field-otherSubject{min-width:90mm}.print-paragraph{display:block;width:100%;min-height:27mm;margin:0 0 3mm;white-space:pre-wrap;overflow-wrap:anywhere;border-bottom:.2mm dotted #a9b5c0}.field-otherPrayer{min-height:20mm}.other-signoff{width:max-content;max-width:100%;margin:8mm 0 0}.other-signoff p{margin:0}.other-signature-line{width:42mm;margin:5mm 0 2mm;border-top:.25mm solid #394b5b}.other-signoff .print-field{display:block;width:max-content;min-width:42mm;max-width:100%;min-height:4.5mm}.other-paragraph-label{display:block;margin:8px 0 5px;font-weight:700}.other-letter-page,.other-letter-page *{break-inside:avoid;page-break-inside:avoid}`;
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
  const { isOther, markup, className, fileBase } = getCurrentApplication();
  if (!isOther && !preview.innerHTML.trim()) return alert("আগে আবেদন তৈরি করুন।");
  button.disabled = true;
  try {
    const styles = applicationPrintStyles(isOther, "url(\"fonts/Kalpurush.odttf\")").replace(/@font-face\{[^}]+\}/, "");
    const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${fileBase}</title><style>${styles}body{mso-ascii-font-family:Kalpurush;mso-hansi-font-family:Kalpurush;mso-bidi-font-family:Kalpurush}</style></head><body><article class="${className}">${markup}</article></body></html>`;
    const blob = await createKalpurushDocx(html, isOther ? 12 : 18);
    saveApplicationBlob(blob, `${fileBase}.docx`);
  } catch (error) {
    alert(error.message || "Word ফাইল তৈরি করা যায়নি।");
  } finally {
    button.disabled = false;
  }
});
document.getElementById("downloadApplicationPdf").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const { isOther, markup, className, fileBase } = getCurrentApplication();
  if (!isOther && !preview.innerHTML.trim()) return alert("আগে আবেদন তৈরি করুন।");
  button.disabled = true;
  let page;
  try {
    if (!window.htmlToImage || !window.jspdf?.jsPDF) throw new Error("PDF তৈরির ব্যবস্থা লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।");
    const fontSource = await getKalpurushFontDataUrl();
    const pageMargin = isOther ? 12 : 18;
    const pageStyles = applicationPrintStyles(isOther, fontSource);
    page = document.createElement("div");
    page.className = "application-pdf-page";
    page.style.cssText = `position:fixed;left:0;top:0;width:210mm;height:297mm;padding:${pageMargin}mm;overflow:hidden;z-index:2147483647;background:#fff;color:#202b36;font-family:Kalpurush,serif;visibility:visible;opacity:1;pointer-events:none`;
    page.innerHTML = `<style>${pageStyles}.application-pdf-page{width:210mm;height:297mm;padding:${pageMargin}mm;overflow:hidden;background:#fff;color:#202b36;font-family:Kalpurush,serif}.application-pdf-page .salutation{margin-top:16mm!important}.application-pdf-page .signoff-intro{margin-top:15mm!important}.application-pdf-page .other-salutation{margin-top:4mm!important}.application-pdf-page .other-signoff{margin-top:13mm!important}</style><article class="${className}">${markup}</article>`;
    document.body.append(page);
    const article = page.querySelector("article");
    await document.fonts?.load?.(`${isOther ? 11 : 13}pt Kalpurush`, article.textContent || "বাংলা আবেদনপত্র");
    const canvas = await window.htmlToImage.toCanvas(page, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true, fontEmbedCSS: `@font-face{font-family:Kalpurush;src:${fontSource} format("truetype");font-style:normal;font-weight:400}`, style: { left: "0px", top: "0px", position: "fixed", width: "210mm", height: "297mm", zIndex: "auto", padding: `${pageMargin}mm`, overflow: "hidden", backgroundColor: "#fff", visibility: "visible", opacity: "1", transform: "none" } });
    if (canvas.width < 100 || canvas.height < 100 || canvas.toDataURL("image/png").length < 10000) throw new Error("PDF-এ লেখা তৈরি হয়নি। আবার চেষ্টা করুন।");
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 210, 297, undefined, "FAST");
    pdf.save(`${fileBase}.pdf`);
  } catch (error) {
    alert(error.message || "PDF ডাউনলোড করা যায়নি।");
  } finally {
    page?.remove();
    button.disabled = false;
  }
});
$("printLeaveApplication").addEventListener("click", async () => {
  const isOtherApplication = !$("otherApplicationPanel").hidden;
  let printableMarkup = preview.innerHTML;
  let printableClass = "leave-preview";
  if (isOtherApplication) {
    const paper = $("otherApplicationPaper").cloneNode(true);
    paper.querySelectorAll("input, textarea").forEach((field) => {
      const output = document.createElement("span");
      output.className = `print-field ${field.tagName === "TEXTAREA" ? "print-paragraph" : ""} ${field.id ? `field-${field.id}` : ""}`;
      output.textContent = field.type === "date" && field.value ? banglaDate(field.value) : (field.value || "\u00a0");
      field.replaceWith(output);
    });
    printableMarkup = paper.outerHTML;
    printableClass = "other-letter-page";
  }
  const printFrame = document.createElement("iframe");
  printFrame.title = "আবেদনপত্র প্রিন্ট";
  printFrame.setAttribute("aria-hidden", "true");
  printFrame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none";
  document.body.append(printFrame);
  const printWindow = printFrame.contentWindow;
  const fontUrl = new URL("fonts/kalpurush.ttf", window.location.href).href;
  printWindow.document.open();
  const printStyles = applicationPrintStyles(isOtherApplication, `url("${fontUrl}")`);
  const printableHtml = `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>আবেদনপত্র</title><style>${printStyles}</style></head><body><article class="${printableClass}">${printableMarkup}</article></body></html>`;
  printWindow.document.write(printableHtml);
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
