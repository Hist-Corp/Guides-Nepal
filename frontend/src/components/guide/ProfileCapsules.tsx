import React from 'react';

interface ProfileCapsulesProps {
  items: string[];
  /** `sm` for editor previews, `lg` for the public profile. */
  size?: 'sm' | 'lg';
}

/** Rounded capsule chips for guide profile lists such as Specialties and Trip Support. */
const ProfileCapsules: React.FC<ProfileCapsulesProps> = ({ items, size = 'lg' }) => {
  if (items.length === 0) return null;
  const chipClass =
    size === 'sm'
      ? 'inline-flex items-center rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm font-medium text-[#213448]'
      : 'inline-flex items-center rounded-full border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-[#213448] sm:px-6 sm:py-3 sm:text-base';

  return (
    <div className={size === 'sm' ? 'flex flex-wrap gap-2' : 'flex flex-wrap gap-3 sm:gap-4'}>
      {items.map((item, index) => (
        <span key={`${item}-${index}`} className={chipClass}>
          {item}
        </span>
      ))}
    </div>
  );
};

export default ProfileCapsules;
