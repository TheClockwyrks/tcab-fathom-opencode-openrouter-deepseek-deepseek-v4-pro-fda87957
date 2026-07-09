type AssetSheet = HTMLImageElement[];

interface Assets {
  glimmerfin: AssetSheet;
  lanternjaw: AssetSheet;
  gloamfin: AssetSheet;
  flarefish: AssetSheet;
  sonarPulse: AssetSheet;
  flareBloom: AssetSheet;
  trenchWalls: AssetSheet;
}

const assets: Assets = {
  glimmerfin: [],
  lanternjaw: [],
  gloamfin: [],
  flarefish: [],
  sonarPulse: [],
  flareBloom: [],
  trenchWalls: [],
};

const assetModules = import.meta.glob("../assets/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function loadSheet(folder: string, count: number): HTMLImageElement[] {
  const frames: HTMLImageElement[] = [];
  for (let i = 0; i < count; i++) {
    const key = `../assets/${folder}/${i}.png`;
    const url = assetModules[key];
    if (!url) {
      throw new Error(`Missing asset: ${key}`);
    }
    const img = new Image();
    img.src = url;
    frames.push(img);
  }
  return frames;
}

export function loadAssets(): Assets {
  assets.glimmerfin = loadSheet("glimmerfin", 8);
  assets.lanternjaw = loadSheet("lanternjaw", 16);
  assets.gloamfin = loadSheet("gloamfin", 8);
  assets.flarefish = loadSheet("flarefish", 8);
  assets.sonarPulse = loadSheet("sonar-pulse", 8);
  assets.flareBloom = loadSheet("flare-bloom", 8);
  assets.trenchWalls = loadSheet("trench-walls", 19);
  return assets;
}

export function getAssets(): Assets {
  return assets;
}