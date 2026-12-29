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
import { InterpretationRoom, RoomMember, SpeakerRequest } from '../types/vamx';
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
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

const MIME_EXT_MAP: Array<[RegExp, string]> = [
  [/audio\/webm|video\/webm/i, 'webm'],
  [/audio\/mp4|audio\/x-m4a|audio\/m4a/i, 'm4a'],
  [/video\/mp4/i, 'mp4'],
  [/audio\/mpeg|audio\/mp3/i, 'mp3'],
  [/audio\/wav|audio\/x-wav|audio\/wave/i, 'wav'],
  [/audio\/ogg|application\/ogg/i, 'ogg'],
  [/audio\/aac/i, 'aac'],
  [/audio\/flac/i, 'flac'],
];

function inferAudioExtension(mime?: string, url?: string): string {
  if (mime) {
    const matched = MIME_EXT_MAP.find(([re]) => re.test(mime));
    if (matched) return matched[1];
  }
  if (url && !url.startsWith('blob:')) {
    const cleanPath = url.split('?')[0].split('#')[0];
    const extMatch = cleanPath.match(/\.([a-z0-9]{2,5})$/i);
    if (extMatch) {
      const ext = extMatch[1].toLowerCase();
      if (['webm', 'm4a', 'mp4', 'mp3', 'wav', 'ogg', 'aac', 'flac', 'mov'].includes(ext)) {
        return ext;
      }
    }
  }
  return 'webm';
}

export function getAudioFormatLabel(url?: string): string {
  if (!url) return 'AUDIO';
  if (url.startsWith('blob:')) return '原声';
  return inferAudioExtension(undefined, url).toUpperCase();
}

export function downloadTextArtifact(
  content: string,
  title: string,
  suffix: string,
  ext: string,
  mime = 'text/plain;charset=utf-8'
): void {
  triggerBlobDownload(new Blob([content], { type: mime }), safeFilename(title, suffix, ext));
}

export async function downloadAudioFile(
  url: string,
  title: string,
  suffix = 'audio'
): Promise<{ ok: boolean; ext?: string }> {
  if (!url) return { ok: false };
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('fetch failed');
    const blob = await resp.blob();
    const ext = inferAudioExtension(blob.type, url);
    triggerBlobDownload(blob, safeFilename(title, suffix, ext));
    return { ok: true, ext };
  } catch {
    if (url.startsWith('blob:')) {
      const ext = inferAudioExtension(undefined, url);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeFilename(title, suffix, ext);
      document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, ext };
    }
    try {
      const ext = inferAudioExtension(undefined, url);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeFilename(title, suffix, ext);
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, ext };
    } catch {
      return { ok: false };
    }
  }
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

/* -------------------------------------------------------------------------- */
/*  Role-separated dataset: Speakers · Interpreters · Audience                */
/* -------------------------------------------------------------------------- */

export interface RoleParticipantSummary {
  id: string;
  name: string;
  role: string;
  online?: boolean;
  micReady?: boolean;
  network?: string;
  device?: string;
  email?: string;
  permission?: 'view' | 'edit';
  speechCount?: number;
}

export interface SpeakerUtteranceItem {
  utteranceId: string;
  timestampSec: number;
  timeLabel: string;
  speaker: string;
  sourceLang: string;
  sourceText: string;
  terminologyMatched: string[];
  isHighlight?: boolean;
}

export interface InterpreterUtteranceItem {
  utteranceId: string;
  timestampSec: number;
  timeLabel: string;
  interpreterName: string;
  isHumanInterpreted: boolean;
  targetLang: string;
  text: string;
  draftText?: string;
  translationsByLang?: Record<string, string>;
  sourceSpeaker: string;
  sourceExcerpt: string;
  status: string;
  latencyMs?: number;
}

export interface AudienceRequestItem {
  id: string;
  memberId?: string;
  requesterName: string;
  requestedAt: string;
  network: string;
  status: SpeakerRequest['status'];
}

export interface RoleSpeechDataset {
  schemaVersion: '1.0';
  exportedAt: string;
  meeting: {
    id: string;
    title: string;
    status: string;
    sourceLang: string;
    targetLang: string;
    humanInterpretationEnabled: boolean;
    accessPolicy?: string;
    maxSeats?: number;
    activeAudienceCount: number;
    createdAt?: string;
    startedAt?: string;
    endedAt?: string;
  };
  speakers: {
    summary: {
      memberCount: number;
      utteranceCount: number;
    };
    members: RoleParticipantSummary[];
    utterances: SpeakerUtteranceItem[];
  };
  interpreters: {
    summary: {
      memberCount: number;
      humanTranslationCount: number;
      aiTranslationCount: number;
    };
    members: RoleParticipantSummary[];
    utterances: InterpreterUtteranceItem[];
  };
  audience: {
    summary: {
      listedMemberCount: number;
      activeCount: number;
      maxSeats?: number;
      accessPolicy?: string;
      speakerRequestCount: number;
    };
    members: RoleParticipantSummary[];
    speakerRequests: AudienceRequestItem[];
  };
  timeline: Array<{
    utteranceId: string;
    timestampSec: number;
    timeLabel: string;
    speaker: string;
    sourceText: string;
    interpreterName: string;
    isHumanInterpreted: boolean;
    translatedText: string;
  }>;
}

function isHumanInterpreterName(name?: string): boolean {
  const clean = (name || '').trim();
  if (!clean) return false;
  if (/AI/i.test(clean)) return false;
  if (clean.includes('待指派') || clean.includes('未指派')) return false;
  return true;
}

function mapRoomMember(member: RoomMember, speechCount?: number): RoleParticipantSummary {
  return {
    id: member.id,
    name: member.name,
    role: member.role,
    online: member.online,
    micReady: member.micReady,
    network: member.network,
    device: member.device,
    ...(typeof speechCount === 'number' ? { speechCount } : {}),
  };
}

export function buildRoomRoleDataset(room: InterpretationRoom): RoleSpeechDataset {
  const speakerCountMap = new Map<string, number>();
  const interpreterCountMap = new Map<string, number>();

  const speakerUtterances: SpeakerUtteranceItem[] = room.utterances.map((u) => {
    speakerCountMap.set(u.speakerRole, (speakerCountMap.get(u.speakerRole) || 0) + 1);
    return {
      utteranceId: u.id,
      timestampSec: u.timestampSec,
      timeLabel: u.timeLabel,
      speaker: u.speakerRole,
      sourceLang: u.detectedSourceLang || room.sourceLang,
      sourceText: u.sourceText,
      terminologyMatched: u.terminologyMatched || [],
    };
  });

  const interpreterUtterances: InterpreterUtteranceItem[] = room.utterances
    .map((u) => {
      const text = (u.confirmedTranslation || u.draftTranslation || '').trim();
      const human = isHumanInterpreterName(u.interpreterName);
      if (text) {
        interpreterCountMap.set(
          u.interpreterName || (human ? '人工译员' : 'AI 字幕引擎'),
          (interpreterCountMap.get(u.interpreterName || (human ? '人工译员' : 'AI 字幕引擎')) || 0) + 1
        );
      }
      return {
        utteranceId: u.id,
        timestampSec: u.timestampSec,
        timeLabel: u.timeLabel,
        interpreterName: u.interpreterName || (human ? '人工译员' : 'AI 字幕引擎'),
        isHumanInterpreted: human,
        targetLang: u.targetLang || room.activeSubtitleLang || room.targetLang,
        text,
        draftText:
          u.draftTranslation && u.draftTranslation !== u.confirmedTranslation
            ? u.draftTranslation
            : undefined,
        translationsByLang: u.translationsByLang,
        sourceSpeaker: u.speakerRole,
        sourceExcerpt: u.sourceText.slice(0, 80),
        status: u.status,
        latencyMs: u.latencyMs,
      };
    })
    .filter((item) => item.text.length > 0 || item.status === 'failed');

  const speakerMembers = room.members
    .filter((m) => m.role === '主持人' || m.role === '发言人')
    .map((m) => mapRoomMember(m, speakerCountMap.get(m.name) || 0));

  const interpreterMembers = room.members
    .filter((m) => m.role === '主译员' || m.role === '替补译员')
    .map((m) => mapRoomMember(m, interpreterCountMap.get(m.name) || 0));

  const audienceMembers = room.members
    .filter((m) => m.role === '听众')
    .map((m) => mapRoomMember(m));

  const speakerRequests: AudienceRequestItem[] = (room.speakerRequests || []).map((req) => ({
    id: req.id,
    memberId: req.memberId,
    requesterName: req.requesterName,
    requestedAt: req.requestedAt,
    network: req.network,
    status: req.status,
  }));

  const humanTranslationCount = interpreterUtterances.filter((u) => u.isHumanInterpreted).length;
  const aiTranslationCount = interpreterUtterances.filter((u) => !u.isHumanInterpreted).length;

  return {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    meeting: {
      id: room.id,
      title: room.name,
      status: room.status,
      sourceLang: room.sourceLang,
      targetLang: room.activeSubtitleLang || room.targetLang,
      humanInterpretationEnabled: Boolean(room.humanInterpretationEnabled),
      accessPolicy: room.accessPolicy,
      maxSeats: room.maxSeats,
      activeAudienceCount: room.activeAudienceCount,
      createdAt: room.createdAt,
      startedAt: room.startedAt,
      endedAt: room.endedAt,
    },
    speakers: {
      summary: {
        memberCount: speakerMembers.length,
        utteranceCount: speakerUtterances.length,
      },
      members: speakerMembers,
      utterances: speakerUtterances,
    },
    interpreters: {
      summary: {
        memberCount: interpreterMembers.length,
        humanTranslationCount,
        aiTranslationCount,
      },
      members: interpreterMembers,
      utterances: interpreterUtterances,
    },
    audience: {
      summary: {
        listedMemberCount: audienceMembers.length,
        activeCount: room.activeAudienceCount,
        maxSeats: room.maxSeats,
        accessPolicy: room.accessPolicy,
        speakerRequestCount: speakerRequests.length,
      },
      members: audienceMembers,
      speakerRequests,
    },
    timeline: room.utterances.map((u) => ({
      utteranceId: u.id,
      timestampSec: u.timestampSec,
      timeLabel: u.timeLabel,
      speaker: u.speakerRole,
      sourceText: u.sourceText,
      interpreterName: u.interpreterName || 'AI 字幕引擎',
      isHumanInterpreted: isHumanInterpreterName(u.interpreterName),
      translatedText: u.confirmedTranslation || u.draftTranslation || '',
    })),
  };
}

export function buildNoteRoleDataset(
  note: MeetingNoteRecord,
  linkedRoom?: InterpretationRoom | null
): RoleSpeechDataset {
  if (linkedRoom && (linkedRoom.utterances.length > 0 || linkedRoom.members.length > 0)) {
    const base = buildRoomRoleDataset(linkedRoom);
    if (base.speakers.utterances.length === 0 && note.rawTranscript.length > 0) {
      const noteSpeakers: SpeakerUtteranceItem[] = note.rawTranscript.map((s) => ({
        utteranceId: s.id,
        timestampSec: s.timestampSec,
        timeLabel: s.timeLabel,
        speaker: s.speaker,
        sourceLang: s.lang || note.sourceLang,
        sourceText: s.sourceText,
        terminologyMatched: [],
        isHighlight: s.isHighlight,
      }));
      const noteInterpreters: InterpreterUtteranceItem[] = note.rawTranscript
        .filter((s) => Boolean(s.translatedText && s.translatedText.trim()))
        .map((s) => {
          const human = Boolean(s.isHumanInterpreted || isHumanInterpreterName(s.interpreterName));
          return {
            utteranceId: s.id,
            timestampSec: s.timestampSec,
            timeLabel: s.timeLabel,
            interpreterName: s.interpreterName || (human ? '人工译员' : 'AI 字幕引擎'),
            isHumanInterpreted: human,
            targetLang: note.targetLang,
            text: s.translatedText || '',
            translationsByLang: s.translations,
            sourceSpeaker: s.speaker,
            sourceExcerpt: s.sourceText.slice(0, 80),
            status: 'confirmed',
          };
        });
      return {
        ...base,
        meeting: {
          ...base.meeting,
          title: note.title || base.meeting.title,
        },
        speakers: {
          ...base.speakers,
          summary: {
            memberCount: base.speakers.members.length,
            utteranceCount: noteSpeakers.length,
          },
          utterances: noteSpeakers,
        },
        interpreters: {
          ...base.interpreters,
          summary: {
            memberCount: base.interpreters.members.length,
            humanTranslationCount: noteInterpreters.filter((u) => u.isHumanInterpreted).length,
            aiTranslationCount: noteInterpreters.filter((u) => !u.isHumanInterpreted).length,
          },
          utterances: noteInterpreters,
        },
        timeline: note.rawTranscript.map((s) => ({
          utteranceId: s.id,
          timestampSec: s.timestampSec,
          timeLabel: s.timeLabel,
          speaker: s.speaker,
          sourceText: s.sourceText,
          interpreterName: s.interpreterName || (s.isHumanInterpreted ? '人工译员' : 'AI 字幕引擎'),
          isHumanInterpreted: Boolean(s.isHumanInterpreted || isHumanInterpreterName(s.interpreterName)),
          translatedText: s.translatedText || '',
        })),
      };
    }
    return {
      ...base,
      meeting: {
        ...base.meeting,
        title: note.title || base.meeting.title,
      },
    };
  }

  const speakerCounts = new Map<string, number>();
  const interpreterCounts = new Map<string, number>();

  const speakerUtterances: SpeakerUtteranceItem[] = note.rawTranscript.map((s) => {
    speakerCounts.set(s.speaker, (speakerCounts.get(s.speaker) || 0) + 1);
    return {
      utteranceId: s.id,
      timestampSec: s.timestampSec,
      timeLabel: s.timeLabel,
      speaker: s.speaker,
      sourceLang: s.lang || note.sourceLang,
      sourceText: s.sourceText,
      terminologyMatched: [],
      isHighlight: s.isHighlight,
    };
  });

  const interpreterUtterances: InterpreterUtteranceItem[] = note.rawTranscript
    .filter((s) => Boolean(s.translatedText && s.translatedText.trim()))
    .map((s) => {
      const human = Boolean(s.isHumanInterpreted || isHumanInterpreterName(s.interpreterName));
      const name = s.interpreterName || (human ? '人工译员' : 'AI 字幕引擎');
      interpreterCounts.set(name, (interpreterCounts.get(name) || 0) + 1);
      return {
        utteranceId: s.id,
        timestampSec: s.timestampSec,
        timeLabel: s.timeLabel,
        interpreterName: name,
        isHumanInterpreted: human,
        targetLang: note.targetLang,
        text: s.translatedText || '',
        translationsByLang: s.translations,
        sourceSpeaker: s.speaker,
        sourceExcerpt: s.sourceText.slice(0, 80),
        status: 'confirmed',
      };
    });

  const speakerMembers: RoleParticipantSummary[] = Array.from(speakerCounts.entries()).map(
    ([name, count], idx) => ({
      id: `sp-${idx + 1}`,
      name,
      role: '发言人',
      speechCount: count,
    })
  );

  const interpreterMembers: RoleParticipantSummary[] = Array.from(interpreterCounts.entries()).map(
    ([name, count], idx) => ({
      id: `int-${idx + 1}`,
      name,
      role: isHumanInterpreterName(name) ? '主译员' : 'AI 字幕引擎',
      speechCount: count,
    })
  );

  const audienceMembers: RoleParticipantSummary[] = (note.sharedMembers || []).map((m) => ({
    id: m.id,
    name: m.name,
    role: '听众/共享成员',
    email: m.email,
    permission: m.permission,
  }));

  return {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    meeting: {
      id: note.id,
      title: note.title,
      status: note.recordingState,
      sourceLang: note.sourceLang,
      targetLang: note.targetLang,
      humanInterpretationEnabled: Boolean(note.humanInterpretationEnabled),
      activeAudienceCount: audienceMembers.length,
      createdAt: note.createdAt,
    },
    speakers: {
      summary: {
        memberCount: speakerMembers.length,
        utteranceCount: speakerUtterances.length,
      },
      members: speakerMembers,
      utterances: speakerUtterances,
    },
    interpreters: {
      summary: {
        memberCount: interpreterMembers.length,
        humanTranslationCount: interpreterUtterances.filter((u) => u.isHumanInterpreted).length,
        aiTranslationCount: interpreterUtterances.filter((u) => !u.isHumanInterpreted).length,
      },
      members: interpreterMembers,
      utterances: interpreterUtterances,
    },
    audience: {
      summary: {
        listedMemberCount: audienceMembers.length,
        activeCount: audienceMembers.length,
        speakerRequestCount: 0,
      },
      members: audienceMembers,
      speakerRequests: [],
    },
    timeline: note.rawTranscript.map((s) => ({
      utteranceId: s.id,
      timestampSec: s.timestampSec,
      timeLabel: s.timeLabel,
      speaker: s.speaker,
      sourceText: s.sourceText,
      interpreterName: s.interpreterName || (s.isHumanInterpreted ? '人工译员' : 'AI 字幕引擎'),
      isHumanInterpreted: Boolean(s.isHumanInterpreted || isHumanInterpreterName(s.interpreterName)),
      translatedText: s.translatedText || '',
    })),
  };
}

const REQUEST_STATUS_LABEL: Record<SpeakerRequest['status'], string> = {
  pending: '待批准',
  approved: '已上麦发言',
  rejected: '已拒绝',
  ended: '已结束发言',
};

export function formatRoleDatasetMarkdown(dataset: RoleSpeechDataset): string {
  const lines: string[] = [
    `# ${dataset.meeting.title} · 角色发言与听众数据`,
    '',
    `- **会议状态**：${dataset.meeting.status}`,
    `- **语言方向**：${dataset.meeting.sourceLang} → ${dataset.meeting.targetLang}`,
    `- **同传模式**：${dataset.meeting.humanInterpretationEnabled ? '人工同传' : 'AI 字幕/翻译'}`,
    `- **导出时间**：${dataset.exportedAt}`,
    '',
    `## 一、发言人发言（${dataset.speakers.summary.memberCount} 人 / ${dataset.speakers.summary.utteranceCount} 条）`,
    '',
  ];

  if (dataset.speakers.members.length > 0) {
    lines.push('### 发言人名单');
    for (const m of dataset.speakers.members) {
      const extra = [m.role, typeof m.speechCount === 'number' ? `${m.speechCount} 条发言` : '', m.device]
        .filter(Boolean)
        .join(' · ');
      lines.push(`- **${m.name}**（${extra}）`);
    }
    lines.push('');
  }

  lines.push('### 发言明细');
  if (dataset.speakers.utterances.length === 0) {
    lines.push('- 暂无发言人记录');
  } else {
    for (const u of dataset.speakers.utterances) {
      lines.push(`- \`[${u.timeLabel}]\` **${u.speaker}**：${u.sourceText}`);
    }
  }

  lines.push(
    '',
    `## 二、翻译人发言与译文（人工 ${dataset.interpreters.summary.humanTranslationCount} 条 / AI ${dataset.interpreters.summary.aiTranslationCount} 条）`,
    ''
  );

  if (dataset.interpreters.members.length > 0) {
    lines.push('### 译员/翻译通道');
    for (const m of dataset.interpreters.members) {
      const extra = [m.role, typeof m.speechCount === 'number' ? `${m.speechCount} 条译文` : '', m.device]
        .filter(Boolean)
        .join(' · ');
      lines.push(`- **${m.name}**（${extra}）`);
    }
    lines.push('');
  }

  lines.push('### 译文与同传发言明细');
  if (dataset.interpreters.utterances.length === 0) {
    lines.push('- 暂无翻译或同传发言记录');
  } else {
    for (const u of dataset.interpreters.utterances) {
      const channelTag = u.isHumanInterpreted ? '人工同传' : 'AI 译文';
      lines.push(
        `- \`[${u.timeLabel}]\` **${u.interpreterName}**（${channelTag} · ${u.targetLang}）：${u.text || '（译文暂不可用）'}`
      );
      if (u.sourceExcerpt) {
        lines.push(`  - 对应原文（${u.sourceSpeaker}）：${u.sourceExcerpt}`);
      }
    }
  }

  lines.push(
    '',
    `## 三、听众与举手申请明细（当前在线 ${dataset.audience.summary.activeCount}${
      dataset.audience.summary.maxSeats ? ` / ${dataset.audience.summary.maxSeats}` : ''
    } 人）`,
    ''
  );

  if (dataset.audience.summary.accessPolicy) {
    lines.push(`- **入场策略**：${dataset.audience.summary.accessPolicy}`);
    lines.push('');
  }

  lines.push(`### 听众名单（已登记 ${dataset.audience.members.length} 人）`);
  if (dataset.audience.members.length === 0) {
    lines.push('- 暂无已登记听众明细');
  } else {
    for (const m of dataset.audience.members) {
      const meta = [m.online === undefined ? '' : m.online ? '在线' : '离线', m.network, m.device, m.email]
        .filter(Boolean)
        .join(' · ');
      lines.push(`- **${m.name}**${meta ? `（${meta}）` : ''}`);
    }
  }

  if (dataset.audience.speakerRequests.length > 0) {
    lines.push('', `### 听众申请发言记录（${dataset.audience.speakerRequests.length} 条）`);
    for (const req of dataset.audience.speakerRequests) {
      lines.push(
        `- \`[${req.requestedAt}]\` **${req.requesterName}** · ${req.network} · ${
          REQUEST_STATUS_LABEL[req.status] || req.status
        }`
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

export function downloadRoleDatasetJson(dataset: RoleSpeechDataset, title: string): void {
  downloadTextArtifact(
    JSON.stringify(dataset, null, 2),
    title,
    'roles_data',
    'json',
    'application/json;charset=utf-8'
  );
}

export function downloadRoleDatasetMarkdown(dataset: RoleSpeechDataset, title: string): void {
  downloadTextArtifact(
    formatRoleDatasetMarkdown(dataset),
    title,
    'roles_report',
    'md',
    'text/markdown;charset=utf-8'
  );
}

export function downloadRoomRoleDataJson(room: InterpretationRoom): void {
  downloadRoleDatasetJson(buildRoomRoleDataset(room), room.name);
}

export function downloadRoomRoleDataMarkdown(room: InterpretationRoom): void {
  downloadRoleDatasetMarkdown(buildRoomRoleDataset(room), room.name);
}

