(() => {
  const target = document.getElementById("homeHeadlinesContent");
  if (!target) return;

  function animateHeadlinesTitle() {
    const title = document.getElementById("homeHeadlinesTitle");
    if (!title || title.dataset.animated === "true") return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const text = title.textContent || "";
    const segments = typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter("bn", { granularity: "grapheme" }).segment(text), (part) => part.segment)
      : Array.from(text);
    title.dataset.animated = "true";

    const staggerMs = 55;
    const entranceMs = 780;
    const holdMs = 1450;
    const fadeMs = 520;
    const pauseMs = 220;
    const entranceWaveMs = entranceMs + Math.max(0, segments.length - 1) * staggerMs;

    function playCycle() {
      const fragment = document.createDocumentFragment();
      segments.forEach((segment, index) => {
        const letter = document.createElement("span");
        letter.className = "home-heading-letter";
        letter.style.setProperty("--letter-index", index);
        letter.textContent = segment;
        fragment.append(letter);
      });
      title.replaceChildren(fragment);
      title.classList.remove("is-fading");
      window.setTimeout(() => {
        title.classList.add("is-fading");
        window.setTimeout(playCycle, fadeMs + pauseMs);
      }, entranceWaveMs + holdMs);
    }

    playCycle();
  }

  animateHeadlinesTitle();

  const dateCard = document.getElementById("homeDateCard");
  const dateCardFront = document.getElementById("homeDateCardFront");
  const dateCardBack = document.getElementById("homeDateCardBack");
  const bengaliMonths = ["বৈশাখ", "জ্যৈষ্ঠ", "আষাঢ়", "শ্রাবণ", "ভাদ্র", "আশ্বিন", "কার্তিক", "অগ্রহায়ণ", "পৌষ", "মাঘ", "ফাল্গুন", "চৈত্র"];
  const dateValues = [];
  let currentDateValue = 0;
  let frontDateValue = 0;
  let backDateValue = 1;

  function showDateValue(face, index) {
    if (!face || !dateValues[index]) return;
    const value = face.querySelector(".home-date-card-value");
    value.textContent = dateValues[index].value;
  }

  function updateLocalDateTime() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka", day: "numeric", month: "numeric", year: "numeric"
    }).formatToParts(now).reduce((result, part) => (result[part.type] = part.value, result), {});
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const gregorianDate = new Date(Date.UTC(year, month - 1, day));
    const bengaliStartYear = month < 4 || (month === 4 && day < 14) ? year - 1 : year;
    const start = Date.UTC(bengaliStartYear, 3, 14);
    let remainingDays = Math.floor((gregorianDate.getTime() - start) / 86400000);
    const monthLengths = [31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30, 30];
    if (new Date(Date.UTC(bengaliStartYear + 1, 1, 29)).getUTCDate() === 29) monthLengths[10] = 31;
    let bengaliMonth = 0;
    while (remainingDays >= monthLengths[bengaliMonth] && bengaliMonth < 11) {
      remainingDays -= monthLengths[bengaliMonth++];
    }
    const bengaliYear = bengaliStartYear - 593;

    const gregorianDateParts = new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka", day: "numeric", month: "long", year: "numeric"
    }).formatToParts(now).reduce((result, part) => (result[part.type] = part.value, result), {});
    const english = `${gregorianDateParts.day} ${gregorianDateParts.month} ${gregorianDateParts.year} ইং`;
    const bangla = `${new Intl.NumberFormat("bn-BD").format(remainingDays + 1)} ${bengaliMonths[bengaliMonth]} ${new Intl.NumberFormat("bn-BD", { useGrouping: false }).format(bengaliYear)} বাং`;
    const timeParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(now).reduce((result, part) => (result[part.type] = part.value, result), {});
    const hour24 = Number(timeParts.hour);
    const hour12 = hour24 % 12 || 12;
    const dayPeriod = hour24 < 4 ? "রাত" : hour24 < 6 ? "ভোর" : hour24 < 12 ? "সকাল" : hour24 < 15 ? "দুপুর" : hour24 < 18 ? "বিকাল" : hour24 < 20 ? "সন্ধ্যা" : "রাত";
    const banglaNumber = new Intl.NumberFormat("bn-BD");
    const time = `${dayPeriod} ${banglaNumber.format(hour12)}:${banglaNumber.format(Number(timeParts.minute)).padStart(2, "০")}`;
    dateValues.splice(0, dateValues.length,
      { value: bangla },
      { value: english },
      { value: time }
    );
    showDateValue(dateCardFront, frontDateValue);
    showDateValue(dateCardBack, backDateValue);
  }

  function rotateDateCard() {
    if (!dateCard || !dateCardFront || !dateCardBack || dateValues.length < 3) return;
    dateCard.classList.add("is-turning");
    window.setTimeout(() => dateCard.classList.remove("is-turning"), 950);
    currentDateValue = (currentDateValue + 1) % dateValues.length;
    if (dateCard.classList.contains("is-flipped")) {
      frontDateValue = currentDateValue;
      showDateValue(dateCardFront, frontDateValue);
      dateCard.classList.remove("is-flipped");
    } else {
      backDateValue = currentDateValue;
      showDateValue(dateCardBack, backDateValue);
      dateCard.classList.add("is-flipped");
    }
  }

  const fallbackSources = [
    { id: "daily-campus", name: "দ্য ডেইলি ক্যাম্পাসের খবর", url: "https://thedailycampus.com/", logo: "https://files.thedailycampus.com/images/logo.svg" },
    { id: "dainik-shiksha", name: "দৈনিক শিক্ষার খবর", url: "https://www.dainikshiksha.com/", logo: "https://www.dainikshiksha.com/assets/img/header-logo.png" },
    { id: "shiksha-barta", name: "শিক্ষাবার্তার খবর", url: "https://shikshabarta.com/", logo: "https://shikshabarta.com/wp-content/uploads/2024/10/shikshabarta-logo.jpg" }
  ];

  function safeArticleUrl(value, homepage) {
    try {
      const url = new URL(value, homepage);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function isHeadlineArticle(sourceId, value) {
    if (sourceId !== "daily-campus") return true;
    try {
      const url = new URL(value);
      const parts = url.pathname.split("/").filter(Boolean);
      return url.hostname.toLowerCase() === "thedailycampus.com"
        && parts.length >= 2
        && parts[0].toLowerCase() !== "section"
        && /^\d+$/.test(parts[parts.length - 1]);
    } catch {
      return false;
    }
  }

  function formatPublishedAt(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    const zone = "Asia/Dhaka";
    const dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(parsed).reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = Number(part.value);
      return result;
    }, {});
    const todayParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date()).reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = Number(part.value);
      return result;
    }, {});
    const dayNumber = (parts) => Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000;
    const dayDifference = dayNumber(todayParts) - dayNumber(dateParts);
    const date = dayDifference === 0
      ? "আজ"
      : dayDifference === 1
        ? "গতকাল"
        : new Intl.DateTimeFormat("bn-BD", {
            timeZone: zone, day: "2-digit", month: "long"
          }).format(parsed);
    const time = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: true
    }).format(parsed).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
    return `${date}\n${time}`;
  }

  function publicationTimestamp(item) {
    const timestamp = Date.parse(String(item?.publishedAt || ""));
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
  }

  function render(data) {
    const oldMore = target.closest(".home-headlines")?.nextElementSibling;
    if (oldMore?.classList.contains("home-news-more")) oldMore.remove();
    const dataSources = Array.isArray(data?.sources) ? data.sources : [];
    const groups = fallbackSources.map((fallback) => {
      const found = dataSources.find((source) => source.id === fallback.id) || {};
      const validItems = Array.isArray(found.items)
        ? found.items.filter((item) => isHeadlineArticle(fallback.id, item?.url)).slice()
        : [];
      const newsLimit = 5;
      const items = ["daily-campus", "dainik-shiksha"].includes(fallback.id)
        ? validItems.sort((left, right) => publicationTimestamp(right) - publicationTimestamp(left)).slice(0, newsLimit)
        : validItems.sort((left, right) => {
            const leftTime = publicationTimestamp(left);
            const rightTime = publicationTimestamp(right);
            return leftTime === rightTime ? 0 : rightTime > leftTime ? 1 : -1;
          }).slice(0, 5);
      return { ...fallback, items };
    });
    const fragment = document.createDocumentFragment();
    let totalItems = 0;

    groups.forEach((source) => {
      const section = document.createElement("section");
      section.className = `home-news-source home-news-source--${source.id}`;

      if (!source.items.length) return;
      totalItems += source.items.length;
      const sourceTitle = document.createElement("h3");
      sourceTitle.className = "home-news-source-title";
      const logo = document.createElement("img");
      logo.className = "home-news-source-logo";
      logo.src = source.logo;
      logo.alt = source.name;
      logo.title = source.name;
      logo.loading = "lazy";
      logo.decoding = "async";
      logo.addEventListener("error", () => {
        const fallback = document.createElement("span");
        fallback.textContent = source.name;
        sourceTitle.replaceChildren(fallback);
      }, { once: true });
      sourceTitle.append(logo);
      section.append(sourceTitle);
      const list = document.createElement("ol");
      list.className = "home-news-list";
      source.items.forEach((item) => {
        const href = safeArticleUrl(item.url, source.url);
        const title = String(item.title || "").trim();
        if (!href || !title) return;
        const row = document.createElement("li");
        row.className = "home-news-item";
        const link = document.createElement("a");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = title;
        link.title = title;
        row.append(link);
        const publishedAt = formatPublishedAt(item.publishedAt);
        if (publishedAt) {
          const time = document.createElement("time");
          time.className = "home-news-published";
          time.textContent = publishedAt;
          if (!Number.isNaN(new Date(item.publishedAt).getTime())) time.dateTime = new Date(item.publishedAt).toISOString();
          row.append(time);
        }
        list.append(row);
      });
      if (list.children.length) section.append(list);
      fragment.append(section);
    });

    target.replaceChildren(fragment);
    if (!totalItems) {
      const message = document.createElement("p");
      message.className = "home-headlines-empty";
      message.textContent = "এই মুহূর্তে শিরোনাম পাওয়া যাচ্ছে না। পরে আবার দেখুন।";
      target.append(message);
    } else {
      const more = document.createElement("a");
      more.className = "home-news-more";
      more.href = "news.html";
      more.textContent = "আরও সংবাদ দেখুন →";
      target.closest(".home-headlines").after(more);
    }
  }

  async function loadHeadlines() {
    try {
      const response = await fetch(`news-headlines.json?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`News feed cache returned ${response.status}`);
      render(await response.json());
    } catch (error) {
      console.warn("সর্বশেষ সংবাদ শিরোনাম লোড করা যায়নি।", error);
      if (!target.querySelector(".home-news-list")) {
        target.replaceChildren();
        const message = document.createElement("p");
        message.className = "home-headlines-empty";
        message.textContent = "এই মুহূর্তে শিরোনাম পাওয়া যাচ্ছে না। পরে আবার দেখুন।";
        target.append(message);
      }
    }
  }

  updateLocalDateTime();
  window.setInterval(updateLocalDateTime, 30 * 1000);
  window.setInterval(rotateDateCard, 3 * 1000);
  loadHeadlines();
  window.setInterval(loadHeadlines, 5 * 60 * 1000);
})();
