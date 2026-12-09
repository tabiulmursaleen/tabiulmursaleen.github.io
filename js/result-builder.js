import { renderResult, renderMeritList } from "./result-renderer.js";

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
  { key: "objective", name: "নৈর্ব্যক্তিক", enabled: true },
  { key: "composition", name: "রচনা", enabled: true },
  { key: "practical", name: "ব্যবহারিক", enabled: false }
];
const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const newSubject = () => ({
  id: makeId(), name: "", code: "",
  components: componentTypes.map((component) => ({ ...component, fullMarks: "", passMarks: "" }))
});
const newStudent = () => ({ id: makeId(), roll: "", name: "", marks: {} });
const defaultState = () => ({
  institution: { name: "", address: "", eiin: "", logoUrl: "" },
  exam: "", year: String(new Date().getFullYear()), className: "", branch: "", trade: "", divisionTrade: "",
  subjects: [], students: [newStudent()]
});

let state = defaultState();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (saved && typeof saved === "object") state = {
    ...defaultState(), ...saved,
    institution: { ...defaultState().institution, ...(saved.institution || {}) },
    subjects: Array.isArray(saved.subjects) ? saved.subjects : [],
    students: Array.isArray(saved.students) && saved.students.length
      ? saved.students.map((student) => ({ ...student, marks: student.marks || {} }))
      : [newStudent()]
  };
} catch { /* Browser storage may be disabled. */ }
state.divisionTrade = state.divisionTrade || state.trade || state.branch || "";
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

function updateDivisionTradeField() {
  const visible = ["নবম", "দশম", "একাদশ"].includes($("className").value);
  $("divisionTradeField").hidden = !visible;
  $("divisionTrade").disabled = !visible;
  if (!visible) {
    $("divisionTrade").value = "";
    state.divisionTrade = "";
    state.branch = "";
    state.trade = "";
  }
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
  $("divisionTrade").value = state.divisionTrade || "";
  updateDivisionTradeField();
}

function syncLogoPreview() {
  const preview = $("institutionLogoPreview");
  const source = $("institutionLogo").value.trim();
  preview.src = source;
  preview.hidden = !source;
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
    name.innerHTML = `<label>বিষয়ের নাম</label><input data-field="name" aria-label="বিষয়ের নাম" placeholder="যেমন: বাংলা–১" value="${escapeHtml(subject.name)}">`;
    const code = document.createElement("div");
    code.className = "field";
    code.innerHTML = `<label>বিষয় কোড</label><input data-field="code" aria-label="বিষয় কোড" placeholder="ঐচ্ছিক" value="${escapeHtml(subject.code)}">`;
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "danger"; remove.dataset.action = "remove-subject"; remove.textContent = "বিষয় বাদ দিন";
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
      setting.innerHTML = `
        <label class="component-enable"><input type="checkbox" data-action="toggle-component" data-component-key="${component.key}" ${component.enabled ? "checked" : ""}>${component.name}</label>
        <label>পূর্ণমান<input type="number" min="1" step="any" inputmode="decimal" data-component-key="${component.key}" data-field="fullMarks" value="${escapeHtml(component.fullMarks)}" ${component.enabled ? "" : "disabled"}></label>
        <label>পাশ নম্বর<input type="number" min="0" step="any" inputmode="decimal" data-component-key="${component.key}" data-field="passMarks" value="${escapeHtml(component.passMarks)}" ${component.enabled ? "" : "disabled"}></label>`;
      components.append(setting);
    });
    card.append(head, components);
    subjectCards.append(card);
  });
}

function enabledComponents(subject) {
  return (subject.components || []).filter((component) => component.enabled);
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
        cell.innerHTML = `<input type="number" min="0" ${component.fullMarks ? `max="${escapeHtml(component.fullMarks)}"` : ""} step="any" inputmode="decimal" data-subject-index="${subjectIndex}" data-component-key="${component.key}" aria-label="${escapeHtml(subject.name)} ${component.name} নম্বর" value="${escapeHtml(mark)}">`;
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
  return enabledComponents(subject).reduce((sum, component) => {
    const value = Number(student.marks?.[`${subject.id}:${component.key}`] || 0);
    return sum + value;
  }, 0);
}
function isSubjectPassed(student, subject) {
  const components = enabledComponents(subject);
  return components.length > 0 && components.every((component) => {
    const raw = student.marks?.[`${subject.id}:${component.key}`];
    return raw !== "" && raw != null && Number(raw) >= Number(component.passMarks || 0);
  });
}
function studentTotal(student) {
  return state.subjects.reduce((sum, subject) => sum + studentSubjectScore(student, subject), 0);
}
function refreshComputedCells() {
  const namedStudents = state.students.filter((student) => student.name.trim());
  const sorted = [...namedStudents].sort((a, b) => studentTotal(b) - studentTotal(a) || a.name.localeCompare(b.name, "bn"));
  [...matrixHost.querySelectorAll("tbody tr")].forEach((row) => {
    const student = state.students[Number(row.dataset.studentIndex)];
    if (!student) return;
    row.querySelector(".total-cell").textContent = state.subjects.length ? new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(studentTotal(student)) : "—";
    const passedCount = state.subjects.filter((subject) => isSubjectPassed(student, subject)).length;
    row.querySelector(".passed-cell").textContent = new Intl.NumberFormat("bn-BD").format(passedCount);
    const index = sorted.findIndex((item) => item.id === student.id);
    row.querySelector(".merit-cell").textContent = index < 0 ? "—" : new Intl.NumberFormat("bn-BD").format(sorted.findIndex((item) => studentTotal(item) === studentTotal(student)) + 1);
  });
}

function printOneCard(card) {
  document.querySelectorAll(".public-result-card.print-target").forEach((item) => item.classList.remove("print-target"));
  card.classList.add("print-target");
  document.body.classList.add("print-builder-single", "print-builder-one");
  window.print();
}
function renderOutputs(records) {
  const ranked = [...records].sort((a, b) => b.totalMarks - a.totalMarks || b.percentage - a.percentage || a.studentName.localeCompare(b.studentName, "bn"));
  const positions = new Map(records.map((record) => [record, ranked.findIndex((item) => item.totalMarks === record.totalMarks) + 1]));
  individualHost.replaceChildren();
  records.forEach((record) => {
    const card = renderResult(record, positions.get(record), { onPrint: printOneCard });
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
  const divisionTrade = $("divisionTrade").value.trim();
  const tradeOptions = new Set(["অ্যাপারেল ম্যানুফ্যাকচারিং বেসিকস", "আইটি সাপোর্ট এন্ড আইওটি বেসিকস", "জেনারেল মেকানিক্স", "জেনারেল ইলেকট্রনিক্স", "বিল্ডিং মেইনটেন্যান্স"]);
  const isTrade = tradeOptions.has(divisionTrade);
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
      if (!Number.isFinite(full) || full <= 0 || component.passMarks === "" || !Number.isFinite(pass) || pass < 0 || pass > full) {
        throw new Error(`${subject.name} · ${component.name}: পূর্ণমান ও সঠিক পাশ নম্বর দিন।`);
      }
    });
  });
  const namedStudents = state.students.filter((student) => student.name.trim());
  const records = namedStudents.map((student) => {
    if (!student.roll.trim()) throw new Error(`${student.name}: রোল নম্বর লিখুন।`);
    const subjects = state.subjects.map((subject) => {
      const components = enabledComponents(subject).map((component) => {
        const raw = student.marks?.[`${subject.id}:${component.key}`];
        const marks = Number(raw);
        if (raw == null || raw === "" || !Number.isFinite(marks) || marks < 0 || marks > Number(component.fullMarks)) {
          throw new Error(`${student.roll} রোল · ${subject.name} · ${component.name}: ০ থেকে পূর্ণমানের মধ্যে নম্বর দিন।`);
        }
        return { key: component.key, name: component.name, fullMarks: Number(component.fullMarks), passMarks: Number(component.passMarks), marks };
      });
      const fullMarks = components.reduce((sum, component) => sum + component.fullMarks, 0);
      const marks = components.reduce((sum, component) => sum + component.marks, 0);
      return { name: subject.name.trim(), code: subject.code.trim(), components, fullMarks, marks, absent: false };
    });
    const totalMarks = subjects.reduce((sum, subject) => sum + subject.marks, 0);
    const fullMarks = subjects.reduce((sum, subject) => sum + subject.fullMarks, 0);
    const passedSubjectCount = subjects.filter((subject) => subject.components.every((component) => component.marks >= component.passMarks)).length;
    return {
      institution, exam, year, className, divisionTrade, branch: isTrade ? "" : divisionTrade, trade: isTrade ? divisionTrade : "",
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
  state.divisionTrade = $("divisionTrade").value;
  const tradeOptions = new Set(["অ্যাপারেল ম্যানুফ্যাকচারিং বেসিকস", "আইটি সাপোর্ট এন্ড আইওটি বেসিকস", "জেনারেল মেকানিক্স", "জেনারেল ইলেকট্রনিক্স", "বিল্ডিং মেইনটেন্যান্স"]);
  state.trade = tradeOptions.has(state.divisionTrade) ? state.divisionTrade : "";
  state.branch = state.divisionTrade && !state.trade ? state.divisionTrade : "";
  saveDraft(); invalidateResults();
}
$("examName").addEventListener("change", syncAcademicFields);
$("className").addEventListener("change", () => {
  updateDivisionTradeField();
  syncAcademicFields();
});
$("divisionTrade").addEventListener("change", syncAcademicFields);
$("examYear").addEventListener("change", syncAcademicFields);

$("institutionPreset").addEventListener("change", () => {
  state.institutionId = $("institutionPreset").value;
  if (institutionPresets[state.institutionId]) {
    state.institution = { ...institutionPresets[state.institutionId] };
    syncMetadataToForm();
  }
  saveDraft(); invalidateResults();
});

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
    matrixHost.querySelectorAll(`[data-subject-title="${card.dataset.subjectIndex}"]`).forEach((matrixTitle) => {
      const label = matrixTitle.querySelector("span");
      if (label) label.textContent = subject.name || `বিষয় ${Number(card.dataset.subjectIndex) + 1}`;
      else matrixTitle.textContent = subject.name || `বিষয় ${Number(card.dataset.subjectIndex) + 1}`;
    });
  }
  saveDraft(); invalidateResults();
});
subjectCards.addEventListener("change", (event) => {
  const card = event.target.closest(".subject-card");
  if (!card) return;
  if (event.target.dataset.action === "toggle-component") {
    const subject = state.subjects[Number(card.dataset.subjectIndex)];
    const component = subject?.components.find((item) => item.key === event.target.dataset.componentKey);
    if (component) component.enabled = event.target.checked;
    renderSubjectCards(); renderMatrix(); saveDraft(); invalidateResults();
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
matrixHost.addEventListener("click", (event) => {
  if (event.target.dataset.action !== "remove-student") return;
  const index = Number(event.target.closest("tr[data-student-index]").dataset.studentIndex);
  if (state.students.length <= 1) { setStatus("অন্তত একটি শিক্ষার্থী সারি রাখতে হবে।", "error"); return; }
  state.students.splice(index, 1); renderMatrix(); saveDraft(); invalidateResults();
});

$("addSubject").addEventListener("click", () => {
  state.subjects.push(newSubject()); renderSubjectCards(); renderMatrix(); saveDraft(); invalidateResults();
  subjectCards.lastElementChild?.querySelector('[data-field="name"]')?.focus();
});
$("addStudent").addEventListener("click", () => {
  state.students.push(newStudent()); renderMatrix(); saveDraft(); invalidateResults();
  matrixHost.querySelector("tbody tr:last-child input[data-field='roll']")?.focus();
});
$("createResults").addEventListener("click", () => {
  try {
    state.institution = { name: $("institutionName").value, address: $("institutionAddress").value, eiin: $("institutionEiin").value, logoUrl: $("institutionLogo").value };
    state.exam = $("examName").value; state.year = $("examYear").value; state.className = $("className").value;
    syncAcademicFields();
    saveDraft();
    const records = buildRecords();
    renderOutputs(records);
    setStatus(`${new Intl.NumberFormat("bn-BD").format(records.length)} জন শিক্ষার্থীর একক ফলাফল ও মেধাতালিকা তৈরি হয়েছে।`, "success");
  } catch (error) { setStatus(error.message || "ফলাফল তৈরি করা যায়নি।", "error"); }
});
allResultsButton.addEventListener("click", () => { document.body.classList.add("print-builder-single"); window.print(); });
meritButton.addEventListener("click", () => { document.body.classList.add("print-builder-merit"); window.print(); });
window.addEventListener("afterprint", () => {
  document.body.classList.remove("print-builder-single", "print-builder-one", "print-builder-merit");
  document.querySelectorAll(".public-result-card.print-target").forEach((card) => card.classList.remove("print-target"));
});
