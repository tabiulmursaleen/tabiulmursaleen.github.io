(() => {
  const host = document.getElementById("newsArchive");
  if (!host) return;

  const sources = [
    { id: "daily-campus", title: "দ্য ডেইলি ক্যাম্পাস", homepage: "https://thedailycampus.com/", logo: "https://files.thedailycampus.com/images/logo.svg" },
    { id: "dainik-shiksha", title: "দৈনিক শিক্ষা", homepage: "https://www.dainikshiksha.com/", logo: "https://www.dainikshiksha.com/assets/img/header-logo.png" },
    { id: "shiksha-barta", title: "শিক্ষাবার্তা", homepage: "https://shikshabarta.com/", logo: "https://shikshabarta.com/wp-content/uploads/2024/10/shikshabarta-logo.jpg" }
  ];

  function isArticle(sourceId, rawUrl) {
    try {
      const url = new URL(rawUrl);
      const parts = url.pathname.split("/").filter(Boolean);
      if (sourceId === "daily-campus") {
        return url.hostname.toLowerCase() === "thedailycampus.com"
          && parts.length >= 2
          && parts[0].toLowerCase() !== "section"
          && /^\d+$/.test(parts[parts.length - 1]);
      }
      if (sourceId === "dainik-shiksha") return /-\d+$/.test(parts.at(-1) || "");
      if (sourceId === "shiksha-barta") return /^\d+$/.test(parts.at(-1) || "");
      return false;
    } catch {
      return false;
    }
  }

  function timestamp(item) {
    const value = Date.parse(String(item?.publishedAt || ""));
    return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
  }

  function dateLabel(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const zone = "Asia/Dhaka";
    const getDayParts = (value) => new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(value).reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = Number(part.value);
      return result;
    }, {});
    const publishedParts = getDayParts(date);
    const todayParts = getDayParts(new Date());
    const dayNumber = (parts) => Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000;
    const difference = dayNumber(todayParts) - dayNumber(publishedParts);
    const day = difference === 0
      ? "আজ"
      : difference === 1
        ? "গতকাল"
        : new Intl.DateTimeFormat("bn-BD", {
            timeZone: zone, day: "2-digit", month: "long"
          }).format(date);
    const time = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: true
    }).format(date).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
    return `${day} · ${time}`;
  }
  function renderSource(source, dataSource) {
    const section = document.createElement("section");
    section.className = `news-archive-source news-archive-source--${source.id}`;
    const heading = document.createElement("h3");
    heading.setAttribute("aria-label", source.title);
    const logo = document.createElement("img");
    logo.className = "news-archive-source-logo";
    logo.src = source.logo;
    logo.alt = source.title;
    logo.title = source.title;
    logo.loading = "lazy";
    logo.decoding = "async";
    const logoLink = document.createElement("a");
    logoLink.className = "news-archive-source-logo-link";
    logoLink.href = source.homepage;
    logoLink.target = "_blank";
    logoLink.rel = "noopener noreferrer";
    logoLink.setAttribute("aria-label", `${source.title} হোম পেজ`);
    logoLink.title = `${source.title} হোম পেজ`;
    logo.addEventListener("error", () => {
      const fallback = document.createElement("span");
      fallback.textContent = source.title;
      logoLink.replaceChildren(fallback);
    }, { once: true });
    logoLink.append(logo);
    heading.append(logoLink);
    section.append(heading);

    const candidates = Array.isArray(dataSource?.candidates) && dataSource.candidates.length
      ? dataSource.candidates
      : Array.isArray(dataSource?.items) ? dataSource.items : [];
    const seen = new Set();
    const items = candidates
      .filter((item) => item?.title && isArticle(source.id, item.url))
      .filter((item) => {
        if (seen.has(item.url)) return false;
        seen.add(item.url);
        return true;
      })
      .sort((a, b) => timestamp(b) - timestamp(a))
      .slice(0, source.id === "daily-campus" ? 19 : source.id === "dainik-shiksha" ? 12 : 15);

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "news-archive-empty-source";
      empty.textContent = "এই উৎসের শিরোনাম আপডেট হলে এখানে দেখা যাবে।";
      section.append(empty);
      return section;
    }

    const list = document.createElement("ol");
    list.className = "news-archive-list";
    items.forEach((item) => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = String(item.title).trim();
      const time = document.createElement("time");
      time.className = "news-archive-time";
      time.textContent = dateLabel(item.publishedAt);
      if (item.publishedAt && !Number.isNaN(new Date(item.publishedAt).getTime())) {
        time.dateTime = new Date(item.publishedAt).toISOString();
      }
      row.append(link);
      if (time.textContent) row.append(time);
      list.append(row);
    });
    section.append(list);
    return section;
  }

  fetch(`news-headlines.json?t=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      const dataSources = Array.isArray(data?.sources) ? data.sources : [];
      host.replaceChildren(...sources.map((source) => {
        const found = dataSources.find((item) => item.id === source.id);
        return renderSource(source, found);
      }));
    })
    .catch((error) => {
      console.error("সংবাদ শিরোনাম লোড হয়নি:", error);
      const message = document.createElement("p");
      message.className = "news-archive-status";
      message.textContent = "সংবাদ শিরোনাম এখন লোড করা যাচ্ছে না। পরে আবার দেখুন।";
      host.replaceChildren(message);
    });
})();
