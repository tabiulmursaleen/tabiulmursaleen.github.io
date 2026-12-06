(() => {
  const tableBody = document.getElementById("todayOfficialNotices");
  const moreButton = document.getElementById("showMoreOfficialNotices");
  if (!tableBody) return;

  const HOME_SOURCE_LIMIT = 5;
  const MOBILE_HOME_TOTAL_LIMIT = 15;
  const HOME_SOURCES = ["techedu", "bteb"];
  const mobileLayout = window.matchMedia("(max-width: 768px)");
  const sourceDetails = {
    techedu: { label: "কারিগরি শিক্ষা অধিদপ্তর", logo: "https://dter.teletalk.com.bd/images/dter_logo.png" },
    bteb: { label: "কারিগরি শিক্ষা বোর্ড", logo: "https://btebesheba.gov.bd/btebapp/r/portal/files/static/v20/bteb_logo.jpg" }
  };
  let notices = [];

  function makeFileIcon(file) {
    const link = document.createElement("a");
    link.className = "official-notice-file";
    link.href = file.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = file.name || "ফাইল খুলুন";
    link.setAttribute("aria-label", `${file.name || "ফাইল"} খুলুন`);
    link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.75h7l4.25 4.3v12.2H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 3.75v4.5h4.25M8.5 13h8M8.5 16.5h8"/></svg>';
    return link;
  }

  function render() {
    tableBody.replaceChildren();
    const currentItems = mobileLayout.matches
      ? notices
        .filter((notice) => HOME_SOURCES.includes(notice.sourceId))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .slice(0, MOBILE_HOME_TOTAL_LIMIT)
      : HOME_SOURCES
        .flatMap((sourceId) => notices
          .filter((notice) => notice.sourceId === sourceId)
          .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
          .slice(0, HOME_SOURCE_LIMIT))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    if (!currentItems.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "notice-table-status";
      cell.textContent = "অধিদপ্তর বা বোর্ডের কোনো নোটিশ পাওয়া যায়নি।";
      row.appendChild(cell);
      tableBody.appendChild(row);
    } else {
      currentItems.forEach((notice) => {
        const row = document.createElement("tr");
        const sourceCell = document.createElement("td");
        sourceCell.className = `official-notice-source official-notice-source-${notice.sourceId}`;
        const source = sourceDetails[notice.sourceId];
        if (source) {
          const sourceLogo = document.createElement("img");
          sourceLogo.className = "official-notice-source-logo";
          sourceLogo.src = source.logo;
          sourceLogo.alt = source.label;
          sourceLogo.title = source.label;
          sourceLogo.loading = "lazy";
          sourceLogo.decoding = "async";
          sourceLogo.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "official-notice-source-label";
            fallback.textContent = source.label;
            sourceLogo.replaceWith(fallback);
          }, { once: true });
          sourceCell.appendChild(sourceLogo);
        } else {
          sourceCell.textContent = notice.source || "";
        }

        const titleCell = document.createElement("td");
        titleCell.className = "official-notice-title";
        const titleLink = document.createElement("a");
        titleLink.href = notice.noticeUrl;
        titleLink.target = "_blank";
        titleLink.rel = "noopener noreferrer";
        titleLink.textContent = notice.title;
        titleCell.appendChild(titleLink);

        const dateCell = document.createElement("td");
        dateCell.className = "official-notice-date";
        dateCell.textContent = notice.displayDate || notice.date;

        const filesCell = document.createElement("td");
        filesCell.className = "official-notice-files";
        const attachments = Array.isArray(notice.files) ? notice.files.filter((file) => file?.url) : [];
        if (attachments.length) {
          attachments.forEach((file) => filesCell.appendChild(makeFileIcon(file)));
        }
        row.append(sourceCell, titleCell, dateCell, filesCell);
        tableBody.appendChild(row);
      });
    }

    if (moreButton) moreButton.hidden = notices.length === 0;
  }

  mobileLayout.addEventListener("change", render);

  fetch(`notices-today.json?v=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      notices = Array.isArray(data.notices) ? data.notices : [];
      render();
    })
    .catch((error) => {
      console.error("আজকের সরকারি নোটিশ লোড হয়নি:", error);
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "notice-table-status";
      cell.textContent = "আজকের নোটিশ এখন লোড করা যাচ্ছে না। পরে আবার দেখুন।";
      row.appendChild(cell);
      tableBody.replaceChildren(row);
      if (moreButton) moreButton.hidden = true;
    });
})();
