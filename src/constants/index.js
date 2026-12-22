export const CAROUSEL_CONFIG = {
  AUTO_SLIDE_INTERVAL: 5000,
  TRANSITION_DURATION: 1000
};

// Trip photos on the main page. Caption: "<place>, <year>" on the right, under the photo.
export const BANNER_EVENTS = [
  {
    id: 'dis2024',
    year: 2024,
    location: 'Copenhagen, Denmark',
    slides: Array.from({ length: 7 }, (_, index) => `${process.env.PUBLIC_URL}/images/banner/dis2024/img${index + 1}.webp`)
  },
  {
    id: 'facct2025',
    year: 2025,
    location: 'Athens, Greece',
    slides: Array.from({ length: 6 }, (_, index) => `${process.env.PUBLIC_URL}/images/banner/facct2025/img${index + 1}.webp`)
  }
];

export const BANNER_IMAGES = BANNER_EVENTS.flatMap(event => event.slides);

export const NAVIGATION_LINKS = [
  { href: '#about', text: 'About Me' },
  { href: '#projects', text: 'Projects' },
  { href: '#publications', text: 'Publications' }
];
