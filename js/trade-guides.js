import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { IT_SUPPORT_3_STARTER } from "./trade-guide-seed.js";

const classSelect = document.getElementById("guideClass");
const paperSelect = document.getElementById("guidePaper");
const result = document.getElementById("guideResult");
const paperMap = { নবম: ["১", "২"], দশম: ["৩", "৪"] };
let publishedGuides = [];
let loadFailed = false;

const node = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

function normalizedImageUrl(raw) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return "";
    const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get("id");
    return ["drive.google.com", "docs.google.com"].includes(url.hostname) && fileId
      ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`
      : url.href;
  } catch { return ""; }
}

function guideForSelection() {
  const className = classSelect.value;
  const paper = paperSelect.value;
  if (!className || !paper) return [];
  const matches = publishedGuides.filter((item) => item.className === className && item.paper === paper);
  if (matches.length) return matches;
  return className === IT_SUPPORT_3_STARTER.className && paper === IT_SUPPORT_3_STARTER.paper
    ? [{ ...IT_SUPPORT_3_STARTER, id: "starter", authorName: "প্রাথমিক সূচি" }]
    : [];
}

function renderGuide() {
  result.replaceChildren();
  if (!classSelect.value || !paperSelect.value) {
    result.append(node("p", "community-status", "গাইড দেখতে শ্রেণি ও ট্রেড–পত্র নির্বাচন করুন।"));
    return;
  }

  const guides = guideForSelection();
  if (!guides.length) {
    const empty = node("div", "trade-guide-empty");
    empty.append(node("strong", "", `${classSelect.value} শ্রেণি · আইটি সাপোর্ট–${paperSelect.value}`));
    empty.append(node("br"));
    empty.append(document.createTextNode(loadFailed
      ? "প্রকাশিত গাইড লোড হয়নি। পরে আবার চেষ্টা করুন।"
      : "এই পত্রের কোনো প্রকাশিত গাইড এখনো নেই।"));
    result.append(empty);
    return;
  }

  guides.forEach((guide, guideIndex) => {
    const article = node("article", "trade-guide-card");
    article.append(node("h2", "", guide.title || `${guide.subject || "আইটি সাপোর্ট"}–${guide.paper}`));
    article.append(node("p", "trade-guide-meta", `${guide.className} শ্রেণি · ${guide.subject || "আইটি সাপোর্ট"} · ${guide.paper} পত্র${guide.authorName ? ` · ${guide.authorName}` : ""}`));
    const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
    if (!chapters.length) {
      article.append(node("p", "community-status", "এই গাইডে এখনো কোনো অধ্যায় যোগ করা হয়নি।"));
      result.append(article);
      return;
    }

    const toc = node("nav", "trade-guide-toc");
    toc.setAttribute("aria-label", "সূচিপত্র");
    toc.append(node("strong", "", "সূচিপত্র"));
    const list = node("ol");
    chapters.forEach((chapter, index) => {
      if (!chapter?.title) return;
      const item = node("li");
      const link = node("a", "", chapter.title);
      link.href = `#guide-${guide.id || guideIndex}-chapter-${index}`;
      item.append(link);
      list.append(item);
    });
    toc.append(list);
    article.append(toc);

    chapters.forEach((chapter, chapterIndex) => {
      if (!chapter?.title) return;
      const chapterSection = node("section", "trade-guide-chapter");
      chapterSection.id = `guide-${guide.id || guideIndex}-chapter-${chapterIndex}`;
      chapterSection.append(node("h3", "", chapter.title));
      const topics = Array.isArray(chapter.topics) ? chapter.topics : [];
      if (!topics.length) chapterSection.append(node("p", "trade-guide-no-topics", "এই অধ্যায়ে এখনো টপিক যোগ করা হয়নি।"));
      topics.forEach((topic) => {
        if (!topic?.title) return;
        const topicCard = node("article", "trade-guide-topic");
        const title = node("h4", "trade-guide-topic-title");
        if (topic.important) title.append(node("span", "trade-guide-star", "★"));
        title.append(document.createTextNode(topic.title));
        topicCard.append(title);
        if (topic.group) topicCard.append(node("span", "trade-guide-group", topic.group));
        if (topic.content) topicCard.append(node("p", "trade-guide-topic-content", topic.content));
        const imageUrl = normalizedImageUrl(topic.imageUrl);
        if (imageUrl) {
          const image = document.createElement("img");
          image.className = "trade-guide-topic-image";
          image.src = imageUrl;
          image.alt = topic.title;
          image.loading = "lazy";
          topicCard.append(image);
        }
        chapterSection.append(topicCard);
      });
      article.append(chapterSection);
    });
    result.append(article);
  });
}

classSelect.addEventListener("change", () => {
  const papers = paperMap[classSelect.value] || [];
  paperSelect.replaceChildren(new Option(papers.length ? "ট্রেড–পত্র নির্বাচন করুন" : "আগে শ্রেণি নির্বাচন করুন", ""));
  papers.forEach((paper) => paperSelect.add(new Option(`আইটি সাপোর্ট–${paper}`, paper)));
  paperSelect.disabled = papers.length === 0;
  renderGuide();
});
paperSelect.addEventListener("change", renderGuide);

try {
  const snapshot = await getDocs(query(collection(db, "tradeGuides"), where("published", "==", true)));
  publishedGuides = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }));
} catch (error) {
  loadFailed = true;
  console.error("প্রকাশিত কারিগরি গাইড লোড হয়নি:", error);
}
renderGuide();
