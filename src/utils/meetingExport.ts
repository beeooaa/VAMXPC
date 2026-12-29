import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { GeneratedNoteVersion, MeetingNoteRecord } from '../types/meetingNotes';
import { formatClockMMSS } from './meetingAudioCapture';

const CJK_FONT = 'Microsoft YaHei';

function safeFilename(title: string, suffix: string, ext: string): string {
  const clean = (title || 'VAMX_记录')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80);
  return `${clean}_${suffix}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatSrtTime(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseInlineBold(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      runs.push(
        new TextRun({
          text: part.slice(2, -2),
          bold: true,
          font: CJK_FONT,
          size: 21,
          color: '1E293B',
        })
      );
    } else {
      runs.push(
        new TextRun({
          text: part,
          font: CJK_FONT,
          size: 21,
          color: '334155',
        })
      );
    }
  }
  return runs;
}

function markdownToDocxParagraphs(markdown: string): Paragraph[] {
  const lines = markdown.split(/\r?\n/);
  const result: Paragraph[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      result.push(new Paragraph({ spacing: { after: 80 } }));
      continue;
    }
    if (line.startsWith('### ')) {
      result.push(
        new Paragraph({
          text: line.slice(4).trim(),
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 180, after: 80 },
          run: { font: CJK_FONT, bold: true, color: '1E293B', size: 23 },
        })
      );
    } else if (line.startsWith('## ')) {
      result.push(
        new Paragraph({
          text: line.slice(3).trim(),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 90 },
          run: { font: CJK_FONT, bold: true, color: '0F172A', size: 25 },
        })
      );
    } else if (line.startsWith('# ')) {
      result.push(
        new Paragraph({
          text: line.slice(2).trim(),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
          run: { font: CJK_FONT, bold: true, color: '0F172A', size: 28 },
        })
      );
    } else if (/^[-*•]\s+/.test(line)) {
      const content = line.replace(/^[-*•]\s+/, '');
      result.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 70 },
          children: parseInlineBold(content),
        })
      );
    } else if (/^\d+\.\s+/.test(line)) {
      result.push(
        new Paragraph({
          indent: { left: 260 },
          spacing: { after: 70 },
          children: parseInlineBold(line),
        })
      );
    } else {
      result.push(
        new Paragraph({
          spacing: { after: 90, line: 340 },
          children: parseInlineBold(line),
        })
      );
    }
  }
  return result;
}

function markdownToSimpleHtml(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const html: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };

  const renderInline = (text: string) =>
    escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      html.push(`<h4>${escapeHtml(line.slice(4).trim())}</h4>`);
    } else if (line.startsWith('## ')) {
      closeList();
      html.push(`<h3>${escapeHtml(line.slice(3).trim())}</h3>`);
    } else if (line.startsWith('# ')) {
      closeList();
      html.push(`<h3>${escapeHtml(line.slice(2).trim())}</h3>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${renderInline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      closeList();
      html.push(`<p>${renderInline(line)}</p>`);
    }
  }
  closeList();
  return html.join('\n');
}

export function downloadSrt(note: MeetingNoteRecord): void {
  const segments = note.rawTranscript || [];
  if (segments.length === 0) {
    const fallback = `1\n00:00:00,000 --> 00:00:04,000\n暂无可导出的转写字幕\n`;
    triggerBlobDownload(
      new Blob([fallback], { type: 'text/plain;charset=utf-8' }),
      safeFilename(note.title, 'subtitle', 'srt')
    );
    return;
  }

  const blocks = segments.map((seg, idx) => {
    const startSec = Math.max(0, Number.isFinite(seg.timestampSec) ? seg.timestampSec : idx * 4);
    const nextSeg = segments[idx + 1];
    const nextStart =
      nextSeg && Number.isFinite(nextSeg.timestampSec) ? nextSeg.timestampSec : undefined;
    const rawEnd =
      nextStart !== undefined && nextStart > startSec
        ? nextStart - 0.1
        : note.durationSec > startSec
        ? Math.min(startSec + 5, note.durationSec)
        : startSec + 4;
    const endSec = Math.max(startSec + 0.8, rawEnd);

    const lines: string[] = [];
    const speakerPrefix = seg.speaker ? `${seg.speaker}: ` : '';
    lines.push(`${speakerPrefix}${seg.sourceText}`.trim());
    if (seg.translatedText && seg.translatedText.trim()) {
      lines.push(seg.translatedText.trim());
    }
    return `${idx + 1}\n${formatSrtTime(startSec)} --> ${formatSrtTime(endSec)}\n${lines.join(
      '\n'
    )}`;
  });

  const srtContent = `${blocks.join('\n\n')}\n`;
  triggerBlobDownload(
    new Blob([srtContent], { type: 'application/x-subrip;charset=utf-8' }),
    safeFilename(note.title, 'subtitle', 'srt')
  );
}

export async function downloadDocx(
  note: MeetingNoteRecord,
  activeVersion?: GeneratedNoteVersion
): Promise<void> {
  const isPureText = Boolean(note.isPureTextNote);
  const children: Array<Paragraph | Table> = [];

  // Title & Meta
  children.push(
    new Paragraph({
      text: note.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
      run: { font: CJK_FONT, bold: true, color: '0F172A', size: 38 },
    })
  );

  const metaParts = [note.dateLabel, note.timeLabel].filter(Boolean);
  if (!isPureText && note.durationSec > 0) {
    metaParts.push(`时长 ${formatClockMMSS(note.durationSec)}`);
  }
  if (activeVersion?.templateName) {
    metaParts.push(activeVersion.templateName);
  }
  children.push(
    new Paragraph({
      spacing: { after: 220 },
      border: {
        bottom: { color: 'E2E8F0', space: 6, style: BorderStyle.SINGLE, size: 6 },
      },
      children: [
        new TextRun({
          text: metaParts.join('  ·  ') || 'VAMX 导出文档',
          font: CJK_FONT,
          size: 19,
          color: '64748B',
        }),
      ],
    })
  );

  // AI Minutes / Summary
  const aiBody = activeVersion?.contentMarkdown || activeVersion?.summary || '';
  if (aiBody.trim()) {
    children.push(
      new Paragraph({
        text: isPureText ? 'AI 智能总结' : 'AI 智能纪要',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 220, after: 110 },
        run: { font: CJK_FONT, bold: true, color: '2563EB', size: 28 },
      })
    );
    children.push(...markdownToDocxParagraphs(aiBody));
  }

  // Action Items Table
  if (note.actionItems.length > 0) {
    children.push(
      new Paragraph({
        text: isPureText ? '待办事项清单' : '行动事项清单',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 260, after: 120 },
        run: { font: CJK_FONT, bold: true, color: '2563EB', size: 28 },
      })
    );

    const cellBorder = {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
    };

    const makeHeaderCell = (label: string, widthPct: number) =>
      new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
        borders: cellBorder,
        children: [
          new Paragraph({
            spacing: { before: 60, after: 60 },
            children: [
              new TextRun({ text: label, bold: true, font: CJK_FONT, size: 20, color: '0F172A' }),
            ],
          }),
        ],
      });

    const makeBodyCell = (label: string, widthPct: number, align: typeof AlignmentType[keyof typeof AlignmentType] = AlignmentType.LEFT) =>
      new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        borders: cellBorder,
        children: [
          new Paragraph({
            alignment: align,
            spacing: { before: 50, after: 50 },
            children: [
              new TextRun({ text: label || '-', font: CJK_FONT, size: 19, color: '334155' }),
            ],
          }),
        ],
      });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeHeaderCell('任务内容', 48),
              makeHeaderCell('负责人', 18),
              makeHeaderCell('截止时间', 18),
              makeHeaderCell('状态', 16),
            ],
          }),
          ...note.actionItems.map(
            (item) =>
              new TableRow({
                children: [
                  makeBodyCell(item.task, 48),
                  makeBodyCell(item.owner, 18),
                  makeBodyCell(item.deadline, 18),
                  makeBodyCell(item.status, 16, AlignmentType.CENTER),
                ],
              })
          ),
        ],
      })
    );
  }

  // Manual Notes
  if (note.manualNotes && note.manualNotes.trim()) {
    children.push(
      new Paragraph({
        text: isPureText ? '笔记正文' : '人工笔记',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 260, after: 110 },
        run: { font: CJK_FONT, bold: true, color: '2563EB', size: 28 },
      })
    );
    children.push(...markdownToDocxParagraphs(note.manualNotes));
  }

  // Transcript & Translation
  if (!isPureText && note.rawTranscript.length > 0) {
    children.push(
      new Paragraph({
        text: '转写与翻译记录',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 260, after: 120 },
        run: { font: CJK_FONT, bold: true, color: '2563EB', size: 28 },
      })
    );

    for (const seg of note.rawTranscript) {
      children.push(
        new Paragraph({
          spacing: { before: 80, after: seg.translatedText ? 30 : 90, line: 310 },
          children: [
            new TextRun({
              text: `[${seg.timeLabel}] `,
              font: 'Consolas',
              size: 18,
              color: '64748B',
            }),
            new TextRun({
              text: `${seg.speaker}：`,
              bold: true,
              font: CJK_FONT,
              size: 20,
              color: '0F172A',
            }),
            new TextRun({
              text: seg.sourceText,
              font: CJK_FONT,
              size: 20,
              color: '334155',
            }),
          ],
        })
      );

      if (seg.translatedText && seg.translatedText.trim()) {
        const tag = seg.isHumanInterpreted
          ? `人工同传${seg.interpreterName ? ` · ${seg.interpreterName}` : ''}：`
          : '译文：';
        children.push(
          new Paragraph({
            indent: { left: 320 },
            spacing: { after: 90, line: 300 },
            children: [
              new TextRun({
                text: tag,
                bold: true,
                font: CJK_FONT,
                size: 19,
                color: seg.isHumanInterpreted ? '047857' : '2563EB',
              }),
              new TextRun({
                text: seg.translatedText,
                font: CJK_FONT,
                size: 19,
                color: seg.isHumanInterpreted ? '065F46' : '1D4ED8',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: CJK_FONT, size: 21, color: '334155' },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, safeFilename(note.title, 'record', 'docx'));
}

export function exportPdfViaPrint(
  note: MeetingNoteRecord,
  activeVersion?: GeneratedNoteVersion
): void {
  if (typeof document === 'undefined') return;
  const isPureText = Boolean(note.isPureTextNote);
  const metaParts = [note.dateLabel, note.timeLabel].filter(Boolean);
  if (!isPureText && note.durationSec > 0) {
    metaParts.push(`时长 ${formatClockMMSS(note.durationSec)}`);
  }
  if (activeVersion?.templateName) {
    metaParts.push(activeVersion.templateName);
  }

  const aiBody = activeVersion?.contentMarkdown || activeVersion?.summary || '';

  const aiSectionHtml = aiBody.trim()
    ? `<section>
        <h2>${isPureText ? 'AI 智能总结' : 'AI 智能纪要'}</h2>
        <div class="prose">${markdownToSimpleHtml(aiBody)}</div>
      </section>`
    : '';

  const actionsSectionHtml =
    note.actionItems.length > 0
      ? `<section>
          <h2>${isPureText ? '待办事项清单' : '行动事项清单'}</h2>
          <table>
            <thead>
              <tr>
                <th style="width:48%">任务内容</th>
                <th style="width:18%">负责人</th>
                <th style="width:18%">截止时间</th>
                <th style="width:16%;text-align:center">状态</th>
              </tr>
            </thead>
            <tbody>
              ${note.actionItems
                .map(
                  (a) => `<tr>
                    <td>${escapeHtml(a.task)}</td>
                    <td>${escapeHtml(a.owner || '-')}</td>
                    <td>${escapeHtml(a.deadline || '-')}</td>
                    <td style="text-align:center">${escapeHtml(a.status)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </section>`
      : '';

  const manualSectionHtml =
    note.manualNotes && note.manualNotes.trim()
      ? `<section>
          <h2>${isPureText ? '笔记正文' : '人工笔记'}</h2>
          <div class="prose">${markdownToSimpleHtml(note.manualNotes)}</div>
        </section>`
      : '';

  const transcriptSectionHtml =
    !isPureText && note.rawTranscript.length > 0
      ? `<section>
          <h2>转写与翻译记录</h2>
          <div class="transcript">
            ${note.rawTranscript
              .map(
                (seg) => `<div class="seg">
                  <div class="seg-src">
                    <span class="ts">${escapeHtml(seg.timeLabel)}</span>
                    <strong>${escapeHtml(seg.speaker)}：</strong>
                    <span>${escapeHtml(seg.sourceText)}</span>
                  </div>
                  ${
                    seg.translatedText && seg.translatedText.trim()
                      ? `<div class="seg-tr ${seg.isHumanInterpreted ? 'human' : 'ai'}">
                          <strong>${
                            seg.isHumanInterpreted
                              ? `人工同传${
                                  seg.interpreterName
                                    ? ` · ${escapeHtml(seg.interpreterName)}`
                                    : ''
                                }：`
                              : '译文：'
                          }</strong>${escapeHtml(seg.translatedText)}
                        </div>`
                      : ''
                  }
                </div>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(note.title)}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
      color: #1e293b;
      line-height: 1.65;
      font-size: 11pt;
      margin: 0;
    }
    h1 {
      font-size: 20pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6pt;
      line-height: 1.3;
    }
    .meta {
      font-size: 9.5pt;
      color: #64748b;
      padding-bottom: 12pt;
      margin-bottom: 18pt;
      border-bottom: 1px solid #e2e8f0;
    }
    section {
      margin-bottom: 20pt;
    }
    h2 {
      font-size: 13pt;
      font-weight: 700;
      color: #2563eb;
      margin: 0 0 8pt;
      padding-bottom: 4pt;
      border-bottom: 1px solid #eff6ff;
      page-break-after: avoid;
    }
    h3 { font-size: 11.5pt; color: #0f172a; margin: 10pt 0 4pt; }
    h4 { font-size: 10.5pt; color: #1e293b; margin: 8pt 0 4pt; }
    .prose p { margin: 4pt 0; }
    .prose ul { margin: 4pt 0 8pt; padding-left: 18pt; }
    .prose li { margin: 2pt 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10pt;
      margin-top: 6pt;
    }
    th, td {
      border: 1px solid #e2e8f0;
      padding: 6pt 8pt;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f8fafc;
      color: #0f172a;
      font-weight: 600;
    }
    .seg {
      margin-bottom: 8pt;
      page-break-inside: avoid;
    }
    .ts {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9pt;
      color: #64748b;
      margin-right: 6pt;
    }
    .seg-tr {
      margin-top: 2pt;
      padding-left: 14pt;
      font-size: 10pt;
    }
    .seg-tr.ai { color: #1d4ed8; }
    .seg-tr.human { color: #047857; }
    footer {
      margin-top: 24pt;
      padding-top: 8pt;
      border-top: 1px solid #e2e8f0;
      font-size: 8.5pt;
      color: #94a3b8;
      text-align: center;
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(note.title)}</h1>
  <div class="meta">${escapeHtml(metaParts.join(' · ') || 'VAMX 导出文档')}</div>
  ${aiSectionHtml}
  ${actionsSectionHtml}
  ${manualSectionHtml}
  ${transcriptSectionHtml}
  <footer>由 VAMX 生成并导出</footer>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 800);
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.onafterprint = cleanup;
        win.focus();
        win.print();
      }
    } finally {
      window.setTimeout(() => iframe.remove(), 4000);
    }
  };

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
  } else {
    cleanup();
  }
}
