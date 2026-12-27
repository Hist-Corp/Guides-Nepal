import { requireGuideById } from './guidesData';
import { RichExperienceData } from './types';

export const pokharaRichData: RichExperienceData[] = [
  {
    id: 101,
    slug: 'pokhara-lakeside-food-tour',
    title: 'Pokhara Lakeside Food Tour',
    heroImage: '/images/hikes/pokhara-lakeside-food-tour/pokhara-lakeside-01.jpg',
    host: {
      name: 'Sujal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'History & Culture Buff',
    },
    guides: [requireGuideById(156), requireGuideById(178)], // Mingma & Ang
    description:
      "Discover the culinary delights of Pokhara's Lakeside. From fresh fish from Phewa Lake to traditional Thakali sets, taste the best of the city with a stunning mountain backdrop.",
    tourStructure: {
      steps: [
        { name: 'Lakeside', label: 'Meet Up' },
        { name: 'Fish Stall', label: 'Local Delicacy' },
        { name: 'Thakali House', label: 'Main Course' },
      ],
    },
    exploration: {
      title: 'How we explore Pokhara',
      description: 'A relaxing walk along the lake combined with delicious food stops.',
      points: [
        'Eating fresh fried fish',
        'Trying the famous Thakali Dal Bhat',
        'Enjoying a sunset drink by the lake',
      ],
    },
    atmosphere: 'Chill and scenic. The vibe in Pokhara is much more relaxed than Kathmandu.',
    hiddenGems: 'A small family-run pickle shop that makes the best spicy radish pickle.',
    city: 'Pokhara',
    price: 45,
    duration: '3 hours',
    type: 'Food Tour',
  },
  {
    id: 102,
    slug: 'sarangkot-sunrise-hike',
    title: 'Sarangkot Sunrise Hike & Breakfast',
    heroImage: '/images/hikes/sarangkot/sarangkot-01.jpg',
    host: {
      name: 'Rohan',
      image:
        'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=128&q=80',
      type: 'Adventure Enthusiast',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'Watch the sun paint the Annapurna range in gold. A morning hike up to Sarangkot followed by a hearty local breakfast.',
    tourStructure: {
      steps: [
        { name: 'Base', label: 'Start Hike' },
        { name: 'Viewpoint', label: 'Sunrise' },
        { name: 'Local Home', label: 'Breakfast' },
      ],
    },
    exploration: {
      title: 'How we explore the hills',
      description: 'An early morning adventure to catch the best views in Nepal.',
      points: [
        'Hiking through village trails',
        'Viewing Machhapuchhre (Fishtail) mountain',
        'Drinking tea with a local family',
      ],
    },
    atmosphere: 'Active and awe-inspiring. Worth the early wake-up call!',
    hiddenGems: 'A trail that avoids the main tourist crowds.',
    city: 'Pokhara',
    price: 55,
    duration: '4 hours',
    type: 'Nature & Hiking',
  },
  {
    id: 103,
    slug: 'annapurna-base-camp-trek',
    title: 'Annapurna Base Camp Trek',
    heroImage:
      'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'Trekking in the Annapurnas is the one thing everyone aspires to when they visit Nepal. Whether you are traveling with children, are a bit on the older side, are an experienced trekker, or a newbie, the Annapurna region has something for you. Ranging from a three\u2014or four-day trek to around two weeks, you can choose which trek suits you best. Even while sitting in Pokhara preparing for your trek, you get close-up views of the mountains, particularly Fishtail (Machhapuchhare). From day one, you are there, in the mountains.\n\nIt is one of the most popular treks to Annapurna Base Camp. Here, you get to explore not just one but two base camps: Annapurna and Machhapucchre base camp. The landscape varies \u2013 from the hot water pools at Jhinu Danda, the mighty Modi Khola River, and pine and rhododendron forests to the high mountains. At both base camps, the views of Machhapucchre with its unique fishtail shape, Mt. Hiunchuli, Annapurna South, Annapurna I, and Annapurna III are astounding. The trek\u2019s highest point is Annapurna Base Camp, 4,130 m / 13,549 ft. Since there is only one night at high altitude on this eight-day, all-season trek, there is relatively less chance of altitude-related illnesses. Starting and ending at Pokhara, this is an enviable trek full of fabulous flora and fauna, majestic mountains, friendly people, and fun and relaxation by the lake in Pokhara.',
    tourStructure: {
      steps: [
        { name: 'Kathmandu', label: 'Day 1 Depart' },
        { name: 'Ghandruk', label: 'Day 1 Arrive' },
        { name: 'Chomrong', label: 'Day 2' },
        { name: 'Bamboo', label: 'Day 3' },
        { name: 'Deurali', label: 'Day 4' },
        { name: 'Annapurna BC', label: 'Day 5 Summit' },
        { name: 'Bamboo', label: 'Day 6 Descent' },
        { name: 'Jhinu Danda', label: 'Day 7 Hot Springs' },
        { name: 'Pokhara', label: 'Day 8 Return' },
        { name: 'Kathmandu', label: 'Day 9 Final' },
      ],
    },
    exploration: {
      title: 'Annapurna Base Camp Trek Highlights',
      description:
        'The peak that dominates the sanctuary has never been climbed, a story told in Machhapuchhre, the mountain nobody may climb. The trek includes 7 nights\u2019 accommodation in mountain teahouses and 1 night in Pokhara, with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        '360\u00b0 views at Annapurna Base Camp',
        'Cover two base camps in one trek (Annapurna and Machhapucchre)',
        'See the amazingly shaped Machhapucchre mountain, aptly named fish tail, dominate your skyline',
        'Watch the sunrise over the Annapurna mountains from the base camp',
        'See spectacular waterfalls and glacier-fed rivers',
        'Learn about the traditions and culture of the Gurung people in Ghandruk village',
        'Experience hiking through forests ablaze with red rhododendrons in the spring',
        'Enjoy the relaxing hot water pool at Jhinu Danda',
      ],
    },
    atmosphere:
      'Immersive and majestic. A moderate trek that rewards trekkers with a 360-degree panorama of the wonderful Himalayan mountains. Trek with licensed, English-speaking guides who know the Annapurna region inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The natural hot springs at Jhinu Danda beside the Modi Khola River, the Gurung Museum in Ghandruk, and the quiet bamboo groves of Bamboo village.',
    city: 'Pokhara',
    price: 786,
    duration: '9 days',
    type: 'Trekking',
    rating: 5.0,
    reviews: 25,
  },
  {
    id: 105,
    slug: 'annapurna-circuit-trek',
    title: 'Annapurna Circuit Trek',
    heroImage:
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'The Annapurna Circuit is one of the world’s great walks: a 14-day loop from the sub-tropical Marsyangdi valley through Tibetan-style Manang, over the 5,416 m Thorong La pass, and down into the rain-shadow Kali Gandaki, the deepest gorge on earth. Few treks pack in so much variety — paddy terraces, pine forest, high desert, glaciers and the shrine of Muktinath — with Annapurna and Dhaulagiri both in sight on the same day.\n\nBecause the route climbs slowly and includes acclimatisation days in Manang, it is challenging but achievable for walkers with a good base of fitness. Our guides arrange the Permits, the teahouses and the mountain rescue insurance, and pace the crossing so the pass day starts in the dark, on schedule and safely.',
    tourStructure: {
      steps: [
        { name: 'Kathmandu', label: 'Day 1 Start' },
        { name: 'Bhulbhule', label: 'Day 2' },
        { name: 'Jagat', label: 'Day 3' },
        { name: 'Dharapani', label: 'Day 4' },
        { name: 'Chame', label: 'Day 5' },
        { name: 'Upper Pisang', label: 'Day 6' },
        { name: 'Acclimatisation da', label: 'Day 7' },
        { name: 'Manang', label: 'Day 8' },
        { name: 'Yak Kharka', label: 'Day 9' },
        { name: 'Thorong La (5', label: 'Day 10' },
        { name: 'Muktinath', label: 'Day 11' },
        { name: 'Marpha', label: 'Day 12' },
        { name: 'Tatopani', label: 'Day 13' },
        { name: 'Poon Hill (3', label: 'Day 14 Finish' },
      ],
    },
    exploration: {
      title: 'Annapurna Circuit Trek Highlights',
      description:
        'Around the great Himalaya — Marsyangdi to Kali Gandaki. 14 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Cross Thorong La (5,416 m) at sunrise',
        'The Kali Gandaki — the deepest gorge on earth',
        'Muktinath temple, sacred to Hindus and Buddhists alike',
        'Manang’s Tibetan-Buddhist villages and 500-year-old gompa',
        'Hot springs at Tatopani on the way out',
        'Poon Hill sunrise finale over Dhaulagiri and Annapurna',
        'Sub-tropical forest to high desert in a single loop',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The cave monasteries of Hongde, the apple orchards of Marpha, and the hot springs at Tatopani.',
    city: 'Pokhara',
    price: 1250,
    duration: '14 days',
    type: 'Trekking',
    rating: 5.0,
    reviews: 31,
  },
  {
    id: 106,
    slug: 'ghorepani-poon-hill-trek',
    title: 'Ghorepani Poon Hill Trek',
    heroImage:
      'https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'The Ghorepani Poon Hill trek is the finest short trek in Nepal: five days on foot through rhododendron forest, Gurung villages and alpine ridge, ending with a pre-dawn climb to Poon Hill for one of the great mountain panoramas on earth — Dhaulagiri, Annapurna South, Machhapuchhre and Nilgiri turning gold in the first light.\n\nFrom Pokhara it is an easy drive to Nayapul and a gentle climb on stone steps to Tikhedhunga, following the Modi Khola through Ulleri and Ghorepani. Because the highest point is only 3,210 m, the route suits families, first-time trekkers and anyone short on time — and the walk out through Ghandruk adds one of the most beautiful stone villages in the Annapurna region.',
    tourStructure: {
      steps: [
        { name: 'Pokhara', label: 'Day 1 Start' },
        { name: 'Tikhedhunga', label: 'Day 2' },
        { name: 'Poon Hill (3', label: 'Day 3' },
        { name: 'Tadapani', label: 'Day 4' },
        { name: 'Ghandruk', label: 'Day 5 Finish' },
      ],
    },
    exploration: {
      title: 'Ghorepani Poon Hill Trek Highlights',
      description:
        'Nepal’s classic short trek — sunrise from Poon Hill. 5 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Sunrise panorama over Dhaulagiri and Annapurna from Poon Hill (3,210 m)',
        'Rhododendron and magnolia forest — ablaze with colour in spring',
        'The stone village of Ghandruk and its Gurung culture',
        'Stone staircases of Ulleri — the staircase to the Himalaya',
        'Only five days, with modest daily distances',
        'Family friendly — great for children over eight',
        'Optional golden-hour photography walk from Ghorepani',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The Gurung museum in Ghandruk, the stone lanes of Ulleri, and the quiet viewpoint beyond Poon Hill.',
    city: 'Pokhara',
    price: 445,
    duration: '5 days',
    type: 'Trekking',
    rating: 4.9,
    reviews: 48,
  },
  {
    id: 108,
    slug: 'mardi-himal-trek',
    title: 'Mardi Himal Trek',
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
      'Mardi Himal is the best-kept secret of the Annapurna region: a narrow, forested ridge that runs straight beneath the fishtail of Machhapuchhre to a base camp at 3,580 m, with the whole Annapurna range laid out to the north. Where other routes fill teahouses with crowds, Mardi stays quiet — perfect if you want the mountains to yourselves.\n\nThe trek climbs from Phedi above Pokhara through Forest Camp and High Camp along a ridge of rhododendron and bamboo, opening into the high country with views of Annapurna South, Hiunchuli and the Machhapuchhre wall. The descent exits over the ridge through Landruk, one of the most beautiful Gurung villages in Nepal.',
    tourStructure: {
      steps: [
        { name: 'Pokhara', label: 'Day 1 Start' },
        { name: 'Forest Camp', label: 'Day 2' },
        { name: 'Low Camp', label: 'Day 3' },
        { name: 'High Camp', label: 'Day 4' },
        { name: 'High Camp', label: 'Day 5' },
        { name: 'Forest Camp', label: 'Day 6' },
        { name: 'Landruk', label: 'Day 7 Finish' },
      ],
    },
    exploration: {
      title: 'Mardi Himal Trek Highlights',
      description:
        'The ridge line beneath Fishtail. 7 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Camp-like ridge trail with Machhapuchhre (6,993 m) alongside',
        'Panoramas of Annapurna South, Hiunchuli and Annapurna I from High Camp',
        'Quiet teahouses — far fewer trekkers than ABC or Poon Hill',
        'Forest of rhododendron, bamboo and oak, full of birdsong',
        'Sunrise on the Annapurnas from the ridge',
        'Exit through the Gurung village of Landruk',
        'The highest of Nepal’s shorter treks — only 3,580 m at the top',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The dawn viewpoint above High Camp, the birdsong of Forest Camp, and the stone lanes of Landruk.',
    city: 'Pokhara',
    price: 520,
    duration: '7 days',
    type: 'Trekking',
    rating: 5.0,
    reviews: 22,
  },
  {
    id: 109,
    slug: 'khopra-ridge-trek',
    title: 'Khopra Ridge Trek',
    heroImage:
      'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Magical Nepal',
      image:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=128&q=80',
      type: 'Trekking Agency',
    },
    guides: [requireGuideById(203), requireGuideById(287)], // Pasang & Pema
    description:
      'Khopra Ridge is the ridge less travelled: a community-run alternative to Poon Hill that stays high above the Modi Khola, on a grassy crest with Dhaulagiri and the whole Annapurna range competing for attention. Far fewer trekkers walk here, and every teahouse along the way belongs to a village homestay committee, so your stay supports the settlement you sleep in.\n\nThe route climbs through Gurung villages to the Khopra ridge at 3,660 m and the glacial lake of Khayer Lake, returns via the forest village of Swanta, and joins the classic trail at Ghorepani for the Poon Hill sunrise finale. It is moderate in difficulty, with only two nights above 3,000 m, and the ridgeline walking is among the finest half-days in the Annapurna region.',
    tourStructure: {
      steps: [
        { name: 'Pokhara', label: 'Day 1 Start' },
        { name: 'Ghandruk', label: 'Day 2' },
        { name: 'Bayeli', label: 'Day 3' },
        { name: 'Rest day on the ri', label: 'Day 4' },
        { name: 'Khopra ridge', label: 'Day 5' },
        { name: 'Swanta', label: 'Day 6' },
        { name: 'Poon Hill (3', label: 'Day 7' },
        { name: 'Hile', label: 'Day 8 Finish' },
      ],
    },
    exploration: {
      title: 'Khopra Ridge Trek Highlights',
      description:
        'The quiet community trek above the Modi Khola. 8 days on the trail with a licensed, English-speaking local guide, permits, transport, and three meals a day.',
      points: [
        'Dhaulagiri’s 8,167 m wall filling the western sky from the Khopra ridge',
        'A night beside glacial Khayer Lake',
        'Community homestays run by village committees — trekking that gives back',
        'Gurung villages of Landruk, Bayeli and Swanta off the main trail',
        'Sunrise finale from Poon Hill (3,210 m)',
        'Rhododendron forest and ridge walking without the crowds',
        'Optional side trip to the Machhapuchhre base camp viewpoint',
      ],
    },
    atmosphere:
      'Authentic and immersive. A licensed, English-speaking local guide who knows the route inside out, with trekking essentials such as sleeping bags and down jackets provided.',
    hiddenGems:
      'The glacial Khayer Lake, the community lodge at Bayeli, and the empty crest at dusk.',
    city: 'Pokhara',
    price: 585,
    duration: '8 days',
    type: 'Trekking',
    rating: 4.9,
    reviews: 19,
  },
  {
    id: 111,
    slug: 'phewa-lake-sunset-night-boating',
    title: 'Phewa Lake Sunset & Night Boating',
    heroImage:
      'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Ang',
      image: requireGuideById(178).image,
      type: 'Phewa Lake Sunset Guide',
    },
    guides: [requireGuideById(178), requireGuideById(156), requireGuideById(287)],
    description:
      'Row across Phewa Lake at sunset and watch the city lights reflect on the water. A calm night boating experience with views of Pokhara and the mountains in the distance.',
    tourStructure: {
      steps: [
        { name: 'Lakeside', label: 'Meet Up' },
        { name: 'Phewa Lake', label: 'Sunset Boat' },
        { name: 'Lakeshore', label: 'Night Views' },
      ],
    },
    exploration: {
      title: 'How we explore the lake at night',
      description: 'A gentle boat ride as the sun goes down and the town lights come on.',
      points: [
        'Sunset rowboat ride on Phewa Lake',
        'City lights reflecting on the water',
        'Views of Pokhara and distant peaks',
        'Peaceful evening on the water',
      ],
    },
    atmosphere: 'Calm and romantic. The lake is quiet after sunset.',
    hiddenGems: 'A quiet corner of the lake with the best view of the lights.',
    city: 'Pokhara',
    price: 35,
    duration: '2 hours',
    type: 'Night Tour',
    rating: 4.9,
    reviews: 278,
  },
  {
    id: 112,
    slug: 'pokhara-lakeside-bike-ride',
    title: 'Pokhara Lakeside Activity Ride',
    heroImage:
      'https://images.unsplash.com/photo-1533245707348-571b8e16f54b?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Pema',
      image: requireGuideById(287).image,
      type: 'Pokhara Cycling Guide',
    },
    guides: [requireGuideById(287), requireGuideById(178), requireGuideById(445)],
    description:
      'Ride along the peaceful Phewa Lake shore with mountain views in the distance. A relaxed lakeside bike tour with a local Pokhara cyclist who knows the best quiet roads and photo spots.',
    tourStructure: {
      steps: [
        { name: 'Lakeside', label: 'Start Ride' },
        { name: 'Phewa Shore', label: 'Scenic Ride' },
        { name: 'Tea Stop', label: 'Break' },
      ],
    },
    exploration: {
      title: 'How we explore the lakeside by bike',
      description: 'A gentle ride along the lake road with plenty of stops for photos.',
      points: [
        'Lakeside bike ride along Phewa Lake',
        'Quiet roads with mountain views',
        'Local cycling guide',
        'Photo stops and tea break',
      ],
    },
    atmosphere: 'Relaxed and scenic. Suitable for most fitness levels.',
    hiddenGems: 'A quiet lakeside path with mountain views and few visitors.',
    city: 'Pokhara',
    price: 32,
    duration: '3 hours',
    type: 'Bike Tour',
    rating: 4.9,
    reviews: 342,
  },
  {
    id: 113,
    slug: 'pokhara-paragliding',
    title: 'Paragliding over Phewa Lake',
    heroImage:
      'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Ang',
      image: requireGuideById(178).image,
      type: 'Paragliding Pilot',
    },
    guides: [requireGuideById(178), requireGuideById(287)],
    description:
      'Experience the thrill of flying over the beautiful Phewa Lake. Launch from the Sarangkot ridge with a certified pilot and land beside the lake.',
    tourStructure: {
      steps: [
        { name: 'Sarangkot', label: 'Briefing' },
        { name: 'Ridge', label: 'Take Off' },
        { name: 'Lakeside', label: 'Landing' },
      ],
    },
    exploration: {
      title: 'How we fly over Pokhara',
      description: 'A tandem flight with a certified pilot and full safety briefing.',
      points: [
        'Tandem flight over Phewa Lake',
        'Views of the Annapurna range',
        'Certified pilot and safety gear',
        'Photos and video on request',
      ],
    },
    atmosphere: 'Exciting and freeing. The valley looks completely different from the air.',
    hiddenGems: 'The quiet landing field beside the lake, with a view of the mountains.',
    city: 'Pokhara',
    price: 90,
    duration: '3 hours',
    type: 'Adventure',
    rating: 4.9,
    reviews: 350,
  },
  {
    id: 114,
    slug: 'trishuli-river-rafting',
    title: 'Trishuli River Rafting',
    heroImage:
      'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1740&q=80',
    host: {
      name: 'Pasang',
      image: requireGuideById(203).image,
      type: 'The River Guide',
    },
    guides: [requireGuideById(203), requireGuideById(287), requireGuideById(267)],
    description:
      'Ride the rapids of the Trishuli River with a licensed river guide. A full day of white water, calm stretches and riverbank lunch on the road between Pokhara and Kathmandu.',
    tourStructure: {
      steps: [
        { name: 'Put-in Point', label: 'Safety Brief' },
        { name: 'River', label: 'Rapids' },
        { name: 'Riverbank', label: 'Lunch Stop' },
        { name: 'Take-out', label: 'Finish' },
      ],
    },
    exploration: {
      title: 'How we run the river',
      description: 'A guided rafting day for first-timers and experienced paddlers alike.',
      points: [
        'White-water rapids with a licensed guide',
        'Calm stretches with valley views',
        'Helmet, life jacket and paddle provided',
        'Lunch on the riverbank',
      ],
    },
    atmosphere: 'Fun and thrilling. No previous rafting experience is needed.',
    hiddenGems: 'A quiet sandy beach along the river where we stop for lunch.',
    city: 'Pokhara',
    price: 89,
    duration: '1 day',
    type: 'Water Sports',
    rating: 4.7,
    reviews: 378,
  },
];
