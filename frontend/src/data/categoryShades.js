import shadeLvt from "@/assets/shade-lvt.jpg";
import shadeSpc from "@/assets/shade-spc.jpg";
import shadePvc from "@/assets/shade-pvc.jpg";
import shadeVinylSheets from "@/assets/shade-vinyl-sheets.jpg";
import shadeWpc from "@/assets/shade-wpc.jpg";
import shadeEngineeredWood from "@/assets/shade-engineered-wood.jpg";
import shadeLaminate from "@/assets/shade-laminate.jpg";
import shadeParquet from "@/assets/shade-parquet.jpg";
import shadeSolidHardwood from "@/assets/shade-solid-hardwood.jpg";
import shadeCementTiles from "@/assets/shade-cement-tiles.jpg";
import shadeCeramicTiles from "@/assets/shade-ceramic-tiles.jpg";
import shadeMosaicTiles from "@/assets/shade-mosaic-tiles.jpg";
import shadePorcelainTiles from "@/assets/shade-porcelain-tiles.jpg";
import shadeTerrazzo from "@/assets/shade-terrazzo-tiles.jpg";
import shadeVitrifiedTiles from "@/assets/shade-vitrified-tiles.jpg";
import shadeAreaRugs from "@/assets/shade-area-rugs.jpg";
import shadeCarpetTiles from "@/assets/shade-carpet-tiles.jpg";
import shadeWallCarpet from "@/assets/shade-wall-carpet.jpg";
import shadeOutdoorTiles from "@/assets/shade-outdoor-tiles.jpg";
import shadeStonePavers from "@/assets/shade-stone-pavers.jpg";
import shadeTimberDecking from "@/assets/shade-timber-decking.jpg";
import shadeWpcDecking from "@/assets/shade-wpc-decking.jpg";
import shadeGranite from "@/assets/shade-granite.jpg";
import shadeLimestone from "@/assets/shade-limestone.jpg";
import shadeMarble from "@/assets/shade-marble.jpg";
import shadeSandstone from "@/assets/shade-sandstone.jpg";
import shadeSlate from "@/assets/shade-slate.jpg";
export const categoryShades = {
  vinyl: [{
    id: "spc",
    name: "SPC (Stone Plastic Composite)",
    description: "Rigid core, waterproof planks",
    startingPrice: 48,
    image: shadeSpc,
    popular: true
  }, {
    id: "lvt",
    name: "LVT (Luxury Vinyl Tile)",
    description: "Realistic wood & stone look",
    startingPrice: 42,
    image: shadeLvt
  }, {
    id: "wpc",
    name: "WPC (Wood Plastic Composite)",
    description: "Wood-plastic composite",
    startingPrice: 55,
    image: shadeWpc
  }, {
    id: "pvc",
    name: "PVC Flooring",
    description: "Durable, easy to maintain",
    startingPrice: 28,
    image: shadePvc
  }, {
    id: "vinyl-sheets",
    name: "Vinyl Roll / Sheet Vinyl",
    description: "Seamless coverage",
    startingPrice: 22,
    image: shadeVinylSheets
  }],
  wood: [{
    id: "solid-hardwood",
    name: "Solid Wood Flooring",
    description: "Pure natural timber",
    startingPrice: 180,
    image: shadeSolidHardwood
  }, {
    id: "engineered-wood",
    name: "Engineered Wood Flooring",
    description: "Multi-layer stability",
    startingPrice: 95,
    image: shadeEngineeredWood
  }, {
    id: "laminate",
    name: "Laminate Wooden Flooring",
    description: "Affordable wood look",
    startingPrice: 38,
    image: shadeLaminate
  }, {
    id: "parquet",
    name: "Parquet Flooring",
    description: "Herringbone elegance",
    startingPrice: 130,
    image: shadeParquet
  }, {
    id: "bamboo",
    name: "Bamboo Flooring",
    description: "Eco-friendly & durable",
    startingPrice: 110,
    image: shadeEngineeredWood
  }],
  tile: [{
    id: "ceramic-tiles",
    name: "Ceramic Tiles",
    description: "Classic versatile finish",
    startingPrice: 45,
    image: shadeCeramicTiles
  }, {
    id: "porcelain-tiles",
    name: "Porcelain Tiles",
    description: "Dense, durable luxury",
    startingPrice: 65,
    image: shadePorcelainTiles
  }, {
    id: "vitrified-tiles",
    name: "Vitrified Tiles",
    description: "Low-absorption, glossy",
    startingPrice: 55,
    image: shadeVitrifiedTiles
  }, {
    id: "marble-tiles",
    name: "Marble Tiles",
    description: "Luxury natural stone",
    startingPrice: 250,
    image: shadeMarble
  }, {
    id: "granite-tiles",
    name: "Granite Tiles",
    description: "Hard-wearing natural stone",
    startingPrice: 200,
    image: shadeGranite
  }, {
    id: "mosaic-tiles",
    name: "Mosaic Tiles",
    description: "Decorative small-format",
    startingPrice: 120,
    image: shadeMosaicTiles
  }, {
    id: "cement-tiles",
    name: "Cement Tiles",
    description: "Handcrafted artisan style",
    startingPrice: 85,
    image: shadeCementTiles
  }, {
    id: "terrazzo-tiles",
    name: "Terrazzo Tiles",
    description: "Speckled modern look",
    startingPrice: 150,
    image: shadeTerrazzo
  }],
  carpet: [{
    id: "wall-to-wall",
    name: "Wall to Wall Carpet",
    description: "Full room luxury",
    startingPrice: 45,
    image: shadeWallCarpet
  }, {
    id: "carpet-tiles",
    name: "Carpet Tiles",
    description: "Modular, replaceable",
    startingPrice: 35,
    image: shadeCarpetTiles
  }, {
    id: "broadloom",
    name: "Broadloom Carpet",
    description: "Wide-roll commercial carpet",
    startingPrice: 55,
    image: shadeWallCarpet
  }, {
    id: "artificial-grass",
    name: "Artificial Grass",
    description: "Low-maintenance green",
    startingPrice: 40,
    image: shadeOutdoorTiles
  }, {
    id: "area-rugs",
    name: "Area Rugs",
    description: "Accent & decor pieces",
    startingPrice: 75,
    image: shadeAreaRugs
  }],
  outdoor: [{
    id: "decking",
    name: "Decking (WPC / Wooden)",
    description: "Composite & timber decks",
    startingPrice: 85,
    image: shadeWpcDecking
  }, {
    id: "outdoor-tiles",
    name: "Outdoor Tiles",
    description: "Weather-resistant tiles",
    startingPrice: 60,
    image: shadeOutdoorTiles
  }, {
    id: "interlocking-pavers",
    name: "Interlocking Pavers",
    description: "Durable interlocking blocks",
    startingPrice: 70,
    image: shadeStonePavers
  }, {
    id: "artificial-grass-outdoor",
    name: "Artificial Grass",
    description: "Outdoor synthetic turf",
    startingPrice: 40,
    image: shadeOutdoorTiles
  }, {
    id: "rubber-flooring",
    name: "Rubber Flooring",
    description: "Shock-absorbent rubber",
    startingPrice: 45,
    image: shadeStonePavers
  }, {
    id: "sports-flooring",
    name: "Sports Flooring",
    description: "Professional sports surfaces",
    startingPrice: 60,
    image: shadeOutdoorTiles
  }, {
    id: "epoxy-coating",
    name: "Epoxy Outdoor Coating",
    description: "Seamless resin coating",
    startingPrice: 50,
    image: shadeStonePavers
  }, {
    id: "stone-pavers",
    name: "Stone Pavers",
    description: "Natural stone pathways",
    startingPrice: 90,
    image: shadeStonePavers
  }, {
    id: "timber-decking",
    name: "Timber Decking",
    description: "Classic warm decking",
    startingPrice: 120,
    image: shadeTimberDecking
  }, {
    id: "wpc-decking",
    name: "WPC Decking",
    description: "Low-maintenance composite",
    startingPrice: 85,
    image: shadeWpcDecking
  }],
  stone: [{
    id: "granite",
    name: "Granite",
    description: "Speckled natural beauty",
    startingPrice: 200,
    image: shadeGranite
  }, {
    id: "limestone",
    name: "Limestone",
    description: "Subtle warm elegance",
    startingPrice: 160,
    image: shadeLimestone
  }, {
    id: "marble",
    name: "Marble",
    description: "Luxury veined finish",
    startingPrice: 250,
    image: shadeMarble
  }, {
    id: "sandstone",
    name: "Sandstone",
    description: "Earthy desert palette",
    startingPrice: 140,
    image: shadeSandstone
  }, {
    id: "slate",
    name: "Slate",
    description: "Cool blue-grey tones",
    startingPrice: 130,
    image: shadeSlate
  }, {
    id: "travertine",
    name: "Travertine",
    description: "Warm textured stone",
    startingPrice: 180,
    image: shadePorcelainTiles
  }]
};
export const getCategoryShades = categoryId => {
  return categoryShades[categoryId] || [];
};