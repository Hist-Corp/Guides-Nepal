import { Utensils, Landmark, Mountain, Soup, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../common/Button';
import { SafeImage } from '../common/SafeImage';
import { Reveal } from '../common/Reveal';
import { NEPAL_IMAGES } from '../../data/images';

const categories = [
  {
    id: 1,
    title: 'Food tours',
    icon: <Utensils className="w-6 h-6 text-white" />,
    image: NEPAL_IMAGES.momos,
    description: 'Taste the local culture',
    path: '/food-tours',
  },
  {
    id: 2,
    title: 'Cultural tours',
    icon: <Landmark className="w-6 h-6 text-white" />,
    image: NEPAL_IMAGES.heritage,
    description: 'Discover history & heritage',
    path: '/cultural-tours',
  },
  {
    id: 3,
    title: 'Outdoor activities',
    icon: <Mountain className="w-6 h-6 text-white" />,
    image: NEPAL_IMAGES.trekking,
    description: 'Explore nature & adventure',
    path: '/outdoor-activities',
  },
  {
    id: 4,
    title: 'Cooking classes',
    icon: <Soup className="w-6 h-6 text-white" />,
    image: NEPAL_IMAGES.cookingClass,
    description: 'Learn to cook local dishes',
    path: '/cooking-classes',
  },
];

import { useCmsSection } from '../../hooks/useCms';
import { linkifyCategories, cmsBackground } from '../../utils/cmsText';

export const CategoryGrid: React.FC = () => {
  const cmsCat = useCmsSection('home', 'home-categories');
  return (
    <section
      data-cms-id="home-categories"
      data-cms-label="Categories"
      className="py-16 bg-white"
      style={cmsBackground(cmsCat?.style, '#ffffff')}
    >
      <div className="container mx-auto px-4">
        <Reveal variant="down" className="text-center mb-10">
          <h2 className="text-xl font-bold text-brand-yellow mb-2 uppercase tracking-wide">
            {cmsCat?.content?.heading ? (
              linkifyCategories(cmsCat.content.heading)
            ) : (
              <>
                <Link to="/most-popular">Most Popular</Link>.{' '}
                <Link to="/most-delicious">Most Delicious</Link>.
              </>
            )}
          </h2>
          <h3 className="text-3xl font-bold text-slate-800">
            {cmsCat?.content?.subtitle ? (
              linkifyCategories(cmsCat.content.subtitle)
            ) : (
              <Link to="/real-good-travel">Real-Good Travel.</Link>
            )}
          </h3>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {categories.map((cat, index) => (
            <Reveal key={cat.id} variant="pop" delay={index * 90}>
              <Link
                to={cat.path}
                className="group relative rounded-2xl overflow-hidden h-96 block transition-all duration-500 ease-out hover:-translate-y-4 hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.18)] hover:border hover:border-brand-yellow/40 border border-transparent"
              >
                <SafeImage
                  src={cat.image}
                  alt={cat.title}
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-transparent z-10" />
                <div className="absolute bottom-8 left-0 right-0 text-center px-6 z-20">
                  <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-md rounded-full px-4 py-2 mb-4 transition-all duration-300 group-hover:bg-white/30 group-hover:scale-105 border border-white/20">
                    {cat.icon}
                  </div>
                  <h3 className="text-white font-bold text-xl mb-2 tracking-tight drop-shadow-sm">
                    {cat.title}
                  </h3>
                  <p className="text-white/90 text-sm mb-6 drop-shadow-sm">{cat.description}</p>
                  <Button
                    variant="accent"
                    size="md"
                    fullWidth
                    className="bg-brand-yellow text-slate-900 hover:bg-[#ffba0a] border-none font-bold text-sm py-3.5 px-8 rounded-full shadow-lg hover:shadow-xl hover:-translate-y-2 transition-all duration-300 flex items-center justify-center gap-2"
                  >
                    Explore{' '}
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

export default CategoryGrid;
