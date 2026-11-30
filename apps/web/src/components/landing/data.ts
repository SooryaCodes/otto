/**
 * Content for the landing page that more than one piece uses: the found
 * pictures and their credits, the team, prices. Every person named in a
 * product fragment is a sample placeholder, as in the fixtures.
 */

export interface Picture {
  src: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  creator: string;
  license: string;
  licenseUrl: string;
  page: string;
}

/** Real photographs of the trade from Wikimedia Commons. None shows Otto's own workshop or people. */
export const pictures = {
  engraving: {
    src: "/landing/goldsmith-engraving-ring-goa.jpg",
    width: 1280,
    height: 720,
    alt: "A goldsmith's hands engraving a gold ring at his bench in Goa",
    title: "Traditional goldsmith engraving a ring, Goa, India",
    creator: "SerChevalerie",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    page: "https://commons.wikimedia.org/wiki/File:Traditional_goldsmith_engraving_a_ring,_Goa,_India.jpg",
  },
  bangles: {
    src: "/landing/bangles-916.jpg",
    width: 1280,
    height: 1158,
    alt: "A stack of 22 karat gold bangles",
    title: "916 Bangles",
    creator: "Sri Veerabadra Jewellers",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    page: "https://commons.wikimedia.org/wiki/File:916_Bangles.jpg",
  },
  tola: {
    src: "/landing/tola-weights-odisha.jpg",
    width: 1280,
    height: 848,
    alt: "Old brass and iron tola weights once used to weigh gold, in a museum in Odisha",
    title: "Tola (traditional measuring weights to weigh gold), Odisha",
    creator: "Subhashish Panigrahi",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    page: "https://commons.wikimedia.org/w/index.php?curid=42390080",
  },
  ringTools: {
    src: "/landing/goldsmith-ring-tools-goa.jpg",
    width: 900,
    height: 1600,
    alt: "A goldsmith's ring mandrel and file on a worn wooden bench",
    title: "Tools of a traditional goldsmith, used to make rings, Goa, India",
    creator: "SerChevalerie",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    page: "https://commons.wikimedia.org/wiki/File:Tools_of_a_traditional_goldsmith,_used_to_make_rings,_Goa,_India.jpg",
  },
  kollam: {
    src: "/landing/goldsmith-kollam.jpg",
    width: 1280,
    height: 720,
    alt: "A goldsmith in Kollam, Kerala, working a piece over a small flame with a blowpipe",
    title: "Indian Goldsmith at work kollam2",
    creator: "Fotokannan",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    page: "https://commons.wikimedia.org/wiki/File:Indian_Goldsmith_at_work_kollam2.jpg",
  },
  tools: {
    src: "/landing/goldsmith-tools-goa.jpg",
    width: 1280,
    height: 720,
    alt: "A drawer of a goldsmith's punches, hammers and brushes",
    title: "Tools of a traditional goldsmith, Goa, India",
    creator: "SerChevalerie",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    page: "https://commons.wikimedia.org/wiki/File:Tools_of_a_traditional_goldsmith,_Goa,_India.jpg",
  },
  margao: {
    src: "/landing/goldsmith-margao-goa.jpg",
    width: 1280,
    height: 720,
    alt: "A goldsmith at his glass-topped bench in Margao, Goa",
    title: "Traditional goldsmith at work in Margao, Goa, India",
    creator: "SerChevalerie",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    page: "https://commons.wikimedia.org/wiki/File:Traditional_goldsmith_at_work_in_Margao,_Goa,_India.jpg",
  },
  scale: {
    src: "/landing/weighing-gold.jpg",
    width: 1280,
    height: 1213,
    alt: "Gold flakes on a small digital scale beside a strip of gold sheet",
    title: "Weighing gold",
    creator: "Mauro Cateb",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    page: "https://commons.wikimedia.org/w/index.php?curid=116198639",
  },
} satisfies Record<string, Picture>;

export const credits: Picture[] = Object.values(pictures);

export const team = ["Soorya Krishna P R", "Jyothis Mariya Joy", "Bharath Krishna A B", "Navami Jith"];

export const repoUrl = "https://github.com/SooryaCodes/otto";
