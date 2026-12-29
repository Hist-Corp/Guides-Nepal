import { kathmanduRichData } from '../data/kathmanduRichData';
import { pokharaRichData } from '../data/pokharaRichData';
import { lalitpurRichData } from '../data/lalitpurRichData';
import { bhaktapurRichData } from '../data/bhaktapurRichData';
import { bharatpurRichData } from '../data/bharatpurRichData';
import { trekRouteContent } from '../data/trekRoutesData';
import { seoExperiences } from '../data/seoExperiences';
import { findGuideBySlug, guideSlug } from '../utils/guideUrl';
import { findGuideById } from '../data/guidesData';
import { staticBlogPosts } from '../pages/BlogPage';
import { faqCategories } from '../pages/FaqPage';
import { blogFullContent, getBlogFaqs } from '../data/blogContent';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_TITLE,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
} from './site';

export interface SeoMeta {
  title: string;
  description: string;
  canonicalPath?: string;
  robots: string;
  ogType: string;
  image: string;
  imageAlt?: string;
  jsonLd: Record<string, unknown>[];
}

interface StaticMeta {
  title: string;
  description: string;
  type?: string;
}

const NOINDEX = 'noindex, nofollow';
const NOINDEX_FOLLOW = 'noindex, follow';
const INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

const truncate = (text: string, max = 158): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/[\s,.;:-]+\S*$/, '')}…`;
};

const titleCaseSlug = (slug: string): string =>
  slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const STATIC_PAGES: Record<string, StaticMeta> = {
  '/': {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  '/explore': {
    title: 'Explore Nepal Tours, Treks & Local Experiences | Guides Nepal',
    description:
      'Browse guided tours, treks, food walks, culture trips and outdoor experiences across Nepal. Compare local experiences and book with local guides.',
  },
  '/destinations': {
    title: 'Destinations in Nepal: Cities & Regions to Visit | Guides Nepal',
    description:
      'Discover where to go in Nepal. Explore Kathmandu, Pokhara, Lalitpur, Bhaktapur and Bharatpur with local guides and authentic experiences.',
  },
  '/most-popular': {
    title: 'Most Popular Experiences in Nepal | Guides Nepal',
    description:
      'See the most popular guided experiences in Nepal, from Kathmandu heritage walks to Pokhara hikes and Chitwan safaris.',
  },
  '/most-delicious': {
    title: 'Nepal Food Tours & Local Tastings | Guides Nepal',
    description:
      'Taste Nepal with local food guides: street food walks, Newari feasts, cooking classes and market tastings in Kathmandu, Pokhara and beyond.',
  },
  '/real-good-travel': {
    title: 'Real Good Travel: Responsible Nepal Travel | Guides Nepal',
    description:
      'Travel Nepal with local communities and local guides. Learn how Guides Nepal supports responsible, community-based tourism.',
  },
  '/food-tours': {
    title: 'Food Tours in Nepal with Local Food Guides | Guides Nepal',
    description:
      'Join a Nepal food tour led by locals. Explore street food, Newari cuisine, cooking classes and market tastings in Kathmandu, Pokhara and Lalitpur.',
  },
  '/cultural-tours': {
    title: 'Cultural Tours in Nepal: Heritage & Local Life | Guides Nepal',
    description:
      'Explore Nepal culture with local guides: heritage walks, temples, old towns, crafts and village experiences in the Kathmandu Valley.',
  },
  '/outdoor-activities': {
    title: 'Outdoor Activities in Nepal: Hikes & Adventure | Guides Nepal',
    description:
      'Find outdoor activities in Nepal with local guides: day hikes, cycling, paragliding, rafting and nature trips around the Kathmandu Valley and Pokhara.',
  },
  '/trek-hiking': {
    title: 'Nepal Trekking & Hiking Routes with Local Guides | Guides Nepal',
    description:
      'Explore Nepal trekking and hiking routes, including Everest Base Camp, Annapurna Base Camp, Ghorepani Poon Hill, Langtang and Mardi Himal.',
  },
  '/night-tour': {
    title: 'Nepal Night Tours: Evening Walks & Nightlife | Guides Nepal',
    description:
      'Discover Nepal after dark with local guides: night walks, food tours, lit temples and safe evening experiences in Kathmandu and Bhaktapur.',
  },
  '/bike-tour': {
    title: 'Nepal Bike Tours & Cycling Experiences | Guides Nepal',
    description:
      'Explore Nepal by bike with local guides: valley cycling tours, lakeside rides and heritage bike routes in Kathmandu, Pokhara and Bhaktapur.',
  },
  '/cooking-classes': {
    title: 'Nepal Cooking Classes with Local Cooks | Guides Nepal',
    description:
      'Learn to cook Nepali dishes with local hosts: momos, dal bhat, Newari recipes and market-to-kitchen cooking classes in Nepal.',
  },
  '/cooking-classes/experiences': {
    title: 'Nepal Cooking Class Experiences | Guides Nepal',
    description:
      'Compare cooking class experiences in Nepal and book a hands-on local cooking session in Kathmandu, Lalitpur, Bhaktapur or Pokhara.',
  },
  '/listings': {
    title: 'Local Guide Experiences & Listings in Nepal | Guides Nepal',
    description:
      'Browse experiences listed by local guides across Nepal and find a guided tour, trek, food walk or culture trip for your trip.',
  },
  '/blog': {
    title: 'Nepal Travel Blog: Guides, Tips & Local Stories | Guides Nepal',
    description:
      'Read Nepal travel guides written for visitors: destination tips, trekking advice, local food, culture and stories from local guides.',
  },
  '/about': {
    title: 'About Guides Nepal: Local Guides & Authentic Travel',
    description:
      'Learn about Guides Nepal, our mission to connect travellers with local guides, and the destinations we cover across Nepal.',
  },
  '/contact': {
    title: 'Contact Guides Nepal: Questions & Trip Help',
    description:
      'Get in touch with Guides Nepal for help choosing local experiences, planning a Nepal trip, or questions about bookings and guiding.',
  },
  '/how-it-works': {
    title: 'How Guides Nepal Works: Book Local Experiences in Nepal',
    description:
      'See how Guides Nepal works: discover local experiences, choose a local guide or agency, pick a date and book your Nepal activity.',
  },
  '/faq': {
    title: 'Frequently Asked Questions | Guides Nepal',
    description:
      'Answers to common questions about booking local experiences in Nepal, payments, cancellations, meeting points and becoming a guide.',
  },
  '/help': {
    title: 'Help Centre & Travel Support | Guides Nepal',
    description:
      'Find help with bookings, account questions and travel planning for your Nepal experiences with Guides Nepal.',
  },
  '/sustainability': {
    title: 'Sustainability & Responsible Tourism in Nepal | Guides Nepal',
    description:
      'Learn how Guides Nepal works with local guides and communities to support responsible, sustainable tourism in Nepal.',
  },
  '/press': {
    title: 'Press & Media Information | Guides Nepal',
    description: 'Press resources and media information for Guides Nepal.',
  },
  '/jobs': {
    title: 'Careers & Jobs at Guides Nepal',
    description: 'See current roles and opportunities to work with Guides Nepal.',
  },
  '/community': {
    title: 'Guides Nepal Community: Local Guides & Travellers',
    description:
      'Join the Guides Nepal community of local guides and travellers sharing authentic experiences across Nepal.',
  },
  '/hosting': {
    title: 'Agency & Hosting Information | Guides Nepal',
    description:
      'Learn about hosting and working with Guides Nepal as a local agency or experience provider in Nepal.',
  },
  '/agency-center': {
    title: 'Agency Centre for Nepal Tour Operators | Guides Nepal',
    description:
      'Agency centre for local Nepal tour operators: manage experiences, guides, bookings and availability with Guides Nepal.',
  },
  '/become-agency': {
    title: 'Become an Agency Partner in Nepal | Guides Nepal',
    description:
      'Apply to list your Nepal tours and experiences as an agency partner. Reach travellers and manage your guides and bookings.',
  },
  '/agency-application': {
    title: 'Agency Application: Join Guides Nepal',
    description:
      'Submit your agency application to offer tours and experiences on Guides Nepal. Approved agencies get access to the agency dashboard.',
  },
  '/guide-registration': {
    title: 'Become a Local Guide in Nepal | Guides Nepal',
    description:
      'Create a local guide profile on Guides Nepal. Share your city, languages and experience so travellers can book your guided tours.',
  },
  '/gift-cards': {
    title: 'Guides Nepal Gift Cards for Nepal Experiences',
    description:
      'Give the gift of a local experience in Nepal. Choose a Guides Nepal gift card for a guided tour, hiking trip or food experience.',
  },
  '/special-booking-request': {
    title: 'Special Booking Request for Nepal Experiences | Guides Nepal',
    description:
      'Have a custom request for a Nepal tour or local experience? Send a special booking request to Guides Nepal.',
  },
  '/impact-report-2024': {
    title: 'Guides Nepal Impact Report 2024',
    description:
      'Read the Guides Nepal 2024 impact report on community tourism and local guide partnerships in Nepal.',
  },
  '/terms': {
    title: 'Terms of Service | Guides Nepal',
    description: 'Read the Guides Nepal terms of service for travellers, guides and agency partners.',
  },
  '/privacy': {
    title: 'Privacy Policy | Guides Nepal',
    description: 'Read how Guides Nepal collects, uses and protects your personal data.',
  },
  '/consent': {
    title: 'Consent & Data Preferences | Guides Nepal',
    description: 'Manage your consent and data preferences for Guides Nepal.',
  },
  '/search': {
    title: 'Search Nepal Experiences | Guides Nepal',
    description: 'Search local experiences, guides and destinations in Nepal.',
  },
};

const CITY_DATA: Record<string, { name: string; blurb: string }> = {
  kathmandu: {
    name: 'Kathmandu',
    blurb:
      'Explore Kathmandu with local guides: heritage walks, street food tours, temples, markets and day trips in Nepal’s capital valley.',
  },
  pokhara: {
    name: 'Pokhara',
    blurb:
      'Explore Pokhara with local guides: lakeside food walks, sunrise hikes, paragliding and Annapurna treks in Nepal’s adventure city.',
  },
  lalitpur: {
    name: 'Lalitpur (Patan)',
    blurb:
      'Explore Lalitpur (Patan) with local guides: hidden courtyards, Newari food, Durbar Square heritage and craft experiences.',
  },
  bhaktapur: {
    name: 'Bhaktapur',
    blurb:
      'Explore Bhaktapur with local guides: medieval heritage walks, pottery classes, Newari food and Changu Narayan hikes.',
  },
  bharatpur: {
    name: 'Bharatpur',
    blurb:
      'Explore Bharatpur and Chitwan with local guides: jungle safaris, Tharu village culture, canoe rides and wildlife trips.',
  },
};

const ALL_EXPERIENCES = [
  ...kathmanduRichData.map((exp) => ({ city: 'kathmandu', cityName: 'Kathmandu', exp })),
  ...pokharaRichData.map((exp) => ({ city: 'pokhara', cityName: 'Pokhara', exp })),
  ...lalitpurRichData.map((exp) => ({ city: 'lalitpur', cityName: 'Lalitpur', exp })),
  ...bhaktapurRichData.map((exp) => ({ city: 'bhaktapur', cityName: 'Bhaktapur', exp })),
  ...bharatpurRichData.map((exp) => ({ city: 'bharatpur', cityName: 'Bharatpur', exp })),
];

const findExperience = (slug: string) => ALL_EXPERIENCES.find((item) => item.exp.slug === slug);

const breadcrumbSchema = (canonical: string, crumbs: { name: string; path: string }[]) => ({
  '@type': 'BreadcrumbList',
  '@id': `${canonical}#breadcrumb`,
  itemListElement: crumbs.map((crumb, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: crumb.name,
    item: absoluteUrl(crumb.path),
  })),
});

const webPageSchema = (
  canonical: string,
  title: string,
  description: string,
  image: string,
  type = 'WebPage',
): Record<string, unknown> => ({
  '@type': type,
  '@id': `${canonical}#webpage`,
  url: canonical,
  name: title,
  description,
  isPartOf: { '@id': `${SITE_URL}/#website` },
  about: { '@id': `${SITE_URL}/#organization` },
  primaryImageOfPage: { '@type': 'ImageObject', url: image },
  inLanguage: 'en',
});

const privateMeta = (): SeoMeta => ({
  title: `Guides Nepal`,
  description: DEFAULT_DESCRIPTION,
  robots: NOINDEX,
  ogType: 'website',
  image: DEFAULT_OG_IMAGE,
  jsonLd: [],
});

const BLOG_SEO: Record<string, { title: string; description: string; imageAlt: string }> = {
  'complete-nepal-travel-guide': {
    title: 'Nepal Travel Guide 2027: Plan Your Trip | Guides Nepal',
    description:
      'Plan your Nepal trip for 2027: best places to visit, travel seasons, local food, transport, packing tips and how a local guide helps.',
    imageAlt: 'Himalayan mountain panorama above a valley in Nepal',
  },
  'best-places-to-visit-in-nepal': {
    title: '15 Best Places to Visit in Nepal | Guides Nepal',
    description:
      'Discover 15 of the best places to visit in Nepal, from Kathmandu, Pokhara and Chitwan to Everest Base Camp, Lumbini, Mustang and Rara Lake.',
    imageAlt: 'Historic temple square in Nepal at sunset',
  },
  'best-time-to-visit-nepal': {
    title: 'Best Time to Visit Nepal: Month-by-Month Guide | Guides Nepal',
    description:
      'Find the best time to visit Nepal. Compare spring, monsoon, autumn and winter by month for trekking, wildlife, culture and sightseeing.',
    imageAlt: 'Snowy Himalayan peaks at sunrise seen from Nagarkot, Nepal',
  },
  'why-hire-local-guide-in-nepal': {
    title: 'Why Hire a Local Guide in Nepal? 8 Benefits | Guides Nepal',
    description:
      'See how a local guide in Nepal improves culture, trekking, food and planning. Learn how to choose a reliable guide and when you need one.',
    imageAlt: 'Carved historic temple in the Kathmandu Valley, Nepal',
  },
};

export function getSeoMeta(rawPath: string): SeoMeta {
  const path = (rawPath || '/').split('?')[0].split('#')[0];
  const normalized = path.length > 1 ? path.replace(/\/+$/, '') : '/';
  const segments = normalized.split('/').filter(Boolean);
  const canonicalFor = (p: string) => `${SITE_URL}${p === '/' ? '/' : p}`;

  // Private app areas: never indexed.
  const privatePrefixes = [
    '/agency/',
    '/guide/',
    '/host/',
    '/regional/',
    '/dashboard',
    '/account',
    '/profile',
    '/bookings',
    '/favorites',
    '/chat',
    '/messages',
    '/maila-dai',
    '/auth/',
    '/reset-password',
  ];
  if (
    privatePrefixes.some((prefix) =>
      prefix.endsWith('/') ? normalized.startsWith(prefix) : normalized === prefix,
    )
  ) {
    return privateMeta();
  }

  const build = (
    title: string,
    description: string,
    options: {
      canonicalPath?: string;
      robots?: string;
      ogType?: string;
      image?: string;
      imageAlt?: string;
      extraSchema?: Record<string, unknown>[];
      crumbs?: { name: string; path: string }[];
      pageType?: string;
    } = {},
  ): SeoMeta => {
    const canonicalPath = options.canonicalPath ?? normalized;
    const canonical = canonicalFor(canonicalPath);
    const image = options.image
      ? /^https?:\/\//i.test(options.image)
        ? options.image
        : absoluteUrl(options.image)
      : DEFAULT_OG_IMAGE;
    const crumbs = options.crumbs ?? [
      { name: 'Home', path: '/' },
      ...(canonicalPath !== '/'
        ? [{ name: title.split('|')[0].trim(), path: canonicalPath }]
        : []),
    ];
    const schema: Record<string, unknown>[] = [
      webPageSchema(canonical, title, description, image, options.pageType ?? 'WebPage'),
    ];
    if (canonicalPath !== '/') schema.push(breadcrumbSchema(canonical, crumbs));
    if (options.extraSchema?.length) schema.push(...options.extraSchema);
    return {
      title,
      description,
      canonicalPath,
      robots: options.robots ?? INDEX,
      ogType: options.ogType ?? 'website',
      image,
      imageAlt: options.imageAlt ?? DEFAULT_OG_IMAGE_ALT,
      jsonLd: schema,
    };
  };

  // Alias routes that render an existing page: point canonical at the main URL.
  if (normalized === '/agency') return build(STATIC_PAGES['/become-agency'].title, STATIC_PAGES['/become-agency'].description, { canonicalPath: '/become-agency' });
  if (normalized === '/careers') return build(STATIC_PAGES['/jobs'].title, STATIC_PAGES['/jobs'].description, { canonicalPath: '/jobs' });

  if (normalized === '/search') {
    return build(STATIC_PAGES['/search'].title, STATIC_PAGES['/search'].description, {
      robots: NOINDEX_FOLLOW,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Search', path: '/search' },
      ],
    });
  }

  // Blog post detail
  if (segments[0] === 'blog' && segments.length === 2) {
    const slug = decodeURIComponent(segments[1]);
    const post = staticBlogPosts.find((item) => item.slug === slug);
    if (post) {
      const seo = BLOG_SEO[slug];
      const title = seo?.title ?? `${post.title} | Guides Nepal`;
      const description = seo?.description ?? truncate(post.excerpt);
      const canonical = canonicalFor(normalized);
      const imageUrl = post.image.startsWith('http') ? post.image : absoluteUrl(post.image);
      const content = blogFullContent[slug] || '';
      const faqs = getBlogFaqs(content);
      const isTeamAuthor = post.author === 'Guides Nepal Team';
      const extraSchema: Record<string, unknown>[] = [
        {
          '@type': 'BlogPosting',
          '@id': `${canonical}#article`,
          headline: post.title,
          description,
          image: [imageUrl],
          datePublished: post.date,
          dateModified: post.updatedAt || post.date,
          author: isTeamAuthor
            ? { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: SITE_NAME }
            : { '@type': 'Person', name: post.author },
          publisher: { '@id': `${SITE_URL}/#organization` },
          mainEntityOfPage: { '@id': `${canonical}#webpage` },
          articleSection: post.category,
          ...(content
            ? { wordCount: content.split(/\s+/).filter(Boolean).length }
            : {}),
          inLanguage: 'en',
        },
      ];
      if (faqs.length > 0) {
        extraSchema.push({
          '@type': 'FAQPage',
          '@id': `${canonical}#faq`,
          mainEntity: faqs.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        });
      }
      return build(title, description, {
        ogType: 'article',
        image: imageUrl,
        imageAlt: seo?.imageAlt ?? post.imageAlt ?? post.title,
        crumbs: [
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: post.title, path: normalized },
        ],
        extraSchema,
      });
    }
    const fallbackTitle = `${titleCaseSlug(slug)} | Guides Nepal Blog`;
    return build(fallbackTitle, DEFAULT_DESCRIPTION, {
      ogType: 'article',
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Blog', path: '/blog' },
        { name: titleCaseSlug(slug), path: normalized },
      ],
    });
  }

  // City landing + city experiences index
  if (segments[0] === 'city' && segments.length === 2 && CITY_DATA[segments[1]]) {
    const city = segments[1];
    const info = CITY_DATA[city];
    const title = `${info.name} Local Guides & Experiences | Guides Nepal`;
    const canonical = canonicalFor(normalized);
    const image = DEFAULT_OG_IMAGE_PATH;
    return build(title, info.blurb, {
      image,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Destinations', path: '/destinations' },
        { name: info.name, path: normalized },
      ],
      extraSchema: [
        {
          '@type': 'TouristDestination',
          '@id': `${canonical}#destination`,
          name: info.name,
          description: info.blurb,
          url: canonical,
          image: absoluteUrl(image),
          address: { '@type': 'PostalAddress', addressCountry: 'NP' },
          containedInPlace: { '@type': 'Country', name: 'Nepal' },
        },
      ],
    });
  }
  if (segments[0] === 'city' && segments.length === 3 && segments[2] === 'experiences' && CITY_DATA[segments[1]]) {
    const city = segments[1];
    const info = CITY_DATA[city];
    return build(
      `Things to Do in ${info.name} with Local Guides | Guides Nepal`,
      `Discover things to do in ${info.name} with local guides. Compare tours, food experiences, hikes and cultural activities and book online.`,
      {
        crumbs: [
          { name: 'Home', path: '/' },
          { name: 'Destinations', path: '/destinations' },
          { name: info.name, path: `/city/${city}` },
          { name: `Experiences in ${info.name}`, path: normalized },
        ],
      },
    );
  }

  // City experience detail
  if (segments[0] === 'city' && segments.length === 4 && segments[2] === 'experience') {
    const slug = decodeURIComponent(segments[3]);
    const match = findExperience(slug);
    const name = match ? match.exp.title : titleCaseSlug(slug);
    const cityName = match?.cityName ?? 'Nepal';
    const description = match ? truncate(match.exp.description) : DEFAULT_DESCRIPTION;
    const cityPath = match ? `/city/${match.city}` : '/destinations';
    return build(
      `${name} in ${cityName} | Guides Nepal`,
      description,
      {
        ogType: 'article',
        image: match?.exp.heroImage,
        crumbs: [
          { name: 'Home', path: '/' },
          { name: 'Destinations', path: '/destinations' },
          { name: cityName, path: cityPath },
          { name, path: normalized },
        ],
        extraSchema: [
          {
            '@type': 'TouristAttraction',
            '@id': `${canonicalFor(normalized)}#experience`,
            name,
            description,
            url: canonicalFor(normalized),
            image: match
              ? /^https?:\/\//i.test(match.exp.heroImage)
                ? match.exp.heroImage
                : absoluteUrl(match.exp.heroImage)
              : DEFAULT_OG_IMAGE,
            address: { '@type': 'PostalAddress', addressLocality: cityName, addressCountry: 'NP' },
            touristType: ['Cultural tourism', 'Adventure travel', 'Local experiences'],
            ...(match?.exp.price && match.exp.price > 0
              ? {
                  offers: {
                    '@type': 'Offer',
                    price: match.exp.price,
                    priceCurrency: 'USD',
                    url: canonicalFor(normalized),
                  },
                }
              : {}),
          },
        ],
      },
    );
  }

  // Trek / hike detail pages
  if ((segments[0] === 'trek' || segments[0] === 'hike') && segments.length === 2) {
    const slug = decodeURIComponent(segments[1]);
    const match = findExperience(slug);
    const route = trekRouteContent[slug];
    const name = match ? match.exp.title : titleCaseSlug(slug);
    const description = route
      ? truncate(route.description.split('\n')[0])
      : match
        ? truncate(match.exp.description)
        : DEFAULT_DESCRIPTION;
    return build(`${name} | Guides Nepal`, description, {
      ogType: 'article',
      image: match?.exp.heroImage,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Trekking & Hiking', path: '/trek-hiking' },
        { name, path: normalized },
      ],
      extraSchema: [
        {
          '@type': 'TouristAttraction',
          '@id': `${canonicalFor(normalized)}#route`,
          name,
          description,
          url: canonicalFor(normalized),
          touristType: ['Trekking', 'Hiking'],
          address: { '@type': 'PostalAddress', addressCountry: 'NP' },
        },
      ],
    });
  }

  // Demo SEO experience slugs: keep out of the index.
  if (segments[0] === 'experience' && segments[1] === 'seo' && segments.length === 3) {
    const slug = decodeURIComponent(segments[2]);
    const exp = seoExperiences[slug];
    return build(
      `${exp ? exp.title : titleCaseSlug(slug)} | Guides Nepal`,
      exp ? truncate(exp.description) : DEFAULT_DESCRIPTION,
      { robots: NOINDEX_FOLLOW },
    );
  }

  // Guide profile (slug is canonical, numeric id redirects to slug)
  if (segments[0] === 'guidesprofile' && segments.length >= 2) {
    const slug = decodeURIComponent(segments[1]);
    const guide = findGuideBySlug(slug);
    const isGallery = segments[2] === 'gallery';
    const name = guide?.name ?? titleCaseSlug(slug);
    const description = guide
      ? truncate(guide.bio || `Meet ${name}, a local guide in Nepal on Guides Nepal.`)
      : `View the profile, languages and experiences of ${name}, a local guide in Nepal on Guides Nepal.`;
    const canonical = canonicalFor(normalized);
    const image = guide?.image
      ? guide.image.startsWith('http')
        ? guide.image
        : absoluteUrl(guide.image)
      : DEFAULT_OG_IMAGE;
    return build(
      isGallery ? `${name} Photo Gallery | Guides Nepal` : `${name} – Local Guide in Nepal | Guides Nepal`,
      description,
      {
        image,
        crumbs: [
          { name: 'Home', path: '/' },
          { name: 'Local Guides', path: '/listings' },
          { name: guide?.name ?? titleCaseSlug(slug), path: `/guidesprofile/${slug}` },
          ...(isGallery ? [{ name: 'Gallery', path: normalized }] : []),
        ],
        extraSchema: guide
          ? [
              {
                '@type': 'ProfilePage',
                '@id': `${canonical}#profile`,
                url: canonical,
                name: `${name} – Local Guide`,
                mainEntity: {
                  '@type': 'Person',
                  '@id': `${canonical}#person`,
                  name: guide.name,
                  jobTitle: guide.role,
                  description: description,
                  image,
                  knowsLanguage: guide.languages,
                  areaServed: guide.cities,
                  url: canonical,
                },
              },
            ]
          : [],
      },
    );
  }
  if (segments[0] === 'guides' && segments.length === 2) {
    const numericId = Number(segments[1]);
    const guide = Number.isFinite(numericId) ? findGuideById(numericId) : undefined;
    if (guide) {
      return build(`${guide.name} – Local Guide in Nepal | Guides Nepal`, truncate(guide.bio), {
        canonicalPath: `/guidesprofile/${guideSlug(guide)}`,
        image: guide.image,
      });
    }
    return build('Local Guide Profile | Guides Nepal', DEFAULT_DESCRIPTION);
  }

  // Known static pages
  const staticMeta = STATIC_PAGES[normalized];
  if (staticMeta) {
    const pageType =
      normalized === '/about'
        ? 'AboutPage'
        : normalized === '/contact'
          ? 'ContactPage'
          : normalized === '/blog'
            ? 'Blog'
            : normalized === '/faq'
              ? 'FAQPage'
              : 'WebPage';
    const options: Parameters<typeof build>[2] = { pageType };
    if (normalized === '/faq') {
      options.extraSchema = [
        {
          '@type': 'FAQPage',
          '@id': `${canonicalFor(normalized)}#faq`,
          mainEntity: faqCategories.flatMap((category) =>
            category.questions.map((item) => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a },
            })),
          ),
        },
      ];
    }
    if (normalized === '/about') {
      options.crumbs = [
        { name: 'Home', path: '/' },
        { name: 'About', path: '/about' },
      ];
    } else if (normalized === '/contact') {
      options.crumbs = [
        { name: 'Home', path: '/' },
        { name: 'Contact', path: '/contact' },
      ];
    } else if (normalized === '/blog') {
      options.crumbs = [
        { name: 'Home', path: '/' },
        { name: 'Blog', path: '/blog' },
      ];
    } else if (staticMeta !== STATIC_PAGES['/']) {
      options.crumbs = [
        { name: 'Home', path: '/' },
        { name: staticMeta.title.split('|')[0].trim(), path: normalized },
      ];
    }
    return build(staticMeta.title, staticMeta.description, options);
  }

  // Unknown route: React renders the 404 page. Keep it out of search indexes.
  return build('Page Not Found | Guides Nepal', DEFAULT_DESCRIPTION, {
    robots: NOINDEX,
  });
}

export { SITE_NAME };
