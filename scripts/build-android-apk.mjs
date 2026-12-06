import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const ROOT = process.cwd();
const APP_NAME = "MEMORYA";
const PACKAGE_NAME = "com.memorya.app";
const VERSION_NAME = "2.0";
const VERSION_CODE = "2";
const MIN_SDK = "21";
const TARGET_SDK = "33";

function transpileTsTree(srcFiles, outRoot) {
  for (const rel of srcFiles) {
    const absSrc = path.join(ROOT, rel);
    const sourceText = fs.readFileSync(absSrc, "utf8");

    if (rel.endsWith(".json")) {
      const absOut = path.join(outRoot, rel);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });
      fs.writeFileSync(absOut, sourceText, "utf8");
      continue;
    }

    const result = ts.transpileModule(sourceText, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: absSrc,
    });

    const outRel = rel.replace(/\.ts$/, ".js");
    const absOut = path.join(outRoot, outRel);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    // Rewrite "@/..." path aliases to relative require calls against outRoot/src
    const rewritten = result.outputText.replace(
      /require\(["']@\/([^"']+)["']\)/g,
      (_, subPath) => {
        const target = path.join(outRoot, "src", subPath).replace(/\\/g, "/");
        return `require(${JSON.stringify(target)})`;
      },
    );
    fs.writeFileSync(absOut, rewritten, "utf8");
  }
}

function loadOfflineData() {
  const tmpTsDir = fs.mkdtempSync(path.join(os.tmpdir(), "memorya-ts-data-"));
  try {
    transpileTsTree(
      [
        "src/types/database.ts",
        "src/lib/data/reference-tables-data.json",
        "src/lib/data/reference-tables.ts",
        "src/lib/data/grammar-types.ts",
        "src/lib/data/grammar-a1-b1.ts",
        "src/lib/data/grammar-b2-c2.ts",
        "src/lib/data/grammar-c2.ts",
        "src/lib/data/grammar-curriculum.ts",
        "src/lib/data/open-cefr-starter.ts",
      ],
      tmpTsDir,
    );

    const refMod = require(path.join(tmpTsDir, "src/lib/data/reference-tables.js"));
    const gramMod = require(path.join(tmpTsDir, "src/lib/data/grammar-curriculum.js"));
    const starterMod = require(path.join(tmpTsDir, "src/lib/data/open-cefr-starter.js"));

    return {
      referencePacks: refMod.REFERENCE_TABLE_PACKS,
      grammar: gramMod.GRAMMAR_LESSONS,
      starterWords: starterMod.OPEN_CEFR_STARTER_WORDS,
    };
  } finally {
    fs.rmSync(tmpTsDir, { recursive: true, force: true });
  }
}

function ensureSkillDirectory() {
  const scratchCandidate = path.join(
    os.homedir(),
    ".gemini/antigravity/brain/8c93f952-9b0b-4af9-a66a-9cbe86ea32c7/scratch/skill-unzip/web-to-android-apk",
  );
  if (fs.existsSync(path.join(scratchCandidate, "tools", "uber-apk-signer.jar"))) {
    return scratchCandidate;
  }

  const zipPath = path.join(ROOT, "web-to-android-apk-skill.zip");
  if (!fs.existsSync(zipPath)) {
    throw new Error(`Missing web-to-android-apk-skill.zip at ${zipPath}`);
  }

  const tmpSkillDir = path.join(os.tmpdir(), "memorya-web-to-apk-tools");
  if (!fs.existsSync(path.join(tmpSkillDir, "web-to-android-apk", "tools", "uber-apk-signer.jar"))) {
    fs.mkdirSync(tmpSkillDir, { recursive: true });
    execFileSync("powershell", [
      "-NoProfile",
      "-Command",
      `Expand-Archive -Path '${zipPath}' -DestinationPath '${tmpSkillDir}' -Force`,
    ]);
  }
  return path.join(tmpSkillDir, "web-to-android-apk");
}

function findJdkTool(name) {
  const isWin = process.platform === "win32";
  const exe = isWin ? `${name}.exe` : name;

  const which = spawnSync(isWin ? "where" : "which", [exe], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) {
    return which.stdout.trim().split(/\r?\n/)[0];
  }

  if (isWin) {
    const roots = ["C:\\Program Files\\Java", "C:\\Program Files\\Eclipse Adoptium"];
    for (const root of roots) {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root)) {
        const candidate = path.join(root, entry, "bin", exe);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error(`Could not locate JDK tool: ${exe}`);
}

function main() {
  console.log("==> [1/5] Generating Offline Web Bundle from TypeScript curriculum...");
  const offlineData = loadOfflineData();
  const bundleDir = path.join(ROOT, "android", "web-bundle");
  const webSrcDir = path.join(ROOT, "android", "web-src");

  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(bundleDir, { recursive: true });

  for (const file of fs.readdirSync(webSrcDir)) {
    fs.copyFileSync(path.join(webSrcDir, file), path.join(bundleDir, file));
  }
  fs.writeFileSync(
    path.join(bundleDir, "data.js"),
    `window.MEMORYA_OFFLINE_DATA = ${JSON.stringify(offlineData)};\n`,
    "utf8",
  );
  console.log(
    `    Bundled ${offlineData.grammar.length} grammar lessons, ${offlineData.referencePacks.length} reference packs, and ${offlineData.starterWords.length} starter flashcards.`,
  );

  console.log("==> [2/5] Preparing Android build directory & web-to-android-apk toolchain...");
  const skillDir = ensureSkillDirectory();
  const toolsDir = path.join(skillDir, "tools");
  const javac = findJdkTool("javac");
  const java = findJdkTool("java");
  const aapt2 = path.join(toolsDir, process.platform === "win32" ? "aapt2.exe" : "aapt2");
  const r8Jar = path.join(toolsDir, "r8.jar");
  const androidJar = path.join(toolsDir, "android.jar");
  const uberSignerJar = path.join(toolsDir, "uber-apk-signer.jar");

  const buildDir = path.join(ROOT, "android", ".build");
  fs.rmSync(buildDir, { recursive: true, force: true });

  const pkgPath = PACKAGE_NAME.replace(/\./g, path.sep);
  const resDir = path.join(buildDir, "res");
  const drawableDir = path.join(resDir, "drawable");
  const valuesDir = path.join(resDir, "values");
  const srcDir = path.join(buildDir, "src", pkgPath);
  const binDir = path.join(buildDir, "bin");
  const classesDir = path.join(binDir, "classes");
  const signedOutDir = path.join(binDir, "out");

  for (const dir of [drawableDir, valuesDir, srcDir, classesDir, signedOutDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Launcher icon from public/icons/icon-192.png (preferred exact 192x192 PNG)
  const icon192 = path.join(ROOT, "public", "icons", "icon-192.png");
  const icon512 = path.join(ROOT, "public", "icons", "icon-512.png");
  const fallbackIcon = path.join(skillDir, "templates", "default_icon.png");
  const chosenIcon = fs.existsSync(icon192)
    ? icon192
    : fs.existsSync(icon512)
      ? icon512
      : fallbackIcon;
  fs.copyFileSync(chosenIcon, path.join(drawableDir, "icon.png"));

  // Android resources & custom MainActivity.java
  const stringsTpl = fs.readFileSync(path.join(skillDir, "templates", "strings.xml"), "utf8");
  fs.writeFileSync(
    path.join(valuesDir, "strings.xml"),
    stringsTpl.replace(/\{\{APP_NAME\}\}/g, APP_NAME),
    "utf8",
  );

  const manifestTpl = fs.readFileSync(
    path.join(ROOT, "android", "template", "AndroidManifest.xml"),
    "utf8",
  );
  const manifestPath = path.join(buildDir, "AndroidManifest.xml");
  fs.writeFileSync(
    manifestPath,
    manifestTpl
      .replace(/\{\{PACKAGE_NAME\}\}/g, PACKAGE_NAME)
      .replace(/\{\{VERSION_CODE\}\}/g, VERSION_CODE)
      .replace(/\{\{VERSION_NAME\}\}/g, VERSION_NAME)
      .replace(/\{\{MIN_SDK\}\}/g, MIN_SDK)
      .replace(/\{\{TARGET_SDK\}\}/g, TARGET_SDK),
    "utf8",
  );

  const javaTpl = fs.readFileSync(
    path.join(ROOT, "android", "template", "MainActivity.java"),
    "utf8",
  );
  const mainJavaPath = path.join(srcDir, "MainActivity.java");
  fs.writeFileSync(mainJavaPath, javaTpl.replace(/\{\{PACKAGE_NAME\}\}/g, PACKAGE_NAME), "utf8");

  console.log("==> [3/5] Compiling MainActivity.java -> classes.dex...");
  execFileSync(javac, ["-source", "8", "-target", "8", "-cp", androidJar, "-d", classesDir, mainJavaPath], {
    stdio: "inherit",
  });

  const compiledClasses = [];
  const collectClasses = (dir) => {
    for (const entry of fs.readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) collectClasses(full);
      else if (entry.endsWith(".class")) compiledClasses.push(full);
    }
  };
  collectClasses(classesDir);

  execFileSync(
    java,
    [
      "-cp",
      r8Jar,
      "com.android.tools.r8.D8",
      "--lib",
      androidJar,
      "--min-api",
      MIN_SDK,
      "--output",
      binDir,
      ...compiledClasses,
    ],
    { stdio: "inherit" },
  );

  console.log("==> [4/5] Compiling & linking resources + web assets with aapt2...");
  const compiledResZip = path.join(binDir, "compiled_res.zip");
  execFileSync(aapt2, ["compile", "--dir", resDir, "-o", compiledResZip], { stdio: "inherit" });

  const rawApk = path.join(binDir, "raw.apk");
  execFileSync(
    aapt2,
    [
      "link",
      "-I",
      androidJar,
      "--manifest",
      manifestPath,
      "-A",
      bundleDir,
      "-o",
      rawApk,
      compiledResZip,
    ],
    { stdio: "inherit" },
  );

  // Inject classes.dex into raw.apk (using python zipfile for zero-bloat reliable zip append)
  const dexPath = path.join(binDir, "classes.dex");
  const pyCode = [
    "import zipfile, sys",
    "with zipfile.ZipFile(sys.argv[1], 'a', compression=zipfile.ZIP_DEFLATED) as z:",
    "    z.write(sys.argv[2], 'classes.dex')",
  ].join("\n");
  execFileSync("python", ["-c", pyCode, rawApk, dexPath], { stdio: "inherit" });

  console.log("==> [5/5] Aligning & signing APK (v1+v2+v3+v4) with uber-apk-signer...");
  execFileSync(java, ["-jar", uberSignerJar, "-a", rawApk, "-o", signedOutDir, "--allowResign"], {
    stdio: "inherit",
  });

  const signedApks = fs
    .readdirSync(signedOutDir)
    .filter((f) => f.endsWith(".apk"))
    .sort((a, b) => (a.includes("aligned") ? -1 : b.includes("aligned") ? 1 : 0));

  if (signedApks.length === 0) {
    throw new Error("No signed APK produced by uber-apk-signer!");
  }

  const finalDest = path.join(ROOT, "public", "downloads", "memorya-android.apk");
  fs.mkdirSync(path.dirname(finalDest), { recursive: true });
  fs.copyFileSync(path.join(signedOutDir, signedApks[0]), finalDest);

  const bytes = fs.statSync(finalDest).size;
  console.log(`\nDONE! Signed APK ready: ${finalDest} (${(bytes / (1024 * 1024)).toFixed(2)} MB)`);
}

main();
