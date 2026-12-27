export type FontCategory = 'all' | 'sans-serif' | 'serif' | 'display' | 'handwriting' | 'monospace';

export interface GoogleFontEntry {
  family: string;
  category: Exclude<FontCategory, 'all'>;
}

const SANS_SERIF_FONTS = [
  'ABeeZee','Abel','Actor','Advent Pro','Afacad','Albert Sans','Aldrich','Alef','Alegreya Sans','Alegreya Sans SC',
  'Alexandria','Almarai','Alumni Sans','Amiko','Anaheim','Andika','Anek Bangla','Anek Devanagari','Anek Gujarati',
  'Anek Gurmukhi','Anek Kannada','Anek Latin','Anek Malayalam','Anek Odia','Anek Tamil','Anek Telugu','Antonio',
  'Anuphan','Archivo','Archivo Narrow','Arimo','Armata','Arsenal','Arya','Asap','Asap Condensed','Assistant',
  'Athiti','Atkinson Hyperlegible','Average Sans','B612','Bai Jamjuree','Barlow','Barlow Condensed','Barlow Semi Condensed',
  'Basic','Be Vietnam Pro','Belleza','BenchNine','Biryani','Blinker','Bricolage Grotesque','Bubbler One','Cabin',
  'Cabin Condensed','Cagliostro','Cairo','Cambay','Candal','Cantarell','Cantora One','Capriola','Carme','Carrois Gothic',
  'Catamaran','Changa','Chathura','Chivo','Cinzel Decorative','Comfortaa','Commissioner','Convergence','Cormorant Infant',
  'Cuprum','Cutive','DM Sans','Darker Grotesque','Days One','Didact Gothic','Dosis','Duru Sans','Economica','El Messiri',
  'Electrolize','Encode Sans','Encode Sans Condensed','Encode Sans Expanded','Encode Sans Semi Condensed','Englebert',
  'Epilogue','Exo','Exo 2','Fahkwang','Familjen Grotesk','Farro','Federo','Figtree','Fira Sans','Fira Sans Condensed',
  'Fira Sans Extra Condensed','Fjalla One','Francois One','Fredoka','Gafata','Galdeano','Gantari','Gap Sans','Geologica',
  'Geo','Gidugu','Golos Text','Gothic A1','Gotu','Gudea','Hammersmith One','Hanken Grotesk','Harmattan','Heebo',
  'Hind','Hind Guntur','Hind Madurai','Hind Siliguri','Hind Vadodara','Homenaje','Hubballi','IBM Plex Sans',
  'IBM Plex Sans Arabic','IBM Plex Sans Condensed','IBM Plex Sans Devanagari','IBM Plex Sans Hebrew','IBM Plex Sans JP',
  'IBM Plex Sans KR','IBM Plex Sans Thai','Imprima','Inclusive Sans','Inconsolata','Inria Sans','Instrument Sans',
  'Inter','Inter Tight','Istok Web','Jalnan','Jaldi','Jockey One','Josefin Sans','Jost','Jua','Julius Sans One','Jura',
  'K2D','Kalam','Kanit','Kantumruy Pro','Karla','Khand','Khula','Kite One','Kodchasan','KoHo','Konkhmer Sleokchher',
  'Kosugi','Kosugi Maru','Krub','Kufam','Kumbh Sans','Laila','Lalezar','Lato','League Gothic','League Spartan',
  'Lekton','Lexend','Lexend Deca','Lexend Exa','Lexend Giga','Lexend Mega','Lexend Peta','Lexend Tera','Lexend Zetta',
  'Libre Franklin','Livvic','M PLUS 1','M PLUS 1p','M PLUS 2','M PLUS Rounded 1c','Mada','Magra','Mako','Mallanna',
  'Mandali','Manrope','Margarine','Martel Sans','Marvel','Maven Pro','Meera Inimai','Merriweather Sans','Metrophobic',
  'Michroma','Mina','Mitr','Mona Sans','Montserrat','Montserrat Alternates','Moulpali','Mukta','Mukta Mahee','Mukta Malar',
  'Mukta Vaani','Mulish','NTR','Narnoor','News Cycle','Nobile','Noto Sans','Noto Sans Arabic','Noto Sans Bengali',
  'Noto Sans Devanagari','Noto Sans Display','Noto Sans Georgian','Noto Sans Gujarati','Noto Sans Gurmukhi',
  'Noto Sans Hebrew','Noto Sans JP','Noto Sans KR','Noto Sans Kannada','Noto Sans Khmer','Noto Sans Lao',
  'Noto Sans Malayalam','Noto Sans Oriya','Noto Sans SC','Noto Sans Sinhala','Noto Sans TC','Noto Sans Tamil',
  'Noto Sans Telugu','Noto Sans Thai','Numans','Nunito','Nunito Sans','Offside','Onest','Open Sans','Orienta',
  'Oswald','Outfit','Overpass','Oxygen','PT Sans','PT Sans Caption','PT Sans Narrow','Padauk','Palanquin',
  'Palanquin Dark','Pathway Extreme','Pathway Gothic One','Pavanam','Paytone One','Philosopher','Play','Plus Jakarta Sans',
  'Pontano Sans','Poppins','Port Lligat Sans','Pragati Narrow','Prompt','Proza Libre','Public Sans','Puritan','Quantico',
  'Quattrocento Sans','Questrial','Quicksand','Radio Canada','Rajdhani','Raleway','Ramabhadra','Rambla','Readex Pro',
  'Recursive','Red Hat Display','Red Hat Text','Reem Kufi','Rethink Sans','Roboto','Roboto Condensed','Roboto Flex',
  'Ropa Sans','Rosario','Rubik','Ruda','Ruluko','Rum Raisin','Russo One','Saira','Saira Condensed','Saira Extra Condensed',
  'Saira Semi Condensed','Sansation','Sarpanch','Sawarabi Gothic','Scada','Schibsted Grotesk','Secular One','Sen',
  'Seymour One','Shanti','Share','Signika','Signika Negative','Sintony','Six Caps','Smooch Sans','Snippet','Sofia Sans',
  'Sofia Sans Condensed','Sofia Sans Extra Condensed','Sofia Sans Semi Condensed','Sora','Space Grotesk','Spinnaker',
  'Spline Sans','Strait','Stylish','Sulphur Point','Sunflower','Syncopate','Syne','Tajawal','Tauri','Telex',
  'Tenor Sans','Text Me One','Thasadith','Tiro Bangla','Titillium Web','Tomorrow','Truculenta','Ubuntu','Ubuntu Condensed',
  'Ubuntu Sans','Urbanist','Varela','Varela Round','Vazirmatn','Viga','Voltaire','Wix Madefor Display','Wix Madefor Text',
  'Work Sans','Yantramanav','Yanone Kaffeesatz','Ysabeau','Ysabeau Infant','Ysabeau Office','Ysabeau SC','Zen Kaku Gothic Antique',
  'Zen Kaku Gothic New','Zen Maru Gothic','Zeyada','Alata','Alumni Sans Pinstripe','Anta','Arsenica','Beiruti','Bender',
  'Cactus Classical Serif','Carlito','Changa One','DM Mono','Encode Sans SC','Fragment Mono','Gelasio','Geist','Gowun Dodum',
  'Gruppo','Hahmlet','Ibarra Real Nova','Krona One','M PLUS Code Latin','Martian Mono','Mohave','Murecho','Nokora',
  'Noto Sans Mono','Nunito','Overused Grotesk','Parkinsans','Platypi','Reddit Sans','Schibsted Grotesk','Shantell Sans',
  'Signika','Stack Sans','TASA Orbiter','Teachers','Winky Sans','Zalando Sans'
];

const SERIF_FONTS = [
  'Abhaya Libre','Abril Fatface','Adamina','Alegreya','Aleo','Alice','Alike','Alike Angular','Alkalami','Almendra',
  'Amethysta','Amiri','Andada Pro','Antic Didone','Antic Slab','Arapey','Arbutus Slab','Artifika','Arvo','Asar','Asul',
  'Average','BIZ UDPMincho','Baskervville','Bellefair','Bentham','Besley','Bitter','Bodoni Moda','Brawler','Bree Serif',
  'Brygada 1918','Buenard','Caladea','Cambo','Cardo','Castoro','Castoro Titling','Caudex','Cinzel','Copse','Cormorant',
  'Cormorant Garamond','Cormorant SC','Cormorant Unicase','Cormorant Upright','Coustard','Crete Round','Crimson Pro',
  'Crimson Text','Cutive','David Libre','Della Respira','Domine','Donegal One','EB Garamond','Eczar','Enriqueta',
  'Esteban','Fanwood Text','Fauna One','Faustina','Fenix','Fjord One','Frank Ruhl Libre','Fraunces','Gabriela','Gelasio',
  'Gentium Book Plus','Gentium Plus','Glegoo','Goudy Bookletter 1911','Gowun Batang','Gupter','Habibi','Halant',
  'Hepta Slab','Holtwood One SC','IM Fell DW Pica','IM Fell Double Pica','IM Fell English','IM Fell French Canon',
  'IM Fell Great Primer','Ibarra Real Nova','Imbue','Inika','Inknut Antiqua','Inria Serif','Instrument Serif',
  'Italiana','Jacques Francois','Joan','Josefin Slab','Judson','Junge','Kadwa','Kalnia','Kameron','Karma','Kaisei Decol',
  'Kaisei HarunoUmi','Kaisei Opti','Kaisei Tokumin','Kotta One','Kreon','Kurale','Ledger','Libre Baskerville',
  'Libre Bodoni','Libre Caslon Display','Libre Caslon Text','Linden Hill','Literata','Lora','Lustria','Manuale',
  'Marcellus','Marcellus SC','Marko One','Martel','Mate','Mate SC','Merriweather','Montaga','Moul','Newsreader',
  'Noticia Text','Noto Serif','Noto Serif Arabic','Noto Serif Bengali','Noto Serif Devanagari','Noto Serif Display',
  'Noto Serif Georgian','Noto Serif Gujarati','Noto Serif Hebrew','Noto Serif JP','Noto Serif KR','Noto Serif SC',
  'Noto Serif TC','Noto Serif Tamil','Noto Serif Telugu','Noto Serif Thai','Old Standard TT','Oranienbaum','Oleo Script',
  'PT Serif','PT Serif Caption','Parastoo','Passero One','Peddana','Petrona','Piazzolla','Playfair','Playfair Display',
  'Playfair Display SC','Podkova','Poly','Port Lligat Slab','Prata','Pridi','Prociono','Quando','Quattrocento',
  'Radley','Ramaraja','Rasa','Rhodium Libre','Rokkitt','Rosarivo','Rozha One','Rufina','STIX Two Text','Sahitya',
  'Sanchez','Sawarabi Mincho','Scheherazade New','Scope One','Shippori Antique','Shippori Mincho','Slabo 13px',
  'Slabo 27px','Solway','Sorts Mill Goudy','Source Serif 4','Spectral','Spectral SC','Sree Krushnadevaraya','Stoke',
  'Sumana','Sura','Suranna','Sorts Mill Goudy','Taviraj','Texturina','Tienne','Tinos','Tiro Devanagari Hindi',
  'Tiro Garamond','Tiro Kannada','Tiro Malayalam','Tiro Tamil','Tiro Telugu','Trirong','Trykker','Ultra','Unna',
  'Vesper Libre','Vidaloka','Volkhov','Vollkorn','Vollkorn SC','Xanh Mono','Yrsa','Zen Antique','Zen Old Mincho',
  'Zilla Slab','Zilla Slab Highlight','Young Serif','Cormorant','Bodoni Moda SC','Bona Nova','Bona Nova SC',
  'Cactus Classical Serif','Caprasimo','Charis SIL','Chonburi','Cormorant','DM Serif Display','DM Serif Text',
  'Gloock','Golos Text','IBM Plex Serif','Lisu Bosa','Maitree','Marriweather','Mirza','Noto Rashi Hebrew','Ponnala',
  'Red Rose','Roboto Serif','Roboto Slab','Sorts Mill Goudy','Source Serif 4','STIX Two Text','Suravaram','Uchen'
];

const DISPLAY_FONTS = [
  'Abril Fatface','Akronim','Alfa Slab One','Allan','Amarante','Amatic SC','Angkor','Anton','Arbutus','Asset',
  'Astloch','Atma','Audiowide','Autour One','Averia Gruesa Libre','Averia Libre','Averia Sans Libre','Averia Serif Libre',
  'Bagel Fat One','Bahiana','Bahianita','Balsamiq Sans','Bangers','Barriecito','Barrio','Battambang','Baumans',
  'Bebas Neue','Big Shoulders Display','Big Shoulders Inline Display','Big Shoulders Stencil Display','Big Shoulders Text',
  'Bigelow Rules','Bigshot One','Black And White Picture','Black Han Sans','Black Ops One','Boogaloo','Bowlby One',
  'Bowlby One SC','Bruno Ace','Bruno Ace SC','Bungee','Bungee Hairline','Bungee Inline','Bungee Outline','Bungee Shade',
  'Bungee Spice','Butcherman','Cabin Sketch','Caesar Dressing','Calistoga','Carter One','Ceviche One','Chango',
  'Chela One','Chelsea Market','Cherry Bomb One','Cherry Cream Soda','Cherry Swash','Chewy','Chicle','Chonburi',
  'Climate Crisis','Codystar','Coiny','Combo','Comfortaa','Concert One','Contrail One','Corben','Creepster','Croissant One',
  'Cute Font','Danfo','Darumadrop One','Dela Gothic One','Diplomata','Diplomata SC','Do Hyeon','Dokdo','Dongle',
  'DynaPuff','East Sea Dokdo','Eater','Emblema One','Emilys Candy','Erica One','Ewert','Expletus Sans','Fascinate',
  'Fascinate Inline','Faster One','Federant','Finger Paint','Flamenco','Flavors','Fontdiner Swanky','Forum',
  'Freckle Face','Fredericka the Great','Fredoka','Frijole','Fruktur','Fugaz One','Fuggles','GFS Didot','GFS Neohellenic',
  'Gajraj One','Galada','Galindo','Gasoek One','Geostar','Geostar Fill','Germania One','Gochi Hand','Goldman',
  'Gorditas','Graduate','Grandstander','Gravitas One','Grenze','Grenze Gotisch','Gridular','Hanalei','Hanalei Fill',
  'Henny Penny','Honk','Iceberg','Iceland','Irish Grover','Jaro','Jersey 10','Jersey 15','Jersey 20','Jersey 25',
  'Jolly Lodger','Joti One','Kablammo','Kavoon','Keania One','Kelly Slab','Kenia','Knewave','Koulen','Kranky',
  'Kumar One','Kumar One Outline','Lacquer','Lakki Reddy','Lalezar','Lancelot','Lemon','Lilita One','Lily Script One',
  'Limelight','Lobster','Lobster Two','Londrina Outline','Londrina Shadow','Londrina Sketch','Londrina Solid','Love Ya Like A Sister',
  'Luckiest Guy','Macondo','Macondo Swash Caps','Maiden Orange','Margarine','Matemasie','McLaren','MedievalSharp',
  'Medula One','Megrim','Metal Mania','Milonga','Miltonian','Miltonian Tattoo','Miniver','Mirza','Modak','Modern Antiqua',
  'Mogra','Monofett','Monoton','Moul','Mountains of Christmas','Mystery Quest','Nabla','New Rocker','New Tegomin',
  'Nixie One','Nosifer','Notable','Nova Cut','Nova Flat','Nova Oval','Nova Round','Nova Script','Nova Slim','Nova Square',
  'Odor Mean Chey','Oleo Script Swash Caps','Oregano','Original Surf','Overlock','Overlock SC','Oi','Palette Matte',
  'Pangolin','Paprika','Passero One','Passion One','Pattaya','Peralta','Permanent Marker','Piedra','Pirata One',
  'Plaster','Playball','Playwrite US Modern','Poetsen One','Poller One','Poor Story','Potta One','Press Start 2P',
  'Prosto One','Purple Purse','Racing Sans One','Rampart One','Ranchers','Ravi Prakash','Revalia','Ribeye','Ribeye Marrow',
  'Righteous','Risque','Road Rage','Rowdies','Rubik Beastly','Rubik Bubbles','Rubik Burned','Rubik Distressed',
  'Rubik Doodle Shadow','Rubik Glitch','Rubik Iso','Rubik Marker Hatch','Rubik Maze','Rubik Microbe','Rubik Mono One',
  'Rubik Moonrocks','Rubik Pixels','Rubik Puddles','Rubik Scribble','Rubik Spray Paint','Rubik Storm','Rubik Vinyl',
  'Rubik Wet Paint','Rye','Salsa','Sancreek','Sansita','Sansita Swashed','Sarina','Schoolbell','Seaweed Script',
  'Sevillana','Shojumaru','Short Stack','Shrikhand','Sigmar','Sigmar One','Silkscreen','Single Day','Sirin Stencil',
  'Skranji','Slackey','Smokum','Smythe','Sniglet','Snowburst One','Sofadi One','Sonsie One','Special Elite','Spicy Rice',
  'Squada One','Staatliches','Stalinist One','Stardos Stencil','Stint Ultra Condensed','Stint Ultra Expanded','Supermercado One',
  'Syne Mono','Syne Tactile','Tilt Neon','Tilt Prism','Tilt Warp','Titan One','Trade Winds','Train One','Trochut',
  'Uncial Antiqua','Underdog','Unica One','UnifrakturCook','UnifrakturMaguntia','Vampiro One','Vast Shadow','Voces',
  'Wallpoet','Warnes','Wellfleet','Wendy One','Workbench','Yatra One','Yeon Sung','Yeseva One','Zen Dots','Zhi Mang Xing',
  'Agbalumo','Alkatra','Asset','Atomic Age','Averia Serif Libre','Bacasime Antique','Baskervville SC','Belanosima',
  'Bungee Tint','Doto','Foldit','Ga Maamli','Jacquard 12','Jacquard 24','Kalnia Glaze','Micro 5','Pixelify Sans',
  'Protest Guerrilla','Protest Revolution','Protest Riot','Protest Strike','Tac One','Tiny5','Tourney','Yarndings 12'
];

const HANDWRITING_FONTS = [
  'Aguafina Script','Alex Brush','Allison','Allura','Annie Use Your Telescope','Architects Daughter','Are You Serious',
  'Arizonia','Babylonica','Bad Script','Ballet','Beau Rivage','Berkshire Swash','Beth Ellen','Bilbo','Bilbo Swash Caps',
  'Birthstone','Birthstone Bounce','Bonheur Royale','Butterfly Kids','Calligraffitti','Caramel','Carattere','Caveat',
  'Caveat Brush','Cedarville Cursive','Charm','Charmonman','Cherish','Clicker Script','Coming Soon','Comforter',
  'Comforter Brush','Condiment','Cookie','Corinthia','Courgette','Covered By Your Grace','Crafty Girls','Damion',
  'Dancing Script','Dawning of a New Day','Dekko','Delicious Handrawn','Delius','Delius Swash Caps','Delius Unicase',
  'Devonshire','Dr Sugiyama','Eagle Lake','Engagement','Ephesis','Estonia','Euphoria Script','Explora','Felipa',
  'Fleur De Leigh','Flow Block','Flow Circular','Flow Rounded','Fondamento','Fuzzy Bubbles','Gamja Flower','Give You Glory',
  'Gloria Hallelujah','Gochi Hand','Grand Hotel','Grape Nuts','Great Vibes','Grechen Fuemen','Grey Qo','Gwendolyn',
  'Handlee','Herr Von Muellerhoff','Hi Melody','Homemade Apple','Hurricane','Indie Flower','Ingrid Darling','Inspiration',
  'Island Moments','Italianno','Jim Nightshade','Julee','Just Another Hand','Just Me Again Down Here','Kalam',
  'Kaushan Script','Kolker Brush','Kristi','La Belle Aurore','Lavishly Yours','League Script','Leckerli One',
  'Licorice','Liu Jian Mao Cao','Long Cang','Love Light','Loved by the King','Lovers Quarrel','Lugrasimo','Luxurious Script',
  'Ma Shan Zheng','Mali','Marck Script','Mea Culpa','Meddon','Meow Script','Merienda','Mervale Script','Miss Fajardose',
  'Monsieur La Doulaise','MonteCarlo','Montez','Moon Dance','Mr Bedfort','Mr Dafoe','Mr De Haviland','Mrs Saint Delafield',
  'Mrs Sheppards','Ms Madi','My Soul','Mynerve','Nanum Brush Script','Nanum Pen Script','Neonderthaw','Niconne',
  'Norican','Nothing You Could Do','Ole','Oooh Baby','Over the Rainbow','Pacifico','Parisienne','Passions Conflict',
  'Patrick Hand','Patrick Hand SC','Permanent Marker','Petemoss','Petit Formal Script','Pinyon Script','Playpen Sans',
  'Praise','Princess Sofia','Pupcat','Qwigley','Qwitcher Grypen','Rancho','Redressed','Reenie Beanie','Rock Salt',
  'Romanesco','Rouge Script','Royalty','Ruthie','Sacramento','Satisfy','Send Flowers','Shadows Into Light',
  'Shadows Into Light Two','Shalimar','Smooch','Sofia','Splash','Square Peg','Sriracha','Stalemate','Style Script',
  'Sue Ellen Francisco','Sunshiney','Swanky and Moo Moo','Tangerine','Tapestry','The Girl Next Door','The Nautigal',
  'Tillana','Twinkle Star','Updock','Vujahday Script','Waiting for the Sunrise','Walter Turncoat','Water Brush',
  'Waterfall','Whisper','WindSong','Yellowtail','Yesteryear','Zeyada','Cedarville Cursive','Caveat','Dancing Script',
  'Edu AU VIC WA NT Hand','Edu NSW ACT Foundation','Edu QLD Beginner','Edu SA Beginner','Edu TAS Beginner','Edu VIC WA NT Beginner',
  'Freeman','Gelasio','Playwrite AT','Playwrite BE VLG','Playwrite BR','Playwrite CA','Playwrite DE Grund','Playwrite ES',
  'Playwrite FR Moderne','Playwrite GB S','Playwrite IN','Playwrite IT Moderna','Playwrite MX','Playwrite NL','Playwrite US Trad'
];

const MONOSPACE_FONTS = [
  'Anonymous Pro','Azeret Mono','B612 Mono','Chivo Mono','Courier Prime','Cousine','Cutive Mono','DM Mono',
  'Fira Code','Fira Mono','Fragment Mono','Geist Mono','IBM Plex Mono','Inconsolata','JetBrains Mono','Kode Mono',
  'Lekton','Major Mono Display','Martian Mono','Nanum Gothic Coding','Noto Sans Mono','Nova Mono','Overpass Mono',
  'Oxygen Mono','PT Mono','Red Hat Mono','Roboto Mono','Share Tech Mono','Sometype Mono','Source Code Pro',
  'Space Mono','Spline Sans Mono','Syne Mono','Ubuntu Mono','Ubuntu Sans Mono','Victor Mono','VT323','Xanh Mono'
];

// Deduplicate while preserving primary category order
function buildCatalog(): GoogleFontEntry[] {
  const seen = new Set<string>();
  const result: GoogleFontEntry[] = [];

  const groups: Array<[string[], Exclude<FontCategory, 'all'>]> = [
    [SANS_SERIF_FONTS, 'sans-serif'],
    [SERIF_FONTS, 'serif'],
    [DISPLAY_FONTS, 'display'],
    [HANDWRITING_FONTS, 'handwriting'],
    [MONOSPACE_FONTS, 'monospace'],
  ];

  for (const [list, category] of groups) {
    for (const raw of list) {
      const family = raw.trim();
      if (!family || seen.has(family.toLowerCase())) continue;
      seen.add(family.toLowerCase());
      result.push({ family, category });
    }
  }

  return result.sort((a, b) => a.family.localeCompare(b.family));
}

export const GOOGLE_FONTS: GoogleFontEntry[] = buildCatalog();

const loadedFonts = new Set<string>(['Plus Jakarta Sans', 'IBM Plex Mono']);
const pendingLoads = new Map<string, Promise<void>>();

/**
 * Dynamically loads a Google Font stylesheet and resolves once ready for DOM or Canvas rendering.
 */
export function loadGoogleFont(family: string, weight: string | number = 400): Promise<void> {
  const clean = family.trim();
  if (!clean) return Promise.resolve();
  const numericWeight = Math.min(900, Math.max(100, Math.round((Number(weight) || 400) / 100) * 100));
  const cacheKey = `${clean}:${numericWeight}`;
  if (loadedFonts.has(cacheKey)) return Promise.resolve();
  if (pendingLoads.has(cacheKey)) return pendingLoads.get(cacheKey)!;

  const promise = new Promise<void>((resolve) => {
    const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
    const linkId = `gf-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700&display=swap`;
      link.onerror = () => {
        const fallbackLink = document.createElement('link');
        fallbackLink.rel = 'stylesheet';
        fallbackLink.href = `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`;
        document.head.appendChild(fallbackLink);
        loadedFonts.add(clean);
        loadedFonts.add(cacheKey);
        resolve();
      };
      document.head.appendChild(link);
    }

    const fallbackTimer = window.setTimeout(() => {
      loadedFonts.add(clean);
      loadedFonts.add(cacheKey);
      resolve();
    }, 1800);

    if (document.fonts && typeof document.fonts.load === 'function') {
      document.fonts
        .load(`${numericWeight} 18px "${clean}"`)
        .catch(() => undefined)
        .finally(() => {
          window.clearTimeout(fallbackTimer);
          loadedFonts.add(clean);
          loadedFonts.add(cacheKey);
          resolve();
        });
    } else {
      window.clearTimeout(fallbackTimer);
      loadedFonts.add(clean);
      loadedFonts.add(cacheKey);
      resolve();
    }
  });

  pendingLoads.set(cacheKey, promise);
  return promise;
}
