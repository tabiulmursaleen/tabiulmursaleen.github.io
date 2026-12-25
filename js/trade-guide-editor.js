import {
  addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { IT_SUPPORT_3_STARTER } from "./trade-guide-seed.js";

const ADMIN_UIDS = ["wWuBEmlsaofgjAaQi7bfblsX6L62", "DvIuZNfTssWu6y49I6ewApHroFg2"];
const papersByClass = { নবম: ["১", "২"], দশম: ["৩", "৪"] };
function driveImageUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("ছবির লিংক https:// দিয়ে শুরু হতে হবে।");
  const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get("id");
  return ["drive.google.com", "docs.google.com"].includes(url.hostname) && fileId
    ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`
    : url.href;
}

export function mountTradeGuideEditor(root, options = {}) {
  if (!root) return null;
  if (root.dataset.guideEditorMounted === "true") return root.tradeGuideEditor;
  root.dataset.guideEditorMounted = "true";
  root.innerHTML = `
    <div class="trade-guide-editor">
      <p class="section-help">শ্রেণি ও আইটি সাপোর্টের পত্র বেছে অধ্যায় যোগ করুন। প্রতিটি অধ্যায়ে টপিক, বিস্তারিত লেখা, তারকা চিহ্ন এবং Google Drive ছবির লিংক রাখা যাবে। ছবি দেখাতে Drive ফাইলটি “Anyone with the link — Viewer” করে দিন।</p>
      <div class="trade-guide-editor-toolbar"><button type="button" class="secondary-button" data-action="starter">আইটি–৩ হ্যান্ডনোটের প্রাথমিক টপিক নিন</button></div>
      <form class="admin-form" data-role="form">
        <input type="hidden" data-field="id">
        <div class="form-grid">
          <label>শ্রেণি <span>*</span><select data-field="className" required><option value="">শ্রেণি নির্বাচন করুন</option><option value="নবম">নবম</option><option value="দশম">দশম</option></select></label>
          <label>ট্রেড–পত্র <span>*</span><select data-field="paper" required disabled><option value="">আগে শ্রেণি নির্বাচন করুন</option></select></label>
          <label class="full-width">গাইডের শিরোনাম<input data-field="title" maxlength="180" placeholder="যেমন: আইটি সাপোর্ট–৩"></label>
        </div>
        <div class="trade-guide-chapter-editor" data-role="chapters"></div>
        <button type="button" class="secondary-button" data-action="add-chapter">+ অধ্যায় যোগ করুন</button>
        <label class="check-label"><input type="checkbox" data-field="published"> ওয়েবসাইটে প্রকাশ করুন</label>
        <div class="management-form-actions"><button type="submit">গাইড জমা দিন</button><button type="button" class="secondary-button" data-action="reset">নতুন গাইড</button></div>
      </form>
      <p class="module-message" data-role="message" aria-live="polite"></p>
      <h3 data-role="list-title">সংরক্ষিত গাইড</h3>
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>শ্রেণি / পত্র</th><th>অধ্যায় ও টপিক</th><th>প্রণেতা</th><th>অবস্থা</th><th>কাজ</th></tr></thead><tbody data-role="rows"><tr><td colspan="5">তথ্য লোড হচ্ছে...</td></tr></tbody></table></div>
    </div>`;

  const field = (name) => root.querySelector(`[data-field="${name}"]`);
  const chaptersNode = root.querySelector('[data-role="chapters"]');
  const rowsNode = root.querySelector('[data-role="rows"]');
  const messageNode = root.querySelector('[data-role="message"]');
  const form = root.querySelector('[data-role="form"]');
  let records = [];

  function message(text, error = false) {
    messageNode.textContent = text;
    messageNode.classList.toggle("is-error", error);
  }

  function updatePapers(selected = "") {
    const values = papersByClass[field("className").value] || [];
    const paper = field("paper");
    paper.replaceChildren(new Option(values.length ? "ট্রেড–পত্র নির্বাচন করুন" : "আগে শ্রেণি নির্বাচন করুন", ""));
    values.forEach((value) => paper.add(new Option(`আইটি সাপোর্ট–${value}`, value)));
    paper.disabled = !values.length;
    if (values.includes(selected)) paper.value = selected;
  }

  function previewImage(input, image) {
    const raw = input.value.trim();
    if (!raw) { image.hidden = true; image.removeAttribute("src"); return; }
    try {
      image.src = driveImageUrl(raw);
      image.hidden = false;
    } catch {
      image.hidden = true;
      image.removeAttribute("src");
    }
  }

  function makeTopic(topic = {}) {
    const item = document.createElement("fieldset");
    item.className = "trade-guide-topic-editor";
    item.innerHTML = `
      <div class="trade-guide-editor-row"><label>টপিকের নাম <span>*</span><input data-topic="title" maxlength="220" required></label><button type="button" class="table-action danger-action" data-action="remove-topic" aria-label="টপিক বাদ দিন">×</button></div>
      <div class="form-grid"><label>বিভাগ / প্রশ্নের ধরন<input data-topic="group" maxlength="100" placeholder="যেমন: অতি সংক্ষিপ্ত প্রশ্ন"></label><label>ছবির Google Drive লিংক<input data-topic="imageUrl" type="url" placeholder="https://drive.google.com/file/d/…"></label></div>
      <img class="trade-guide-image-preview" alt="ছবির প্রিভিউ" hidden>
      <label>বিস্তারিত লেখা / ব্যাখ্যা<textarea data-topic="content" rows="3" maxlength="8000" placeholder="টপিকের ব্যাখ্যা বা নোট লিখুন"></textarea></label>
      <label class="check-label"><input data-topic="important" type="checkbox"> ★ গুরুত্বপূর্ণ টপিক</label>`;
    item.querySelector('[data-topic="title"]').value = topic.title || "";
    item.querySelector('[data-topic="group"]').value = topic.group || "";
    item.querySelector('[data-topic="imageUrl"]').value = topic.imageUrl || "";
    item.querySelector('[data-topic="content"]').value = topic.content || "";
    item.querySelector('[data-topic="important"]').checked = topic.important === true;
    const imageInput = item.querySelector('[data-topic="imageUrl"]');
    const image = item.querySelector(".trade-guide-image-preview");
    imageInput.addEventListener("input", () => previewImage(imageInput, image));
    if (topic.imageUrl) previewImage(imageInput, image);
    return item;
  }

  function makeChapter(chapter = {}) {
    const section = document.createElement("section");
    section.className = "trade-guide-chapter-editor-card";
    section.innerHTML = `<div class="trade-guide-editor-row"><label>অধ্যায়ের নাম <span>*</span><input data-chapter="title" maxlength="180" required placeholder="অধ্যায় ১: বিষয় লিখুন"></label><button type="button" class="table-action danger-action" data-action="remove-chapter" aria-label="অধ্যায় বাদ দিন">×</button></div><div class="trade-guide-topic-editor-list" data-role="topics"></div><button type="button" class="secondary-button" data-action="add-topic">+ টপিক যোগ করুন</button>`;
    section.querySelector('[data-chapter="title"]').value = chapter.title || "";
    const topics = section.querySelector('[data-role="topics"]');
    (Array.isArray(chapter.topics) && chapter.topics.length ? chapter.topics : [{}]).forEach((topic) => topics.append(makeTopic(topic)));
    return section;
  }

  function renderChapters(chapters) {
    chaptersNode.replaceChildren();
    (Array.isArray(chapters) && chapters.length ? chapters : [{}]).forEach((chapter) => chaptersNode.append(makeChapter(chapter)));
  }

  function collectChapters() {
    return [...chaptersNode.querySelectorAll(":scope > .trade-guide-chapter-editor-card")].map((chapter) => ({
      title: chapter.querySelector('[data-chapter="title"]').value.trim(),
      topics: [...chapter.querySelectorAll(".trade-guide-topic-editor")].map((topic) => ({
        title: topic.querySelector('[data-topic="title"]').value.trim(),
        group: topic.querySelector('[data-topic="group"]').value.trim(),
        content: topic.querySelector('[data-topic="content"]').value.trim(),
        imageUrl: topic.querySelector('[data-topic="imageUrl"]').value.trim(),
        important: topic.querySelector('[data-topic="important"]').checked
      })).filter((topic) => topic.title)
    }));
  }

  function resetForm() {
    form.reset();
    field("id").value = "";
    updatePapers();
    renderChapters([{}]);
    message("");
  }

  function fillForm(record) {
    field("id").value = record.id;
    field("className").value = record.className || "";
    updatePapers(record.paper || "");
    field("title").value = record.title || "";
    field("published").checked = record.published === true;
    renderChapters(record.chapters || []);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderRows() {
    rowsNode.replaceChildren();
    if (!records.length) {
      const row = rowsNode.insertRow(); const cell = row.insertCell(); cell.colSpan = 5; cell.textContent = "এখনো কোনো গাইড সংরক্ষিত হয়নি।"; return;
    }
    records.forEach((record) => {
      const row = rowsNode.insertRow();
      row.insertCell().textContent = `${record.className || "—"} · আইটি সাপোর্ট–${record.paper || "—"}`;
      const count = (record.chapters || []).reduce((sum, chapter) => sum + (chapter.topics || []).length, 0);
      row.insertCell().textContent = `${(record.chapters || []).length} অধ্যায় · ${count} টপিক`;
      row.insertCell().textContent = record.authorName || "—";
      row.insertCell().textContent = record.published ? "প্রকাশিত" : "খসড়া";
      const actions = row.insertCell(); actions.className = "table-actions-cell";
      const edit = document.createElement("button"); edit.type = "button"; edit.className = "table-action"; edit.textContent = "এডিট";
      edit.addEventListener("click", () => fillForm(record));
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "table-action danger-action"; remove.textContent = "মুছুন";
      remove.addEventListener("click", async () => {
        if (!window.confirm("এই গাইডটি মুছে ফেলবেন?")) return;
        try { await deleteDoc(doc(db, "tradeGuides", record.id)); await load(); message("গাইড মুছে ফেলা হয়েছে।"); }
        catch (error) { console.error(error); message("গাইড মুছতে পারেনি। Firestore Rules পরীক্ষা করুন।", true); }
      });
      actions.append(edit, remove);
    });
  }

  async function load() {
    const user = auth.currentUser;
    const admin = options.isAdmin?.() === true || ADMIN_UIDS.includes(user?.uid);
    const teacher = options.getTeacher?.() || window.teacherQuestionSignedInTeacher;
    if (!user || (!admin && !teacher)) {
      message("গাইড ব্যবস্থাপনার জন্য শিক্ষক পোর্টালে লগইন করুন।", true);
      return;
    }
    try {
      const source = admin
        ? collection(db, "tradeGuides")
        : query(collection(db, "tradeGuides"), where("ownerUid", "==", user.uid));
      const snapshot = await getDocs(source);
      records = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      renderRows();
      root.querySelector('[data-role="list-title"]').textContent = admin ? "সকল সংরক্ষিত গাইড" : "আমার সংরক্ষিত গাইড";
      message(admin ? "সকল শিক্ষকের গাইড দেখা ও সম্পাদনা করা যাবে।" : "আপনার নিজের গাইডগুলো এখানে থাকবে।");
    } catch (error) {
      console.error("গাইড লোড হয়নি:", error);
      message("গাইড লোড হয়নি। Firestore Rules প্রকাশ করা আছে কি না দেখুন।", true);
    }
  }

  root.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "reset") resetForm();
    if (action === "starter") {
      field("className").value = IT_SUPPORT_3_STARTER.className;
      updatePapers(IT_SUPPORT_3_STARTER.paper);
      field("title").value = IT_SUPPORT_3_STARTER.title;
      field("published").checked = false;
      renderChapters(JSON.parse(JSON.stringify(IT_SUPPORT_3_STARTER.chapters)));
      message("হ্যান্ডনোটের ৪ অধ্যায় ও ১৫৪টি প্রশ্ন-টপিক ফর্মে এসেছে। এডিট করে জমা দিন।");
    }
    if (action === "add-chapter") chaptersNode.append(makeChapter({}));
    if (action === "add-topic") button.closest(".trade-guide-chapter-editor-card").querySelector('[data-role="topics"]').append(makeTopic({}));
    if (action === "remove-chapter") {
      const cards = chaptersNode.querySelectorAll(":scope > .trade-guide-chapter-editor-card");
      if (cards.length > 1) button.closest(".trade-guide-chapter-editor-card").remove();
      else message("কমপক্ষে একটি অধ্যায় রাখুন।", true);
    }
    if (action === "remove-topic") button.closest(".trade-guide-topic-editor").remove();
  });

  field("className").addEventListener("change", () => updatePapers());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = auth.currentUser;
    const admin = options.isAdmin?.() === true || ADMIN_UIDS.includes(user?.uid);
    const teacher = options.getTeacher?.() || window.teacherQuestionSignedInTeacher;
    if (!user || (!admin && !teacher)) { message("লগইন অবস্থায় গাইড জমা দিন।", true); return; }
    const chapters = collectChapters();
    if (!chapters.length || chapters.some((chapter) => !chapter.title)) { message("প্রতিটি অধ্যায়ের নাম লিখুন।", true); return; }
    try {
      chapters.forEach((chapter) => chapter.topics.forEach((topic) => { if (topic.imageUrl) topic.imageUrl = driveImageUrl(topic.imageUrl); }));
    } catch (error) { message(error.message || "ছবির https লিংকটি পরীক্ষা করুন।", true); return; }

    const id = field("id").value;
    const existing = records.find((record) => record.id === id);
    if (id && !existing) { message("সম্পাদনার গাইডটি আর পাওয়া যাচ্ছে না।", true); return; }
    if (id && !admin && existing.ownerUid !== user.uid) { message("শুধু নিজের গাইড সম্পাদনা করতে পারবেন।", true); return; }
    const selectedClass = field("className").value;
    const paper = field("paper").value;
    const record = {
      className: selectedClass,
      subject: "আইটি সাপোর্ট",
      paper,
      title: field("title").value.trim() || `আইটি সাপোর্ট–${paper}`,
      chapters,
      published: field("published").checked,
      ownerUid: admin ? (existing?.ownerUid || user.uid) : user.uid,
      authorTeacherId: admin ? (existing?.authorTeacherId || teacher?.id || "admin") : teacher.id,
      authorName: admin ? (existing?.authorName || teacher?.name || user.displayName || "অ্যাডমিন") : teacher.name,
      ...(existing?.createdAt ? { createdAt: existing.createdAt } : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp()
    };
    if (!selectedClass || !paper) { message("শ্রেণি ও ট্রেড–পত্র নির্বাচন করুন।", true); return; }
    const saveButton = form.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    try {
      if (id) await setDoc(doc(db, "tradeGuides", id), record, { merge: true });
      else await addDoc(collection(db, "tradeGuides"), record);
      resetForm();
      await load();
      message("গাইড সংরক্ষিত হয়েছে।");
    } catch (error) {
      console.error("গাইড সংরক্ষণ হয়নি:", error);
      message("গাইড সংরক্ষণ হয়নি। Firestore Rules প্রকাশ করা আছে কি না দেখুন।", true);
    } finally { saveButton.disabled = false; }
  });

  renderChapters([{}]);
  const api = { load, fillForm, resetForm };
  root.tradeGuideEditor = api;
  return api;
}
