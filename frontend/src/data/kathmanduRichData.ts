import {
  agrindraGuide,
  allGuides,
  hnoiGuide,
  nakarinGuide,
  natchaGuide,
  nokGuide,
  piyaweeGuide,
  requireGuideById,
  sudaratGuide,
} from './guidesData';
import { RichExperienceData } from './types';

// Re-export types for backward compatibility
export type { Guide } from './types';
export type { RichExperienceData } from './types';

// For backward compatibility within this file
export const commonGuides = allGuides;

export const kathmanduRichData: RichExperienceData[] = [
  {
    id: 1,
    slug: '10-tastings-kathmandu-street-food',
    title: 'The 10 Tastings of Kathmandu: Street Food',
    backendExperienceId: 1,
    heroImage: '/images/hikes/tastings-kathmandu/tastings-kathmandu-01.jpg',
    host: {
      name: 'Apicha',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Foodie & Local Expert',
    },
    guides: [commonGuides[0], commonGuides[1], commonGuides[2]],
    description:
      'Ready to taste the best food in Kathmandu? Satisfy your cravings for local food and culture with highlights along the way, together with a foodie host. Enjoy 10 delicious and typical tastings that range from sweet to savory as well as drinks on a tasty food tour in Kathmandu.',
    tourStructure: {
      steps: [
        { name: 'Thamel', label: 'Start Point' },
        { name: 'Asan Tole', label: 'Market Tastings' },
        { name: 'Durbar Sq.', label: 'Cultural Bites' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        "We'll navigate the bustling streets of Kathmandu, diving into local markets and hidden alleys to find the most authentic flavors. This isn't just about food; it's about the culture behind it.",
      points: [
        'Trying the famous Buffalo Momo at a local favorite spot',
        'Sipping authentic Masala Tea in a hidden courtyard',
        'Tasting Sel Roti (sweet rice bread) fresh from the pan',
        'Exploring the spice markets of Asan',
        'Learning about Newari culinary traditions',
      ],
    },
    atmosphere:
      'We keep it casual and fun! Think of it as a walking dinner party with a friend who knows exactly where to go.',
    hiddenGems:
      "Between bites, we'll slip into quiet courtyards and visit small shrines that most tourists walk right past.",
    city: 'Kathmandu',
    price: 45,
    duration: '3 hours',
    type: 'Food Tour',
    rating: 4.9,
    reviews: 124,
  },
  {
    id: 2,
    slug: 'taste-of-kathmandu-street-food',
    title: 'A Taste of Kathmandu: Street Food Tour',
    heroImage: '/images/hikes/taste-of-kathmandu/taste-of-kathmandu-01.jpg',
    host: {
      name: 'Jojo',
      image:
        'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=128&q=80',
      type: 'Culinary Guide',
    },
    guides: [
      // Tour-specific role, but Jojo keeps their real catalogue id (57).
      { ...requireGuideById(57), role: 'Culinary Guide' },
      commonGuides[0],
      commonGuides[3],
    ],
    description:
      'Want to get a real local taste of Kathmandu? Give it a taste and find out on this street food private tour in Kathmandu! Join a local host expert in food and culture on a tour that will satisfy your cultural cravings.',
    tourStructure: {
      steps: [
        { name: 'Freak St.', label: 'Meeting Point' },
        { name: 'Local Eatery', label: 'Main Tasting' },
        { name: 'Sweet Shop', label: 'Dessert' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        'A focused culinary journey through the heart of the city, targeting the absolute must-try dishes.',
      points: [
        'Sampling the best Laphing in town',
        'Visiting a traditional sweet shop',
        'Trying local chatpate',
        'Walking through historic bazaars',
      ],
    },
    atmosphere: 'Friendly and educational. Ask anything about the ingredients and cooking methods!',
    hiddenGems: "We'll show you a rooftop view of the market that only locals know about.",
    city: 'Kathmandu',
    price: 35,
    duration: '2.5 hours',
    type: 'Food Tour',
  },
  {
    id: 3,
    slug: 'highlights-hidden-gems-kathmandu',
    title: 'Highlights & Hidden Gems of Kathmandu',
    heroImage: '/images/hikes/highlights-hidden-gems/highlights-hidden-gems-01.jpg',
    host: {
      name: 'Artty',
      image:
        'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=128&q=80',
      type: 'Storyteller',
    },
    guides: [
      // Artty's real catalogue profile (814), with this tour's role.
      { ...requireGuideById(814), role: 'Storyteller' },
      commonGuides[3],
      commonGuides[2],
    ],
    description:
      "Want to see the best of Kathmandu? We got you covered. But as you can expect from a Guides Nepal experience, the real excitement is its hidden gems. Join your favorite local and get a feeling of the city's real vibe.",
    tourStructure: {
      steps: [
        { name: 'Garden of Dreams', label: 'Start' },
        { name: 'Old City', label: 'Hidden Alleys' },
        { name: 'Durbar Square', label: 'Grand Finale' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        "We mix the big sights with the secret spots. You'll see the famous temples, but also the quiet corners where daily life happens.",
      points: [
        "Visiting the Living Goddess's residence",
        'Finding secret stupas inside residential courtyards',
        'Walking the ancient trade routes',
        'Seeing traditional woodcarvers at work',
      ],
    },
    atmosphere:
      "Relaxed and full of stories. It's like walking with an old friend who wants to show you their neighborhood.",
    hiddenGems: 'Discover a 500-year-old monastery hidden behind a modern shop front.',
    city: 'Kathmandu',
    price: 40,
    duration: '3 hours',
    type: 'City Highlight',
  },
  {
    id: 4,
    slug: 'treasures-of-kathmandu-buddhism',
    title: 'Treasures of Kathmandu: Buddhism and Monks Tour',
    heroImage: '/images/hikes/treasures-of-kathmandu/treasures-01.jpg',
    host: {
      name: 'Piyawee',
      image:
        'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=128&q=80',
      type: 'Culture Expert',
    },
    guides: [piyaweeGuide, commonGuides[1], commonGuides[0]],
    description:
      "You've probably heard that Kathmandu is well-known for Buddhism and its monks, but do you know the stories and origin behind it? On this private city tour, you are in for a cultural treat!",
    tourStructure: {
      steps: [
        { name: 'Boudhanath', label: 'The Great Stupa' },
        { name: 'Monastery', label: 'Monk Life' },
        { name: 'Kopan', label: 'Meditation View' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        'A spiritual journey through the Buddhist heritage of the valley. Respectful, insightful, and peaceful.',
      points: [
        'Circumambulating Boudhanath Stupa with pilgrims',
        'Visiting a painting school for Thangkas',
        'Lighting butter lamps',
        'Meeting a local monk (if available)',
      ],
    },
    atmosphere: 'Serene and respectful. We take our time to absorb the spiritual atmosphere.',
    hiddenGems: 'A small meditation cave used by ancient masters.',
    city: 'Kathmandu',
    price: 50,
    duration: '4 hours',
    type: 'Cultural Tour',
  },
  {
    id: 5,
    slug: 'drinks-bites-kathmandu',
    title: 'Drinks & Bites in Kathmandu Tour',
    heroImage: '/images/hikes/drinks-bites-kathmandu/drinks-01.jpg',
    host: {
      name: 'Nok',
      image:
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=128&q=80',
      type: 'Nightlife Insider',
    },
    guides: [nokGuide, commonGuides[0], commonGuides[2]],
    description:
      'Picture this, a night out in Kathmandu hopping from hot spot to hot spot, discovering local nightlife while tasting typical local drinks perfectly paired with delicious local bites.',
    tourStructure: {
      steps: [
        { name: 'Thamel', label: 'Night Market' },
        { name: 'Local Pub', label: 'Live Music' },
        { name: 'Rooftop', label: 'City Views' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        'We hit the streets when the sun goes down to see a different side of Kathmandu.',
      points: [
        'Tasting local rice wine (Raksi)',
        'Trying spicy buffalo wings (Choila)',
        'Listening to a live folk band',
        'Visiting a trendy local bar',
      ],
    },
    atmosphere: 'Energetic and fun! Get ready to mingle and enjoy the music.',
    hiddenGems: 'A speakeasy-style bar that serves the best cocktails with local ingredients.',
    city: 'Kathmandu',
    price: 60,
    duration: '3 hours',
    type: 'Nightlife',
  },
  {
    id: 6,
    slug: 'nagarkot-day-trip',
    title: 'City Escape: Nagarkot Day Trip',
    backendExperienceId: 2,
    heroImage: '/images/hikes/nagarkot-day-trip/nagarkot-01.jpg',
    host: {
      name: 'Chef Hnoi',
      image:
        'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=128&q=80',
      type: 'Nature Lover',
    },
    guides: [hnoiGuide, commonGuides[1], commonGuides[0]],
    description:
      'Imagine this: a scenic road trip from Kathmandu to explore Nagarkot with stops along the way to discover viewpoints, villages, incredible nature, and cultural gems.',
    tourStructure: {
      steps: [
        { name: 'Drive', label: 'Scenic Route' },
        { name: 'Nagarkot', label: 'Mountain Views' },
        { name: 'Village', label: 'Local Lunch' },
      ],
    },
    exploration: {
      title: 'How we explore the region',
      description: 'We leave the dusty city behind and head into the fresh mountain air.',
      points: [
        'Viewing the Himalayan range (weather permitting)',
        'Short hike through pine forests',
        'Visiting a traditional Tamang village',
        'Enjoying a farm-to-table lunch',
      ],
    },
    atmosphere: 'Refreshing and peaceful. A perfect break from the city chaos.',
    hiddenGems: 'A secret viewpoint away from the main hotel strip.',
    city: 'Kathmandu',
    price: 80,
    duration: '6 hours',
    type: 'Day Trip',
  },
  {
    id: 7,
    slug: 'bhaktapur-day-trip',
    title: 'The Ultimate Ancient City of Bhaktapur Day Trip',
    heroImage: '/images/hikes/bhaktapur-day-trip/bhaktapur-day-trip-01.jpg',
    host: {
      name: 'Natcha',
      image:
        'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=128&q=80',
      type: 'History Buff',
    },
    guides: [natchaGuide, commonGuides[2], commonGuides[3]],
    description:
      'Embark on a Ancient city of Bhaktapur day trip outside of Kathmandu where many treasures, insights, and stories are waiting. Let a local host show you around.',
    tourStructure: {
      steps: [
        { name: 'Durbar Sq.', label: 'Golden Gate' },
        { name: 'Pottery Sq.', label: 'Crafts' },
        { name: 'Nyatapola', label: 'Temple View' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description:
        'Bhaktapur is a living museum. We walk its brick-paved streets to travel back in time.',
      points: [
        'Trying the famous Juju Dhau (King Curd)',
        'Watching potters spin clay wheels',
        'Admiring the Peacock Window',
        'Visiting the 55 Window Palace',
      ],
    },
    atmosphere: "Timeless and artistic. You'll feel the history in every brick.",
    hiddenGems: 'A workshop where they make traditional paper masks.',
    city: 'Kathmandu',
    price: 55,
    duration: '4 hours',
    type: 'Day Trip',
  },
  {
    id: 8,
    slug: 'culinary-kickstart-kathmandu',
    title: 'Culinary Kickstart Tour: Kathmandu',
    heroImage: '/images/hikes/culinary-kickstart-kathmandu/culinary-kickstart-kathmandu-01.jpg',
    host: {
      name: 'Nakarin',
      image:
        'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=128&q=80',
      type: 'Food Explorer',
    },
    guides: [nakarinGuide, commonGuides[2], commonGuides[1]],
    description:
      "The way to a city's heart it's through its food! And on this private food tour, you'll get to know Kathmandu through its cuisine and the tastings favorite of the locals.",
    tourStructure: {
      steps: [
        { name: 'Market', label: 'Ingredients' },
        { name: 'Street Stall', label: 'Quick Bite' },
        { name: 'Cafe', label: 'Coffee/Tea' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description: 'A quick but comprehensive intro to Nepali flavors.',
      points: [
        'Learning the difference between Momo and Dumplings',
        'Tasting local donuts',
        'Drinking lassi',
        'Visiting a spice shop',
      ],
    },
    atmosphere: 'Fast-paced and tasty. Perfect for your first day in the city.',
    hiddenGems: 'The best Lassi shop in town, hidden near Indra Chowk.',
    city: 'Kathmandu',
    price: 30,
    duration: '2 hours',
    type: 'Food Tour',
  },
  {
    id: 9,
    slug: 'full-coverage-kathmandu',
    title: 'Full Coverage Kathmandu City Tour',
    heroImage: '/images/hikes/full-coverage-kathmandu/full-coverage-kathmandu-01.jpg',
    host: {
      name: 'Agrindra',
      image:
        'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=128&q=80',
      type: 'Expert Guide',
    },
    guides: [agrindraGuide, commonGuides[3], commonGuides[0]],
    description:
      'Ready for a jam-packed tour, full of history, culture, stories, and sights? Checkmark from your travel bucket list all your must-sees of Kathmandu.',
    tourStructure: {
      steps: [
        { name: 'Swayambhu', label: 'Morning' },
        { name: 'Patan', label: 'Afternoon' },
        { name: 'Pashupati', label: 'Evening' },
      ],
    },
    exploration: {
      title: 'How we explore the city',
      description: "We cover the big 3 UNESCO sites in one day. It's intense but rewarding.",
      points: [
        'Climbing the Monkey Temple stairs',
        'Walking the ghats of Pashupatinath',
        'Exploring the arts of Patan',
        'Private car transport included',
      ],
    },
    atmosphere: "Comprehensive and informative. You'll become a Kathmandu expert.",
    hiddenGems: 'A quiet spot by the Bagmati river away from the crowds.',
    city: 'Kathmandu',
    price: 90,
    duration: '7 hours',
    type: 'City Highlight',
  },
  {
    id: 10,
    slug: 'chandragiri-hills-day-trip',
    title: 'Chandragiri Hills & Cable Car Day Trip',
    heroImage: '/images/hikes/chandragiri-hills-day-trip/chandragiri-hills-day-trip-01.jpg',
    host: {
      name: 'Sudarat',
      image:
        'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=128&q=80',
      type: 'Adventure Guide',
    },
    guides: [sudaratGuide, commonGuides[1], commonGuides[2]],
    description:
      'Embark on a Chandragiri Hills day trip outside of Kathmandu. Ride the cable car for panoramic views of the Himalayas.',
    tourStructure: {
      steps: [
        { name: 'Base', label: 'Arrival' },
        { name: 'Cable Car', label: 'The Ride' },
        { name: 'Top', label: 'The View' },
      ],
    },
    exploration: {
      title: 'How we explore the area',
      description: 'A vertical journey from the valley floor to the mountain top.',
      points: [
        'Riding the steep cable car',
        'Visiting the Bhaleshwor Mahadev temple',
        'Viewing Everest (on a clear day)',
        'Nature walk on the ridge',
      ],
    },
    atmosphere: 'Exciting and scenic. Bring your camera!',
    hiddenGems: 'A playground for kids that has the best view in the world.',
    city: 'Kathmandu',
    price: 65,
    duration: '5 hours',
    type: 'Day Trip',
  },
  {
    id: 11,
    slug: 'nagarkot-dhulikhel-hike',
    title: 'Nagarkot to Dhulikhel Ridge Hike',
    heroImage: '/images/hikes/nagarkot-dhulikhel/nagarkot-dhulikhel-03.jpg',
    host: {
      name: 'Nima',
      image:
        'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Guide',
    },
    guides: [commonGuides[0], commonGuides[1]],
    description:
      'Nagarkot and Dhulikhel are the Kathmandu Valley\u2019s two celebrated sunrise viewpoints, and the ridge that joins them is a gentle two-day walk through farming villages, pine groves and quiet forest.',
    tourStructure: {
      steps: [
        { name: 'Day 1', label: 'Nagarkot Sunrise' },
        { name: 'Day 2', label: 'Dhulikhel Finale' },
      ],
    },
    exploration: {
      title: 'How we explore the ridge',
      description: 'A gentle two-day walk along the Kathmandu Valley ridge with Himalayan views.',
      points: [
        'Sunrise over Everest, Ganesh Himal and Langtang from Nagarkot',
        'Ridge trail with the Mahabharat range to the south',
        'Village life in Chaukot, Tathali and Dhulikhel',
        'Optional visit to Namobuddha monastery',
      ],
    },
    atmosphere: 'Peaceful and scenic. Ideal as a first multi-day hike.',
    hiddenGems: 'The hilltop monastery of Namobuddha and its hilltop stupa.',
    city: 'Kathmandu',
    price: 99,
    duration: '2 days',
    type: 'Hiking',
  },
  {
    id: 11,
    slug: 'shivapuri-day-hike',
    title: 'Shivapuri National Park Hike',
    heroImage: '/images/hikes/shivapuri-day-hike/shivapuri-day-hike-01.jpg',
    host: {
      name: 'Dorje',
      image: requireGuideById(198).image,
      type: 'Local Hiking Guide',
    },
    guides: [requireGuideById(198), requireGuideById(267)],
    description:
      'Shivapuri National Park protects the watershed above Kathmandu, and its day hike is the valley\u2019s best green escape: a climb from the Bagmati gorge through cloud forest to the park\u2019s 2,732 m peak, where a Hindu temple and Buddhist stupa share the summit and the whole Kathmandu Valley spreads out below.\n\nThe trail passes Bagdwar \u2014 the spring where the Bagmati river rises \u2014 climbs past waterfalls and fern banks, and runs along ridges frequented by leopard, barking deer and over 300 species of birds. It is an easy half-day walk on a real forest trail, cool even in summer, and the perfect way to spend a morning between temples and cities.',
    tourStructure: {
      steps: [
        { name: 'Sundarijal', label: 'Trailhead' },
        { name: 'Bagdwar', label: 'Bagmati Source' },
        { name: 'Shivapuri Peak', label: 'Summit 2,732 m' },
      ],
    },
    exploration: {
      title: 'How we explore Shivapuri National Park',
      description:
        'A climb from the Bagmati gorge through cloud forest to the summit temple and stupa at 2,732 m.',
      points: [
        'Panorama of the Kathmandu Valley, Shivapuri Himal and Langtang from the summit',
        'Bagdwar \u2014 the sacred source of the Bagmati river',
        'Cloud forest with oak, laurel and fern glades',
        'Birdlife including laughingthrush, barbets and pheasants',
        'Summit temple and chorten shared by Hindus and Buddhists',
        'Cool forest air \u2014 a summer escape from the city heat',
        'Half-day walk, back in Kathmandu for lunch',
      ],
    },
    atmosphere:
      'Peaceful and green. A cool forest walk with rewarding summit views just outside the city.',
    hiddenGems: 'The quiet ridge loop past Nagi Gumba monastery and the waterfalls below Bagdwar.',
    city: 'Kathmandu',
    price: 29,
    duration: '1 day',
    type: 'Hiking',
    rating: 4.7,
    reviews: 176,
  },
  {
    id: 21,
    slug: 'kathmandu-thamel-night-walk',
    title: 'Kathmandu Thamel Night Walk',
    heroImage:
      'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Lhakpa',
      image: requireGuideById(445).image,
      type: 'Night Culture Guide',
    },
    guides: [{ ...requireGuideById(445), role: 'Night Culture Guide' }, requireGuideById(1001)],
    description:
      "Experience Kathmandu after dark on a lantern-lit walk through Thamel's lively streets, hidden courtyards, and night food stalls. Your local guide shares stories you won't find in guidebooks and takes you to the best evening spots.",
    tourStructure: {
      steps: [
        { name: 'Thamel Gate', label: 'Meet Up' },
        { name: 'Hidden Courtyards', label: 'Night Walk' },
        { name: 'Night Market', label: 'Snacks & Tea' },
      ],
    },
    exploration: {
      title: 'How we explore Kathmandu at night',
      description: 'A relaxed evening walk through the lanes and hidden corners of Thamel.',
      points: [
        'Lantern-lit Thamel street walk',
        'Hidden courtyards and local shrines',
        'Taste night market snacks and tea',
        'Stories of Kathmandu nightlife and culture',
      ],
    },
    atmosphere: 'Energetic and friendly. The city is calmer and full of stories after dark.',
    hiddenGems: 'A quiet courtyard shrine that most visitors walk past without noticing.',
    city: 'Kathmandu',
    price: 28,
    duration: '2 hours',
    type: 'Night Tour',
    rating: 4.9,
    reviews: 342,
  },
  {
    id: 22,
    slug: 'kathmandu-night-food-tour',
    title: 'Kathmandu Night Food Tour',
    heroImage:
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Sita',
      image: requireGuideById(1001).image,
      type: 'Night Market Foodie',
    },
    guides: [requireGuideById(1001), requireGuideById(1004), requireGuideById(445)],
    description:
      'Taste your way through Kathmandu after dark. Visit busy night markets and family kitchens for momos, sel roti and sweet tea while your local host tells the stories behind each dish.',
    tourStructure: {
      steps: [
        { name: 'Thamel', label: 'Meet Up' },
        { name: 'Night Market', label: 'Street Food' },
        { name: 'Sweet Shop', label: 'Dessert' },
      ],
    },
    exploration: {
      title: 'How we explore the night food scene',
      description: 'A walking food tour through the busiest evening stalls in the city.',
      points: [
        'Tasting fresh momo and sel roti',
        'Trying local sweet tea and lassi',
        'Meeting the families who run the stalls',
        'Learning about Nepali night market culture',
      ],
    },
    atmosphere: 'Lively and tasty. Come hungry and ready to walk.',
    hiddenGems: 'A family kitchen that only opens after sunset.',
    city: 'Kathmandu',
    price: 45,
    duration: '3 hours',
    type: 'Night Tour',
    rating: 5.0,
    reviews: 156,
  },
  {
    id: 23,
    slug: 'nagarkot-stargazing-tour',
    title: 'Nagarkot Stargazing Tour',
    heroImage:
      'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Hnoi',
      image: requireGuideById(9013).image,
      type: 'Night Nature Guide',
    },
    guides: [requireGuideById(9013), requireGuideById(267), requireGuideById(210)],
    description:
      'Leave the city lights behind and climb to Nagarkot for a night under the stars. Your guide points out the Himalayan skyline, tells local stories and sets up a warm tea stop on the ridge.',
    tourStructure: {
      steps: [
        { name: 'Nagarkot', label: 'Arrival' },
        { name: 'Viewpoint', label: 'Stargazing' },
        { name: 'Tea Stop', label: 'Warm Up' },
      ],
    },
    exploration: {
      title: 'How we explore the night sky',
      description: 'A quiet evening on the ridge above the Kathmandu Valley.',
      points: [
        'Clear views of the night sky above the valley',
        'Stories about the stars and Himalayan legends',
        'Warm tea at a village stop',
        'Quiet roads away from the city lights',
      ],
    },
    atmosphere: 'Peaceful and magical. Bring a warm jacket.',
    hiddenGems: 'A quiet ridge viewpoint away from the main hotel strip.',
    city: 'Kathmandu',
    price: 40,
    duration: '3 hours',
    type: 'Night Tour',
    rating: 4.8,
    reviews: 93,
  },
  {
    id: 24,
    slug: 'kathmandu-valley-cycling-tour',
    title: 'Kathmandu Valley Cycling Tour',
    heroImage:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Lhakpa',
      image: requireGuideById(445).image,
      type: 'Cycling Guide',
    },
    guides: [requireGuideById(445), requireGuideById(4), requireGuideById(267)],
    description:
      'Cycle through Kathmandu Valley villages, quiet backroads, and heritage lanes. A cultural bike tour led by a local who knows the safe routes and hidden village stops.',
    tourStructure: {
      steps: [
        { name: 'Valley Trail', label: 'Start Ride' },
        { name: 'Village', label: 'Tea Stop' },
        { name: 'Heritage Lanes', label: 'Finish' },
      ],
    },
    exploration: {
      title: 'How we explore the valley by bike',
      description: 'A relaxed ride on quiet roads between villages and heritage sites.',
      points: [
        'Village backroads cycling',
        'Heritage lanes and temples',
        'Local village tea stop',
        'Safe, guided cycling route',
      ],
    },
    atmosphere: 'Active and friendly. A great way to see the valley at a slower pace.',
    hiddenGems: 'A village tea shop that most travellers drive straight past.',
    city: 'Kathmandu',
    price: 38,
    duration: '4 hours',
    type: 'Bike Tour',
    rating: 4.8,
    reviews: 219,
  },
  {
    id: 25,
    slug: 'nagarkot-hill-cycling-tour',
    title: 'Nagarkot Hill Cycling Tour',
    heroImage:
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Mingma',
      image: requireGuideById(156).image,
      type: 'Cycling Guide',
    },
    guides: [requireGuideById(156), requireGuideById(342), requireGuideById(9013)],
    description:
      'Cycle up to Nagarkot hill for sunrise views of the Himalayas. A scenic hill cycling tour with a local guide who knows the best viewpoints and quiet roads.',
    tourStructure: {
      steps: [
        { name: 'Valley Road', label: 'Start Ride' },
        { name: 'Nagarkot Ridge', label: 'Climb' },
        { name: 'Viewpoint', label: 'Sunrise' },
      ],
    },
    exploration: {
      title: 'How we explore the hills by bike',
      description: 'A guided ride on quiet mountain roads to the Nagarkot ridge.',
      points: [
        'Hill cycling to Nagarkot',
        'Himalaya sunrise views',
        'Quiet mountain roads',
        'Local cycling guide',
      ],
    },
    atmosphere: 'Challenging but rewarding. The climb ends with a big view.',
    hiddenGems: 'A quiet roadside viewpoint just below the main ridge.',
    city: 'Kathmandu',
    price: 45,
    duration: '5 hours',
    type: 'Bike Tour',
    rating: 4.9,
    reviews: 156,
  },
  {
    id: 26,
    slug: 'spiritual-morning-swayambhunath',
    title: 'Spiritual Morning at Swayambhunath',
    heroImage:
      'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Agrindra',
      image: requireGuideById(9016).image,
      type: 'City Expert Guide',
    },
    guides: [requireGuideById(9016), requireGuideById(814), requireGuideById(267)],
    description:
      'Start your day with peace and spirituality at the Monkey Temple. Watch the sunrise over the valley and observe the morning rituals of the monks and locals.',
    tourStructure: {
      steps: [
        { name: 'East Gate', label: 'Meet Up' },
        { name: 'Stupa', label: 'Morning Rituals' },
        { name: 'Viewpoint', label: 'Valley View' },
      ],
    },
    exploration: {
      title: 'How we explore Swayambhunath',
      description: 'A quiet morning walk around the stupa and the old shrines on the hill.',
      points: [
        'Sunrise view of Kathmandu Valley',
        'Observe morning Buddhist rituals',
        'Walk around the painted Buddha eyes',
        'Meet the monkeys that live on the hill',
      ],
    },
    atmosphere: 'Calm and spiritual. A peaceful start to the day.',
    hiddenGems: 'A small shrine behind the main stupa where locals pray each morning.',
    city: 'Kathmandu',
    price: 20,
    duration: '2.5 hours',
    type: 'Cultural Tour',
    rating: 4.8,
    reviews: 210,
  },
  {
    id: 104,
    slug: 'everest-base-camp-trek',
    title: 'Everest Base Camp Trek',
    heroImage:
      'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'Most people who email us, or walk into the office in Jamal, start with the same question: \u201cCan I actually do this?\u201d After running 600 to 800 trekkers through the Khumbu every year, the honest answer is yes, provided you can walk 5 to 7 hours a day on uneven ground for two weeks, and you take altitude seriously. This is the 14-day version: 12 days on the trail from Lukla, two acclimatization stops, and Kala Patthar at 5,545 m / 18,192 ft for the Everest view that Base Camp itself does not give you.',
    tourStructure: {
      steps: [
        { name: 'Kathmandu', label: 'Day 1 Arrive' },
        { name: 'Lukla', label: 'Day 2 Fly' },
        { name: 'Phakding', label: 'Day 2 Trek' },
        { name: 'Namche', label: 'Day 3-4' },
        { name: 'Tengboche', label: 'Day 5' },
        { name: 'Dingboche', label: 'Day 6-7' },
        { name: 'Lobuche', label: 'Day 8' },
        { name: 'EBC + Kala Patthar', label: 'Day 9 Summit' },
        { name: 'Pheriche', label: 'Day 10 Descent' },
        { name: 'Namche', label: 'Day 11 Descent' },
        { name: 'Lukla', label: 'Day 12 Descent' },
        { name: 'Kathmandu', label: 'Day 13-14 Return' },
      ],
    },
    exploration: {
      title: 'Everest Base Camp Trek Highlights',
      description:
        'The route runs from Lukla up the Dudh Koshi valley through Phakding, Namche Bazaar, Tengboche and Dingboche, then into open rocky ground around Lobuche and Gorakshep. Roughly 115 km / 71 miles of scheduled walking with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Stand at Everest Base Camp (5,364 m) beneath the Khumbu icefall',
        'Sunrise over Everest from Kala Patthar (5,545 m)',
        'Namche Bazaar \u2014 the trading capital of the Khumbu',
        'Tengboche monastery, the spiritual heart of the Khumbu',
        'Cross the suspension bridges and mani walls of the Dudh Koshi valley',
        'Sherpa teahouse hospitality, dal bhat and apple pie every evening',
        'Sagarmatha National Park \u2014 yeti scalp legend and Himalayan wildlife',
      ],
    },
    atmosphere:
      'Demanding but achievable. A strenuous trek that rewards trekkers with the closest views of the highest mountains on earth. Trek with licensed, English-speaking guides who know the Khumbu region inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The Everest View Hotel breakfast above Namche, the Sherpa museum in Namche, and the quiet memorial chortens above Thukla pass.',
    city: 'Kathmandu',
    price: 1456,
    duration: '14 days',
    type: 'Trekking',
    rating: 5.0,
    reviews: 55,
  },
  {
    id: 107,
    slug: 'langtang-valley-trek',
    title: 'Langtang Valley Trek',
    heroImage:
      'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'The Langtang Valley trek is the most accessible of Nepal’s great treks — a day’s drive from Kathmandu and you are walking through Tamang villages, yak pastures and hanging glaciers towards the Langtang Lirung (7,227 m). The valley was rebuilt stone by stone after the 2015 earthquake, and trekking here is among the most meaningful ways to support the communities that have welcomed travellers for generations.\n\nThe route climbs gently from Syabrubesi along the Langtang Khola through Lama Hotel and Langtang village to Kyanjin Gompa, the last settlement, ringed by ice walls. Optional walks climb Kyanjin Ri and Tsergo Ri for views across to the Tibetan frontier — the whole trek stays moderate in difficulty with a highest point under 4,000 m.',
    tourStructure: {
      steps: [
        { name: 'Kathmandu', label: 'Day 1 Start' },
        { name: 'Syabrubesi', label: 'Day 2' },
        { name: 'Lama Hotel', label: 'Day 3' },
        { name: 'Langtang village', label: 'Day 4' },
        { name: 'Trail', label: 'Day 5' },
        { name: 'Kyanjin Gompa', label: 'Day 6' },
        { name: 'Lama Hotel', label: 'Day 7' },
        { name: 'Syabrubesi', label: 'Day 8' },
        { name: 'Buffer / weather d', label: 'Day 9 Finish' },
      ],
    },
    exploration: {
      title: 'Langtang Valley Trek Highlights',
      description:
        'Tamang villages and glaciers a day from Kathmandu. 9 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Langtang Lirung (7,227 m) filling the head of the valley',
        'Tamang villages, monasteries and cheese factories',
        'Sunrise from Kyanjin Ri or Tsergo Ri',
        'Yak pastures, Himalayan tahr and red pandas in the national park',
        'Views across to the Tibetan plateau from the ridgelines',
        'Rebuilt with community homestays — trekking that gives back',
        'Shortest access to true alpine trekking from Kathmandu',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The Kyanjin cheese factory, the rebuilt Tamang villages, and the quiet trail to Tsergo Ri.',
    city: 'Kathmandu',
    price: 690,
    duration: '9 days',
    type: 'Trekking',
    rating: 4.9,
    reviews: 27,
  },
  {
    id: 110,
    slug: 'helambu-gosainkunda-trek',
    title: 'Helambu Gosainkunda Trek',
    heroImage:
      'https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'This quiet route follows the watershed north of the Kathmandu Valley through Helambu — the home of the Hyolmo (Helambu Sherpa) people — to Gosainkunda, a chain of glacial lakes sacred to Hindus and Buddhists alike, where Shiva is said to have struck the earth with his trident to release the water.\n\nThe trek climbs from Sundarijal through the Shivapuri ridge to the Tamang and Hyolmo villages of Tharepati and Timbu, then over high pastures to the lakes at 4,380 m, ringed by Langtang Lirung. Pilgrims bathe in the lake during the Janai Purnima festival each August; outside festival season the ridges are almost empty. The walk is moderate, staying under 4,400 m, and the whole route sits within earshot of Kathmandu yet feels a world away.',
    tourStructure: {
      steps: [
        { name: 'Kathmandu', label: 'Day 1 Start' },
        { name: 'Chisopati', label: 'Day 2' },
        { name: 'Mulkharka', label: 'Day 3' },
        { name: 'Tharepati', label: 'Day 4' },
        { name: 'around the lakes', label: 'Day 5' },
        { name: 'Gosainkunda', label: 'Day 6' },
        { name: 'Laurebina', label: 'Day 7' },
        { name: 'Dhunche', label: 'Day 8 Finish' },
      ],
    },
    exploration: {
      title: 'Helambu Gosainkunda Trek Highlights',
      description:
        'Sacred alpine lakes above the Helambu villages. 8 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Gosainkunda lake (4,380 m) and its ring of sacred ponds',
        'Hyolmo (Helambu Sherpa) and Tamang villages and monasteries',
        'Ridge walking along the Shivapuri watershed',
        'Langtang Lirung and the Ganesh Himal from the pass',
        'The Janai Purnima pilgrimage in August, if timed well',
        'Cloud forest, waterfalls and the source of the Bagmati river',
        'A short drive from Kathmandu — no domestic flights needed',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The ring of sacred ponds around Gosainkunda, the Hyolmo villages, and the source of the Bagmati.',
    city: 'Kathmandu',
    price: 610,
    duration: '8 days',
    type: 'Trekking',
    rating: 4.8,
    reviews: 17,
  },
  {
    id: 27,
    slug: 'nagarkot-sunrise-hiking',
    title: 'Nagarkot Sunrise Hiking',
    heroImage:
      'https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Tashi',
      image: requireGuideById(267).image,
      type: 'Eco-Tourism Guide',
    },
    guides: [requireGuideById(267), requireGuideById(210), requireGuideById(156)],
    description:
      'Leave Kathmandu before dawn and hike to the Nagarkot viewpoint for sunrise over the Himalayas. A gentle trail through pine forest and farming villages, with a warm breakfast at the top.',
    tourStructure: {
      steps: [
        { name: 'Nagarkot', label: 'Arrival' },
        { name: 'Forest Trail', label: 'Morning Hike' },
        { name: 'Viewpoint', label: 'Sunrise' },
        { name: 'Village', label: 'Breakfast' },
      ],
    },
    exploration: {
      title: 'How we hike the Nagarkot ridge',
      description: 'An easy morning walk with wide views of the Himalaya and the Kathmandu Valley.',
      points: [
        'Sunrise over Everest, Ganesh Himal and Langtang',
        'Pine forest and farming village trails',
        'Warm breakfast at a local tea house',
        'Private transport from Kathmandu',
      ],
    },
    atmosphere: 'Peaceful and scenic. An easy hike for most fitness levels.',
    hiddenGems: 'A quiet forest viewpoint away from the main hotel strip.',
    city: 'Kathmandu',
    price: 59,
    duration: '1 day',
    type: 'Hiking',
    rating: 4.6,
    reviews: 289,
  },
];
