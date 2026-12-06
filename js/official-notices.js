(() => {
  const host = document.getElementById("officialNoticeArchive");
  if (!host) return;

  const sources = [
    {
      id: "techedu",
      title: "কারিগরি শিক্ষা অধিদপ্তর",
      logo: "https://dter.teletalk.com.bd/images/dter_logo.png",
      noticesUrl: "https://techedu.gov.bd/pages/go-ultimates",
      homeUrl: "https://techedu.gov.bd/"
    },
    {
      id: "bteb",
      title: "কারিগরি শিক্ষা বোর্ড",
      logo: "https://btebesheba.gov.bd/btebapp/r/portal/files/static/v20/bteb_logo.jpg",
      noticesUrl: "https://bteb.gov.bd/pages/notices/",
      homeUrl: "https://bteb.gov.bd/"
    }
  ];

  function fileLink(file) {
    const link = document.createElement("a");
    link.className = "official-archive-file";
    link.href = file.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = file.name || "ফাইল খুলুন";
    link.setAttribute("aria-label", `${file.name || "ফাইল"} খুলুন`);
    link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.75h7l4.25 4.3v12.2H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 3.75v4.5h4.25M8.5 13h8M8.5 16.5h8"/></svg>';
    return link;
  }

  function renderSource(source, notices) {
    const section = document.createElement("section");
    section.className = `official-archive-source official-archive-source-${source.id}`;
    const heading = document.createElement("div");
    heading.className = "official-archive-source-heading";
    const title = document.createElement("h3");
    if (source.noticesUrl) {
      const titleLink = document.createElement("a");
      titleLink.href = source.noticesUrl;
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
      titleLink.textContent = source.title;
      title.appendChild(titleLink);
    } else {
      title.textContent = source.title;
    }
    const logo = document.createElement("img");
    logo.className = "official-archive-source-logo";
    logo.src = source.logo;
    logo.alt = `${source.title} লোগো`;
    logo.loading = "lazy";
    logo.decoding = "async";
    logo.addEventListener("error", () => logo.remove(), { once: true });
    if (source.homeUrl) {
      const logoLink = document.createElement("a");
      logoLink.href = source.homeUrl;
      logoLink.target = "_blank";
      logoLink.rel = "noopener noreferrer";
      logoLink.title = `${source.title} হোম পেজ`;
      logoLink.setAttribute("aria-label", `${source.title} হোম পেজ`);
      logoLink.appendChild(logo);
      heading.append(title, logoLink);
    } else {
      heading.append(title, logo);
    }
    section.appendChild(heading);

    const valid = notices.filter((item) => item.sourceId === source.id && item.date && item.title);
    const dates = [...new Set(valid.map((item) => item.date))].sort((a, b) => b.localeCompare(a)).slice(0, 2);
    if (!dates.length) {
      const empty = document.createElement("p");
      empty.className = "official-archive-status";
      empty.textContent = "এই উৎসের নোটিশ পাওয়া যায়নি।";
      section.appendChild(empty);
      return section;
    }

    dates.forEach((date) => {
      const dateBlock = document.createElement("div");
      dateBlock.className = "official-archive-date-group";
      const dateHeading = document.createElement("h4");
      dateHeading.textContent = valid.find((item) => item.date === date)?.displayDate || date;
      dateBlock.appendChild(dateHeading);

      const list = document.createElement("ul");
      list.className = "official-archive-list";
      valid.filter((item) => item.date === date).forEach((item) => {
        const row = document.createElement("li");
        const link = document.createElement("a");
        link.className = "official-archive-title";
        link.href = item.noticeUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.title;
        row.appendChild(link);

        const files = Array.isArray(item.files) ? item.files.filter((file) => file?.url) : [];
        if (files.length) {
          const fileList = document.createElement("span");
          fileList.className = "official-archive-files";
          files.forEach((file) => fileList.appendChild(fileLink(file)));
          row.appendChild(fileList);
        }
        list.appendChild(row);
      });
      dateBlock.appendChild(list);
      section.appendChild(dateBlock);
    });
    return section;
  }

  fetch(`notices-today.json?v=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      const notices = Array.isArray(data.notices) ? data.notices : [];
      host.replaceChildren(...sources.map((source) => renderSource(source, notices)));
    })
    .catch((error) => {
      console.error("সরকারি নোটিশ লোড হয়নি:", error);
      const message = document.createElement("p");
      message.className = "official-archive-status";
      message.textContent = "নোটিশ এখন লোড করা যাচ্ছে না। পরে আবার দেখুন।";
      host.replaceChildren(message);
    });
})();
