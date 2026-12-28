import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TEMPLATE_CATEGORIES } from '../../data/meetingNotesSpec';
import { MeetingTemplateItem } from '../../types/meetingNotes';

interface TemplateCatalogModalProps {
  isOpen: boolean;
  templates: MeetingTemplateItem[];
  selectedTemplateId: string;
  initialMode?: 'list' | 'create';
  onSelectTemplate: (template: MeetingTemplateItem) => void;
  onCreateCustomTemplate: (template: MeetingTemplateItem) => void;
  onUpdateCustomTemplate?: (template: MeetingTemplateItem) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
  onClose: () => void;
}

type CategoryFilter = '常用推荐' | '全部' | MeetingTemplateItem['category'];

export const TemplateCatalogModal: React.FC<TemplateCatalogModalProps> = ({
  isOpen,
  templates,
  selectedTemplateId,
  initialMode = 'list',
  onSelectTemplate,
  onCreateCustomTemplate,
  onUpdateCustomTemplate,
  onDeleteCustomTemplate,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'editor'>('list');
  const [category, setCategory] = useState<CategoryFilter>('常用推荐');
  const [query, setQuery] = useState('');

  // Independent editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<MeetingTemplateItem['category']>('自定义');
  const [formDesc, setFormDesc] = useState('');
  const [formPrompt, setFormPrompt] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPendingDeleteId(null);
    setQuery('');
    setCategory('常用推荐');
    if (initialMode === 'create') {
      openCreateEditor();
    } else {
      setViewMode('list');
      setEditingId(null);
    }
  }, [isOpen, initialMode]);

  const openCreateEditor = () => {
    setEditingId(null);
    setFormName('');
    setFormCategory('自定义');
    setFormDesc('');
    setFormPrompt('');
    setViewMode('editor');
  };

  const openEditEditor = (tpl: MeetingTemplateItem) => {
    setEditingId(tpl.id);
    setFormName(tpl.name);
    setFormCategory(tpl.category);
    setFormDesc(tpl.description);
    setFormPrompt(tpl.promptInstruction);
    setViewMode('editor');
  };

  const openDuplicateEditor = (tpl: MeetingTemplateItem) => {
    setEditingId(null);
    setFormName(`${tpl.name} 副本`);
    setFormCategory('自定义');
    setFormDesc(tpl.description);
    setFormPrompt(tpl.promptInstruction);
    setViewMode('editor');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      if (category === '常用推荐') {
        return Boolean(t.isRecommended || t.isCustom);
      }
      if (category === '全部') return true;
      return t.category === category;
    });
  }, [templates, category, query]);

  if (!isOpen) return null;

  const handleSave = (applyAfter: boolean) => {
    const cleanName = formName.trim();
    const cleanPrompt = formPrompt.trim();
    if (!cleanName || !cleanPrompt) return;

    const payload: MeetingTemplateItem = {
      id: editingId || `tpl-custom-${Date.now()}`,
      name: cleanName,
      category: formCategory,
      description: formDesc.trim() || '自定义总结模板',
      promptInstruction: cleanPrompt,
      isCustom: true,
    };

    if (editingId && onUpdateCustomTemplate) {
      onUpdateCustomTemplate(payload);
    } else {
      onCreateCustomTemplate(payload);
    }

    if (applyAfter) {
      onSelectTemplate(payload);
      onClose();
    } else {
      setViewMode('list');
      setEditingId(null);
    }
  };

  const handleDelete = (id: string) => {
    onDeleteCustomTemplate?.(id);
    setPendingDeleteId(null);
    if (viewMode === 'editor' && editingId === id) {
      setViewMode('list');
      setEditingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {viewMode === 'editor' && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setEditingId(null);
                }}
                aria-label="返回模板列表"
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                返回
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>
                  {viewMode === 'editor'
                    ? editingId
                      ? '编辑自定义模板'
                      : '新建自定义模板'
                    : '总结模板'}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {viewMode === 'editor'
                  ? '保存后可随时在任意会议或音视频记录中复用，不会覆盖原始转写与人工笔记。'
                  : '基于当前原始记录按模板重新总结，不重复转写、不覆盖人工笔记与重点标记。'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Independent Editor View (NOT stacked with template list) */}
        {viewMode === 'editor' ? (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    模板名称 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="例如：跨境选品周会总结"
                    autoFocus
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">业务分类</label>
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as MeetingTemplateItem['category'])
                    }
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-[#2563EB]"
                  >
                    {TEMPLATE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">模板描述</label>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="一句话说明该模板适合什么场景（可选）"
                  className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  AI 生成指令 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={7}
                  value={formPrompt}
                  onChange={(e) => setFormPrompt(e.target.value)}
                  placeholder="描述希望 AI 重点提取的内容与结构，例如：&#10;- 核心结论与已确认决策&#10;- 每个 SKU 的报价、毛利率与交期&#10;- 待办事项（负责人与截止时间）"
                  className="w-full p-3.5 text-xs leading-relaxed bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-[#2563EB] resize-y"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
              <div>
                {editingId && onDeleteCustomTemplate && (
                  pendingDeleteId === editingId ? (
                    <div className="inline-flex items-center gap-2 text-xs">
                      <span className="text-rose-600 font-medium">确认删除此模板？</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(editingId)}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-700"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="h-8 px-2 text-slate-500 hover:text-slate-800"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(editingId)}
                      className="h-9 px-3 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      删除模板
                    </button>
                  )
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('list');
                    setEditingId(null);
                  }}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={!formName.trim() || !formPrompt.trim()}
                  className="h-9 px-3.5 rounded-lg border border-blue-200 bg-[#EEF4FF] hover:bg-blue-100 text-xs font-semibold text-[#2563EB] disabled:opacity-50"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={!formName.trim() || !formPrompt.trim()}
                  className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                >
                  保存并应用
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Browse / Catalog View */
          <>
            <div className="px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 shrink-0">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索全部总结模板..."
                  className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-[#2563EB]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="清空搜索"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={openCreateEditor}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                新建自定义模板
              </button>
            </div>

            {!query.trim() && (
              <div className="px-6 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto shrink-0">
                {(['常用推荐', '全部', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      category === cat
                        ? 'bg-[#EEF4FF] text-[#2563EB]'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {cat === '全部' ? `全部 (${templates.length})` : cat}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6">
              {filtered.length === 0 ? (
                <div className="py-12 text-center space-y-2.5">
                  <div className="text-sm font-medium text-slate-700">未找到匹配的模板</div>
                  <div className="text-xs text-slate-400">可尝试更换关键词或新建自定义总结模板</div>
                  <div className="pt-1 flex items-center justify-center gap-2">
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50"
                      >
                        清空搜索
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openCreateEditor}
                      className="h-8 px-3.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8]"
                    >
                      新建自定义模板
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filtered.map((tpl) => {
                    const selected = tpl.id === selectedTemplateId;
                    const confirmingDelete = pendingDeleteId === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          selected
                            ? 'border-[#2563EB] bg-[#EEF4FF]/40 ring-1 ring-[#2563EB]/20'
                            : 'border-slate-200/90 bg-white hover:border-blue-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTemplate(tpl);
                            onClose();
                          }}
                          className="text-left space-y-1.5 flex-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                tpl.isCustom
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {tpl.isCustom ? '自定义' : tpl.category}
                            </span>
                            {selected && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563EB]">
                                <Check className="w-3.5 h-3.5" />
                                当前使用
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                          <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                            {tpl.description}
                          </p>
                        </button>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTemplate(tpl);
                              onClose();
                            }}
                            className={`text-xs font-medium transition-colors ${
                              selected
                                ? 'text-[#2563EB]'
                                : 'text-slate-600 hover:text-[#2563EB]'
                            }`}
                          >
                            {selected ? '重新应用' : '应用模板'}
                          </button>

                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleDelete(tpl.id)}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white font-medium hover:bg-rose-700"
                              >
                                删除
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="text-slate-400 hover:text-slate-700"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              {tpl.isCustom && onUpdateCustomTemplate && (
                                <button
                                  type="button"
                                  onClick={() => openEditEditor(tpl)}
                                  title="编辑"
                                  className="p-1 rounded text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDuplicateEditor(tpl)}
                                title={tpl.isCustom ? '复制模板' : '复制为自定义模板'}
                                className="p-1 rounded text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {tpl.isCustom && onDeleteCustomTemplate && (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(tpl.id)}
                                  title="删除"
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!query.trim() && category === '常用推荐' && templates.length > filtered.length && (
                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => setCategory('全部')}
                    className="h-8 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors"
                  >
                    查看全部模板（共 {templates.length} 个）
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
