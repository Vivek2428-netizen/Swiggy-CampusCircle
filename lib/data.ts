import type { Collection, MenuItem, Restaurant } from "./types";

// ─── The demo campus ─────────────────────────────────────────────────────────
// Set in India's campus reality: a hostel-heavy campus 9 km outside the city
// core. Long rider trips, cold food, and a ₹54 delivery fee are exactly why
// students stop ordering after 8 pm.

export const CAMPUS = {
  name: "A.V.V. Chennai",
  block: "Hostel Block C",
  distanceFromCity: 9.2,
  students: 4800,
  hostelStudents: 2100,
};

export const DROP_POINTS = [
  { id: "gate2", name: "Gate 2 — Nandhini Stores counter", walkMins: 3, capacity: 48, host: "Partner counter (revenue share)", lat: 12.9165, lng: 80.127 },
  { id: "blockC", name: "Block C — Warden's mess porch", walkMins: 1, capacity: 24, host: "Campus mess (₹6/order)", lat: 12.9192, lng: 80.1231 },
  { id: "library", name: "Library annexe — Chai kiosk", walkMins: 5, capacity: 30, host: "Chai kiosk (₹8/order)", lat: 12.9134, lng: 80.1305 },
];

export const RIDERS = [
  { id: "rd_karthik", name: "Karthik S.", rating: 4.9, vehicle: "EV scooter · TN 09 EK 4412", phone: "+91 90000 41122" },
  { id: "rd_divya", name: "Divya M.", rating: 4.8, vehicle: "EV scooter · TN 09 EQ 8891", phone: "+91 90000 41123" },
  { id: "rd_suresh", name: "Suresh K.", rating: 4.7, vehicle: "Cargo bike · TN 09 CB 2201", phone: "+91 90000 41124" },
];

export const COUPONS: Record<string, { label: string; kind: "flat" | "pct"; value: number; cap?: number }> = {
  CAMPUS50: { label: "₹50 off your first campus batch", kind: "flat", value: 50 },
  FIRSTCIRCLE: { label: "20% off, up to ₹80", kind: "pct", value: 0.2, cap: 80 },
  HOSTEL10: { label: "₹10 hostel night credit", kind: "flat", value: 10 },
  LATE15: { label: "15% off after 11 pm, up to ₹60", kind: "pct", value: 0.15, cap: 60 },
};

// ─── Browse taxonomy ─────────────────────────────────────────────────────────

export const CATEGORIES = [
  { id: "biryani", label: "Biryani", icon: "🍚" },
  { id: "south-indian", label: "South Indian", icon: "🥞" },
  { id: "burgers", label: "Burgers", icon: "🍔" },
  { id: "pizza", label: "Pizza", icon: "🍕" },
  { id: "chinese", label: "Chinese", icon: "🍜" },
  { id: "momos", label: "Momos", icon: "🥟" },
  { id: "north-indian", label: "North Indian", icon: "🍛" },
  { id: "rolls", label: "Rolls & wraps", icon: "🌯" },
  { id: "healthy", label: "Healthy", icon: "🥗" },
  { id: "desserts", label: "Desserts", icon: "🍨" },
  { id: "beverages", label: "Beverages", icon: "☕" },
  { id: "late-night", label: "Late night", icon: "🌙" },
];

export const COLLECTIONS: Collection[] = [
  {
    slug: "bestsellers",
    title: "Circle bestsellers",
    subtitle: "What campus orders in the first 30 seconds",
    image: "/food/biryani.jpg",
    kind: "bestseller",
  },
  {
    slug: "under-150",
    title: "Under ₹150",
    subtitle: "Full meals that still leave change for the bus",
    image: "/food/momos.jpg",
    kind: "budget",
  },
  {
    slug: "late-night",
    title: "Open past midnight",
    subtitle: "For the 11:40 pm lab submission",
    image: "/food/chai.jpg",
    kind: "late",
  },
  {
    slug: "pure-veg",
    title: "Pure veg kitchens",
    subtitle: "No cross-contact, no guesswork",
    image: "/food/meals.jpg",
    kind: "veg",
  },
  {
    slug: "sharing",
    title: "Feeds four, under ₹600",
    subtitle: "Built for a floor, not a person",
    image: "/food/pizza.jpg",
    kind: "share",
  },
  {
    slug: "new",
    title: "New on campus",
    subtitle: "Added to the Circles roster this month",
    image: "/food/shawarma.jpg",
    kind: "new",
  },
];

type Extra = Partial<Pick<MenuItem, "mrp" | "bestseller" | "maxQty" | "tags" | "calories" | "rating" | "spicy" | "soldOut" | "serves">>;

const mk = (
  id: string,
  name: string,
  price: number,
  diet: MenuItem["diet"],
  emoji: string,
  desc: string,
  prepMins: number,
  image: string,
  extra: Extra = {}
): MenuItem => ({
  id,
  name,
  price,
  diet,
  emoji,
  desc,
  prepMins,
  image,
  serves: extra.serves ?? 1,
  maxQty: extra.maxQty ?? 6,
  ...extra,
});

const F = {
  biryani: "/food/biryani.jpg",
  dosa: "/food/dosa.jpg",
  meals: "/food/meals.jpg",
  burger: "/food/burger.jpg",
  pizza: "/food/pizza.jpg",
  noodles: "/food/noodles.jpg",
  momos: "/food/momos.jpg",
  paneer: "/food/paneer.jpg",
  shawarma: "/food/shawarma.jpg",
  shake: "/food/shake.jpg",
  dessert: "/food/dessert.jpg",
  chai: "/food/chai.jpg",
  bowl: "/food/bowl.jpg",
  chicken65: "/food/chicken65.jpg",
  fried: "/food/friedchicken.jpg",
};

export const RESTAURANTS: Restaurant[] = [
  {
    id: "r1",
    mcpId: "swg_r_ambur_star",
    name: "Ambur Star Biryani",
    area: "Chromepet",
    cuisines: ["Biryani", "Mughlai"],
    rating: 4.4,
    ratingCount: 18400,
    distanceKm: 8.6,
    etaMins: 52,
    batchEtaMins: 34,
    lat: 12.9516,
    lng: 80.1462,
    image: F.biryani,
    offer: "Flat ₹75 off above ₹449",
    badge: "Campus favourite",
    costForTwo: 380,
    categories: ["biryani", "north-indian"],
    menu: [
      mk("r1m1", "Ambur Chicken Biryani", 289, "nonveg", "🍗", "Seeraga samba rice, slow-cooked in an ambur mutton pot", 18, F.biryani, { bestseller: true, mrp: 329, rating: 4.5, calories: 720, spicy: 1, tags: ["bestseller", "shareable"], serves: 1, maxQty: 4 }),
      mk("r1m2", "Mutton Biryani (half)", 349, "nonveg", "🍖", "Half portion, extra brinjal pachadi", 22, F.biryani, { bestseller: true, rating: 4.6, calories: 810, spicy: 1, maxQty: 3 }),
      mk("r1m3", "Veg Dum Biryani", 199, "veg", "🍚", "Basmati, fried onion, 12 spices", 14, F.biryani, { calories: 610, spicy: 1 }),
      mk("r1m4", "Chicken 65 (8 pc)", 219, "nonveg", "🔥", "Curry-leaf fried, yogurt marinade", 12, F.chicken65, { bestseller: true, rating: 4.4, spicy: 2, tags: ["shareable"], serves: 2 }),
      mk("r1m5", "Double ka Meetha", 99, "veg", "🍮", "Bread pudding, ghee, saffron", 6, F.dessert, { calories: 420 }),
      mk("r1m6", "Raita + Salan combo", 59, "veg", "🥣", "The biryani saver", 3, F.meals, { maxQty: 4 }),
    ],
  },
  {
    id: "r2",
    mcpId: "swg_r_karpagambal",
    name: "Karpagambal Mess",
    area: "Mylapore",
    cuisines: ["South Indian", "Meals"],
    rating: 4.6,
    ratingCount: 9600,
    distanceKm: 11.4,
    etaMins: 61,
    batchEtaMins: 38,
    lat: 13.0339,
    lng: 80.2699,
    image: F.meals,
    offer: "Free filter coffee on orders above ₹299",
    badge: "Since 1957",
    vegOnly: true,
    costForTwo: 260,
    categories: ["south-indian", "healthy"],
    menu: [
      mk("r2m1", "Full Meals (unlimited)", 180, "veg", "🍛", "Sambar, rasam, 3 poriyal, appalam, curd", 10, F.meals, { bestseller: true, rating: 4.7, calories: 780, tags: ["bestseller", "unlimited"], serves: 1, maxQty: 3 }),
      mk("r2m2", "Ghee Podi Dosa", 120, "veg", "🥞", "Molagapodi, nallennai ghee", 8, F.dosa, { bestseller: true, rating: 4.6, calories: 460, spicy: 2 }),
      mk("r2m3", "Filter Coffee (tumbler)", 45, "veg", "☕", "Degree coffee, served hot", 3, F.chai, { rating: 4.8, calories: 90 }),
      mk("r2m4", "Mini Tiffin", 150, "veg", "🍽️", "Idli, vada, pongal, chutney", 9, F.dosa, { rating: 4.5, calories: 520 }),
      mk("r2m5", "Curd Rice + Pickle", 90, "veg", "🍚", "The 11 pm comfort order", 4, F.meals, { calories: 380 }),
      mk("r2m6", "Onion Rava Dosa", 130, "veg", "🧅", "Crisp lace edges, extra onion", 9, F.dosa, { calories: 490, spicy: 1 }),
    ],
  },
  {
    id: "r3",
    mcpId: "swg_r_madras_fried",
    name: "Madras Fried Co.",
    area: "Velachery",
    cuisines: ["Burgers", "Fried Chicken", "Late night"],
    rating: 4.2,
    ratingCount: 12100,
    distanceKm: 7.1,
    etaMins: 46,
    batchEtaMins: 30,
    lat: 12.9791,
    lng: 80.221,
    image: F.burger,
    offer: "Buy 1 get 1 on chicken burgers",
    badge: "Late night",
    lateNight: true,
    costForTwo: 320,
    categories: ["burgers", "late-night"],
    menu: [
      mk("r3m1", "Crispy Chicken Burger", 179, "nonveg", "🍔", "Buttermilk-brined thigh, curry mayo", 9, F.burger, { bestseller: true, rating: 4.3, calories: 610, spicy: 1, tags: ["bestseller", "bogo"] }),
      mk("r3m2", "Peri Peri Fries (large)", 139, "veg", "🍟", "Shareable, stays crisp 20 mins", 6, F.burger, { bestseller: true, calories: 480, tags: ["shareable"], serves: 2 }),
      mk("r3m3", "5 pc Fried Chicken", 249, "nonveg", "🍗", "Broasted, 11-spice dust", 14, F.fried, { calories: 840, spicy: 1, tags: ["shareable"], serves: 2 }),
      mk("r3m4", "Paneer Zinger", 169, "veg", "🥪", "Crumb-fried paneer, mint slaw", 9, F.burger, { calories: 580 }),
      mk("r3m5", "Cold Coffee Shake", 119, "veg", "🥤", "Thick, 400 ml", 4, F.shake, { calories: 390 }),
      mk("r3m6", "Chicken Popcorn Bucket", 199, "nonveg", "🍿", "Bite-size, 200 g, two dips", 10, F.fried, { calories: 700, tags: ["shareable"], serves: 2 }),
    ],
  },
  {
    id: "r4",
    mcpId: "swg_r_chai_char",
    name: "Chai & Char",
    area: "Pallavaram",
    cuisines: ["Beverages", "Snacks", "Late night"],
    rating: 4.3,
    ratingCount: 6200,
    distanceKm: 6.4,
    etaMins: 38,
    batchEtaMins: 26,
    lat: 12.9675,
    lng: 80.149,
    image: F.chai,
    offer: "₹20 off on your first chai run",
    badge: "Open till 2 am",
    lateNight: true,
    costForTwo: 160,
    categories: ["beverages", "late-night"],
    menu: [
      mk("r4m1", "Masala Chai (250 ml)", 40, "veg", "🫖", "Ginger-heavy, flask-packed", 3, F.chai, { bestseller: true, rating: 4.5, calories: 120, maxQty: 12 }),
      mk("r4m2", "Veg Puff (2 pc)", 60, "veg", "🥐", "Flaky, potato-peas", 4, F.chai, { calories: 320, maxQty: 6 }),
      mk("r4m3", "Maggi Masala Bowl", 80, "veg", "🍜", "Extra masala, cheese optional", 7, F.noodles, { bestseller: true, rating: 4.4, calories: 420, spicy: 2 }),
      mk("r4m4", "Egg Puff", 45, "egg", "🥟", "Boiled egg, pepper", 4, F.chai, { calories: 290 }),
      mk("r4m5", "Bun Butter Jam", 55, "veg", "🍞", "The 4 pm classic", 3, F.dessert, { calories: 260 }),
      mk("r4m6", "Night Owl Combo", 149, "veg", "🌙", "Chai + Maggi + veg puff, one tray", 9, F.chai, { bestseller: true, calories: 760, tags: ["combo", "bestseller"], serves: 1, maxQty: 4 }),
    ],
  },
  {
    id: "r5",
    mcpId: "swg_r_thalappakatti",
    name: "Dindigul Thalappakatti",
    area: "Tambaram",
    cuisines: ["Biryani", "Chettinad"],
    rating: 4.5,
    ratingCount: 15400,
    distanceKm: 9.8,
    etaMins: 55,
    batchEtaMins: 36,
    lat: 12.9249,
    lng: 80.1,
    image: F.biryani,
    offer: "Flat ₹60 off above ₹399",
    badge: "Chettinad heat",
    costForTwo: 420,
    categories: ["biryani"],
    menu: [
      mk("r5m1", "Dindigul Mutton Biryani", 369, "nonveg", "🍖", "Seeraga samba, 21 spices, dalcha on the side", 24, F.biryani, { bestseller: true, rating: 4.7, calories: 860, spicy: 2, maxQty: 3 }),
      mk("r5m2", "Chicken Biryani", 279, "nonveg", "🍗", "The everyday order", 18, F.biryani, { bestseller: true, rating: 4.5, calories: 720, spicy: 2 }),
      mk("r5m3", "Seeraga Samba Veg Biryani", 209, "veg", "🍚", "No onion, no garlic option", 15, F.biryani, { calories: 640, spicy: 1 }),
      mk("r5m4", "Pepper Chicken", 229, "nonveg", "🌶️", "Dry-roasted, curry leaf, black pepper", 14, F.chicken65, { spicy: 2, calories: 480, tags: ["high protein"] }),
      mk("r5m5", "Chicken Kola Urundai", 149, "nonveg", "🧆", "Six minced chicken balls, fried", 10, F.fried, { calories: 410, tags: ["shareable"], serves: 2 }),
      mk("r5m6", "Neer Mor (buttermilk)", 39, "veg", "🥛", "Curry leaf, ginger, chilled", 2, F.shake, { calories: 80 }),
    ],
  },
  {
    id: "r6",
    mcpId: "swg_r_pizza_republic",
    name: "Pizza Republic",
    area: "Adyar",
    cuisines: ["Pizza", "Italian", "Desserts"],
    rating: 4.1,
    ratingCount: 8800,
    distanceKm: 10.2,
    etaMins: 49,
    batchEtaMins: 32,
    lat: 13.0063,
    lng: 80.2574,
    image: F.pizza,
    offer: "50% off your second pizza",
    costForTwo: 500,
    categories: ["pizza"],
    menu: [
      mk("r6m1", "Margherita", 199, "veg", "🍕", "San Marzano, basil, fior di latte", 12, F.pizza, { bestseller: true, rating: 4.3, calories: 780, tags: ["shareable"], serves: 2, maxQty: 3 }),
      mk("r6m2", "Peri Peri Chicken Pizza", 329, "nonveg", "🔥", "Grilled chicken, jalapeño, peri drizzle", 16, F.pizza, { bestseller: true, rating: 4.4, calories: 940, spicy: 2, tags: ["shareable"], serves: 2, maxQty: 3 }),
      mk("r6m3", "Farmhouse Veg Pizza", 289, "veg", "🌽", "Capsicum, corn, onion, mushroom", 15, F.pizza, { calories: 880, tags: ["shareable"], serves: 2 }),
      mk("r6m4", "Garlic Breadsticks", 129, "veg", "🥖", "Six sticks, herb butter", 7, F.burger, { calories: 460, tags: ["shareable"], serves: 2 }),
      mk("r6m5", "Cheesy Dip", 49, "veg", "🧀", "Molten cheddar", 2, F.paneer, { calories: 180, maxQty: 4 }),
      mk("r6m6", "Choco Lava Cake", 99, "veg", "🍫", "Molten centre, 60 seconds", 6, F.dessert, { calories: 380 }),
    ],
  },
  {
    id: "r7",
    mcpId: "swg_r_wok_this_way",
    name: "Wok This Way",
    area: "Velachery",
    cuisines: ["Chinese", "Asian"],
    rating: 4.0,
    ratingCount: 7300,
    distanceKm: 7.8,
    etaMins: 44,
    batchEtaMins: 29,
    lat: 12.9752,
    lng: 80.2146,
    image: F.noodles,
    offer: "Free Coke above ₹349",
    costForTwo: 340,
    categories: ["chinese"],
    menu: [
      mk("r7m1", "Chicken Hakka Noodles", 189, "nonveg", "🍜", "Wok-tossed, spring onion, chilli oil", 12, F.noodles, { bestseller: true, rating: 4.2, calories: 640, spicy: 1 }),
      mk("r7m2", "Veg Fried Rice", 159, "veg", "🍚", "Burnt garlic, crunchy veg", 11, F.noodles, { calories: 590 }),
      mk("r7m3", "Chilli Chicken (dry)", 239, "nonveg", "🌶️", "Crisp-fried, bell pepper, soy glaze", 14, F.chicken65, { bestseller: true, rating: 4.3, spicy: 2, calories: 520, tags: ["shareable"], serves: 2 }),
      mk("r7m4", "Paneer Chilli", 209, "veg", "🧈", "Soft paneer, same wok heat", 13, F.paneer, { spicy: 2, calories: 480 }),
      mk("r7m5", "Chicken Manchurian", 229, "nonveg", "🥡", "Gravy version, goes with rice", 14, F.noodles, { spicy: 1, calories: 560 }),
      mk("r7m6", "Kimchi-style Salad", 79, "veg", "🥬", "Cabbage, chilli, vinegar, sesame", 4, F.bowl, { calories: 120, tags: ["light"] }),
    ],
  },
  {
    id: "r8",
    mcpId: "swg_r_momo_mafia",
    name: "Momo Mafia",
    area: "Thoraipakkam",
    cuisines: ["Momos", "Tibetan", "Late night"],
    rating: 4.4,
    ratingCount: 5100,
    distanceKm: 12.1,
    etaMins: 58,
    batchEtaMins: 40,
    lat: 12.9401,
    lng: 80.2325,
    image: F.momos,
    offer: "8 momos for the price of 6",
    badge: "Late night",
    lateNight: true,
    costForTwo: 280,
    categories: ["momos", "late-night"],
    menu: [
      mk("r8m1", "Steamed Chicken Momos (8)", 179, "nonveg", "🥟", "Thin skin, juicy mince, fiery chutney", 12, F.momos, { bestseller: true, rating: 4.5, calories: 420, spicy: 1, tags: ["shareable"], serves: 2, maxQty: 4 }),
      mk("r8m2", "Veg Momos (8)", 149, "veg", "🥬", "Cabbage, carrot, spring onion", 12, F.momos, { bestseller: true, calories: 380, tags: ["shareable"], serves: 2, maxQty: 4 }),
      mk("r8m3", "Tandoori Momos (6)", 199, "nonveg", "🔥", "Charred, achari marinade", 15, F.momos, { rating: 4.4, spicy: 2, calories: 480 }),
      mk("r8m4", "Chilli Garlic Momos", 189, "veg", "🧄", "Tossed in chilli-garlic butter", 14, F.momos, { spicy: 2, calories: 450 }),
      mk("r8m5", "Momo + Coke combo", 229, "veg", "🥤", "Eight veg momos and a chilled Coke", 14, F.momos, { tags: ["combo"], serves: 1 }),
      mk("r8m6", "Schezwan Chutney", 29, "veg", "🌶️", "Extra tub, house-made", 1, F.momos, { maxQty: 4 }),
    ],
  },
  {
    id: "r9",
    mcpId: "swg_r_punjab_junction",
    name: "Punjab Junction",
    area: "Anna Nagar",
    cuisines: ["North Indian", "Punjabi", "Tandoor"],
    rating: 4.3,
    ratingCount: 11200,
    distanceKm: 13.4,
    etaMins: 64,
    batchEtaMins: 42,
    lat: 13.085,
    lng: 80.2101,
    image: F.paneer,
    offer: "Flat ₹100 off above ₹599",
    costForTwo: 460,
    categories: ["north-indian"],
    menu: [
      mk("r9m1", "Paneer Butter Masala", 249, "veg", "🧈", "Slow-simmered tomato, cream, kasuri methi", 16, F.paneer, { bestseller: true, rating: 4.6, calories: 620, tags: ["shareable"], serves: 2 }),
      mk("r9m2", "Butter Chicken", 299, "nonveg", "🍗", "Tandoori chicken in makhani gravy", 18, F.paneer, { bestseller: true, rating: 4.7, calories: 720, tags: ["shareable"], serves: 2 }),
      mk("r9m3", "Garlic Naan (2)", 79, "veg", "🫓", "Tandoor-fresh, garlic butter", 8, F.pizza, { calories: 320, maxQty: 4 }),
      mk("r9m4", "Dal Makhani", 219, "veg", "🥘", "24-hour simmer, smoked butter", 15, F.paneer, { calories: 480, tags: ["shareable"], serves: 2 }),
      mk("r9m5", "Jeera Rice", 149, "veg", "🍚", "Basmati, ghee, cumin", 10, F.meals, { calories: 390 }),
      mk("r9m6", "Sweet Lassi", 79, "veg", "🥛", "Thick, chilled, malai on top", 3, F.shake, { calories: 260 }),
    ],
  },
  {
    id: "r10",
    mcpId: "swg_r_roll_republic",
    name: "Roll Republic",
    area: "Guindy",
    cuisines: ["Rolls", "Wraps", "Street food"],
    rating: 4.2,
    ratingCount: 6600,
    distanceKm: 8.9,
    etaMins: 41,
    batchEtaMins: 28,
    lat: 13.0067,
    lng: 80.2206,
    image: F.shawarma,
    offer: "Any 3 rolls for ₹399",
    costForTwo: 260,
    categories: ["rolls"],
    menu: [
      mk("r10m1", "Chicken Shawarma Roll", 149, "nonveg", "🌯", "Pickled onion, garlic sauce, warm pita", 8, F.shawarma, { bestseller: true, rating: 4.4, calories: 520, spicy: 1 }),
      mk("r10m2", "Paneer Tikka Roll", 139, "veg", "🧀", "Charred paneer, mint chutney", 8, F.shawarma, { calories: 480 }),
      mk("r10m3", "Egg Double Roll", 129, "egg", "🥚", "Two eggs, onion, pepper", 8, F.shawarma, { calories: 460 }),
      mk("r10m4", "Chicken Tikka Roll", 159, "nonveg", "🔥", "Tandoori tikka, laccha onion", 9, F.shawarma, { rating: 4.5, spicy: 2, calories: 540 }),
      mk("r10m5", "Masala Fries", 99, "veg", "🍟", "Chaat masala, lime", 6, F.burger, { calories: 380, tags: ["shareable"], serves: 2 }),
      mk("r10m6", "Mint Mojito", 89, "veg", "🌿", "Fresh mint, lime, soda", 4, F.shake, { calories: 140 }),
    ],
  },
  {
    id: "r11",
    mcpId: "swg_r_protein_pit",
    name: "Protein Pit",
    area: "OMR",
    cuisines: ["Healthy", "Bowls", "Salads"],
    rating: 4.5,
    ratingCount: 3400,
    distanceKm: 11.7,
    etaMins: 47,
    batchEtaMins: 33,
    lat: 12.9737,
    lng: 80.2448,
    image: F.bowl,
    offer: "Free smoothie on 3 bowls",
    badge: "Macros on every bowl",
    costForTwo: 380,
    categories: ["healthy"],
    menu: [
      mk("r11m1", "Grilled Chicken Protein Bowl", 279, "nonveg", "🥗", "42 g protein, quinoa, roast veg, yogurt dressing", 12, F.bowl, { bestseller: true, rating: 4.6, calories: 520, tags: ["high protein", "bestseller"] }),
      mk("r11m2", "Paneer Quinoa Bowl", 249, "veg", "🥙", "28 g protein, tandoori paneer, greens", 12, F.bowl, { calories: 480, tags: ["high protein"] }),
      mk("r11m3", "Egg White Power Bowl", 219, "egg", "🍳", "32 g protein, six whites, sweet potato", 11, F.bowl, { calories: 440, tags: ["high protein"] }),
      mk("r11m4", "Chicken Caesar Salad", 239, "nonveg", "🥬", "Charred chicken, parmesan, light dressing", 10, F.bowl, { calories: 380, tags: ["light"] }),
      mk("r11m5", "Peanut Butter Smoothie", 149, "veg", "🥤", "Banana, oats, 18 g protein", 5, F.shake, { calories: 320 }),
      mk("r11m6", "Overnight Oats Jar", 129, "veg", "🥣", "Chia, almond milk, berries", 4, F.meals, { calories: 340 }),
    ],
  },
  {
    id: "r12",
    mcpId: "swg_r_sugar_rush",
    name: "Sugar Rush",
    area: "Chromepet",
    cuisines: ["Desserts", "Beverages", "Late night"],
    rating: 4.6,
    ratingCount: 4900,
    distanceKm: 6.9,
    etaMins: 35,
    batchEtaMins: 24,
    lat: 12.9499,
    lng: 80.1417,
    image: F.dessert,
    offer: "20% off on all boxes",
    badge: "Open till 1 am",
    lateNight: true,
    vegOnly: true,
    costForTwo: 240,
    categories: ["desserts", "beverages", "late-night"],
    menu: [
      mk("r12m1", "Gulab Jamun (4 pc)", 99, "veg", "🍮", "Warm, saffron syrup, pistachio", 5, F.dessert, { bestseller: true, rating: 4.7, calories: 460, tags: ["shareable"], serves: 2, maxQty: 3 }),
      mk("r12m2", "Chocolate Brownie + Ice Cream", 149, "veg", "🍫", "Warm brownie, vanilla scoop", 7, F.dessert, { bestseller: true, rating: 4.8, calories: 620 }),
      mk("r12m3", "Thick Cold Coffee", 119, "veg", "☕", "Double shot, no ice-cream shortcuts", 4, F.shake, { calories: 340 }),
      mk("r12m4", "Death by Chocolate Shake", 169, "veg", "🥤", "Brownie chunks, chocolate, cream", 6, F.shake, { calories: 680 }),
      mk("r12m5", "Rasmalai (2 pc)", 119, "veg", "🍥", "Thickened milk, cardamom", 5, F.dessert, { calories: 420 }),
      mk("r12m6", "Brownie Box (4)", 349, "veg", "🎁", "Four brownies, share it or don't", 8, F.dessert, { calories: 1600, tags: ["shareable"], serves: 4, maxQty: 2 }),
    ],
  },
];

// ─── Catalogue helpers ───────────────────────────────────────────────────────

export function allMenuItems() {
  return RESTAURANTS.flatMap((r) =>
    r.menu.map((m) => ({ ...m, restaurantId: r.id, restaurantName: r.name }))
  );
}

export function findItem(restaurantId: string, itemId: string) {
  const r = RESTAURANTS.find((x) => x.id === restaurantId);
  return r?.menu.find((m) => m.id === itemId);
}

export function findRestaurant(id: string) {
  return RESTAURANTS.find((r) => r.id === id);
}

export function restaurantForCategory(categoryId: string) {
  if (categoryId === "late-night") return RESTAURANTS.filter((r) => r.lateNight);
  return RESTAURANTS.filter((r) => r.categories.includes(categoryId));
}

/**
 * Every dish that belongs to a browse category. The storefront uses this to
 * show real food the moment a chip is tapped — not just a filtered kitchen
 * list. Falls back to an item-name/tag match so a category can never be empty.
 */
export function dishesForCategory(categoryId: string) {
  const kitchens = new Set(restaurantForCategory(categoryId).map((r) => r.id));
  const all = allMenuItems();
  const direct = all.filter((i) => kitchens.has(i.restaurantId));
  if (direct.length > 0) return direct;
  const label = (CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId).toLowerCase();
  return all.filter((i) =>
    `${i.name} ${i.desc} ${i.tags?.join(" ") ?? ""}`.toLowerCase().includes(label)
  );
}

/** Count per browse chip, so the storefront can label the categories honestly. */
export function categoryCounts() {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, dishesForCategory(c.id).length]));
}

/** Every dish that belongs in a collection rail. */
export function itemsForCollection(kind: Collection["kind"]) {
  const all = allMenuItems();
  switch (kind) {
    case "bestseller":
      return all.filter((i) => i.bestseller);
    case "budget":
      return all.filter((i) => i.price <= 150);
    case "late":
      return all.filter((i) => RESTAURANTS.find((r) => r.id === i.restaurantId)?.lateNight);
    case "veg":
      return all.filter((i) => i.diet === "veg" && RESTAURANTS.find((r) => r.id === i.restaurantId)?.vegOnly);
    case "share":
      return all.filter((i) => (i.serves ?? 1) >= 2 && i.price <= 350);
    case "new":
      return all.filter((i) => ["r5", "r8", "r11", "r12"].includes(i.restaurantId));
  }
}

export function findCollection(slug: string) {
  return COLLECTIONS.find((c) => c.slug === slug);
}

export interface SearchHit {
  type: "dish" | "restaurant";
  id: string;
  title: string;
  subtitle: string;
  price?: number;
  image: string;
  href: string;
  diet?: MenuItem["diet"];
  rating?: number;
  bestseller?: boolean;
  restaurantId?: string;
  itemId?: string;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD");

/** One search index for the ⌘K palette, the search page and the API. */
export function searchCatalogue(query: string, limit = 24): SearchHit[] {
  const q = norm(query.trim());
  if (!q) return [];

  const scored: { hit: SearchHit; score: number }[] = [];

  for (const r of RESTAURANTS) {
    const hay = norm(`${r.name} ${r.area} ${r.cuisines.join(" ")}`);
    const idx = hay.indexOf(q);
    if (idx >= 0) {
      scored.push({
        score: idx === 0 ? 100 : 60,
        hit: {
          type: "restaurant",
          id: r.id,
          title: r.name,
          subtitle: `${r.cuisines.join(" · ")} · ${r.area} · ${r.batchEtaMins} min`,
          image: r.image,
          href: `/store/${r.id}`,
          rating: r.rating,
        },
      });
    }
  }

  for (const item of allMenuItems()) {
    const r = RESTAURANTS.find((x) => x.id === item.restaurantId)!;
    const hay = norm(`${item.name} ${item.desc} ${item.tags?.join(" ") ?? ""} ${r.name} ${r.cuisines.join(" ")}`);
    const idx = hay.indexOf(q);
    if (idx >= 0) {
      scored.push({
        score: norm(item.name).indexOf(q) === 0 ? 90 : 40,
        hit: {
          type: "dish",
          id: item.id,
          title: item.name,
          subtitle: `${r.name} · ₹${item.price} · ${item.prepMins} min`,
          price: item.price,
          image: item.image,
          href: `/store/${r.id}?item=${item.id}`,
          diet: item.diet,
          bestseller: item.bestseller,
          restaurantId: r.id,
          itemId: item.id,
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || (b.hit.rating ?? 0) - (a.hit.rating ?? 0))
    .slice(0, limit)
    .map((s) => s.hit);
}

// Survey: n = 214 students, 3 campuses, Feb–Mar (see docs/RESEARCH.md for the
// instrument). Numbers are the ones used on the slide and in the app.
export const SURVEY = {
  n: 214,
  campuses: 3,
  findings: [
    { stat: 71, label: "have abandoned an order at the delivery-fee screen", note: "₹40–70 fee on a ₹170 meal" },
    { stat: 64, label: "say food arrives lukewarm at least half the time", note: "9–14 km rider trips" },
    { stat: 58, label: "have ordered 'together' via a WhatsApp group in the last month", note: "manual, lossy coordination" },
    { stat: 47, label: "have chased someone for a split bill in the last month", note: "the social tax" },
  ],
  quotes: [
    { text: "Four of us want biryani. One person orders, then three of us forget to pay him. Every single week.", who: "3rd-year, Block C" },
    { text: "By the time it reaches the gate, the fries are sad and the bill is ₹70 more than the food.", who: "2nd-year, Block A" },
    { text: "We order at 9:40 because after 10 the app says 'no partners nearby'.", who: "Hostel warden, Block C" },
  ],
};

export const ASSUMPTIONS = {
  // per student, per month
  soloAov: 178,
  soloMealsPerMonth: 8,
  soloFee: 59, // ₹54 delivery + ₹5 platform
  soloRiderCost: 55,
  groupSize: 3.4,
  groupBasket: 486,
  spendPerMealInCircle: 143, // 486 / 3.4
  frequencyLift: 1.38, // meals 8 → 11/month; the fee-elasticity assumption the pilot tests
  circleOrdersPerMonth: 3.2, // 11 meals / 3.4 heads
  circleFee: 9, // hub pickup, all tiers unlocked
  // batch economics
  batchRunCost: 65,
  batchOrdersPerRun: 8,
  dropPointCost: 7,
  batchSuccessRate: 0.7,
  // pilot
  activeOrderingStudentsPerCampus: 1700,
  mealsPerDayPerCampus: 620,
};
