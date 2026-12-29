import React, { useEffect, useMemo, useState } from 'react';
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
  MessageCircle,
} from 'lucide-react';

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
import { MobileBookingSheet } from '../../components/common/MobileBookingSheet';
import {
  getAvailableGuides,
  keepSelectedGuide,
  useGuidesAvailableOnDate,
  useNearestGuideDate,
  useViewerGuideId,
} from '../../utils/guides';
import { GuideAvailabilityNotice } from '../../components/common/GuideAvailabilityNotice';
import { WhoYoullMeet } from '../../components/common/WhoYoullMeet';
import {
  NepaliCookingSprite,
  NepaliCookingHeading,
  NepaliCookingStickyNav,
  NepaliCookingGallery,
  NepaliCookingTrustStrip,
  NepaliCookingMain,
} from './NepaliCookingReference';
import {
  MomoWorkshopSprite,
  MomoWorkshopHeading,
  MomoWorkshopStickyNav,
  MomoWorkshopGallery,
  MomoWorkshopTrustStrip,
  MomoWorkshopMain,
} from './MomoWorkshopReference';
import '../kathmandu/annapurnaTrek.css';

import { useAgencySelection } from '../../hooks/useAgencySelection';

interface Guide {
  id: number;
  name: string;
  role: string;
  image: string;
  rating: number;
  reviews: number;
  bio?: string;
  languages?: string[];
}

interface CookingExperience {
  id: number;
  title: string;
  slug: string;
  heroImage: string;
  rating: number;
  reviews: number;
  price: number;
  duration: string;
  host: {
    name: string;
    type: string;
    image: string;
  };
  guides: Guide[];
  description: string;
  tourStructure: {
    steps: Array<{
      name: string;
      label: string;
    }>;
  };
  exploration: {
    title: string;
    description: string;
    points: string[];
  };
  atmosphere: string;
  hiddenGems: string;
  /** Backend experience ID used to fetch agencies for "Who you'll meet". */
  backendExperienceId?: number;
}

export const cookingExperiencesData: CookingExperience[] = [
  {
    id: 1,
    title: 'Authentic Nepali Cooking Class with Market Visit',
    slug: 'nepali-cooking-class-market-visit',
    heroImage:
      'https://images.unsplash.com/photo-1556910103-1c02745aae4d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1740&q=80',
    rating: 4.9,
    reviews: 892,
    price: 65,
    duration: '4 hours',
    host: {
      name: 'Chef Sita',
      type: 'Cooking Class',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      "Discover the authentic flavors of Nepal in this hands-on cooking class! Start with a guided tour of a local market to select fresh ingredients, then learn to prepare traditional Nepali dishes in a cozy home kitchen. You'll master the art of making dal bhat, momo dumplings, and other beloved Nepali specialties.",
    tourStructure: {
      steps: [
        { name: 'Market Tour', label: '30 min' },
        { name: 'Ingredient Prep', label: '45 min' },
        { name: 'Cooking Session', label: '2 hours' },
        { name: 'Shared Meal', label: '45 min' },
      ],
    },
    exploration: {
      title: "What you'll learn",
      description:
        'This immersive cooking experience will teach you the fundamental techniques of Nepali cuisine while sharing stories about the cultural significance of each dish.',
      points: [
        'How to properly season and cook dal (lentil soup)',
        'The secret to perfect basmati rice',
        'Momo folding techniques and filling recipes',
        'Traditional spice blending methods',
        'Presentation and serving customs',
      ],
    },
    atmosphere:
      'My kitchen is warm and welcoming, filled with the aromas of traditional spices. I create a relaxed environment where you can ask questions, take photos, and truly immerse yourself in Nepali cooking culture. We often share stories while cooking, and I love hearing about your own food traditions!',
    hiddenGems:
      "I'll share my grandmother's secret spice combinations that have been passed down through generations. You'll also learn about the medicinal properties of different herbs and how to adapt Nepali recipes using ingredients available in your home country.",
  },
  {
    id: 2,
    title: "Momo Making Workshop: Nepal's Famous Dumplings",
    slug: 'momo-making-workshop',
    heroImage:
      'https://images.unsplash.com/photo-1617093727343-374698b1b08d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1740&q=80',
    rating: 4.8,
    reviews: 567,
    price: 45,
    duration: '3 hours',
    host: {
      name: 'Raju',
      type: 'Cooking Workshop',
      image:
        'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      "Master the art of Nepal's most beloved dish - momo dumplings! In this hands-on workshop, you'll learn to make perfect momo wrappers, create delicious fillings, and master the traditional folding techniques. From classic chicken momos to creative vegetarian variations.",
    tourStructure: {
      steps: [
        { name: 'Dough Making', label: '30 min' },
        { name: 'Filling Prep', label: '45 min' },
        { name: 'Folding Techniques', label: '1 hour' },
        { name: 'Steaming & Tasting', label: '45 min' },
      ],
    },
    exploration: {
      title: "What you'll master",
      description:
        'This specialized workshop focuses entirely on momo making, from basic techniques to advanced presentation skills.',
      points: [
        'Perfect dough consistency and rolling technique',
        'Traditional and modern filling recipes',
        'Multiple folding styles (round, half-moon, pleated)',
        'Steaming timing and temperature control',
        'Spicy tomato chutney preparation',
      ],
    },
    atmosphere:
      'My workshop space is casual and fun - we usually have music playing and share lots of laughs while folding momos. I encourage everyone to get creative with their folding styles and we often have friendly competitions for the most beautiful momo!',
    hiddenGems:
      "I'll teach you the secret to making momos that don't fall apart during steaming, plus my special spice blend that makes the fillings incredibly flavorful. You'll also learn how to freeze momos properly so you can enjoy them anytime!",
  },
  {
    id: 3,
    title: 'Traditional Newari Feast Cooking Experience',
    slug: 'newari-feast-cooking',
    heroImage:
      'https://images.unsplash.com/photo-1567337710282-00832b415979?auto=format&fit=crop&w=1740&q=80',
    rating: 4.9,
    reviews: 445,
    price: 78,
    duration: '5 hours',
    host: {
      name: 'Chef Sita',
      type: 'Cultural Cooking',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      'Learn the recipes of a traditional Newari feast in a Kathmandu home kitchen. Prepare yomari, chatamari, bara and other festival dishes with a local chef.',
    tourStructure: {
      steps: [
        { name: 'Spice Market', label: '30 min' },
        { name: 'Ingredient Prep', label: '1 hour' },
        { name: 'Cooking', label: '2 hours' },
        { name: 'Shared Feast', label: '1.5 hours' },
      ],
    },
    exploration: {
      title: "What you'll learn",
      description:
        'A hands-on class in the dishes served at Newari festivals and family gatherings.',
      points: [
        'Making yomari and chatamari',
        'Balancing the spices of a Newari feast',
        'Traditional cooking methods and kitchen tools',
        'Serving and sharing a festive meal',
      ],
    },
    atmosphere: 'Warm and festive. You will cook and eat together like a local family.',
    hiddenGems: 'A family recipe for sweet yomari that is rarely written down.',
  },
  {
    id: 4,
    title: 'Organic Farm Visit & Farm-to-Table Cooking',
    slug: 'organic-farm-cooking',
    heroImage:
      'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1740&q=80',
    rating: 4.7,
    reviews: 334,
    price: 85,
    duration: '6 hours',
    host: {
      name: 'Maya',
      type: 'Farm Experience',
      image:
        'https://images.unsplash.com/photo-1511729198227-bc431c391c5e?auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      'Spend a day on an organic farm near Kathmandu. Pick fresh vegetables with the farmers, then cook a seasonal Nepali meal from the harvest in the farm kitchen.',
    tourStructure: {
      steps: [
        { name: 'Farm Tour', label: '45 min' },
        { name: 'Harvest', label: '1.5 hours' },
        { name: 'Cooking', label: '2 hours' },
        { name: 'Farm Lunch', label: '1 hour' },
      ],
    },
    exploration: {
      title: "What you'll learn",
      description: 'A farm-to-table day that shows where Nepali food comes from.',
      points: [
        'Visiting an organic family farm',
        'Picking vegetables and herbs for the class',
        'Cooking with fresh seasonal produce',
        'Sharing a meal in the farm courtyard',
      ],
    },
    atmosphere: 'Relaxed and outdoorsy. A good break from the busy city.',
    hiddenGems: 'A farm greenhouse where the family grows rare local herbs.',
  },
  {
    id: 5,
    title: "Dal Bhat Cooking: Nepal's National Dish",
    slug: 'dal-bhat-cooking-class',
    heroImage:
      'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1740&q=80',
    rating: 4.8,
    reviews: 723,
    price: 52,
    duration: '3.5 hours',
    host: {
      name: 'Araya',
      type: 'Traditional Cooking',
      image:
        'https://images.unsplash.com/photo-1489424723077-5477077dc8e2?auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      'Learn to cook dal bhat, the dish Nepalis eat every day. Season lentil soup, steam fluffy rice, cook seasonal vegetables and make fresh pickles in a Kathmandu home kitchen.',
    tourStructure: {
      steps: [
        { name: 'Market', label: '30 min' },
        { name: 'Prep', label: '45 min' },
        { name: 'Cooking', label: '1.5 hours' },
        { name: 'Meal', label: '45 min' },
      ],
    },
    exploration: {
      title: "What you'll learn",
      description:
        'A complete class in Nepal’s everyday meal, from the spice tempering to the pickle.',
      points: [
        'Tempering spices for dal',
        'Cooking rice without a rice cooker',
        'Making seasonal vegetable sides',
        'Preparing a fresh tomato achar',
      ],
    },
    atmosphere: 'Friendly and practical. You will cook a full meal from scratch.',
    hiddenGems: 'The family tip for making dal taste rich without much oil.',
  },
  {
    id: 6,
    title: 'Vegetarian Nepali Cuisine Masterclass',
    slug: 'vegetarian-nepali-cooking',
    heroImage:
      'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1740&q=80',
    rating: 4.6,
    reviews: 278,
    price: 58,
    duration: '4 hours',
    host: {
      name: 'Priya',
      type: 'Vegetarian Cooking',
      image:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=128&h=128&q=80',
    },
    guides: [],
    description:
      'Master vegetarian Nepali cooking with a local home chef. Cook dal, seasonal curries, momos and pickles in a class built around fresh vegetables and spices.',
    tourStructure: {
      steps: [
        { name: 'Spices', label: '30 min' },
        { name: 'Prep', label: '1 hour' },
        { name: 'Cooking', label: '1.5 hours' },
        { name: 'Meal', label: '1 hour' },
      ],
    },
    exploration: {
      title: "What you'll learn",
      description: 'A fully vegetarian menu with tips for balancing flavour and nutrition.',
      points: [
        'Vegetarian momo fillings',
        'Seasonal vegetable curries',
        'Lentil dishes and spice blends',
        'Simple pickles and chutneys',
      ],
    },
    atmosphere: 'Calm and creative. Meat-free cooking that still feels like a feast.',
    hiddenGems: 'A local technique for turning simple vegetables into a rich curry.',
  },
];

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

const CookingExperiencePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [data, setData] = useState(cookingExperiencesData.find((d) => d.slug === slug));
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
    'nepali-cooking-class-market-visit': {
      Sprite: NepaliCookingSprite,
      Heading: NepaliCookingHeading,
      StickyNav: NepaliCookingStickyNav,
      Gallery: NepaliCookingGallery,
      TrustStrip: NepaliCookingTrustStrip,
      Main: NepaliCookingMain,
    },
    'momo-making-workshop': {
      Sprite: MomoWorkshopSprite,
      Heading: MomoWorkshopHeading,
      StickyNav: MomoWorkshopStickyNav,
      Gallery: MomoWorkshopGallery,
      TrustStrip: MomoWorkshopTrustStrip,
      Main: MomoWorkshopMain,
    },
  };
  const port = slug ? trekPorts[slug] : undefined;
  const isTrekPort = !!port;

  // Guide Selection State
  const [selectedGuide, setSelectedGuide] = useState<Guide | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [viewingGuide, setViewingGuide] = useState<Guide | null>(null);
  const [isChangingGuide, setIsChangingGuide] = useState(false);
  const [guestCount, setGuestCount] = useState(1);
  const [pricePerPerson, setPricePerPerson] = useState(65);

  // Form State
  const [bookingTime, setBookingTime] = useState('09:00');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [confirmPopup, setConfirmPopup] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  // Guide whose booking just succeeded; they stay selected and visible.
  const [bookedGuideId, setBookedGuideId] = useState<number | string | null>(null);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);

  const addBooking = useBookingStore((s) => s.addBooking);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const ensureConversation = useMessageStore((s) => s.ensureConversation);
  const sendMessage = useMessageStore((s) => s.sendMessage);

  // A signed-in guide never sees (or books) themselves in "Who you'll meet".
  const viewerGuideId = useViewerGuideId();
  const guidePool = useMemo(() => data?.guides ?? [], [data]);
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
    experienceId: data?.backendExperienceId ?? data?.id,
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
  // Keep every guide visible once one is picked, so the traveller can switch
  // to another guide even when the auto-picked date is closed for them.
  const whoGuides = selectedGuide ? pageGuides : availableGuides;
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
    experienceId: data?.backendExperienceId ?? data?.id,
  });
  const pickNearestDate = useNearestGuideDate(data?.backendExperienceId ?? data?.id);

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

  const handleBookNow = async (): Promise<boolean> => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return false;
    }
    // Mobile: open the configure sheet instead of direct booking.
    // When called from handleSheetConfirm the sheet is already open, so skip.
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !isSheetOpen) {
      setSheetError(null);
      setIsSheetOpen(true);
      return false;
    }
    if (!checkIn) {
      const infoElement = document.getElementById('booking-info-message');
      if (infoElement) {
        infoElement.textContent = 'Please select a check-in date';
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

    if (!checkOut) {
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

    // Clear error message if valid
    const infoElement = document.getElementById('booking-info-message');
    if (infoElement) {
      infoElement.classList.add('hidden');
    }

    if (!data) {
      const infoElement = document.getElementById('booking-info-message');
      if (infoElement) {
        infoElement.textContent =
          'Unable to load experience details. Please refresh and try again.';
        infoElement.classList.remove('hidden');
        infoElement.classList.add('text-red-500');
      }
      return false;
    }
    // Show the confirmation popup — the actual booking is persisted in
    // confirmBooking so the chef isn't reserved until the traveler confirms.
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
    setBookingError(null);
    const success = await addBooking({
      id: Math.random().toString(36).substr(2, 9),
      experienceId: data.id,
      experienceTitle: data.title,
      city: '',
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
      setBookingError('Unable to complete your booking. Please try another guide or date.');
    }
  };

  /** Send a booking request as a direct message to the selected guide/chef. */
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
        city: '',
        date,
        guests: guestCount,
        price: total,
        image: data.heroImage,
        status: 'upcoming',
        startTime: bookingTime,
        guideId: selectedGuide.id,
        guideName: selectedGuide.name,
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

  const handleSheetConfirm = async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }
    if (!checkIn) {
      setSheetError('Please select a check-in date');
      return;
    }
    if (!checkOut) {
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
    const found = cookingExperiencesData.find((d) => d.slug === slug);
    if (found) {
      setData(found);
      setBookedGuideId(null);
      setPricePerPerson(found.price || 65);
      // Default to the first guide if available
      if (found.guides && found.guides.length > 0) {
        setSelectedGuide(found.guides[0]);
      }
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
  }, [availableGuides, guideAvailabilityStatus, bookedGuideId, selectedAgency, selectedGuide]);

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

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-white">
        <Header />
        <main id="main-content" className="flex-grow container mx-auto px-4 py-12 text-center">
          <h1 className="text-2xl font-bold">Cooking experience not found</h1>
          <button
            onClick={() => navigate('/cooking-classes')}
            className="text-primary hover:underline mt-4"
          >
            Back to Cooking Classes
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

      {!isTrekPort && (
        <>
          {/* Hero Section */}
          <div className="relative min-h-[70vh] flex items-center">
            {/* Full-bleed background image */}
            <div
              className="absolute inset-0 z-0"
              style={{
                backgroundImage: `url(${data.heroImage})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }}
            >
              {/* Dark overlay for text readability */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/40 to-transparent"></div>
            </div>

            {/* Navigation button */}
            <div className="container mx-auto px-4 relative z-10 flex flex-col h-full justify-center">
              <div className="absolute top-8 left-4">
                <button
                  onClick={goBack}
                  className="flex items-center gap-2 text-white bg-black/20 hover:bg-black/30 backdrop-blur-sm px-4 py-2 rounded-full transition-colors font-bold"
                >
                  <ArrowLeft className="w-5 h-5" />
                  Back
                </button>
              </div>

              {/* Left-aligned content */}
              <div className="max-w-2xl text-left space-y-6 mt-20">
                <div className="flex flex-wrap gap-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/90 border border-gray-200 rounded-full text-sm font-medium text-gray-700 shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                    Kathmandu • {data.host.type}
                  </div>
                  <div className="inline-flex items-center px-3 py-1 bg-white/90 border border-gray-200 rounded-full text-sm font-medium text-gray-600 shadow-sm">
                    {data.duration}
                  </div>
                </div>

                <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight">
                  {data.title}
                </h1>

                <div className="flex items-center gap-2 text-sm text-white/80 uppercase tracking-wider font-medium">
                  <span className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-brand-yellow text-brand-yellow" />
                    {data.rating}
                  </span>
                  <span className="w-1 h-1 rounded-full bg-white/60"></span>
                  <span>{data.reviews} reviews</span>
                </div>

                <p className="text-white/80 max-w-xl">{data.description}</p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <button
                    onClick={() =>
                      document
                        .getElementById('guides-section')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="px-8 py-3.5 bg-primary hover:bg-primary-hover-hover text-slate-900 font-bold rounded-full transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                  >
                    Meet Your Chef
                  </button>
                  <button
                    onClick={() => navigate('/cooking-classes')}
                    className="px-8 py-3.5 bg-white/90 hover:bg-white text-[#213448] font-bold rounded-full transition-all shadow-sm border border-white/50"
                  >
                    More Classes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <main id="main-content" className={isTrekPort ? 'flex-grow mn-tt' : 'flex-grow'}>
        {port && <port.StickyNav />}
        <div
          className={
            isTrekPort
              ? 'container mx-auto px-4 py-12 max-w-[1320px]'
              : 'container mx-auto px-4 py-12 max-w-6xl'
          }
        >
          {isTrekPort && (
            <>
              <div className="mb-8">
                <button
                  onClick={goBack}
                  className="flex items-center gap-2 font-bold text-gray-600 transition-colors hover:text-[#213448] hover:bg-white/20 px-4 py-2 rounded-full"
                >
                  <ArrowLeft className="w-5 h-5" />
                  Back
                </button>
              </div>
              <div className="mb-4">
                {port && (
                  <>
                    <port.Heading />
                    <port.Gallery />
                    <port.TrustStrip />
                  </>
                )}
              </div>
            </>
          )}
          <div className="lg:grid lg:grid-cols-3 gap-12">
            <div className="lg:col-span-2 space-y-12">
              <div id="guides-section" className="pb-8 border-b border-gray-100">
                <WhoYoullMeet
                  experienceId={data?.backendExperienceId ?? data?.id}
                  availableGuideIds={availableGuideIds}
                  guideCount={whoGuides.length}
                  guideLabel="Chefs"
                  guideHint="Select a chef to see their availability — or pick an agency and we'll assign one of its chefs."
                  selectedAgencyId={selectedAgency?.id ?? null}
                  onSelectAgency={handleSelectAgency}
                >
                  {data.guides && data.guides.length > 0 ? (
                    whoGuides.length > 0 ? (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {whoGuides.map((guide) => (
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
                            onClick={() => {
                              setSelectedGuide(guide);
                              setCheckIn('');
                              void pickNearestDate(guide.id, setCheckIn);
                            }}
                          >
                            {selectedGuide?.id === guide.id && (
                              <div className="absolute top-2 right-2 bg-black text-white rounded-full p-0.5">
                                <Check className="w-3 h-3" />
                              </div>
                            )}
                            <img
                              src={(() => {
                                try {
                                  const parsed = new URL(guide.image, window.location.origin);
                                  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                                    return parsed.href;
                                  }
                                } catch {
                                  /* invalid URL */
                                }
                                return '';
                              })()}
                              alt={guide.name}
                              className="w-20 h-20 rounded-full object-cover mb-3 ring-2 ring-white shadow-sm"
                            />
                            <span className="font-bold text-gray-900 text-sm">{guide.name}</span>
                            <span className="text-xs text-gray-500 text-center mb-2">
                              {guide.role}
                            </span>

                            <div className="flex items-center gap-1 text-xs font-medium text-gray-900 mb-3">
                              <Star className="w-3 h-3 fill-brand-yellow text-brand-yellow" />
                              {guide.rating}{' '}
                              <span className="text-gray-400">({guide.reviews})</span>
                            </div>

                            <button
                              type="button"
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
                        emptyMessage="No chef is open for that date yet — new dates open up regularly."
                      />
                    )
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full p-1 border-2 border-secondary">
                        <img
                          src={(() => {
                            try {
                              const parsed = new URL(data.host.image, window.location.origin);
                              if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                                return parsed.href;
                              }
                            } catch {
                              /* invalid URL */
                            }
                            return '';
                          })()}
                          alt={data.host.name}
                          className="w-full h-full rounded-full object-cover"
                        />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg text-gray-900">{data.host.name}</h3>
                        <p className="text-gray-500 text-sm">{data.host.type}</p>
                        <div className="flex items-center gap-2 text-secondary text-xs font-bold mt-1">
                          <Check className="w-3 h-3" />
                          <span>VERIFIED CHEF</span>
                        </div>
                      </div>
                    </div>
                  )}
                </WhoYoullMeet>
              </div>

              {isTrekPort ? (
                port && <port.Main />
              ) : (
                <div className="prose prose-lg max-w-none text-gray-600">
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">
                    What is this experience?
                  </h2>
                  <p className="mb-6 leading-relaxed">{data.description}</p>

                  <div className="my-8 p-6 bg-primary rounded-xl border border-primary">
                    <h3 className="text-primary font-bold mb-2 uppercase text-sm tracking-wide">
                      Cooking Class Structure
                    </h3>
                    <div className="flex flex-col md:flex-row gap-4 justify-between items-center text-center">
                      {data.tourStructure.steps.map((step, index) => (
                        <React.Fragment key={index}>
                          <div className="bg-white p-4 rounded-lg shadow-sm w-full">
                            <span className="block font-bold text-gray-900">{step.name}</span>
                            <span className="text-xs text-gray-500">{step.label}</span>
                          </div>
                          {index < data.tourStructure.steps.length - 1 && (
                            <ArrowRight className="text-primary hidden md:block" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <h2 className="text-2xl font-bold text-gray-900 mb-4">
                    {data.exploration.title}
                  </h2>
                  <p className="mb-4">{data.exploration.description}</p>
                  <ul className="space-y-3 mb-8">
                    {data.exploration.points.map((item, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary mt-2.5 flex-shrink-0"></div>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <h3 className="text-xl font-bold text-gray-900 mb-3">Cooking Atmosphere</h3>
                  <p className="mb-6">{data.atmosphere}</p>

                  <h3 className="text-xl font-bold text-gray-900 mb-3">Chef's Secrets</h3>
                  <p className="mb-6">{data.hiddenGems}</p>
                </div>
              )}
            </div>

            {/* Right Column - Sidebar */}
            <div className="lg:col-span-1">
              <div className="sticky top-24 space-y-8">
                {/* Booking Card */}
                {/* Mobile Bottom Bar */}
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
                        handleBookNow();
                      }}
                      className="bg-primary hover:bg-primary-hover text-white font-bold py-3 px-6 rounded-lg uppercase tracking-wide"
                    >
                      Book Now
                    </button>
                  </div>
                </StickyBarPortal>

                {/* Desktop Booking Card */}
                <div
                  id="booking-card-desktop"
                  className="hidden lg:block bg-white rounded-2xl shadow-xl border border-gray-100 p-4 overflow-visible relative"
                >
                  <div className="absolute top-0 left-0 w-full h-1 bg-primary rounded-t-2xl"></div>

                  {!confirmPopup ? (
                    <>
                      <div className="flex items-center space-x-1 mb-1">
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

                      <div className="flex items-baseline space-x-2 mb-3">
                        <span className="text-2xl font-bold text-primary">
                          <Price amount={pricePerPerson} />
                        </span>
                        <span className="text-gray-500">/ person</span>
                      </div>

                      <div className="space-y-2 mb-3">
                        <BookingCalendar
                          checkIn={checkIn}
                          checkOut={checkOut}
                          onChange={(ci, co) => {
                            setCheckIn(ci);
                            setCheckOut(co);
                          }}
                          idPrefix="card"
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

                        <TimePicker value={bookingTime} onChange={setBookingTime} idPrefix="card" />

                        <div className="space-y-2">
                          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
                            Select Chef
                          </p>
                          {selectedGuide ? (
                            <div className="p-2.5 bg-white rounded-xl border border-gray-200 flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <img
                                  src={(() => {
                                    try {
                                      const parsed = new URL(
                                        selectedGuide.image,
                                        window.location.origin
                                      );
                                      if (
                                        parsed.protocol === 'http:' ||
                                        parsed.protocol === 'https:'
                                      ) {
                                        return parsed.href;
                                      }
                                    } catch {
                                      /* invalid URL */
                                    }
                                    return '';
                                  })()}
                                  alt={selectedGuide.name}
                                  className="w-10 h-10 rounded-full object-cover"
                                />
                                <div>
                                  <p className="text-[10px] font-bold text-gray-500 uppercase">
                                    Selected Chef
                                  </p>
                                  <p className="text-sm font-bold text-gray-900">
                                    {selectedGuide.name}
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  const guideSection = document.querySelector(
                                    'h2:contains("Who you\'ll meet")'
                                  )?.parentElement;
                                  if (guideSection)
                                    guideSection.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="text-xs font-bold underline text-gray-900"
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setShowGuideModal(true)}
                              className="w-full flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-left transition-colors hover:bg-gray-50 hover:border-gray-300"
                            >
                              <Users className="w-4 h-4 text-gray-400 shrink-0" />
                              <span className="text-sm font-semibold text-gray-900">
                                Choose a chef
                              </span>
                              <span className="ml-auto text-[10px] text-gray-400">
                                Tap to select
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 mb-4">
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
                        <p className="text-center text-xs text-slate-500 font-medium">
                          You won't be charged yet
                        </p>
                      </div>

                      {/* Price Breakdown */}
                      <div className="space-y-2 pt-3 text-sm">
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
                      <p className="text-gray-500 text-sm mb-6">
                        Your cooking class has been reserved.
                      </p>

                      <div className="w-full bg-gray-50 rounded-xl p-4 mb-6 text-left space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Date</span>
                          <span className="font-bold text-gray-900">
                            {formatDate(checkIn)}
                            {days > 1 && checkOut && ` - ${formatDate(checkOut)}`}
                          </span>
                        </div>
                        {days > 1 && (
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-500">Duration</span>
                            <span className="font-bold text-gray-900">{days} days</span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Time</span>
                          <span className="font-bold text-gray-900">{bookingTime}</span>
                        </div>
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

                {/* Similar Experiences */}
                <div>
                  <h3 className="font-bold text-xl text-gray-900 mb-6 border-b pb-2">
                    Similar cooking experiences
                  </h3>

                  <div className="space-y-6">
                    {cookingExperiencesData
                      .filter((d) => d.id !== data.id)
                      .slice(0, 4)
                      .map((item, i) => (
                        <div
                          key={i}
                          className="flex gap-4 group cursor-pointer"
                          onClick={() => {
                            navigate(`/cooking-classes/experience/${item.slug}`);
                            window.scrollTo({ top: 0, behavior: 'instant' });
                          }}
                        >
                          <div className="w-20 h-20 rounded-lg overflow-hidden flex-shrink-0 relative">
                            <img
                              src={(() => {
                                try {
                                  const parsed = new URL(item.heroImage, window.location.origin);
                                  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                                    return parsed.href;
                                  }
                                } catch {
                                  /* invalid URL */
                                }
                                return '';
                              })()}
                              alt={item.title}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-primary/20 mix-blend-multiply"></div>
                          </div>
                          <div className="flex flex-col justify-between py-1">
                            <h4 className="font-bold text-sm text-gray-900 leading-snug group-hover:text-primary transition-colors line-clamp-2">
                              {item.title}
                            </h4>
                            <div className="flex items-center gap-1 text-xs text-gray-500">
                              <Clock className="w-3 h-3" />
                              <span>{item.duration}</span>
                            </div>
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
        </div>

        {/* Lead Capture / Contact Section */}
        <div id="booking" className="bg-primary py-16">
          <div className="container mx-auto px-4 max-w-6xl">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              {/* Form */}
              <div>
                <h2 className="text-4xl font-bold text-gray-900 mb-2">Ready to cook?</h2>
                <p className="text-gray-500 mb-8">
                  Complete the form below and we'll confirm your cooking class shortly.
                </p>

                <form className="space-y-4">
                  {/* Selected Guide Display in Form */}
                  {selectedGuide && (
                    <div className="mb-6">
                      {!isChangingGuide ? (
                        <div className="bg-white p-4 rounded-lg border border-primary/20 shadow-sm flex items-center gap-4">
                          <img
                            src={(() => {
                              try {
                                const parsed = new URL(selectedGuide.image, window.location.origin);
                                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                                  return parsed.href;
                                }
                              } catch {
                                /* invalid URL */
                              }
                              return '';
                            })()}
                            alt={selectedGuide.name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                          <div>
                            <span className="text-xs font-bold text-primary uppercase tracking-wider">
                              Your Chef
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
                            <span className="text-sm font-bold text-gray-900">Select a chef</span>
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
                                      ? 'border-primary bg-primary/10 ring-1 ring-primary'
                                      : 'border-gray-100 hover:border-gray-300 hover:bg-gray-50'
                                  }
                                `}
                              >
                                <img
                                  src={(() => {
                                    try {
                                      const parsed = new URL(guide.image, window.location.origin);
                                      if (
                                        parsed.protocol === 'http:' ||
                                        parsed.protocol === 'https:'
                                      ) {
                                        return parsed.href;
                                      }
                                    } catch {
                                      /* invalid URL */
                                    }
                                    return '';
                                  })()}
                                  alt={guide.name}
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                                <div>
                                  <div className="text-xs font-bold text-gray-900">
                                    {guide.name}
                                  </div>
                                  <div className="text-[10px] text-gray-500 flex items-center gap-1">
                                    <Star className="w-2 h-2 fill-brand-yellow text-brand-yellow" />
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
                          setCheckOut(co);
                        }}
                        idPrefix="form"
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
                    <Checkbox id="consent" className="mt-0.5" />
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
                  <div className="w-64 h-64 mx-auto rounded-full p-2 border-4 border-primary relative bg-white shadow-xl transition-all duration-500">
                    <img
                      src={(() => {
                        const rawImg = selectedGuide ? selectedGuide.image : data.host.image;
                        try {
                          const parsed = new URL(rawImg, window.location.origin);
                          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                            return parsed.href;
                          }
                        } catch {
                          /* invalid URL */
                        }
                        return '';
                      })()}
                      alt={selectedGuide ? selectedGuide.name : data.host.name}
                      className="w-full h-full rounded-full object-cover grayscale"
                    />
                    {/* Decorative elements */}
                    <div className="absolute -top-4 -right-4 w-12 h-12 bg-primary rounded-full flex items-center justify-center text-white font-bold text-xs shadow-lg animate-bounce">
                      100%
                    </div>
                    <div className="absolute top-1/2 -left-12 bg-white p-3 rounded-xl shadow-lg flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-primary"></div>
                      <span className="text-xs font-bold">Verified Chef</span>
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
                    <p className="text-primary font-medium">
                      {selectedGuide ? selectedGuide.role : data.host.type}
                    </p>
                  </div>
                </div>

                {/* Background decorative blob */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-gradient-to-tr from-primary/20 to-secondary/20 rounded-full blur-3xl -z-0"></div>
              </div>
            </div>
          </div>
        </div>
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
          onDateChange={(ci, co) => {
            setCheckIn(ci);
            setCheckOut(co);
          }}
          guests={guestCount}
          onGuestsChange={setGuestCount}
          maxGuests={6}
          bookingTime={bookingTime}
          onTimeChange={setBookingTime}
          onOpenDatePicker={() => {
            const input =
              document.getElementById('sheet-mobile-checkin') ??
              document.getElementById('sheet-panel-checkin');
            input?.focus();
          }}
          guides={availableGuides}
          selectedAgency={selectedAgency}
          selectedGuide={selectedGuide}
          onSelectGuide={(g) => setSelectedGuide(g as Guide)}
          onSelectAgency={handleSelectAgency}
          onConfirm={handleSheetConfirm}
          error={sheetError}
          disabledDates={disabledDates}
          availability={availability}
        />
      )}
      {/* Guide Profile Modal */}
      {showGuideModal && viewingGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in duration-300 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-gray-100 p-4 flex justify-between items-center z-10">
              <h3 className="font-bold text-lg">Chef Profile</h3>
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
                      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                        return parsed.href;
                      }
                    } catch {
                      /* invalid URL */
                    }
                    return '';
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
                        <Star className="w-4 h-4 fill-brand-yellow text-brand-yellow" />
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
                      `I'm ${viewingGuide.name}, a passionate local chef who loves sharing the authentic flavors of Nepali cuisine. I believe cooking is the best way to connect with culture!`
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
                          className="flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-lg text-primary font-bold text-sm tracking-wide"
                        >
                          <Globe className="w-4 h-4 text-primary" />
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
                    Choose {viewingGuide.name} as my chef
                  </button>

                  <button
                    onClick={() => {
                      navigate(`/cooking-classes/chef/${viewingGuide.id}`);
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                    className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
                  >
                    <User className="w-4 h-4" />
                    View Chef Portfolio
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
                <p className="text-sm text-gray-500">Cooking Class</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-gray-700 mb-6">
              <div className="flex justify-between border-b pb-2">
                <span>Date</span>
                <span className="font-medium">{checkIn}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span>Time</span>
                <span className="font-medium">{bookingTime}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span>Guests</span>
                <span className="font-medium">{guestCount}</span>
              </div>
              {selectedGuide && (
                <div className="flex justify-between border-b pb-2">
                  <span>Chef</span>
                  <span className="font-medium">{selectedGuide.name}</span>
                </div>
              )}
              <div className="flex justify-between border-b pb-2 font-bold text-primary">
                <span>Total</span>
                <span className="font-bold">
                  <Price amount={total} />
                </span>
              </div>
            </div>
            <div className="flex gap-3">
              {bookingError && (
                <p className="flex-1 text-sm text-red-600 bg-red-50 rounded-xl p-3 border border-red-100 text-center">
                  {bookingError}
                </p>
              )}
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

      <BookingLoginPrompt isOpen={showLoginPrompt} onClose={() => setShowLoginPrompt(false)} />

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
              Your booking has been confirmed. You can view it in your bookings.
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

      <Footer />
    </div>
  );
};

export default CookingExperiencePage;
