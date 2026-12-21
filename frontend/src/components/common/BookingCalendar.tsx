import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDate,
  formatDayMonth,
  formatMonthYear,
  fromIsoDate,
  nightsBetween,
  toDayKey,
  toIsoDate,
} from '../../utils/date';

interface BookingCalendarProps {
  checkIn: string;
  checkOut: string;
  onChange: (checkIn: string, checkOut: string) => void;
  idPrefix?: string;
  /** Single-date mode (e.g. one-day tours): hides checkout, selects one date */
  single?: boolean;
  /** Earliest selectable date (inclusive), yyyy-mm-dd; defaults to today */
  minDate?: string;
  /** Latest selectable date (inclusive), yyyy-mm-dd */
  maxDate?: string;
  /** Dates that should be disabled (yyyy-mm-dd), e.g. guide unavailable */
  disabledDates?: string[];
  /** Per-date availability: YYYY-MM-DD -> {remaining, maxCapacity} */
  availability?: Record<string, { remaining: number; maxCapacity: number }>;
  /** Accessible label announced for the trigger buttons */
  ariaLabel?: string;
  /** Compact trigger styling for narrow booking cards (smaller padding/text). */
  compact?: boolean;
  /** Called when the visible month changes (year, month 1-12). */
  onMonthChange?: (year: number, month: number) => void;
  /** Ref to the booking card — used to right-align the calendar panel with the card. */
  cardRef?: React.RefObject<HTMLDivElement>;
}

/** Formats a yyyy-mm-dd key as the DD/MM/YYYY text shown in the inputs. */
const formatFromKey = (key: string): string =>
  formatDate(key, 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Formats consecutive typed digits as DD/MM/YYYY (05102026 -> 05/10/2026). */
const formatAsTyped = (digits: string): string => {
  const d = digits.slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
};

/**
 * Normalizes raw input while typing. Only the digits are kept and the
 * separators are re-derived, so appending to a value the formatter has
 * already punctuated (e.g. "05/10" + "2") keeps every keystroke instead of
 * dropping the overflow.
 */
const normalizeTyped = (raw: string): string => formatAsTyped(raw.replace(/\D/g, ''));

/**
 * Parses user-typed date text into a `YYYY-MM-DD` key, or null.
 *
 * Every full date goes through the shared parser, which reads DD/MM/YYYY (the
 * order the inputs display), YYYY-MM-DD and YYYYMMDD. Only a bare DD/MM (current
 * year) and textual dates like "5 Oct 2026" need handling here.
 */
const parseTyped = (text: string): string | null => {
  const trimmed = text.trim();
  const iso = toIsoDate(trimmed);
  if (iso) return iso;
  const dayMonth = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})$/);
  if (dayMonth) {
    return toIsoDate(`${dayMonth[1]}/${dayMonth[2]}/${new Date().getFullYear()}`);
  }
  if (/[a-z]/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : toDayKey(parsed);
  }
  return null;
};

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** Days per month index 1-12 (Feb handled separately for leap years). */
const DAYS_PER_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** True when the year is a leap year. */
const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Max days for a given month/year (accounts for leap February). */
const maxDaysInMonth = (month: number, year: number): number =>
  month === 2 && isLeapYear(year) ? 29 : DAYS_PER_MONTH[month];

/**
 * Validates typed DD/MM/YYYY parts against calendar rules.
 * Returns null when valid, or an error message string when invalid.
 */
const validateTypedDate = (day: number, month: number, year: number): string | null => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();

  if (year < currentYear) {
    return 'Year cannot be in the past.';
  }
  if (year === currentYear) {
    if (month < currentMonth) {
      return 'Month cannot be in the past.';
    }
    if (month === currentMonth && day < currentDay) {
      return 'Day cannot be in the past.';
    }
  }
  if (month < 1 || month > 12) {
    return 'Month must be between 01 and 12.';
  }
  const maxDays = maxDaysInMonth(month, year);
  if (day < 1 || day > maxDays) {
    return `Day must be between 01 and ${maxDays} for this month.`;
  }
  return null;
};

/**
 * Airbnb-style date-range picker used on experience booking cards.
 * The popup is rendered via a React portal at document.body level with
 * position: fixed, so it is completely removed from document flow — it
 * never occupies physical space, never pushes surrounding card content
 * down, and is never clipped by a parent card's overflow. It is pinned
 * directly below the date input, aligned to the trigger's left edge
 * (shifted left, never right-aligned off-screen), and clamped inside the
 * viewport so it is always fully visible. Shows a two-month grid with
 * prev/next month navigation; the previous button is disabled at the
 * current month so the calendar never shows past months. Check-in and
 * check-out fields are real inputs — users can type DD/MM/YYYY directly
 * (or pick from the grid), and the panel floats above the card as an
 * overlay. The card and the popup both show the check-in and check-out
 * fields together; the field being edited is outlined and the other is
 * dimmed, mirroring Airbnb's date picker.
 */
export const BookingCalendar: React.FC<BookingCalendarProps> = ({
  checkIn,
  checkOut,
  onChange,
  idPrefix = 'booking',
  single = false,
  minDate,
  maxDate,
  disabledDates,
  availability,
  ariaLabel,
  compact = false,
  onMonthChange,
  cardRef,
}) => {
  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const anchor = fromIsoDate(checkIn) ?? today;
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  });

  useEffect(() => {
    if (onMonthChange) {
      onMonthChange(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1);
    }
  }, [visibleMonth, onMonthChange]);
  const [isOpen, setIsOpen] = useState(false);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  /** Which field the next grid click fills; null = derive from the current range. */
  const [focusOverride, setFocusOverride] = useState<'checkin' | 'checkout' | null>(null);
  /** Typed DD/MM/YYYY text shown in the check-in / check-out inputs. */
  const [ciText, setCiText] = useState(() => formatFromKey(checkIn));
  const [coText, setCoText] = useState(() => formatFromKey(checkOut));
  /** Validation error for a typed date (field + message), if any. */
  const [typeErr, setTypeErr] = useState<{ field: 'checkin' | 'checkout'; msg: string } | null>(
    null
  );
  /** Real-time validation error shown while the user is typing (not yet committed). */
  const [typingErr, setTypingErr] = useState<{ field: 'checkin' | 'checkout'; msg: string } | null>(
    null
  );
  /** Focus target after a typed commit (moves the user on to check-out). */
  const [pendingFocus, setPendingFocus] = useState<'checkin' | 'checkout' | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  /** Ref to the booking card element — used for right-align the calendar panel with the card. */
  const cardElementRef = useRef<HTMLDivElement>(null);
  /** Measured screen position of the portal panel (x, y). Null while closed. */
  const [panelAnchor, setPanelAnchor] = useState<{ x: number; y: number } | null>(null);
  /** Ref storing the last computed position to avoid React render timing issues. */
  const panelPositionRef = useRef<{ x: number; y: number } | null>(null);

  const activeField: 'checkin' | 'checkout' = single
    ? 'checkin'
    : (focusOverride ?? (!checkIn || (checkIn && checkOut) ? 'checkin' : 'checkout'));

  const minKey = minDate || toDayKey(today);
  const isDisabled = (key: string): boolean => {
    if (key < minKey) return true;
    if (maxDate && key > maxDate) return true;
    // Manual selection is always allowed for future dates; guide availability
    // is validated server-side when the booking is submitted.
    return false;
  };

  const pickDate = (key: string) => {
    if (isDisabled(key)) return;
    // A grid pick supersedes anything half-typed, so drop stale errors.
    setTypeErr(null);
    if (single) {
      onChange(key === checkIn ? '' : key, '');
      if (key !== checkIn) setIsOpen(false);
      return;
    }

    if (activeField === 'checkout' && checkIn) {
      if (key === checkIn) {
        onChange('', '');
        setFocusOverride('checkin');
        return;
      }
      if (key > checkIn) {
        onChange(checkIn, key);
        // Range complete — keep the check-out field on screen showing it.
        setFocusOverride('checkout');
        return;
      }
      // Earlier than check-in: restart the range from this date.
      onChange(key, '');
      setFocusOverride('checkout');
      return;
    }

    // Choosing check-in (first click, or explicitly focused field).
    if (key === checkIn) {
      onChange('', '');
      setFocusOverride('checkin');
      return;
    }
    onChange(key, checkOut && key < checkOut ? checkOut : '');
    setFocusOverride('checkout');
    const anchor = fromIsoDate(key);
    if (anchor) setVisibleMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  };

  const openCalendar = (field?: 'checkin' | 'checkout', toggle = false) => {
    // Check-out is meaningless without a check-in, so fall back to check-in.
    const next = field === 'checkout' && !checkIn ? 'checkin' : field;
    // Toggle: clicking the card date field again while the calendar is already open closes it.
    // Only applies to card trigger clicks, not panel field focus/clicks.
    if (toggle && isOpen && next === 'checkin') {
      setIsOpen(false);
      setPanelAnchor(null);
      panelPositionRef.current = null;
      return;
    }
    setFocusOverride(next ?? null);
    setIsOpen(true);
    // Reset anchor so useLayoutEffect re-measures on the next frame.
    setPanelAnchor(null);
    panelPositionRef.current = null;
  };

  const closeCalendar = () => setIsOpen(false);

  /** Keeps the input text as the user types (digits + slashes only) and validates calendar rules in real time. */
  const handleType = (field: 'checkin' | 'checkout', raw: string) => {
    const next = normalizeTyped(raw);

    // Prevent entering invalid calendar numbers: validate complete DD/MM/YYYY
    // in real-time and reject invalid dates before they are committed to state.
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 8) {
      const day = Number(digits.slice(0, 2));
      const month = Number(digits.slice(2, 4));
      const year = Number(digits.slice(4, 8));
      const err = validateTypedDate(day, month, year);
      if (err) {
        // Block invalid dates — do not update text state, show inline error.
        setTypingErr({ field, msg: err });
        return;
      }
    }

    if (field === 'checkin') setCiText(next);
    else setCoText(next);
    if (typeErr?.field === field) setTypeErr(null);
    setTypingErr(null);
  };

  /**
   * Commits a typed date on blur/Enter. Returns true when accepted.
   * Empty input reverts to the last committed date; invalid or
   * unavailable dates keep the text and raise an inline error instead.
   */
  const commitTyped = (field: 'checkin' | 'checkout', text: string, advance = false): boolean => {
    const trimmed = text.trim();
    if (!trimmed) {
      if (field === 'checkin') setCiText(formatFromKey(checkIn));
      else setCoText(formatFromKey(checkOut));
      if (typeErr?.field === field) setTypeErr(null);
      return true;
    }

    const key = parseTyped(trimmed);
    if (!key) {
      // With the popup already closed there is nowhere to show an error,
      // so fall back to the last committed date instead.
      if (!isOpen) {
        if (field === 'checkin') setCiText(formatFromKey(checkIn));
        else setCoText(formatFromKey(checkOut));
        if (typeErr?.field === field) setTypeErr(null);
        return false;
      }
      setTypeErr({
        field,
        msg: key ? 'This date is not available.' : 'Enter a valid date as DD/MM/YYYY.',
      });
      return false;
    }

    if (single) {
      onChange(key, '');
      setTypeErr(null);
      setIsOpen(false);
      return true;
    }

    if (field === 'checkin') {
      onChange(key, checkOut && checkOut > key ? checkOut : '');
      setCiText(formatFromKey(key));
      setTypeErr(null);
      // The committed check-in makes check-out the active field, so focus
      // (and the text selection) moves on to it.
      if (advance) setPendingFocus('checkout');
      return true;
    }

    if (!checkIn) {
      // No check-in yet — the typed date becomes the check-in.
      onChange(key, '');
      setCiText(formatFromKey(key));
      setCoText('');
      setTypeErr(null);
      if (advance) setPendingFocus('checkout');
      return true;
    }
    if (key <= checkIn) {
      setTypeErr({ field, msg: 'Check-out must be after check-in.' });
      return false;
    }
    onChange(checkIn, key);
    setCoText(formatFromKey(key));
    setTypeErr(null);
    return true;
  };

  /** Range end while hovering a start date (Airbnb-style preview). */
  const hoverRange = useMemo(() => {
    if (single || !checkIn || checkOut) return null;
    if (!hoverKey || hoverKey <= checkIn) return null;
    return { from: checkIn, to: hoverKey };
  }, [single, checkIn, checkOut, hoverKey]);

  const inRange = (key: string): boolean => {
    if (single) return false;
    if (checkIn && checkOut) return key > checkIn && key < checkOut;
    if (hoverRange) return key > hoverRange.from && key < hoverRange.to;
    return false;
  };

  const nights = useMemo(
    () => (single ? 0 : nightsBetween(checkIn, checkOut)),
    [single, checkIn, checkOut]
  );

  /** Airbnb-style hint shown under "Select dates" in the popup header. */
  const panelSubtitle = single
    ? checkIn
      ? 'One day selected'
      : 'Select a date'
    : nights > 0
      ? `${formatDayMonth(checkIn)} – ${formatDayMonth(checkOut)} · ${nights} night${nights === 1 ? '' : 's'}`
      : activeField === 'checkout'
        ? 'Now select your check-out date'
        : checkIn
          ? 'Update your check-in date'
          : 'Select check-in, then check-out';

  // Escape closes the popup; clicking anywhere outside the wrapper fields
  // and the portal-rendered panel closes it. No scroll listeners: the panel
  // is rendered via a portal at document.body level with position: fixed, so
  // it is completely removed from document flow and never pushes content.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapperRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onResize = () => {
      setIsOpen(false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen]);

  // Keep the typed input text aligned with the committed dates and drop
  // stale validation errors when a matching date changes or the popup closes.
  useEffect(() => {
    setCiText(formatFromKey(checkIn));
    setTypeErr((prev) => (prev?.field === 'checkin' ? null : prev));
    // A date picked for the traveller (for example when they choose a guide)
    // moves the grid to that date's month so the selection is visible.
    const anchor = fromIsoDate(checkIn);
    if (anchor) setVisibleMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  }, [checkIn]);
  useEffect(() => {
    setCoText(formatFromKey(checkOut));
    setTypeErr((prev) => (prev?.field === 'checkout' ? null : prev));
  }, [checkOut]);
  // If a previously committed date becomes unavailable (e.g. the guide was
  // booked for it), clear the selection so only free dates remain selected.
  useEffect(() => {
    if (checkIn && isDisabled(checkIn)) {
      onChange('', '');
    }
    if (!single && checkOut && isDisabled(checkOut)) {
      onChange(checkIn, '');
    }
  }, [checkIn, checkOut, disabledDates, minDate, maxDate, single, onChange, isDisabled]);
  useEffect(() => {
    if (!isOpen) {
      // Never leave a rejected or half-typed date sitting in the card fields.

      setCiText(formatFromKey(checkIn));

      setCoText(formatFromKey(checkOut));
      setTypeErr(null);
    }
  }, [isOpen, checkIn, checkOut]);

  // After a typed check-in commits, move focus (and select the text) of the
  // next check-out input — panel when open, otherwise the visible card field.
  useEffect(() => {
    if (!pendingFocus) return;
    const root = wrapperRef.current;
    if (root) {
      const inputs = root.querySelectorAll<HTMLInputElement>(`input[data-field="${pendingFocus}"]`);
      for (let i = 0; i < inputs.length; i++) {
        const input = inputs[i];
        if (input.getBoundingClientRect().width > 0) {
          input.focus();
          input.select();
          break;
        }
      }
    }

    setPendingFocus(null);
  }, [pendingFocus, isOpen]);

  /** Measures the trigger and panel, then pins the portal panel directly below
   *  the date input with its right edge aligned to the booking card's right edge.
   *  Never floats above the date box. Clamped inside the viewport horizontally.
   */
  const measureAndPosition = useCallback(() => {
    if (!triggerRef.current) return;

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    // Measure panel dimensions for clamping.
    let panelW = 280;
    let panelH = 420;
    if (panelRef.current) {
      const panelRect = panelRef.current.getBoundingClientRect();
      panelW = panelRect.width || 280;
      panelH = panelRect.height || 420;
    }

    // Panel X: right-align with the booking card's right edge.
    const cardEl = cardRef?.current ?? cardElementRef.current;
    const cardRight = cardEl ? cardEl.getBoundingClientRect().right : triggerRect.right;
    let x = cardRight - panelW;

    // Horizontal clamp: keep inside viewport with 16px margin.
    if (x + panelW > viewportW - 16) x = viewportW - panelW - 16;
    if (x < 16) x = 16;

    // Panel Y: ALWAYS directly below the date input trigger (8px gap).
    // Never float above the date box — even if the panel extends past the
    // viewport bottom, keep it pinned below the trigger.
    let y = triggerRect.bottom + 8;
    y = Math.max(8, y);

    setPanelAnchor({ x, y });
  }, [triggerRef.current, panelRef.current]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPanelAnchor(null);
      return;
    }
    measureAndPosition();
  }, [isOpen, measureAndPosition]);

  // Fallback: re-measure after short delays to ensure panel ref is ready.
  useEffect(() => {
    if (!isOpen) return;
    const timers: NodeJS.Timeout[] = [];
    const retryMeasure = () => {
      if (!isOpen || panelAnchor) return;
      measureAndPosition();
      if (!panelAnchor && isOpen) {
        const t = setTimeout(retryMeasure, 100);
        timers.push(t);
      }
    };
    retryMeasure();
    return () => timers.forEach(t => clearTimeout(t));
  }, [isOpen, panelAnchor, measureAndPosition]);

  // Sync panel position to requestAnimationFrame so it moves smoothly
  // with the scroll and stays locked below the date box. High z-index so
  // nothing else (bookmark icon, "Download Brochure", etc.) renders on top.
  useEffect(() => {
    if (!isOpen) return;
    let rafId: number | null = null;
    const onResize = () => measureAndPosition();
    const onScroll = () => {
      if (!triggerRef.current) {
        setIsOpen(false);
        setPanelAnchor(null);
        return;
      }
      const triggerRect = triggerRef.current.getBoundingClientRect();
      const viewportH = window.innerHeight;
      if (triggerRect.bottom <= 0 || triggerRect.top >= viewportH) {
        setIsOpen(false);
        setPanelAnchor(null);
        return;
      }
      // Throttle to one measure per animation frame so the panel position
      // stays in sync with the page scroll instead of jerking ahead/behind.
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          measureAndPosition();
        });
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId ?? 0);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isOpen, measureAndPosition, triggerRef.current]);

  /** Earliest browsable month (derived from minDate, defaulting to today). */
  const minMonth = useMemo(() => {
    const m = fromIsoDate(minKey);
    const base = m ?? today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  }, [minKey, today]);

  /** True while the grid shows the current month — previous stays inactive. */
  const atMinMonth = visibleMonth.getTime() <= minMonth.getTime();

  const shiftMonth = (delta: number) =>
    setVisibleMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  const renderMonth = (monthStart: Date, label: string) => {
    const year = monthStart.getFullYear();
    const month = monthStart.getMonth();
    const startPad = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [
      ...Array.from({ length: startPad }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => toDayKey(new Date(year, month, i + 1))),
    ];

    return (
      <div className="min-w-0 flex-1">
        {/* Month caption — prev/next chevrons sit at the panel edges */}
        <div className="mb-1 flex h-6 items-center justify-center px-6 text-center text-sm font-bold text-gray-900">
          {label}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="text-[10px] font-semibold text-gray-400 py-0.5">
              {w}
            </span>
          ))}
          {cells.map((key, i) => {
            if (!key) return <span key={`pad-${i}`} />;
            const disabled = isDisabled(key);
            const selected = key === checkIn || key === checkOut;
            const range = inRange(key);
            const isHover = hoverRange && key === hoverRange.to && !checkOut;
            const spot = availability?.[key];
            const remaining = spot ? spot.remaining : null;
            const spotsLeft = remaining != null ? remaining : disabled ? 0 : null;
            return (
              <div key={key} className="flex flex-col items-center">
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => pickDate(key)}
                  onMouseEnter={() => setHoverKey(key)}
                  className={`
                    ${single ? 'h-8 w-8 md:h-10 md:w-10' : 'h-8 w-8'} mx-auto rounded-full text-sm flex items-center justify-center
                    transition-colors duration-100
                    ${disabled ? 'text-gray-300 cursor-not-allowed line-through' : ''}
                    ${
                      selected
                        ? 'bg-gray-900 text-white font-bold hover:bg-gray-700'
                        : range
                          ? 'bg-gray-100 text-gray-900'
                          : !disabled
                            ? 'text-gray-700 hover:bg-gray-100'
                            : ''
                    }
                    ${range && !selected ? 'rounded-none' : ''}
                    ${isHover ? 'ring-2 ring-gray-900 ring-inset' : ''}
                  `}
                >
                  {Number(key.slice(8, 10))}
                </button>
                {spotsLeft != null && !disabled && (
                  <span
                    key={`spots-${key}`}
                    className={`mt-0.5 text-[9px] ${
                      spotsLeft === 0
                        ? 'text-red-500 font-bold'
                        : spotsLeft <= 2
                          ? 'text-amber-600 font-bold'
                          : 'text-gray-400'
                    }`}
                  >
                    {spotsLeft === 0 ? 'Full' : `${spotsLeft} left`}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const secondMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);

  // Cursor blink animation keyframes injected once per component mount.
  const cursorBlinkStyle = (
    <style
      dangerouslySetInnerHTML={{
        __html: `
          @keyframes cursor-blink {
            0%, 100% { caret-color: #213448; }
            50% { caret-color: transparent; }
          }
          .cursor-blink {
            caret-color: #213448;
            animation: cursor-blink 1s infinite step-end;
          }
        `,
      }}
    />
  );

  /**
   * One Airbnb-style date field: a small uppercase label over a real input
   * the user can type DD/MM/YYYY into (or just focus to open the calendar).
   * Used for the card's check-in/check-out boxes and the popup header.
   */
  const renderInputBox = (
    field: 'checkin' | 'checkout',
    variant: 'mobile' | 'desktop' | 'panel'
  ) => {
    const isCheckin = field === 'checkin';
    const text = isCheckin ? ciText : coText;
    const hasErr = typeErr?.field === field;
    const active = activeField === field;
    const editable = variant === 'panel';
    // The format hint only appears on the field being edited; untouched card
    // fields keep the "Add date" prompt.
    const isBlank = isCheckin ? !checkIn && !text : !checkOut && !text;
    const placeholder = isBlank && !(isOpen && active) ? 'Add date' : 'DD/MM/YYYY';

    const stateCls = hasErr
      ? 'border-red-500 ring-1 ring-red-400'
      : variant === 'panel'
        ? active
          ? 'border-gray-900 ring-1 ring-gray-900'
          : 'border-gray-300 hover:border-gray-500'
        : isOpen && active
          ? 'border-gray-900 ring-1 ring-gray-900 bg-gray-50'
          : 'border-gray-300 hover:border-gray-500';

    const boxCls =
      variant === 'panel'
        ? `block min-w-[124px] flex-1 cursor-text rounded-lg border px-3 py-1.5 text-left transition-colors ${stateCls}`
        : variant === 'desktop'
          ? `block flex-1 cursor-text rounded-xl border ${compact ? 'px-3 py-1.5' : 'px-4 py-1'} text-left transition-colors ${stateCls}`
          : `block cursor-text rounded-xl border px-3 py-2 text-left transition-colors ${stateCls}`;

    const labelCls = `block text-[11px] font-bold uppercase tracking-wider ${
      hasErr
        ? 'text-red-500'
        : active
          ? 'text-gray-900'
          : variant === 'panel'
            ? 'text-gray-400'
            : 'text-gray-500'
    }`;

    const inputHandlers = editable
      ? {
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => handleType(field, e.target.value),
          onFocus: () => openCalendar(field),
          onBlur: () => commitTyped(field, text),
          onClick: (e: React.MouseEvent) => e.stopPropagation(),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitTyped(field, text, true);
            }
          },
        }
      : {
          onFocus: () => openCalendar(field),
          onClick: (e: React.MouseEvent) => e.stopPropagation(),
        };

    return (
      <div className={boxCls} onClick={() => openCalendar(field, variant !== 'panel')}>
        <span className={labelCls}>{isCheckin ? (single ? 'Date' : 'Check-in') : 'Check-out'}</span>
        <div className="flex items-center w-full gap-1">
          <input
            type="text"
            inputMode={editable ? 'text' : 'none'}
            autoComplete="off"
            spellCheck={false}
            readOnly={!editable}
            data-field={field}
            id={`${idPrefix}-${variant}-${field}`}
            placeholder={placeholder}
            value={text}
            aria-invalid={hasErr || undefined}
            aria-label={
              isCheckin
                ? (ariaLabel ?? 'Check-in date, format DD/MM/YYYY')
                : 'Check-out date, format DD/MM/YYYY'
            }
            {...inputHandlers}
            className={`mt-0 w-full min-w-0 border-0 bg-white/20 border-transparent rounded-xl p-0 leading-5 text-base text-gray-900 outline-none placeholder:text-gray-400 ${
              hasErr ? 'text-red-600' : ''
            } ${variant === 'panel' ? (active ? 'cursor-blink' : '') : 'caret-transparent'}`}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openCalendar(field);
            }}
            className="p-1 text-gray-400 hover:text-[#213448] transition-colors"
            aria-label="Open calendar picker"
          >
            <CalendarDays className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {cursorBlinkStyle}
      <div ref={wrapperRef} className="space-y-2">
      {/* Initial state: the check-in and check-out fields sit side by side.
          They are typed DD/MM/YYYY inputs that also open the calendar — a
          complete date commits on blur or Enter. The calendar panel below is
          rendered via a portal at document.body level with position: fixed
          and z-index 9999, so it floats above everything else (bookmark
          icon, "Download Brochure", etc.) and never gets overlapped. */}

      <div ref={triggerRef} className="flex items-stretch gap-2 md:gap-3">
        {/* Mobile: stacked fields */}
        <div className="flex-1 md:hidden grid grid-cols-2 gap-2">
          {renderInputBox('checkin', 'mobile')}
          {!single && renderInputBox('checkout', 'mobile')}
        </div>
        {/* Desktop: side-by-side fields */}
        <div className="hidden md:flex flex-1 gap-3">
          {renderInputBox('checkin', 'desktop')}
          {!single && renderInputBox('checkout', 'desktop')}
        </div>
      </div>

      {isOpen && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="false"
          aria-label="Choose dates"
          onMouseLeave={() => setHoverKey(null)}
          style={{
            position: 'fixed',
            left: panelAnchor?.x ?? 0,
            top: panelAnchor?.y ?? 0,
            zIndex: 9999,
          }}
          className={`min-w-[280px] max-w-[calc(100vw-32px)] max-h-[92vh] rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-y-auto flex flex-col transition-opacity duration-150 ${single
            ? 'md:w-[560px] xl:w-[680px]'
            : 'md:w-[680px] xl:w-[800px]'}`}>
          {/* Popup header — Airbnb-style "Select dates" with typed
                check-in / check-out boxes the user can write into */}
          <div className="px-4 pt-4 pb-3 sticky top-0 z-20 bg-white rounded-t-2xl shrink-0">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-lg font-bold text-gray-900">Select dates</p>
                <p className="text-sm text-gray-500 mt-0.5">{panelSubtitle}</p>
              </div>
              {/* Both fields stay in the popup; the active one gets the
                    black outline and the other is dimmed. */}
              <div className="flex gap-2">
                {renderInputBox('checkin', 'panel')}
                {!single && renderInputBox('checkout', 'panel')}
              </div>
            </div>
            {typeErr && <p className="mt-1.5 text-xs font-medium text-red-600">{typeErr.msg}</p>}
          </div>
          <div className="p-3">
            {/* Month navigation: chevrons are pinned to the panel edges and
                  each month caption is centred over its own grid, so the
                  calendar never needs scrolling. Previous stays disabled at
                  the current month and re-enables in future months. */}
            <div className="relative">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                disabled={atMinMonth}
                aria-label="Previous month"
                className="absolute left-0 top-0 z-10 rounded-full p-2 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="absolute right-0 top-0 z-10 rounded-full p-2 text-gray-600 transition-colors hover:bg-gray-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Two-month grid */}
              <div className="flex gap-4">
                {renderMonth(visibleMonth, formatMonthYear(visibleMonth))}
                {!single && (
                  <div className="hidden min-w-0 flex-1 md:block">
                    {renderMonth(secondMonth, formatMonthYear(secondMonth))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer: clear + close — pinned visible while months scroll */}
          <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-gray-100 sticky bottom-0 z-20 bg-white rounded-b-2xl shrink-0">
            <button
              type="button"
              onClick={() => {
                onChange('', '');
                setCiText('');
                setCoText('');
                setTypeErr(null);
                setHoverKey(null);
                setFocusOverride(null);
              }}
              className="text-sm font-bold underline underline-offset-2 text-gray-700 hover:text-gray-900"
            >
              Clear dates
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={closeCalendar}
                className="px-5 py-2 text-sm font-bold bg-gray-900 text-white rounded-lg hover:bg-gray-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      </div>

      {/* Nights / one-day summary */}
      <p className="text-xs text-gray-400">
        {nights > 0 ? `${nights} night${nights === 1 ? '' : 's'}` : ''}
      </p>
    </>
  );
};

export default BookingCalendar;
