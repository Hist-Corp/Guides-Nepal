import React, { useState } from 'react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { Button } from '../../components/common/Button';
import {
  Star,
  Users,
  Heart,
  ShieldCheck,
  Check,
  Clock,
  ChevronRight,
  Play,
  ArrowLeft,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useGoBack } from '../../utils/backNavigation';
import { guideProfilePath } from '../../utils/guideUrl';
import { lalitpurRichData } from '../../data/lalitpurRichData';
import { allGuides } from '../../data/guidesData';
import { Price } from '../../components/common/Price';
import { experienceDetailPath } from '../../utils/canonicalExperience';

export const LalitpurPage: React.FC = () => {
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [showAllLocals, setShowAllLocals] = useState(false);

  // Filter guides who work in Lalitpur
  const lalitpurGuides = allGuides.filter((g) => g.cities?.includes('Lalitpur'));
  const displayedLocals = showAllLocals ? lalitpurGuides : lalitpurGuides.slice(0, 5);
  const displayedTours = lalitpurRichData.slice(0, 6);

  return (
    <div className="min-h-screen flex flex-col font-sans bg-white">
      <Header />

      {/* Hero Section */}
      <div data-page-hero="true" className="relative pt-4 pb-16 overflow-hidden bg-[#DCE5ED]">
        <div className="container mx-auto px-4 relative z-10">
          <button
            onClick={goBack}
            className="flex items-center gap-2 font-bold text-gray-600 transition-colors hover:text-[#213448] hover:bg-white/20 px-4 py-2 rounded-full"
          >
            <ArrowLeft className="w-5 h-5" />
            Back
          </button>
          <div className="flex flex-col md:flex-row items-center gap-12">
            {/* Left Content */}
            <div className="w-full md:w-1/2 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-gray-200 rounded-full text-sm font-medium text-gray-600 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-brand-yellow animate-pulse"></span>
                100% private & flexible
              </div>

              <h1 className="text-3xl md:text-5xl font-bold text-gray-900 leading-tight">
                Explore historic <span className="text-[#213448]">Lalitpur</span>{' '}
                <br className="hidden md:block" />
                with our locals
              </h1>

              <p className="text-xl text-gray-600 max-w-lg leading-relaxed">
                Known as the City of Fine Arts. Discover hidden courtyards, ancient temples, and
                living heritage with a local expert.
              </p>

              <div className="flex flex-wrap gap-4 pt-2">
                <button
                  onClick={() =>
                    document
                      .getElementById('locals-section')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="px-8 py-3.5 bg-brand-yellow hover:bg-[#ffba0a] text-slate-900 font-bold rounded-full transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                >
                  Find your local
                </button>
              </div>
            </div>

            {/* Right Content - Image Collage */}
            <div className="w-full md:w-1/2 relative">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-4 translate-y-8">
                  <div className="aspect-[3/4] rounded-2xl overflow-hidden shadow-lg">
                    <img
                      src="https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=400&q=80"
                      alt="Patan Art"
                      className="w-full h-full object-cover hover:scale-110 transition-transform duration-700"
                    />
                  </div>
                  <div className="aspect-square rounded-2xl overflow-hidden shadow-lg bg-[#E0F2FE] p-4 flex items-center justify-center text-center">
                    <div>
                      <div className="text-3xl font-bold text-[#213448] mb-1">15+</div>
                      <div className="text-gray-600 font-medium">Artisan Guides</div>
                    </div>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="aspect-square rounded-2xl overflow-hidden shadow-lg">
                    <img
                      src="https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=400&q=80"
                      alt="Golden Temple"
                      className="w-full h-full object-cover hover:scale-110 transition-transform duration-700"
                    />
                  </div>
                  <div className="aspect-[3/4] rounded-2xl overflow-hidden shadow-lg rounded-bl-[4rem]">
                    <img
                      src="https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=400&q=80"
                      alt="Local Artisan"
                      className="w-full h-full object-cover hover:scale-110 transition-transform duration-700"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tagline Section */}
      <div className="bg-white py-16 text-center border-b border-gray-100">
        <h2 className="text-3xl md:text-4xl font-bold text-[#213448] leading-tight font-sans tracking-tight">
          Real People. Real Stories.
          <br />
          Really Good Travel.
        </h2>
      </div>

      <main id="main-content" className="container mx-auto px-4 py-16 max-w-7xl">
        {/* Value Props */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-20 text-center">
          <div className="flex flex-col items-center group">
            <div className="w-20 h-20 rounded-full bg-[#DCE5ED] flex items-center justify-center text-[#213448] mb-6 group-hover:scale-110 transition-transform duration-300">
              <Users className="w-10 h-10" />
            </div>
            <h3 className="font-bold text-xl mb-3 text-gray-900">Real People. Real Stories.</h3>
            <p className="text-gray-500 max-w-xs">Really Good Travel.</p>
          </div>
          <div className="flex flex-col items-center group">
            <div className="w-20 h-20 rounded-full bg-[#DCE5ED] flex items-center justify-center text-[#213448] mb-6 group-hover:scale-110 transition-transform duration-300">
              <ShieldCheck className="w-10 h-10" />
            </div>
            <h3 className="font-bold text-xl mb-3 text-gray-900">
              Feel like a local, not a tourist
            </h3>
            <p className="text-gray-500 max-w-xs">
              Always private. It's just you and your local agency. No strangers, no groups.
            </p>
          </div>
          <div className="flex flex-col items-center group">
            <div className="w-20 h-20 rounded-full bg-[#DCE5ED] flex items-center justify-center text-[#213448] mb-6 group-hover:scale-110 transition-transform duration-300">
              <Check className="w-10 h-10" />
            </div>
            <h3 className="font-bold text-xl mb-3 text-gray-900">More you, less checklist</h3>
            <p className="text-gray-500 max-w-xs">
              Let your local agency tailor the experience completely to your wishes.
            </p>
          </div>
        </div>

        {/* Featured Section */}
        <div className="mb-24">
          <div className="flex items-end justify-between mb-8">
            <div>
              <h3 className="text-[#213448] font-bold uppercase tracking-wider text-sm mb-2">
                Don't miss out
              </h3>
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
                Top Rated in Lalitpur
              </h2>
            </div>
            <button
              onClick={() => navigate('/city/lalitpur/experiences')}
              className="hidden md:flex items-center text-[#213448] font-bold hover:underline"
            >
              View all experiences <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex flex-row gap-4 overflow-x-auto pb-4 scroll-snap-x scroll-snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {displayedTours.slice(0, 2).map((tour) => (
              <div
                key={tour.id}
                className="flex-none w-[400px] shrink-0 scroll-snap-start group relative rounded-3xl overflow-hidden cursor-pointer shadow-lg hover:shadow-2xl transition-all duration-300"
                onClick={() => {
                  navigate(experienceDetailPath('lalitpur', tour.slug));
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent z-10"></div>
                <img
                  src={tour.heroImage}
                  alt={tour.title}
                  className="w-full h-[400px] object-cover group-hover:scale-105 transition-transform duration-500"
                />

                <div className="absolute inset-0 z-20 flex items-end text-white drop-shadow-md">
                  {/* Dark glassmorphism text panel — full card width */}
                  <div className="w-full p-8 pb-10 bg-black/40 backdrop-blur-[32px] border border-white/20 rounded-xl shadow-2xl">
                    <h3 className="text-2xl font-bold mb-2 leading-tight">{tour.title}</h3>
                    <div className="flex items-center gap-4 text-sm font-medium mb-6">
                      <span className="text-white">{tour.type}</span>
                      <span className="text-white/60">•</span>
                      <span className="text-white">{tour.duration}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <img
                          src={tour.host.image}
                          className="w-10 h-10 rounded-full border-2 border-white object-cover shadow-sm"
                        />
                        <div className="w-10 h-10 rounded-full border-2 border-white bg-black/50 backdrop-blur-md flex items-center justify-center text-xs font-bold text-white shadow-sm">
                          By
                        </div>
                      </div>
                      <span className="text-sm font-bold text-white drop-shadow-sm">
                        By {tour.host.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
                      <div className="text-xs text-white/60 uppercase tracking-wider drop-shadow-sm">
                        From
                      </div>
                      <div className="text-xl font-bold text-white drop-shadow-md">
                        <Price amount={tour.price} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reviews Section (Pink Background) */}
        <div className="full-width bg-[#DCE5ED] -mx-4 md:-mx-[max(1rem,calc((100vw-80rem)/2))] px-4 md:px-[max(1rem,calc((100vw-80rem)/2))] py-20 mb-24">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Travelers love our locals</h2>
            <p className="text-gray-600">Reviews from guests about our tours and locals</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto">
            {[
              {
                name: 'Emma',
                review:
                  'The history walk through Patan Durbar Square was eye-opening. Our guide knew so many hidden details.',
                host: 'Sina',
                date: 'Lalitpur, January 21, 2026',
              },
              {
                name: 'Michael',
                review:
                  'Visiting the Golden Temple with a local was a spiritual experience. Highly recommend!',
                host: 'Raj',
                date: 'Lalitpur, January 19, 2026',
              },
              {
                name: 'Sophia',
                review:
                  'The art workshop was the highlight of our trip. We made our own small souvenirs!',
                host: 'Priya',
                date: 'Lalitpur, January 15, 2026',
              },
            ].map((review, i) => (
              <div key={i} className="bg-white p-8 rounded-3xl shadow-sm relative">
                <div className="flex gap-1 mb-6">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="w-5 h-5 fill-brand-yellow text-brand-yellow" />
                  ))}
                </div>
                <p className="text-gray-800 font-medium italic mb-8 leading-relaxed">
                  "{review.review}"
                </p>
                <div className="flex items-center gap-4 mt-auto">
                  <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-500">
                    {review.name[0]}
                  </div>
                  <div>
                    <div className="font-bold text-gray-900">{review.name}</div>
                    <div className="text-xs text-[#213448] font-bold uppercase">
                      About local {review.host}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Locals Grid */}
        <div className="mb-24" id="locals-section">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Meet our <span className="text-[#213448]">Lalitpur locals</span>
            </h2>
            <p className="text-gray-600 max-w-2xl mx-auto">
              Artisans, historians, and foodies ready to share their heritage.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
            {displayedLocals.map((local, i) => (
              <div
                key={i}
                className="flex flex-col items-center group cursor-pointer"
                onClick={() => {
                  navigate(guideProfilePath(local));
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
              >
                <div className="relative w-32 h-32 mb-4">
                  <img
                    src={local.image}
                    alt={local.name}
                    className="w-full h-full rounded-full object-cover border-4 border-white shadow-md group-hover:border-brand-yellow transition-all duration-300"
                  />
                  <div className="absolute bottom-0 right-0 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-sm text-xs font-bold border border-gray-100">
                    🇳🇵
                  </div>
                </div>
                <h3 className="font-bold text-lg text-gray-900 mb-1 group-hover:text-[#213448] transition-colors">
                  {local.name}
                </h3>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-2 text-center line-clamp-1 px-2">
                  {local.role}
                </p>
                <div className="flex items-center gap-1 text-xs font-bold text-gray-600">
                  <Star className="w-3 h-3 fill-brand-yellow text-brand-yellow" />
                  <span>{local.rating}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Button
              onClick={() => setShowAllLocals(!showAllLocals)}
              className="bg-transparent border border-[#213448] text-[#213448] hover:bg-brand-yellow hover:border-brand-yellow hover:text-slate-900 rounded-full px-8 py-3 font-bold transition-all"
            >
              {showAllLocals ? 'See less' : 'Show more locals'}
            </Button>
          </div>
        </div>

        {/* Things to do Grid */}
        <div className="full-width bg-[#E0F2FE] -mx-4 md:-mx-[max(1rem,calc((100vw-80rem)/2))] px-4 md:px-[max(1rem,calc((100vw-80rem)/2))] py-20 mb-24">
          <div className="text-center mb-12">
            <span className="text-[#213448] font-bold uppercase tracking-wider text-sm block mb-2">
              Experiences
            </span>
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
              Things to do in Lalitpur
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-7xl mx-auto">
            {displayedTours.map((tour) => (
              <div
                key={tour.id}
                className="flex flex-col border border-gray-200 rounded-2xl overflow-hidden hover:shadow-xl transition-all duration-300 bg-white group cursor-pointer"
                onClick={() => {
                  navigate(experienceDetailPath('lalitpur', tour.slug));
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
              >
                <div className="relative h-48 aspect-[4/3] overflow-hidden">
                  <img
                    src={tour.heroImage}
                    alt={tour.title}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wide text-gray-800">
                    {tour.type}
                  </div>
                </div>

                <div className="flex-1 p-5 flex flex-col">
                  <h3 className="text-lg font-bold text-gray-900 mb-2 leading-snug line-clamp-2 group-hover:text-[#213448] transition-colors">
                    {tour.title}
                  </h3>

                  <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
                    <Clock className="w-3 h-3" />
                    <span>{tour.duration}</span>
                  </div>

                  <div className="mt-auto pt-4 border-t border-gray-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <img
                        src={tour.host.image}
                        className="w-8 h-8 rounded-full border-2 border-white object-cover"
                      />
                      <span className="text-xs text-gray-500">{tour.host.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-gray-400 uppercase">From</div>
                      <div className="text-lg font-bold text-gray-900">
                        <Price amount={tour.price} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Button
              onClick={() => navigate('/city/lalitpur/experiences')}
              className="bg-transparent border border-[#213448] text-[#213448] hover:bg-brand-yellow hover:border-brand-yellow hover:text-slate-900 rounded-full px-8 py-3 font-bold transition-all"
            >
              Explore more
            </Button>
          </div>
        </div>

        {/* Categories */}
        <div className="mb-24">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-[#213448] mb-2">Find experiences by category</h2>
          </div>

          <div className="flex flex-wrap justify-center gap-3 max-w-4xl mx-auto">
            {[
              'Art Tours',
              'Metal Craft',
              'Thangka Painting',
              'Heritage Walks',
              'Museums',
              'Golden Temple',
              'Newari Cuisine',
              'Wood Carving',
              'Pottery Classes',
              'Photography',
            ].map((cat, i) => (
              <div
                key={i}
                className="px-5 py-2.5 rounded-full border border-gray-200 hover:border-[#213448] hover:bg-[#213448] hover:text-white cursor-pointer transition-all bg-white text-gray-600 font-medium text-sm"
              >
                {cat}
              </div>
            ))}
          </div>
        </div>

        {/* SEO / Articles Section */}
        <div className="mb-24">
          <div className="relative h-[400px] rounded-3xl overflow-hidden mb-16 group cursor-pointer">
            <img
              src="https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=400&q=80"
              className="w-full h-full object-cover brightness-[0.6] group-hover:scale-105 transition-transform duration-700"
              alt="Lalitpur heritage"
            />
            <div className="absolute inset-0 flex flex-col justify-center p-8 md:p-16">
              <div className="bg-[#213448] w-16 h-1 mb-6"></div>
              <h2 className="text-4xl md:text-6xl font-bold text-white mb-4 max-w-2xl leading-tight">
                Top 10 things to do in <br /> Lalitpur
              </h2>
              <div className="flex items-center gap-3 text-white font-bold">
                <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center">
                  <Play className="w-5 h-5 fill-white" />
                </div>
                <span>Watch video</span>
              </div>
            </div>
            <div className="absolute bottom-8 right-8 text-white font-bold text-xl tracking-widest">
              Guides Nepal
            </div>
          </div>

          <div className="space-y-24">
            {/* Article 1: Art */}
            <div className="flex flex-col md:flex-row gap-12 items-center">
              <div className="md:w-1/2">
                <img
                  src="https://images.unsplash.com/photo-1563492065599-3520f775eeed?auto=format&fit=crop&w=400&q=80"
                  className="rounded-3xl shadow-xl w-full aspect-[4/3] object-cover"
                />
              </div>
              <div className="md:w-1/2">
                <h3 className="text-2xl font-bold text-gray-900 mb-4">Discover the City of Arts</h3>
                <p className="text-gray-600 leading-relaxed mb-6">
                  Lalitpur, also known as Patan, is the center of traditional Nepalese art and
                  architecture. Visit the workshops of master craftsmen who have been preserving
                  ancient techniques of wood carving, metal casting, and stone sculpting for
                  generations.
                </p>
                <p className="text-gray-600 leading-relaxed">
                  You can even try your hand at some of these crafts in a private workshop with a
                  local artisan.
                </p>
              </div>
            </div>

            {/* Article 2: Food */}
            <div className="flex flex-col md:flex-row-reverse gap-12 items-center">
              <div className="md:w-1/2">
                <img
                  src="https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=400&q=80"
                  className="rounded-3xl shadow-xl w-full"
                />
              </div>
              <div className="md:w-1/2">
                <h3 className="text-2xl font-bold text-gray-900 mb-4">
                  Savor Authentic Newari Cuisine
                </h3>
                <p className="text-gray-600 leading-relaxed mb-6">
                  Lalitpur is famous for its rich culinary heritage. Dive into a traditional Newari
                  feast with dishes like Bara, Chatamari, and Yomari. Our food tours take you to the
                  best local eateries hidden in the narrow alleyways.
                </p>
                <div className="bg-[#DCE5ED] p-6 rounded-2xl border-l-4 border-[#213448]">
                  <h4 className="font-bold text-[#213448] mb-2">Must Try</h4>
                  <p className="text-sm text-gray-700">
                    Yomari (sweet dumplings) - a Patan specialty.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Why Guides Nepal Icons Grid (Bottom) */}
        <div className="mb-24 pt-16 border-t border-gray-100">
          <div className="text-center mb-12">
            <h2 className="text-2xl font-bold text-[#213448]">
              Why do Guides Nepal love what they do?
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
            {[
              {
                title: 'A fair income',
                desc: 'Our agencies set their own price.',
                icon: <ShieldCheck className="w-8 h-8" />,
              },
              {
                title: 'Passion for culture',
                desc: 'Sharing their heritage with you.',
                icon: <Heart className="w-8 h-8" />,
              },
              {
                title: 'Eco-friendly',
                desc: 'Low impact, high connection.',
                icon: <Users className="w-8 h-8" />,
              },
              {
                title: 'Unique skills',
                desc: 'From chefs to historians.',
                icon: <Star className="w-8 h-8" />,
              },
              {
                title: 'Flexible schedule',
                desc: 'Tours that fit your time.',
                icon: <Clock className="w-8 h-8" />,
              },
              {
                title: 'Global community',
                desc: 'Connecting the world.',
                icon: <Users className="w-8 h-8" />,
              },
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-[#DCE5ED] flex items-center justify-center text-[#213448] mb-4">
                  {item.icon}
                </div>
                <h3 className="font-bold text-lg text-gray-900 mb-2">{item.title}</h3>
                <p className="text-gray-500 text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Best things to do in Lalitpur SEO Text */}
        <div className="mb-24 text-center max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-[#213448] mb-6">Best things to do in Lalitpur</h2>
          <div className="space-y-6 text-gray-600 leading-relaxed text-sm md:text-base">
            <p>
              Lalitpur is a living museum. Walking through its streets feels like stepping back in
              time. The city is renowned for its intricate architecture, vibrant festivals, and
              skilled artisans.
            </p>
            <p>
              The <strong className="text-gray-900">Patan Durbar Square</strong> is a UNESCO World
              Heritage site that you simply cannot miss. The{' '}
              <strong className="text-gray-900">Patan Museum</strong> is often cited as one of the
              best museums in South Asia.
            </p>
            <p>
              Don't forget to visit the{' '}
              <strong className="text-gray-900">Golden Temple (Hiranya Varna Mahavihar)</strong>, a
              masterpiece of Buddhist architecture. And for a panoramic view of the Kathmandu
              Valley, head to the surrounding hills.
            </p>
          </div>
        </div>

        {/* Related Keywords Cloud */}
        <div className="mb-12">
          <div className="text-center mb-8">
            <h3 className="text-[#213448] font-bold text-sm uppercase tracking-wider">
              Related keywords
            </h3>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {[
              'Patan Durbar Square',
              'Lalitpur art tours',
              'Thangka painting class',
              'Newari food Patan',
              'Golden Temple Patan',
              'Patan Museum',
              'Krishna Mandir',
              'Kumari of Patan',
              'Wood carving workshop',
              'Metal craft Nepal',
              'Heritage walk Lalitpur',
              'Buddhism in Patan',
              'Rato Machindranath festival',
              'Mangal Bazaar shopping',
              'Traditional pottery',
            ].map((tag, i) => (
              <a
                key={i}
                href="#"
                className="px-3 py-1.5 bg-[#DCE5ED] text-[#213448] text-xs font-bold rounded hover:bg-[#213448] hover:text-white transition-colors"
              >
                {tag}
              </a>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LalitpurPage;
