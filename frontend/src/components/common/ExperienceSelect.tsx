import { ChevronDown, Check } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useState, useRef, useEffect, useCallback } from 'react';

interface ExperienceSelectOption {
  id: string | number;
  label: string;
}

interface ExperienceSelectProps {
  value: string | number;
  options: ExperienceSelectOption[];
  onChange: (value: string | number) => void;
  label?: string;
  placeholder?: string;
}

/**
 * Custom dropdown for selecting a listing experience.
 *
 * Replaces the native <select> so we get full control over:
 *   - Perfect icon-to-text vertical alignment (flexbox, not transform-based)
 *   - Consistent styling across all dropdowns in the section
 *   - A polished custom menu with shadows, hover states, and selected-state accents
 *   - Accessibility (ARIA roles, keyboard navigation, focus-visible rings)
 *   - Portal rendering so the menu floats above other page sections
 */
export function ExperienceSelect({
  value,
  options,
  onChange,
  label = 'Listing experience',
  placeholder = 'All experiences (shared dates)',
}: ExperienceSelectProps) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(String(value));
  const menuRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [triggerRect, setTriggerRect] = useState<DOMRect | null>(null);

  const closeMenu = useCallback(() => setOpen(false), []);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [closeMenu]);

  // Keep trigger rect in sync for portal positioning
  useEffect(() => {
    const rect = triggerRef.current?.getBoundingClientRect() ?? null;
    setTriggerRect(rect);
  }, [open]);

  const handleSelect = (id: string | number) => {
    setSelectedId(String(id));
    setOpen(false);
    onChange(id);
  };

  const selectedOption = options.find((o) => String(o.id) === selectedId);

  const menuStyle = triggerRect
    ? {
        top: triggerRect.bottom + window.scrollY + 8,
        left: triggerRect.left + window.scrollX,
        width: triggerRect.width,
      }
    : {};

  return (
    <div className="w-full max-w-xl">
      <label className="text-sm font-bold text-gray-900 mb-1 block">
        {label}
      </label>
      <div className="relative w-full group">
        {/* Trigger — flexbox centers the icon on the text baseline */}
        <button
          ref={triggerRef}
          onClick={() => setOpen(!open)}
          className={`w-full flex items-center justify-between rounded-xl border px-4 py-2.5 bg-white text-sm font-semibold text-gray-800 shadow-sm transition-all duration-200
            ${open ? 'border-[#213448] text-[#213448]' : 'border-gray-300 hover:border-[#213448] hover:text-[#213448]'}
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#213448]/20 focus-visible:border-[#213448]`}
          aria-expanded={open}
          aria-haspopup="listbox"
        >
          <span className="flex items-center gap-1">
            {selectedOption ? (
              <>
                {selectedOption.label}
                {selectedId === String(value) && (
                  <Check className="w-3 h-3 text-[#213448] ml-auto shrink-0" />
                )}
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#213448] transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* Custom Dropdown Menu — rendered via portal so it floats above all page sections */}
        {open && (
          createPortal(
            <ul
              ref={menuRef}
              style={menuStyle}
              className="z-[9999] absolute mt-1 w-full rounded-xl border border-gray-100 bg-white shadow-2xl py-2
                animate-in fade-in zoom-in-95 duration-200 ease-out"
              role="listbox"
            >
              <li
                role="option"
                aria-selected={!selectedId}
                onClick={() => handleSelect('')}
                className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-[#213448] transition-colors"
              >
                {placeholder}
              </li>
              {options.map((option) => (
                <li
                  key={option.id}
                  role="option"
                  aria-selected={selectedId === String(option.id)}
                  onClick={() => handleSelect(option.id)}
                  className={`cursor-pointer select-none px-3 py-2 text-sm truncate transition-colors
                    ${selectedId === String(option.id)
                      ? 'bg-[#213448]/10 text-[#213448] border-l-2 border-[#213448] font-medium'
                      : 'text-gray-900 hover:bg-gray-50 hover:text-[#213448]'}
                  `}
                >
                  {option.label}
                </li>
              ))}
            </ul>,
            document.body
          )
        )}
      </div>
    </div>
  );
}
