import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Sparkles, X } from 'lucide-react';
import { TEMPLATE_CATEGORIES } from '../../data/meetingNotesSpec';
import { MeetingTemplateItem } from '../../types/meetingNotes';

interface TemplateCatalogModalProps {
  isOpen: boolean;
  templates: MeetingTemplateItem[];
  selectedTemplateId: string;
  onSelectTemplate: (template: MeetingTemplateItem) => void;
  onCreateCustomTemplate: (template: MeetingTemplateItem) => void;
  onClose: () => void;
}

export const TemplateCatalogModal: React.FC<TemplateCatalogModalProps> = ({
  isOpen,
  templates,
  selectedTemplateId,
  onSelectTemplate,
  onCreateCustomTemplate,
  onClose,
}) => {
  const [category, setCategory] = useState<'全部' | MeetingTemplateItem['category']>('全部');
  const [query, setQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (category !== '全部' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [templates, category, query]);

  if (!isOpen) return null;

  const handleSaveCustom = () => {
    if (!customName.trim() || !customPrompt.trim()) return;
    const tpl: MeetingTemplateItem = {
      id: `tpl-custom-${Date.now()}`,
      name: customName.trim(),
      category: '自定义',
      description: customDesc.trim() || '用户自定义会议总结与分析模板',
      promptInstruction: customPrompt.trim(),
      usageCount: '自定义',
      isCustom: true,
    };
    onCreateCustomTemplate(tpl);
    onSelectTemplate(tpl);
    setCustomName('');
    setCustomDesc('');
    setCustomPrompt('');
    setShowCustomForm(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              行业模板与自定义模板库
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              复用 VAMX 10,000+ 会议与行业模板体系，同一份会议可使用不同模板重复生成且不覆盖原始记录。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索模板（如：客户需求、商务谈判、技术评审...）"
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-[#2563EB]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="h-9 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            新建自定义模板
          </button>
        </div>

        <div className="px-6 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          {(['全部', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                category === cat ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {showCustomForm && (
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-3">
              <div className="text-xs font-semibold text-blue-900">新建自定义总结模板</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="模板名称（如：跨境电商选品周会模板）"
                  className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <input
                  type="text"
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="简短描述（可选）"
                  className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <textarea
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="输入 AI 生成指令（例如：请重点提取每个 SKU 的毛利率、起订量、供应链交期及待办责任人）"
                className="w-full p-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="h-8 px-3 rounded-lg text-xs text-slate-600 hover:bg-white border border-slate-200"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  disabled={!customName.trim() || !customPrompt.trim()}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  保存并应用
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filtered.map((tpl) => {
              const selected = tpl.id === selectedTemplateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onSelectTemplate(tpl);
                    onClose();
                  }}
                  className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                    selected
                      ? 'border-[#2563EB] bg-[#EEF4FF]/50 ring-1 ring-[#2563EB]/20'
                      : 'border-slate-200/90 bg-white hover:border-blue-300 hover:shadow-xs'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                        {tpl.category}
                      </span>
                      {selected && <Check className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{tpl.description}</p>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {tpl.isCustom ? '用户自定义模板' : `复用次数 ${tpl.usageCount}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
