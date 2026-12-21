import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGuideAvailability } from '../../hooks/useGuideAvailability';
import { StickyBarPortal } from '../../components/common/StickyBarPortal';
import { useParams, useNavigate } from 'react-router-dom';
import { useGoBack } from '../../utils/backNavigation';
import { guideProfilePath } from '../../utils/guideUrl';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Star,
  ShieldCheck,
  Globe,
  X,
  User,
  Users,
  Clock,
  MapPin,
  Bookmark,
  CheckCircle,
  MessageCircle,
} from 'lucide-react';
import { pokharaRichData } from '../../data/pokharaRichData';
import { Guide } from '../../data/types';
import {
  ABCSprite,
  ABCHeading,
  ABCStickyNav,
  ABCGallery,
  ABCTrustStrip,
  ABCMain,
} from './AnnapurnaReference';
import {
  EverestSprite,
  EverestHeading,
  EverestStickyNav,
  EverestGallery,
  EverestTrustStrip,
  EverestMain,
} from './EverestReference';
import {
  AnnapurnaCircuitSprite,
  AnnapurnaCircuitHeading,
  AnnapurnaCircuitStickyNav,
  AnnapurnaCircuitGallery,
  AnnapurnaCircuitTrustStrip,
  AnnapurnaCircuitMain,
} from './AnnapurnaCircuitReference';
import {
  GhorepaniPoonHillSprite,
  GhorepaniPoonHillHeading,
  GhorepaniPoonHillStickyNav,
  GhorepaniPoonHillGallery,
  GhorepaniPoonHillTrustStrip,
  GhorepaniPoonHillMain,
} from './GhorepaniPoonHillReference';
import {
  LangtangValleySprite,
  LangtangValleyHeading,
  LangtangValleyStickyNav,
  LangtangValleyGallery,
  LangtangValleyTrustStrip,
  LangtangValleyMain,
} from './LangtangValleyReference';
import {
  MardiHimalSprite,
  MardiHimalHeading,
  MardiHimalStickyNav,
  MardiHimalGallery,
  MardiHimalTrustStrip,
  MardiHimalMain,
} from './MardiHimalReference';
import {
  KhopraRidgeSprite,
  KhopraRidgeHeading,
  KhopraRidgeStickyNav,
  KhopraRidgeGallery,
  KhopraRidgeTrustStrip,
  KhopraRidgeMain,
} from './KhopraRidgeReference';
import {
  HelambuGosainkundaSprite,
  HelambuGosainkundaHeading,
  HelambuGosainkundaStickyNav,
  HelambuGosainkundaGallery,
  HelambuGosainkundaTrustStrip,
  HelambuGosainkundaMain,
} from './HelambuGosainkundaReference';

import { Price } from '../../components/common/Price';
import { BookingCalendar } from '../../components/common/BookingCalendar';
import { formatDate, toIsoDate } from '../../utils/date';
import { GuestPicker } from '../../components/common/GuestPicker';
import { TimePicker } from '../../components/common/TimePicker';
import { Checkbox } from '../../components/common/Checkbox';
import { useBookingStore } from '../../store/bookingStore';
import { BookingLoginPrompt } from '../../components/common/BookingLoginPrompt';
import { useAuthStore } from '../../store/authStore';
import { useMessageStore } from '../../store/messageStore';
import { useProfileStore } from '../../store/profileStore';
import { MobileBookingSheet } from '../../components/common/MobileBookingSheet';
import {
  getAvailableGuides,
  keepSelectedGuide,
  useGuidesAvailableOnDate,
  useViewerGuideId,
} from '../../utils/guides';
import { GuideAvailabilityNotice } from '../../components/common/GuideAvailabilityNotice';
import { WhoYoullMeet } from '../../components/common/WhoYoullMeet';
import { useAgencySelection } from '../../hooks/useAgencySelection';
import { fetchExperienceAgencies, type ExperienceAgency } from '../../services/agenciesApi';
import { mergeGuides, useAssignedGuides } from '../../utils/approvedGuides';
import { isPredefinedTrip } from '../../utils/experienceBooking';
import { BookmarkButton } from '../../components/common/BookmarkButton';
import { experienceDetailPath } from '../../utils/canonicalExperience';

const ReadMoreText = ({
  text,
  limit = 150,
  textClassName = 'text-gray-600 leading-relaxed',
  buttonClassName = 'ml-2 font-bold underline decoration-gray-900 decoration-1 underline-offset-2 text-gray-900 hover:text-gray-700 inline-block text-sm',
}: {
  text: string;
  limit?: number;
  textClassName?: string;
  buttonClassName?: string;
}) => {
  const [isExpanded, setIsExpanded] = React.useState(false);

  React.useEffect(() => {
    setIsExpanded(false);
  }, [text]);

  if (!text || text.length <= limit) {
    return <p className={textClassName}>{text}</p>;
  }

  return (
    <div>
      <p className={`${textClassName} inline`}>
        {isExpanded ? text : `${text.substring(0, limit)}...`}
      </p>
      <button onClick={() => setIsExpanded(!isExpanded)} className={buttonClassName}>
        {isExpanded ? 'Show less' : 'Show more'}
      </button>
    </div>
  );
};

const sanitizeImageUrl = (url: string | undefined | null): string => {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    /^\s*javascript:/i.test(trimmed) ||
    /^\s*data:(?!image\/)/i.test(trimmed) ||
    /^\s*vbscript:/i.test(trimmed)
  ) {
    return '';
  }
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|data:image\/)/i.test(trimmed)) {
    return trimmed;
  }
  return '';
};

const PokharaExperiencePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [data, setData] = useState(pokharaRichData.find((d) => d.slug === slug));
  // Each base-camp-style trek page is a port of the magicalnepal.com reference
  // design (see AnnapurnaReference.tsx and its per-trek clones) — sections like
  // Packing List / Why Book are intentionally not ported. Every ported trek maps
  // its slug to the matching React sub-components rendered in the branches below.
  const trekPorts: Record<
    string,
    {
      Sprite: React.FC;
      Heading: React.FC;
      StickyNav: React.FC;
      Gallery: React.FC;
      TrustStrip: React.FC;
      Main: React.FC;
    }
  > = {
    'annapurna-base-camp-trek': {
      Sprite: ABCSprite,
      Heading: ABCHeading,
      StickyNav: ABCStickyNav,
      Gallery: ABCGallery,
      TrustStrip: ABCTrustStrip,
      Main: ABCMain,
    },
    'everest-base-camp-trek': {
      Sprite: EverestSprite,
      Heading: EverestHeading,
      StickyNav: EverestStickyNav,
      Gallery: EverestGallery,
      TrustStrip: EverestTrustStrip,
      Main: EverestMain,
    },
    'annapurna-circuit-trek': {
      Sprite: AnnapurnaCircuitSprite,
      Heading: AnnapurnaCircuitHeading,
      StickyNav: AnnapurnaCircuitStickyNav,
      Gallery: AnnapurnaCircuitGallery,
      TrustStrip: AnnapurnaCircuitTrustStrip,
      Main: AnnapurnaCircuitMain,
    },
    'ghorepani-poon-hill-trek': {
      Sprite: GhorepaniPoonHillSprite,
      Heading: GhorepaniPoonHillHeading,
      StickyNav: GhorepaniPoonHillStickyNav,
      Gallery: GhorepaniPoonHillGallery,
      TrustStrip: GhorepaniPoonHillTrustStrip,
      Main: GhorepaniPoonHillMain,
    },
    'langtang-valley-trek': {
      Sprite: LangtangValleySprite,
      Heading: LangtangValleyHeading,
      StickyNav: LangtangValleyStickyNav,
      Gallery: LangtangValleyGallery,
      TrustStrip: LangtangValleyTrustStrip,
      Main: LangtangValleyMain,
    },
    'mardi-himal-trek': {
      Sprite: MardiHimalSprite,
      Heading: MardiHimalHeading,
      StickyNav: MardiHimalStickyNav,
      Gallery: MardiHimalGallery,
      TrustStrip: MardiHimalTrustStrip,
      Main: MardiHimalMain,
    },
    'khopra-ridge-trek': {
      Sprite: KhopraRidgeSprite,
      Heading: KhopraRidgeHeading,
      StickyNav: KhopraRidgeStickyNav,
      Gallery: KhopraRidgeGallery,
      TrustStrip: KhopraRidgeTrustStrip,
      Main: KhopraRidgeMain,
    },
    'helambu-gosainkunda-trek': {
      Sprite: HelambuGosainkundaSprite,
      Heading: HelambuGosainkundaHeading,
      StickyNav: HelambuGosainkundaStickyNav,
      Gallery: HelambuGosainkundaGallery,
      TrustStrip: HelambuGosainkundaTrustStrip,
      Main: HelambuGosainkundaMain,
    },
  };
  const port = slug ? trekPorts[slug] : undefined;
  const isTrekPort = !!port;
  // Pre-defined tours/trips (fixed multi-day itineraries) depart on a single
  // chosen date, so they book one date instead of a check-in/check-out range.
  const singleDateTrip = true;

  // Guide Selection State
  const [selectedGuide, setSelectedGuide] = useState<Guide | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [viewingGuide, setViewingGuide] = useState<Guide | null>(null);
  const [isChangingGuide, setIsChangingGuide] = useState(false);
  // Desktop booking-card picker (floating overlay, not nested in card DOM flow).
  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popupRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPickerOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [pickerOpen]);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [agencies, setAgencies] = useState<import('../../services/agenciesApi').ExperienceAgency[]>([]);
  const [guestCount, setGuestCount] = useState(1);
  const [pricePerPerson, setPricePerPerson] = useState(45);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('09:00');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [confirmPopup, setConfirmPopup] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  // Guide whose booking just succeeded; they stay selected and visible.
  const [bookedGuideId, setBookedGuideId] = useState<number | string | null>(null);

  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);

  const addBooking = useBookingStore((s) => s.addBooking);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const ensureConversation = useMessageStore((s) => s.ensureConversation);
  const sendMessage = useMessageStore((s) => s.sendMessage);

  const { profile, addBookmark, removeBookmark } = useProfileStore();
  const bookmarkId = data ? `exp-${data.slug}` : '';
  const isSaved = bookmarkId ? profile.bookmarks.some((b) => b.id === bookmarkId) : false;
  const [saveFlash, setSaveFlash] = useState(false);
  // Guides approved for this experience by a Regional Head (backend catalog).
  const assignedGuides = useAssignedGuides(data?.slug, data?.title);
  // A signed-in guide never sees (or books) themselves in "Who you'll meet".
  const viewerGuideId = useViewerGuideId();
  const guidePool = useMemo(
    () => mergeGuides(data?.guides ?? [], assignedGuides),
    [data, assignedGuides]
  );
  // Only guides who opened every night of the selected stay for this experience
  // belong in "Who you'll meet". `ids` is null when there is nothing to filter
  // (no date chosen); it stays empty while the check runs or after it failed,
  // so a guide the server has not confirmed is never shown.
  const {
    ids: availableGuideIds,
    status: guideAvailabilityStatus,
    retry: retryGuideAvailability,
  } = useGuidesAvailableOnDate({
    accessToken,
    experienceId: data?.id,
    date: checkIn,
    checkout: checkOut || undefined,
    guideIds: guidePool.map((guide) => guide.id),
  });
  // An agency booking follows the agency calendar, so its guide is chosen from
  // every guide on the page, even when that guide's own calendar is closed.
  const pageGuides = useMemo(
    () => getAvailableGuides(guidePool, viewerGuideId),
    [guidePool, viewerGuideId]
  );
  const availableGuides = useMemo(
    () =>
      availableGuideIds === null
        ? pageGuides
        : availableGuideIds
          ? pageGuides.filter((guide) => availableGuideIds.has(String(guide.id)))
          : [],
    [pageGuides, availableGuideIds]
  );

  useEffect(() => {
    let cancelled = false;
    fetchExperienceAgencies(data?.id, { date: checkIn || undefined }).then((rows) => { if (!cancelled) setAgencies(rows); });
    return () => { cancelled = true; };
  }, [data?.id, checkIn]);

  const { selectedAgency, selectAgency: handleSelectAgency } = useAgencySelection({
    guides: pageGuides,
    selectedGuideId: selectedGuide?.id ?? null,
    onSelectGuide: (id) => {
      const match = pageGuides.find((guide) => String(guide.id) === String(id));
      if (match) setSelectedGuide(match);
    },
  });

  const {
    disabledDates,
    availability,
    handleMonthChange,
    refresh: refreshAvailability,
  } = useGuideAvailability({
    accessToken,
    guideId: selectedAgency ? null : selectedGuide?.id,
    agencyId: selectedAgency?.id ?? null,
    experienceId: data?.id,
  });

  // The selected calendar (guide or agency) can price a date differently from
  // the listing; once that date's month has loaded, show that price instead.
  useEffect(() => {
    if (!checkIn) return;
    const isoDate = toIsoDate(checkIn);
    setPricePerPerson(
      (isoDate ? availability[isoDate]?.pricePerPerson : null) ?? data?.price ?? 45
    );
  }, [availability, checkIn, data]);

  // A date picked in a month the calendar has not read yet carries no price,
  // so make sure that month's availability is fetched.
  useEffect(() => {
    if (!checkIn) return;
    const isoDate = toIsoDate(checkIn);
    if (!isoDate) return;
    const [year, month] = isoDate.split('-').map(Number);
    if (year && month) void handleMonthChange(year, month);
  }, [checkIn, handleMonthChange]);


  const handleSaveForLater = () => {
    if (!data) return;
    if (isSaved) {
      removeBookmark(bookmarkId);
    } else {
      addBookmark({
        id: bookmarkId,
        title: data.title,
        city: data.city ?? 'Pokhara',
        image: data.heroImage,
        createdAt: new Date().toISOString(),
        link: experienceDetailPath('pokhara', data.slug),
      });
      setSaveFlash(true);
      setTimeout(() => setSaveFlash(false), 2500);
    }
  };

  const handleBookNow = async (): Promise<boolean> => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return false;
    }
    if (!checkIn) {
      const infoElement = document.getElementById('booking-info-message');
      if (infoElement) {
        infoElement.textContent = singleDateTrip
          ? 'Please select a date'
          : 'Please select a check-in date';
        infoElement.classList.remove('hidden');
        infoElement.classList.add('text-red-500');
      }
      const checkInInput = document.getElementById('card-checkin');
      if (checkInInput) {
        checkInInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (checkInInput instanceof HTMLElement) checkInInput.focus();
        checkInInput.classList.add('ring-2', 'ring-primary');
        setTimeout(() => checkInInput.classList.remove('ring-2', 'ring-primary'), 2000);
      }
      return false;
    }
    if (!singleDateTrip && !checkOut) {
      const infoElement = document.getElementById('booking-info-message');
      if (infoElement) {
        infoElement.textContent = 'Please select a check-out date';
        infoElement.classList.remove('hidden');
        infoElement.classList.add('text-red-500');
      }
      const checkOutInput = document.getElementById('card-checkout');
      if (checkOutInput) {
        checkOutInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (checkOutInput instanceof HTMLElement) checkOutInput.focus();
        checkOutInput.classList.add('ring-2', 'ring-primary');
        setTimeout(() => checkOutInput.classList.remove('ring-2', 'ring-primary'), 2000);
      }
      return false;
    }
    const infoElement = document.getElementById('booking-info-message');
    if (infoElement) {
      infoElement.classList.add('hidden');
    }
    if (!data) return false;
    // Show the confirmation popup — the actual booking is persisted in
    // confirmBooking so the guide isn't reserved until the traveler confirms.
    setConfirmPopup(true);
    const cardElement = document.getElementById('booking-card-desktop');
    if (cardElement) {
      cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return true;
  };

  const confirmBooking = async () => {
    if (!data) return;
    // Claim the guide before the request so the selection effect keeps them
    // instead of falling back while the booking lands.
    setBookedGuideId(selectedGuide?.id ?? null);
    const success = await addBooking({
      id: Math.random().toString(36).substr(2, 9),
      experienceId: data.id,
      experienceTitle: data.title,
      city: data.city ?? '',
      date: checkIn,
      checkout: checkOut || undefined,
      guests: guestCount,
      price: total,
      image: data.heroImage,
      status: 'upcoming',
      startTime: bookingTime,
      guideId: selectedGuide?.id,
      guideName: selectedGuide?.name,
      agencyId: selectedAgency?.id,
      agencyName: selectedAgency?.name,
    });
    if (success) {
      setConfirmPopup(false);
      setBookingConfirmed(true);
      void refreshAvailability(checkIn);
    } else {
      setBookedGuideId(null);
    }
  };

  const handleSheetConfirm = async () => {
    if (!isAuthenticated) {
      setSheetError('Please log in to book an experience');
      return;
    }
    if (!checkIn) {
      setSheetError(singleDateTrip ? 'Please select a date' : 'Please select a check-in date');
      return;
    }
    if (!singleDateTrip && !checkOut) {
      setSheetError('Please select a check-out date');
      return;
    }
    setSheetError(null);
    const success = await handleBookNow();
    if (success) {
      setIsSheetOpen(false);
    }
  };

  useEffect(() => {
    const found = pokharaRichData.find((d) => d.slug === slug);
    if (found) {
      setData(found);
      setBookedGuideId(null);
      // Default to highest-rated guide from the "Who you'll meet" list.
      if (found.guides && found.guides.length > 0) {
        const best = [...found.guides].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0))[0];
        setSelectedGuide(best);
      }
      setPricePerPerson(found.price || 45);
    }
  }, [slug]);

  // Keep the guide just booked selected so the calendar shows their reduced
  // count; any other guide that drops out of "Who you'll meet" (now reserved or
  // fully booked) falls back to the highest-rated available one.
  useEffect(() => {
    // An agency's guide stays selected even when their own calendar is closed:
    // the agency calendar decides availability for an agency booking.
    if (
      selectedAgency &&
      selectedGuide &&
      selectedAgency.guide_ids.includes(Number(selectedGuide.id))
    ) {
      return;
    }
    setSelectedGuide((current) =>
      keepSelectedGuide(availableGuides, current, guideAvailabilityStatus, bookedGuideId)
    );
  }, [
    availableGuides,
    guideAvailabilityStatus,
    bookedGuideId,
    selectedAgency,
    selectedGuide,
  ]);

  const getDaysDifference = () => {
    if (checkIn && checkOut) {
      const start = new Date(checkIn);
      const end = new Date(checkOut);
      const diffTime = end.getTime() - start.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays > 0 ? diffDays : 1;
    }
    return 1;
  };

  const days = getDaysDifference();
  const subtotal = pricePerPerson * guestCount * days;
  const total = subtotal;

  /** Send a booking request as a direct message to the selected guide. */
  const handleSendRequest = async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }
    if (!selectedGuide || !data) return;
    const date = checkIn || '';
    if (!date) {
      const infoElement = document.getElementById('booking-info-message');
      if (infoElement) {
        infoElement.textContent = 'Please select a date before sending a request.';
        infoElement.classList.remove('hidden');
        infoElement.classList.add('text-red-500');
      }
      return;
    }
    setSendingRequest(true);
    try {
      const booked = await addBooking({
        id: Math.random().toString(36).substr(2, 9),
        experienceId: data.id,
        experienceTitle: data.title,
        city: data.city ?? '',
        date,
        checkout: checkOut || undefined,
        guests: guestCount,
        price: total,
        image: data.heroImage,
        status: 'upcoming',
        startTime: bookingTime,
        guideId: selectedGuide.id,
        guideName: selectedGuide.name,
        agencyId: selectedAgency?.id,
        agencyName: selectedAgency?.name,
      });
      if (!booked) return;
      const convId = ensureConversation({
        id: selectedGuide.id,
        name: selectedGuide.name,
        image: selectedGuide.image,
      });
      await sendMessage(
        convId,
        selectedGuide.id,
        `Hi ${selectedGuide.name}, I'd like to request to book "${data.title}" on ${date} for ${guestCount} guest(s).`
      );
      navigate(`/messages/guide/${selectedGuide.id}`);
    } finally {
      setSendingRequest(false);
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-white">
        <Header />
        <main id="main-content" className="flex-grow container mx-auto px-4 py-12 text-center">
          <h1 className="text-2xl font-bold">Experience not found</h1>
          <button
            onClick={goBack}
            className="flex items-center gap-2 font-bold text-primary hover:text-primary/80 transition-colors mt-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans bg-white">
      <Header />
      {port && <port.Sprite />}

      <main className={`flex-grow${isTrekPort ? ' mn-tt' : ''}`}>
        {/* Sticky tab bar must sit OUTSIDE the reveal-animated container below:
            PageReveal adds `animate-fade-in-up`, and a transformed ancestor would
            become the containing block for the bar's position:fixed, pinning it to
            the content instead of the viewport. Inside main.mn-tt it keeps all
            `.mn-tt .sticky-navbar-*` styles while staying viewport-fixed. */}
        {port && <port.StickyNav />}
        <div
          className={`container mx-auto px-4 md:px-8 lg:px-12 py-12 ${isTrekPort ? 'max-w-[1320px]' : 'max-w-6xl'}`}
        >
          <button
            onClick={goBack}
            className="flex items-center gap-2 font-bold text-gray-600 transition-colors hover:text-[#213448] hover:bg-white/20 px-4 py-2 rounded-full"
          >
            <ArrowLeft className="w-5 h-5" />
            Back
          </button>

          {/* Title Section */}
          {isTrekPort ? (
            <div className="mb-4">
              {port && (
                <>
                  <port.Heading />
                  <port.Gallery />
                  <port.TrustStrip />
                </>
              )}
            </div>
          ) : (
            <div className="mb-8">
              <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-3">{data.title}</h1>
              <div className="flex items-center gap-2 text-sm text-gray-500 uppercase tracking-wider font-medium">
                <span>Pokhara</span>
                <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                <span>{data.host.type}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Left Column - Main Content */}
            <div className="lg:col-span-2">
              {/* Hero Image (reference port renders its own gallery instead) */}
              {!isTrekPort && (
                <div className="relative rounded-2xl overflow-hidden mb-8 h-[400px] group">
                  <img
                    src={data.heroImage}
                    alt={data.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute top-4 right-4 z-10">
                    <BookmarkButton
                      variant="badge"
                      id={`exp-${data.slug}`}
                      title={data.title}
                      city={data.city}
                      image={data.heroImage}
                      link={experienceDetailPath('pokhara', data.slug)}
                      iconClassName="w-5 h-5"
                    />
                  </div>
                </div>
              )}

              {/* Guides Selection Section (Replaces single Author Block) */}
              <div className="mb-12 pb-8 border-b border-gray-100">
                <WhoYoullMeet
                  experienceId={data?.id}
                  date={checkIn}
                  checkout={checkOut || undefined}
                  availabilityStatus={guideAvailabilityStatus}
                  onRetryAvailability={retryGuideAvailability}
                  guideCount={availableGuides.length}
                  guideHint="Select a guide to see their availability — or pick an agency and we'll assign one of its guides."
                  selectedAgencyId={selectedAgency?.id ?? null}
                  onSelectAgency={handleSelectAgency}
                >
                  {data.guides && data.guides.length > 0 ? (
                    availableGuides.length > 0 ? (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {availableGuides.map((guide) => (
                          <div
                            key={guide.id}
                            className={`
                          relative flex flex-col items-center p-4 rounded-xl border transition-all cursor-pointer group
                          ${
                            selectedGuide?.id === guide.id
                              ? 'border-black ring-1 ring-black bg-gray-50'
                              : 'border-gray-200 hover:border-gray-400 hover:shadow-md'
                          }
                        `}
                            onClick={() => setSelectedGuide(guide)}
                          >
                            {selectedGuide?.id === guide.id && (
                              <div className="absolute top-2 right-2 bg-black text-white rounded-full p-0.5">
                                <Check className="w-3 h-3" />
                              </div>
                            )}
                            <img
                              src={guide.image}
                              alt={guide.name}
                              className="w-20 h-20 rounded-full object-cover mb-3 ring-2 ring-white shadow-sm"
                            />
                            <span className="font-bold text-gray-900 text-sm">{guide.name}</span>
                            <span className="text-xs text-gray-500 text-center mb-2">
                              {guide.role}
                            </span>

                            <div className="flex items-center gap-1 text-xs font-medium text-gray-900 mb-3">
                              <Star className="w-3 h-3 fill-accent text-accent" />
                              {guide.rating}{' '}
                              <span className="text-gray-400">({guide.reviews})</span>
                            </div>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(guideProfilePath(guide));
                                window.scrollTo({ top: 0, behavior: 'instant' });
                              }}
                              className="text-xs font-bold underline decoration-gray-400 decoration-1 underline-offset-2 hover:text-primary mt-auto"
                            >
                              View Profile
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <GuideAvailabilityNotice
                        status={guideAvailabilityStatus}
                        onRetry={retryGuideAvailability}
                      />
                    )
                  ) : (
                    // Fallback if no guides defined (using host data)
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full p-1 border-2 border-secondary">
                        <img
                          src={sanitizeImageUrl(data.host.image)}
                          alt={data.host.name}
                          className="w-full h-full rounded-full object-cover"
                        />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg text-gray-900">{data.host.name}</h3>
                        <p className="text-gray-500 text-sm">{data.host.type}</p>
                        <div className="flex items-center gap-2 text-secondary text-xs font-bold mt-1">
                          <Check className="w-3 h-3" />
                          <span>VERIFIED HOST</span>
                        </div>
                      </div>
                    </div>
                  )}
                </WhoYoullMeet>
              </div>

              {/* Article Content */}
              {isTrekPort ? (
                port && <port.Main />
              ) : (
                <div className="prose prose-lg max-w-none text-gray-600">
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">
                    What is this experience?
                  </h2>
                  <p className="mb-6 leading-relaxed">{data.description}</p>

                  <div className="my-8 p-6 bg-secondary-light rounded-xl border border-secondary/20">
                    <h3 className="text-secondary font-bold mb-2 uppercase text-sm tracking-wide">
                      Tour Structure
                    </h3>
                    <div className="flex flex-col gap-4">
                      {Array.from({ length: Math.ceil(data.tourStructure.steps.length / 4) }).map(
                        (_, rowIndex) => (
                          <div
                            key={rowIndex}
                            className="flex flex-wrap items-center justify-center gap-2"
                          >
                            {data.tourStructure.steps
                              .slice(rowIndex * 4, rowIndex * 4 + 4)
                              .map((step, index) => (
                                <React.Fragment key={index}>
                                  <div className="bg-white p-3 rounded-lg shadow-sm min-w-[120px] text-center">
                                    <span className="block font-bold text-gray-900 text-sm">
                                      {step.name}
                                    </span>
                                    <span className="text-xs text-gray-500">{step.label}</span>
                                  </div>
                                  {index <
                                    data.tourStructure.steps.slice(rowIndex * 4, rowIndex * 4 + 4)
                                      .length -
                                      1 && <ArrowRight className="text-secondary flex-shrink-0" />}
                                </React.Fragment>
                              ))}
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <h2 className="text-2xl font-bold text-gray-900 mb-4">
                    {data.exploration.title}
                  </h2>
                  <p className="mb-4">{data.exploration.description}</p>
                  <ul className="space-y-3 mb-8">
                    {data.exploration.points.map((item, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-secondary mt-2.5 flex-shrink-0"></div>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <h3 className="text-xl font-bold text-gray-900 mb-3">Friendly Atmosphere</h3>
                  <p className="mb-6">{data.atmosphere}</p>

                  <h3 className="text-xl font-bold text-gray-900 mb-3">Hidden Gems</h3>
                  <p className="mb-6">{data.hiddenGems}</p>

                  {/* Practical Info */}
                  <div className="my-12 border-t border-gray-200 pt-8">
                    <h2 className="text-2xl font-bold text-gray-900 mb-6">Practical Info</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="bg-gray-50 p-5 rounded-xl border border-gray-100">
                        <h3 className="text-base font-bold text-gray-900 mb-2">What to bring</h3>
                        <ul className="text-sm text-gray-600 space-y-2 list-disc pl-5 leading-relaxed">
                          <li>Comfortable walking shoes</li>
                          <li>Water bottle &amp; sunscreen</li>
                          <li>Light jacket for early mornings</li>
                          <li>Camera for mountain views</li>
                          <li>Cash in NPR for boat &amp; entry fees</li>
                        </ul>
                      </div>
                      <div className="bg-gray-50 p-5 rounded-xl border border-gray-100">
                        <h3 className="text-base font-bold text-gray-900 mb-2">Best time to go</h3>
                        <ul className="text-sm text-gray-600 space-y-2 list-disc pl-5 leading-relaxed">
                          <li>
                            <strong>October–November:</strong> clearest mountain views
                          </li>
                          <li>
                            <strong>March–April:</strong> spring blooms, clear mornings
                          </li>
                          <li>
                            <strong>December–February:</strong> cool, crisp dawns
                          </li>
                          <li>
                            <strong>June–September:</strong> monsoon — lush but cloudy
                          </li>
                        </ul>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm mt-6">
                      <h3 className="text-base font-bold text-gray-900 mb-3">
                        Getting there &amp; meeting point
                      </h3>
                      <p className="text-sm text-gray-600 leading-relaxed mb-3">
                        Pokhara&apos;s Lakeside area runs along Phewa Lake, with most experiences
                        starting from the lakeside promenade or a short drive to Sarangkot ridge
                        (25–30 minutes). Taxis and ride-hailing apps are readily available in
                        Lakeside.
                      </p>
                      <p className="text-sm text-gray-600 leading-relaxed">
                        Mountain views are clearest at dawn — sunrise trips to Sarangkot depart
                        around 4:30–5:00 AM. Paragliding runs from late morning through early
                        afternoon when thermals are strongest (roughly October–May season).
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column - Sidebar */}
            <div className="lg:col-span-1">
              <div className="sticky top-24 space-y-8" id="booking">
                <StickyBarPortal>
                  <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-2xl lg:hidden z-40 flex items-center justify-between">
                    <div className="flex flex-col">
                      <div className="flex items-baseline gap-1">
                        <span className="text-xl font-bold text-gray-900">
                          <Price amount={pricePerPerson} />
                        </span>
                        <span className="text-gray-500 text-xs">/ person</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSheetError(null);
                          setIsSheetOpen(true);
                        }}
                        className="text-xs underline font-bold text-gray-900 text-left"
                      >
                        Show dates
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setSheetError(null);
                        setIsSheetOpen(true);
                      }}
                      className="bg-primary hover:bg-primary-hover text-white font-bold py-3 px-6 rounded-lg uppercase tracking-wide"
                    >
                      Book Now
                    </button>
                  </div>
                </StickyBarPortal>

                <div
                  id="booking-card-desktop"
                  className={`hidden lg:block bg-white rounded-2xl shadow-xl border border-gray-100 overflow-visible relative ${isTrekPort ? 'p-4' : 'p-4'}`}
                >
                  <div className="absolute top-0 left-0 w-full h-1 bg-primary rounded-t-2xl"></div>

                  {!confirmPopup ? (
                    <>
                      <div
                        className={`flex items-center space-x-1 ${isTrekPort ? 'mb-1' : 'mb-1'}`}
                      >
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-5 h-5 ${i < Math.round(data.rating || 0) ? 'text-brand-yellow fill-brand-yellow' : 'text-gray-300'}`}
                          />
                        ))}
                        <span className="text-sm text-gray-500 ml-2">
                          ({data.reviews || 124} reviews)
                        </span>
                      </div>
                      <div
                        className={`flex items-baseline space-x-2 ${isTrekPort ? 'mb-3' : 'mb-3'}`}
                      >
                        <span
                          className={`font-bold text-secondary ${isTrekPort ? 'text-2xl' : 'text-3xl'}`}
                        >
                          <Price amount={pricePerPerson} />
                        </span>
                        <span className="text-gray-500">/ person</span>
                      </div>

                      <div className={isTrekPort ? 'space-y-2 mb-3' : 'space-y-2 mb-4'}>
                        <BookingCalendar
                          checkIn={checkIn}
                          checkOut={checkOut}
                          onChange={(ci, co) => {
                            setCheckIn(ci);
                            setCheckOut(singleDateTrip ? '' : co);
                          }}
                          idPrefix="card"
                          single={singleDateTrip}
                          ariaLabel={singleDateTrip ? 'Select date, format DD/MM/YYYY' : undefined}
                          compact={isTrekPort}
                          disabledDates={disabledDates}
                          availability={availability}
                          onMonthChange={handleMonthChange}
                        />

                        <GuestPicker
                          value={guestCount}
                          onChange={setGuestCount}
                          maxGuests={6}
                          idPrefix="card"
                          date={checkIn || undefined}
                        />

                        {!singleDateTrip && (
                          <TimePicker
                            value={bookingTime}
                            onChange={setBookingTime}
                            idPrefix="card"
                          />
                        )}

                        <div ref={triggerRef} className="space-y-2 relative">
                          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                            Select guide/agency
                          </p>
                          <div className="bg-white rounded-xl border border-gray-200">
                            <div className="p-3 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                {selectedAgency ? (
                                  <img
                                    src={selectedAgency.image || '/images/placeholder.svg'}
                                    alt={selectedAgency.name}
                                    className="w-10 h-10 rounded-2xl object-cover shrink-0"
                                    onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
                                  />
                                ) : selectedGuide ? (
                                  <img
                                    src={sanitizeImageUrl(selectedGuide.image)}
                                    alt={selectedGuide.name}
                                    className="w-10 h-10 rounded-full object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                                    <Users className="w-4 h-4 text-gray-400" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="text-[10px] font-bold text-gray-500 uppercase">
                                    {selectedAgency ? 'Selected Agency' : selectedGuide ? 'Selected Guide' : 'Who you\'ll meet'}
                                  </p>
                                  <p className="text-sm font-bold text-gray-900 truncate">
                                    {selectedAgency?.name ?? selectedGuide?.name ?? 'Choose a guide or agency'}
                                  </p>
                                </div>
                              </div>
                              <button
                                
                                type="button"
                                aria-expanded={pickerOpen}
                                onClick={() => setPickerOpen((v) => !v)}
                                className="text-xs font-bold underline text-gray-900 shrink-0"
                              >
                                {pickerOpen ? 'Close' : 'Change'}
                              </button>
                            </div>
                          </div>
                          {pickerOpen && (
                            <>
                              <div className="fixed inset-0 z-[60]" onClick={() => setPickerOpen(false)} />
                              <div ref={popupRef} className="absolute left-0 right-0 top-full mt-2 z-[70] rounded-2xl border border-gray-200 bg-white shadow-[0_16px_48px_rgba(15,23,42,0.18)] overflow-hidden flex flex-col">
                                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/80 flex items-center justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-bold text-gray-900">Select guide/agency</p>
                                    <p className="text-[11px] text-gray-500 mt-0.5">From “Who you\'ll meet” for this date</p>
                                  </div>
                                  <button type="button" onClick={() => setPickerOpen(false)} className="text-xs font-semibold text-gray-500 hover:text-gray-900 px-2 py-1 rounded-md hover:bg-gray-100">Close</button>
                                </div>
                                <div className="overflow-y-auto p-3 space-y-3" style={{maxHeight: 'inherit'}}>
                                  <div>
                                    <p className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">Guides</p>
                                    {availableGuides.length > 0 ? (
                                      <div className="space-y-1.5">
                                        {availableGuides.map((guide) => {
                                          const active = !selectedAgency && selectedGuide?.id === guide.id;
                                          return (
                                            <button
                                              key={guide.id}
                                              type="button"
                                              aria-pressed={active}
                                              onClick={() => {
                                                handleSelectAgency(null);
                                                setSelectedGuide(guide);
                                                setPickerOpen(false);
                                              }}
                                              className={`w-full flex items-center gap-2.5 p-2 rounded-lg border text-left transition-all ${
                                                active ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-200 hover:border-gray-400 hover:bg-gray-50'
                                              }`}
                                            >
                                              <img src={sanitizeImageUrl(guide.image)} alt={guide.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                                              <div className="min-w-0 flex-1">
                                                <div className="text-xs font-bold text-gray-900 truncate">{guide.name}</div>
                                                <div className="text-[10px] text-gray-500 flex items-center gap-1">
                                                  <Star className="w-2.5 h-2.5 fill-accent text-accent" />
                                                  {guide.rating} ({guide.reviews})
                                                </div>
                                              </div>
                                              {active && <Check className="w-3.5 h-3.5 text-gray-900 shrink-0" />}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <p className="px-1 py-2 text-xs text-gray-500">No guides available for this date.</p>
                                    )}
                                  </div>
                                  {agencies.length > 0 && (
                                    <div>
                                      <p className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">Agencies</p>
                                      <div className="space-y-1.5">
                                        {agencies.map((agency) => {
                                          const active = selectedAgency?.id === agency.id;
                                          const available = !availableGuideIds || agency.guide_ids.some((id) => availableGuideIds.has(String(id)));
                                          return (
                                            <button
                                              key={agency.id}
                                              type="button"
                                              disabled={!available}
                                              aria-pressed={active}
                                              onClick={() => {
                                                if (!available) return;
                                                handleSelectAgency(active ? null : agency);
                                                setPickerOpen(false);
                                              }}
                                              className={`w-full flex items-center gap-2.5 p-2 rounded-lg border text-left transition-all disabled:opacity-50 ${
                                                active ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-200 hover:border-gray-400 hover:bg-gray-50'
                                              }`}
                                            >
                                              <img src={agency.image || '/images/placeholder.svg'} alt={agency.name} className="w-8 h-8 rounded-xl object-cover shrink-0" onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')} />
                                              <div className="min-w-0 flex-1">
                                                <div className="text-xs font-bold text-gray-900 truncate">{agency.name}</div>
                                                <div className="text-[10px] text-gray-500">{agency.guide_count} guide{agency.guide_count === 1 ? '' : 's'}{!available ? ' · No guide open on this date' : ''}</div>
                                              </div>
                                              {active && <Check className="w-3.5 h-3.5 text-gray-900 shrink-0" />}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className={isTrekPort ? 'space-y-2 mb-3' : 'space-y-2 mb-4'}>
                        <button
                          onClick={handleBookNow}
                          className="w-full bg-primary hover:bg-primary-hover text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 active:scale-[0.98]"
                        >
                          Book Now
                        </button>
                        <p
                          id="booking-info-message"
                          className="text-center text-xs font-medium hidden transition-all duration-300"
                        ></p>
                        <p className="text-center text-xs text-slate-500 font-medium flex items-center justify-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5 text-green-600 shrink-0" />
                          Free cancellation up to 24h before
                        </p>
                        {isTrekPort && (
                          <button
                            type="button"
                            onClick={handleSaveForLater}
                            aria-pressed={isSaved}
                            className="w-full border border-gray-200 hover:border-primary text-primary font-bold py-3 rounded-xl mt-1 flex items-center justify-center gap-2 transition-colors"
                          >
                            <Bookmark
                              className={`w-4 h-4 ${isSaved ? 'fill-primary text-primary' : ''}`}
                            />
                            {isSaved ? 'Saved' : 'Save for later'}
                          </button>
                        )}
                        {isTrekPort && saveFlash && (
                          <p className="text-center text-xs font-medium text-green-600">
                            Saved to your favorites
                          </p>
                        )}
                      </div>

                      <div className={isTrekPort ? 'space-y-2 pt-3 text-sm' : 'space-y-2 pt-4 text-sm'}>
                        <div className="flex justify-between text-sm text-gray-600">
                          <span className="underline decoration-gray-300 decoration-1 underline-offset-2">
                            <Price amount={pricePerPerson} /> x {guestCount} guests{' '}
                            {days > 1 && `x ${days} days`}
                          </span>
                          <span>
                            <Price amount={subtotal} />
                          </span>
                        </div>
                        <div className="flex justify-between text-sm text-gray-600">
                          <span className="underline decoration-gray-300 decoration-1 underline-offset-2">
                            Cleaning fee
                          </span>
                          <span></span>
                        </div>
                        <div className="flex justify-between text-sm text-gray-600">
                          <span className="underline decoration-gray-300 decoration-1 underline-offset-2">
                            Service fee
                          </span>
                          <span></span>
                        </div>
                        <div className="flex justify-between text-base font-bold text-gray-900 pt-3 border-t border-gray-100">
                          <span>Total</span>
                          <span>
                            <Price amount={total} />
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-center py-8 animate-in fade-in zoom-in duration-300">
                      <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                        <Check className="w-8 h-8 text-green-600" />
                      </div>
                      <h3 className="text-xl font-bold text-gray-900 mb-2">Booking Confirmed!</h3>
                      <p className="text-gray-500 text-sm mb-6">Your spot has been reserved.</p>

                      <div className="w-full bg-gray-50 rounded-xl p-4 mb-6 text-left space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Date</span>
                          <span className="font-bold text-gray-900">
                            {formatDate(checkIn)}
                            {!singleDateTrip &&
                              days > 1 &&
                              checkOut &&
                              ` - ${formatDate(checkOut)}`}
                          </span>
                        </div>
                        {!singleDateTrip && days > 1 && (
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-500">Duration</span>
                            <span className="font-bold text-gray-900">{days} days</span>
                          </div>
                        )}
                        {!singleDateTrip && (
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-500">Time</span>
                            <span className="font-bold text-gray-900">{bookingTime}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Guests</span>
                          <span className="font-bold text-gray-900">{guestCount}</span>
                        </div>
                        <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                          <span className="text-gray-500">Total</span>
                          <span className="font-bold text-gray-900">
                            <Price amount={total} />
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => setConfirmPopup(false)}
                        className="text-primary hover:underline text-sm font-bold"
                      >
                        Make another booking
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="font-bold text-xl text-gray-900 mb-4 border-b pb-2">
                  Similar experiences
                </h3>

                <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
                  {pokharaRichData
                    .filter((d) => d.id !== data.id)
                    .slice(0, 4)
                    .map((item, i) => (
                      <div
                        key={i}
                        className="flex gap-4 group cursor-pointer"
                        onClick={() => {
                          navigate(experienceDetailPath('pokhara', item.slug));
                          window.scrollTo({ top: 0, behavior: 'instant' });
                        }}
                      >
                        <div className="w-20 h-20 rounded-lg overflow-hidden flex-shrink-0 relative">
                          <img
                            src={item.heroImage}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-secondary/20 mix-blend-multiply"></div>
                        </div>
                        <div className="flex flex-col justify-between py-1">
                          <h4 className="font-bold text-sm text-gray-900 leading-snug group-hover:text-primary transition-colors line-clamp-2">
                            {item.title}
                          </h4>
                          <span className="text-[10px] font-bold text-primary tracking-wider uppercase">
                            READ MORE
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Lead Capture / Contact Section */}
        <div id="ask" className="bg-[#E0F2FE] py-16">
          <div className="container mx-auto px-4 max-w-6xl">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              {/* Form */}
              <div>
                <h2 className="text-4xl font-bold text-gray-900 mb-2">Ready to book?</h2>
                <p className="text-gray-500 mb-8">
                  Complete the form below and we'll confirm your spot shortly.
                </p>

                <form className="space-y-4">
                  {/* Selected Guide Display in Form */}
                  {selectedGuide && (
                    <div className="mb-6">
                      {!isChangingGuide ? (
                        <div className="bg-white p-4 rounded-lg border border-primary/20 shadow-sm flex items-center gap-4">
                          <img
                            src={sanitizeImageUrl(selectedGuide.image)}
                            alt={selectedGuide.name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                          <div>
                            <span className="text-xs font-bold text-primary uppercase tracking-wider">
                              Your Guide
                            </span>
                            <h3 className="font-bold text-gray-900">{selectedGuide.name}</h3>
                          </div>
                          <button
                            type="button"
                            className="ml-auto text-xs text-gray-500 underline hover:text-gray-900"
                            onClick={() => setIsChangingGuide(true)}
                          >
                            Change
                          </button>
                        </div>
                      ) : (
                        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-sm font-bold text-gray-900">Select a guide</span>
                            <button
                              type="button"
                              onClick={() => setIsChangingGuide(false)}
                              className="text-xs text-gray-500 hover:text-gray-900"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto custom-scrollbar">
                            {availableGuides.map((guide) => (
                              <button
                                key={guide.id}
                                type="button"
                                onClick={() => {
                                  setSelectedGuide(guide);
                                  setIsChangingGuide(false);
                                }}
                                className={`
                                  flex items-center gap-3 p-2 rounded-lg border text-left transition-all
                                  ${
                                    selectedGuide.id === guide.id
                                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                      : 'border-gray-100 hover:border-gray-300 hover:bg-gray-50'
                                  }
                                `}
                              >
                                <img
                                  src={guide.image}
                                  alt={guide.name}
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                                <div>
                                  <div className="text-xs font-bold text-gray-900">
                                    {guide.name}
                                  </div>
                                  <div className="text-[10px] text-gray-500 flex items-center gap-1">
                                    <Star className="w-2 h-2 fill-accent text-accent" />
                                    {guide.rating}
                                  </div>
                                </div>
                                {selectedGuide.id === guide.id && (
                                  <Check className="w-3 h-3 text-primary ml-auto" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Name</label>
                      <input
                        type="text"
                        className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                        placeholder="Your name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">
                        Phone number
                      </label>
                      <input
                        type="text"
                        className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                        placeholder="+1 234 567 890"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Email</label>
                      <input
                        type="email"
                        className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                        placeholder="you@example.com"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Date</label>
                      <BookingCalendar
                        checkIn={checkIn}
                        checkOut={checkOut}
                        onChange={(ci, co) => {
                          setCheckIn(ci);
                          setCheckOut(singleDateTrip ? '' : co);
                        }}
                        idPrefix="form"
                        single={singleDateTrip}
                        disabledDates={disabledDates}
                        availability={availability}
                        onMonthChange={handleMonthChange}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-500 uppercase">
                      Special Requests
                    </label>
                    <textarea
                      className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all h-32 resize-none"
                      placeholder="Any dietary restrictions or preferences?"
                    ></textarea>
                  </div>

                  <div className="flex items-center gap-2 mb-4">
                    <Checkbox
                      id="consent"
                      className="mt-0.5"
                    />
                    <label htmlFor="consent" className="text-xs text-gray-500">
                      I agree to the terms and conditions and cancellation policy.
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={sendingRequest || !selectedGuide}
                    onClick={handleSendRequest}
                    className="bg-primary hover:bg-primary-hover text-white font-bold py-3 px-8 rounded-full uppercase tracking-wider transition-all shadow-lg shadow-primary/30 flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {sendingRequest ? 'Sending…' : 'Send Request'}
                  </button>
                </form>
              </div>

              {/* Right Illustration/Profile */}
              <div className="relative hidden lg:block">
                <div className="relative z-10 text-center">
                  <div className="w-64 h-64 mx-auto rounded-full p-2 border-4 border-secondary relative bg-white shadow-xl transition-all duration-500">
                    <img
                      src={sanitizeImageUrl(selectedGuide ? selectedGuide.image : data.host.image)}
                      alt={selectedGuide ? selectedGuide.name : data.host.name}
                      className="w-full h-full rounded-full object-cover grayscale"
                    />
                    {/* Decorative elements */}
                    <div className="absolute -top-4 -right-4 w-12 h-12 bg-secondary rounded-full flex items-center justify-center text-white font-bold text-xs shadow-lg animate-bounce">
                      100%
                    </div>
                    <div className="absolute top-1/2 -left-12 bg-white p-3 rounded-xl shadow-lg flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-secondary"></div>
                      <span className="text-xs font-bold">Verified Local</span>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-xl text-gray-900">
                        {selectedGuide ? selectedGuide.name : data.host.name}
                      </h3>
                      {selectedGuide && (
                        <button
                          type="button"
                          onClick={() => navigate(`/messages/guide/${selectedGuide.id}`)}
                          className="p-2 hover:bg-gray-100 rounded-full text-gray-600 hover:text-primary transition-colors"
                          title={`Message ${selectedGuide.name}`}
                          aria-label={`Message ${selectedGuide.name}`}
                        >
                          <MessageCircle className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                    <p className="text-secondary font-medium">
                      {selectedGuide ? selectedGuide.role : data.host.type}
                    </p>
                  </div>
                </div>

                {/* Background decorative blob */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-gradient-to-tr from-secondary/20 to-purple-500/20 rounded-full blur-3xl -z-0"></div>
              </div>
            </div>
          </div>
        </div>
        {/* Reviews Section */}
        <section id="reviews" className="py-16 bg-white">
          <div className="container mx-auto max-w-6xl">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Reviews</h2>
            <p className="text-gray-500 max-w-2xl mb-10">
              What fellow travelers say about this experience — from our local guides to the
              travelers who've been there.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-6 mb-12">
              <div className="flex items-center gap-2 text-5xl font-bold text-gray-900">
                <Star className="w-10 h-10 text-amber-400 fill-amber-400" />
                {data.rating != null ? data.rating.toFixed(1) : '4.5'}
                <span className="text-2xl text-gray-400">/5</span>
              </div>
              <div className="flex-1 border-t border-gray-100 pt-4 sm:pt-0">
                <p className="text-gray-500 text-sm">
                  Based on <span className="font-semibold text-gray-900">{data.reviews ?? 0}</span>{' '}
                  verified reviews
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="flex items-center gap-0.5">
                    {[...Array(5)].map((_, j) => (
                      <Star
                        key={j}
                        className={`w-4 h-4 ${j < (data.rating ?? 0) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-gray-400">
                    {data.rating != null ? data.rating.toFixed(1) : '4.5'} / 5.0
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-6">
              {[
                {
                  name: 'Sarah Johnson',
                  role: 'Travel blogger, Kathmandu',
                  rating: 5,
                  text: 'An absolutely magical experience. The guide was incredibly knowledgeable and made the whole trip feel personal. The views from Pokhara were beyond anything I expected.',
                  date: 'Dec 2025',
                  guide: 'Sujal Basnet',
                  guideImage:
                    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
                },
                {
                  name: 'Marcus Chen',
                  role: 'Photography enthusiast, Singapore',
                  rating: 5,
                  text: 'Stunning location and a well-paced itinerary. Our guide went above and beyond to capture the best photos for us. Highly recommended for anyone visiting Pokhara.',
                  date: 'Nov 2025',
                  guide: 'Rohan Pradhan',
                  guideImage:
                    'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=128&q=80',
                },
                {
                  name: 'Priya Patel',
                  role: 'Adventure seeker, Dubai',
                  rating: 4,
                  text: 'A wonderful way to experience Pokhara beyond the tourist crowds. The hidden gems were truly special and the atmosphere was authentic and welcoming.',
                  date: 'Oct 2025',
                  guide: 'Sujal Basnet',
                  guideImage:
                    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
                },
              ].map((r, i) => (
                <figure
                  key={i}
                  className="w-full rounded-2xl border border-gray-100 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start gap-4">
                    <img
                      src={r.guideImage}
                      alt={r.guide}
                      className="w-12 h-12 rounded-full object-cover border-2 border-gray-100"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-bold text-gray-900">{r.name}</span>
                        <span className="text-sm text-gray-500">{r.role}</span>
                        <span className="text-xs text-gray-400">Travelled in {r.date}</span>
                        <div className="flex items-center gap-0.5">
                          {[...Array(r.rating)].map((_, j) => (
                            <Star key={j} className="w-4 h-4 fill-amber-400 text-amber-400" />
                          ))}
                          {[...Array(5 - r.rating)].map((_, j) => (
                            <Star key={j} className="w-4 h-4 text-gray-200" />
                          ))}
                        </div>
                      </div>
                      <blockquote className="text-gray-600 leading-relaxed mt-3">
                        “{r.text}”
                      </blockquote>
                      <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
                        <User className="w-3.5 h-3.5" />
                        <span>
                          Guided by <strong className="text-gray-700">{r.guide}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* You might also like / Ready to book? Section */}
        <section className="py-16 bg-[#E0F2FE]">
          <div className="container mx-auto px-4 max-w-6xl">
            <div className="text-center mb-12">
              <span className="inline-block text-xs font-bold uppercase tracking-[0.2em] text-primary bg-primary/10 rounded-full px-4 py-1.5 mb-4">
                Keep exploring
              </span>
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-3">
                You might also like
              </h2>
              <p className="text-gray-500 max-w-2xl mx-auto">
                Explore more of what Pokhara has to offer, or book this experience right away below.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
              {pokharaRichData
                .filter((d) => d.id !== data.id)
                .slice(0, 3)
                .map((item, i) => (
                  <article
                    key={item.id ?? i}
                    onClick={() => {
                      navigate(experienceDetailPath('pokhara', item.slug));
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(experienceDetailPath('pokhara', item.slug));
                        window.scrollTo({ top: 0, behavior: 'instant' });
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`View ${item.title}`}
                    className="group flex flex-col h-full bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-xl hover:-translate-y-1.5 hover:border-primary/20 transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <div className="relative h-52 overflow-hidden">
                      <img
                        src={item.heroImage}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="text-[11px] font-bold text-white tracking-wider uppercase bg-black/45 backdrop-blur-sm rounded-full px-3 py-1">
                          {item.type || 'Experience'}
                        </span>
                      </div>
                      {item.rating != null && (
                        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-white/95 backdrop-blur-sm rounded-full pl-2 pr-3 py-1 shadow">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-bold text-sm text-gray-900">
                            {item.rating.toFixed(1)}
                          </span>
                          <span className="text-xs text-gray-500">
                            ({item.reviews != null ? item.reviews.toLocaleString() : '124'})
                          </span>
                        </div>
                      )}
                      {item.duration && (
                        <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-black/45 backdrop-blur-sm text-white text-xs font-medium rounded-full px-3 py-1">
                          <Clock className="w-3.5 h-3.5" />
                          {item.duration}
                        </div>
                      )}
                    </div>
                    <div className="p-6 flex flex-col flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-2">
                        <MapPin className="w-3.5 h-3.5" />
                        Pokhara, Nepal
                      </div>
                      <h4 className="font-bold text-lg text-gray-900 mb-2 leading-snug min-h-[3.25rem] line-clamp-2 group-hover:text-primary transition-colors">
                        {item.title}
                      </h4>
                      {item.description && (
                        <p className="text-sm text-gray-500 leading-relaxed min-h-[2.625rem] line-clamp-2 mb-5">
                          {item.description}
                        </p>
                      )}
                      <div className="mt-auto flex items-center justify-between gap-3 pt-4 border-t border-gray-100">
                        <div className="text-sm">
                          {item.price != null ? (
                            <>
                              <span className="text-xs text-gray-400">from </span>
                              <span className="font-bold text-lg text-gray-900">
                                <Price amount={item.price} />
                              </span>
                              <span className="text-xs text-gray-400"> / person</span>
                            </>
                          ) : (
                            <span className="font-semibold text-gray-700">View details</span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1.5 bg-primary group-hover:bg-primary-hover text-white text-sm font-bold pl-4 pr-3 py-2.5 rounded-xl transition-all shadow-lg shadow-primary/20 group-hover:shadow-primary/40 group-hover:gap-2.5">
                          Book
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Configure-booking sheet (dates/guests/time/guide) */}
      {isSheetOpen && (
        <MobileBookingSheet
          open={isSheetOpen}
          onClose={() => {
            setIsSheetOpen(false);
            setSheetError(null);
          }}
          pricePerPerson={pricePerPerson}
          rating={data.rating || 0}
          reviews={data.reviews || 124}
          accentClass="bg-primary hover:bg-primary-hover"
          checkIn={checkIn}
          checkOut={checkOut}
          singleDate={singleDateTrip}
          onDateChange={(ci, co) => {
            setCheckIn(ci);
            setCheckOut(singleDateTrip ? '' : co);
          }}
          guests={guestCount}
          onGuestsChange={setGuestCount}
          maxGuests={6}
          bookingTime={bookingTime}
          onTimeChange={setBookingTime}
          hideTime={false}
          onOpenDatePicker={() => {
            const input = document.getElementById('sheet-mobile-checkin') ?? document.getElementById('sheet-panel-checkin');
            input?.focus();
          }}
          guides={availableGuides}
          selectedGuide={selectedGuide}
          onSelectGuide={(g) => setSelectedGuide(g as Guide)}
          onConfirm={handleSheetConfirm}
          error={sheetError}
          disabledDates={disabledDates}
          availability={availability}
        />
      )}
      {/* Guide Details Modal */}
      {showGuideModal && viewingGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in duration-300 no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-gray-100 p-4 flex justify-between items-center z-10">
              <h3 className="font-bold text-lg">Guide Profile</h3>
              <button
                onClick={() => setShowGuideModal(false)}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-8">
              <div className="flex flex-col md:flex-row gap-8 items-start mb-8">
                <img
                  src={(() => {
                    try {
                      const parsed = new URL(viewingGuide.image, window.location.origin);
                      return parsed.protocol === 'http:' || parsed.protocol === 'https:'
                        ? parsed.toString()
                        : '';
                    } catch {
                      return '';
                    }
                  })()}
                  alt={viewingGuide.name}
                  className="w-32 h-32 rounded-full object-cover border-4 border-gray-50 shadow-lg"
                />
                <div className="space-y-4">
                  <div>
                    <h2 className="text-3xl font-bold text-gray-900 mb-1">
                      Hi, I'm {viewingGuide.name}
                    </h2>
                    <p className="text-gray-500 font-medium">{viewingGuide.role}</p>
                  </div>

                  <div className="flex flex-wrap gap-4 text-sm">
                    {viewingGuide.rating && (
                      <div className="flex items-center gap-1.5">
                        <Star className="w-4 h-4 fill-accent text-accent" />
                        <span className="font-bold text-gray-900">{viewingGuide.rating}</span>
                        <span className="text-gray-500">({viewingGuide.reviews} reviews)</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 text-gray-600">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Identity verified</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-8">
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-4">About me</h3>
                  <ReadMoreText
                    text={
                      viewingGuide.bio ||
                      `I'm ${viewingGuide.name}, a passionate local guide who loves sharing the hidden stories of our city. I believe the best way to explore is through the eyes of a local.`
                    }
                  />
                </div>

                {viewingGuide.languages && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">Languages I speak</h3>
                    <div className="flex flex-wrap gap-3">
                      {viewingGuide.languages.map((lang: string, i: number) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 px-4 py-2 bg-secondary/10 rounded-lg text-secondary font-bold text-sm tracking-wide"
                        >
                          <Globe className="w-4 h-4 text-secondary" />
                          {lang}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-6 border-t border-gray-100 flex flex-col gap-3">
                  <button
                    onClick={() => {
                      setSelectedGuide(viewingGuide);
                      setShowGuideModal(false);
                      // Optional: scroll to booking form
                      const formElement = document.querySelector('form');
                      if (formElement) formElement.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="w-full bg-primary hover:bg-primary-hover text-white font-bold py-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
                  >
                    <Check className="w-5 h-5" />
                    Choose {viewingGuide.name} as my guide
                  </button>

                  <button
                    onClick={() => {
                      navigate(guideProfilePath(viewingGuide));
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                    className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
                  >
                    <User className="w-4 h-4" />
                    View Profile
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Booking confirmation popup */}
      {confirmPopup && data && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm booking"
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Confirm booking</h2>
              <button
                type="button"
                onClick={() => setConfirmPopup(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl font-bold"
              >
                ×
              </button>
            </div>
            <div className="flex items-center gap-3 mb-4">
              <img
                src={data.heroImage}
                alt={data.title}
                className="w-16 h-16 rounded-xl object-cover"
                onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
              />
              <div>
                <h3 className="font-bold text-gray-900">{data.title}</h3>
                <p className="text-sm text-gray-500">{data.city ?? 'Pokhara'}</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-gray-700 mb-6">
              <div className="flex justify-between border-b pb-2">
                <span>Date</span>
                <span className="font-medium">{checkIn}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span>Guests</span>
                <span className="font-medium">{guestCount}</span>
              </div>
              {selectedGuide && (
                <div className="flex justify-between border-b pb-2">
                  <span>Guide</span>
                  <span className="font-medium">{selectedGuide.name}</span>
                </div>
              )}
              <div className="flex justify-between border-b pb-2">
                <span>Price per person</span>
                <span className="font-medium">
                  <Price amount={pricePerPerson} />
                </span>
              </div>
              <div className="flex justify-between border-b pb-2 font-bold text-primary">
                <span>Total</span>
                <span className="font-bold">
                  <Price amount={total} />
                </span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmPopup(false)}
                className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmBooking}
                className="flex-1 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold transition-colors"
              >
                Confirm Booking
              </button>
            </div>
          </div>
        </div>
      )}

      {bookingConfirmed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl animate-in fade-in zoom-in-95">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <svg
                className="h-8 w-8 text-green-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900">Booking Confirmed!</h2>
            <p className="mt-2 text-sm text-gray-600">
              Your booking for {data?.title} has been confirmed. You can view it in your bookings.
            </p>
            <button
              onClick={() => setBookingConfirmed(false)}
              className="mt-6 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white shadow-md transition-all hover:bg-primary/90 active:scale-[0.98]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      <BookingLoginPrompt isOpen={showLoginPrompt} onClose={() => setShowLoginPrompt(false)} />

      <Footer />
    </div>
  );
};

export default PokharaExperiencePage;
