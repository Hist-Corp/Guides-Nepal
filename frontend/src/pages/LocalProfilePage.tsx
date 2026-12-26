import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useGoBack } from '../utils/backNavigation';
import { getApiUrl } from '../config/api';
import { Header } from '../components/common/Header';
import { Footer } from '../components/common/Footer';
import {
  Star,
  MapPin,
  MessageCircle,
  Clock,
  Share,
  Play,
  Package,
  Award,
  X,
  ArrowLeft,
  CalendarDays,
  Users,
  FileText,
  Camera,
  Plus,
  Trash2,
  Save,
  RotateCcw,
} from 'lucide-react';
import { kathmanduRichData } from '../data/kathmanduRichData';
import { pokharaRichData } from '../data/pokharaRichData';
import { lalitpurRichData } from '../data/lalitpurRichData';
import { bhaktapurRichData } from '../data/bhaktapurRichData';
import { bharatpurRichData } from '../data/bharatpurRichData';
import { findGuideBySlug } from '../utils/guideUrl';
import { findGuideById } from '../data/guidesData';
import { useCurrency } from '../contexts/CurrencyContext';
import { formatDate } from '../utils/date';
import { experienceDetailPath, experienceSlugPath } from '../utils/canonicalExperience';
import { ImageLightbox } from '../components/common/ImageLightbox';
import guidesApi, { type GuideProfile, type GuideProfileDocument } from '../services/guidesApi';
import GuideAvailabilityCalendar from '../components/guide/GuideAvailabilityCalendar';
import ProfileCapsules from '../components/guide/ProfileCapsules';
import { joinCapsules, splitCapsules } from '../utils/capsules';
import type { Guide } from '../data/types';
import { useAuthStore } from '../store/authStore';
import {
  readGuideDraft,
  subscribeGuideDraft,
  writeGuideDraft,
} from '../utils/guideProfileDraft';

const PLACEHOLDER_IMAGE = '/images/placeholder.svg';

/** Verified guide icon (seal with check mark). */
const VerifiedGuideIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 -960 960 960"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="m344-60-76-128-144-32 14-148-98-112 98-112-14-148 144-32 76-128 136 58 136-58 76 128 144 32-14 148 98 112-98 112 14 148-144 32-76 128-136-58-136 58Zm94-278 226-226-56-58-170 170-86-84-56 56 142 142Z" />
  </svg>
);

// City catalogs reuse numeric guide ids, so every tour is collected once and
// de-duplicated by slug when a guide's portfolio is assembled.
const allExperiences = [
  ...kathmanduRichData,
  ...pokharaRichData,
  ...lalitpurRichData,
  ...bhaktapurRichData,
  ...bharatpurRichData,
];

const sanitizeImageUrl = (url: unknown): string => {
  if (typeof url !== 'string') return PLACEHOLDER_IMAGE;
  if (/[\s"'<>\\]/.test(url)) return PLACEHOLDER_IMAGE;
  if (url.startsWith('/') && !url.startsWith('//')) return encodeURI(url);
  try {
    const parsed = new URL(url, 'https://invalid.local');
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return PLACEHOLDER_IMAGE;
    if (parsed.hostname === 'invalid.local') return PLACEHOLDER_IMAGE;
    return parsed.protocol + '//' + parsed.host + parsed.pathname + parsed.search;
  } catch {
    return PLACEHOLDER_IMAGE;
  }
};

const formatMonthYear = (value?: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

/** Split a comma-separated input into trimmed, non-empty items. */
const splitCsv = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const errorText = (e: unknown, fallback: string): string => {
  if (axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string') {
    return e.response.data.detail;
  }
  return e instanceof Error ? e.message : fallback;
};

/** One experience card in the "Book one of my offers" list. */
interface OfferCard {
  key: string;
  /** Numeric booking id, used to match the offer with the calendar date. */
  experienceId?: number | null;
  title: string;
  city?: string | null;
  description?: string | null;
  duration?: string | null;
  category?: string | null;
  price: number;
  rating?: number | null;
  reviews?: number | null;
  availableSlots?: number | null;
  heroImage: string;
  /** Shown when the experience image itself fails to load. */
  fallbackImage: string;
  href: string;
}

/** Everything the profile renders, merged from the API and the local catalog. */
interface ProfileView {
  id: number;
  slug?: string | null;
  name: string;
  role: string;
  image: string;
  rating: number;
  reviews: number;
  bio: string;
  languages: string[];
  specialties: string[];
  cities: string[];
  gallery: string[];
  verified: boolean;
  livesIn?: string | null;
  memberSince?: string | null;
  region?: string | null;
  responseTime?: string;
  experiences: OfferCard[];
}

/** Fields the guide can edit directly in the live preview. */
interface ProfileEditor {
  name: string;
  role: string;
  bio: string;
  tripSupport: string;
  specialties: string;
  livesIn: string;
  cities: string;
  languages: string;
  region: string;
  responseTime: string;
  avatarUrl: string;
  gallery: string[];
}

const localGuideForProfile = (staticGuide: Guide | undefined, profile: GuideProfile | null) => {
  // A numeric id can belong to a different person in the local catalog, so only
  // reuse local content when the names agree.
  if (!staticGuide) return undefined;
  if (profile && staticGuide.name.toLowerCase() !== profile.name.toLowerCase()) return undefined;
  return staticGuide;
};

const buildView = (profile: GuideProfile | null, staticGuide: Guide | undefined): ProfileView => {
  const local = localGuideForProfile(staticGuide, profile);
  const galleryFromApi = (profile?.gallery ?? []).filter(
    (url) => typeof url === 'string' && url.trim() !== ''
  );
  const galleryFromLocal = (local?.gallery ?? []).filter(
    (url) => typeof url === 'string' && url.trim() !== ''
  );

  const coverFallback = galleryFromApi[0] ?? galleryFromLocal[0] ?? PLACEHOLDER_IMAGE;

  const apiExperiences = (profile?.experiences ?? []).map<OfferCard>((experience) => {
    const localMatch = allExperiences.find(
      (tour) => tour.title.toLowerCase() === experience.title.toLowerCase()
    );
    return {
      key: `api-${experience.slug}`,
      experienceId: experience.experienceId ?? null,
      title: experience.title,
      city: experience.city,
      duration: experience.duration,
      category: experience.category,
      price: Number(experience.price) || 0,
      rating: experience.rating,
      reviews: experience.reviews,
      availableSlots: experience.availableSlots,
      heroImage: experience.heroImage,
      fallbackImage: localMatch?.heroImage || coverFallback,
      href: experienceSlugPath(experience.slug),
    };
  });

  const localExperiences: OfferCard[] = local
    ? Array.from(
        new Map(
          allExperiences
            .filter((tour) => tour.guides?.some((g) => g.id === local.id))
            .map((tour) => [tour.slug, tour])
        ).values()
      ).map((tour) => ({
        key: `local-${tour.slug}`,
        // Catalogue-only offers use the same raw id as the guide's calendar scope.
        experienceId: Number(tour.id) || null,
        title: tour.title,
        city: tour.city,
        description: tour.description,
        duration: tour.duration,
        category: tour.type,
        price: Number(tour.price) || 0,
        rating: tour.rating,
        reviews: tour.reviews,
        availableSlots: null,
        heroImage: tour.heroImage,
        fallbackImage: coverFallback,
        href: experienceDetailPath((tour.city || 'kathmandu').toLowerCase(), tour.slug),
      }))
    : [];

  // Database experiences are authoritative and come first; local catalog tours
  // fill in the guide's remaining portfolio.
  const experiences = [
    ...apiExperiences,
    ...localExperiences.filter(
      (offer) => !apiExperiences.some((apiOffer) => apiOffer.title === offer.title)
    ),
  ];

  const cities = profile?.cities?.length ? profile.cities : (local?.cities ?? []);
  const languages = profile?.languages?.length ? profile.languages : (local?.languages ?? []);

  return {
    id: profile?.id ?? local?.id ?? 0,
    slug: profile?.slug ?? null,
    name: profile?.name ?? local?.name ?? 'Guide',
    role: profile?.role || local?.role || 'Experience Guide',
    image: sanitizeImageUrl(profile?.image || local?.image),
    rating: Number(profile?.rating ?? local?.rating ?? 0),
    reviews: Number(profile?.reviews ?? local?.reviews ?? 0),
    bio: (profile?.bio || '').trim() || (local?.bio || '').trim(),
    languages,
    specialties: profile?.specialties ?? [],
    cities,
    // A guide whose only photo is their avatar gains nothing from a one-image
    // grid, so the catalog gallery is preferred until the API has a real set.
    gallery: galleryFromApi.length > 1 ? galleryFromApi : galleryFromLocal,
    verified: Boolean(profile?.verified ?? local?.verified),
    livesIn: profile?.livesIn || local?.livesIn,
    memberSince: profile?.memberSince ?? null,
    region: profile?.region ?? null,
    responseTime: profile?.responseTime || local?.responseTime,
    experiences,
  };
};

/**
 * Public profile of one guide, addressed either by slug
 * (``/guidesprofile/sujal``) or by catalog id (``/guides/2``).
 *
 * The page is the single shared template for every guide: it fetches the guide
 * profile payload and shows their identity, languages, cities, rating, joined
 * date, photos and every experience they lead.
 */
const GuideProfilePage: React.FC = () => {
  const { slug, id } = useParams<{ slug?: string; id?: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const { formatPrice } = useCurrency();

  // `?preview=1` opens the guide's own editable, unsaved preview of this page.
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get('preview') === '1';
  const email = useAuthStore((state) => state.user?.email);
  const accessToken = useAuthStore((state) => state.accessToken);
  const [editor, setEditor] = useState<ProfileEditor | null>(null);
  const editorGuideRef = useRef<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certLabel, setCertLabel] = useState('');
  const [certBusy, setCertBusy] = useState(false);
  const [certMsg, setCertMsg] = useState<string | null>(null);
  const offersSectionRef = useRef<HTMLElement | null>(null);
  const dayOffersRequestRef = useRef(0);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [dayOffers, setDayOffers] = useState<Record<number, number | null>>({});
  const [dayOffersLoading, setDayOffersLoading] = useState(false);
  const [dayOffersError, setDayOffersError] = useState('');

  const [profile, setProfile] = useState<GuideProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedRating, setSelectedRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [canReviewGuide, setCanReviewGuide] = useState(false);
  const [reviewEligibilityChecked, setReviewEligibilityChecked] = useState(false);
  const [shareLabel, setShareLabel] = useState('Share');
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [heroSrc, setHeroSrc] = useState<string | null>(null);

  const staticGuide = useMemo(() => {
    if (slug) return findGuideBySlug(slug);
    if (id && Number.isInteger(Number(id))) return findGuideById(Number(id));
    return undefined;
  }, [slug, id]);

  useEffect(() => {
    const guideId = id ? Number(id) : NaN;
    if (!slug && !Number.isFinite(guideId)) {
      setProfile(null);

      setLoading(false);
      return;
    }

    let cancelled = false;

    setLoading(true);

    setIsBioExpanded(false);

    setProfile(null);

    setAvatarSrc(null);

    setHeroSrc(null);

    const request = slug
      ? guidesApi.getGuideProfileBySlug(slug)
      : guidesApi.getGuideProfile(guideId);

    request
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {
        // A guide that exists only in the local catalog still has a profile.
        if (!cancelled) setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, id]);

  useEffect(() => {
    if (!isPreview) {
      setEditor(null);
      editorGuideRef.current = null;
      return;
    }
    if (loading) return;
    if (!profile && !staticGuide) return;
    const key = profile?.slug ?? slug ?? String(profile?.id ?? staticGuide?.id ?? '');
    if (editorGuideRef.current === key) return;
    editorGuideRef.current = key;
    const base = buildView(profile, staticGuide);
    const stored = readGuideDraft(email);
    setEditor({
      name: base.name,
      role: base.role,
      bio: stored.bio ?? base.bio,
      tripSupport: joinCapsules(splitCapsules(stored.tripSupport ?? profile?.trip_support ?? '')),
      specialties: stored.specialties ?? base.specialties.join(', '),
      livesIn: base.livesIn ?? '',
      cities: base.cities.join(', '),
      languages: base.languages.join(', '),
      region: base.region ?? '',
      responseTime: base.responseTime ?? '',
      avatarUrl: stored.avatarUrl || base.image,
      gallery: base.gallery,
    });
  }, [isPreview, loading, profile, staticGuide, email, slug]);

  // Edits made in Account Settings flow into the open preview.
  useEffect(() => {
    if (!isPreview || !email) return;
    return subscribeGuideDraft(email, (draft, source) => {
      if (source !== 'account') return;
      setEditor((current) =>
        current
          ? {
              ...current,
              bio: draft.bio ?? current.bio,
              tripSupport: draft.tripSupport ?? current.tripSupport,
              specialties: draft.specialties ?? current.specialties,
              avatarUrl: draft.avatarUrl || current.avatarUrl,
            }
          : current,
      );
    });
  }, [isPreview, email]);

  const baseView = useMemo(() => buildView(profile, staticGuide), [profile, staticGuide]);

  const view = useMemo<ProfileView>(() => {
    if (!isPreview || !editor) return baseView;
    return {
      ...baseView,
      name: editor.name.trim() || baseView.name,
      role: editor.role.trim() || baseView.role,
      bio: editor.bio,
      image: editor.avatarUrl || baseView.image,
      livesIn: editor.livesIn.trim() || null,
      cities: splitCsv(editor.cities),
      languages: splitCsv(editor.languages),
      specialties: splitCapsules(editor.specialties),
      region: editor.region.trim() || null,
      responseTime: editor.responseTime.trim() || undefined,
      gallery: editor.gallery,
    };
  }, [baseView, isPreview, editor]);

  const offerExperienceIds = useMemo(
    () =>
      Array.from(
        new Set(
          view.experiences
            .map((offer) => offer.experienceId)
            .filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
        ),
      ),
    [view.experiences],
  );

  useEffect(() => {
    if (!isPreview) return;
    setAvatarSrc(null);
    setHeroSrc(null);
  }, [isPreview, editor?.avatarUrl, editor?.gallery]);

  const reviewKey = profile?.userId ?? view?.id ?? null;

  useEffect(() => {
    if (!reviewKey) return;
    fetch(getApiUrl(`/reviews/?guide_id=${reviewKey}`))
      .then((r) => r.json())
      .then((data) => setReviews(Array.isArray(data) ? data : []))
      .catch(() => setReviews([]));
  }, [reviewKey]);

  // The CTA is only for travellers who can actually post: a completed booking
  // with this guide and no review yet. Logged-out visitors still get the button
  // so the modal can ask them to log in.
  useEffect(() => {
    if (!accessToken || !reviewKey) {
      setCanReviewGuide(false);
      setReviewEligibilityChecked(true);
      return;
    }
    let cancelled = false;
    setReviewEligibilityChecked(false);
    fetch(getApiUrl(`/reviews/can-review?guide_id=${reviewKey}`), {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : { can_review: false }))
      .then((data) => {
        if (!cancelled) setCanReviewGuide(Boolean(data?.can_review));
      })
      .catch(() => {
        if (!cancelled) setCanReviewGuide(false);
      })
      .finally(() => {
        if (!cancelled) setReviewEligibilityChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, reviewKey]);

  // The summary is the live review list only; seeded catalog counts are not
  // shown as if they were reviews on this page.
  const reviewCount = reviews.length;
  const hasReviews = reviewCount > 0;
  const reviewAvg = hasReviews
    ? reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount
    : 0;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRating === 0) {
      setReviewError('Please select a rating.');
      return;
    }
    if (!accessToken) {
      setReviewError('Please log in to leave a review.');
      return;
    }
    if (!reviewKey) {
      setReviewError('This guide cannot be reviewed right now.');
      return;
    }
    setReviewSubmitting(true);
    setReviewError(null);
    try {
      const res = await fetch(getApiUrl('/reviews/'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          guide_id: reviewKey,
          rating: selectedRating,
          comment: reviewComment || null,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { detail?: string };
        throw new Error(data.detail || 'Could not save your review.');
      }
      const saved = await res.json();
      setReviews((prev) => [saved, ...prev]);
      setShowReviewModal(false);
      setSelectedRating(0);
      setReviewComment('');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not save your review.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-white">
        <Header />
        <main id="main-content" className="flex-grow bg-gray-50/50">
          <div className="container mx-auto max-w-6xl px-4 py-16">
            <div className="animate-pulse space-y-6">
              <div className="h-96 rounded-2xl bg-gray-200" />
              <div className="h-8 w-1/3 rounded bg-gray-200" />
              <div className="h-4 w-2/3 rounded bg-gray-200" />
              <div className="h-40 rounded-2xl bg-gray-200" />
            </div>
            <p className="mt-8 text-center text-sm text-gray-500">Loading guide profile...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!profile && !staticGuide) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-white">
        <Header />
        <main id="main-content" className="flex-grow bg-gray-50/50">
          <div className="container mx-auto px-4 py-20 max-w-2xl text-center">
            <h1 className="text-2xl font-bold text-gray-900">Guide profile not found</h1>
            <p className="mt-3 text-gray-600">
              This guide is no longer available. Browse our experiences to meet another local.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={goBack}
                className="rounded-full bg-[#213448] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1a2a3a]"
              >
                Go back
              </button>
              <Link
                to="/listings"
                className="rounded-full border border-gray-200 px-6 py-2.5 text-sm font-bold text-gray-700 hover:bg-white"
              >
                Browse experiences
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const safeGuideImage = avatarSrc ?? sanitizeImageUrl(view.image);
  const galleryPhotos = view.gallery
    .map((photo) => sanitizeImageUrl(photo))
    .filter((photo) => photo !== PLACEHOLDER_IMAGE);
  const shownGallery = galleryPhotos.slice(0, 6);
  const galleryPlaceholder = !isPreview && galleryPhotos.length < 2;
  // The add button and the placeholder never show together.
  const galleryCells = shownGallery.length + (isPreview || galleryPlaceholder ? 1 : 0);
  // 6-column grid: pick spans so every row is full for any tile count (1 to 7).
  const gallerySpanClass = (index: number) => {
    if (galleryCells === 3 || galleryCells === 6) return 'sm:col-span-2';
    if ((galleryCells === 5 || galleryCells === 7) && index < 3) return 'sm:col-span-2';
    return 'sm:col-span-3';
  };
  const coverPhoto = heroSrc ?? galleryPhotos[0] ?? safeGuideImage;
  const joined = formatMonthYear(view.memberSince);
  const profileSlug = view.slug ?? slug ?? String(view.id);
  const galleryPath = `/guidesprofile/${profileSlug}/gallery`;
  const livesIn = view.livesIn || view.cities[0];
  const responseTime = view.responseTime || 'within a few hours';
  const ratingStars = Math.round(reviewAvg);
  const hasLongBio = view.bio.length > 360;
  const tripSupport = isPreview ? editor?.tripSupport ?? '' : profile?.trip_support || '';
  const tripSupportItems = splitCapsules(tripSupport);

  const editInputClass =
    'w-full min-w-0 rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-normal normal-case text-gray-900 focus:outline-none focus:ring-1 focus:ring-amber-500';

  const updateEditor = (patch: Partial<ProfileEditor>) => {
    setEditor((current) => (current ? { ...current, ...patch } : current));
  };

  const setBio = (value: string) => {
    updateEditor({ bio: value });
    writeGuideDraft(email, { bio: value }, 'preview');
  };

  const setTripSupport = (value: string) => {
    updateEditor({ tripSupport: value });
    writeGuideDraft(email, { tripSupport: value }, 'preview');
  };

  const setSpecialties = (value: string) => {
    updateEditor({ specialties: value });
    writeGuideDraft(email, { specialties: value }, 'preview');
  };

  const uploadProfileImage = async (file: File): Promise<string | null> => {
    if (!accessToken) {
      setSaveMsg({ type: 'error', text: 'Log in again to edit your profile.' });
      return null;
    }
    if (!file.type.startsWith('image/')) {
      setSaveMsg({ type: 'error', text: 'Choose a JPG, PNG or WebP image.' });
      return null;
    }
    try {
      return await guidesApi.uploadProfileImage(accessToken, file);
    } catch (e) {
      setSaveMsg({ type: 'error', text: errorText(e, 'Unable to upload that image.') });
      return null;
    }
  };

  const onAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveMsg(null);
    setAvatarUploading(true);
    const url = await uploadProfileImage(file);
    if (url) updateEditor({ avatarUrl: url });
    setAvatarUploading(false);
  };

  const onCoverSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveMsg(null);
    setGalleryUploading(true);
    const url = await uploadProfileImage(file);
    if (url) {
      setEditor((current) => {
        if (!current) return current;
        const gallery = [...current.gallery];
        if (gallery.length > 0) gallery[0] = url;
        else gallery.push(url);
        return { ...current, gallery };
      });
    }
    setGalleryUploading(false);
  };

  const onGallerySelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveMsg(null);
    setGalleryUploading(true);
    const url = await uploadProfileImage(file);
    if (url) {
      setEditor((current) =>
        current ? { ...current, gallery: [...current.gallery, url] } : current,
      );
    }
    setGalleryUploading(false);
  };

  const setCoverPhoto = (index: number) => {
    setEditor((current) => {
      if (!current) return current;
      const gallery = [...current.gallery];
      const [picked] = gallery.splice(index, 1);
      if (!picked) return current;
      return { ...current, gallery: [picked, ...gallery] };
    });
  };

  const removeGalleryPhoto = (index: number) => {
    setEditor((current) =>
      current
        ? { ...current, gallery: current.gallery.filter((_, i) => i !== index) }
        : current,
    );
  };

  const saveProfile = async () => {
    if (!accessToken || !editor) {
      setSaveMsg({ type: 'error', text: 'Log in again to save your profile.' });
      return;
    }
    setSavingProfile(true);
    setSaveMsg(null);
    try {
      const res = await guidesApi.updateProfileSettings(accessToken, {
        name: editor.name.trim(),
        role: editor.role.trim(),
        bio: editor.bio,
        trip_support: joinCapsules(splitCapsules(editor.tripSupport)),
        specialties: splitCapsules(editor.specialties),
        lives_in: editor.livesIn.trim(),
        cities: splitCsv(editor.cities),
        languages: splitCsv(editor.languages),
        region: editor.region.trim(),
        response_time: editor.responseTime.trim(),
        gallery: editor.gallery,
        image: editor.avatarUrl,
      });
      const saved = res.profile;
      const savedSupport = joinCapsules(splitCapsules(saved.trip_support ?? ''));
      const savedSpecialties = joinCapsules(saved.specialties ?? []);
      setProfile(saved);
      setEditor({
        name: saved.name,
        role: saved.role,
        bio: saved.bio ?? '',
        tripSupport: savedSupport,
        specialties: savedSpecialties,
        livesIn: saved.livesIn ?? '',
        cities: (saved.cities ?? []).join(', '),
        languages: (saved.languages ?? []).join(', '),
        region: saved.region ?? '',
        responseTime: saved.responseTime ?? '',
        avatarUrl: saved.image ?? '',
        gallery: saved.gallery ?? [],
      });
      if (saved.slug) editorGuideRef.current = saved.slug;
      writeGuideDraft(
        email,
        {
          bio: saved.bio ?? '',
          tripSupport: savedSupport,
          specialties: savedSpecialties,
          avatarUrl: saved.image ?? '',
        },
        'account',
      );
      setSaveMsg({ type: 'ok', text: 'Profile saved. Your public profile is updated.' });
      window.parent.postMessage(
        {
          type: 'guide-profile-saved',
          slug: res.public_slug,
          firstName: res.firstName,
          lastName: res.lastName,
        },
        '*',
      );
    } catch (e) {
      setSaveMsg({ type: 'error', text: errorText(e, 'Unable to save your profile.') });
    } finally {
      setSavingProfile(false);
    }
  };

  const discardEdits = () => {
    const base = buildView(profile, staticGuide);
    const savedSupport = joinCapsules(splitCapsules(profile?.trip_support ?? ''));
    setEditor({
      name: base.name,
      role: base.role,
      bio: base.bio,
      tripSupport: savedSupport,
      specialties: joinCapsules(base.specialties),
      livesIn: base.livesIn ?? '',
      cities: base.cities.join(', '),
      languages: base.languages.join(', '),
      region: base.region ?? '',
      responseTime: base.responseTime ?? '',
      avatarUrl: base.image,
      gallery: base.gallery,
    });
    writeGuideDraft(
      email,
      {
        bio: base.bio,
        tripSupport: savedSupport,
        specialties: joinCapsules(base.specialties),
        avatarUrl: profile?.image ?? '',
      },
      'account',
    );
    setSaveMsg(null);
    setCertMsg(null);
  };

  const addCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !certFile) return;
    setCertBusy(true);
    setCertMsg(null);
    try {
      const form = new FormData();
      form.append('certificate', certFile, certFile.name);
      if (certLabel.trim()) form.append('certificate_label', certLabel.trim());
      const res = await guidesApi.uploadCertificate(accessToken, form);
      const existing = new Set((profile?.profile_documents ?? []).map((doc) => doc.id));
      const added = (res.profile_documents ?? []).filter((doc) => !existing.has(doc.id));
      const urls = added.map((doc) => `/uploads/guide-profiles/${doc.stored_name}`);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              profile_documents: res.profile_documents ?? [],
              trip_support: res.trip_support ?? prev.trip_support,
            }
          : prev,
      );
      if (urls.length) {
        setEditor((current) =>
          current
            ? {
                ...current,
                gallery: [...current.gallery.filter((url) => !urls.includes(url)), ...urls],
              }
            : current,
        );
      }
      setCertFile(null);
      setCertLabel('');
      setCertMsg('Certificate added to your profile.');
    } catch (e) {
      setCertMsg(errorText(e, 'Unable to add that certificate.'));
    } finally {
      setCertBusy(false);
    }
  };

  const removeCertificate = async (doc: GuideProfileDocument) => {
    if (!accessToken) return;
    if (!window.confirm('Remove this certificate from your profile?')) return;
    setCertBusy(true);
    setCertMsg(null);
    try {
      await guidesApi.deleteProfileDocument(accessToken, doc.id);
      const url = `/uploads/guide-profiles/${doc.stored_name}`;
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              profile_documents: (prev.profile_documents ?? []).filter((d) => d.id !== doc.id),
            }
          : prev,
      );
      setEditor((current) =>
        current ? { ...current, gallery: current.gallery.filter((g) => g !== url) } : current,
      );
      setCertMsg('Certificate removed.');
    } catch (e) {
      setCertMsg(errorText(e, 'Unable to remove that certificate.'));
    } finally {
      setCertBusy(false);
    }
  };

  const loadDayOffers = async (date: string) => {
    if (!profile?.id) return;
    const requestId = dayOffersRequestRef.current + 1;
    dayOffersRequestRef.current = requestId;
    setDayOffersLoading(true);
    setDayOffersError('');
    try {
      const res = await guidesApi.getGuideDayAvailability(
        profile.id,
        date,
        offerExperienceIds,
      );
      if (dayOffersRequestRef.current !== requestId) return;
      const map: Record<number, number | null> = {};
      (res.offers ?? []).forEach((offer) => {
        map[offer.experience_id] = offer.price_per_person;
      });
      setDayOffers(map);
    } catch {
      if (dayOffersRequestRef.current === requestId) {
        setDayOffersError('Unable to load offers for this date. Please try again.');
      }
    } finally {
      if (dayOffersRequestRef.current === requestId) setDayOffersLoading(false);
    }
  };

  const handleCalendarDateClick = (date: string) => {
    const next = selectedCalendarDate === date ? null : date;
    dayOffersRequestRef.current += 1;
    setSelectedCalendarDate(next);
    setDayOffers({});
    setDayOffersError('');
    setDayOffersLoading(false);
    if (!next) return;
    window.requestAnimationFrame(() => {
      offersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    void loadDayOffers(next);
  };

  const handleCalendarMonthChange = () => {
    dayOffersRequestRef.current += 1;
    setSelectedCalendarDate(null);
    setDayOffers({});
    setDayOffersError('');
    setDayOffersLoading(false);
  };

  const dateFilterActive = Boolean(
    selectedCalendarDate && !dayOffersLoading && !dayOffersError,
  );
  const listedExperiences = dateFilterActive
    ? view.experiences.filter(
        (offer) =>
          offer.experienceId != null && dayOffers[offer.experienceId] !== undefined,
      )
    : view.experiences;

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${view.name} | Guides Nepal`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareLabel('Link copied');
      window.setTimeout(() => setShareLabel('Share'), 1800);
    } catch {
      // Sharing is best-effort; a dismissed sheet is not an error worth showing.
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans bg-white">
      <Header />

      <main id="main-content" className="flex-grow bg-gray-50/50">
        {isPreview && (
          <div className="border-b border-amber-200 bg-amber-50">
            <div className="container mx-auto max-w-6xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-bold text-amber-900">
                Live preview editor — edit the page, then click Save changes to publish.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  to="/account"
                  className="rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 transition-colors"
                >
                  Edit in account settings
                </Link>
                <button
                  onClick={() => navigate(`/guidesprofile/${profileSlug}`)}
                  className="rounded-full bg-[#213448] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1a2a3a] transition-colors"
                >
                  Exit preview
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="container mx-auto px-4 py-8 max-w-6xl">
          {isPreview && (
            <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Edit your profile
                  </h2>
                  <p className="mt-1 text-xs text-amber-800">
                    Edit the text and images on this page directly. The “Book one of my offers”
                    section stays read-only.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={discardEdits}
                    disabled={savingProfile}
                    className="flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Discard
                  </button>
                  <button
                    type="button"
                    onClick={saveProfile}
                    disabled={savingProfile || avatarUploading || galleryUploading}
                    className="flex items-center gap-1.5 rounded-full bg-[#213448] px-4 py-2 text-xs font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </div>
              {saveMsg && (
                <p
                  className={`mt-3 text-xs font-bold ${
                    saveMsg.type === 'ok' ? 'text-green-700' : 'text-red-700'
                  }`}
                >
                  {saveMsg.text}
                </p>
              )}
            </div>
          )}
          <button
            onClick={goBack}
            className="flex items-center gap-2 font-bold text-gray-600 transition-colors hover:text-[#213448] hover:bg-white/20 px-4 py-2 rounded-full"
          >
            <ArrowLeft className="w-5 h-5" />
            Back
          </button>

          <div className="flex flex-col xl:flex-row gap-8 xl:gap-12">
            {/* Left Sidebar - Sticky Profile Card */}
            <div className="mx-auto w-full max-w-xl xl:mx-0 xl:w-1/3 xl:max-w-none">
              <div className="sticky top-24 space-y-6 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:pr-1">
                <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative mb-2">
                      <div className="w-20 h-20 rounded-full p-1 border-2 border-[#213448]">
                        <img
                          src={safeGuideImage}
                          alt={view.name}
                          className="w-full h-full rounded-full object-cover"
                          onError={() => {
                            const fallback = sanitizeImageUrl(staticGuide?.image);
                            setAvatarSrc(
                              safeGuideImage !== fallback ? fallback : PLACEHOLDER_IMAGE
                            );
                          }}
                        />
                      </div>
                      {isPreview && (
                        <>
                          <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            disabled={avatarUploading}
                            className="absolute bottom-1 left-1 z-10 rounded-full bg-[#213448] p-1.5 text-white shadow-md hover:bg-[#1a2a3a] disabled:opacity-50"
                            title="Change photo"
                            aria-label="Change photo"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                          <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={onAvatarSelected}
                          />
                        </>
                      )}
                      {view.verified && (
                        <div
                          className="absolute bottom-1 right-1 bg-white rounded-full p-1 shadow-md"
                          title="Verified Host"
                        >
                          <VerifiedGuideIcon className="w-4 h-4 text-blue-600" />
                        </div>
                      )}
                    </div>

                    {isPreview ? (
                      <input
                        value={editor?.name ?? ''}
                        onChange={(e) => updateEditor({ name: e.target.value })}
                        aria-label="Name"
                        className="mb-0.5 w-full border-b border-dashed border-amber-400 bg-transparent text-center text-xl font-bold text-gray-900 focus:border-amber-600 focus:outline-none"
                      />
                    ) : (
                      <h1 className="text-lg font-bold text-gray-900 mb-0.5">{view.name}</h1>
                    )}
                    {isPreview ? (
                      <input
                        value={editor?.role ?? ''}
                        onChange={(e) => updateEditor({ role: e.target.value })}
                        aria-label="Role"
                        placeholder="Role"
                        className="mb-1 w-full border-b border-dashed border-amber-400 bg-transparent text-center text-xs font-bold uppercase tracking-wide text-[#213448] focus:border-amber-600 focus:outline-none"
                      />
                    ) : (
                      <p className="text-[#213448] font-bold text-xs uppercase tracking-wide mb-1">
                        {view.role}
                      </p>
                    )}

                    <div className="flex items-center gap-1 mb-3">
                      {hasReviews ? (
                        <>
                          <div className="flex text-[#ffba0a]">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < ratingStars ? 'fill-current' : 'text-gray-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-bold text-gray-900 text-sm">
                            {reviewAvg.toFixed(2)}
                          </span>
                          <span className="text-gray-500 text-xs">
                            ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
                          </span>
                        </>
                      ) : (
                        <span className="text-xs font-bold uppercase tracking-wide text-gray-400">
                          No reviews yet
                        </span>
                      )}
                    </div>

                                        <div className="w-full text-left border-t border-gray-100 pt-4">
                      <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 bg-gray-50/60">
                      {(isPreview || livesIn) && (
                        <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><MapPin className="h-3.5 w-3.5" /></span>
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-gray-400">Lives in</span>
                            {isPreview ? (
                              <input
                                value={editor?.livesIn ?? ''}
                                onChange={(e) => updateEditor({ livesIn: e.target.value })}
                                aria-label="Lives in"
                                placeholder="City"
                                className={editInputClass}
                              />
                            ) : (
                              <span className="text-right text-[13px] font-semibold text-[#213448]">
                                {livesIn}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {(isPreview || view.cities.length > 0) && (
                        <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><MapPin className="h-3.5 w-3.5" /></span>
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-gray-400">Guides in</span>
                            {isPreview ? (
                              <input
                                value={editor?.cities ?? ''}
                                onChange={(e) => updateEditor({ cities: e.target.value })}
                                aria-label="Guides in cities"
                                placeholder="Kathmandu, Pokhara"
                                className={editInputClass}
                              />
                            ) : (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {view.cities.map((city) => (
                                  <span
                                    key={city}
                                    className="rounded-full bg-[#213448]/10 px-2 py-0.5 text-[11px] font-semibold text-[#213448]"
                                  >
                                    {city}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {(isPreview || view.languages.length > 0) && (
                        <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><MessageCircle className="h-3.5 w-3.5" /></span>
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-gray-400">Speaks</span>
                            {isPreview ? (
                              <input
                                value={editor?.languages ?? ''}
                                onChange={(e) => updateEditor({ languages: e.target.value })}
                                aria-label="Speaks languages"
                                placeholder="English, Nepali"
                                className={editInputClass}
                              />
                            ) : (
                              <span className="text-right text-[13px] font-semibold text-[#213448]">
                                {view.languages.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><Clock className="h-3.5 w-3.5" /></span>
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                          <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-gray-400">Response time</span>
                          {isPreview ? (
                            <input
                              value={editor?.responseTime ?? ''}
                              onChange={(e) => updateEditor({ responseTime: e.target.value })}
                              aria-label="Response time"
                              placeholder="within a few hours"
                              className={editInputClass}
                            />
                          ) : (
                            <span className="text-right text-[13px] font-semibold text-[#213448]">
                              {responseTime}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><Package className="h-3.5 w-3.5" /></span>
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Experience</span>
                          <span className="text-right text-[13px] font-semibold text-[#213448]">
                            {view.experiences.length > 0
                              ? `${view.experiences.length} ${
                                  view.experiences.length === 1 ? 'offer' : 'offers'
                                }`
                              : 'Custom tours'}
                          </span>
                        </div>
                      </div>

                      {joined && (
                        <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><CalendarDays className="h-3.5 w-3.5" /></span>
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Guiding since</span>
                            <span className="text-right text-[13px] font-semibold text-[#213448]">
                              {joined}
                            </span>
                          </div>
                        </div>
                      )}

                      {(isPreview || view.region) && (
                        <div className="flex items-center gap-2.5 px-2.5 py-2 text-xs text-gray-600">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#213448] ring-1 ring-gray-100"><MapPin className="h-3.5 w-3.5" /></span>
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                            <span className="shrink-0 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-gray-400">Region</span>
                            {isPreview ? (
                              <input
                                value={editor?.region ?? ''}
                                onChange={(e) => updateEditor({ region: e.target.value })}
                                aria-label="Region"
                                placeholder="Region"
                                className={editInputClass}
                              />
                            ) : (
                              <span className="text-right text-[13px] font-semibold text-[#213448]">
                                {view.region}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      </div>

                      {view.verified && (
                        <div className="mt-2 flex items-center gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/70 px-2.5 py-2">
                          <VerifiedGuideIcon className="h-4 w-4 shrink-0 text-blue-600" />
                          <div>
                            <span className="block text-[11px] font-bold text-blue-700">
                              Verified Host
                            </span>
                            <span className="text-[10px] text-blue-600/80">
                              Identity & contact info verified
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2 w-full">
                      <button
                        onClick={handleShare}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-gray-100 bg-gray-50/60 py-1.5 text-xs font-bold text-[#213448] transition-colors hover:bg-gray-100"
                      >
                        <Share className="w-3.5 h-3.5" /> {shareLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Content - Main Info */}
            <div className="xl:w-2/3 space-y-8">
              {/* Hero and bio */}
              <section className="space-y-6">
                <div
                  className={`relative rounded-3xl overflow-hidden h-[300px] sm:h-[400px] group shadow-sm bg-gray-100 ${
                    isPreview ? '' : 'cursor-zoom-in'
                  }`}
                  onClick={
                    isPreview
                      ? undefined
                      : () =>
                          setLightbox({
                            src: coverPhoto,
                            alt: `${view.name} cover photo`,
                          })
                  }
                >
                  <img
                    src={coverPhoto}
                    alt={view.name}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    onError={() => {
                      const fallback = sanitizeImageUrl(staticGuide?.gallery?.[0]);
                      const next = fallback !== PLACEHOLDER_IMAGE ? fallback : PLACEHOLDER_IMAGE;
                      if (coverPhoto !== next) setHeroSrc(next);
                    }}
                  />
                  <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm p-2 rounded-full shadow-sm">
                    <Award className="w-5 h-5 text-gray-700" />
                  </div>
                  {isPreview && (
                    <>
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        disabled={galleryUploading}
                        className="absolute bottom-4 right-4 z-10 flex items-center gap-1.5 rounded-full bg-[#213448] px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#1a2a3a] disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />{' '}
                        {galleryUploading ? 'Uploading…' : 'Change cover photo'}
                      </button>
                      <input
                        ref={coverInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={onCoverSelected}
                      />
                    </>
                  )}
                </div>

                <div className="rounded-3xl border border-gray-100 bg-white p-6 sm:p-8 shadow-sm">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#213448] mb-4">
                    Hi there! Nice to meet you
                  </h2>

                  <div className="prose prose-lg text-gray-600 max-w-none">
                  {isPreview ? (
                    <textarea
                      value={editor?.bio ?? ''}
                      onChange={(e) => setBio(e.target.value)}
                      rows={6}
                      placeholder="Write your bio..."
                      aria-label="Bio"
                      className="not-prose w-full resize-y rounded-xl border border-amber-300 bg-white px-4 py-3 text-base font-normal text-gray-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  ) : (
                    <p className="whitespace-pre-line">
                      {view.bio
                        ? view.bio
                        : `${view.name} hasn't written a bio yet. Browse their offers below to see what they lead around ${
                            livesIn || 'Nepal'
                          }.`}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2.5 mt-6 not-prose">
                    {view.verified && (
                      <div className="flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-200">
                        <VerifiedGuideIcon className="w-3.5 h-3.5 text-blue-600" /> Verified guide
                      </div>
                    )}
                    {view.languages.length > 0 && (
                      <div className="flex items-center gap-1 text-xs font-bold text-gray-700 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
                        <MessageCircle className="w-3.5 h-3.5 text-[#213448]" />{' '}
                        {view.languages.join(' / ')}
                      </div>
                    )}
                    {view.cities.length > 0 && (
                      <div className="flex items-center gap-1 text-xs font-bold text-gray-700 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
                        <MapPin className="w-3.5 h-3.5 text-[#213448]" /> {view.cities.join(' · ')}
                      </div>
                    )}
                    <div className="flex items-center gap-1 text-xs font-bold text-gray-700 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
                      <Clock className="w-3.5 h-3.5 text-[#213448]" /> Replies {responseTime}
                    </div>
                  </div>

                  {!isPreview && isBioExpanded && view.bio && (
                    <div className="mt-4 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                      <p>
                        Every trip is planned around your pace and interests — tell {view.name} what
                        you would like to see and the day is adjusted around it.
                      </p>
                      {joined && (
                        <p>
                          {view.name} has been guiding travellers with Guides-Nepal since {joined}
                          {view.region ? `, covering ${view.region}` : ''}.
                        </p>
                      )}
                    </div>
                  )}

                  {!isPreview && hasLongBio && (
                    <button
                      onClick={() => setIsBioExpanded(!isBioExpanded)}
                      className="text-[#213448] font-bold text-sm uppercase tracking-wide mt-4 hover:underline"
                    >
                      {isBioExpanded ? 'Read less' : 'Read more'}
                    </button>
                  )}
                  </div>
                </div>
              </section>

              {/* Specialties and Trip Support */}
              {(isPreview || view.specialties.length > 0 || tripSupportItems.length > 0) && (
                <section className="rounded-3xl border border-gray-100 bg-white p-6 sm:p-8 shadow-sm space-y-8">
                  {(isPreview || view.specialties.length > 0) && (
                    <div className="space-y-3">
                      <h2 className="text-xl sm:text-2xl font-bold text-[#213448]">Specialties</h2>
                      {isPreview && (
                        <>
                          <input
                            type="text"
                            value={editor?.specialties ?? ''}
                            onChange={(e) => setSpecialties(e.target.value)}
                            placeholder="e.g. High-Altitude Trekking, Village-to-Village Trekking, Day Hiking"
                            aria-label="Specialties"
                            className="w-full rounded-xl border border-amber-300 bg-white px-4 py-3 text-base text-gray-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          />
                          <p className="text-xs text-amber-800">
                            Separate each specialty with a comma. Each one shows as a capsule.
                          </p>
                        </>
                      )}
                      <ProfileCapsules items={view.specialties} />
                    </div>
                  )}
                  {(isPreview || tripSupportItems.length > 0) && (
                    <div
                      className={`space-y-3 ${
                        isPreview || view.specialties.length > 0
                          ? 'pt-8 border-t border-gray-100'
                          : ''
                      }`}
                    >
                      <h2 className="text-xl sm:text-2xl font-bold text-[#213448]">Trip Support</h2>
                      {isPreview && (
                        <>
                          <input
                            type="text"
                            value={editor?.tripSupport ?? ''}
                            onChange={(e) => setTripSupport(e.target.value)}
                            placeholder="e.g. Airport pickup coordination, On-trip WhatsApp support, TIMS / permit coordination"
                            aria-label="Trip support"
                            className="w-full rounded-xl border border-amber-300 bg-white px-4 py-3 text-base text-gray-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          />
                          <p className="text-xs text-amber-800">
                            Separate each item with a comma. Each one shows as a capsule.
                          </p>
                        </>
                      )}
                      <ProfileCapsules items={tripSupportItems} />
                    </div>
                  )}
                </section>
              )}

              {/* Gallery Section */}
              <section className="space-y-5">
                <h2 className="text-2xl font-bold text-[#213448]">My thoughts in pictures</h2>
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
                  {shownGallery.map((img, i) => (
                    <div
                      key={`${img}-${i}`}
                      className={`${gallerySpanClass(i)} relative aspect-[4/3] rounded-xl overflow-hidden shadow-sm group`}
                    >
                      <img
                        src={img}
                        alt={`${view.name} photo ${i + 1}`}
                        className={`w-full h-full object-cover ${
                          isPreview ? '' : 'cursor-zoom-in hover:opacity-90 transition-opacity'
                        }`}
                        onClick={() =>
                          !isPreview && setLightbox({ src: img, alt: `${view.name} photo ${i + 1}` })
                        }
                        onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMAGE)}
                      />
                      {isPreview && (
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-black/55 p-2">
                          {i === 0 ? (
                            <span className="text-[10px] font-bold uppercase tracking-wide text-white">
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCoverPhoto(i)}
                              className="rounded-full bg-white/90 px-2 py-1 text-[10px] font-bold text-gray-800 hover:bg-white"
                            >
                              Set as cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeGalleryPhoto(i)}
                            className="rounded-full bg-white/90 p-1 text-red-600 hover:bg-white"
                            title="Remove photo"
                            aria-label="Remove photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {isPreview && (
                    <>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        disabled={galleryUploading}
                        className={`${gallerySpanClass(shownGallery.length)} aspect-[4/3] rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 flex flex-col items-center justify-center gap-2 text-amber-900 hover:bg-amber-50 disabled:opacity-50`}
                      >
                        <Plus className="w-6 h-6" />
                        <span className="text-xs font-bold">
                          {galleryUploading ? 'Uploading…' : 'Add photo'}
                        </span>
                      </button>
                      <input
                        ref={galleryInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={onGallerySelected}
                      />
                    </>
                  )}
                  {galleryPlaceholder && (
                    <div className={`${gallerySpanClass(shownGallery.length)} aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center text-gray-400 text-sm`}>
                      More moments coming soon
                    </div>
                  )}
                </div>
                {galleryPhotos.length > 2 && (
                  <button
                    onClick={() => {
                      navigate(galleryPath);
                      window.scrollTo({ top: 0, behavior: 'instant' });
                    }}
                    className="text-[#213448] font-bold text-sm uppercase tracking-wide hover:underline"
                  >
                    View all photos
                  </button>
                )}
              </section>

              {/* Certificates Section */}
              {(isPreview || (profile?.profile_documents && profile.profile_documents.length > 0)) && (
                <section className="space-y-5">
                  <h2 className="text-2xl font-bold text-[#213448]">Certificates & documents</h2>
                  {isPreview && (
                    <form
                      onSubmit={addCertificate}
                      className="space-y-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-4"
                    >
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                        Add certificate or document image
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={certLabel}
                          onChange={(e) => setCertLabel(e.target.value)}
                          placeholder="Label (optional)"
                          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                          className="text-xs"
                          aria-label="Certificate or document file"
                        />
                        <button
                          type="submit"
                          disabled={!certFile || certBusy}
                          className="rounded-full bg-[#213448] px-4 py-2 text-xs font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-50"
                        >
                          {certBusy ? 'Uploading…' : 'Add certificate'}
                        </button>
                      </div>
                      {certMsg && <p className="text-xs font-bold text-amber-900">{certMsg}</p>}
                    </form>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {profile.profile_documents.map((doc) => {
                      const isImage = typeof doc.content_type === 'string' && doc.content_type.startsWith('image/');
                      const src = isImage ? sanitizeImageUrl(`/uploads/guide-profiles/${doc.stored_name}`) : undefined;
                      return (
                        <div key={doc.id} className="relative rounded-xl overflow-hidden bg-white border border-gray-100 shadow-sm group">
                          {isImage ? (
                            <img
                              src={src}
                              alt={doc.label}
                              className="w-full aspect-[4/3] object-cover"
                              onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMAGE)}
                            />
                          ) : (
                            <div className="w-full aspect-[4/3] bg-gray-100 flex items-center justify-center text-gray-400">
                              <svg className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                              </svg>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3">
                            <p className="text-white text-xs font-bold truncate">{doc.label}</p>
                            <p className="text-white/70 text-[10px] mt-0.5">
                              {new Date(doc.uploaded_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="inline-flex items-center gap-1 bg-white/90 text-gray-800 text-[10px] font-bold px-2 py-1 rounded shadow-sm">
                              <FileText className="w-3 h-3" /> {doc.doc_type}
                            </span>
                          </div>
                          {isPreview && (
                            <button
                              type="button"
                              onClick={() => removeCertificate(doc)}
                              disabled={certBusy}
                              className="absolute top-2 left-2 z-10 rounded-full bg-white/95 p-1.5 text-red-600 shadow hover:bg-white disabled:opacity-50"
                              title="Remove certificate"
                              aria-label="Remove certificate"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Guide availability calendar */}
              <GuideAvailabilityCalendar
                guideId={profile?.id ?? null}
                experienceIds={offerExperienceIds}
                isPreview={isPreview}
                selectedDate={selectedCalendarDate}
                onSelectDate={handleCalendarDateClick}
                onMonthChange={handleCalendarMonthChange}
              />

              {/* Offers Section */}
              <section ref={offersSectionRef} id="guide-offers" className="scroll-mt-24">
                <h2 className="text-2xl font-bold text-[#213448] mb-2">Book one of my offers</h2>
                <p className="text-gray-600 mb-6">
                  Check out the personalized tours I can offer you across Nepal. Each experience can
                  be 100% tailored to your wishes!
                </p>

                {selectedCalendarDate && (
                  <div className="mb-6 rounded-2xl border border-[#213448]/15 bg-[#213448]/5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#213448]">
                          Selected date
                        </p>
                        <p className="text-base font-bold text-gray-900">
                          {formatDate(selectedCalendarDate, 'en-GB', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCalendarDateClick(selectedCalendarDate)}
                        className="rounded-full border border-[#213448]/20 bg-white px-3 py-1 text-xs font-bold text-[#213448] hover:bg-[#213448]/10"
                      >
                        Clear date
                      </button>
                    </div>
                    {dayOffersLoading && (
                      <p className="mt-2 text-xs text-gray-500">
                        Loading offers for this date...
                      </p>
                    )}
                    {dayOffersError && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-700">
                        <span>{dayOffersError}</span>
                        <button
                          type="button"
                          onClick={() => void loadDayOffers(selectedCalendarDate)}
                          className="rounded-full border border-red-200 bg-white px-3 py-1 font-bold text-red-700 hover:bg-red-50"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {!dayOffersLoading && !dayOffersError && (
                      <p className="mt-2 text-xs text-gray-600">
                        {listedExperiences.length > 0
                          ? `${listedExperiences.length} ${
                              listedExperiences.length === 1 ? 'offer is' : 'offers are'
                            } available on this date. Prices below are for this date.`
                          : 'No offers are open on this date. Try another date or contact the guide.'}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-6">
                  {selectedCalendarDate && dayOffersLoading ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-300">
                      <p className="text-gray-500">Loading offers for this date...</p>
                    </div>
                  ) : selectedCalendarDate && dayOffersError ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-red-200">
                      <p className="text-gray-500">
                        Choose Retry above to load offers for this date.
                      </p>
                    </div>
                  ) : listedExperiences.length > 0 ? (
                    (showAllOffers ? listedExperiences : listedExperiences.slice(0, 4)).map(
                      (offer) => {
                        const datePrice =
                          selectedCalendarDate && offer.experienceId != null
                            ? dayOffers[offer.experienceId]
                            : undefined;
                        const displayPrice = datePrice ?? offer.price;
                        return (
                          <Link
                            key={offer.key}
                            to={offer.href}
                            onClick={() => window.scrollTo({ top: 0, behavior: 'instant' })}
                            className="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md border border-gray-100 transition-all flex flex-col md:flex-row gap-6 group"
                          >
                            <div className="w-full md:w-48 h-48 md:h-auto rounded-xl overflow-hidden shrink-0 relative bg-gray-100">
                              <img
                                src={sanitizeImageUrl(offer.heroImage)}
                                alt={offer.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                onError={(e) => {
                                  const fallback = sanitizeImageUrl(offer.fallbackImage);
                                  const target = e.currentTarget;
                                  if (target.src !== fallback) target.src = fallback;
                                  else target.src = PLACEHOLDER_IMAGE;
                                }}
                              />
                              <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wide text-gray-800">
                                {offer.city || 'Nepal'}
                              </div>
                            </div>

                            <div className="flex flex-col justify-between py-2 flex-grow">
                              <div>
                                <h3 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-[#213448] transition-colors">
                                  {offer.title}
                                </h3>
                                {offer.description && (
                                  <p className="text-gray-500 line-clamp-2 text-sm mb-4">
                                    {offer.description}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-gray-600 uppercase tracking-wide">
                                  {offer.duration && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-4 h-4" /> {offer.duration}
                                    </span>
                                  )}
                                  {offer.duration && offer.category && (
                                    <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                                  )}
                                  {offer.category && <span>{offer.category}</span>}
                                  {typeof offer.availableSlots === 'number' && (
                                    <span className="flex items-center gap-1 text-gray-500">
                                      <Users className="w-4 h-4" /> {offer.availableSlots} slots left
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-50">
                                <div className="flex items-center gap-1">
                                  <Star className="w-4 h-4 fill-[#ffba0a] text-[#ffba0a]" />
                                  <span className="font-bold text-gray-900">
                                    {(Number(offer.rating) || view.rating).toFixed(1)}
                                  </span>
                                  <span className="text-gray-400 text-sm">
                                    ({offer.reviews ?? view.reviews})
                                  </span>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-gray-400 uppercase mr-2">
                                    {selectedCalendarDate ? 'On this date' : 'From'}
                                  </span>
                                  <span className="text-xl font-bold text-gray-900">
                                    {formatPrice(displayPrice, 'USD')}
                                  </span>
                                  <span className="text-xs text-gray-400"> pp</span>
                                </div>
                              </div>
                            </div>
                          </Link>
                        );
                      },
                    )
                  ) : (
                    <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-300">
                      <p className="text-gray-500">
                        {selectedCalendarDate
                          ? 'No offers are open on this date. Try another date or contact me for a custom tour!'
                          : 'No specific offers listed yet. Ask me for a custom tour!'}
                      </p>
                    </div>
                  )}
                  {listedExperiences.length > 4 && !showAllOffers && (
                    <button
                      onClick={() => setShowAllOffers(true)}
                      className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-xl transition-colors"
                    >
                      Show more ({listedExperiences.length - 4} more)
                    </button>
                  )}
                  {listedExperiences.length > 4 && showAllOffers && (
                    <button
                      onClick={() => setShowAllOffers(false)}
                      className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-xl transition-colors"
                    >
                      Show less
                    </button>
                  )}
                </div>
              </section>

              {/* Review CTA */}
              <section className="bg-secondary/10 rounded-3xl p-8 text-center relative overflow-hidden">
                <div className="relative z-10">
                  <div className="w-16 h-16 rounded-full bg-white mx-auto mb-4 p-1 shadow-sm">
                    <img
                      src={safeGuideImage}
                      className="w-full h-full rounded-full object-cover"
                      alt={view.name}
                      onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMAGE)}
                    />
                  </div>
                  <h3 className="text-xl font-bold text-[#213448] mb-2">Did you meet me?</h3>
                  <p className="text-gray-600 mb-6 max-w-md mx-auto">
                    Share your experience with the community! Your review helps others find the best
                    local guides.
                  </p>
                  {!accessToken || canReviewGuide ? (
                    <button
                      onClick={() => setShowReviewModal(true)}
                      className="bg-[#213448] text-white font-bold py-3 px-8 rounded-full shadow-lg hover:shadow-xl hover:bg-[#1a2a3a] transition-all"
                    >
                      Leave a review
                    </button>
                  ) : (
                    reviewEligibilityChecked && (
                      <p className="text-sm text-gray-600 max-w-md mx-auto">
                        Only travellers who completed a trip with {view.name} can leave a
                        review, one per trip.
                      </p>
                    )
                  )}
                </div>
                <div className="absolute -top-12 -left-12 w-32 h-32 bg-[#213448]/10 rounded-full blur-2xl"></div>
                <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-[#213448]/10 rounded-full blur-2xl"></div>
              </section>

              {/* Rating summary */}
              <section className="space-y-5">
                <h2 className="text-2xl font-bold text-[#213448]">Reviews</h2>
                <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                    <div className="text-center sm:text-left">
                      {hasReviews ? (
                        <>
                          <p className="text-4xl font-bold text-gray-900">
                            {reviewAvg.toFixed(2)}
                          </p>
                          <div className="flex justify-center sm:justify-start text-[#ffba0a] mt-1">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={`w-4 h-4 ${i < ratingStars ? 'fill-current' : 'text-gray-200'}`}
                              />
                            ))}
                          </div>
                          <p className="text-gray-500 text-sm mt-1">
                            {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-bold text-gray-500">No reviews yet</p>
                      )}
                    </div>
                    <p className="text-gray-500 text-sm sm:border-l sm:border-gray-100 sm:pl-6">
                      Written reviews appear here once travellers finish a trip with {view.name}.
                      Booked guests can add theirs with the button above.
                    </p>
                  </div>

                  {hasReviews && (
                    <div className="space-y-4 border-t border-gray-100 pt-6">
                      {reviews.map((r) => (
                        <div key={r.id} className="border-b border-gray-50 pb-4 last:border-b-0">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="flex text-[#ffba0a]">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${i < (r.rating || 0) ? 'fill-current' : 'text-gray-200'}`}
                                />
                              ))}
                            </div>
                            <span className="text-sm font-bold text-gray-900">
                              {r.user_name || 'Traveller'}
                            </span>
                          </div>
                          {r.comment && <p className="text-gray-600 text-sm">{r.comment}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* This is Guides Nepal Section */}
              <section className="space-y-5">
                <h2 className="text-2xl font-bold text-[#213448]">This is Guides Nepal</h2>
                <div className="rounded-2xl overflow-hidden relative aspect-video group cursor-pointer">
                  <img
                    src="https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1740&q=80"
                    alt="This is Guides Nepal"
                    className="w-full h-full object-cover brightness-75 group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-white/30 backdrop-blur-sm flex items-center justify-center group-hover:bg-white/50 transition-colors">
                      <Play className="w-8 h-8 fill-white text-white ml-1" />
                    </div>
                  </div>
                </div>
              </section>

              {/* App Download Banner */}
              <section className="bg-[#570D46] rounded-2xl p-8 md:p-12 text-white relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="relative z-10 max-w-md">
                  <h2 className="text-2xl md:text-3xl font-bold mb-4">
                    Connect with locals wherever and whenever!
                  </h2>
                  <p className="text-white/80 mb-8">
                    Get the app to become part of the fastest growing travel community. Join now &
                    pull up a chair at the table with our hosts, friends and chefs!
                  </p>
                  <div className="flex gap-4">
                    <button className="bg-black/30 hover:bg-black/50 p-2 rounded-lg border border-white/20 flex items-center gap-2 pr-4 transition-colors">
                      <div className="w-6 h-6 bg-white rounded-full"></div>
                      <div className="text-left">
                        <div className="text-[10px] uppercase">Download on the</div>
                        <div className="text-sm font-bold leading-none">App Store</div>
                      </div>
                    </button>
                    <button className="bg-black/30 hover:bg-black/50 p-2 rounded-lg border border-white/20 flex items-center gap-2 pr-4 transition-colors">
                      <div className="w-6 h-6 bg-white rounded-full"></div>
                      <div className="text-left">
                        <div className="text-[10px] uppercase">Get it on</div>
                        <div className="text-sm font-bold leading-none">Google Play</div>
                      </div>
                    </button>
                  </div>
                </div>
                <div className="relative z-10 w-64 md:w-80 shrink-0">
                  <img
                    src="https://images.unsplash.com/photo-1607252650355-f7fd0460ccdb?auto=format&fit=crop&w=800&q=80"
                    alt="App Preview"
                    className="w-full rounded-2xl shadow-2xl border-4 border-white/10 rotate-6 hover:rotate-0 transition-transform duration-500"
                  />
                </div>
                <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-br from-[#213448]/20 to-transparent pointer-events-none"></div>
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Review Modal */}
      {showReviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowReviewModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg shadow-2xl animate-in fade-in zoom-in duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-6 border-b border-gray-100">
              <h3 className="text-xl font-bold text-gray-900">Leave a Review</h3>
              <button
                onClick={() => setShowReviewModal(false)}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-4 mb-6">
                <img
                  src={safeGuideImage}
                  alt={view.name}
                  className="w-16 h-16 rounded-full object-cover"
                  onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMAGE)}
                />
                <div>
                  <p className="text-sm text-gray-500">Reviewing</p>
                  <h4 className="font-bold text-gray-900 text-lg">{view.name}</h4>
                </div>
              </div>

              <form className="space-y-4" onSubmit={handleReviewSubmit}>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Rating</label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setSelectedRating(star)}
                        className="focus:outline-none transition-transform hover:scale-110"
                      >
                        <Star
                          className={`w-8 h-8 transition-colors ${
                            star <= selectedRating
                              ? 'text-[#ffba0a] fill-[#ffba0a]'
                              : 'text-gray-300 hover:text-[#ffba0a] hover:fill-[#ffba0a]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    Your experience
                  </label>
                  <textarea
                    className="w-full border border-gray-300 rounded-xl p-3 focus:ring-1 focus:ring-[#213448] focus:border-transparent outline-none min-h-[120px]"
                    placeholder="Tell us about your tour..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    required
                  ></textarea>
                </div>

                {reviewError && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                    {reviewError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="w-full bg-[#213448] hover:bg-[#1a2a3a] disabled:opacity-60 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-primary/20"
                >
                  {reviewSubmitting ? 'Submitting…' : 'Submit Review'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {lightbox && (
        <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />
      )}

      <Footer />
    </div>
  );
};

export default GuideProfilePage;
