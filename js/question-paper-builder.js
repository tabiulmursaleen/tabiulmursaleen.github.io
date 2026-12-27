const byId = id => document.getElementById(id);
const letters = "কখগঘঙচছজঝঞটঠডঢণতথদধন";
let englishPaper = false;
const bn = n => englishPaper ? String(n).replace(/[০-৯]/g,d=>String("০১২৩৪৫৬৭৮৯".indexOf(d))) : String(n).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const sectionLetter = i => englishPaper ? String.fromCharCode(65+i) : letters[i] || bn(i+1);
const subLetter = i => englishPaper ? String.fromCharCode(97+i) + ")" : (letters[i] || bn(i+1)) + "।";
const questionNumberLabel = n => bn(n) + (englishPaper ? "." : "।");
const defaultNoteBn = "ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক।";
const defaultNoteEn = "Figures in the right margin indicate full marks.";
function updatePassageAvailability() {
  sections.querySelectorAll(".question-row").forEach(row=>{
    row._refreshLanguageMode?.(englishPaper);
    if(!englishPaper && row.dataset.passage==="true"){
      const count=row.querySelectorAll(".creative-fields .subquestion").length;
      setPassageMode(row,false);
      row._pendingPassageCount=count;
    } else if(englishPaper && row._pendingPassageCount){
      const count=row._pendingPassageCount;
      setPassageMode(row,true,count);
    }
  });
}
function syncPaperLanguage() {
  const name=byId("institution").value;
  const next=/[A-Za-z]/.test(name) && !/[\u0980-\u09FF]/.test(name);
  if(next===englishPaper){updatePassageAvailability();return;}
  englishPaper=next;
  const note=byId("note");
  if([defaultNoteBn,defaultNoteEn].includes(note.value.trim())) note.value=next?defaultNoteEn:defaultNoteBn;
  [...sections.children].forEach((section,i)=>{
    const field=section.querySelector(".section-letter");
    if(field.value===letters[i] || field.value===String.fromCharCode(65+i))field.value=sectionLetter(i);
    section.querySelectorAll(".subquestion > span").forEach((span,j)=>{
      const sub=span.parentElement;
      const list=[...sub.parentElement.querySelectorAll(":scope > .subquestion")];
      span.textContent=subLetter(list.indexOf(sub));
    });
    section.querySelectorAll('.question-row[data-passage="true"]').forEach(row=>refreshPassageFields(row,true));
    if(section.querySelector(".factor-one").value || section.querySelector(".factor-two").value) updateSectionMarks(section);
  });
  renumberQuestions();
  updatePassageAvailability();
}
const sections = byId("sections");
let pageMap = [];
let pageCopies = {};
byId("institution").value = "তাবিউল মুরসালীন নগর কারিগরি স্কুল এন্ড কলেজ";

function renumberQuestions() {
  sections.querySelectorAll(".question-row").forEach((row, i) => {
    row.querySelector(".question-number").textContent = questionNumberLabel(i + 1);
  });
}
function grow(field) {
  if (!field.getClientRects().length) return;
  field.style.height = "0px";
  field.style.height = Math.max(34, field.scrollHeight + 2) + "px";
}
function addQuestion(section, focus = false) {
  const row = document.createElement("div");
  row.className = "question-row";
  row.innerHTML = '<div class="question-main"><span class="question-number"></span><textarea class="question-text" rows="1" aria-label="প্রশ্ন লিখুন" placeholder="প্রশ্ন লিখুন"></textarea><input class="mark" aria-label="প্রশ্নের পূর্ণমান" placeholder="মান" inputmode="decimal"><input type="checkbox" class="creative-check" hidden><button class="remove" type="button" aria-label="প্রশ্ন বাদ দিন">×</button></div><div class="creative-fields" hidden><textarea class="stimulus" rows="1" aria-label="উদ্দীপক" placeholder="উদ্দীপক লিখুন"></textarea><div class="subquestions"></div></div>';
  const questions = section.querySelector(".questions");
  const field = row.querySelector(".question-text");
  const extras = document.createElement("div");
  extras.className = "regular-subquestions";
  extras.innerHTML = '<div class="extra-sub-list"></div>';
  row.append(extras);
  const addSub = document.createElement("button");
  addSub.type = "button";
  addSub.className = "secondary add-subquestion";
  addSub.textContent = "উপপ্রশ্ন";
  addSub.setAttribute("aria-label", "উপপ্রশ্ন যোগ করুন");
  const inputWrap = document.createElement("div");
  inputWrap.className = "question-input-wrap";
  field.before(inputWrap);
  inputWrap.append(field, addSub);
  const makeQuestionFrame=(textarea,creative)=>{
    const frame=document.createElement("div");
    frame.className="question-text-frame"+(creative?" stimulus-frame":"");
    textarea.before(frame);
    frame.append(textarea);
    const add=document.createElement("button");
    add.type="button";
    add.className="add-inline-question";
    add.textContent="+";
    add.title="নতুন প্রশ্ন যোগ করুন";
    add.setAttribute("aria-label","নতুন প্রশ্ন যোগ করুন");
    add.addEventListener("click",()=>{
      const next=addQuestion(section);
      row.after(next);
      const mode=row.querySelector(".creative-check").checked;
      setCreativeMode(next,mode);
      if(row.dataset.passage==="true")setPassageMode(next,true,1);
      if(!mode)next.querySelector(".mark").value=row.querySelector(".mark").value;
      renumberQuestions();
      next.querySelector(mode?".stimulus":".question-text").focus();
    });
    frame.append(add);
  };
  makeQuestionFrame(field,false);
  makeQuestionFrame(row.querySelector(".stimulus"),true);
  addSub.addEventListener("click", () => addRegularSubquestion(row, true));
  row.querySelector(".mark").value = questions.lastElementChild?.querySelector(".mark")?.value || "";
  questions.append(row);
  const subquestions = row.querySelector(".subquestions");
  const subHints = { "ক": "জ্ঞানমূলক", "খ": "অনুধাবনমূলক", "গ": "প্রয়োগমূলক", "ঘ": "উচ্চতর দক্ষতা" };
  for (const [index,letter] of [..."কখগঘ"].entries()) {
    const sub = document.createElement("div");
    sub.className = "subquestion";
    sub.innerHTML = '<span></span><textarea rows="1" aria-label="উপপ্রশ্ন" placeholder="উপপ্রশ্ন লিখুন"></textarea><input class="sub-mark" aria-label="উপপ্রশ্নের মার্ক" placeholder="মান" inputmode="decimal">';
    sub.firstElementChild.textContent = subLetter(index);
    sub.querySelector("textarea").placeholder = subHints[letter];
    sub.querySelector("textarea").setAttribute("aria-label", letter + " — " + subHints[letter]);
    attachSubquestionAdd(sub,row,true);
    subquestions.append(sub);
  }
  row.querySelectorAll("textarea").forEach(input => input.addEventListener("input", () => grow(input)));
  setCreativeMode(row, section.querySelector(".section-creative").checked);
  QuestionPaperRich.attach(row, scheduleDraft);
  row.querySelector(".question-main .remove").addEventListener("click", () => { row.remove(); renumberQuestions(section); });
  renumberQuestions(section);
  if (focus) field.focus();
  return row;
}
function setCreativeMode(row, creative, copyMarks = true) {
  row._pendingPassageCount=null;
  if(creative){
    const list=row.querySelector(".subquestions");
    while(list.querySelectorAll(":scope > .subquestion").length<4){
      const sub=createExtraCreativeSub(row);
      sub.querySelector(".remove")?.remove();
      list.append(sub);
    }
  }
  row._placeRichToggle?.(creative);
  row.querySelector(".creative-check").checked = creative;
  row.dataset.passage="false";
  refreshPassageFields(row,false);
  row._refreshQuestionMode?.();
  row.querySelector(".creative-fields").hidden = !creative;
  row.querySelector(".question-text").hidden = creative;
  row.querySelector(".question-input-wrap").hidden = creative;
  row.querySelector(".mark").hidden = creative;
  row.querySelector(".regular-subquestions").hidden = creative;
  row.querySelector(".add-subquestion").hidden = creative;
  if (creative) row.querySelectorAll(".creative-fields textarea").forEach(grow);
  else grow(row.querySelector(".question-text"));
  if (!creative || !copyMarks) return;
  const rows = [...sections.querySelectorAll(".question-row")];
  const previous = rows.slice(0, rows.indexOf(row)).reverse().find(item => item.querySelector(".creative-check").checked);
  if (previous) {
    const marks = [...previous.querySelectorAll(".sub-mark")];
    row.querySelectorAll(".sub-mark").forEach((input, i) => { if (!input.value) input.value = marks[i]?.value || ""; });
  }
}
function refreshPassageFields(row,passage) {
  const stimulus=row.querySelector(".stimulus");
  stimulus.placeholder=passage?"Write the passage here":"উদ্দীপক লিখুন";
  const hints=englishPaper?["Knowledge","Comprehension","Application","Higher Order Skills"]:["জ্ঞানমূলক","অনুধাবনমূলক","প্রয়োগমূলক","উচ্চতর দক্ষতা"];
  const subs=[...row.querySelectorAll(".creative-fields .subquestion")];
  subs.forEach((sub,i)=>{
    sub.firstElementChild.textContent=passage?String.fromCharCode(97+i)+")":subLetter(i);
    sub.querySelector("textarea").placeholder=passage?"Write question "+(i+1):hints[i] || "উপপ্রশ্ন লিখুন";
    if(passage){
      if(!sub.querySelector(".remove"))attachCreativeSubRemove(sub,row,true);
      sub.querySelector(".remove").hidden=subs.length<=1;
      row._ensurePassageOptions?.(sub);
    } else {
      sub.querySelector(".passage-question-options")?.remove();
      sub.querySelector(".passage-remove")?.remove();
      const remove=sub.querySelector(".remove");if(remove)remove.hidden=false;
    }
  });
}
function setPassageMode(row,enabled,savedCount=null) {
  const wasCreative=row.querySelector(".creative-check").checked;
  setCreativeMode(row,enabled,false);
  row.dataset.passage=String(enabled);
  if(enabled){
    const list=row.querySelector(".subquestions");
    const subs=[...list.querySelectorAll(":scope > .subquestion")];
    while(subs.length>1){
      const i=subs.length-1,sub=subs[i];
      if(savedCount!==null ? i<Math.max(1,savedCount) :
        sub.querySelector("textarea").value.trim() || row._rich?.["sub"+i]?.length ||
        (wasCreative && sub.querySelector(".sub-mark").value.trim())) break;
      sub.remove();subs.pop();
    }
  }
  refreshPassageFields(row,enabled);
  row._refreshQuestionMode?.();
}
function renumberRegularSubquestions(row) {
  row.querySelectorAll(".extra-subquestion").forEach((sub, index) => {
    sub.querySelector("span").textContent = subLetter(index);
  });
}
function attachSubquestionAdd(sub,row,creative) {
  const field=sub.querySelector("textarea");
  const frame=document.createElement("div");
  frame.className="question-text-frame";
  field.before(frame);frame.append(field);
  const add=document.createElement("button");
  add.type="button";add.className="add-inline-question";add.textContent="+";
  add.title="নতুন উপপ্রশ্ন যোগ করুন";add.setAttribute("aria-label",add.title);
  frame.append(add);
  add.addEventListener("click",()=>{
    const parent=sub.parentElement;
    const list=[...parent.children].filter(node=>node.classList.contains("subquestion"));
    const position=list.indexOf(sub)+1, prefix=creative?"sub":"extra";
    for(let i=list.length-1;i>=position;i--){
      const from=prefix+i,to=prefix+(i+1);
      if(row._rich?.[from]) {row._rich[to]=row._rich[from];delete row._rich[from];}
      else if(row._rich)delete row._rich[to];
    }
    const next=creative?createExtraCreativeSub(row):addRegularSubquestion(row);
    sub.after(next);
    next.querySelector(".sub-mark").value=sub.querySelector(".sub-mark").value;
    if(creative) [...parent.querySelectorAll(":scope > .subquestion")].forEach((item,i)=>{item.firstElementChild.textContent=subLetter(i);});
    else renumberRegularSubquestions(row);
    if(row.dataset.passage==="true")refreshPassageFields(row,true);
    next.querySelector("textarea").focus();
  });
}
function createExtraCreativeSub(row) {
  const sub=document.createElement("div");
  sub.className="subquestion";
  sub.innerHTML='<span></span><textarea rows="1" aria-label="উপপ্রশ্ন" placeholder="উপপ্রশ্ন লিখুন"></textarea><input class="sub-mark" aria-label="উপপ্রশ্নের মান" placeholder="মান" inputmode="decimal">';
  const field=sub.querySelector("textarea");
  field.addEventListener("input",()=>grow(field));
  attachSubquestionAdd(sub,row,true);
  attachCreativeSubRemove(sub,row);
  return sub;
}
function attachCreativeSubRemove(sub,row,temporary=false) {
  const remove=document.createElement("button");
  remove.type="button";remove.className="remove";remove.textContent="×";
  if(temporary)remove.classList.add("passage-remove");
  remove.setAttribute("aria-label","উপপ্রশ্ন বাদ দিন");
  remove.addEventListener("click",()=>{
    const parent=sub.parentElement;
    const list=[...parent.querySelectorAll(":scope > .subquestion")];
    const index=list.indexOf(sub);
    if(row._rich){
      for(let i=index;i<list.length-1;i++){
        if(row._rich["sub"+(i+1)])row._rich["sub"+i]=row._rich["sub"+(i+1)];
        else delete row._rich["sub"+i];
      }
      delete row._rich["sub"+(list.length-1)];
    }
    sub.remove();
    parent.querySelectorAll(":scope > .subquestion").forEach((item,i)=>item.firstElementChild.textContent=subLetter(i));
    if(row.dataset.passage==="true")refreshPassageFields(row,true);
  });
  sub.append(remove);
}
function addRegularSubquestion(row, focus = false) {
  const list = row.querySelector(".extra-sub-list");
  const sub = document.createElement("div");
  sub.className = "extra-subquestion subquestion";
  sub.innerHTML = '<span></span><textarea rows="1" aria-label="উপপ্রশ্ন" placeholder="উপপ্রশ্ন লিখুন"></textarea><input class="sub-mark" aria-label="উপপ্রশ্নের মান" placeholder="মান" inputmode="decimal"><button type="button" class="remove" aria-label="উপপ্রশ্ন বাদ দিন">×</button>';
  sub.querySelector(".sub-mark").value = list.lastElementChild?.querySelector(".sub-mark")?.value || "";
  const field = sub.querySelector("textarea");
  field.addEventListener("input", () => grow(field));
  sub.querySelector("button").addEventListener("click", () => { sub.remove(); renumberRegularSubquestions(row); });
  attachSubquestionAdd(sub,row,false);
  list.append(sub);
  renumberRegularSubquestions(row);
  if (focus) field.focus();
  return sub;
}
function renumberSections() {
  [...sections.children].forEach((section, i) => {
    section.querySelector(".section-letter").value = sectionLetter(i);
  });
  renumberQuestions();
}
function addSection(focus = false) {
  const section = document.createElement("section");
  section.className = "paper-section";
  section.innerHTML = '<div class="section-fields"><label class="creative-toggle"><input type="checkbox" class="section-creative"> সৃজনশীল</label><label class="letter-field"><input class="section-letter" aria-label="বিভাগ নং" placeholder="বিভাগ নং"></label><label class="name-field"><input class="section-name" aria-label="বিভাগের নাম" placeholder="বিভাগের নাম"></label><span class="marks-field"><input class="factor-one" aria-label="প্রতি প্রশ্নের মান" placeholder="১" inputmode="decimal"><span>×</span><input class="factor-two" aria-label="প্রশ্নের সংখ্যা" placeholder="২০" inputmode="decimal"><span>=</span><output class="factor-total">—</output><input type="hidden" class="section-marks"></span><button class="remove" type="button" aria-label="বিভাগ বাদ দিন">×</button></div><div class="questions"></div><button class="secondary add-question" type="button">+ নতুন প্রশ্ন</button>';
  sections.append(section);
  const nameField=section.querySelector(".name-field");
  const nameTools=document.createElement("div");
  nameTools.className="section-name-tools";
  nameField.before(nameTools);
  const instructionButton=document.createElement("button");
  instructionButton.type="button";
  instructionButton.className="section-instruction-toggle";
  instructionButton.textContent="নির্দেশনা";
  instructionButton.setAttribute("aria-expanded","false");
  nameTools.append(nameField,instructionButton);
  const instructionBox=document.createElement("div");
  instructionBox.className="section-instruction-box";
  const instruction=document.createElement("textarea");
  instruction.className="section-instruction";
  instruction.rows=2;
  instruction.placeholder="বিভাগের নির্দেশনা লিখুন";
  instruction.setAttribute("aria-label","বিভাগের নির্দেশনা");
  instruction.hidden=true;
  const instructionPreview=document.createElement("p");
  instructionPreview.className="section-instruction-preview";
  instructionPreview.hidden=true;
  instructionBox.append(instruction,instructionPreview);
  section.querySelector(".section-fields").after(instructionBox);
  const updateInstruction=()=>{
    instructionPreview.textContent=instruction.value.trim();
    instructionPreview.hidden=!instruction.hidden || !instruction.value.trim();
    instructionButton.setAttribute("aria-expanded",String(!instruction.hidden));
  };
  instructionButton.addEventListener("click",()=>{
    instruction.hidden=!instruction.hidden;
    updateInstruction();
    if(!instruction.hidden)instruction.focus();
  });
  instruction.addEventListener("input",updateInstruction);
  section._refreshInstruction=updateInstruction;
  for (const input of section.querySelectorAll(".factor-one,.factor-two")) {
    input.addEventListener("input", () => updateSectionMarks(section));
  }
  section.querySelector(".section-letter").value = sectionLetter(sections.children.length - 1);
  section.querySelector(".add-question").addEventListener("click", () => addQuestion(section, true));
  section.querySelector(".section-creative").addEventListener("change", event => {
    section.querySelectorAll(".question-row").forEach(row => setCreativeMode(row, event.target.checked));
  });
  section.querySelector(".section-fields .remove").addEventListener("click", () => { section.remove(); renumberSections(); });
  addQuestion(section);
  if (focus) section.querySelector(".section-name").focus();
  return section;
}
function numericValue(text) {
  const normalized = text.trim().replace(/[০-৯]/g, digit => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}
function updateSectionMarks(section) {
  const one = section.querySelector(".factor-one").value.trim();
  const two = section.querySelector(".factor-two").value.trim();
  const a = numericValue(one), b = numericValue(two);
  const total = Number.isFinite(a * b) ? bn(Number((a * b).toFixed(8))) : "";
  section.querySelector(".factor-total").textContent = total || "—";
  section.querySelector(".section-marks").value = one && two ? one + " × " + two + (total ? " = " + total : "") : "";
}
function restoreSectionMarks(section, value) {
  const match = String(value || "").match(/^\s*([০-৯0-9.]+)\s*[×xX*]\s*([০-৯0-9.]+)/);
  if (match) {
    section.querySelector(".factor-one").value = match[1];
    section.querySelector(".factor-two").value = match[2];
    updateSectionMarks(section);
  } else if (value) {
    section.querySelector(".section-marks").value = value;
    section.querySelector(".factor-total").textContent = value;
  }
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function paperValue(text) {
  if(!englishPaper)return text;
  const terms={
    "ষষ্ঠ":"Six","সপ্তম":"Seven","অষ্টম":"Eight","নবম":"Nine","দশম":"Ten","একাদশ":"Eleven","দ্বাদশ":"Twelve",
    "বার্ষিক":"Annual","নির্বাচনী":"Selection","প্রাক নির্বাচনী":"Pre-selection",
    "সংক্ষিপ্ত প্রশ্ন":"Short Questions","সৃজনশীল প্রশ্ন":"Creative Questions",
    "বাংলা":"Bangla","ইংরেজি":"English","গণিত":"Mathematics","সাধারণ বিজ্ঞান":"General Science",
    "পদার্থবিজ্ঞান":"Physics","রসায়ন":"Chemistry","রসায়ন":"Chemistry","আইসিটি":"ICT"
  };
  let value=terms[text] || text;
  value=value.replace(/(ঘণ্টা|ঘন্টা)/g,"hours").replace(/মিনিট/g,"minutes");
  return bn(value);
}
function buildPrintSheet() {
  const sheet = byId("printSheet");
  sheet.style.setProperty("--paper-print-font", byId("paperPrintFont").value + "px");
  sheet.replaceChildren();
  const value = id => paperValue(byId(id).value.trim());
  const questionText=(row,key,text)=>{
    const node=element("span","qtext",text);
    if(row._richAlign?.[key])node.style.textAlign=row._richAlign[key];
    return node;
  };
  const header = element("header", "print-heading");
  header.append(element("h2", "", value("institution")));
  header.append(element("p", "", [value("exam"), value("year")].filter(Boolean).join(" · ")));
  if (value("paperClass")) header.append(element("p", "", (englishPaper?"Class: ":"শ্রেণি: ") + value("paperClass")));
  header.append(element("p", "", [value("subject"), value("code") ? "(" + value("code") + ")" : ""].filter(Boolean).join(" ")));
  const timing = element("p", "print-timing");
  timing.append(element("span", "", value("duration") ? (englishPaper?"Time: ":"সময়: ") + value("duration") : ""), element("span", "", value("total") ? (englishPaper?"Full Marks: ":"পূর্ণমান: ") + value("total") : ""));
  header.append(timing);
  const columns = element("div", "print-columns");
  columns.append(header);
  if (value("note")) columns.append(element("p", "print-note", (englishPaper?"Note: ":"দ্রষ্টব্য: ") + value("note")));
  let questionNumber = 0;
  const sourceRows = new Map([...sections.querySelectorAll(".question-row")].map((row, index) => [row, index]));
  for (const section of sections.children) {
    const rows = [...section.querySelectorAll(".question-row")].filter(row => {
      const hasRich = Object.values(row._rich || {}).some(blocks => blocks.length);
      if (!row.querySelector(".creative-check").checked) return row.querySelector(".question-text").value.trim() || hasRich;
      return [...row.querySelectorAll(".creative-fields textarea")].some(field => field.value.trim()) || hasRich;
    });
    if (!rows.length) continue;
    const heading = element("div", "print-section-title");
    const letter = section.querySelector(".section-letter").value.trim();
    const name = paperValue(section.querySelector(".section-name").value.trim());
    heading.append(element("span", "", [letter ? (englishPaper?"Section " + letter:letter + " বিভাগ") : "", name].filter(Boolean).join(" — ")));
    const sectionMarks = section.querySelector(".section-marks").value.trim();
    if (sectionMarks) heading.append(element("span", "", "(" + sectionMarks.replace(/^\((.*)\)$/, "$1") + ")"));
    columns.append(heading);
    const instruction=section.querySelector(".section-instruction").value.trim();
    if(instruction) columns.append(element("p","print-section-instruction",paperValue(instruction)));
    rows.forEach(row => {
      const start = columns.children.length;
      const markSource = () => { columns.children[start].dataset.sourceIndex = String(sourceRows.get(row)); };
      const q = element("div", "print-question");
      const creative = row.querySelector(".creative-check").checked;
      const number = questionNumberLabel(++questionNumber);
      q.append(element("span", "", number), questionText(row,creative?"stimulus":"text",row.querySelector(creative ? ".stimulus" : ".question-text").value.trim()));
      if (creative) {
        const hasStimulus = !!row.querySelector(".stimulus").value.trim() || !!row._rich?.stimulus?.length;
        if (hasStimulus) {
          const instruction = element("div", "print-question print-creative-instruction");
          instruction.append(element("span", "", number), element("span", "qtext", row.dataset.passage==="true" || englishPaper?"Read the passage and answer the following questions.":"উদ্দীপকটি পড় ও নিচের প্রশ্নগুলোর উত্তর দাও।"));
          q.classList.add("print-stimulus");
          q.firstElementChild.textContent = "";
          q.firstElementChild.className = "q-indent";
          columns.append(instruction, q);
          QuestionPaperRich.appendPrint(columns, row, "stimulus", englishPaper);
        }
        let firstSub = true;
        for (const [subIndex, sub] of [...row.querySelectorAll(".subquestion")].entries()) {
          const text = sub.querySelector("textarea").value.trim();
          if (!text && !row._rich?.["sub" + subIndex]?.length) continue;
          const item = element("div", "print-question");
          if (hasStimulus) item.dataset.creativeNumber = number;
          item.append(element("span", "", (!hasStimulus && firstSub ? number + " " : "") + sub.firstElementChild.textContent), questionText(row,"sub"+subIndex,text));
          firstSub = false;
          const mark = sub.querySelector(".sub-mark").value.trim();
          if (mark) item.append(element("span", "qmark", mark));
          columns.append(item);
          QuestionPaperRich.appendPrint(columns, row, "sub" + subIndex, englishPaper);
        }
        markSource();
        return;
      }
      const mark = row.querySelector(".mark").value.trim();
      if (mark) q.append(element("span", "qmark", mark));
      if (row.querySelector(".extra-subquestion")) q.dataset.numberForSubs = number;
      columns.append(q);
      QuestionPaperRich.appendPrint(columns, row, "text", englishPaper);
      for (const [subIndex, sub] of [...row.querySelectorAll(".extra-subquestion")].entries()) {
        const text = sub.querySelector("textarea").value.trim();
        if (!text && !row._rich?.["extra" + subIndex]?.length) continue;
        const item = element("div", "print-question");
        item.dataset.creativeNumber = number;
        item.append(element("span", "", sub.firstElementChild.textContent), questionText(row,"extra"+subIndex,text));
        const subMark = sub.querySelector(".sub-mark").value.trim();
        if (subMark) item.append(element("span", "qmark", subMark));
        columns.append(item);
        QuestionPaperRich.appendPrint(columns, row, "extra" + subIndex, englishPaper);
      }
      markSource();
    });
  }
  sheet.append(columns);
  if(englishPaper) {
    const walker=document.createTreeWalker(sheet,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) walker.currentNode.nodeValue=bn(walker.currentNode.nodeValue);
  }
}
function paginatePrintSheet(doc) {
  const sheet = doc.getElementById("printSheet");
  const source = sheet.querySelector(".print-columns");
  if (!source) return;
  const blocks = [...source.children];
  const pages = doc.createElement("div");
  pages.className = "paper-pages";
  sheet.replaceChildren(pages);
  const printColumns = [];
  const creativeIndents = new Map();
  let columnIndex = 0, column;
  function getColumn(index) {
    while (printColumns.length <= index) {
      const page = doc.createElement("div");
      page.className = "paper-page";
      for (let side = 0; side < 2; side++) {
        const col = doc.createElement("div");
        col.className = "paper-column";
        page.append(col);
        printColumns.push(col);
      }
      pages.append(page);
    }
    return printColumns[index];
  }
  function advance() {
    column = getColumn(++columnIndex);
  }
  const fits = () => column.scrollHeight <= column.clientHeight + 1;
  column = getColumn(0);
  for (let i = 0; i < blocks.length; i++) {
    const group = [blocks[i]];
    while ((blocks[i].classList.contains("print-section-title") || blocks[i].classList.contains("print-section-instruction") || blocks[i].classList.contains("print-creative-instruction")) && blocks[i + 1]) {
      group.push(blocks[++i]);
      if (blocks[i].classList.contains("print-question") && !blocks[i].classList.contains("print-creative-instruction")) break;
    }
    column.append(...group);
    const instruction = group.find(node => node.classList.contains("print-creative-instruction"));
    const indent = group.find(node => node.classList.contains("print-stimulus"))?.querySelector(".q-indent");
    if (instruction && indent) {
      const numberWidth = instruction.firstElementChild.getBoundingClientRect().width;
      indent.style.width = numberWidth + "px";
      creativeIndents.set(instruction.firstElementChild.textContent, numberWidth);
    }
    for (const node of group) {
      if (node.dataset.numberForSubs) {
        creativeIndents.set(node.dataset.numberForSubs, node.firstElementChild.getBoundingClientRect().width);
      }
    }
    for (const node of group) {
      const width = creativeIndents.get(node.dataset.creativeNumber);
      if (width !== undefined) node.style.paddingLeft = "calc(" + width + "px + 2mm)";
    }
    if (!fits()) {
      // Use the remaining lines in this column before continuing on the next.
      const question = group.find(node => node.classList.contains("print-question") && !node.classList.contains("print-creative-instruction"));
      const text = question?.querySelector(".qtext");
      const original = text?.textContent || "";
      let low = 1, high = original.length - 1, best = 0;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        text.textContent = original.slice(0, mid);
        if (fits()) { best = mid; low = mid + 1; } else high = mid - 1;
      }
      if (text) text.textContent = original;
      if (best > 0) {
        const space = original.lastIndexOf(" ", best);
        const cut = space > best / 2 ? space + 1 : best;
        const continuation = question.cloneNode(true);
        delete continuation.dataset.sourceIndex;
        const number = question.firstElementChild;
        if (number && !number.classList.contains("q-indent") && number !== text) {
          const spacer = continuation.firstElementChild;
          spacer.style.width = number.getBoundingClientRect().width + "px";
          spacer.className = "q-indent";
          spacer.textContent = "";
        }
        text.textContent = original.slice(0, cut).trimEnd();
        continuation.querySelector(".qtext").textContent = original.slice(cut).trimStart();
        question.querySelector(".qmark")?.remove();
        blocks.splice(i + 1, 0, continuation);
        advance();
      } else if (column.children.length > group.length) {
        group.forEach(node => node.remove());
        advance();
        column.append(...group);
      }
    }
  }
  return printColumns;
}
function printPageCapacity(count) {
  return Math.max(4, Math.ceil((count + 2) / 2) * 2);
}
function normalizedPageMap(count) {
  return Array.from({ length: count }, (_, index) => {
    const selected = Number(pageMap[index]);
    return Number.isInteger(selected) && selected >= 1 && selected <= printPageCapacity(count)
      ? selected : index + 1;
  });
}
function renderPageMapping() {
  const body = byId("pageMappingRows");
  body.replaceChildren();
  const used = new Set(pageMap);
  Object.values(pageCopies).forEach(page => used.add(page));
  pageMap.forEach((destination, index) => {
    const row = document.createElement("tr");
    const source = document.createElement("td");
    source.textContent = (englishPaper ? "Original Page " : "আসল পেজ ") + bn(index + 1);
    if (index < 2 && !pageCopies[index]) {
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "page-copy-button";
      copy.textContent = "কপি";
      copy.addEventListener("click", () => {
        const next = Array.from({ length: printPageCapacity(pageMap.length) }, (_, i) => i + 1).find(page => !used.has(page));
        if (!next) return;
        pageCopies[index] = next;
        renderPageMapping();
        scheduleDraft();
      });
      copy.disabled = used.size >= printPageCapacity(pageMap.length);
      source.append(copy);
    }
    const cell = document.createElement("td");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "আসল পেজ " + bn(index + 1) + " কোথায় প্রিন্ট হবে");
    for (let page = 1; page <= 4; page++) {
      select.add(new Option("প্রিন্ট পেজ " + bn(page), String(page)));
    }
    if (destination > 4) {
      const current = new Option("প্রিন্ট পেজ " + bn(destination), String(destination), true, true);
      current.hidden = current.disabled = true;
      select.add(current);
    }
    select.value = String(destination);
    select.addEventListener("change", () => {
      const next = Number(select.value);
      pageMap[index] = next;
      renderPageMapping();
      scheduleDraft();
    });
    cell.append(select);
    row.append(source, cell);
    body.append(row);
    if (pageCopies[index]) {
      const copyRow = document.createElement("tr");
      const copySource = document.createElement("td");
      copySource.textContent = (englishPaper ? "Original Page " : "আসল পেজ ") + bn(index + 1);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "page-copy-button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "কপি বাদ দিন");
      remove.addEventListener("click", () => { delete pageCopies[index]; renderPageMapping(); scheduleDraft(); });
      copySource.append(remove);
      const copyCell = document.createElement("td");
      const copySelect = document.createElement("select");
      copySelect.setAttribute("aria-label", "কপির প্রিন্ট পেজ");
      for (let page = 1; page <= 4; page++) {
        copySelect.add(new Option("প্রিন্ট পেজ " + bn(page), String(page)));
      }
      if (pageCopies[index] > 4) {
        const current = new Option("প্রিন্ট পেজ " + bn(pageCopies[index]), String(pageCopies[index]), true, true);
        current.hidden = current.disabled = true;
        copySelect.add(current);
      }
      copySelect.value = String(pageCopies[index]);
      copySelect.addEventListener("change", () => {
        const next = Number(copySelect.value);
        pageCopies[index] = next;
        renderPageMapping();
        scheduleDraft();
      });
      copyCell.append(copySelect);
      copyRow.append(copySource, copyCell);
      body.append(copyRow);
    }
  });
}
function refreshPageMapping() {
  buildPrintSheet();
  const columns = paginatePrintSheet(document);
  if (!columns?.length) return;
  let count = 1;
  columns.forEach((column, i) => { if (column.children.length) count = i + 1; });
  pageMap = normalizedPageMap(count);
  for (const key of Object.keys(pageCopies)) {
    if (Number(key) >= Math.min(count, 2)) { delete pageCopies[key]; continue; }
    if (!Number.isInteger(pageCopies[key]) || pageCopies[key] < 1 || pageCopies[key] > printPageCapacity(count)) delete pageCopies[key];
  }
  renderPageMapping();
  sections.querySelectorAll(".source-page-marker").forEach(marker => marker.remove());
}
function applyPageMapping(columns) {
  if (!columns?.length) return;
  let count = 1;
  columns.forEach((column, i) => { if (column.children.length) count = i + 1; });
  const mapping = normalizedPageMap(count);
  const contents = columns.map(column => [...column.childNodes]);
  const copies = Object.entries(pageCopies).filter(([index, destination]) => Number(index) < count && destination > 0)
    .map(([index, destination]) => [destination, contents[Number(index)].map(node => node.cloneNode(true))]);
  const pages = columns[0].closest(".paper-pages");
  function ensureColumn(index) {
    while (columns.length <= index) {
    const page = pages.ownerDocument.createElement("div");
    page.className = "paper-page";
    for (let side = 0; side < 2; side++) {
      const column = pages.ownerDocument.createElement("div");
      column.className = "paper-column";
      page.append(column);
      columns.push(column);
    }
    pages.append(page);
    }
    return columns[index];
  }
  columns.forEach(column => column.replaceChildren());
  const jobs = mapping.map((destination, index) => [destination, contents[index]]).concat(copies);
  const starts = new Set(jobs.map(([destination]) => destination - 1));
  for (const [destination, nodes] of jobs) {
    let index = destination - 1;
    let column = ensureColumn(index);
    for (const node of nodes) {
      column.append(node);
      if (column.scrollHeight <= column.clientHeight + 1 || column.children.length <= 1) continue;
      node.remove();
      do { index++; } while (starts.has(index) || (columns[index]?.children.length || 0) > 0);
      column = ensureColumn(index);
      column.append(node);
    }
  }
}
byId("addSection").addEventListener("click", () => addSection(true));
byId("paperForm").addEventListener("submit", e => e.preventDefault());
byId("printPaper").addEventListener("click", () => {
  refreshPageMapping();
  buildPrintSheet();
  const printWindow = window.open("", "_blank");
  if (!printWindow) { window.print(); return; }
  const doc = printWindow.document;
  doc.documentElement.lang = "bn";
  doc.title = englishPaper?"Question Paper":"প্রশ্নপত্র";
  const style = doc.createElement("link");
  style.rel = "stylesheet";
  style.href = document.querySelector('link[href*="question-paper-builder.css"]').href;
  style.onload = async () => {
    await doc.fonts.load('12pt "Kalpurush"').catch(() => {});
    await doc.fonts.ready;
    applyPageMapping(paginatePrintSheet(doc));
    printWindow.focus();
    printWindow.print();
  };
  style.onerror = () => { printWindow.close(); window.print(); };
  doc.head.append(style);
  doc.body.append(doc.importNode(byId("printSheet"), true));
  printWindow.addEventListener("afterprint", () => printWindow.close(), { once: true });
});
window.addEventListener("beforeprint", () => {
  refreshPageMapping();
  buildPrintSheet();
  applyPageMapping(paginatePrintSheet(document));
});

const draftKey = "question-paper-builder-draft-v1";
const metaFields = ["institution", "exam", "year", "paperClass", "subject", "code", "duration", "total", "note"];
function setPrintFont(value) {
  const size = Math.max(10, Math.min(16, Math.round(Number(value) || 16)));
  byId("paperPrintFont").value = size;
  byId("paperPrintFontValue").value = bn(size) + " px";
  byId("printSheet").style.setProperty("--paper-print-font", size + "px");
}
byId("paperPrintFont").addEventListener("input", event => {
  setPrintFont(event.target.value);
  scheduleDraft();
});
let draftTimer;
let savedPaperId = "";
function collectDraft() {
    return {
      meta: Object.fromEntries(metaFields.map(id => [id, byId(id).value])),
      printFont: Number(byId("paperPrintFont").value),
      pageMap,
      pageCopies,
      sections: [...sections.children].map(section => ({
        letter: section.querySelector(".section-letter").value,
        name: section.querySelector(".section-name").value,
        instruction: section.querySelector(".section-instruction").value,
        marks: section.querySelector(".section-marks").value,
        factors: [section.querySelector(".factor-one").value, section.querySelector(".factor-two").value],
        creative: section.querySelector(".section-creative").checked,
        questions: [...section.querySelectorAll(".question-row")].map(row => ({
          text: row.querySelector(".question-text").value,
          mark: row.querySelector(".mark").value,
          creative: row.querySelector(".creative-check").checked,
          passage: row.dataset.passage==="true",
          stimulus: row.querySelector(".stimulus").value,
          rich: row._rich || {},
          richAlign: row._richAlign || {},
          regularSubquestions: [...row.querySelectorAll(".extra-subquestion")].map(sub => ({
            text: sub.querySelector("textarea").value,
            mark: sub.querySelector(".sub-mark").value
          })),
          subquestions: [...row.querySelectorAll(".creative-fields .subquestion")].map(sub => ({
            text: sub.querySelector("textarea").value,
            mark: sub.querySelector(".sub-mark").value
          }))
        }))
      }))
    };
}
function saveDraft() {
  clearTimeout(draftTimer);
  try {
    localStorage.setItem(draftKey, JSON.stringify({ ...collectDraft(), savedPaperId }));
  } catch {
    // Browser storage may be unavailable.
  }
}
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { refreshPageMapping(); saveDraft(); }, 400);
}
function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
    return restorePaper(draft);
  } catch { return false; }
}
function restorePaper(draft) {
  try {
    if (!draft || !Array.isArray(draft.sections)) return false;
    setPrintFont(draft.printFont);
    savedPaperId = typeof draft.savedPaperId === "string" ? draft.savedPaperId : "";
    if (Array.isArray(draft.pageMap)) pageMap = draft.pageMap;
    pageCopies = draft.pageCopies && typeof draft.pageCopies === "object" ? { ...draft.pageCopies } :
      Number(draft.pageCopyDestination) ? { 0: Number(draft.pageCopyDestination) } : {};
    for (const id of metaFields) if (typeof draft.meta?.[id] === "string") byId(id).value = draft.meta[id];
    sections.replaceChildren();
    for (const data of draft.sections) {
      const section = addSection();
      section.querySelector(".section-letter").value = data.letter || "";
      section.querySelector(".section-name").value = data.name || "";
      section.querySelector(".section-instruction").value = data.instruction || "";
      section._refreshInstruction();
      restoreSectionMarks(section, data.marks);
      if (Array.isArray(data.factors)) {
        section.querySelector(".factor-one").value = data.factors[0] || "";
        section.querySelector(".factor-two").value = data.factors[1] || "";
        updateSectionMarks(section);
      }
      const creative = typeof data.creative === "boolean" ? data.creative : (data.questions || []).some(question => question.creative);
      section.querySelector(".section-creative").checked = creative;
      section.querySelector(".questions").replaceChildren();
      for (const question of Array.isArray(data.questions) ? data.questions : []) {
        const row = addQuestion(section);
        const field = row.querySelector(".question-text");
        field.value = question.text || "";
        row.querySelector(".mark").value = question.mark || "";
        row.querySelector(".stimulus").value = question.stimulus || "";
        const creativeSubs=row.querySelector(".subquestions");
        for(let i=4;i<(question.subquestions?.length || 0);i++){
          const sub=createExtraCreativeSub(row);
          sub.firstElementChild.textContent=subLetter(i);
          creativeSubs.append(sub);
        }
        row.querySelectorAll(".creative-fields .subquestion").forEach((sub, i) => {
          sub.querySelector("textarea").value = question.subquestions?.[i]?.text || "";
          sub.querySelector(".sub-mark").value = question.subquestions?.[i]?.mark || "";
        });
        for (const data of Array.isArray(question.regularSubquestions) ? question.regularSubquestions : []) {
          const sub = addRegularSubquestion(row);
          sub.querySelector("textarea").value = data.text || "";
          sub.querySelector(".sub-mark").value = data.mark || "";
          grow(sub.querySelector("textarea"));
        }
        setCreativeMode(row, typeof question.creative==="boolean"?question.creative:creative, false);
        if(question.passage)setPassageMode(row,true,question.subquestions?.length || 1);
        row._restoreRich(question.rich,question.richAlign);
        grow(field);
      }
    }
    syncPaperLanguage();
    return true;
  } catch { return false; }
}
if (!restoreDraft()) addSection();
syncPaperLanguage();
byId("institution").addEventListener("input",syncPaperLanguage);
refreshPageMapping();
function resizeVisibleQuestions() {
  sections.querySelectorAll("textarea").forEach(grow);
}
let previousFormWidth = 0;
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    if (width !== previousFormWidth) {
      previousFormWidth = width;
      requestAnimationFrame(resizeVisibleQuestions);
    }
  }).observe(byId("paperForm"));
} else {
  window.addEventListener("resize", resizeVisibleQuestions);
}
document.fonts?.ready.then(() => { resizeVisibleQuestions(); refreshPageMapping(); });
byId("paperForm").addEventListener("input", scheduleDraft);
byId("paperForm").addEventListener("click", event => {
  if (event.target.closest("button")) scheduleDraft();
});
window.addEventListener("pagehide", saveDraft);

let paperStorage;
const paperMessage = byId("paperSaveMessage");
const savedPaperList = byId("savedPaperList");
async function loadPaperStorage() {
  if (!paperStorage) paperStorage = await import("./question-paper-form-storage.js?v=20261227-list2");
  return paperStorage;
}
async function refreshSavedPapers() {
  savedPaperList.textContent = "সংরক্ষিত প্রশ্নপত্র লোড হচ্ছে…";
  try {
    const storage = await loadPaperStorage();
    const papers = await storage.listPapers();
    savedPaperList.replaceChildren();
    if (!papers.length) {
      savedPaperList.textContent = "এখনো কোনো প্রশ্নপত্র সংরক্ষিত নেই।";
      return;
    }
    for (const paper of papers) {
      const row = document.createElement("div");
      row.className = "saved-paper-row";
      const label = document.createElement("span");
      label.textContent = ["institution", "exam", "year", "subject"].map(id => paper.draft.meta?.[id]).filter(Boolean).join(" · ") || "নামহীন প্রশ্নপত্র";
      const author = paper.createdBy?.name || paper.createdBy?.email || "উল্লেখ নেই";
      label.textContent += " · প্রণেতা: " + author;
      const actions = document.createElement("div");
      actions.className = "saved-paper-row-actions";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "secondary";
      open.textContent = "খুলুন";
      open.addEventListener("click", () => {
        if (!window.confirm("বর্তমান ফর্মের জায়গায় এই প্রশ্নপত্র খুলবেন?")) return;
        if (!restorePaper({ ...paper.draft, savedPaperId: paper.id })) return;
        refreshPageMapping();
        resizeVisibleQuestions();
        saveDraft();
        paperMessage.textContent = "প্রশ্নপত্র খোলা হয়েছে।";
        byId("paperForm").scrollIntoView({ block: "start", behavior: "smooth" });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = "মুছুন";
      remove.addEventListener("click", async () => {
        if (!window.confirm("এই প্রশ্নপত্রটি ডাটাবেস থেকে মুছে ফেলবেন?")) return;
        remove.disabled = true;
        try {
          const storage = await loadPaperStorage();
          await storage.deletePaper(paper.id);
          if (savedPaperId === paper.id) savedPaperId = "";
          saveDraft();
          paperMessage.textContent = "প্রশ্নপত্র মুছে ফেলা হয়েছে।";
          await refreshSavedPapers();
        } catch (error) {
          paperMessage.textContent = "প্রশ্নপত্র মুছে ফেলা হয়নি। " + (error.message || "আবার চেষ্টা করুন।");
          remove.disabled = false;
        }
      });
      actions.append(open, remove);
      row.append(label, actions);
      savedPaperList.append(row);
    }
  } catch (error) {
    savedPaperList.textContent = "সংরক্ষিত তালিকা লোড হয়নি। " + (error.message || "");
  }
}
byId("savePaper").addEventListener("click", async () => {
  const button = byId("savePaper");
  button.disabled = true;
  paperMessage.textContent = "সংরক্ষণ হচ্ছে…";
  try {
    const draft = collectDraft();
    if (new TextEncoder().encode(JSON.stringify(draft)).length > 1000000) {
      throw new Error("প্রশ্নপত্রের তথ্য অনেক বড় হয়েছে। কয়েকটি ছবি সরিয়ে বা ছোট করে আবার চেষ্টা করুন।");
    }
    const storage = await loadPaperStorage();
    savedPaperId = await storage.savePaper(draft, savedPaperId);
    saveDraft();
    paperMessage.textContent = "প্রশ্নপত্র ডাটাবেসে সংরক্ষিত হয়েছে।";
    await refreshSavedPapers();
  } catch (error) {
    paperMessage.textContent = "ডাটাবেসে সংরক্ষণ হয়নি। " + (error.message || "আবার চেষ্টা করুন।");
  } finally { button.disabled = false; }
});
function clearPaperForm(keepSavedId) {
  const id=keepSavedId?savedPaperId:"";
  const meta = Object.fromEntries(metaFields.map(id => [id, id === "institution" ? byId(id).value : id === "note" ? (englishPaper?defaultNoteEn:defaultNoteBn) : ""]));
  restorePaper({ meta, sections: [], savedPaperId:id });
  savedPaperId = id;
  pageMap = [];
  pageCopies = {};
  addSection();
  refreshPageMapping();
  saveDraft();
  paperMessage.textContent = "";
}
byId("resetPaper").addEventListener("click",()=>{
  if(!window.confirm("বর্তমান ফর্মের ইনপুট খালি করবেন? সংরক্ষিত প্রশ্নপত্র ডাটাবেসে অপরিবর্তিত থাকবে।"))return;
  clearPaperForm(true);
});
byId("newPaper").addEventListener("click", () => {
  if (!window.confirm("বর্তমান ফর্ম খালি করে নতুন প্রশ্নপত্র শুরু করবেন?")) return;
  clearPaperForm(false);
});
refreshSavedPapers();
