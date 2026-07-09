import { chromium } from "playwright";
import { createServer } from "http";
import { readFileSync, existsSync, mkdirSync } from "fs";
import { resolve, extname, join } from "path";
import { readdirSync, renameSync } from "fs";

const PORT = 8080;
const SUB_PATH = "/sub/path";
const DIST_DIR = resolve("dist");

const mimeTypes = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".webm": "video/webm",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

const server = createServer((req, res) => {
  let url = new URL(req.url || "/", `http://localhost:${PORT}`).pathname;
  if (url.startsWith(SUB_PATH)) {
    url = url.slice(SUB_PATH.length) || "/";
  } else if (url !== "/" && url !== "/index.html") {
    res.writeHead(404);
    res.end();
    return;
  }

  let filePath = join(DIST_DIR, url);
  if (url === "/" || url === "") {
    filePath = join(DIST_DIR, "index.html");
  }

  try {
    const content = readFileSync(filePath);
    const ext = extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(content);
  } catch {
    try {
      const content = readFileSync(join(DIST_DIR, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}${SUB_PATH}/`);
});

if (!existsSync("proof")) {
  mkdirSync("proof");
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });

  const page = await context.newPage();
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    errors.push(err.message);
  });

  const baseUrl = `http://localhost:${PORT}${SUB_PATH}/`;

  console.log("Navigating to game...");
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 10000 });
  await page.waitForTimeout(1000);

  if (errors.length > 0) {
    console.error("Console errors:", errors);
  } else {
    console.log("No console errors on load.");
  }

  console.log("Capturing title screen...");
  await page.screenshot({ path: "proof/title.png", fullPage: false });
  console.log("Title screen captured.");

  console.log("Starting game...");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3000);

  console.log("Playing game...");
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
  }
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
  }
  console.log("Firing sonar...");
  await page.keyboard.press(" ");
  await page.waitForTimeout(500);
  console.log("Dropping ink...");
  await page.keyboard.press("Shift");
  await page.waitForTimeout(500);

  console.log("Capturing gameplay screen...");
  await page.screenshot({ path: "proof/gameplay.png", fullPage: false });
  console.log("Gameplay captured.");

  // Record sonar video
  console.log("Recording sonar clip...");
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 10000 });
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3000);
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
  }

  const sonarContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: "proof/", size: { width: 1280, height: 720 } },
  });
  const sonarPage = await sonarContext.newPage();
  await sonarPage.goto(baseUrl, { waitUntil: "networkidle", timeout: 10000 });
  await sonarPage.waitForTimeout(500);
  await sonarPage.keyboard.press("Enter");
  await sonarPage.waitForTimeout(3000);
  for (let i = 0; i < 5; i++) {
    await sonarPage.keyboard.press("ArrowDown");
    await sonarPage.waitForTimeout(200);
  }
  for (let i = 0; i < 5; i++) {
    await sonarPage.keyboard.press("ArrowRight");
    await sonarPage.waitForTimeout(200);
  }
  await sonarPage.keyboard.press(" ");
  await sonarPage.waitForTimeout(2000);
  await sonarContext.close();

  const sonarFiles = readdirSync("proof/").filter((f) => f.endsWith(".webm"));
  for (const f of sonarFiles) {
    if (!existsSync("proof/sonar.webm")) {
      renameSync(join("proof", f), "proof/sonar.webm");
      break;
    }
  }
  console.log("Sonar clip captured.");

  // Record hunt video
  const huntContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: "proof/", size: { width: 1280, height: 720 } },
  });
  const huntPage = await huntContext.newPage();
  await huntPage.goto(baseUrl, { waitUntil: "networkidle", timeout: 10000 });
  await huntPage.waitForTimeout(500);
  await huntPage.keyboard.press("Enter");
  await huntPage.waitForTimeout(3000);
  for (let i = 0; i < 10; i++) {
    await huntPage.keyboard.press("ArrowDown");
    await huntPage.waitForTimeout(200);
  }
  for (let i = 0; i < 5; i++) {
    await huntPage.keyboard.press("ArrowLeft");
    await huntPage.waitForTimeout(200);
  }
  for (let i = 0; i < 5; i++) {
    await huntPage.keyboard.press("ArrowUp");
    await huntPage.waitForTimeout(200);
  }
  for (let i = 0; i < 5; i++) {
    await huntPage.keyboard.press("ArrowRight");
    await huntPage.waitForTimeout(200);
  }
  await huntPage.keyboard.press(" ");
  await huntPage.waitForTimeout(1500);
  for (let i = 0; i < 5; i++) {
    await huntPage.keyboard.press("ArrowDown");
    await huntPage.waitForTimeout(200);
  }
  await huntPage.keyboard.press(" ");
  await huntPage.waitForTimeout(1500);
  await huntContext.close();

  const huntFiles = readdirSync("proof/").filter((f) => f.endsWith(".webm"));
  for (const f of huntFiles) {
    if (!existsSync("proof/hunt.webm") && f !== "sonar.webm") {
      renameSync(join("proof", f), "proof/hunt.webm");
      break;
    }
  }
  console.log("Hunt clip captured.");

  // Try to get game over
  console.log("Trying to get caught...");
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 10000 });
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3000);

  // Move around to get caught
  for (let attempt = 0; attempt < 3; attempt++) {
    for (let i = 0; i < 50; i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(100);
    }
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(5000);
  }

  console.log("Capturing game over screen...");
  await page.screenshot({ path: "proof/game-over.png", fullPage: false });
  console.log("Game over captured.");

  console.log("Done. Errors:", errors.length);
  await browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("Error:", err);
  server.close();
  process.exit(1);
});