const editor = document.getElementById('documentBody');
const header = document.getElementById('paperHeader');
const draftKey = 'tabiul-pad-editor-draft-v1';

try {
  const savedDraft = JSON.parse(localStorage.getItem(draftKey) || 'null');
  if (savedDraft) {
    editor.innerHTML = savedDraft.html || '';
    if (savedDraft.fontSize) editor.style.fontSize = savedDraft.fontSize;
    if (savedDraft.fontControlSize) {
      const sizeSelect = document.getElementById('fontSize');
      const savedSize = String(Number.parseFloat(savedDraft.fontControlSize));
      if (Number.isFinite(Number(savedSize)) && ![...sizeSelect.options].some(option => option.value === savedSize)) {
        sizeSelect.add(new Option(savedSize, savedSize));
      }
      if (Number.isFinite(Number(savedSize))) sizeSelect.value = savedSize;
    }
    const showHeader = Boolean(savedDraft.showHeader);
    header.hidden = !showHeader;
    document.getElementById('showHeader').checked = showHeader;
    document.querySelector('.paper').classList.toggle('no-header', !showHeader);
  }
} catch {}

let draftSaveTimer;
function saveDraft() {
  try {
    localStorage.setItem(draftKey, JSON.stringify({
      html: editor.innerHTML,
      fontSize: editor.style.fontSize,
      fontControlSize: document.getElementById('fontSize').value,
      showHeader: !header.hidden,
      savedAt: new Date().toISOString()
    }));
  } catch {}
}
editor.addEventListener('input', () => {
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveDraft, 300);
});

let activeTableResize = null;
let resizeHoverCell = null;

function getTableColumns(table) {
  let colgroup = table.querySelector(':scope > colgroup');
  if (!colgroup) {
    colgroup = document.createElement('colgroup');
    const firstRow = table.rows[0];
    [...firstRow.cells].forEach(cell => {
      const col = document.createElement('col');
      col.style.width = `${cell.getBoundingClientRect().width}px`;
      colgroup.append(col);
    });
    table.insertBefore(colgroup, table.firstChild);
  }
  return [...colgroup.children];
}

editor.addEventListener('pointermove', event => {
  if (activeTableResize) {
    const resize = activeTableResize;
    if (resize.mode === 'column') {
      const width = Math.max(28, resize.startWidth + event.clientX - resize.startX);
      resize.cols[resize.columnIndex].style.width = `${width}px`;
      resize.table.style.width = `${Math.max(120, resize.startTableWidth + event.clientX - resize.startX)}px`;
    } else {
      resize.row.style.height = `${Math.max(24, resize.startHeight + event.clientY - resize.startY)}px`;
    }
    return;
  }

  const cell = event.target.closest('td,th');
  if (resizeHoverCell && resizeHoverCell !== cell) delete resizeHoverCell.dataset.resize;
  resizeHoverCell = cell && editor.contains(cell) ? cell : null;
  if (!resizeHoverCell) return;
  const rect = resizeHoverCell.getBoundingClientRect();
  const nearRight = rect.right - event.clientX <= 8;
  const nearBottom = rect.bottom - event.clientY <= 8;
  if (nearRight && nearBottom) {
    resizeHoverCell.dataset.resize = (rect.right - event.clientX) < (rect.bottom - event.clientY) ? 'column' : 'row';
  } else if (nearRight) resizeHoverCell.dataset.resize = 'column';
  else if (nearBottom) resizeHoverCell.dataset.resize = 'row';
  else delete resizeHoverCell.dataset.resize;
});

editor.addEventListener('pointerdown', event => {
  const cell = event.target.closest('td,th');
  const mode = cell?.dataset.resize;
  if (!cell || !mode || !editor.contains(cell) || event.button !== 0) return;
  const table = cell.closest('table');
  const rect = cell.getBoundingClientRect();
  const resize = { mode, table, startX: event.clientX, startY: event.clientY };
  if (mode === 'column') {
    resize.cols = getTableColumns(table);
    resize.columnIndex = cell.cellIndex;
    resize.startWidth = rect.width;
    resize.startTableWidth = table.getBoundingClientRect().width;
  } else {
    resize.row = cell.parentElement;
    resize.startHeight = resize.row.getBoundingClientRect().height;
  }
  activeTableResize = resize;
  document.body.classList.add('resizing-table');
  document.body.dataset.resizeMode = mode;
  cell.setPointerCapture(event.pointerId);
  event.preventDefault();
});

document.addEventListener('pointerup', () => {
  if (!activeTableResize) return;
  activeTableResize = null;
  document.body.classList.remove('resizing-table');
  delete document.body.dataset.resizeMode;
  if (resizeHoverCell) delete resizeHoverCell.dataset.resize;
  saveDraft();
});

document.querySelectorAll('[data-command]').forEach(button => {
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    editor.focus();
    document.execCommand(button.dataset.command, false, null);
    button.setAttribute('aria-pressed', document.queryCommandState(button.dataset.command));
  });
});

const insertTableButton = document.getElementById('insertTable');
const tableGridMenu = document.getElementById('tableGridMenu');
const tableGrid = document.getElementById('tableGrid');
const tableGridLabel = document.getElementById('tableGridLabel');
let hoveredGridCell = { rows: 0, columns: 0 };
for (let row = 1; row <= 8; row++) {
  for (let column = 1; column <= 10; column++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.dataset.rows = row;
    cell.dataset.columns = column;
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', `${row} সারি, ${column} কলাম`);
    cell.addEventListener('mouseenter', () => {
      hoveredGridCell = { rows: row, columns: column };
      tableGridLabel.textContent = `${row} × ${column} টেবিল`;
      tableGrid.querySelectorAll('button').forEach(button => {
        button.classList.toggle('active', Number(button.dataset.rows) <= row && Number(button.dataset.columns) <= column);
      });
    });
    cell.addEventListener('mousedown', event => event.preventDefault());
    cell.addEventListener('click', () => {
      insertTable(hoveredGridCell.rows || row, hoveredGridCell.columns || column);
    });
    tableGrid.append(cell);
  }
}
insertTableButton.addEventListener('mousedown', event => { event.preventDefault(); rememberEditorRange(); });
insertTableButton.addEventListener('click', () => {
  tableGridMenu.hidden = !tableGridMenu.hidden;
  insertTableButton.setAttribute('aria-expanded', String(!tableGridMenu.hidden));
  if (!tableGridMenu.hidden) tableGridLabel.textContent = 'সারি ও কলাম বাছুন';
});
function insertTable(rowCount, columnCount) {
  const tableRows = Array.from({ length: rowCount }, () =>
    `<tr>${'<td><br></td>'.repeat(columnCount)}</tr>`
  ).join('');
  editor.focus();
  const selection = window.getSelection();
  if (savedEditorRange && selection) {
    selection.removeAllRanges();
    selection.addRange(savedEditorRange);
  }
  document.execCommand('insertHTML', false, `<table border="1"><tbody>${tableRows}</tbody></table><p><br></p>`);
  savedEditorRange = null;
  tableGridMenu.hidden = true;
  insertTableButton.setAttribute('aria-expanded', 'false');
  saveDraft();
}

const fontSizeInput = document.getElementById('fontSize');
const fontSizeToggle = document.getElementById('fontSizeToggle');
const fontSizeMenu = document.getElementById('fontSizeMenu');
let savedEditorRange = null;
function rememberEditorRange() {
  const currentSelection = window.getSelection();
  savedEditorRange = currentSelection && currentSelection.rangeCount
    ? currentSelection.getRangeAt(0).cloneRange()
    : null;
}
fontSizeInput.addEventListener('mousedown', rememberEditorRange);
fontSizeToggle.addEventListener('mousedown', event => { event.preventDefault(); rememberEditorRange(); });
fontSizeToggle.addEventListener('click', () => {
  fontSizeMenu.hidden = !fontSizeMenu.hidden;
  fontSizeToggle.setAttribute('aria-expanded', String(!fontSizeMenu.hidden));
});
fontSizeMenu.querySelectorAll('[data-font-size]').forEach(option => {
  option.addEventListener('mousedown', event => event.preventDefault());
  option.addEventListener('click', () => {
    applyFontSize(option.dataset.fontSize);
    fontSizeMenu.hidden = true;
    fontSizeToggle.setAttribute('aria-expanded', 'false');
  });
});
fontSizeInput.addEventListener('dblclick', () => fontSizeInput.select());
function applyFontSize(rawSize) {
  editor.focus();
  const selection = window.getSelection();
  if (savedEditorRange && selection) {
    selection.removeAllRanges();
    selection.addRange(savedEditorRange);
  }
  const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
  const enteredSize = Number.parseFloat(rawSize);
  if (!Number.isFinite(enteredSize)) return;
  const newSize = `${Math.max(6, Math.min(72, enteredSize))}px`;
  const normalizedSize = String(Math.max(6, Math.min(72, enteredSize)));
  fontSizeInput.value = normalizedSize;
  if (range && !range.collapsed && editor.contains(range.commonAncestorContainer)) {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    const resizedSpans = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.reverse().forEach(node => {
      if (range.comparePoint(node, node.length) === -1 || range.comparePoint(node, 0) === 1) return;
      const start = range.startContainer === node ? range.startOffset : 0;
      const end = range.endContainer === node ? range.endOffset : node.length;
      if (end <= start) return;
      const fragmentRange = document.createRange();
      fragmentRange.setStart(node, start);
      fragmentRange.setEnd(node, end);
      const selectedText = fragmentRange.extractContents();
      const sizeSpan = document.createElement('span');
      sizeSpan.style.fontSize = newSize;
      sizeSpan.append(selectedText);
      fragmentRange.insertNode(sizeSpan);
      resizedSpans.push(sizeSpan);
    });
    if (resizedSpans.length) {
      const updatedRange = document.createRange();
      updatedRange.setStartBefore(resizedSpans[resizedSpans.length - 1]);
      updatedRange.setEndAfter(resizedSpans[0]);
      selection.removeAllRanges();
      selection.addRange(updatedRange);
    }
  } else {
    editor.style.fontSize = newSize;
  }
  savedEditorRange = null;
  saveDraft();
}
fontSizeInput.addEventListener('change', () => applyFontSize(fontSizeInput.value));
fontSizeInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    applyFontSize(fontSizeInput.value);
    fontSizeInput.blur();
  }
});
const lineSpacingToggle = document.getElementById('lineSpacingToggle');
const lineSpacingMenu = document.getElementById('lineSpacingMenu');
lineSpacingToggle.addEventListener('mousedown', event => { event.preventDefault(); rememberEditorRange(); });
lineSpacingToggle.addEventListener('click', () => {
  lineSpacingMenu.hidden = !lineSpacingMenu.hidden;
  lineSpacingToggle.setAttribute('aria-expanded', String(!lineSpacingMenu.hidden));
});
lineSpacingMenu.querySelectorAll('[data-line-height]').forEach(option => {
  option.addEventListener('mousedown', event => event.preventDefault());
  option.addEventListener('click', () => {
    editor.focus();
    const selection = window.getSelection();
    if (savedEditorRange && selection) {
      selection.removeAllRanges();
      selection.addRange(savedEditorRange);
    }
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    const blocks = new Set();
    if (range && !range.collapsed && editor.contains(range.commonAncestorContainer)) {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (range.comparePoint(node, node.length) === -1 || range.comparePoint(node, 0) === 1) continue;
        blocks.add(node.parentElement.closest('p,li,blockquote,h1,h2,h3,td,th,div') || editor);
      }
    } else {
      const node = selection?.anchorNode;
      const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
      blocks.add(element?.closest('p,li,blockquote,h1,h2,h3,td,th,div') || editor);
    }
    blocks.forEach(block => { block.style.lineHeight = option.dataset.lineHeight; });
    savedEditorRange = null;
    lineSpacingMenu.hidden = true;
    lineSpacingToggle.setAttribute('aria-expanded', 'false');
    saveDraft();
  });
});
document.addEventListener('mousedown', event => {
  if (!event.target.closest('.table-insert-wrap')) {
    tableGridMenu.hidden = true;
    insertTableButton.setAttribute('aria-expanded', 'false');
  }
  if (!event.target.closest('.font-size-combo')) {
    fontSizeMenu.hidden = true;
    fontSizeToggle.setAttribute('aria-expanded', 'false');
  }
  if (!event.target.closest('.line-spacing-combo')) {
    lineSpacingMenu.hidden = true;
    lineSpacingToggle.setAttribute('aria-expanded', 'false');
  }
});

document.getElementById('fontColor').addEventListener('input', event => {
  editor.focus();
  document.execCommand('foreColor', false, event.target.value);
});

document.getElementById('showHeader').addEventListener('change', event => {
  header.hidden = !event.target.checked;
  document.querySelector('.paper').classList.toggle('no-header', !event.target.checked);
  saveDraft();
});
document.getElementById('printDocument').addEventListener('click', () => window.print());
document.getElementById('savePdf').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (!window.htmlToImage) throw new Error('পেজ-রেন্ডারার লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।');
    if (!window.jspdf?.jsPDF) throw new Error('PDF লাইব্রেরি লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।');
    if (document.fonts?.ready) await document.fonts.ready;
    const paper = document.querySelector('.paper');
    const sourceCanvas = await window.htmlToImage.toCanvas(paper, {
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
      style: { width: '210mm', margin: '0', boxShadow: 'none' }
    });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const pageHeightPx = Math.round(sourceCanvas.width * pageHeightMm / pageWidthMm);
    const continuationTopPx = Math.round(sourceCanvas.width * 20 / pageWidthMm);
    let sourceY = 0;
    let pageIndex = 0;
    while (sourceY < sourceCanvas.height) {
      if (pageIndex > 0) pdf.addPage('a4', 'portrait');
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = sourceCanvas.width;
      pageCanvas.height = pageHeightPx;
      const context = pageCanvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      const topOffset = pageIndex === 0 ? 0 : continuationTopPx;
      const sliceHeight = Math.min(sourceCanvas.height - sourceY, pageHeightPx - topOffset);
      context.drawImage(sourceCanvas, 0, sourceY, sourceCanvas.width, sliceHeight, 0, topOffset, sourceCanvas.width, sliceHeight);
      pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.97), 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
      sourceY += sliceHeight;
      pageIndex += 1;
    }
    pdf.save('প্রতিষ্ঠানের-প্যাড-ডকুমেন্ট.pdf');
  } catch (error) {
    alert(error.message || 'PDF ডাউনলোড করা যায়নি।');
  } finally {
    button.disabled = false;
  }
});

async function getHeaderDataUrl() {
  if (header.hidden) return '';
  const response = await fetch('images/office-pad-header.jpeg');
  if (!response.ok) throw new Error('প্যাডের হেডার লোড করা যায়নি।');
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

document.getElementById('downloadWord').addEventListener('click', async () => {
  const button = document.getElementById('downloadWord');
  button.disabled = true;
  try {
    const imageData = await getHeaderDataUrl();
    const headerHtml = imageData
      ? `<div style="margin-bottom:24pt"><img src="${imageData}" style="width:100%;height:auto"></div>`
      : '';
    const wordDocument = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:8.27in 11.69in;margin:.47in}body{font-family:Kalpurush,Arial,sans-serif;color:#172b40;font-size:${getComputedStyle(editor).fontSize};line-height:1.6}img{display:block}table{width:100%;table-layout:fixed;border-collapse:collapse;margin:4mm 0}td,th{border:1px solid #526477;padding:2mm;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}</style></head><body>${headerHtml}${editor.innerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', wordDocument], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'প্রতিষ্ঠানের-প্যাড-ডকুমেন্ট.doc';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    alert(error.message || 'Word ফাইল তৈরি করা যায়নি।');
  } finally {
    button.disabled = false;
  }
});
