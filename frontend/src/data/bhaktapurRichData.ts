import {
  allGuides,
  krishnaGuide,
  laxmiGuide,
  prakashGuide,
  radhaGuide,
  requireGuideById,
} from './guidesData';
import { RichExperienceData } from './types';

// For backward compatibility within this file
export const commonGuides = allGuides;

export const bhaktapurRichData: RichExperienceData[] = [
  {
    id: 601,
    slug: 'bhaktapur-heritage-walk',
    title: 'Bhaktapur Heritage Walk',
    heroImage: '/images/hikes/bhaktapur-heritage-walk/bhaktapur-heritage-walk-01.jpg',
    host: {
      name: 'Krishna',
      image:
        'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=80',
      type: 'Heritage Expert',
    },
    guides: [krishnaGuide, radhaGuide, requireGuideById(933)],
    description:
      "Step back in time in the 'City of Devotees'. Walk through medieval streets, admire the 55-Window Palace, and discover the Golden Gate.",
    tourStructure: {
      steps: [
        { name: 'Durbar Sq.', label: 'Royal Palace' },
        { name: 'Taumadhi', label: 'Nyatapola Temple' },
        { name: 'Dattatreya', label: 'Oldest Square' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description: 'A leisurely walk through the brick-paved streets of this open-air museum.',
      points: [
        'Marveling at the 55-Window Palace',
        'Entering the Golden Gate',
        'Climbing the steps of Nyatapola Temple',
        'Watching woodcarvers at work',
      ],
    },
    atmosphere: 'Timeless and awe-inspiring. The history here is palpable.',
    hiddenGems: 'A hidden courtyard where they dry pottery in the sun.',
    city: 'Bhaktapur',
    price: 35,
    duration: '3 hours',
    type: 'City Highlight',
    rating: 4.9,
    reviews: 245,
  },
  {
    id: 602,
    slug: 'pottery-making-class',
    title: 'Pottery Making Class',
    backendExperienceId: 4,
    heroImage: '/images/hikes/pottery-making-class/pottery-making-class-01.jpg',
    host: {
      name: 'Radha',
      image:
        'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=400&q=80',
      type: 'Artisan Guide',
    },
    guides: [radhaGuide, prakashGuide, requireGuideById(933)],
    description:
      "Get your hands dirty! Learn the ancient art of pottery in Bhaktapur's famous Pottery Square from a master craftsman.",
    tourStructure: {
      steps: [
        { name: 'Square', label: 'Observation' },
        { name: 'Wheel', label: 'Throwing Clay' },
        { name: 'Drying', label: 'Finishing' },
      ],
    },
    exploration: {
      title: 'How we explore the craft',
      description: 'A hands-on workshop right in the heart of Pottery Square.',
      points: [
        'Touring the Pottery Square',
        'Learning to spin the traditional wheel',
        'Shaping your own clay pot',
        'Understanding the firing process',
      ],
    },
    atmosphere: "Creative and fun. Don't be afraid to make a mess!",
    hiddenGems: 'The family stories of potters who have been here for generations.',
    city: 'Bhaktapur',
    price: 30,
    duration: '2 hours',
    type: 'Workshop',
    rating: 4.8,
    reviews: 134,
  },
  {
    id: 603,
    slug: 'taste-juju-dhau',
    title: 'Taste Juju Dhau (King Curd)',
    heroImage: '/images/hikes/taste-juju-dhau/taste-juju-dhau-01.jpg',
    host: {
      name: 'Prakash',
      image:
        'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=400&q=80',
      type: 'Foodie Guide',
    },
    guides: [prakashGuide, laxmiGuide, requireGuideById(933)],
    description:
      "You can't leave Bhaktapur without trying the King of Yogurt. Discover the secrets behind this creamy, delicious dessert.",
    tourStructure: {
      steps: [
        { name: 'Shop', label: 'Tasting' },
        { name: 'Kitchen', label: 'Making Process' },
        { name: 'Cafe', label: 'Relax' },
      ],
    },
    exploration: {
      title: 'How we explore the flavor',
      description: "A short and sweet tour focused on Bhaktapur's culinary pride.",
      points: [
        'Visiting the most famous curd shop',
        'Tasting fresh Juju Dhau in clay pots',
        "Learning why it's called 'King Curd'",
        'Pairing it with local snacks',
      ],
    },
    atmosphere: 'Delicious and refreshing.',
    hiddenGems: 'A small shop that still uses the ancient recipe.',
    city: 'Bhaktapur',
    price: 15,
    duration: '1 hour',
    type: 'Food Tour',
    rating: 5.0,
    reviews: 320,
  },
  {
    id: 604,
    slug: 'changu-narayan-hike',
    title: 'Changu Narayan Temple Hike',
    heroImage: '/images/hikes/changu-narayan/changu-narayan-01.jpg',
    host: {
      name: 'Laxmi',
      image:
        'https://images.unsplash.com/photo-1610701596007-11502861dcfa?auto=format&fit=crop&w=400&q=80',
      type: 'Nature Guide',
    },
    guides: [laxmiGuide, krishnaGuide, requireGuideById(933)],
    description:
      'Hike through pine forests and villages to reach the oldest temple in Nepal, Changu Narayan, a UNESCO World Heritage site.',
    tourStructure: {
      steps: [
        { name: 'Telkot', label: 'Start Hike' },
        { name: 'Forest', label: 'Nature Walk' },
        { name: 'Temple', label: 'Changu Narayan' },
      ],
    },
    exploration: {
      title: 'How we explore the trail',
      description: 'A scenic hike offering views of the valley and the Himalayas.',
      points: [
        'Walking along the ridge from Telkot',
        'Seeing traditional village life',
        'Exploring the ancient stone sculptures',
        'Enjoying a local lunch with a view',
      ],
    },
    atmosphere: 'Peaceful and historic. A perfect mix of nature and culture.',
    hiddenGems: 'The Changu Narayan Museum, often overlooked by visitors.',
    city: 'Bhaktapur',
    price: 40,
    duration: '4 hours',
    type: 'Hiking',
    rating: 4.9,
    reviews: 180,
  },
  {
    id: 605,
    slug: 'bhaktapur-night-tour',
    title: 'Bhaktapur Night Tour',
    heroImage: '/images/hikes/bhaktapur-night-tour/bhaktapur-night-tour-01.jpg',
    host: {
      name: 'Krishna',
      image:
        'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=400&q=80',
      type: 'Night Guide',
    },
    guides: [
      { ...krishnaGuide, role: 'Night Guide' },
      { ...requireGuideById(933), role: 'Night Guide' },
    ],
    description:
      'Experience the magic of Bhaktapur after dark. The temples are beautifully lit, and the streets are quiet and atmospheric.',
    tourStructure: {
      steps: [
        { name: 'Sunset', label: 'Golden Hour' },
        { name: 'Walk', label: 'Night Stroll' },
        { name: 'Dinner', label: 'Local Feast' },
      ],
    },
    exploration: {
      title: 'How we explore the night',
      description: 'A magical evening walk when the day-trippers have left.',
      points: [
        'Seeing the Nyatapola Temple illuminated',
        'Listening to local evening prayers',
        'Enjoying a quiet dinner in a heritage home',
        'Stargazing from a quiet square',
      ],
    },
    atmosphere: 'Romantic and mystical.',
    hiddenGems: 'A local group singing traditional devotional songs (Bhajans).',
    city: 'Bhaktapur',
    price: 45,
    duration: '3 hours',
    type: 'Night Tour',
    rating: 4.8,
    reviews: 95,
  },
  {
    id: 606,
    slug: 'thangka-painting-workshop-bhaktapur',
    title: 'Thangka Painting Workshop',
    heroImage:
      '/images/hikes/thangka-painting-workshop-bhaktapur/thangka-painting-workshop-bhaktapur-01.jpg',
    host: {
      name: 'Radha',
      image:
        'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=400&q=80',
      type: 'Art Guide',
    },
    guides: [
      { ...radhaGuide, role: 'Art Guide' },
      { ...prakashGuide, role: 'Art Guide' },
    ],
    description:
      'Learn the intricate art of Thangka painting from a master artist. A spiritual and artistic experience.',
    tourStructure: {
      steps: [
        { name: 'School', label: 'Introduction' },
        { name: 'Sketch', label: 'Drawing' },
        { name: 'Paint', label: 'Coloring' },
      ],
    },
    exploration: {
      title: 'How we explore the art',
      description: 'A meditative session learning Buddhist art.',
      points: [
        'Understanding the history of Thangka',
        'Learning the grid system of drawing',
        'Using natural mineral pigments',
        'Taking home your own artwork',
      ],
    },
    atmosphere: 'Calm and focused.',
    hiddenGems: "The artist's personal collection of antique Thangkas.",
    city: 'Bhaktapur',
    price: 50,
    duration: '3 hours',
    type: 'Workshop',
    rating: 5.0,
    reviews: 70,
  },
  {
    id: 607,
    slug: 'bhaktapur-heritage-bike-tour',
    title: 'Bhaktapur Heritage Activity Tour',
    heroImage:
      'https://images.unsplash.com/photo-1533107812167-e1e2f52b9867?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Tashi',
      image: requireGuideById(267).image,
      type: 'Bhaktapur Activity Explorer',
    },
    guides: [{ ...krishnaGuide, role: 'Heritage Bike Guide' }, radhaGuide, requireGuideById(267)],
    description:
      "Explore Bhaktapur's ancient squares, temples, and pottery lanes on two wheels. A relaxed heritage bike tour through lanes best seen by bike.",
    tourStructure: {
      steps: [
        { name: 'Durbar Square', label: 'Start Ride' },
        { name: 'Pottery Square', label: 'Heritage Stop' },
        { name: 'Old Lanes', label: 'Village Ride' },
      ],
    },
    exploration: {
      title: 'How we explore Bhaktapur by bike',
      description: 'A gentle ride through the old town and the quiet lanes around it.',
      points: [
        'Ancient squares by bike',
        'Pottery lanes and temples',
        'Quiet heritage lanes away from crowds',
        'Local heritage guide',
      ],
    },
    atmosphere: 'Relaxed and historic. A fun way to cover more of the old city.',
    hiddenGems: 'A quiet lane behind the pottery square where locals dry clay pots.',
    city: 'Bhaktapur',
    price: 35,
    duration: '3 hours',
    type: 'Bike Tour',
    rating: 4.7,
    reviews: 184,
  },
];
