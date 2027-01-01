// Made-up demo data. No real person, shop, phone number, bank account or brand is meant. Prices are LKR cents.
export const DOMAIN = "demo.acyncravers.invalid"; // .invalid can never receive email (RFC 2606)
export const ADMIN_EMAIL = `admin@${DOMAIN}`;

export const PLANS = [
  { slug: "basic", name: "Basic", priceCents: 1_500_00, maxProducts: 20, featuredSlots: 0, sortOrder: 1 },
  { slug: "pro", name: "Pro", priceCents: 3_500_00, maxProducts: 100, featuredSlots: 2, sortOrder: 2 },
  { slug: "premium", name: "Premium", priceCents: 7_500_00, maxProducts: 500, featuredSlots: 6, sortOrder: 3 },
];

export const CATEGORIES = {
  "t-shirts": "T-shirts",
  sunglasses: "Sunglasses",
  "hand-fans": "Hand fans",
  "scarves-bandanas": "Scarves & bandanas",
  "glow-led": "Glow & LED",
  accessories: "Accessories",
} as const;
export type CategorySlug = keyof typeof CATEGORIES;

type Variant = { size?: string; colour?: string; priceCents?: number; stock: number };
export type DemoProduct = { slug: string; name: string; category: CategorySlug; priceCents: number; description: string; variants: Variant[]; featured?: boolean; draft?: boolean };
export type DemoShop = {
  key: string;
  owner: string;
  shopName: string;
  slug: string;
  description: string;
  colour: string;
  plan: string;
  fee: number;
  freeOver?: number;
  far?: number; // Jaffna and Mannar
  products: DemoProduct[];
};

const sizes = (stock: number[], colour?: string): Variant[] => ["S", "M", "L", "XL"].map((size, i) => ({ size, colour, stock: stock[i] ?? 0 }));
const colours = (stock: Record<string, number>): Variant[] => Object.entries(stock).map(([colour, n]) => ({ colour, stock: n }));

export const SHOPS: DemoShop[] = [
  {
    key: "lumen", owner: "Demo Seller One", shopName: "Lumen Lab (Demo)", slug: "lumen-lab-demo", colour: "#00e5ff", plan: "premium", fee: 350_00, freeOver: 10_000_00, far: 600_00,
    description: "Demo shop. Light-up gear for night events: LED gloves, fibre whips and glow packs.",
    products: [
      { slug: "led-finger-gloves", name: "LED finger gloves", category: "glow-led", priceCents: 3_450_00, featured: true, description: "Soft stretch gloves with a colour-changing light in each fingertip. Seven modes. Batteries included.", variants: [{ size: "S/M", stock: 14 }, { size: "L/XL", stock: 9 }] },
      { slug: "fibre-optic-whip", name: "Fibre optic light whip", category: "glow-led", priceCents: 4_900_00, featured: true, description: "A 180 cm fibre whip on a turning handle. Recharges over USB-C and runs for about five hours.", variants: [{ stock: 8 }] },
      { slug: "glow-stick-party-pack", name: "Glow stick party pack, 50 sticks", category: "glow-led", priceCents: 1_650_00, description: "Fifty glow sticks in five colours with bracelet joiners. They glow for eight to ten hours.", variants: [{ stock: 60 }] },
      { slug: "light-up-shoelaces", name: "Light-up shoelaces", category: "glow-led", priceCents: 1_200_00, description: "Waterproof LED laces with three flash speeds.", variants: colours({ Blue: 20, Pink: 17, Green: 0 }) },
      { slug: "el-wire-cat-ears", name: "EL wire cat ears", category: "accessories", priceCents: 2_250_00, description: "A padded headband with glowing wire ears. The battery pack clips on at the back.", variants: colours({ Pink: 12, Purple: 6 }) },
      { slug: "pixel-led-backpack", name: "Pixel LED backpack", category: "accessories", priceCents: 14_500_00, description: "A 20 litre bag with a small programmable screen. Power bank not included.", variants: [{ stock: 3 }] },
    ],
  },
  {
    key: "bass", owner: "Demo Seller Two", shopName: "Bass Threads (Demo)", slug: "bass-threads-demo", colour: "#ff2bd6", plan: "pro", fee: 300_00,
    description: "Demo shop. Festival tees and light layers, printed in small runs.",
    products: [
      { slug: "sunrise-set-tee", name: "Sunrise Set oversized tee", category: "t-shirts", priceCents: 3_200_00, featured: true, description: "Heavy cotton with a dropped shoulder and a sunrise print across the back.", variants: [...sizes([6, 10, 8, 4], "Black"), ...sizes([3, 5, 5, 2], "White")] },
      { slug: "warehouse-tee", name: "Warehouse tee", category: "t-shirts", priceCents: 2_750_00, description: "A plain black tee with a reflective back print.", variants: sizes([5, 9, 7, 3]) },
      { slug: "mesh-festival-top", name: "Mesh festival top", category: "t-shirts", priceCents: 2_950_00, description: "Light mesh that stays cool in a crowd. Wear it alone or over a vest.", variants: sizes([4, 6, 4, 0]) },
      { slug: "uv-tie-dye-tee", name: "UV tie-dye tee", category: "t-shirts", priceCents: 3_600_00, description: "Each one is different. The colours glow under UV light.", variants: sizes([2, 4, 4, 1]) },
      { slug: "rave-bandana", name: "Geometric rave bandana", category: "scarves-bandanas", priceCents: 950_00, description: "A soft cotton square, 55 cm across.", variants: colours({ Cyan: 25, Magenta: 22 }) },
      { slug: "next-season-hoodie", name: "Next season hoodie", category: "t-shirts", priceCents: 6_900_00, draft: true, description: "Not published yet: shows how a draft stays private.", variants: sizes([0, 0, 0, 0]) },
    ],
  },
  {
    key: "shade", owner: "Demo Seller Three", shopName: "Shade Theory (Demo)", slug: "shade-theory-demo", colour: "#a78bfa", plan: "basic", fee: 250_00, freeOver: 5_000_00,
    description: "Demo shop. Sunglasses for late sets and early mornings.",
    products: [
      { slug: "kaleidoscope-glasses", name: "Kaleidoscope glasses", category: "sunglasses", priceCents: 2_850_00, description: "Cut lenses split every light into patterns. Don't walk or drive in them.", variants: colours({ Gold: 9, Black: 11 }) },
      { slug: "wraparound-shades", name: "Chrome wraparound shades", category: "sunglasses", priceCents: 2_400_00, description: "A light frame with mirrored lenses.", variants: colours({ Silver: 15, Blue: 7 }) },
      { slug: "diffraction-glasses", name: "Diffraction glasses", category: "sunglasses", priceCents: 1_450_00, description: "Turns point lights into small rainbows.", variants: [{ stock: 30 }] },
      { slug: "clear-lens-goggles", name: "Dust goggles", category: "sunglasses", priceCents: 3_900_00, description: "Foam-lined goggles for dusty outdoor stages.", variants: colours({ Black: 5, Copper: 1 }) },
      { slug: "glasses-chain", name: "Beaded glasses chain", category: "accessories", priceCents: 850_00, description: "Keeps your shades with you while you dance.", variants: [{ stock: 40 }] },
    ],
  },
  {
    key: "breeze", owner: "Demo Seller Four", shopName: "Breeze Supply (Demo)", slug: "breeze-supply-demo", colour: "#a3ff12", plan: "basic", fee: 0,
    description: "Demo shop. Fans, scarves and small things that make a long night easier.",
    products: [
      { slug: "bamboo-clack-fan", name: "Bamboo clack fan, 33 cm", category: "hand-fans", priceCents: 2_100_00, description: "A large folding fan with a loud clack. Strong bamboo ribs.", variants: colours({ Holographic: 18, Black: 14 }) },
      { slug: "uv-hand-fan", name: "UV print hand fan", category: "hand-fans", priceCents: 1_750_00, description: "A folding fan with a print that glows under UV light.", variants: [{ stock: 22 }] },
      { slug: "cooling-scarf", name: "Cooling scarf", category: "scarves-bandanas", priceCents: 1_300_00, description: "Soak it, wring it out and wear it. Stays cool for hours.", variants: colours({ Blue: 16, Grey: 13 }) },
      { slug: "ear-plugs", name: "Reusable ear plugs with case", category: "accessories", priceCents: 1_900_00, description: "Lowers the volume but keeps the music clear. Washable.", variants: [{ stock: 35 }] },
      { slug: "hydration-pack", name: "Hydration pack, 2 litres", category: "accessories", priceCents: 7_800_00, description: "A slim pack with a water bladder and two small pockets.", variants: colours({ Black: 6, Holographic: 2 }) },
    ],
  },
];

/** Waiting for approval, to show the admin's side without uploading anything. */
export const PENDING_SHOP = { key: "pending", owner: "Demo Seller Five", shopName: "Echo Beads (Demo)", slug: "echo-beads-demo", description: "Demo application, waiting for an admin. Hand-made bead bracelets." };

export const CUSTOMERS = [
  { key: "one", name: "Demo Customer One", phone: "+94770000011", line1: "1 Example Road", city: "Colombo", district: "Colombo" },
  { key: "two", name: "Demo Customer Two", phone: "+94770000012", line1: "2 Example Lane", city: "Kandy", district: "Kandy" },
  { key: "three", name: "Demo Customer Three", phone: "+94770000013", line1: "3 Example Street", city: "Galle", district: "Galle" },
  { key: "four", name: "Demo Customer Four", phone: "+94770000014", line1: "4 Example Avenue", city: "Jaffna", district: "Jaffna" },
] as const;

/** `to`: how far each shop's part goes. `cash`: the shop also records the money. `customer: null` = a guest. */
export const ORDERS: { customer: (typeof CUSTOMERS)[number]["key"] | null; daysAgo: number; items: [product: string, quantity: number][]; to: "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED"; cash?: boolean; coupon?: string; review?: [number, string] }[] = [
  { customer: "one", daysAgo: 21, items: [["led-finger-gloves", 1], ["glow-stick-party-pack", 2]], to: "DELIVERED", cash: true, review: [5, "Bright and comfortable. (Demo review)"] },
  { customer: "two", daysAgo: 16, items: [["sunrise-set-tee", 2]], to: "DELIVERED", cash: true, review: [4, "Good print, fits large. (Demo review)"] },
  { customer: "three", daysAgo: 12, items: [["kaleidoscope-glasses", 1]], to: "DELIVERED", cash: true, coupon: "DEMO10", review: [5, "Great at the light show. (Demo review)"] },
  { customer: "one", daysAgo: 6, items: [["bamboo-clack-fan", 1]], to: "DELIVERED" },
  { customer: "two", daysAgo: 4, items: [["fibre-optic-whip", 1], ["warehouse-tee", 1]], to: "SHIPPED" },
  { customer: "four", daysAgo: 3, items: [["glow-stick-party-pack", 1]], to: "SHIPPED" },
  { customer: "three", daysAgo: 2, items: [["cooling-scarf", 2]], to: "CONFIRMED" },
  { customer: "four", daysAgo: 2, items: [["wraparound-shades", 1]], to: "CANCELLED" },
  { customer: "one", daysAgo: 1, items: [["mesh-festival-top", 1]], to: "PENDING" },
  { customer: null, daysAgo: 1, items: [["ear-plugs", 2], ["diffraction-glasses", 1]], to: "PENDING" },
];
