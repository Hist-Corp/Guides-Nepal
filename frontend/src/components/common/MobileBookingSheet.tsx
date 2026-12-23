import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, Star, Users, X } from 'lucide-react';
import { BookingCalendar } from './BookingCalendar';
import { GuestPicker } from './GuestPicker';
import { Price } from './Price';
import type { ExperienceAgency } from '../../services/agenciesApi';
import { useUIStore } from '../../store/uiStore';

export interface SheetGuide {
  id: number | string;
  name: string;
  role?: string;
  image: string;
  rating?: number;
  reviews?: number;
  availableSlots?: number | null;
}

export interface MobileBookingSheetProps<TGuide extends SheetGuide = SheetGuide> {
  open: boolean;
  onClose: () => void;
  pricePerPerson: number;
  /** Deprecated fee lines (no longer displayed; kept for backwards compat). */
  cleaningFee?: number;
  serviceFee?: number;
  rating?: number;
  reviews?: number | string;
  accentClass?: string;
  checkIn: string;
  checkOut: string;
  /** Single-day experiences commit one date instead of a check-in/check-out range. */
  singleDate?: boolean;
  onDateChange: (checkIn: string, checkOut: string) => void;
  /** Optional callback to open the date picker after a guide/agency is selected. */
  onOpenDatePicker?: () => void;
  /** Called when the visible month changes, so availability can be loaded. */
  onMonthChange?: (year: number, month: number) => void;
  /** Dates the selected guide has not opened (or has filled). */
  disabledDates?: string[];
  /** Per-date remaining spots for the selected guide. */
  availability?: Record<string, { remaining: number; maxCapacity: number }>;
  guests: number;
  onGuestsChange: (total: number) => void;
  maxGuests?: number;
  /** Deprecated: the mobile sheet no longer shows start time. */
  bookingTime?: string;
  /** Deprecated: the mobile sheet no longer shows start time. */
  onTimeChange?: (value: string) => void;
  /** Deprecated: the mobile sheet no longer shows start time. */
  hideTime?: boolean;
  guides: TGuide[];
  selectedGuide: TGuide | null;
  onSelectGuide: (guide: TGuide) => void;
  /** Agencies that offer this experience (same as the desktop Agencies tab). */
  agencies?: ExperienceAgency[];
  selectedAgency?: ExperienceAgency | null;
  onSelectAgency?: (agency: ExperienceAgency | null) => void;
  onConfirm: () => void;
  confirmLabel?: string;
  /** Inline validation message shown above the confirm CTA (sheet-scoped). */
  error?: string | null;
}
/**
 * Mobile/tablet Configure booking bottom sheet.
 * The fixed bottom bar only shows price + Book Now, so the whole session -
 * check-in/check-out calendar, guests and guide selection -
 * lives here. Locks body scroll, closes on Escape/backdrop/X.
 */
export function MobileBookingSheet<TGuide extends SheetGuide = SheetGuide>({
  open,
  onClose,
  pricePerPerson,
  cleaningFee,
  serviceFee,
  rating,
  reviews,
  accentClass = 'bg-primary hover:bg-primary-hover',
  checkIn,
  checkOut,
  singleDate = false,
  onDateChange,
  disabledDates,
  availability,
  guests,
  onGuestsChange,
  maxGuests = 6,
  guides,
  selectedGuide,
  onSelectGuide,
  agencies = [],
  selectedAgency = null,
  onSelectAgency,
  onOpenDatePicker,
  onConfirm,
  confirmLabel = 'Book Now',
  error,
  onMonthChange,
}: MobileBookingSheetProps<TGuide>) {
  // "Change" opens the guide list without clearing the selected guide.
  const [changingGuide, setChangingGuide] = useState(false);
  // Let the global support widget know a sheet overlay is up so its
  // floating bubble doesn't sit on top of the sheet (z-index 1000 > 90).
  // Keyed only on `open` so parent re-renders (inline onClose) can't flicker it.
  useEffect(() => {
    useUIStore.getState().setBookingSheetOpen(open);
    return () => useUIStore.getState().setBookingSheetOpen(false);
  }, [open]);
  useEffect(() => {
    if (!open) setChangingGuide(false);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Price-breakdown maths — mirrors the desktop booking card:
  // nightly rate x guests x days (+ fixed cleaning/service fees).
  const days = (() => {
    if (singleDate || !checkIn || !checkOut) return 1;
    const diff = new Date(checkOut).getTime() - new Date(checkIn).getTime();
    const d = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return d > 0 ? d : 1;
  })();
  const subtotal = pricePerPerson * guests * days;
  const total = subtotal;

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[90] lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Configure booking"
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200"
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[92dvh] flex flex-col rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom duration-300">
        <div className="pt-3 pb-1 shrink-0">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-gray-200" />
        </div>
        <div className="relative shrink-0 px-5 pb-3 pt-2 text-center">
          <h2 className="text-lg font-extrabold text-gray-900">Configure booking</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking sheet"
            className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-gray-100 p-1.5 text-gray-600 transition-colors hover:bg-gray-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1">
          <p className="text-2xl font-extrabold text-gray-900">
            <Price amount={pricePerPerson} />{' '}
            <span className="text-sm font-medium text-gray-500">per person</span>
          </p>
          {rating !== undefined && (
            <p className="mt-0.5 text-sm font-bold text-gray-900">
              {rating} <Star className="inline h-4 w-4 -mt-0.5 fill-amber-400 text-amber-400" />{' '}
              <span className="font-medium text-gray-500 underline underline-offset-2">
                {reviews} reviews
              </span>
            </p>
          )}
          <div className="mt-4 space-y-3">
            <section aria-label="Select dates">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                <CalendarDays className="h-4 w-4" /> Dates
              </p>
              <BookingCalendar
                checkIn={checkIn}
                checkOut={checkOut}
                onChange={onDateChange}
                idPrefix="sheet"
                single={singleDate}
                disabledDates={disabledDates}
                availability={availability}
                onMonthChange={onMonthChange}
              />
            </section>
            <section aria-label="Select guests">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                <Users className="h-4 w-4" /> Guests
              </p>
              <GuestPicker
                value={guests}
                onChange={onGuestsChange}
                maxGuests={maxGuests}
                idPrefix="sheet"
                date={checkIn || undefined}
              />
            </section>
            <section aria-label="Select guide">
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                Select guide
              </p>
              {guides.length === 0 && agencies.length === 0 ? (
                <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-500 text-center">
                  No guides or agencies available for this experience.
                </p>
              ) : selectedAgency && !changingGuide ? (
                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={selectedAgency.image || '/images/placeholder.svg'}
                        alt={selectedAgency.name}
                        className="h-11 w-11 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-bold text-gray-900">
                          {selectedAgency.name}
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {selectedAgency.guide_count
                            ? `${selectedAgency.guide_count} guide${selectedAgency.guide_count === 1 ? '' : 's'}`
                            : 'Agency'}
                          {selectedAgency.guides?.length
                            ? ` · ${selectedAgency.guides.map((g) => g.name).join(', ')}`
                            : ''}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChangingGuide(true)}
                      className="text-xs font-semibold text-primary"
                    >
                      Change
                    </button>
                  </div>
                </div>
              ) : selectedGuide && !changingGuide ? (
                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={selectedGuide.image}
                        alt={selectedGuide.name}
                        className="h-11 w-11 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-bold text-gray-900">
                          {selectedGuide.name}
                        </span>
                        {selectedGuide.role && (
                          <span className="block truncate text-xs text-gray-500">
                            {selectedGuide.role}
                          </span>
                        )}
                        {selectedGuide.rating !== undefined && (
                          <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-gray-900">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {selectedGuide.rating}
                            {selectedGuide.reviews !== undefined && (
                              <span className="text-gray-400">({selectedGuide.reviews})</span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChangingGuide(true)}
                      className="text-xs font-semibold text-primary"
                    >
                      Change
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {guides.map((guide) => {
                    const active = selectedGuide?.id === guide.id;
                    const remainingSlots =
                      typeof guide.availableSlots === 'number' ? guide.availableSlots : null;
                    const isLowStock =
                      remainingSlots !== null && remainingSlots <= 3 && remainingSlots > 0;
                    const isFullyBooked = remainingSlots === 0;
                    return (
                      <button
                        key={guide.id}
                        type="button"
                        disabled={isFullyBooked}
                        onClick={() => {
                          if (isFullyBooked) return;
                          setChangingGuide(false);
                          onSelectGuide(guide);
                          if (onOpenDatePicker) onOpenDatePicker();
                        }}
                        aria-pressed={active}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${active ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : isFullyBooked ? 'border-red-100 bg-red-50' : 'border-gray-200 bg-white hover:border-gray-400'}`}
                      >
                        <img
                          src={guide.image}
                          alt={guide.name}
                          className="h-11 w-11 rounded-full object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-gray-900">
                            {guide.name}
                          </span>
                          {guide.role && (
                            <span className="block truncate text-xs text-gray-500">
                              {guide.role}
                            </span>
                          )}
                          {isFullyBooked && (
                            <span className="block truncate text-xs font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded">
                              Fully booked
                            </span>
                          )}
                          {isLowStock && (
                            <span className="block truncate text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                              ⚠ {remainingSlots} seats left
                            </span>
                          )}
                          {guide.rating !== undefined && (
                            <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-gray-900">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {guide.rating}
                              {guide.reviews !== undefined && (
                                <span className="text-gray-400">({guide.reviews})</span>
                              )}
                            </span>
                          )}
                          {remainingSlots !== null && (
                            <span className="block text-[10px] text-gray-400">
                              {remainingSlots} remaining
                            </span>
                          )}
                        </span>
                        {active && (
                          <span className="rounded-full bg-gray-900 p-1 text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {agencies.length > 0 &&
                    agencies.map((agency) => {
                      const active = selectedAgency?.id === agency.id;
                      return (
                        <button
                          key={`agency-${agency.id}`}
                          type="button"
                          onClick={() => {
                            setChangingGuide(false);
                            onSelectAgency?.(active ? null : agency);
                          }}
                          aria-pressed={active}
                          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${active ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-200 bg-white hover:border-gray-400'}`}
                        >
                          <img
                            src={agency.image || '/images/placeholder.svg'}
                            alt={agency.name}
                            className="h-11 w-11 rounded-full object-cover"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-gray-900">
                              {agency.name}
                            </span>
                            <span className="block truncate text-xs text-gray-500">
                              {agency.guide_count
                                ? `${agency.guide_count} guide${agency.guide_count === 1 ? '' : 's'}`
                                : 'Agency'}
                            </span>
                            {agency.rating !== undefined && (
                              <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-gray-900">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {agency.rating}
                                {agency.reviews !== undefined && (
                                  <span className="text-gray-400">({agency.reviews})</span>
                                )}
                              </span>
                            )}
                          </span>
                          {active && (
                            <span className="rounded-full bg-gray-900 p-1 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              )}
            </section>
          </div>

          {/* Price breakdown — mirrors the desktop booking card */}
          {(!singleDate || guests > 1) && (
            <div className="mt-5 border-t border-gray-100 pt-4">
              {singleDate ? (
                <div className="flex justify-between gap-4 text-sm text-slate-600">
                  <span>
                    <Price amount={pricePerPerson} /> × {guests} guests
                  </span>
                  <span className="shrink-0 font-bold text-secondary">
                    <Price amount={subtotal} />
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between gap-4 text-sm text-gray-600">
                    <span className="underline decoration-gray-300 decoration-1 underline-offset-2">
                      <Price amount={pricePerPerson} /> x {guests} guests{' '}
                      {days > 1 && `x ${days} days`}
                    </span>
                    <span className="shrink-0">
                      <Price amount={subtotal} />
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-gray-100 pt-4 text-base font-bold text-gray-900">
                    <span>Total</span>
                    <span className="shrink-0">
                      <Price amount={total} />
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-gray-100 bg-white px-5 py-4">
          {error && <p className="mb-2 text-center text-sm font-medium text-red-500">{error}</p>}
          <button
            type="button"
            onClick={onConfirm}
            className={`w-full rounded-xl py-3.5 text-base font-bold text-white transition-all active:scale-[0.98] ${accentClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default MobileBookingSheet;
