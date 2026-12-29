import { requireGuideById } from './guidesData';
import { RichExperienceData } from './types';

export const lalitpurRichData: RichExperienceData[] = [
  {
    id: 201,
    slug: 'patans-hidden-courtyards',
    title: "Patan's Hidden Courtyards & Arts",
    backendExperienceId: 3,
    heroImage: '/images/hikes/patans-hidden-courtyards/patans-hidden-courtyards-01.jpg',
    host: {
      name: 'Sujal',
      image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400',
      type: 'History & Culture Buff',
    },
    guides: [requireGuideById(420), requireGuideById(1002)], // Araya & Chef Sita
    description:
      "Explore the City of Fine Arts. Lalitpur (Patan) is famous for its intricate metal and stone work. We'll visit workshops and hidden Buddhist courtyards.",
    tourStructure: {
      steps: [
        { name: 'Patan Gate', label: 'Welcome' },
        { name: 'Golden Temple', label: 'History' },
        { name: 'Workshops', label: 'Artisans' },
      ],
    },
    exploration: {
      title: 'How we explore Lalitpur',
      description:
        'Walking through the narrow alleys where the sound of hammers on metal rings out.',
      points: [
        'Visiting the Golden Temple (Hiranya Varna Mahavihar)',
        'Watching a singing bowl demonstration',
        'Exploring traditional Newari architecture',
      ],
    },
    atmosphere: "Artistic and spiritual. A deep dive into Nepal's craftsmanship.",
    hiddenGems: 'A small courtyard where they still make statues using the lost-wax technique.',
    city: 'Lalitpur',
    price: 45,
    duration: '3 hours',
    type: 'Art & Culture',
  },
  {
    id: 202,
    slug: 'authentic-newari-feast-lalitpur',
    title: 'Authentic Newari Feast in Lalitpur',
    heroImage:
      '/images/hikes/authentic-newari-feast-lalitpur/authentic-newari-feast-lalitpur-01.jpg',
    host: {
      name: 'Apicha',
      image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400',
      type: 'Foodie & Local Expert',
    },
    guides: [requireGuideById(1002), requireGuideById(420)], // Chef Sita & Araya
    description:
      'Experience the rich flavors of Newari cuisine in its heartland. From Samay Baji to Yomari, taste it all.',
    tourStructure: {
      steps: [
        { name: 'Mangal Bazar', label: 'Appetizers' },
        { name: 'Heritage Home', label: 'Main Feast' },
        { name: 'Dessert Spot', label: 'Sweet End' },
      ],
    },
    exploration: {
      title: 'How we eat in Lalitpur',
      description:
        "A culinary journey through the traditional tastes of the Kathmandu Valley's indigenous people.",
      points: [
        'Eating a full Samay Baji set',
        'Trying local rice beer (Thwon)',
        'Learning how to eat with your hands (optional!)',
      ],
    },
    atmosphere: 'Warm and filling. Come with an empty stomach!',
    hiddenGems: 'A hole-in-the-wall place that serves the best Bara (lentil pancakes).',
    city: 'Lalitpur',
    price: 50,
    duration: '3.5 hours',
    type: 'Food Tour',
  },
  {
    id: 203,
    slug: 'patan-durbar-square-by-night',
    title: 'Patan Durbar Square by Night',
    heroImage:
      'https://images.unsplash.com/photo-1517335277475-ae7e773a7c8a?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Sita',
      image: requireGuideById(1001).image,
      type: 'Night Heritage Guide',
    },
    guides: [requireGuideById(1001), requireGuideById(420), requireGuideById(1002)],
    description:
      'See Patan Durbar Square and its quiet courtyards when the daytime crowds have gone. Lantern light, evening prayers and local stories bring the old city to life.',
    tourStructure: {
      steps: [
        { name: 'Durbar Square', label: 'Meet Up' },
        { name: 'Old Courtyards', label: 'Night Walk' },
        { name: 'Golden Temple', label: 'Evening Visit' },
      ],
    },
    exploration: {
      title: 'How we explore Patan at night',
      description: 'A calm evening walk through the squares and side lanes of Patan.',
      points: [
        'Temples lit up after dark',
        'Quiet courtyards away from the crowds',
        'Stories of the Malla kings and local crafts',
        'Evening tea in a local shop',
      ],
    },
    atmosphere: 'Peaceful and atmospheric. The old city feels different after sunset.',
    hiddenGems: 'A small courtyard where musicians practise in the evening.',
    city: 'Lalitpur',
    price: 30,
    duration: '2 hours',
    type: 'Night Tour',
    rating: 4.7,
    reviews: 184,
  },
];
