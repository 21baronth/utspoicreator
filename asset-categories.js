/* Browse stock assets by use. Package names and saved asset IDs stay intact. */
(() => {
  const chainLink = new Set([
    "/Game/PolygonMilitary/Meshes/Props/SM_Prop_Fence_01.SM_Prop_Fence_01",
    "/Game/PolygonApocalypse/Meshes/Props/SM_Prop_Fence_01.SM_Prop_Fence_01"
  ]);
  const rules = (value, entries, fallback) =>
    entries.find(([,pattern]) => pattern.test(value))?.[0] || fallback;

  const buildingParts = [
    ["Doors & gates", /\b(?:door|doors|gate|shutter|hatch|opening|doorway)\b/],
    ["Windows & glass", /\b(?:window|glass|bars)\b/],
    ["Walls & trim", /\b(?:wall|walls|trim|beam|plank|skirt|pillar|corner|support)\b/],
    ["Roofs & ceilings", /\b(?:roof|ceiling|canopy|awning|tarp|cover|shade)\b/],
    ["Floors & foundations", /\b(?:floor|foundation|base|slab)\b/],
    ["Stairs & ladders", /\b(?:stairs|ladder|ramp|steps)\b/],
    ["Shopfronts & signs", /\b(?:sign|front|poster)\b/],
    ["Interior fittings", /\b(?:booth|seat|stool|bench|table|counter|interior)\b/],
    ["Fencing & enclosures", /\b(?:fence|fencing|sandbags)\b/]
  ];
  const buildingUses = [
    ["Homes & trailers", /\b(?:house|farmhouse|trailer|apartment|rise)\b/],
    ["Shops & service stations", /\b(?:shop|repair|garage|gas station|warehouse|dock)\b/],
    ["Dining & lodging", /\b(?:diner|motel|saloon|hotel|restaurant)\b/],
    ["Farm buildings", /\b(?:barn|silo|greenhouse|outhouse|shed)\b/],
    ["Civic & town buildings", /\b(?:church|village|station)\b/],
    ["Shelters & outposts", /\b(?:tent|shelter|barracks|bunker|military|hangar|hanger)\b/],
    ["Ruins", /\b(?:ruins|destroyed)\b/]
  ];
  function buildings(name) {
    if (/^(?:village|bunker|base)\b/.test(name)) {
      const family = /\bvillage\b/.test(name) ? "Village" : /\bbunker\b/.test(name) ? "Bunker" : "Military base";
      return ["Modular kits", family, rules(name,buildingParts,"Structures & entrances")];
    }
    const part = rules(name,buildingParts,null);
    if (part) return ["Building parts",part];
    if (/\b(?:tower|crane|walkway|bridge|helipad|heli pad|industrial)\b/.test(name))
      return ["Infrastructure","Industrial & utilities"];
    return ["Buildings & shelters",rules(name,buildingUses,"Other structures")];
  }

  function fenceGroup(asset,name) {
    if (chainLink.has(asset.id)) return "Chain-link panels";
    return rules(name,[
      ["Gates & doors",/\b(?:gate|door)\b/],
      ["Wooden fences",/\b(?:wood|painted|stick|high)\b/],
      ["Wire & posts",/\b(?:wire|post|pole)\b/],
      ["Damaged & makeshift fences",/\b(?:damaged|makeshift|destructive|part\d+)\b/],
      ["Barricades & guardrails",/\b(?:barrier|barricade|guardrail|railing|bollard)\b/]
    ],"Other fences");
  }

  function vehicleGroup(name) {
    return rules(name,[
      ["Wrecks",/\b(?:wreck|wrecked|destroyed)\b/],
      ["Wheels & suspension",/\b(?:wheel|wheels|rim|tire|tyre|suspension|brake|axle|sway)\b/],
      ["Engines & cooling",/\b(?:engine|radiator|accum|battery|exhaust|airfilter|filter|spark)\b/],
      ["Body panels & glass",/\b(?:door|hood|trunk|body|windshield|glass|bumper|mirror|grille)\b/],
      ["Trailers & towing",/\b(?:trailer\w*|hitch|tow|towball)\b/],
      ["Interior & accessories",/\b(?:ornament|label|gear|steering|seat|cap|spoiler|lamp|tinting)\b/]
    ],"Vehicles");
  }

  function props(asset,name) {
    const group = asset.group.toLowerCase();
    if (chainLink.has(asset.id) || /fence|barrier/.test(group) ||
        /\b(?:fence|barricade|guardrail|bollard)\b/.test(name))
      return ["Fences & barriers",fenceGroup(asset,name)];
    if (asset.id.startsWith("/Game/_CARS/") || /vehicle|wreckage/.test(group) ||
        /\b(?:veh|windshield|car body|car shield|wrecked|suspension|trunk door|rail car)\b/.test(name) ||
        (asset.id.startsWith("/Game/_ITEMS/") && /\b(?:car|door|hood|engine|radiator|wheel|mirror|spoiler|sway|airfilter|tinting)\b/.test(name)))
      return ["Vehicles & parts",vehicleGroup(name)];
    if (/^roads?\b|ground tilset|crosses|splines/.test(group) ||
        /\b(?:road|roadway|motorway|railway|rail|rails|track|asphalt|pavement|curb|sidewalk|cross sign|manhole|bridge|tunnel)\b/.test(name))
      return ["Roads & rail",rules(name,[
        ["Railway & crossings",/\b(?:rail\w*|train|track|cross sign|crossing)\b/],
        ["Trails & splines",/\bspline\b/],
        ["Bridges & tunnels",/\b(?:bridge|tunnel|motorway support)\b/],
        ["Sidewalks & curbs",/\b(?:sidewalk|curb|pavement|manhole)\b/],
        ["Road markings & signs",/\b(?:sign|arrow|marking)\b/]
      ],"Road surfaces")];
    if ((/sign|storefront/.test(group) && !/wires/.test(group)) ||
        /\b(?:sign|signs|poster|billboard|awning|banner|storefront)\b/.test(name))
      return ["Signs & storefronts",rules(name,[
        ["3D lettering",/\b(?:letter|3d text|number)\b/],
        ["Billboards & posters",/\b(?:billboard|poster|banner|advert)\b/],
        ["Shopfront & display",/\b(?:shop|display|awning|storefront)\b/]
      ],"Signs & markers")];
    if (/\b(?:bin|trash|rubbish|rubble|debris|scrap|junk|skip|trasher)\b/.test(name) || /debris|trasher/.test(group))
      return ["Scenery & decoration",/\b(?:bin|skip|trasher)\b/.test(name) ? "Bins & dumpsters" : "Rubble & litter"];
    if (/foliage|terrain|dreamscape|plants|rocks|generic/.test(group) ||
        /\b(?:tree|bush|grass|cactus|rock|cliff|butte|oasis|wheat|flower|plant|hay)\b/.test(name))
      return ["Nature & terrain",rules(name,[
        ["Rocks & landforms",/\b(?:rock|rocks|cliff|butte|sand|oasis|terrain)\b/],
        ["Trees & stumps",/\b(?:tree|trees|stump|log)\b/],
        ["Plants & crops",/\b(?:plant|crop|wheat|flower|hay)\b/],
        ["Foliage & ground cover",/\b(?:grass|bush|cactus|undergrowth)\b/]
      ],"Landscape details")];
    if (/utilities|powerpole|lightings|windmills|\bfan\b/.test(group) ||
        /\b(?:lighting|light|lamp|lights|pylon|powerpole|antenna|generator|windmill|aircon|pipe|cable)\b/.test(name))
      return ["Lighting & utilities",rules(name,[
        ["Lights & switches",/\b(?:light\w*|lamp\w*|switch|torch)\b/],
        ["Power poles & cables",/\b(?:pylon|pole|powerpole|wire|cable|transformer)\b/],
        ["Ventilation & machinery",/\b(?:fan|aircon|vent|windmill|turbine|pipe)\b/]
      ],"Utility fixtures")];
    if (/storage|container|barrel|holders/.test(group) ||
        /\b(?:crate|barrel|box|pallet|container|basket|canister|bottle|bucket|sack)\b/.test(name))
      return ["Storage & containers",rules(name,[
        ["Barrels, cans & tanks",/\b(?:barrel|canister|can|tank|bottle|bucket)\b/],
        ["Crates, boxes & pallets",/\b(?:crate|box|carton|pallet|pallete)\b/],
        ["Shipping containers",/\b(?:shipping|container door|freight)\b/]
      ],"Bags, baskets & containers")];
    if (/tools|machinery|instruments/.test(group) || /\b(?:tool|shovel|drill|hammer|machine|workbench|pump|jack|ladder|cutters|crane)\b/.test(name))
      return ["Tools & equipment",rules(name,[
        ["Hand tools",/\b(?:shovel|hammer|cutters|drill|wrench|tool)\b/],
        ["Workshop equipment",/\b(?:engine|lift|jack|workbench|crane|pump)\b/]
      ],"Equipment")];
    if (/\b(?:radio|boombox|record player|cassette|tv|computer|keyboard|speaker|electronics|telephone)\b/.test(name))
      return ["Furniture & interiors","Electronics"];
    if (/furniture|fixtures|beds|rest places/.test(group) ||
        /\b(?:chair|sofa|couch|table|shelf|counter|desk|cabinet|bed|locker|toilet|sink|bathtub|bench|fridge|rug|curtain)\b/.test(name))
      return ["Furniture & interiors",rules(name,[
        ["Seats & benches",/\b(?:chair|sofa|couch|bench|seat|stool|booth)\b/],
        ["Tables, desks & counters",/\b(?:table|desk|counter)\b/],
        ["Shelves, cabinets & lockers",/\b(?:shelf|shelves|cabinet|locker|rack|drawer|wardrobe)\b/],
        ["Beds & linens",/\b(?:bed|beds|rest|mattress|linens)\b/],
        ["Bathroom & kitchen",/\b(?:toilet|sink|bathtub|fridge|bathroom|kitchen)\b/]
      ],"Interior fixtures")];
    if (/\b(?:door|window|glass|cladding|trim|stairs|tiles|ground|wall|beam|plank|base|platform)\b/.test(name))
      return ["Construction props",rules(name,buildingParts,"Surfaces & modular pieces")];
    if (asset.id.startsWith("/Game/_ITEMS/") || /food|money|collectables|jewelry/.test(group) ||
        /\b(?:paper|papers|beer|food|money|bottle|snack|bag)\b/.test(name))
      return ["Small items & loot",rules(name,[
        ["Food & drinks",/\b(?:food|beer|drink|cake|can of|soda)\b/],
        ["Money & valuables",/\b(?:money|gold|jewelry|collectable)\b/],
        ["Consumables & supplies",/\b(?:flare|primer|paint|painting|energy|repair|bag)\b/],
        ["Paper & books",/\b(?:paper|papers|book|note|map)\b/]
      ],"Miscellaneous items")];
    if (/bird|wildlife|animal|character|weather/.test(group) ||
        /\b(?:bird|animal|flock|sky sphere|cloud|hero|npc|weather)\b/.test(name))
      return ["Actors & effects",rules(group+" "+name,[
        ["Animals & characters",/bird|animal|character|hero|npc|flock/],
        ["Weather & effects",/weather|cloud|sky|effect/]
      ],"Other actors")];
    if (asset.kind === "actor")
      return ["Actors & effects",/teleport|zone|bound|controller|collector|level|grabb|helper/i.test(name) ? "Gameplay helpers" : "Interactive objects"];
    const pack = asset.source.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^_/,"");
    return ["Scenery & decoration",rules(name,[
      ["Art, ornaments & displays",/\b(?:art|ornament|statue|display|frame|bust)\b/],
      ["Fabric & coverings",/\b(?:cloth|curtain|rug|fabric|carpet|cover)\b/],
      ["Camp & outdoor details",/\b(?:camp|tent|fire|torch|coop|cart)\b/]
    ],"Other scenery · "+pack)];
  }

  function describe(asset) {
    const name=asset.name.toLowerCase();
    if (/bunker|holeborder|ladder|stairs_02|cellar|tunnel/i.test(asset.id.split(".").pop())) {
      const group=asset.kind==="actor" ? "Interactive actors" :
        /ladder|stair|entrance|hatch|hole/i.test(asset.id) ? "Entrances and access" :
        rules(name,buildingParts,"Structures and equipment");
      return {path:["Underground",group],aliases:"basement underground shelter bunker cellar"};
    }
    if (/cooling tower/i.test(name)) return {path:["Industrial","Cooling towers"],aliases:"nuclear plant"};
    const path=asset.category==="Buildings" ? buildings(name) :
      asset.category==="Props" ? props(asset,name) : [
        ["World generation","Starting positions"].includes(asset.group) ? "World layout" : "Gameplay spawners",
        asset.group
      ];
    const aliases=chainLink.has(asset.id) ? "chain-link chainlink chain link wire mesh fence security fence" :
      /\bfence\b/.test(name) && /\b(?:gate|door)\b/.test(name) ? "fence entrance hinged gate" : "";
    return {path,aliases};
  }
  window.describePoiAsset=describe;
})();
