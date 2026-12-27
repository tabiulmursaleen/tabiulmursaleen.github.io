import { renderResult, renderMeritList, getHighestComponentMarks } from "./result-renderer.js";
import { meritRank } from "./merit-ranking.js";

const $ = (id) => document.getElementById(id);
const storageKey = "tmn-flexible-result-builder-v1";
const institutionPresets = {
  tabiul: {
    name: "তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ",
    address: "টেঙ্গুরী, কেন্দুয়া পৌরসভা (ওয়ার্ড নং ০৫), নেত্রকোণা",
    eiin: "136065",
    logoUrl: "images/logo/logo-transparent.png"
  },
  goradoba: {
    name: "গড়াডোবা আব্দুল হামিদ উচ্চ বিদ্যালয় এন্ড কলেজ",
    address: "কেন্দুয়া, নেত্রকোণা",
    eiin: "113042",
    logoUrl: "images/logo/goradoba-logo.png"
  }
};
const componentTypes = [
  { key: "composition", name: "রচনা", enabled: true },
  { key: "objective", name: "নৈর্ব্যক্তিক", enabled: true },
  { key: "practical", name: "ব্যবহারিক", enabled: false }
];
const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const newSubject = () => ({
  id: makeId(), name: "", code: "",
  components: componentTypes.map((component) => ({ ...component, fullMarks: "", passMarks: "" }))
});
const newStudent = () => ({ id: makeId(), roll: "", name: "", marks: {} });
function divisionOptions() {
  return ["মানবিক", "ব্যবসায় শিক্ষা", "বিজ্ঞান", "অ্যাপারেল ম্যানুফ্যাকচারিং বেসিকস", "আইটি সাপোর্ট এন্ড আইওটি বেসিকস", "জেনারেল মেকানিক্স", "জেনারেল ইলেকট্রনিক্স", "বিল্ডিং মেইনটেন্যান্স"];
}
function studentDivision(student) {
  return String(student.divisionTrade || "").trim();
}
function subjectApplies(subject, student) {
  return !Array.isArray(subject.divisions) || !subject.divisions.length || subject.divisions.includes(studentDivision(student));
}
const defaultState = () => ({
  institution: { name: "", address: "", eiin: "", logoUrl: "" },
  exam: "", year: String(new Date().getFullYear()), className: "", branch: "", trade: "", divisionTrade: "", classTeacherName: "", showHighestMarks: false,
  subjects: [], combinedPassMarks: { bangla: "", english: "" }, students: [newStudent()]
});

let state = defaultState();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (saved && typeof saved === "object") state = {
    ...defaultState(), ...saved,
    institution: { ...defaultState().institution, ...(saved.institution || {}) },
    subjects: Array.isArray(saved.subjects) ? saved.subjects : [],
    combinedPassMarks: { bangla: "", english: "", ...(saved.combinedPassMarks || {}) },
    students: Array.isArray(saved.students) && saved.students.length
      ? saved.students.map((student) => ({ ...student, marks: student.marks || {} }))
      : [newStudent()]
  };
} catch { /* Browser storage may be disabled. */ }
function migrateStudentDivisions(form) {
  const previousDefault = form.divisionTrade || form.trade || form.branch || "";
  if (previousDefault && Array.isArray(form.students)) {
    form.students.forEach((student) => { if (!student.divisionTrade) student.divisionTrade = previousDefault; });
  }
  delete form.divisionTrade; delete form.trade; delete form.branch;
}
migrateStudentDivisions(state);
state.exam = String(state.exam || "").replace(/\s*পরীক্ষা\s*$/, "").trim();
state.className = String(state.className || "").replace(/\s*(?:শ্রেণি|শ্রেণী)\s*$/, "").trim();
if (!state.institutionId) {
  const name = state.institution.name.trim();
  state.institutionId = Object.entries(institutionPresets).find(([, preset]) => preset.name === name)?.[0]
    || (name ? "custom" : "");
}
if (institutionPresets[state.institutionId]) state.institution = { ...institutionPresets[state.institutionId] };

const subjectCards = $("subjectCards");
const matrixHost = $("marksMatrix");
const statusNode = $("builderStatus");
const individualHost = $("builderIndividuals");
const meritHost = $("builderMerit");
const allResultsButton = $("downloadAllResults");
const meritButton = $("downloadMeritList");
let generatedRecords = [];
let activeManualExamId = "";
try { activeManualExamId = localStorage.getItem(`${storageKey}-exam-id`) || ""; } catch { /* Storage may be unavailable. */ }
let manualExamStorage = null;
let manualExamList = [];
const manualStorageReady = import("./manual-result-storage.js").then((storage) => new Promise((resolve) => {
  storage.watchResultSession((user) => {
    manualExamStorage = storage;
    $("savedManualExams").hidden = !user;
    if (user) refreshManualExams();
    resolve({ storage, user });
  });
})).catch(() => null);

async function refreshManualExams() {
  if (!manualExamStorage) return;
  const message = $("savedExamMessage"), list = $("savedExamList");
  message.textContent = "সংরক্ষিত পরীক্ষা লোড হচ্ছে…";
  try {
    manualExamList = await manualExamStorage.listManualExams();
    list.replaceChildren();
    manualExamList.forEach((exam) => {
      const row = document.createElement("div"); row.className = "saved-exam-row";
      const label = document.createElement("div"); label.className = "saved-exam-badges";
      const isGoradoba = exam.form?.institutionId === "goradoba"
        || exam.form?.institution?.name?.trim() === institutionPresets.goradoba.name;
      const isTabiul = exam.form?.institutionId === "tabiul"
        || exam.form?.institution?.name?.trim() === institutionPresets.tabiul.name;
      const creator = exam.createdBy?.name || (isGoradoba ? "সামিউল বারী তালুকদার" : isTabiul ? "জামিল হোসেন" : exam.createdBy?.email);
      for (const [kind, value] of [["institution", exam.form?.institution?.name], ["class", exam.form?.className], ["exam", exam.form?.exam], ["year", exam.form?.year], ["creator", `প্রণেতা: ${creator || "উল্লেখ নেই"}`]]) {
        if (!value) continue;
        const badge = document.createElement("span"); badge.className = "saved-exam-badge"; badge.dataset.kind = kind; badge.textContent = value; label.append(badge);
      }
      const actions = document.createElement("div"); actions.className = "saved-exam-actions";
      for (const [action, text] of [["edit", "এডিট"], ["delete", "মুছুন"]]) {
        const button = document.createElement("button"); button.type = "button";
        button.className = action === "delete" ? "danger" : "secondary";
        button.textContent = text; button.dataset.examAction = action; button.dataset.examId = exam.id; actions.append(button);
      }
      row.append(label, actions); list.append(row);
    });
    message.textContent = manualExamList.length ? "" : "এখনো কোনো পরীক্ষা সংরক্ষিত নেই।";
  } catch { message.textContent = "সংরক্ষিত পরীক্ষার তালিকা লোড হয়নি।"; }
}

function loadManualForm(form, id = "") {
  const cloned = structuredClone(form || {});
  state = {
    ...defaultState(),
    ...cloned,
    institution: { ...defaultState().institution, ...(cloned.institution || {}) },
    subjects: Array.isArray(cloned.subjects) ? cloned.subjects : [],
    combinedPassMarks: { bangla: "", english: "", ...(cloned.combinedPassMarks || {}) },
    students: Array.isArray(cloned.students) && cloned.students.length
      ? cloned.students.map((student) => ({ ...student, marks: student.marks || {} }))
      : [newStudent()]
  };
  migrateStudentDivisions(state);
  activeManualExamId = id;
  try {
    if (id) localStorage.setItem(`${storageKey}-exam-id`, id);
    else localStorage.removeItem(`${storageKey}-exam-id`);
  } catch { /* Storage may be unavailable. */ }
  syncMetadataToForm(); refreshCombinedPassFields(); refreshGradeSubjectOptions(); renderSubjectCards(); renderMatrix();
  saveDraft(); invalidateResults();
}

$("newManualExam").addEventListener("click", () => {
  if (!window.confirm("বর্তমান ইনপুট সরিয়ে নতুন পরীক্ষা শুরু করবেন?")) return;
  loadManualForm(defaultState());
  $("savedExamMessage").textContent = "নতুন পরীক্ষার ফর্ম প্রস্তুত।";
});
$("savedExamList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-exam-action]");
  if (!button) return;
  const exam = manualExamList.find((item) => item.id === button.dataset.examId);
  if (!exam) return;
  if (button.dataset.examAction === "edit") {
    loadManualForm(exam.form, exam.id);
    $("savedExamMessage").textContent = "পরীক্ষাটি এডিটের জন্য খোলা হয়েছে। পরিবর্তনের পর ফলাফল তৈরি করুন চাপুন।";
    return;
  }
  if (!window.confirm("এই সংরক্ষিত পরীক্ষাটি মুছে ফেলবেন?")) return;
  button.disabled = true;
  try {
    await manualExamStorage.deleteManualExam(exam.id);
    if (activeManualExamId === exam.id) loadManualForm(defaultState());
    await refreshManualExams();
  } catch { $("savedExamMessage").textContent = "পরীক্ষাটি মুছে ফেলা যায়নি।"; button.disabled = false; }
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}
function setStatus(text, kind = "") {
  statusNode.textContent = text;
  statusNode.className = `builder-status${kind ? ` ${kind}` : ""}`;
  statusNode.hidden = !text;
}
function saveDraft() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    $("autosaveStatus").textContent = "অটো-সেভ হয়েছে";
  } catch {
    $("autosaveStatus").textContent = "এই ব্রাউজারে সেভ করা যাচ্ছে না";
  }
}
function invalidateResults() {
  if (!generatedRecords.length) return;
  allResultsButton.disabled = true;
  meritButton.disabled = true;
  setStatus("তথ্য বদলেছে। PDF নেওয়ার আগে আবার ‘ফলাফল তৈরি করুন’ চাপুন।");
}

function syncMetadataToForm() {
  $("institutionPreset").value = state.institutionId || "";
  $("institutionName").value = state.institution.name || "";
  $("institutionAddress").value = state.institution.address || "";
  $("institutionEiin").value = state.institution.eiin || "";
  $("institutionLogo").value = state.institution.logoUrl || "";
  syncLogoPreview();
  $("examName").value = state.exam || "";
  $("examYear").value = state.year || "";
  $("className").value = state.className || "";
  $("classTeacherName").value = state.classTeacherName || "";
  $("showHighestMarks").checked = state.showHighestMarks === true;
}

function syncLogoPreview() {
  const preview = $("institutionLogoPreview");
  const source = $("institutionLogo").value.trim();
  preview.src = source;
  preview.hidden = !source;
}



const middleGradeSubjects = [
  "বাংলা ১ম",
  "বাংলা ২য়",
  "ইংরেজি ১ম",
  "ইংরেজি ২য়",
  "গণিত",
  "সাধারণ বিজ্ঞান",
  "ধর্ম",
  "ইতিহাস",
  "ভূগোল",
  "পৌরনীতি",
  "কৃষি",
  "আইসিটি"
];
function refreshGradeSubjectOptions() {
  const eligible = ['ষষ্ঠ','সপ্তম','অষ্টম'].includes($('className').value);
  $('addMiddleGradeSubjects').hidden = !eligible;
  $('gradeSubjectOptions').replaceChildren(...(eligible ? middleGradeSubjects : []).map((name) => {
    const option=document.createElement('option'); option.value=name; return option;
  }));
}
function addMiddleGradeSubjectSet() {
  if (!['ষষ্ঠ','সপ্তম','অষ্টম'].includes($('className').value)) return;
  const existing = new Set(state.subjects.map((subject) => subject.name.trim().toLocaleLowerCase()));
  middleGradeSubjects.filter((name) => !existing.has(name.toLocaleLowerCase())).forEach((name) => {
    const subject=newSubject(); subject.name=name; state.subjects.push(subject);
  });
  renderSubjectCards(); renderMatrix(); refreshCombinedPassFields(); saveDraft(); invalidateResults();
}

function combinedPassPaper(subjectName) {
  const name = String(subjectName || '').toLocaleLowerCase().replace(/[০-৯]/g, (digit) => '0123456789'['০১২৩৪৫৬৭৮৯'.indexOf(digit)]);
  if (/(?:১ম|প্রথম|1\s*(?:ম|st)|paper\s*1|part\s*1)/i.test(name)) return 1;
  if (/(?:২য়|২য়|দ্বিতীয়|দ্বিতীয়|2\s*(?:য়|য়|nd)|paper\s*2|part\s*2)/i.test(name)) return 2;
  return 0;
}
function combinedPassGroup(className, subjectName) {
  if (!['ষষ্ঠ', 'সপ্তম', 'অষ্টম'].includes(String(className || '').trim()) || !combinedPassPaper(subjectName)) return '';
  const name = String(subjectName || '').toLocaleLowerCase();
  if (/বাংলা/.test(name)) return 'bangla';
  if (/ইংরেজি|english/.test(name)) return 'english';
  return '';
}
function combinedGroupLabel(group) {
  return group === 'bangla' ? 'বাংলা ১ম ও ২য় পত্র' : 'ইংরেজি ১ম ও ২য় পত্র';
}
function combinedGroupSubjects(subjects, group) {
  return subjects.filter((subject) => combinedPassGroup($('className')?.value || state.className, subject.name) === group);
}
function isCombinedPassSubject(subject) {
  return Boolean(combinedPassGroup($('className')?.value || state.className, subject?.name));
}
function refreshCombinedPassFields() {
  const host = $('combinedPassFields');
  const eligible = ['ষষ্ঠ', 'সপ্তম', 'অষ্টম'].includes($('className').value);
  host.hidden = !eligible;
  if (!eligible) return;
  $('combinedBanglaPass').value = state.combinedPassMarks?.bangla ?? '';
  $('combinedEnglishPass').value = state.combinedPassMarks?.english ?? '';
  for (const [group, id] of [['bangla', 'combinedBanglaPass'], ['english', 'combinedEnglishPass']]) {
    const present = combinedGroupSubjects(state.subjects, group).length > 0;
    $(id).disabled = !present;
    $(id).closest('.field').classList.toggle('combined-pass-unavailable', !present);
  }
}
function studentPassesSubject(student, subject, subjects = state.subjects) {
  if (!subjectApplies(subject, student)) return false;
  const group = combinedPassGroup($('className')?.value || state.className, subject.name);
  if (group) {
    const threshold = Number(state.combinedPassMarks?.[group]);
    const pair = subjects.filter((item) => subjectApplies(item, student) && combinedPassGroup($('className')?.value || state.className, item.name) === group);
    const score = pair.reduce((total, item) => total + enabledComponents(item).reduce((sum, component) => sum + Number(student.marks?.[item.id + ':' + component.key] || 0), 0), 0);
    return pair.length === 2 && Number.isFinite(threshold) && threshold > 0 && score >= threshold;
  }
  const components = enabledComponents(subject);
  return components.length > 0 && components.every((component) => {
    const raw = student.marks?.[subject.id + ':' + component.key];
    return raw !== '' && raw != null && Number(raw) >= Number(component.passMarks || 0);
  });
}

function studentPassedSubjectCount(student, className = $('className')?.value || state.className) {
  const seen = new Set();
  return state.subjects.reduce((count, subject) => {
    if (!subjectApplies(subject, student)) return count;
    const group = combinedPassGroup(className, subject.name);
    if (group) {
      if (seen.has(group)) return count;
      seen.add(group);
    }
    return count + (studentPassesSubject(student, subject, state.subjects) ? 1 : 0);
  }, 0);
}

function renderSubjectCards() {
  subjectCards.replaceChildren();
  if (!state.subjects.length) {
    const note = document.createElement("p");
    note.className = "matrix-empty";
    note.textContent = "প্রথমে বিষয় যোগ করুন, তারপর পূর্ণমান ও পাশ নম্বর ঠিক করুন।";
    subjectCards.append(note);
    return;
  }
  state.subjects.forEach((subject, subjectIndex) => {
    const card = document.createElement("article");
    card.className = "subject-card";
    card.dataset.subjectIndex = String(subjectIndex);
    const head = document.createElement("div");
    head.className = "subject-head";
    const name = document.createElement("div");
    name.className = "field subject-name";
    name.innerHTML = `<label>বিষয়ের নাম</label><input data-field="name" aria-label="বিষয়ের নাম" placeholder="যেমন: বাংলা ১ম" list="gradeSubjectOptions" value="${escapeHtml(subject.name)}">`;
    const code = document.createElement("div");
    code.className = "field";
    code.innerHTML = `<label>বিষয় কোড</label><input data-field="code" aria-label="বিষয় কোড" placeholder="ঐচ্ছিক" value="${escapeHtml(subject.code)}">`;
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "danger"; remove.dataset.action = "remove-subject"; remove.textContent = "×"; remove.title = "বিষয় বাদ দিন"; remove.setAttribute("aria-label", "বিষয় বাদ দিন");
    head.append(name, code, remove);
    const components = document.createElement("div");
    components.className = "component-settings";
    subject.components = componentTypes.map((defaultComponent) => ({
      ...defaultComponent,
      ...(subject.components || []).find((item) => item.key === defaultComponent.key)
    }));
    subject.components.forEach((component) => {
      const setting = document.createElement("div");
      setting.className = `component-setting${component.enabled ? "" : " disabled"}`;
      const grouped = isCombinedPassSubject(subject);
      setting.innerHTML = `
        <label class="component-enable"><input type="checkbox" data-action="toggle-component" data-component-key="${component.key}" ${component.enabled ? "checked" : ""}>${component.name}</label>
        <label>পূর্ণমান<input type="number" min="1" step="any" inputmode="decimal" data-component-key="${component.key}" data-field="fullMarks" value="${escapeHtml(component.fullMarks)}" ${component.enabled ? "" : "disabled"}></label>
        ${grouped ? `<label class="grouped-pass-hint">সম্মিলিত পাশ নম্বর উপরের ঘরে দিন</label>` : `<label>পাশ নম্বর<input type="number" min="0" step="any" inputmode="decimal" data-component-key="${component.key}" data-field="passMarks" value="${escapeHtml(component.passMarks)}" ${component.enabled ? "" : "disabled"}></label>`}`;
      components.append(setting);
    });
    const scope = document.createElement("details");
    scope.className = "subject-scope";
    const selected = subject.divisions || [];
    scope.innerHTML = `<summary>${selected.length ? `বিভাগ / ট্রেড · ${escapeHtml(selected.join(", "))}` : "সবার জন্য"}</summary>
      <div class="subject-scope-options"><label><input type="checkbox" data-scope-all ${selected.length ? "" : "checked"}> সবার জন্য</label>
      ${divisionOptions().map((name) => `<label><input type="checkbox" data-scope-division value="${escapeHtml(name)}" ${selected.includes(name) ? "checked" : ""}> ${escapeHtml(name)}</label>`).join("")}</div>`;
    card.append(head, components, scope);
    subjectCards.append(card);
  });
}

function enabledComponents(subject) {
  return componentTypes.flatMap(({ key }) => (subject.components || []).filter((component) => component.enabled && component.key === key));
}

function renderMatrix() {
  if (!state.subjects.length) {
    matrixHost.className = "matrix-empty";
    matrixHost.textContent = "বিষয় যোগ করলে নম্বরের ছক তৈরি হবে।";
    $("studentCount").textContent = `${state.students.length}টি সারি প্রস্তুত`;
    return;
  }
  matrixHost.className = "table-wrap";
  const table = document.createElement("table");
  table.className = "marks-table";
  const head = table.createTHead();
  const subjectRow = head.insertRow();
  const rollHead = document.createElement("th"); rollHead.textContent = "রোল"; subjectRow.append(rollHead);
  const nameHead = document.createElement("th"); nameHead.textContent = "নাম"; subjectRow.append(nameHead);
  const divisionHead = document.createElement("th"); divisionHead.textContent = "বিভাগ / ট্রেড"; subjectRow.append(divisionHead);
  state.subjects.forEach((subject, subjectIndex) => {
    const components = enabledComponents(subject);
    if (!components.length) {
      const th = document.createElement("th");
      th.className = "subject-mark-head";
      th.dataset.subjectTitle = String(subjectIndex);
      th.textContent = "—";
      subjectRow.append(th);
    }
    components.forEach((component) => {
      const th = document.createElement("th");
      th.className = "subject-mark-head";
      th.dataset.subjectTitle = String(subjectIndex);
      const subjectName = subject.name || `বিষয় ${subjectIndex + 1}`;
      th.innerHTML = `<span>${escapeHtml(subjectName)}</span>${components.length > 1 ? `<small>${escapeHtml(component.name)}</small>` : ""}`;
      subjectRow.append(th);
    });
  });
  const totalHead = document.createElement("th"); totalHead.className = "computed-head"; totalHead.textContent = "মোট"; subjectRow.append(totalHead);
  const passedHead = document.createElement("th"); passedHead.className = "computed-head"; passedHead.textContent = "কৃতকার্য"; subjectRow.append(passedHead);
  const meritHead = document.createElement("th"); meritHead.className = "computed-head"; meritHead.textContent = "মেধাক্রম"; subjectRow.append(meritHead);
  const actionHead = document.createElement("th"); actionHead.className = "action-head"; actionHead.textContent = ""; subjectRow.append(actionHead);
  const body = table.createTBody();
  state.students.forEach((student, studentIndex) => {
    const row = body.insertRow();
    row.dataset.studentIndex = String(studentIndex);
    const rollCell = row.insertCell();
    rollCell.innerHTML = `<input class="roll-input" data-field="roll" aria-label="শিক্ষার্থীর রোল" value="${escapeHtml(student.roll)}">`;
    const nameCell = row.insertCell();
    nameCell.innerHTML = `<input class="student-name" data-field="name" aria-label="শিক্ষার্থীর নাম" placeholder="শিক্ষার্থীর নাম" value="${escapeHtml(student.name)}">`;
    const divisionCell = row.insertCell();
    divisionCell.innerHTML = `<select class="student-division" data-field="divisionTrade" aria-label="শিক্ষার্থীর বিভাগ বা ট্রেড"><option value="">বিভাগ / ট্রেড নির্বাচন</option>${divisionOptions().map((name) => `<option value="${escapeHtml(name)}" ${student.divisionTrade === name ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select>`;
    state.subjects.forEach((subject, subjectIndex) => {
      const components = enabledComponents(subject);
      if (!components.length) {
        const cell = row.insertCell();
        cell.className = "computed mark-entry-cell";
        cell.dataset.subjectIndex = String(subjectIndex);
        cell.textContent = "—";
      }
      components.forEach((component) => {
        const cell = row.insertCell();
        cell.className = "mark-entry-cell";
        cell.dataset.subjectIndex = String(subjectIndex);
        const markKey = `${subject.id}:${component.key}`;
        const mark = student.marks?.[markKey] ?? "";
        const applicable = subjectApplies(subject, student);
        if (!applicable) cell.classList.add("not-applicable");
        cell.innerHTML = `<input type="number" min="0" ${applicable ? "" : "disabled placeholder='—'"} ${component.fullMarks ? `max="${escapeHtml(component.fullMarks)}"` : ""} step="any" inputmode="decimal" data-subject-index="${subjectIndex}" data-component-key="${component.key}" aria-label="${escapeHtml(subject.name)} ${component.name} নম্বর" value="${applicable ? escapeHtml(mark) : ""}">`;
      });
    });
    const total = row.insertCell(); total.className = "computed total-cell"; total.textContent = "—";
    const passed = row.insertCell(); passed.className = "computed passed-cell"; passed.textContent = "—";
    const merit = row.insertCell(); merit.className = "computed merit-cell"; merit.textContent = "—";
    const action = row.insertCell();
    const remove = document.createElement("button"); remove.type = "button"; remove.className = "danger"; remove.dataset.action = "remove-student"; remove.textContent = "×"; remove.title = "শিক্ষার্থী বাদ দিন";
    action.append(remove);
  });
  matrixHost.replaceChildren(table);
  $("studentCount").textContent = `${state.students.length}টি শিক্ষার্থী সারি · নাম ও নম্বর এই ব্রাউজারে অটো-সেভ হবে`;
  refreshComputedCells();
}

function studentSubjectScore(student, subject) {
  if (!subjectApplies(subject, student)) return 0;
  return enabledComponents(subject).reduce((sum, component) => {
    const value = Number(student.marks?.[`${subject.id}:${component.key}`] || 0);
    return sum + value;
  }, 0);
}
function isSubjectPassed(student, subject) {
  const components = enabledComponents(subject);
  return studentPassesSubject(student, subject);
}
function studentTotal(student) {
  return state.subjects.reduce((sum, subject) => sum + studentSubjectScore(student, subject), 0);
}
function refreshComputedCells() {
  const namedStudents = state.students.filter((student) => student.name.trim());
  const rankingRecords = namedStudents.map((student) => ({ student, totalMarks: studentTotal(student), fullMarks: state.subjects.filter((subject) => subjectApplies(subject, student)).reduce((sum, subject) => sum + enabledComponents(subject).reduce((part, component) => part + Number(component.fullMarks || 0), 0), 0), passedSubjectCount: studentPassedSubjectCount(student), subjects: state.subjects.filter((subject) => subjectApplies(subject, student)).map((subject) => ({ passGroup: combinedPassGroup($('className').value, subject.name) })) }));
  [...matrixHost.querySelectorAll("tbody tr")].forEach((row) => {
    const student = state.students[Number(row.dataset.studentIndex)];
    if (!student) return;
    row.querySelector(".total-cell").textContent = state.subjects.length ? new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(studentTotal(student)) : "—";
    const passedCount = studentPassedSubjectCount(student);
    row.querySelector(".passed-cell").textContent = new Intl.NumberFormat("bn-BD").format(passedCount);
    const record = rankingRecords.find((item) => item.student.id === student.id);
    row.querySelector(".merit-cell").textContent = !record ? "—" : new Intl.NumberFormat("bn-BD").format(meritRank(record, rankingRecords));
  });
}

function printOneCard(card) {
  document.querySelectorAll(".public-result-card.print-target").forEach((item) => item.classList.remove("print-target"));
  card.classList.add("print-target");
  document.body.classList.add("print-builder-single", "print-builder-one");
  window.print();
}
function renderOutputs(records) {
  const positions = new Map(records.map((record) => [record, meritRank(record, records)]));
  const highestMarks = getHighestComponentMarks(records);
  const highestTotalMarks = Math.max(0, ...records.map((record) => Number(record.totalMarks) || 0));
  individualHost.replaceChildren();
  records.forEach((record) => {
    const card = renderResult(record, positions.get(record), { onPrint: printOneCard, highestMarks, highestTotalMarks });
    card.classList.add("output-card");
    const printButton = card.querySelector(".result-print-button");
    if (printButton) printButton.textContent = `${record.studentName} · PDF ডাউনলোড`;
    individualHost.append(card);
  });
  renderMeritList(records, meritHost, { onPrint: () => { document.body.classList.add("print-builder-merit"); window.print(); } });
  const meritPrint = meritHost.querySelector(".merit-print-button");
  if (meritPrint) meritPrint.textContent = "মেধাতালিকা PDF ডাউনলোড";
  generatedRecords = records;
  allResultsButton.disabled = false;
  meritButton.disabled = false;
}

function buildRecords() {
  const institution = {
    name: $("institutionName").value.trim(),
    address: $("institutionAddress").value.trim(),
    eiin: $("institutionEiin").value.trim(),
    logoUrl: $("institutionLogo").value.trim()
  };
  const exam = $("examName").value.trim();
  const year = Number($("examYear").value);
  const className = $("className").value.trim();
  const tradeOptions = new Set(divisionOptions().slice(3));
  if (!institution.name || !exam || !Number.isInteger(year) || year < 2000 || !className) throw new Error("প্রতিষ্ঠানের নাম, পরীক্ষার নাম, সাল ও শ্রেণি পূরণ করুন।");
  if (!state.subjects.length) throw new Error("অন্তত একটি বিষয় যোগ করুন।");
  if (!state.students.some((student) => student.name.trim())) throw new Error("অন্তত একজন শিক্ষার্থীর নাম লিখুন।");
  state.subjects.forEach((subject) => {
    if (!subject.name.trim()) throw new Error("সব বিষয়ের নাম লিখুন।");
    const components = enabledComponents(subject);
    if (!components.length) throw new Error(`${subject.name}: অন্তত একটি নম্বরের অংশ নির্বাচন করুন।`);
    components.forEach((component) => {
      const full = Number(component.fullMarks);
      const pass = Number(component.passMarks);
      if (!Number.isFinite(full) || full <= 0) throw new Error(`${subject.name} · ${component.name}: সঠিক পূর্ণমান দিন।`);
      if (!isCombinedPassSubject(subject) && (component.passMarks === "" || !Number.isFinite(pass) || pass < 0 || pass > full)) {
        throw new Error(`${subject.name} · ${component.name}: সঠিক পাশ নম্বর দিন।`);
      }
    });
  });
  for (const group of ['bangla', 'english']) {
    const paired = state.subjects.filter((subject) => combinedPassGroup(className, subject.name) === group);
    const pairNumbers = new Set(paired.map((subject) => combinedPassPaper(subject.name)));
    if (paired.length && (paired.length !== 2 || pairNumbers.size !== 2 || pairNumbers.has(0))) throw new Error(combinedGroupLabel(group) + ' — ১ম ও ২য় পত্র দুটি বিষয়ই যোগ করুন।');
    if (paired.length === 2) {
      const threshold = Number(state.combinedPassMarks?.[group]);
      const available = paired.reduce((sum, subject) => sum + enabledComponents(subject).reduce((part, component) => part + Number(component.fullMarks || 0), 0), 0);
      if (!Number.isFinite(threshold) || threshold <= 0 || threshold > available) throw new Error(combinedGroupLabel(group) + ' — সঠিক সম্মিলিত পাশ নম্বর দিন।');
    }
  }
  const namedStudents = state.students.filter((student) => student.name.trim());
  const records = namedStudents.map((student) => {
    if (!student.roll.trim()) throw new Error(`${student.name}: রোল নম্বর লিখুন।`);
    const studentDivisionTrade = studentDivision(student);
    const studentIsTrade = tradeOptions.has(studentDivisionTrade);
    if (['নবম', 'দশম', 'একাদশ'].includes(className) && !studentDivisionTrade) throw new Error(`${student.roll} রোল · ${student.name}: বিভাগ / ট্রেড দিন।`);
    const subjects = state.subjects.filter((subject) => subjectApplies(subject, student)).map((subject) => {
      const components = enabledComponents(subject).map((component) => {
        const raw = student.marks?.[`${subject.id}:${component.key}`];
        const marks = Number(raw);
        if (raw == null || raw === "" || !Number.isFinite(marks) || marks < 0 || marks > Number(component.fullMarks)) {
          throw new Error(`${student.roll} রোল · ${subject.name} · ${component.name}: ০ থেকে পূর্ণমানের মধ্যে নম্বর দিন।`);
        }
        return { key: component.key, name: component.name, fullMarks: Number(component.fullMarks), passMarks: isCombinedPassSubject(subject) ? null : Number(component.passMarks), marks };
      });
      const fullMarks = components.reduce((sum, component) => sum + component.fullMarks, 0);
      const marks = components.reduce((sum, component) => sum + component.marks, 0);
      const passGroup = combinedPassGroup(className, subject.name);
      const pairedSubjects = passGroup ? state.subjects.filter((item) => subjectApplies(item, student) && combinedPassGroup(className, item.name) === passGroup) : [];
      const groupScore = passGroup ? pairedSubjects.reduce((sum, item) => sum + enabledComponents(item).reduce((part, component) => part + Number(student.marks?.[item.id + ":" + component.key] || 0), 0), 0) : 0;
      const groupPassed = passGroup ? groupScore >= Number(state.combinedPassMarks?.[passGroup]) : null;
      const groupPassDisplayKey = passGroup ? components[0]?.key : "";
      return { name: subject.name.trim(), code: subject.code.trim(), components, fullMarks, marks, absent: false, passGroup, combinedPassMark: passGroup ? Number(state.combinedPassMarks[passGroup]) : null, groupPassed, groupPassDisplayKey };
    });
    const totalMarks = subjects.reduce((sum, subject) => sum + subject.marks, 0);
    const fullMarks = subjects.reduce((sum, subject) => sum + subject.fullMarks, 0);
    const passedSubjectCount = studentPassedSubjectCount(student, className);
    return {
      institution, exam, year, className, classTeacherName: $("classTeacherName").value.trim(), showHighestMarks: $("showHighestMarks").checked, divisionTrade: studentDivisionTrade, branch: studentIsTrade ? "" : studentDivisionTrade, trade: studentIsTrade ? studentDivisionTrade : "",
      studentName: student.name.trim(), roll: student.roll.trim(), studentCode: "", boardRoll: "", subjects,
      totalMarks, fullMarks, percentage: fullMarks ? Math.round(totalMarks / fullMarks * 10000) / 100 : 0,
      passedSubjectCount,
      displayFields: { studentId: false, boardRoll: false, classRoll: true, branch: false, className: true, trade: false, divisionTrade: true, meritRank: true, failSubjectCount: true, passedSubjectCount: true, absentSubjectCount: false },
      meritDisplayFields: { rank: true, name: true, studentId: false, boardRoll: false, classRoll: true, trade: true, marks: true, percentage: true, failSubjectCount: true, passedSubjectCount: true, absentSubjectCount: false }
    };
  });
  return records;
}

syncMetadataToForm();
refreshCombinedPassFields();
refreshGradeSubjectOptions();
renderSubjectCards();
renderMatrix();
saveDraft();

document.querySelectorAll("#institutionName,#institutionAddress,#institutionEiin,#institutionLogo").forEach((input) => {
  input.addEventListener("input", () => {
    state.institutionId = "custom";
    $("institutionPreset").value = "custom";
    state.institution.name = $("institutionName").value;
    state.institution.address = $("institutionAddress").value;
    state.institution.eiin = $("institutionEiin").value;
    state.institution.logoUrl = $("institutionLogo").value;
    syncLogoPreview();
    saveDraft(); invalidateResults();
  });
});

function syncAcademicFields() {
  state.exam = $("examName").value;
  state.year = $("examYear").value;
  state.className = $("className").value;
  state.classTeacherName = $("classTeacherName").value.trim();
  state.showHighestMarks = $("showHighestMarks").checked;
  saveDraft(); invalidateResults();
}
$("examName").addEventListener("change", syncAcademicFields);
$("className").addEventListener("change", () => {
  refreshCombinedPassFields();
  refreshGradeSubjectOptions();
  renderSubjectCards(); renderMatrix();
  syncAcademicFields();
});
$("classTeacherName").addEventListener("input", syncAcademicFields);
$("showHighestMarks").addEventListener("change", syncAcademicFields);
$("examYear").addEventListener("change", syncAcademicFields);

$("institutionPreset").addEventListener("change", () => {
  state.institutionId = $("institutionPreset").value;
  if (institutionPresets[state.institutionId]) {
    state.institution = { ...institutionPresets[state.institutionId] };
    syncMetadataToForm();
  }
  saveDraft(); invalidateResults();
});

for (const [group, id] of [['bangla', 'combinedBanglaPass'], ['english', 'combinedEnglishPass']]) {
  $(id).addEventListener('input', (event) => {
    state.combinedPassMarks[group] = event.target.value;
    saveDraft(); invalidateResults();
  });
}
subjectCards.addEventListener("input", (event) => {
  const card = event.target.closest(".subject-card");
  if (!card) return;
  const subject = state.subjects[Number(card.dataset.subjectIndex)];
  const field = event.target.dataset.field;
  if (!subject || !field) return;
  if (field === "name" || field === "code") subject[field] = event.target.value;
  else {
    const component = subject.components.find((item) => item.key === event.target.dataset.componentKey);
    if (component) component[field] = event.target.value;
  }
  if (field === "name") {
    refreshGradeSubjectOptions();
    matrixHost.querySelectorAll(`[data-subject-title="${card.dataset.subjectIndex}"]`).forEach((matrixTitle) => {
      const label = matrixTitle.querySelector("span");
      if (label) label.textContent = subject.name || `বিষয় ${Number(card.dataset.subjectIndex) + 1}`;
      else matrixTitle.textContent = subject.name || `বিষয় ${Number(card.dataset.subjectIndex) + 1}`;
    });
  }
  saveDraft(); invalidateResults();
});
subjectCards.addEventListener("change", (event) => {
  if (event.target.dataset.field === "name") { renderSubjectCards(); refreshCombinedPassFields(); renderMatrix(); }
  const card = event.target.closest(".subject-card");
  if (!card) return;
  if (event.target.matches("[data-scope-all], [data-scope-division]")) {
    const subject = state.subjects[Number(card.dataset.subjectIndex)];
    const scope = card.querySelector(".subject-scope");
    const all = scope.querySelector("[data-scope-all]");
    const choices = [...scope.querySelectorAll("[data-scope-division]")];
    if (event.target === all && all.checked) choices.forEach((choice) => { choice.checked = false; });
    subject.divisions = choices.filter((choice) => choice.checked).map((choice) => choice.value);
    all.checked = !subject.divisions.length;
    scope.querySelector("summary").textContent = subject.divisions.length ? `বিভাগ / ট্রেড · ${subject.divisions.join(", ")}` : "সবার জন্য";
    renderMatrix(); saveDraft(); invalidateResults();
    return;
  }
  if (event.target.dataset.action === "toggle-component") {
    const subject = state.subjects[Number(card.dataset.subjectIndex)];
    const component = subject?.components.find((item) => item.key === event.target.dataset.componentKey);
    if (!component) return;
    component.enabled = event.target.checked;
    const setting = event.target.closest(".component-setting");
    setting.classList.toggle("disabled", !component.enabled);
    setting.querySelectorAll("input[data-field]").forEach((input) => {
      input.disabled = !component.enabled;
    });
    renderMatrix(); saveDraft(); invalidateResults();
  }
});
subjectCards.addEventListener("click", (event) => {
  if (event.target.dataset.action !== "remove-subject") return;
  const index = Number(event.target.closest(".subject-card").dataset.subjectIndex);
  state.subjects.splice(index, 1);
  renderSubjectCards(); renderMatrix(); saveDraft(); invalidateResults();
});

matrixHost.addEventListener("input", (event) => {
  const row = event.target.closest("tr[data-student-index]");
  if (!row) return;
  const student = state.students[Number(row.dataset.studentIndex)];
  if (event.target.dataset.field === "roll" || event.target.dataset.field === "name") {
    student[event.target.dataset.field] = event.target.value;
  } else if (event.target.dataset.subjectIndex != null) {
    const subject = state.subjects[Number(event.target.dataset.subjectIndex)];
    const key = `${subject.id}:${event.target.dataset.componentKey}`;
    student.marks[key] = event.target.value;
  }
  refreshComputedCells(); saveDraft(); invalidateResults();
});
matrixHost.addEventListener("change", (event) => {
  if (event.target.dataset.field !== "divisionTrade") return;
  const row = event.target.closest("tr[data-student-index]");
  if (!row) return;
  state.students[Number(row.dataset.studentIndex)].divisionTrade = event.target.value;
  renderMatrix(); saveDraft(); invalidateResults();
});
matrixHost.addEventListener("click", (event) => {
  if (event.target.dataset.action !== "remove-student") return;
  const index = Number(event.target.closest("tr[data-student-index]").dataset.studentIndex);
  if (state.students.length <= 1) { setStatus("অন্তত একটি শিক্ষার্থী সারি রাখতে হবে।", "error"); return; }
  state.students.splice(index, 1); renderMatrix(); saveDraft(); invalidateResults();
});

$("addMiddleGradeSubjects").addEventListener("click", addMiddleGradeSubjectSet);
$("addSubject").addEventListener("click", () => {
  state.subjects.push(newSubject()); renderSubjectCards(); renderMatrix(); saveDraft(); invalidateResults();
  subjectCards.lastElementChild?.querySelector('[data-field="name"]')?.focus();
});
$("addStudent").addEventListener("click", () => {
  state.students.push(newStudent()); renderMatrix(); saveDraft(); invalidateResults();
  matrixHost.querySelector("tbody tr:last-child input[data-field='roll']")?.focus();
});
$("createResults").addEventListener("click", async () => {
  const button = $("createResults");
  button.disabled = true;
  try {
    state.institution = { name: $("institutionName").value, address: $("institutionAddress").value, eiin: $("institutionEiin").value, logoUrl: $("institutionLogo").value };
    state.exam = $("examName").value; state.year = $("examYear").value; state.className = $("className").value;
    syncAcademicFields();
    saveDraft();
    const records = buildRecords();
    const session = await manualStorageReady;
    if (!session) throw new Error("ডাটাবেসে সংযোগ হয়নি। আবার চেষ্টা করুন।");
    const form = JSON.parse(JSON.stringify(state));
    const cleanRecords = JSON.parse(JSON.stringify(records));
    activeManualExamId = await session.storage.saveManualExam(activeManualExamId, form, cleanRecords);
    try { localStorage.setItem(`${storageKey}-exam-id`, activeManualExamId); } catch { /* Storage may be unavailable. */ }
    renderOutputs(records);
    await refreshManualExams();
    setStatus(`${new Intl.NumberFormat("bn-BD").format(records.length)} জনের ফলাফল তৈরি ও পরীক্ষাটি ডাটাবেসে সংরক্ষণ হয়েছে।`, "success");
  } catch (error) {
    setStatus(error.code ? "ডাটাবেসে সংরক্ষণ হয়নি। এডমিন লগইন ও সংযোগ পরীক্ষা করুন।" : error.message || "ফলাফল তৈরি করা যায়নি।", "error");
  } finally { button.disabled = false; }
});
allResultsButton.addEventListener("click", () => { document.body.classList.add("print-builder-single"); window.print(); });
meritButton.addEventListener("click", () => { document.body.classList.add("print-builder-merit"); window.print(); });
window.addEventListener("afterprint", () => {
  document.body.classList.remove("print-builder-single", "print-builder-one", "print-builder-merit");
  document.querySelectorAll(".public-result-card.print-target").forEach((card) => card.classList.remove("print-target"));
});
