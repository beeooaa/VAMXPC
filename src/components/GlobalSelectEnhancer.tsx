import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

interface SelectOptionItem {
  kind: 'option';
  value: string;
  label: string;
  disabled: boolean;
  index: number;
}

interface SelectGroupHeader {
  kind: 'group';
  label: string;
}

type MenuEntry = SelectOptionItem | SelectGroupHeader;

interface OpenSelectState {
  element: HTMLSelectElement;
  entries: MenuEntry[];
  selectedValue: string;
  activeIndex: number;
  rect: DOMRect;
}

function readSelectEntries(select: HTMLSelectElement): MenuEntry[] {
  const entries: MenuEntry[] = [];
  let optIndex = 0;

  Array.from(select.children).forEach((child) => {
    if (child.tagName === 'OPTGROUP') {
      const group = child as HTMLOptGroupElement;
      if (group.label) {
        entries.push({ kind: 'group', label: group.label });
      }
      Array.from(group.children).forEach((sub) => {
        if (sub.tagName === 'OPTION') {
          const opt = sub as HTMLOptionElement;
          entries.push({
            kind: 'option',
            value: opt.value,
            label: opt.textContent?.trim() || opt.label || opt.value,
            disabled: Boolean(opt.disabled || group.disabled),
            index: optIndex++,
          });
        }
      });
    } else if (child.tagName === 'OPTION') {
      const opt = child as HTMLOptionElement;
      entries.push({
        kind: 'option',
        value: opt.value,
        label: opt.textContent?.trim() || opt.label || opt.value,
        disabled: Boolean(opt.disabled),
        index: optIndex++,
      });
    }
  });

  return entries;
}

function setNativeSelectValue(select: HTMLSelectElement, nextValue: string) {
  const previousValue = select.value;
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(select, nextValue);
  } else {
    select.value = nextValue;
  }
  if (previousValue !== nextValue) {
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

export const GlobalSelectEnhancer: React.FC = () => {
  const [openState, setOpenState] = useState<OpenSelectState | null>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    opacity: 0,
    pointerEvents: 'none',
  });
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openStateRef = useRef<OpenSelectState | null>(null);

  useEffect(() => {
    openStateRef.current = openState;
  }, [openState]);

  const closeMenu = useCallback((restoreFocus = false) => {
    const current = openStateRef.current;
    if (current) {
      current.element.removeAttribute('data-vamx-select-open');
      if (restoreFocus && current.element.isConnected) {
        current.element.focus({ preventScroll: true });
      }
    }
    setOpenState(null);
  }, []);

  const openForSelect = useCallback((select: HTMLSelectElement) => {
    if (
      select.disabled ||
      select.multiple ||
      select.size > 1 ||
      select.hasAttribute('data-native-select')
    ) {
      return;
    }

    const prev = openStateRef.current;
    if (prev?.element === select) {
      closeMenu(true);
      return;
    }
    if (prev) {
      prev.element.removeAttribute('data-vamx-select-open');
    }

    const entries = readSelectEntries(select);
    const selectable = entries.filter((e): e is SelectOptionItem => e.kind === 'option');
    if (selectable.length === 0) return;

    const currentVal = select.value;
    const selectedOpt = selectable.find((o) => o.value === currentVal);
    const initialActive = selectedOpt ? selectedOpt.index : (selectable.find((o) => !o.disabled)?.index ?? -1);

    select.setAttribute('data-vamx-select-open', 'true');
    select.focus({ preventScroll: true });
    setOpenState({
      element: select,
      entries,
      selectedValue: currentVal,
      activeIndex: initialActive,
      rect: select.getBoundingClientRect(),
    });
  }, [closeMenu]);

  const commitOption = useCallback((opt: SelectOptionItem) => {
    const current = openStateRef.current;
    if (!current || opt.disabled) return;
    setNativeSelectValue(current.element, opt.value);
    closeMenu(true);
  }, [closeMenu]);

  // Capture pointer & keyboard interactions on every native <select> across the app
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (menuRef.current && menuRef.current.contains(target)) {
        return;
      }
      const select = target.closest('select') as HTMLSelectElement | null;
      if (
        select &&
        !select.disabled &&
        !select.multiple &&
        select.size <= 1 &&
        !select.hasAttribute('data-native-select')
      ) {
        e.preventDefault();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (menuRef.current && menuRef.current.contains(target)) {
        return;
      }
      const select = target.closest('select') as HTMLSelectElement | null;
      if (
        select &&
        !select.disabled &&
        !select.multiple &&
        select.size <= 1 &&
        !select.hasAttribute('data-native-select')
      ) {
        e.preventDefault();
        openForSelect(select);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (menuRef.current && menuRef.current.contains(target)) {
        return;
      }

      const select = target.closest('select') as HTMLSelectElement | null;
      if (select && !select.disabled && !select.multiple && select.size <= 1 && !select.hasAttribute('data-native-select')) {
        e.preventDefault();
        openForSelect(select);
        return;
      }

      if (openStateRef.current) {
        closeMenu(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const current = openStateRef.current;
      const target = e.target as HTMLElement | null;

      if (!current) {
        if (target?.tagName === 'SELECT') {
          const select = target as HTMLSelectElement;
          if (
            !select.disabled &&
            !select.multiple &&
            select.size <= 1 &&
            !select.hasAttribute('data-native-select') &&
            (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')
          ) {
            e.preventDefault();
            openForSelect(select);
          }
        }
        return;
      }

      const enabledOpts = current.entries.filter(
        (entry): entry is SelectOptionItem => entry.kind === 'option' && !entry.disabled
      );
      if (enabledOpts.length === 0) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }

      if (e.key === 'Tab') {
        closeMenu(false);
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const pos = enabledOpts.findIndex((o) => o.index === current.activeIndex);
        const next = enabledOpts[(pos + 1) % enabledOpts.length];
        setOpenState((prev) => (prev ? { ...prev, activeIndex: next.index } : prev));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        const pos = enabledOpts.findIndex((o) => o.index === current.activeIndex);
        const next = enabledOpts[(pos - 1 + enabledOpts.length) % enabledOpts.length];
        setOpenState((prev) => (prev ? { ...prev, activeIndex: next.index } : prev));
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        setOpenState((prev) => (prev ? { ...prev, activeIndex: enabledOpts[0].index } : prev));
        return;
      }

      if (e.key === 'End') {
        e.preventDefault();
        setOpenState((prev) =>
          prev ? { ...prev, activeIndex: enabledOpts[enabledOpts.length - 1].index } : prev
        );
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const active = enabledOpts.find((o) => o.index === current.activeIndex);
        if (active) commitOption(active);
      }
    };

    const onScrollOrResize = (e: Event) => {
      const current = openStateRef.current;
      if (!current) return;
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      closeMenu(false);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onScrollOrResize, true);
    window.addEventListener('scroll', onScrollOrResize, true);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onScrollOrResize, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      if (openStateRef.current) {
        openStateRef.current.element.removeAttribute('data-vamx-select-open');
      }
    };
  }, [closeMenu, commitOption, openForSelect]);

  // Compute crisp viewport-safe menu position
  useLayoutEffect(() => {
    if (!openState) return;
    const { rect } = openState;
    const margin = 12;
    const gap = 6;
    const maxW = Math.min(340, window.innerWidth - margin * 2);
    const minW = Math.min(maxW, Math.max(rect.width, 132));
    const spaceBelow = window.innerHeight - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxH = Math.max(110, Math.min(280, openUp ? spaceAbove : spaceBelow));

    const menuWidth = menuRef.current?.offsetWidth || minW;
    let left = rect.left;
    if (left + menuWidth > window.innerWidth - margin) {
      left = Math.max(margin, rect.right - menuWidth);
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));

    setMenuStyle({
      position: 'fixed',
      left,
      top: openUp ? undefined : rect.bottom + gap,
      bottom: openUp ? window.innerHeight - rect.top + gap : undefined,
      minWidth: minW,
      maxWidth: maxW,
      maxHeight: maxH,
      opacity: 1,
      zIndex: 200,
    });
  }, [openState]);

  // Scroll active/selected option into view on keyboard move or initial open
  useEffect(() => {
    if (!openState || !menuRef.current) return;
    const activeEl = menuRef.current.querySelector(
      `[data-select-opt-index="${openState.activeIndex}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [openState?.activeIndex, openState?.element]);

  if (!openState || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="listbox"
      data-vamx-select-menu
      style={menuStyle}
      className="projection-scroll overflow-y-auto rounded-xl bg-white border border-slate-200/90 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.05)] p-1.5 select-none"
    >
      {openState.entries.map((entry, idx) => {
        if (entry.kind === 'group') {
          return (
            <div
              key={`grp-${idx}-${entry.label}`}
              className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-wide text-slate-400"
            >
              {entry.label}
            </div>
          );
        }

        const isSelected = entry.value === openState.selectedValue;
        const isActive = entry.index === openState.activeIndex;

        return (
          <button
            key={`opt-${entry.index}-${entry.value}`}
            type="button"
            role="option"
            aria-selected={isSelected}
            disabled={entry.disabled}
            data-select-opt-index={entry.index}
            onMouseEnter={() => {
              if (!entry.disabled) {
                setOpenState((prev) => (prev ? { ...prev, activeIndex: entry.index } : prev));
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
              commitOption(entry);
            }}
            className={`w-full px-2.5 py-2 rounded-lg text-left text-[12.5px] flex items-center justify-between gap-3 transition-colors ${
              entry.disabled
                ? 'text-slate-300 cursor-not-allowed'
                : isSelected
                ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                : isActive
                ? 'bg-slate-100/90 text-slate-900'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="truncate">{entry.label}</span>
            {isSelected && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
          </button>
        );
      })}
    </div>,
    document.body
  );
};
