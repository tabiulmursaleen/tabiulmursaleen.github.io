(() => {
  const target = document.getElementById("homeHeadlinesContent");
  if (!target) return;

  const fallbackSources = [
    { id: "daily-campus", name: "দ্য ডেইলি ক্যাম্পাস", url: "https://thedailycampus.com/" },
    { id: "dainik-shiksha", name: "দৈনিক শিক্ষা", url: "https://www.dainikshiksha.com/" },
    { id: "shiksha-barta", name: "শিক্ষাবার্তা", url: "https://shikshabarta.com/" }
  ];

  function safeArticleUrl(value, homepage) {
    try {
      const url = new URL(value, homepage);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function render(data) {
    const dataSources = Array.isArray(data?.sources) ? data.sources : [];
    const groups = fallbackSources.map((fallback) => {
      const found = dataSources.find((source) => source.id === fallback.id) || {};
      const items = Array.isArray(found.items) ? found.items.slice(0, 5) : [];
      return { ...fallback, items };
    });
    const fragment = document.createDocumentFragment();
    let totalItems = 0;

    groups.forEach((source) => {
      const section = document.createElement("section");
      section.className = "home-news-source";
      const heading = document.createElement("h3");
      heading.className = "home-news-source-title";
      heading.textContent = source.name;
      section.append(heading);

      if (!source.items.length) return;
      totalItems += source.items.length;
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

  loadHeadlines();
  window.setInterval(loadHeadlines, 15 * 60 * 1000);
})();
