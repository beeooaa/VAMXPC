import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANG_LABEL: Record<string, string> = {
  zh: '简体中文',
  vi: '越南语 (Tiếng Việt，必须准确保留完整声调与变音符号)',
  en: '英语 (English)',
};

const UI_LOCALE_INSTRUCTION: Record<string, { langName: string; pendingToken: string }> = {
  zh: { langName: '简体中文', pendingToken: '待确认' },
  en: { langName: 'English', pendingToken: 'Pending Confirmation' },
  vi: { langName: 'Tiếng Việt', pendingToken: 'Chờ xác nhận' },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('500') ||
    msg.includes('INTERNAL') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

function formatReadableAiError(err: unknown, fallbackMsg: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallbackMsg;
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error?.message) {
      if (parsed.error.code === 503 || parsed.error.status === 'UNAVAILABLE') {
        return 'AI 服务当前请求高峰暂时繁忙，已自动重试仍未响应，请稍候几秒再试。';
      }
      if (parsed.error.code === 400 || parsed.error.code === 403) {
        return 'API Key 无效或权限不足，请在 Settings > Secrets 面板检查 GEMINI_API_KEY 配置。';
      }
      return parsed.error.message;
    }
  } catch {
    // non-JSON error text
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return 'AI 服务当前请求高峰暂时繁忙，请稍候重试。';
  }
  return raw;
}

function parseAiJson<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

async function generateStructuredJsonWithRetry(
  ai: GoogleGenAI,
  opts: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
): Promise<string | undefined> {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 0 },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 650 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayBeforeMs: 800 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: opts.contents,
        config: {
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          systemInstruction: opts.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: opts.responseSchema,
        },
      });
      if (response.text && response.text.trim()) {
        return response.text;
      }
      throw new Error('Empty response from Gemini model');
    } catch (err) {
      lastError = err;
      if (!isTransientAiError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      service: 'vamx-interpretation-server',
      aiConfigured: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/translate', async (req, res) => {
    const startedAt = Date.now();
    try {
      const { text, sourceLang, targetLang, glossaryHints, instructionNote } = req.body as {
        text?: string;
        sourceLang?: string;
        targetLang?: string;
        glossaryHints?: string[];
        instructionNote?: string;
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: '待翻译原文不能为空。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: '未检测到有效的 GEMINI_API_KEY，请在 Settings > Secrets 面板配置后使用实时 AI 字幕翻译。真人双轨广播可继续运行。',
        });
        return;
      }

      const srcLabel = LANG_LABEL[sourceLang || 'zh'] || sourceLang || '简体中文';
      const tgtLabel = LANG_LABEL[targetLang || 'vi'] || targetLang || '越南语';
      const glossaryText =
        glossaryHints && glossaryHints.length > 0
          ? `术语与专名提示（务必严格匹配或保留数字/日期）：${glossaryHints.join('、')}`
          : '无额外术语提示';

      const responseText = await generateStructuredJsonWithRetry(ai, {
        contents: `请将以下同声传译会议发言从【${srcLabel}】精准翻译为【${tgtLabel}】。\n${glossaryText}\n${
          instructionNote ? `补充要求：${instructionNote}\n` : ''
        }原文：${text}`,
        systemInstruction:
          '你是 VAMX 企业级同声传译会议的实时字幕翻译引擎。输出 JSON 格式，准确保留人名、地名（如 海防仓 -> kho Hải Phòng）、日期时间与数字数量（如 25 箱 -> 25 thùng），确保越南语变音符号完整无误。',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translation: {
              type: Type.STRING,
              description: '准确流畅的目标语译文，保留完整变音符号和数字。',
            },
            terminologyMatched: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '命中的专有术语或关键实体（例如 kho Hải Phòng, Lâm Lam, 25 thùng）。',
            },
          },
          required: ['translation', 'terminologyMatched'],
        },
      });

      const parsed = parseAiJson<{ translation?: string; terminologyMatched?: string[] }>(responseText);
      res.json({
        translation: parsed.translation ?? '',
        terminologyMatched: Array.isArray(parsed.terminologyMatched) ? parsed.terminologyMatched : [],
        latencyMs: Date.now() - startedAt,
      });
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, 'AI 翻译服务暂时不可用');
      res.status(502).json({
        error: `AI 字幕线路异常：${readable}`,
        latencyMs: Date.now() - startedAt,
      });
    }
  });

  app.post('/api/minutes', async (req, res) => {
    try {
      const { roomName, sourceLang, targetLang, uiLocale, utterances } = req.body as {
        roomName?: string;
        sourceLang?: string;
        targetLang?: string;
        uiLocale?: string;
        utterances?: Array<{
          id: string;
          timeLabel: string;
          speakerRole: string;
          sourceText: string;
          confirmedTranslation?: string;
          status?: string;
        }>;
      };

      const validUtterances = (utterances || []).filter((u) => u.sourceText && u.sourceText.trim());
      if (validUtterances.length === 0) {
        res.status(400).json({ error: '当前会议缺少可用的语音转写文本，暂无法生成会议纪要。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: '未检测到有效的 GEMINI_API_KEY，请在 Settings > Secrets 面板配置后生成 AI 纪要。',
        });
        return;
      }

      const localeCfg = UI_LOCALE_INSTRUCTION[uiLocale || 'zh'] || UI_LOCALE_INSTRUCTION.zh;
      const missingOrDraftCount = validUtterances.filter(
        (u) => !u.confirmedTranslation?.trim() || u.status === 'failed' || u.status === 'draft'
      ).length;

      const transcriptBlock = validUtterances
        .map((u) => {
          const trans = u.confirmedTranslation?.trim()
            ? u.confirmedTranslation.trim()
            : '（该段译文缺失或待人工确认）';
          return `[ID:${u.id}] [${u.timeLabel}] (${u.speakerRole}) 原文: ${u.sourceText.trim()} | 译文: ${trans}`;
        })
        .join('\n');

      const responseText = await generateStructuredJsonWithRetry(ai, {
        contents: `请以专业会议秘书视角，对以下双语同声传译会议记录进行深度梳理与清晰分析，并用【${localeCfg.langName}】输出结构化会议纪要 JSON。

会议名称：${roomName || '双语同传会议'}
语言方向：${sourceLang || 'zh'} -> ${targetLang || 'vi'}
有效发言段落数：${validUtterances.length}（其中未确认或缺失译文段落：${missingOrDraftCount}）

会议发言逐段记录：
${transcriptBlock}

分析与输出要求：
1. summary：用 2–4 句清晰概括本次会议的核心目的、讨论重点、关键数据/时间节点及当前需要推进的重点。
2. topics：提炼 2–5 个简洁的议题标签。
3. topicAnalyses：逐一展开每个核心议题的详细分析：
   - topic：议题名称
   - discussionPoints：2–3 条具体讨论细节（保留关键数字、比率、日期、地点）
   - decisionOrOutcome：该议题目前的明确结论或待推进状态
   - sourceTimestamps：关联的原文时间戳数组（如 ["00:15", "01:08"]）
4. keyConclusions：提炼可验证的关键结论，严格对应原文 sourceSegmentId 与 sourceTimestamp。
5. actionItems：拆解所有可执行待办事项；若原文未明确指出负责人（owner）或截止时间（deadline），必须严格填写 "${localeCfg.pendingToken}"，禁止臆造。
6. risksAndOpenQuestions：明确指出尚未敲定的事项、缺少负责人/截止时间的待办风险，或记录中存在译文缺失/待人工核对的段落提示。`,
        systemInstruction: `你是 VAMX 企业级会后归档与纪要分析助手。请输出客观、清晰、结构完整的会议分析，严格依据给定逐段文本提取事实、数字与时间节点，不得编造未提及的内容。所有输出语言请使用 ${localeCfg.langName}。未明确提及负责人或截止时间的字段一律输出 "${localeCfg.pendingToken}"。`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: '清晰完整的会议摘要。' },
            topics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '核心议题标签列表。',
            },
            topicAnalyses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  discussionPoints: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  decisionOrOutcome: { type: Type.STRING },
                  sourceTimestamps: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['topic', 'discussionPoints', 'decisionOrOutcome', 'sourceTimestamps'],
              },
            },
            keyConclusions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  conclusion: { type: Type.STRING },
                  sourceTimestamp: { type: Type.STRING },
                  sourceSegmentId: { type: Type.STRING },
                },
                required: ['conclusion', 'sourceTimestamp', 'sourceSegmentId'],
              },
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                  quantityOrDetail: { type: Type.STRING },
                  sourceTimestamp: { type: Type.STRING },
                  sourceSegmentId: { type: Type.STRING },
                  sourceQuote: { type: Type.STRING },
                },
                required: [
                  'task',
                  'owner',
                  'deadline',
                  'quantityOrDetail',
                  'sourceTimestamp',
                  'sourceSegmentId',
                  'sourceQuote',
                ],
              },
            },
            risksAndOpenQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '待确认风险、缺口或译文异常提醒。',
            },
          },
          required: [
            'summary',
            'topics',
            'topicAnalyses',
            'keyConclusions',
            'actionItems',
            'risksAndOpenQuestions',
          ],
        },
      });

      const parsed = parseAiJson<Record<string, unknown>>(responseText);
      res.json(parsed);
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, '纪要生成失败，请稍后重试。');
      res.status(502).json({ error: readable });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VAMX Interpretation Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
