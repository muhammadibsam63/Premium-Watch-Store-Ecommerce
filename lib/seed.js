import { User, Category, Collection, Product, CustomizerOption, Banner, Page, BlogPost, StoreSettings, Coupon, Media, EmailLog } from './models.js';
import { img, slugify } from './utils.js';
import { hashPassword } from './auth.js';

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
  { name:'Limited Editions', slug:'limited-editions', tagline:'Numbered. Finite. Yours.', image:'/images/skeleton.jpg', featured:false,
    description:'Small numbered runs from the atelier. When a reference closes, it does not return.' },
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
      await Collection.insertMany(COLLECTIONS);
      const docs = P.map(([name, key, price, salePrice, cats, col, gender, movement, caseMaterial, caseSize, dialColor, strapMaterial, strapColor, waterResistance, stock, flags], i) => ({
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
      homepage: { collections: true, bestsellers: true, newArrivals: true, limited: true, craftsmanship: true, buildYourWatch: true, story: true, materials: true, reviews: true, instagram: true, newsletter: true, recentlyViewed: true, trust: true },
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
    // admin provisioning from env (secure, never hardcoded)
    const adminEmail = (process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com').toLowerCase();
    const adminPw = process.env.ADMIN_PASSWORD;
    if (adminPw) {
      const existing = await User.findOne({ email: adminEmail });
      if (!existing) {
        await User.create({ name: 'Muhammad', email: adminEmail, passwordHash: await hashPassword(adminPw), role: 'super_admin', emailVerified: true, status: 'active' });
      } else if (existing.role === 'customer') {
        existing.role = 'super_admin'; await existing.save();
      }
    }
  })().catch((e) => { seeding = null; throw e; });
  return seeding;
}
