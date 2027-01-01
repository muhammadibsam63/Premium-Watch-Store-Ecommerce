import { User, Category, Collection, Product, CustomizerOption, Banner, Page, BlogPost, StoreSettings, Coupon, Media, EmailLog } from '../models/index.js';
import { img, slugify } from '../utils/utils.js';
// hashPassword is imported dynamically in ensureSeed: a static import pulls
// next/headers (via lib/auth.js) and makes this module unimportable from
// plain Node scripts (scripts/test-catalogue.mjs, scripts/seed-catalogue.mjs).

const IMGS = {
  chronoBlue: '1523170335258-f5ed11844a49', steelGrey: '1547996160-81dfa63595aa',
  creamChrono: '1524805444758-089113d48a6d', roseCream: '1522312346375-d1a52e2b99b3',
  blackMesh: '1434056886845-dac89ffe9b56', whiteMin: '1524592094714-0f0654e20314',
  skeleton: '1614164185128-e4ec99c436d7', bronze: '1622434641406-a158123450f9',
  steelBlack: '1587836374828-4dbafa94cf0e', diver: '1594534475808-b18fc33b045e',
  tanRock: '1495856458515-0637185db551', greenNato: '1508057198894-247b23fe5ade',
  pocket: '1509048191080-d2984bad6ae5', sunset: '1533139502658-0198f920d8e8',
  whiteChrono: '1539874754764-5a96559165b0', blackLeather: '1612817159949-195b6eb9e31a',
  blueLeather: '1619134778706-7015533a6150', smallBrown: '1518131672697-613becd4fab5',
  goldDate: '1600003014755-ba31aa59c4b6',
};
export { IMGS };

const CATEGORIES = [
  ['Men\'s Watches','mens-watches'],['Women\'s Watches','womens-watches'],['Automatic Watches','automatic-watches'],
  ['Mechanical Watches','mechanical-watches'],['Chronograph','chronograph'],['Minimalist','minimalist'],
  ['Sport','sport'],['Classic','classic'],['Titanium','titanium'],['Gold Edition','gold-edition'],
  ['Limited Edition','limited-edition'],['Everyday Watches','everyday-watches'],
  // Catalogue expansion (2026-12-30): 'sport' is the existing Sports category;
  // these four are genuinely new. Gold-Tone is distinct from Gold Edition.
  ['Dress Watches','dress-watches'],['Leather Strap','leather-strap'],
  ['Stainless Steel','stainless-steel'],['Gold-Tone','gold-tone'],
];
const COLLECTIONS = [
  { name:'Emerald Royal', slug:'emerald-royal', tagline:'The signature of the house', image:'/images/hero-emerald.webp', featured:true,
    description:'Deep emerald tones, champagne gold details and sculpted cases — the definitive AUREVÉ expression.' },
  { name:'Heritage Classics', slug:'heritage', tagline:'Classical forms, modern hearts', image:'/images/pocket.jpg', featured:true,
    description:'Pocket-watch romance and mid-century proportions, rebuilt with contemporary movements.' },
  { name:'Chronograph Atelier', slug:'chronograph-atelier', tagline:'Measured in moments', image:'/images/chronoBlue.jpg', featured:true,
    description:'Precision chronographs with layered dials and instrument-grade finishing.' },
  { name:'Minimalist', slug:'minimalist', tagline:'Quietly composed', image:'/images/whiteMin.jpg', featured:true,
    description:'Clean dials, honest materials and quiet confidence for every day.' },
  { name:'Limited Editions', slug:'limited-editions', tagline:'Numbered. Finite. Yours.', image:'/images/gilt-skeleton-chronograph-43.jpg', featured:false,
    description:'Small numbered runs from the atelier. When a reference closes, it does not return.' },
  { name:'Nocturne Collection', slug:'nocturne', tagline:'Composed after dark', image:'/images/obsidian-skeleton-chronograph.jpg', featured:true,
    description:'Black dials, matte cases and low-light legibility — AUREVÉ references designed for the hours after midnight.' },
  { name:'Sovereign Series', slug:'sovereign-series', tagline:'The flagship silhouette', image:'/images/goldDate.jpg', featured:true,
    description:'Steel bracelets, sunburst dials and automatic movements: the Sovereign Series is the house flagship line.' },
];

// name, imgKey, price, sale, cats, collection, gender, movement, caseMat, size, dial, strapMat, strapColor, water, stock, flags
const P = [
 ['Sovereign Chronograph 42','chronoBlue',485000,425000,['mens-watches','chronograph','automatic-watches'],'chronograph-atelier','men','Automatic chronograph','Stainless steel','42mm','Midnight blue','Stainless steel','Silver','100m',14,{featured:1,bestseller:1}],
 ['Emerald Royal Automatic','heroEmerald',620000,null,['mens-watches','automatic-watches','classic'],'emerald-royal','men','Automatic','Stainless steel','40mm','Emerald green','Stainless steel','Silver','100m',9,{featured:1,bestseller:1}],
 ['Atelier Cream Chronograph','creamChrono',395000,345000,['mens-watches','chronograph','classic'],'chronograph-atelier','men','Quartz chronograph','Rose gold-tone steel','41mm','Ivory cream','Leather','Cognac brown','50m',18,{featured:1}],
 ['Rose Aurore 36','roseCream',285000,null,['womens-watches','classic','everyday-watches'],'heritage','women','Quartz','Rose gold-tone steel','36mm','Blush ivory','Stainless steel','Rose gold','30m',22,{featured:1,newArrival:1}],
 ['Noir Minimalist Mesh','blackMesh',165000,139000,['minimalist','everyday-watches','mens-watches'],'minimalist','unisex','Quartz','Black-coated steel','40mm','Matte black','Mesh steel','Black','30m',35,{bestseller:1}],
 ['Ivory Minimalist 38','whiteMin',145000,null,['minimalist','womens-watches','everyday-watches'],'minimalist','women','Quartz','Polished steel','38mm','Ivory white','Leather','Sand','30m',28,{newArrival:1}],
 ['Skeleton Royale Limited','skeleton',890000,null,['limited-edition','mechanical-watches','mens-watches'],'limited-editions','men','Manual mechanical','Black-coated steel','43mm','Skeleton','Rubber','Black','50m',4,{featured:1,limited:1}],
 ['Bronze Heritage Chronograph','bronze',445000,399000,['chronograph','classic','mens-watches','automatic-watches'],'heritage','men','Automatic chronograph','Bronze-tone steel','42mm','Espresso brown','Leather','Dark brown','50m',11,{bestseller:1}],
 ['Abyss Diver Automatic','diver',540000,null,['sport','automatic-watches','mens-watches','titanium'],'emerald-royal','men','Automatic','Titanium','42mm','Abyss black','Titanium','Silver','300m',8,{featured:1,newArrival:1}],
 ['Summit Field Watch','tanRock',195000,null,['sport','everyday-watches','mens-watches'],'minimalist','men','Quartz','Brushed steel','40mm','Slate','Leather','Tan','100m',26,{}],
 ['Verdant Nato Classic','greenNato',175000,149000,['classic','everyday-watches','minimalist'],'heritage','unisex','Quartz','Polished steel','39mm','Charcoal','NATO fabric','Emerald green','50m',31,{newArrival:1}],
 ['Heritage Pocket Watch','pocket',225000,null,['classic','mechanical-watches','limited-edition'],'heritage','unisex','Manual mechanical','Polished steel','48mm','Porcelain white','Chain','Silver','Splash resistant',7,{limited:1}],
 ['Solstice Automatic','sunset',365000,null,['automatic-watches','sport','mens-watches'],'emerald-royal','men','Automatic','Stainless steel','41mm','Dusk blue','Rubber','Black','100m',13,{newArrival:1}],
 ['Velocity White Chronograph','whiteChrono',425000,375000,['chronograph','sport','mens-watches'],'chronograph-atelier','men','Quartz chronograph','Stainless steel','43mm','Racing white','Stainless steel','Silver','100m',16,{bestseller:1}],
 ['Nocturne Leather Automatic','blackLeather',465000,null,['automatic-watches','classic','mens-watches'],'emerald-royal','men','Automatic','Stainless steel','40mm','Nocturne black','Leather','Black','50m',10,{featured:1}],
 ['Azure Dress Watch','blueLeather',315000,275000,['classic','mens-watches','everyday-watches'],'heritage','men','Quartz','Gold-tone steel','40mm','Azure blue','Leather','Navy','30m',19,{}],
 ['Petite Aurore 32','smallBrown',155000,null,['womens-watches','minimalist','everyday-watches'],'minimalist','women','Quartz','Polished steel','32mm','Soft white','Leather','Chestnut','30m',24,{newArrival:1}],
 ['Gold Sovereign Date','goldDate',745000,null,['gold-edition','automatic-watches','classic','mens-watches','limited-edition'],'emerald-royal','men','Automatic','Gold-tone steel','41mm','Champagne','Gold-tone steel','Gold','100m',6,{featured:1,limited:1}],
];


// ── Catalogue expansion (2026-12-30): 63 additional references ──
// Photography: Pexels stock (free licence), one distinct unbranded photo per
// product, cropped 800x920 in public/images/. Specs below describe the watch
// in its own photograph (dial/case/strap colours matched visually); no
// external certifications are claimed. Schema note: Product has no tags/
// badges/spec-object field, so badges+tags are carried in seoDescription and
// full specifications in the spec fields + description (see README).
// name, imageFile, price, sale, cats, collection, gender, movement, caseMat,
// size, dial, strapMat, strapColor, water, stock, flags, designHook
const EXTRA_P = [
  ["Heritage Ivory Petite 34", "heritage-ivory-petite-34.jpg", 185000, null, ["classic", "dress-watches"], "heritage", "unisex", "Manual mechanical", "Gold-tone steel", "34mm", "Ivory cream", "Leather", "Dark brown", "30m", 16, {"newArrival": 1}, "a small mid-century proportion with a warm cream face and stitched strap, made for quiet formal days"],
  ["Argent Hunter Pocket Watch", "argent-hunter-pocket-watch.jpg", 245000, null, ["classic", "limited-edition"], "heritage", "unisex", "Manual mechanical", "Polished steel", "48mm", "Porcelain white", "Chain", "Silver", "Splash resistant", 6, {"limited": 1}, "a hunter-case pocket reference with a bright porcelain-style face and a chain meant to be carried, not stored"],
  ["Aurore Mesh Blanc 36", "aurore-mesh-blanc-36.jpg", 165000, null, ["minimalist", "dress-watches"], "minimalist", "women", "Quartz", "Polished steel", "36mm", "Ivory white", "Mesh steel", "Silver", "30m", 30, {"bestseller": 1}, "a soft ivory dial against knitwear tones, with a fine mesh bracelet that sits like jewellery"],
  ["Open-Heart Atelier 42", "open-heart-atelier-42.jpg", 520000, null, ["mechanical-watches", "sport"], "limited-editions", "men", "Automatic", "Stainless steel", "42mm", "Open-heart silver", "Rubber", "Black", "100m", 9, {"featured": 1}, "an exposed balance aperture framed in brushed steel, built for owners who like to watch the movement breathe"],
  ["Rosée Floral 34", "rosee-floral-34.jpg", 265000, null, ["classic", "dress-watches"], "heritage", "women", "Quartz", "Rose gold-tone steel", "34mm", "Blush rose", "Stainless steel", "Rose gold", "30m", 20, {"newArrival": 1}, "a blush dial with a delicate floral relief and a rose-gold bracelet that catches evening light"],
  ["Gilded Roman Pocket Watch", "gilded-roman-pocket-watch.jpg", 275000, null, ["classic", "limited-edition", "gold-edition"], "heritage", "unisex", "Manual mechanical", "Gold-tone steel", "47mm", "Ivory white", "Chain", "Gold", "Splash resistant", 5, {"limited": 1}, "Roman numerals, a gilt hunter lid and the slow ritual of winding by hand each morning"],
  ["Verdant Sovereign 40", "verdant-sovereign-40.jpg", 585000, null, ["classic", "dress-watches"], "emerald-royal", "men", "Automatic", "Gold-tone steel", "40mm", "Emerald green", "Stainless steel", "Gold", "100m", 8, {"featured": 1, "bestseller": 1}, "deep emerald lacquer under champagne-gold indices, photographed among leaves but composed for the boardroom"],
  ["Nocturne Matte 40", "nocturne-matte-40.jpg", 155000, 139000, ["minimalist", "everyday-watches"], "nocturne", "unisex", "Quartz", "Black-coated steel", "40mm", "Matte black", "Mesh steel", "Black", "30m", 34, {"bestseller": 1}, "a matte black dial with almost nothing on it — the Nocturne idea reduced to two hands and shadow"],
  ["Skeleton Pocket Royale", "skeleton-pocket-royale.jpg", 495000, null, ["limited-edition", "mechanical-watches"], "limited-editions", "unisex", "Manual mechanical", "Gold-tone steel", "48mm", "Skeleton ivory", "Chain", "Gold", "Splash resistant", 4, {"limited": 1, "featured": 1}, "a skeletonised pocket movement behind Roman numerals, numbered in a small atelier run"],
  ["Ivory Rosewood 38", "ivory-rosewood-38.jpg", 175000, null, ["minimalist", "dress-watches"], "minimalist", "women", "Quartz", "Rose gold-tone steel", "38mm", "Ivory white", "Leather", "Cognac brown", "30m", 26, {}, "rose-gold warmth over ivory, paired with cognac leather that deepens with wear"],
  ["Noir Sovereign Chronograph", "noir-sovereign-chronograph.jpg", 465000, null, ["chronograph", "dress-watches"], "nocturne", "men", "Automatic chronograph", "Stainless steel", "42mm", "Nocturne black", "Stainless steel", "Silver", "100m", 12, {"featured": 1}, "a black three-register chronograph cut for tailored cuffs, with steel links polished on the bevel"],
  ["Azure Mesh Atelier 40", "azure-mesh-atelier-40.jpg", 295000, 265000, ["minimalist", "everyday-watches"], "sovereign-series", "men", "Automatic", "Stainless steel", "40mm", "Midnight blue", "Mesh steel", "Silver", "50m", 18, {}, "a midnight-blue sunburst on fine Milanese mesh, laid out like an instrument on the atelier bench"],
  ["Teal Velocity Chronograph", "teal-velocity-chronograph.jpg", 435000, null, ["chronograph", "sport"], "chronograph-atelier", "men", "Quartz chronograph", "Black-coated steel", "43mm", "Teal black", "Stainless steel", "Black", "100m", 15, {"bestseller": 1}, "teal subdials over black, a tachymeter spirit and a bracelet built for daily speed"],
  ["Obsidian Skeleton Chronograph", "obsidian-skeleton-chronograph.jpg", 565000, null, ["chronograph", "mechanical-watches"], "nocturne", "men", "Automatic chronograph", "Black-coated steel", "42mm", "Skeleton black", "Leather", "Dark brown", "50m", 7, {"featured": 1}, "gilt gears visible through a black skeleton dial, softened by a worn-in brown leather strap"],
  ["Eclipse Minimalist 38", "eclipse-minimalist-38.jpg", 145000, null, ["minimalist", "everyday-watches"], "nocturne", "unisex", "Quartz", "Black-coated steel", "38mm", "Matte black", "Leather", "Black", "30m", 38, {}, "a studio-clean black reference with slim batons and no date window to break the symmetry"],
  ["Argent Chain Pocket Watch", "argent-chain-pocket-watch.jpg", 235000, null, ["classic", "mechanical-watches"], "heritage", "unisex", "Manual mechanical", "Polished steel", "46mm", "Porcelain white", "Chain", "Silver", "Splash resistant", 8, {}, "a silver pocket watch with a small-seconds subdial and a chain that drapes like a waistcoat line"],
  ["Rose Aurore Bracelet 32", "rose-aurore-bracelet-32.jpg", 245000, null, ["classic", "dress-watches"], "heritage", "women", "Quartz", "Rose gold-tone steel", "32mm", "Blush ivory", "Stainless steel", "Rose gold", "30m", 22, {"newArrival": 1}, "a petite rose-gold bracelet watch with a pale dial, sized for slender wrists and stacked bangles"],
  ["Héritage Silver Bracelet 38", "heritage-silver-bracelet-38.jpg", 385000, null, ["classic", "everyday-watches"], "sovereign-series", "unisex", "Automatic", "Stainless steel", "38mm", "Silver white", "Stainless steel", "Silver", "100m", 17, {}, "a silver-white automatic on a two-tone link bracelet, understated enough for knitwear and tailoring alike"],
  ["Summit Diver Steel 42", "summit-diver-steel-42.jpg", 475000, null, ["sport"], "sovereign-series", "men", "Automatic", "Stainless steel", "42mm", "Abyss black", "Stainless steel", "Silver", "300m", 11, {"newArrival": 1}, "a steel diver taken to the ridge line — rotating bezel, luminous plots and a case sealed for depth"],
  ["Cognac Heritage 39", "cognac-heritage-39.jpg", 255000, 225000, ["classic", "dress-watches"], "heritage", "men", "Automatic", "Bronze-tone steel", "39mm", "Cognac brown", "Leather", "Tan", "50m", 19, {}, "a cognac-brown dial that reads like aged leather, on a tan strap with contrast stitching"],
  ["Emerald Nocturne 40", "emerald-nocturne-40.jpg", 545000, null, ["classic", "dress-watches"], "emerald-royal", "men", "Automatic", "Stainless steel", "40mm", "Emerald green", "Stainless steel", "Silver", "100m", 9, {"featured": 1}, "emerald lacquer emerging from a dark cuff — the house colour worn after dark"],
  ["Sapphire Sovereign 41", "sapphire-sovereign-41.jpg", 525000, null, ["classic"], "sovereign-series", "men", "Automatic", "Stainless steel", "41mm", "Sapphire blue", "Stainless steel", "Silver", "100m", 13, {"bestseller": 1}, "a sapphire-blue sunburst with applied batons and a bracelet that alternates brush and polish"],
  ["Ivory Field Minimalist 39", "ivory-field-minimalist-39.jpg", 165000, null, ["minimalist", "sport", "everyday-watches"], "minimalist", "unisex", "Quartz", "Brushed steel", "39mm", "Ivory white", "Leather", "Tan", "100m", 28, {}, "a field-ready ivory dial on tan leather, legible at a glance in open light"],
  ["Angular Skeleton Steel 43", "angular-skeleton-steel-43.jpg", 685000, null, ["limited-edition", "mechanical-watches", "sport"], "limited-editions", "men", "Automatic", "Stainless steel", "43mm", "Skeleton black", "Rubber", "Black", "100m", 5, {"limited": 1, "featured": 1}, "an angular steel case with visible screws and a gilt skeleton movement over black rubber"],
  ["Antique Arabic Pocket Watch", "antique-arabic-pocket-watch.jpg", 225000, null, ["classic", "mechanical-watches"], "heritage", "unisex", "Manual mechanical", "Bronze-tone steel", "47mm", "Aged cream", "Chain", "Bronze", "Splash resistant", 7, {}, "Arabic numerals on an aged-cream face, with the patina of a watch that has already lived a life"],
  ["Charcoal Minimalist Chronograph", "charcoal-minimalist-chronograph.jpg", 275000, 245000, ["chronograph", "minimalist"], "minimalist", "men", "Quartz chronograph", "Brushed steel", "41mm", "Charcoal black", "Leather", "Dark brown", "50m", 21, {}, "a charcoal dial, a single red accent hand and chronograph registers kept deliberately quiet"],
  ["Sovereign Noir Chronograph 42", "sovereign-noir-chronograph-42.jpg", 565000, null, ["chronograph", "dress-watches"], "sovereign-series", "men", "Automatic chronograph", "Stainless steel", "42mm", "Nocturne black", "Stainless steel", "Silver", "100m", 10, {"featured": 1}, "the Sovereign chronograph in black, sized to slide under a French cuff without catching"],
  ["Graphite Blazer Chronograph", "graphite-blazer-chronograph.jpg", 355000, null, ["chronograph", "dress-watches"], "nocturne", "men", "Quartz chronograph", "Black-coated steel", "41mm", "Graphite black", "Leather", "Dark brown", "50m", 16, {}, "graphite and gilt against grey tailoring, a chronograph for men who dress in texture"],
  ["Classic Ivory Dress 40", "classic-ivory-dress-40.jpg", 285000, null, ["classic", "dress-watches"], "heritage", "men", "Quartz", "Polished steel", "40mm", "Ivory white", "Leather", "Black", "30m", 20, {}, "an ivory dress dial on black leather, composed for navy suits and white cuffs"],
  ["Ivory Cognac Minimalist 38", "ivory-cognac-minimalist-38.jpg", 155000, null, ["minimalist", "everyday-watches"], "minimalist", "unisex", "Quartz", "Polished steel", "38mm", "Ivory white", "Leather", "Cognac brown", "30m", 32, {"bestseller": 1}, "a flat-lay favourite: ivory, cognac and a red-tipped seconds hand for one note of colour"],
  ["Gilt Abyss Diver 42", "gilt-abyss-diver-42.jpg", 645000, null, ["sport", "limited-edition", "gold-edition"], "limited-editions", "men", "Automatic", "Gold-tone steel", "42mm", "Abyss black", "Gold-tone steel", "Gold", "300m", 6, {"limited": 1}, "a gilt diver reflected on black glass, sealed for depth and finished like jewellery"],
  ["Slate Mesh Explorer 40", "slate-mesh-explorer-40.jpg", 185000, 165000, ["minimalist", "sport", "everyday-watches"], "minimalist", "men", "Quartz", "Brushed steel", "40mm", "Slate grey", "Mesh steel", "Silver", "100m", 27, {}, "a slate-grey dial on Milanese mesh, photographed on bark and built for weekends"],
  ["Atelier Tan 39", "atelier-tan-39.jpg", 215000, null, ["classic", "everyday-watches"], "heritage", "unisex", "Quartz", "Polished steel", "39mm", "Slate grey", "Leather", "Tan", "50m", 24, {"newArrival": 1}, "a grey subdial face on tan leather, laid out with the small objects of a working desk"],
  ["Rose Ivory Dress 37", "rose-ivory-dress-37.jpg", 245000, null, ["dress-watches", "minimalist"], "heritage", "women", "Quartz", "Rose gold-tone steel", "37mm", "Ivory white", "Leather", "Black", "30m", 18, {}, "rose-gold case, ivory dial and black leather — a dress reference that works from desk to dinner"],
  ["Bronze Nocturne Chronograph", "bronze-nocturne-chronograph.jpg", 385000, null, ["chronograph", "dress-watches"], "nocturne", "men", "Quartz chronograph", "Bronze-tone steel", "42mm", "Bronze brown", "Leather", "Black", "50m", 14, {}, "a bronze-brown chronograph dial with moonphase-style subdial, resting on dark tailoring cloth"],
  ["Midnight Mesh Minimalist 39", "midnight-mesh-minimalist-39.jpg", 165000, null, ["minimalist", "everyday-watches"], "nocturne", "unisex", "Quartz", "Black-coated steel", "39mm", "Midnight black", "Mesh steel", "Black", "30m", 30, {}, "midnight indices on black mesh, with just enough contrast to read by lamplight"],
  ["Royal Sapphire Automatic 41", "royal-sapphire-automatic-41.jpg", 495000, 445000, ["classic"], "sovereign-series", "men", "Automatic", "Stainless steel", "41mm", "Sapphire blue", "Stainless steel", "Silver", "100m", 15, {"bestseller": 1, "featured": 1}, "a deep sapphire sunburst and baton indices, the Sovereign silhouette in its most requested colour"],
  ["Deep Teal Diver 42", "deep-teal-diver-42.jpg", 485000, null, ["sport"], "chronograph-atelier", "men", "Automatic", "Stainless steel", "42mm", "Deep teal", "Rubber", "Black", "300m", 12, {"newArrival": 1}, "a teal dive dial in low light, with a bezel grip made for wet hands"],
  ["Peacock Guilloché 38", "peacock-guilloche-38.jpg", 425000, null, ["classic", "dress-watches"], "emerald-royal", "women", "Automatic", "Gold-tone steel", "38mm", "Peacock teal", "Leather", "Dark brown", "50m", 9, {"newArrival": 1, "featured": 1}, "a peacock-teal guilloché fan dial in a gilt case, drawn from Art Deco geometry"],
  ["Ivory Burgundy Heritage 38", "ivory-burgundy-heritage-38.jpg", 195000, null, ["classic", "minimalist"], "heritage", "unisex", "Quartz", "Polished steel", "38mm", "Ivory white", "Leather", "Burgundy", "30m", 23, {}, "ivory on burgundy leather, rested on bark — heritage colour without vintage fragility"],
  ["Regatta Diver 42", "regatta-diver-42.jpg", 515000, null, ["sport"], "sovereign-series", "men", "Automatic", "Stainless steel", "42mm", "Regatta blue", "Stainless steel", "Silver", "300m", 10, {}, "a blue-and-red regatta bezel over a deep blue dial, timed for starts on the water"],
  ["Coastal Field Automatic 40", "coastal-field-automatic-40.jpg", 395000, null, ["sport", "everyday-watches"], "minimalist", "men", "Automatic", "Brushed steel", "40mm", "Slate grey", "Rubber", "Black", "200m", 16, {}, "a slate field dial checked against the tide, on rubber that shrugs off salt water"],
  ["Solar Orange Diver 43", "solar-orange-diver-43.jpg", 345000, 315000, ["sport", "chronograph"], "chronograph-atelier", "men", "Quartz chronograph", "Black-coated steel", "43mm", "Abyss black", "Rubber", "Orange", "200m", 19, {"newArrival": 1}, "a black dive chronograph on solar-orange rubber, made to be found in a kit bag"],
  ["Blush Chronograph 36", "blush-chronograph-36.jpg", 275000, null, ["chronograph", "dress-watches"], "chronograph-atelier", "women", "Quartz chronograph", "Rose gold-tone steel", "36mm", "Blush rose", "Leather", "Sand", "50m", 17, {"newArrival": 1}, "a blush chronograph on a sand strap, soft in colour and exact in function"],
  ["Rose Open-Heart Mesh 35", "rose-open-heart-mesh-35.jpg", 365000, null, ["mechanical-watches", "dress-watches"], "heritage", "women", "Automatic", "Rose gold-tone steel", "35mm", "Ivory white", "Mesh steel", "Rose gold", "30m", 11, {"newArrival": 1}, "an open-heart aperture in ivory and rose gold, on a mesh bracelet that drapes like fabric"],
  ["Octagonal Noir Rose 34", "octagonal-noir-rose-34.jpg", 325000, null, ["limited-edition", "dress-watches", "minimalist"], "limited-editions", "women", "Quartz", "Rose gold-tone steel", "34mm", "Nocturne black", "Leather", "Black", "30m", 7, {"limited": 1}, "an octagonal black dial in rose gold, a geometric limited piece softened by roses and pale wood"],
  ["Verdigris Skeleton Pocket Watch", "verdigris-skeleton-pocket-watch.jpg", 395000, null, ["limited-edition", "mechanical-watches"], "limited-editions", "unisex", "Manual mechanical", "Bronze-tone steel", "47mm", "Verdigris teal", "Chain", "Bronze", "Splash resistant", 5, {"limited": 1}, "a verdigris-teal skeleton pocket watch with the colour of old bronze and sea air"],
  ["Engraved Argent Pocket Watch", "engraved-argent-pocket-watch.jpg", 265000, null, ["classic", "limited-edition"], "heritage", "unisex", "Manual mechanical", "Polished steel", "46mm", "Silver white", "Chain", "Silver", "Splash resistant", 6, {"limited": 1}, "hand-engraved scrollwork on a silver hunter case, opened to a pale Roman dial"],
  ["Emerald Sovereign 41", "emerald-sovereign-41.jpg", 575000, null, ["classic", "dress-watches"], "emerald-royal", "men", "Automatic", "Stainless steel", "41mm", "Emerald green", "Stainless steel", "Silver", "100m", 9, {"featured": 1, "bestseller": 1}, "emerald lacquer with a steel bracelet and a green suit — the house colour, head to cuff"],
  ["Onyx Chronograph 42", "onyx-chronograph-42.jpg", 485000, null, ["chronograph", "dress-watches"], "nocturne", "men", "Automatic chronograph", "Stainless steel", "42mm", "Onyx black", "Stainless steel", "Silver", "100m", 13, {}, "an onyx-black chronograph adjusted at the cuff, all registers and restraint"],
  ["Ivory Sovereign Chronograph 41", "ivory-sovereign-chronograph-41.jpg", 445000, 395000, ["chronograph", "dress-watches"], "sovereign-series", "men", "Quartz chronograph", "Stainless steel", "41mm", "Ivory white", "Stainless steel", "Silver", "100m", 16, {}, "an ivory chronograph on steel, worn with brown pinstripes and a loosened tie"],
  ["Two-Tone Sovereign Dress 40", "two-tone-sovereign-dress-40.jpg", 555000, null, ["classic", "dress-watches", "gold-edition"], "sovereign-series", "men", "Automatic", "Gold-tone steel", "40mm", "Ivory white", "Gold-tone steel", "Gold", "100m", 8, {"featured": 1}, "ivory, gilt and two-tone links against a navy suit — the Sovereign dressed for ceremony"],
  ["Regatta Sovereign Diver 42", "regatta-sovereign-diver-42.jpg", 535000, null, ["sport", "dress-watches"], "sovereign-series", "men", "Automatic", "Stainless steel", "42mm", "Regatta blue", "Stainless steel", "Silver", "300m", 9, {}, "a regatta-bezel diver that still sits correctly with a suit and French cuffs"],
  ["Roman Ivory Dress 39", "roman-ivory-dress-39.jpg", 265000, null, ["classic", "dress-watches", "minimalist"], "heritage", "men", "Quartz", "Polished steel", "39mm", "Ivory white", "Leather", "Black", "30m", 21, {}, "Roman numerals on ivory with a black alligator-style strap, shot close enough to see the print"],
  ["Gilt Skeleton Chronograph 43", "gilt-skeleton-chronograph-43.jpg", 725000, null, ["limited-edition", "chronograph", "gold-edition", "mechanical-watches"], "limited-editions", "men", "Automatic chronograph", "Gold-tone steel", "43mm", "Skeleton ivory", "Leather", "Cognac brown", "50m", 4, {"limited": 1, "featured": 1}, "a gilt skeleton chronograph on cognac leather, the most ornate reference in the catalogue"],
  ["Petite Rectangular Gold 28", "petite-rectangular-gold-28.jpg", 295000, null, ["classic", "dress-watches", "gold-edition"], "heritage", "women", "Quartz", "Gold-tone steel", "28mm", "Champagne", "Gold-tone steel", "Gold", "30m", 14, {"newArrival": 1}, "a rectangular champagne dial on a fine gold bracelet, rested on cream knit"],
  ["Blush Ivory Minimalist 36", "blush-ivory-minimalist-36.jpg", 175000, 155000, ["minimalist", "dress-watches"], "minimalist", "women", "Quartz", "Rose gold-tone steel", "36mm", "Ivory white", "Leather", "Blush pink", "30m", 29, {}, "ivory and blush pink with rose-gold indices, a minimalist dial in its softest register"],
  ["Graphite Gold Chronograph 43", "graphite-gold-chronograph-43.jpg", 455000, null, ["chronograph", "sport"], "chronograph-atelier", "men", "Quartz chronograph", "Stainless steel", "43mm", "Graphite grey", "Stainless steel", "Silver", "100m", 14, {"bestseller": 1}, "graphite and gold registers on a steel bracelet, with Arabic numerals for instant reading"],
  ["Rose Noir Chronograph 42", "rose-noir-chronograph-42.jpg", 425000, null, ["chronograph", "dress-watches"], "nocturne", "men", "Quartz chronograph", "Rose gold-tone steel", "42mm", "Nocturne black", "Leather", "Black", "50m", 12, {}, "rose-gold casework over a black chronograph dial, emerging from shadow"],
  ["Eclipse Chronograph Leather 41", "eclipse-chronograph-leather-41.jpg", 365000, 325000, ["chronograph", "minimalist"], "nocturne", "men", "Quartz chronograph", "Black-coated steel", "41mm", "Matte black", "Leather", "Black", "50m", 18, {}, "an all-black chronograph on leather, reflected on glass like an eclipse study"],
  ["Bordeaux Noir Chronograph 40", "bordeaux-noir-chronograph-40.jpg", 335000, null, ["chronograph", "dress-watches"], "chronograph-atelier", "women", "Quartz chronograph", "Rose gold-tone steel", "40mm", "Charcoal black", "Leather", "Black", "50m", 15, {}, "charcoal registers, rose-gold Arabic numerals and a textured black strap on the wrist"],
  ["Triangular Argent Mesh 30", "triangular-argent-mesh-30.jpg", 315000, null, ["limited-edition", "dress-watches"], "limited-editions", "women", "Quartz", "Polished steel", "30mm", "Silver white", "Mesh steel", "Silver", "30m", 6, {"limited": 1}, "a triangular silver case on woven mesh, a jewellery watch from the atelier's experimental drawer"],
  ["Verdant Atelier 40", "verdant-atelier-40.jpg", 465000, null, ["classic", "everyday-watches"], "emerald-royal", "men", "Automatic", "Stainless steel", "40mm", "Emerald green", "Leather", "Emerald green", "50m", 12, {"newArrival": 1}, "emerald dial and emerald strap on an atelier stand, the house colour worn tone-on-tone"],
];

const COLLECTION_STORY = {
  'emerald-royal': 'Part of Emerald Royal, the signature AUREVÉ line of deep green and champagne gold.',
  'heritage': 'Part of Heritage Classics, where classical forms are rebuilt with contemporary movements.',
  'chronograph-atelier': 'Part of Chronograph Atelier, the house line for measured time and layered dials.',
  'minimalist': 'Part of the Minimalist line: clean dials, honest materials, quiet confidence.',
  'limited-editions': 'A Limited Editions reference from the atelier. When this run closes, it does not return.',
  'nocturne': 'Part of the Nocturne Collection, composed after dark in black dials and matte cases.',
  'sovereign-series': 'Part of the Sovereign Series, the flagship AUREVÉ silhouette in steel and sunburst.',
};

function derivedCategories(cats, gender, movement, caseMaterial, strapMaterial, strapColor, flags) {
  const out = new Set(cats);
  if (gender === 'men') out.add('mens-watches');
  if (gender === 'women') out.add('womens-watches');
  const mv = movement.toLowerCase();
  if (mv.includes('automatic')) out.add('automatic-watches');
  if (mv.includes('mechanical')) out.add('mechanical-watches');
  if (mv.includes('chronograph')) out.add('chronograph');
  if (strapMaterial === 'Leather') out.add('leather-strap');
  const steelCase = /^(stainless|polished|brushed) steel$/i.test(caseMaterial);
  const steelStrap = ['Stainless steel', 'Mesh steel'].includes(strapMaterial);
  if (steelCase || steelStrap) out.add('stainless-steel');
  if (/gold/i.test(caseMaterial) || /gold/i.test(strapMaterial) || /gold/i.test(strapColor)) out.add('gold-tone');
  if (flags.limited) out.add('limited-edition');
  return [...out];
}

export function buildExtraProducts() {
  return EXTRA_P.map(([name, file, price, salePrice, cats, col, gender, movement, caseMaterial, caseSize, dialColor, strapMaterial, strapColor, waterResistance, stock, flags, hook], i) => {
    const sku = `AUR-${String(19 + i).padStart(3, '0')}`;
    const strapWord = strapMaterial === 'Chain' ? 'chain' : 'strap';
    const waterLine = waterResistance === 'Splash resistant'
      ? 'splash resistant for everyday wear'
      : `water resistant to ${waterResistance}`;
    const templates = [
      `${name} — ${hook}. The ${caseSize} ${caseMaterial.toLowerCase()} case frames a ${dialColor.toLowerCase()} dial, paired with a ${strapColor.toLowerCase()} ${strapMaterial.toLowerCase()} ${strapWord}. A Swiss-inspired ${movement.toLowerCase()} movement drives the hands under sapphire crystal, and the case is ${waterLine}.`,
      `${name} is ${hook}. It wears at ${caseSize} in ${caseMaterial.toLowerCase()}, with a ${dialColor.toLowerCase()} dial and a ${strapColor.toLowerCase()} ${strapMaterial.toLowerCase()} ${strapWord}. The ${movement.toLowerCase()} movement is Swiss-inspired in layout and finishing; sapphire crystal, ${waterLine}.`,
      `Designed as ${hook}, the ${name} pairs a ${dialColor.toLowerCase()} dial with a ${caseSize} ${caseMaterial.toLowerCase()} case and ${strapColor.toLowerCase()} ${strapMaterial.toLowerCase()} ${strapWord}. Inside is a ${movement.toLowerCase()} movement with Swiss-inspired detailing, protected by sapphire crystal and ${waterLine}.`,
      `${name}: ${hook}. Specifications are kept honest and consistent — ${caseSize} ${caseMaterial.toLowerCase()} case, ${dialColor.toLowerCase()} dial, ${strapColor.toLowerCase()} ${strapMaterial.toLowerCase()} ${strapWord}, ${movement.toLowerCase()} movement, sapphire crystal, ${waterLine}.`,
    ];
    const badges = [
      flags.limited && 'Limited Edition', flags.bestseller && 'Bestseller',
      flags.newArrival && 'New Arrival', flags.featured && 'Featured',
    ].filter(Boolean);
    const categorySlugs = derivedCategories(cats, gender, movement, caseMaterial, strapMaterial, strapColor, flags);
    const altIsChain = strapMaterial === 'Chain';
    return {
      name, slug: slugify(name), sku,
      description: templates[i % templates.length],
      story: `${COLLECTION_STORY[col] || ''} Designed in the AUREVÉ atelier and inspected twice before it leaves for its owner.`,
      price, salePrice: salePrice || undefined,
      images: [{ url: `/images/${file}`, alt: `${name} — ${dialColor.toLowerCase()} dial, ${strapColor.toLowerCase()} ${strapMaterial.toLowerCase()} ${strapWord}` }],
      categorySlugs, collectionSlug: col, gender, movement, caseMaterial, caseSize, dialColor,
      strapMaterial, strapColor, waterResistance, glass: 'Sapphire crystal', stock,
      variants: [
        { sku: `${sku}-STD`, label: `${caseSize} · ${strapColor} ${strapMaterial}`, caseSize, caseMaterial, dialColor, strapMaterial, strapColor, priceDelta: 0, stock },
        altIsChain
          ? { sku: `${sku}-ALT`, label: `${caseSize} · ${strapColor === 'Gold' ? 'Silver' : 'Gold'} Chain`, caseSize, caseMaterial, dialColor, strapMaterial: 'Chain', strapColor: strapColor === 'Gold' ? 'Silver' : 'Gold', priceDelta: 6000, stock: Math.max(0, stock - 2) }
          : { sku: `${sku}-ALT`, label: `${caseSize} · ${strapColor === 'Black' ? 'Cognac' : 'Black'} Leather`, caseSize, caseMaterial, dialColor, strapMaterial: 'Leather', strapColor: strapColor === 'Black' ? 'Cognac' : 'Black', priceDelta: -8000, stock: Math.max(0, stock - 3) },
      ],
      featured: !!flags.featured, bestseller: !!flags.bestseller, newArrival: !!flags.newArrival, limited: !!flags.limited,
      status: 'published',
      seoTitle: `${name} | AUREVÉ Watches`,
      seoDescription: `${name} by AUREVÉ — ${dialColor} dial, ${caseSize} ${caseMaterial} case, ${movement} movement, ${strapColor} ${strapMaterial} ${strapWord}.${badges.length ? ' ' + badges.join(' · ') + '.' : ''} Tags: ${[...categorySlugs, col, dialColor.toLowerCase(), movement.toLowerCase()].join(', ')}.`,
    };
  });
}

export function buildOriginalProducts() {
  return P.map(([name, key, price, salePrice, cats, col, gender, movement, caseMaterial, caseSize, dialColor, strapMaterial, strapColor, waterResistance, stock, flags], i) => ({
    name, slug: slugify(name), sku: `AUR-${String(i + 1).padStart(3, '0')}`,
    description: `${name} — an AUREVÉ timepiece composed in the Emerald Royal language: ${dialColor.toLowerCase()} dial, ${caseMaterial.toLowerCase()} case and a ${strapMaterial.toLowerCase()} strap. Illustrative atelier catalogue reference; specifications confirmed at order.`,
    story: 'Designed in the AUREVÉ atelier and finished by hand, each reference is inspected twice before it leaves for its owner.',
    price, salePrice: salePrice || undefined,
    images: [{ url: key === 'heroEmerald' ? '/images/hero-emerald.webp' : `/images/${key}.jpg`, alt: `${name} luxury watch` }],
    categorySlugs: cats, collectionSlug: col, gender, movement, caseMaterial, caseSize, dialColor,
    strapMaterial, strapColor, waterResistance, glass: 'Sapphire crystal', stock,
    variants: [
      { sku: `AUR-${String(i + 1).padStart(3, '0')}-STD`, label: `${caseSize} · ${strapColor} ${strapMaterial}`, caseSize, caseMaterial, dialColor, strapMaterial, strapColor, priceDelta: 0, stock },
      { sku: `AUR-${String(i + 1).padStart(3, '0')}-ALT`, label: `${caseSize} · ${strapColor === 'Black' ? 'Cognac' : 'Black'} Leather`, caseSize, caseMaterial, dialColor, strapMaterial: 'Leather', strapColor: strapColor === 'Black' ? 'Cognac' : 'Black', priceDelta: -8000, stock: Math.max(0, stock - 3) },
    ],
    featured: !!flags.featured, bestseller: !!flags.bestseller, newArrival: !!flags.newArrival, limited: !!flags.limited,
    status: 'published',
  }));
}

// Full catalogue as seed defines it (original 18 preserved exactly + expansion).
export function buildCatalogueProducts() {
  return [...buildOriginalProducts(), ...buildExtraProducts()];
}
export const CATALOGUE_CATEGORIES = CATEGORIES;
export const CATALOGUE_COLLECTIONS = COLLECTIONS;

const CUSTOMIZER = [
  ['model','Sovereign 40','sovereign-40',0],['model','Aurore 36','aurore-36',-40000],['model','Chronograph 42','chronograph-42',65000],['model','Skeleton 43','skeleton-43',210000],
  ['caseSize','36mm','36',0],['caseSize','38mm','38',5000],['caseSize','40mm','40',10000],['caseSize','42mm','42',18000],['caseSize','44mm','44',26000],
  ['caseMaterial','Stainless Steel','steel',0],['caseMaterial','Champagne Gold-Tone','gold',85000],['caseMaterial','Rose Gold-Tone','rose',75000],['caseMaterial','Black-Coated Steel','black',35000],['caseMaterial','Titanium','titanium',55000],
  ['dial','Sunburst','sunburst',0],['dial','Guilloché','guilloche',28000],['dial','Minimalist','minimalist',0],['dial','Skeleton','skeleton',95000],['dial','Chronograph','chronograph',45000],
  ['dialColor','Emerald','emerald',0],['dialColor','Midnight Black','black',0],['dialColor','Ivory','ivory',0],['dialColor','Midnight Blue','blue',8000],['dialColor','Champagne','champagne',12000],
  ['strapMaterial','Leather','leather',0],['strapMaterial','Steel Bracelet','bracelet',32000],['strapMaterial','Mesh','mesh',22000],['strapMaterial','Rubber','rubber',12000],['strapMaterial','Alligator-Style Leather','alligator',48000],
  ['strapColor','Black','black',0],['strapColor','Cognac Brown','cognac',0],['strapColor','Emerald','emerald',6000],['strapColor','Navy','navy',4000],['strapColor','Silver','silver',0],['strapColor','Gold','gold',15000],
  ['movement','Quartz','quartz',0],['movement','Automatic','automatic',68000],['movement','Manual Mechanical','manual',92000],['movement','Automatic Chronograph','auto-chrono',145000],
  ['caseFinish','Mirror Polished','polished',0],['caseFinish','Brushed','brushed',0],['caseFinish','Satin','satin',6000],['caseFinish','Bead-Blasted','bead-blasted',9000],
  ['indexStyle','Applied Baton','baton',0],['indexStyle','Roman Numerals','roman',8000],['indexStyle','Arabic Numerals','arabic',6000],['indexStyle','Minimal Dot','dot',0],['indexStyle','Diamond-Cut','diamond',18000],
];
const BASE_CUSTOM_PRICE = 240000;

const JOURNAL = [
  ['Inside the Emerald Royal Atelier','inside-emerald-royal-atelier','heroEmerald','Craftsmanship','How our signature emerald dial is lacquered, polished and assembled by hand.'],
  ['Choosing Your First Automatic Watch','choosing-first-automatic-watch','blueLeather','Guides','Movement, case size, water resistance — a calm guide to your first mechanical timepiece.'],
  ['The Quiet Art of the Minimalist Dial','quiet-art-minimalist-dial','whiteMin','Design','Why removing elements is the hardest part of watch design.'],
  ['Caring for Leather Straps in a Karachi Summer','caring-leather-straps','creamChrono','Watch Care','Humidity, heat and leather: simple rituals that keep a strap beautiful for years.'],
];

let seeding = null;
export async function ensureSeed() {
  if (seeding) return seeding;
  seeding = (async () => {
    // One-time-per-process sweep: redact any historic EmailLog subject/error
    // that captured a verification code or token in plaintext.
    try {
      const { redactSecrets } = await import('./mailer.js');
      const leaky = await EmailLog.find({ $or: [
        { subject: { $regex: '\\b\\d{6}\\b|token=' } },
        { error: { $regex: '\\b\\d{6}\\b|token=' } },
      ] }).select('_id subject error').lean();
      for (const row of leaky) {
        await EmailLog.updateOne({ _id: row._id }, { $set: {
          subject: redactSecrets(row.subject),
          ...(row.error ? { error: redactSecrets(row.error) } : {}),
        } });
      }
      if (leaky.length) console.warn(`[aureve] redacted ${leaky.length} historic EmailLog row(s)`);
    } catch {}
    const count = await Product.countDocuments();
    if (count === 0) {
      await Category.insertMany(CATEGORIES.map(([name, slug], i) => ({ name, slug, sortOrder: i, description: `Explore ${name.toLowerCase()} from the AUREVÉ atelier.` })));
      await Collection.insertMany(COLLECTIONS.map((c, i) => ({ ...c, sortOrder: i })));
      const docs = buildOriginalProducts();
      await Product.insertMany(docs);
      await CustomizerOption.insertMany(CUSTOMIZER.map(([group, label, value, priceDelta], i) => ({ group, label, value, priceDelta, sortOrder: i })));
      await Banner.insertMany([
        { placement: 'hero', title: 'Time, Composed in Emerald', subtitle: 'The Emerald Royal collection — champagne gold over deep forest green.', image: '/images/hero-emerald.webp', ctaLabel: 'Explore Collection', ctaHref: '/collections/emerald-royal', sortOrder: 0 },
        { placement: 'hero', title: 'The Skeleton Royale', subtitle: 'A numbered limited edition. When it closes, it does not return.', image: '/images/skeleton.jpg', ctaLabel: 'Discover Limited Editions', ctaHref: '/collections/limited-editions', sortOrder: 1 },
        { placement: 'hero', title: 'Build Your Watch', subtitle: 'Case, dial, strap and movement — composed by you, finished by our atelier.', image: '/images/creamChrono.jpg', ctaLabel: 'Start Building', ctaHref: '/build-your-watch', sortOrder: 2 },
        { placement: 'announcement', title: 'Complimentary Shipping Across Pakistan', sortOrder: 0 },
      ]);
      await BlogPost.insertMany(JOURNAL.map(([title, slug, key, category, excerpt]) => ({
        title, slug, category, excerpt, image: key === 'heroEmerald' ? '/images/hero-emerald.webp' : `/images/${key}.jpg`, status: 'published', publishedAt: new Date(),
        body: `${excerpt}\n\nAt AUREVÉ we believe a watch is not an accessory but a companion measured in decades. Every reference begins as a sketch in the atelier, passes through prototype, and is only released when its proportions feel inevitable.\n\nMaterials are chosen for how they age: steel that takes a soft patina, leather that deepens with wear, sapphire that stays clear. The Emerald Royal palette — deep forest green and champagne gold — runs through the collection as a quiet signature rather than a shout.\n\nWhether you are choosing your first automatic or adding a limited edition to a collection, our team is available on WhatsApp to advise on sizing, movement and care.`,
      })));
      await Coupon.create({ code: 'WELCOME10', type: 'percent', value: 10, minSubtotal: 100000, maxDiscount: 50000, firstOrderOnly: true, active: true });
      await Media.insertMany(Object.keys(IMGS).map((k) => ({ url: `/images/${k}.jpg`, alt: `AUREVÉ watch photography ${k}`, source: 'local' })));
    }
    // settings (idempotent)
    const defaults = {
      // Empty text = blueprint rotation in Header; admin text prepends to it.
      announcement: { text: '', visible: true },
      homepage: { collections: true, bestsellers: true, newArrivals: true, limited: true, craftsmanship: true, buildYourWatch: true, story: true, materials: true, reviews: true, instagram: true, recentlyViewed: true, trust: true },
      shipping: { standardFee: 2500, expressFee: 6000, freeAbove: 300000, codAvailable: true },
      store: { name: 'AUREVÉ WATCHES', tagline: 'TIMELESS BY DESIGN', email: 'muhammadibsam63@gmail.com', whatsapp: '03228742404', instagram: '@muhammad_ibsam_09', currency: 'PKR' },
      seo: { title: 'AUREVÉ — Timeless By Design | Luxury Watches', description: 'AUREVÉ luxury watches in Emerald Royal. Automatic, chronograph, minimalist and limited edition timepieces with insured delivery across Pakistan.' },
      maintenance: { enabled: false, message: 'The atelier is briefly closed for refinement.' },
      customizer: { basePrice: BASE_CUSTOM_PRICE },
      emailTemplates: {
        welcome: { subject: 'Welcome to AUREVÉ', body: 'Welcome to the house of AUREVÉ. Your account is ready.' },
        orderConfirmation: { subject: 'Your AUREVÉ order is confirmed', body: 'Thank you for your order. We will notify you as it moves through the atelier.' },
        shippingUpdate: { subject: 'Your AUREVÉ watch is on its way', body: 'Your order has shipped with insured delivery.' },
      },
    };
    for (const [key, value] of Object.entries(defaults)) {
      await StoreSettings.updateOne({ key }, { $setOnInsert: { key, value } }, { upsert: true });
    }
    // ── Blueprint migrations (idempotent, admin-edit-safe) ──
    // 1) Announcement: only the untouched legacy seed default is cleared so
    //    the blueprint rotation shows; any admin-written text is preserved.
    try {
      const ann = await StoreSettings.findOne({ key: 'announcement' }).lean();
      if (ann?.value?.text === 'Complimentary insured delivery across Pakistan · 2-year international warranty') {
        await StoreSettings.updateOne({ key: 'announcement' }, { $set: { 'value.text': '' } });
      }
    } catch {}
    // 2) Customizer case-finish / index-style groups: insert only if missing
    //    ($setOnInsert), so admin price edits or deactivation are never undone.
    try {
      const extra = CUSTOMIZER.filter(([g]) => g === 'caseFinish' || g === 'indexStyle');
      for (const [i, [group, label, value, priceDelta]] of extra.entries()) {
        await CustomizerOption.updateOne(
          { group, value },
          { $setOnInsert: { group, label, value, priceDelta, sortOrder: 100 + i, active: true } },
          { upsert: true },
        );
      }
    } catch {}
    // 3) Catalogue-truth category corrections for two seed references whose
    //    movement/limited flag already qualified them (additive only).
    try {
      await Product.updateOne({ slug: 'bronze-heritage-chronograph' }, { $addToSet: { categorySlugs: 'automatic-watches' } });
      await Product.updateOne({ slug: 'gold-sovereign-date' }, { $addToSet: { categorySlugs: 'limited-edition' } });
      await Collection.updateOne({ slug: 'heritage', name: 'Heritage' }, { $set: { name: 'Heritage Classics' } });
    } catch {}
    // 4) Catalogue expansion (81 references): insert-only upserts keyed by
    //    slug. $setOnInsert means existing/admin-edited records are never
    //    overwritten, re-runs create no duplicates, and production Atlas
    //    gains the new categories/collections/products on first boot after
    //    deploy with no manual step. A product an admin deleted will be
    //    re-inserted on next boot (same pattern as customizer groups above);
    //    archive instead of deleting to retire a reference permanently.
    try {
      for (const [i, [name, slug]] of CATEGORIES.entries()) {
        await Category.updateOne({ slug }, { $setOnInsert: { name, slug, sortOrder: i, description: `Explore ${name.toLowerCase()} from the AUREVÉ atelier.`, active: true } }, { upsert: true });
      }
      for (const [i, col] of COLLECTIONS.entries()) {
        await Collection.updateOne({ slug: col.slug }, { $setOnInsert: { ...col, sortOrder: i, active: true } }, { upsert: true });
      }
      for (const doc of buildExtraProducts()) {
        try {
          await Product.updateOne({ slug: doc.slug }, { $setOnInsert: doc }, { upsert: true });
        } catch (e) {
          // e.g. an admin product already owns this SKU under another slug:
          // skip that reference, never fail boot or overwrite the admin row.
          console.warn(`[aureve] catalogue expansion skipped ${doc.slug}: ${e.message}`);
        }
      }
      for (const doc of buildExtraProducts()) {
        const url = doc.images[0].url;
        if (!(await Media.exists({ url }))) {
          await Media.create({ url, alt: doc.images[0].alt, source: 'local', width: 800, height: 920 });
        }
      }
    } catch (e) { console.warn('[aureve] catalogue expansion failed:', e.message); }
    // admin provisioning from env (secure, never hardcoded)
    const adminEmail = (process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com').toLowerCase();
    const adminPw = process.env.ADMIN_PASSWORD;
    if (adminPw) {
      const existing = await User.findOne({ email: adminEmail });
      if (!existing) {
        const bcrypt = (await import('bcryptjs')).default;
        await User.create({ name: 'Muhammad', email: adminEmail, passwordHash: await bcrypt.hash(adminPw, 12), role: 'super_admin', emailVerified: true, status: 'active' });
      } else if (existing.role === 'customer') {
        existing.role = 'super_admin'; await existing.save();
      }
    }
  })().catch((e) => { seeding = null; throw e; });
  return seeding;
}
