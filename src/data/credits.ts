/**
 * Photo credits for the sample covers shipped with CreateForge.
 * All photos are real, human-made work used under free licenses.
 * Replace a photo when a real creator uploads their own cover.
 */
export interface PhotoCredit {
  file: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
}

export const PHOTO_CREDITS: PhotoCredit[] = [
  {
    file: 'hero.jpg',
    title: 'Pingxi Sky Lantern Festival 2014 in Taiwan',
    author: 'Jirka Matousek',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://www.flickr.com/photos/28415633@N00/12431700824',
  },
  {
    file: 'lantern.jpg',
    title: 'Forest Hills Lantern Festival',
    author: 'liza31337',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://www.flickr.com/photos/85763206@N00/3858541098',
  },
  {
    file: 'neon.jpg',
    title: 'Neon Clutter',
    author: 'laszlo-photo',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://www.flickr.com/photos/40467171@N00/391656842',
  },
  {
    file: 'garden.jpg',
    title: 'Hot Chocolate. Rose.',
    author: 'Bernard Spragg',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://www.flickr.com/photos/88123769@N02/8098196700',
  },
  {
    file: 'race.jpg',
    title: 'Dakar 2014 - Bite my MINI dust (Poland)',
    author: 'Sports Cars Fan',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://www.flickr.com/photos/114082686@N08/20219311304',
  },
  {
    file: 'pottery.jpg',
    title: "Potter's Hands",
    author: 'Walt Stoneburner',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://www.flickr.com/photos/8404611@N06/5745387762',
  },
  {
    file: 'noir.jpg',
    title: 'Rain bokeh',
    author: 'freestocks.org',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://www.flickr.com/photos/135396164@N05/35715398005',
  },
  {
    file: 'comic.jpg',
    title: 'Planet Comics 57 (Fiction House, 1948) cover',
    author: 'Joe Doolin and John Celardo',
    license: 'Public domain',
    licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Planet_Comics_57.jpg',
  },
];
