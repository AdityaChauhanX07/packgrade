import { indexRules } from "./taxonomy";

export const materialClasses = {
  clearPet: { name: "Clear PET", share: 100, reason: "Clear PET has an established recycling stream." },
  pet: { name: "PET", share: 90, reason: "The colour is unspecified. Clear PET has more recycling options." },
  colouredPet: { name: "Coloured PET", share: 70, reason: "Colour limits the uses of the recycled PET." },
  opaquePet: { name: "Opaque PET", share: 30, reason: "Opaque PET is difficult to separate from clear PET." },
  petg: { name: "PETG", share: 10, reason: "PETG is incompatible with the PET recycling stream." },
  hdpe: { name: "HDPE", share: 100, reason: "Rigid HDPE has an established recycling stream." },
  pp: { name: "PP", share: 80, reason: "Rigid PP can be recycled where collection and sorting accept it." },
  pe: { name: "PE", share: 80, reason: "Rigid PE can be recycled. The density is unspecified." },
  ldpe: { name: "LDPE or LLDPE", share: 40, reason: "LDPE and LLDPE often need a separate collection stream." },
  ps: { name: "Polystyrene", share: 10, reason: "Few collection programmes accept polystyrene packaging." },
  eps: { name: "Expanded polystyrene", share: 0, reason: "Foam has few household collection routes." },
  pvc: { name: "PVC or PVDC", share: 0, reason: "PVC and PVDC can contaminate other plastic recycling streams." },
  otherPlastic: { name: "Other plastic", share: 0, reason: "This polymer has limited packaging recycling routes." },
  compostable: { name: "Compostable or biodegradable plastic", share: 0, reason: "This plastic is incompatible with conventional plastic recycling." },
  plastic: { name: "Unspecified plastic", share: 40, reason: "The polymer is unspecified, so the recycling route is uncertain." },
  softPlastic: { name: "Unspecified soft plastic", share: 20, reason: "Soft plastic often needs separate collection." },
  hardPlastic: { name: "Unspecified hard plastic", share: 50, reason: "Recyclability depends on the polymer." },
  metallised: { name: "Metallised film", share: 0, reason: "Recyclers cannot readily separate the metal coating from the film." },
  composite: { name: "Composite", share: 0, reason: "Recyclers cannot readily separate the bonded materials." },
  coatedPaper: { name: "Coated paper", share: 30, reason: "Some paper mills can remove the coating." },
  carton: { name: "Beverage carton", share: 40, reason: "The fibre needs a dedicated carton recycling stream." },
  paper: { name: "Paper or cardboard", share: 100, reason: "Paper and cardboard have established recycling streams." },
  waxedPaper: { name: "Baking or waxed paper", share: 0, reason: "Wax or non-stick treatments interfere with pulping." },
  glass: { name: "Glass", share: 100, reason: "Container glass has an established recycling stream." },
  specialGlass: { name: "Leaded or metal-backed glass", share: 0, reason: "This glass is incompatible with container-glass recycling." },
  aluminium: { name: "Aluminium", share: 100, reason: "Rigid aluminium has an established recycling stream." },
  foil: { name: "Thin aluminium or foil", share: 60, reason: "Small pieces can be lost during sorting." },
  steel: { name: "Steel", share: 100, reason: "Sorting plants can recover steel with magnets." },
  metal: { name: "Unspecified metal", share: 90, reason: "Most packaging metals can be recovered. The alloy is unspecified." },
  wood: { name: "Wood or cork", share: 30, reason: "Wood and cork usually need collection outside packaging recycling." },
  textile: { name: "Textile", share: 30, reason: "Textiles generally need separate collection." },
  ceramic: { name: "Ceramic or porcelain", share: 0, reason: "Ceramics can damage recycled container glass." },
  battery: { name: "Battery", share: 0, reason: "Batteries need dedicated collection." },
  unknown: { name: "Unknown material", share: 0, reason: "The material lacks enough detail to establish a recycling route." },
} as const;

export type Material = keyof typeof materialClasses;

export const materialRules = indexRules<Material | "gas">({
  clearPet: ["pet-transparent", "rpet-transparent"],
  pet: ["pet-1-polyethylene-terephthalate"],
  colouredPet: ["pet-colored"],
  opaquePet: ["pet-opaque"],
  petg: ["petg-polyethylene-terephthalate-glycol"],
  hdpe: ["hdpe-2-high-density-polyethylene", "biohdpe-biobased-hdpe"],
  pp: ["pp-5-polypropylene"],
  pe: ["pe-7-polyethylene", "mdpe-medium-density-polyethylene"],
  ldpe: ["ldpe-4-low-density-polyethylene", "lldpe-linear-low-density-polyethylene", "bio-ldpe-biobased-ldpe"],
  ps: ["ps-6-polystyrene"],
  eps: ["eps-expanded-polystyrene"],
  pvc: ["pvc-3-polyvinyl-chloride", "pvdc-7-polyvinylidene-chloride"],
  otherPlastic: ["o-7-other-plastics", "silicone", "rubber", "cellophane", "mixed-plastics"],
  compostable: ["pla-polylactic-acid", "biodegradable-plastic"],
  plastic: ["plastic", "adhesive-plastic-tape"],
  softPlastic: ["soft-plastic"],
  hardPlastic: ["hard-plastic"],
  metallised: ["petmet-metalized-polyethylene-terephthalate", "pemet-metalized-polyethylene"],
  composite: ["composite-material"],
  coatedPaper: ["paper-and-plastic"],
  carton: ["tetra-pak", "sig", "elopak", "italpack"],
  paper: ["paper-or-cardboard", "cellulose", "washi-tape"],
  waxedPaper: ["baking-paper", "wax"],
  glass: ["glass"],
  specialGlass: ["light-leaded-glass", "76-gl-leaded-glass", "copper-mixed-copper-backed-glass", "silver-mixed-silver-backed-glass", "gold-mixed-gold-backed-glass"],
  aluminium: ["aluminium"],
  foil: ["light-aluminium"],
  steel: ["steel"],
  metal: ["metal"],
  wood: ["wood", "cork"],
  textile: ["textile", "fabric", "61-tex-jute"],
  ceramic: ["ceramic", "porcelain", "sandstone"],
  battery: ["lead-acid-battery", "alkaline-battery", "nickel-cadmium-battery", "nickel-metal-hydride-battery", "lithium-battery", "silver-oxide-battery", "zinc-carbon-battery"],
  unknown: ["unknown"],
  gas: ["gas"],
});

export const petMaterials = new Set<Material>(["clearPet", "pet", "colouredPet", "opaquePet"]);
export const plastics = new Set<Material>([
  ...petMaterials, "petg", "hdpe", "pp", "pe", "ldpe", "ps", "eps", "pvc",
  "otherPlastic", "compostable", "plastic", "softPlastic", "hardPlastic",
]);
export const problemPlastics = new Set<Material>(["ps", "eps", "pvc", "petg", "otherPlastic"]);
export const unspecifiedMaterials = new Set<Material>(["plastic", "softPlastic", "hardPlastic", "metal", "unknown"]);
export const paperMaterials = new Set<Material>(["paper", "coatedPaper", "waxedPaper"]);
export const glassMaterials = new Set<Material>(["glass", "specialGlass"]);
export const metalMaterials = new Set<Material>(["metal", "aluminium", "foil", "steel"]);
