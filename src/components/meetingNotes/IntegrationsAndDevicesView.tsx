import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  HardDrive,
  Laptop,
  Play,
  Plug,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import {
  AppIntegrationItem,
  CalendarEventItem,
  HardwareDeviceRecord,
  MeetingConflictRecord,
  MeetingNoteRecord,
} from '../../types/meetingNotes';

interface IntegrationsAndDevicesViewProps {
  notes: MeetingNoteRecord[];
  devices: HardwareDeviceRecord[];
  integrations: AppIntegrationItem[];
  calendarEvents: CalendarEventItem[];
  conflicts: MeetingConflictRecord[];
  onSyncDevice: (deviceId: string) => void;
  onToggleIntegration: (integrationId: string) => void;
  onSyncCrmDraft: (noteId: string) => void;
  onResolveConflict: (conflictId: string, choice: 'local' | 'remote' | 'keep-both') => void;
  onOpenNote: (noteId: string) => void;
  onGeneratePrepBrief: (event: CalendarEventItem) => Promise<void>;
  prepLoadingId: string | null;
}

type IntTab = 'overview' | 'devices' | 'aicrm' | 'mcp' | 'calendar';

interface McpManifest {
  server: string;
  version: string;
  description: string;
  authMode: string;
  tools: Array<{ name: string; description: string; inputSchema: Record<string, string> }>;
}

export const IntegrationsAndDevicesView: React.FC<IntegrationsAndDevicesViewProps> = ({
  notes,
  devices,
  integrations,
  calendarEvents,
  conflicts,
  onSyncDevice,
  onToggleIntegration,
  onSyncCrmDraft,
  onResolveConflict,
  onOpenNote,
  onGeneratePrepBrief,
  prepLoadingId,
}) => {
  const [tab, setTab] = useState<IntTab>('overview');
  const [manifest, setManifest] = useState<McpManifest | null>(null);
  const [selectedTool, setSelectedTool] = useState('search_meetings');
  const [toolQuery, setToolQuery] = useState('Martí');
  const [mcpOutput, setMcpOutput] = useState<string>('');
  const [mcpLoading, setMcpLoading] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  const crmNotes = notes.filter((n) => !n.inTrash && n.crmDraft);
  const openConflicts = conflicts.filter((c) => !c.resolved);

  useEffect(() => {
    fetch('/api/mcp/manifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: McpManifest | null) => {
        if (d) setManifest(d);
      })
      .catch(() => {});
  }, []);

  const runMcpTool = async () => {
    setMcpLoading(true);
    try {
      const notesSnapshot = notes
        .filter((n) => !n.inTrash)
        .map((n) => ({
          id: n.id,
          title: n.title,
          dateLabel: n.dateLabel,
          source: n.source,
          manualNotes: n.manualNotes,
          summary: n.generatedVersions[0]?.summary || '',
          customerName: n.entityLink?.customerName || n.entityLink?.company || '',
          actionItems: n.actionItems.map((a) => ({
            task: a.task,
            owner: a.owner,
            deadline: a.deadline,
            status: a.status,
          })),
          rawTranscript: n.rawTranscript.map((s) => ({
            timeLabel: s.timeLabel,
            speaker: s.speaker,
            sourceText: s.sourceText,
          })),
        }));

      const resp = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: selectedTool,
          params:
            selectedTool === 'search_meetings'
              ? { query: toolQuery }
              : selectedTool === 'get_customer_meetings'
              ? { customerName: toolQuery }
              : { meetingId: toolQuery || notes[0]?.id },
          notesSnapshot,
        }),
      });
      const data = await resp.json();
      setMcpOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setMcpOutput(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : '调用失败' }, null, 2));
    } finally {
      setMcpLoading(false);
    }
  };

  const mcpClientConfig = JSON.stringify(
    {
      mcpServers: {
        vamx: {
          url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/api/mcp/manifest`,
          auth: 'Bearer <WORKSPACE_SCOPED_TOKEN>',
        },
      },
    },
    null,
    2
  );

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Plug className="w-5 h-5 text-[#2563EB]" />
            应用连接与设备协同
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            管理 PC / APP / VAMX 录音硬件多端同步、AICRM 跟进审核、VAMX MCP 开放接口及日程日历。
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90 text-xs overflow-x-auto">
          {(
            [
              { id: 'overview', label: '连接总览' },
              { id: 'devices', label: `设备协同${openConflicts.length > 0 ? ` (${openConflicts.length})` : ''}` },
              { id: 'aicrm', label: `AICRM (${crmNotes.length})` },
              { id: 'mcp', label: 'VAMX MCP' },
              { id: 'calendar', label: '日历连接' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap ${
                tab === item.id ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {integrations.map((intg) => (
            <div key={intg.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                      {intg.category}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{intg.name}</h3>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      intg.connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {intg.connected ? '已连接' : '未连接'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{intg.description}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {intg.permissions.map((perm, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-slate-50 border border-slate-200/70 text-slate-600 inline-flex items-center gap-1">
                      <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400">
                  {intg.lastSyncLabel ? `最近状态：${intg.lastSyncLabel}` : '尚未授权启用'}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleIntegration(intg.id)}
                  className={`h-8 px-3 rounded-lg font-semibold ${
                    intg.connected
                      ? 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                      : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                  }`}
                >
                  {intg.connected ? '断开授权' : '授权连接'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'devices' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {devices.map((dev) => {
              const Icon = dev.type === 'app' ? Smartphone : dev.type === 'pc' ? Laptop : HardDrive;
              return (
                <div key={dev.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{dev.name}</h3>
                        <p className="text-xs text-slate-500">{dev.model}</p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        dev.connectionStatus === 'connected'
                          ? 'bg-emerald-50 text-emerald-700'
                          : dev.connectionStatus === 'syncing'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {dev.connectionStatus === 'connected'
                        ? '已连接'
                        : dev.connectionStatus === 'syncing'
                        ? '同步中'
                        : '待机'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    {dev.batteryPct !== undefined && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                        电量 {dev.batteryPct}%
                      </span>
                    )}
                    {dev.storageUsedPct !== undefined && (
                      <span className="tabular-nums">存储已用 {dev.storageUsedPct}%</span>
                    )}
                    <span>最近同步：{dev.lastSyncedAt}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className={dev.pendingFiles > 0 ? 'text-amber-700 font-medium' : 'text-slate-400'}>
                      {dev.pendingFiles > 0 ? `有 ${dev.pendingFiles} 个录音文件待同步入知识库` : '无待同步文件'}
                    </span>
                    {dev.type !== 'pc' && (
                      <button
                        type="button"
                        onClick={() => onSyncDevice(dev.id)}
                        className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        同步入知识库
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {openConflicts.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                多端编辑版本冲突待处理 ({openConflicts.length})
              </h3>
              {openConflicts.map((c) => (
                <div key={c.id} className="bg-amber-50/50 border border-amber-200 rounded-2xl p-5 space-y-3 text-xs">
                  <div className="font-bold text-slate-900">{c.meetingTitle}</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">{c.localUpdatedAt}</div>
                      <p className="text-slate-800">{c.localPreview}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-blue-200 space-y-1">
                      <div className="text-[11px] font-semibold text-[#2563EB]">{c.remoteUpdatedAt}</div>
                      <p className="text-slate-800">{c.remotePreview}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'local')}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium"
                    >
                      保留 PC 端版本
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'remote')}
                      className="h-8 px-3 rounded-lg border border-blue-200 bg-[#EEF4FF] text-[#2563EB] font-medium"
                    >
                      采用 APP 端版本
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'keep-both')}
                      className="h-8 px-3 rounded-lg bg-slate-900 text-white font-semibold"
                    >
                      合并保留两份内容
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'aicrm' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
            安全规则：所有会议提取的客户需求与报价仅生成待审核草稿，须经用户确认后同步至 AICRM，绝不将未确认的采购意向写入正式订单。
          </div>
          {crmNotes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 py-12 text-center text-xs text-slate-400">
              暂无待确认的 AICRM 跟进草稿，可在任意会议详情页「AI 纪要 → AICRM 跟进草稿」一键提取。
            </div>
          ) : (
            crmNotes.map((n) => {
              const draft = n.crmDraft!;
              return (
                <div key={n.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {draft.customerName}
                        {draft.contactName ? ` · ${draft.contactName}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenNote(n.id)}
                        className="text-[#2563EB] hover:underline mt-0.5"
                      >
                        来源会议：{n.title}（{draft.meetingTime}）
                      </button>
                    </div>
                    {draft.status === 'synced' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        已同步 {draft.syncedAt}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSyncCrmDraft(n.id)}
                        className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                      >
                        确认并同步至 AICRM
                      </button>
                    )}
                  </div>
                  <p className="text-slate-700 leading-relaxed">{draft.summary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200/60">
                    <div><span className="text-slate-400">报价状态：</span>{draft.quoteStatus}</div>
                    <div><span className="text-slate-400">采购意向：</span>{draft.purchaseIntent}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'mcp' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">VAMX MCP 开放工具清单</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {manifest ? `${manifest.server} v${manifest.version} · ${manifest.authMode}` : '加载中...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(mcpClientConfig).catch(() => {});
                  setCopiedConfig(true);
                  setTimeout(() => setCopiedConfig(false), 1500);
                }}
                className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1"
              >
                {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                复制接入配置
              </button>
            </div>

            <div className="space-y-2">
              {(manifest?.tools || []).map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => setSelectedTool(t.name)}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition-colors ${
                    selectedTool === t.name
                      ? 'border-[#2563EB] bg-[#EEF4FF]/50'
                      : 'border-slate-200/80 hover:border-blue-200'
                  }`}
                >
                  <div className="font-mono font-semibold text-slate-900">{t.name}</div>
                  <div className="text-slate-500 mt-0.5">{t.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 flex flex-col">
            <h3 className="text-sm font-bold text-slate-900">MCP 接口在线调试</h3>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={toolQuery}
                onChange={(e) => setToolQuery(e.target.value)}
                placeholder="输入检索关键词或会议 ID..."
                className="flex-1 h-9 px-3 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void runMcpTool()}
                disabled={mcpLoading}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                {mcpLoading ? '调用中...' : '执行测试'}
              </button>
            </div>
            <pre className="flex-1 min-h-[260px] max-h-[380px] overflow-auto p-4 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono leading-relaxed">
              {mcpOutput || `// 点击「执行测试」调用 /api/mcp/execute\n// 当前选择工具: ${selectedTool}`}
            </pre>
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
            隐私承诺：日历同步仅用于展示即将开始的会议和关联历史资料生成会前简报，绝不因日程开始而未经用户授权自动启动录音。
          </div>
          <div className="space-y-3">
            {calendarEvents.map((ev) => (
              <div key={ev.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex flex-col items-center justify-center shrink-0">
                      <span className="text-lg font-bold leading-none tabular-nums">{ev.day}</span>
                      <span className="text-[10px] font-medium mt-0.5">{ev.monthLabel}</span>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{ev.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar className="w-3 h-3" />
                          {ev.timeRange}
                        </span>
                        <span>· {ev.platform}</span>
                        <span>· 参会：{ev.attendees.join('、')}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGeneratePrepBrief(ev)}
                    disabled={prepLoadingId === ev.id}
                    className="h-8 px-3 rounded-lg bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {prepLoadingId === ev.id ? '生成中...' : '生成会前简报'}
                  </button>
                </div>
                {ev.briefMarkdown && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {ev.briefMarkdown}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
