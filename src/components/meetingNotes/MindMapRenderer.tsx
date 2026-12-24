import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Download, GitBranch } from 'lucide-react';
import { MindMapNode } from '../../types/meetingNotes';

interface MindMapRendererProps {
  root: MindMapNode;
  title?: string;
}

const BRANCH_COLORS = [
  { border: 'border-blue-300', bg: 'bg-blue-50/80', text: 'text-blue-900', line: 'bg-blue-200' },
  { border: 'border-emerald-300', bg: 'bg-emerald-50/80', text: 'text-emerald-900', line: 'bg-emerald-200' },
  { border: 'border-amber-300', bg: 'bg-amber-50/80', text: 'text-amber-900', line: 'bg-amber-200' },
  { border: 'border-violet-300', bg: 'bg-violet-50/80', text: 'text-violet-900', line: 'bg-violet-200' },
  { border: 'border-rose-300', bg: 'bg-rose-50/80', text: 'text-rose-900', line: 'bg-rose-200' },
];

export const MindMapRenderer: React.FC<MindMapRendererProps> = ({ root, title }) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(root, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || root.label || 'mindmap').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const branches = root.children || [];

  return (
    <div className="bg-slate-50/70 rounded-xl border border-slate-200/90 p-5 space-y-4 overflow-x-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <GitBranch className="w-4 h-4 text-[#2563EB]" />
          <span>会议结构思维导图（点击分支可展开/收起）</span>
        </div>
        <button
          type="button"
          onClick={handleExportJson}
          className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
        >
          <Download className="w-3 h-3" />
          导出导图 JSON
        </button>
      </div>

      <div className="min-w-[640px] flex items-center gap-6 py-2">
        {/* Root Node */}
        <div className="shrink-0 max-w-[200px] px-4 py-3 rounded-xl bg-slate-900 text-white shadow-sm">
          <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">中心主题</div>
          <div className="text-sm font-semibold leading-snug">{root.label}</div>
        </div>

        {/* Branches */}
        <div className="flex-1 flex flex-col gap-3 relative pl-6 border-l-2 border-slate-200">
          {branches.map((branch, idx) => {
            const palette = BRANCH_COLORS[idx % BRANCH_COLORS.length];
            const isCollapsed = collapsedIds.has(branch.id);
            const children = branch.children || [];
            return (
              <div key={branch.id} className="flex items-center gap-4 relative">
                <span className="absolute -left-6 top-1/2 -translate-y-1/2 w-6 h-[2px] bg-slate-200" />
                <button
                  type="button"
                  onClick={() => toggle(branch.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-lg border ${palette.border} ${palette.bg} ${palette.text} text-xs font-semibold inline-flex items-center gap-1.5 hover:shadow-xs transition-shadow`}
                >
                  {children.length > 0 &&
                    (isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                  <span>{branch.label}</span>
                  {branch.tag && (
                    <span className="px-1.5 py-0.2 rounded bg-white/80 text-[10px] font-medium">
                      {branch.tag}
                    </span>
                  )}
                </button>

                {!isCollapsed && children.length > 0 && (
                  <div className="flex flex-col gap-1.5 pl-4 border-l border-slate-200/90 relative">
                    {children.map((leaf) => (
                      <div
                        key={leaf.id}
                        className="relative px-3 py-1.5 rounded-lg bg-white border border-slate-200/90 text-xs text-slate-700 leading-snug"
                      >
                        <span className={`absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-[1px] ${palette.line}`} />
                        {leaf.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
