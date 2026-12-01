#!/usr/bin/env node
/**
 * Collect the app's translatable UI strings into i18n/strings.json.
 *
 *   node scripts/extract-i18n.js          (npm run i18n:extract)
 *
 * Finds, in src/**\/*.ts(x):
 *   t("mobile.area.name", "English")                 → { key, english }
 *   t.plural("mobile.area.name", n, { one: "…", other: "…" })
 *                                                    → key.one + key.other
 *   msg("mobile.area.name", "English")               → { key, english }
 *
 * Keys and English must be string literals (no `${}`), otherwise the
 * string can never reach the catalogue — such calls are reported and the
 * script exits 1. Mark a deliberate dynamic call with a comment
 * `// i18n-dynamic` on the same line. Same key with different English is
 * also an error. Output is sorted by key; context is `mobile:<file>`.
 * See docs/i18n.md.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "i18n", "strings.json");
const KEY_RE = /^mobile\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

/** Blank out comments (keeping offsets/newlines) so commented-out code is ignored. */
function stripComments(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") (out += " "), i++;
    } else if (c === "/" && n === "*") {
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) (out += src[i] === "\n" ? "\n" : " "), i++;
      out += "  ";
      i += 2;
    } else if (c === '"' || c === "'" || c === "`") {
      const end = skipString(src, i);
      out += src.slice(i, end);
      i = end;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function skipString(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length && src[j] !== q) {
    if (src[j] === "\\") j++;
    j++;
  }
  return j + 1;
}

function skipWs(src, i) {
  while (i < src.length && /\s/.test(src[i])) i++;
  return i;
}

const ESC = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", 0: "\0" };

/** Read a string literal at i. Returns { value, end } or null (not a plain literal). */
function readString(src, i) {
  const q = src[i];
  if (q !== '"' && q !== "'" && q !== "`") return null;
  let j = i + 1;
  let value = "";
  while (j < src.length && src[j] !== q) {
    if (q === "`" && src[j] === "$" && src[j + 1] === "{") return null;
    if (src[j] === "\\") {
      const e = src[j + 1];
      if (e === "u") {
        if (src[j + 2] === "{") {
          const close = src.indexOf("}", j);
          value += String.fromCodePoint(parseInt(src.slice(j + 3, close), 16));
          j = close + 1;
        } else {
          value += String.fromCharCode(parseInt(src.slice(j + 2, j + 6), 16));
          j += 6;
        }
        continue;
      }
      if (e === "x") {
        value += String.fromCharCode(parseInt(src.slice(j + 2, j + 4), 16));
        j += 4;
        continue;
      }
      if (e === "\n") {
        j += 2;
        continue;
      }
      value += ESC[e] ?? e;
      j += 2;
      continue;
    }
    value += src[j];
    j++;
  }
  return { value, end: j + 1 };
}

/** Skip one expression up to a top-level `,` or `)`. */
function skipExpr(src, i) {
  let depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(src, i);
      continue;
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      if (depth === 0) return i;
      depth--;
    } else if (c === "," && depth === 0) return i;
    i++;
  }
  return i;
}

function lineOf(src, i) {
  return src.slice(0, i).split("\n").length;
}

const entries = new Map(); // key -> { english, files:Set, where }
const problems = [];
let calls = 0;

function add(key, english, file, line) {
  const prev = entries.get(key);
  if (prev && prev.english !== english) {
    problems.push(`${file}:${line}  ${key}: different English than ${prev.where} (${JSON.stringify(prev.english)} vs ${JSON.stringify(english)})`);
    return;
  }
  if (prev) prev.files.add(file);
  else entries.set(key, { english, files: new Set([file]), where: `${file}:${line}` });
}

for (const abs of walk(SRC)) {
  const file = path.relative(ROOT, abs).split(path.sep).join("/");
  const raw = fs.readFileSync(abs, "utf8");
  const src = stripComments(raw);
  const rawLines = raw.split("\n");
  // Only files that use the app's i18n can have a "bad" t() — elsewhere
  // `t` may be an unrelated local helper. The i18n module itself is exempt.
  const usesI18n = !file.startsWith("src/lib/i18n/") && /@\/lib\/i18n|\buseT\(|\bgetT\(/.test(raw);
  // `t(`, `t.plural(`, `msg(`, and the inline `getT()(` form — but not
  // `.t(`, `foo.msg(`, a bare `getT(`, or `set(`.
  const re = /(?<![\w$.])(t\.plural|t|msg|getT\(\))\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    const kind = m[1];
    const line = lineOf(src, m.index);
    const dynamicOk = (rawLines[line - 1] ?? "").includes("i18n-dynamic");
    let i = skipWs(src, m.index + m[0].length);
    const key = readString(src, i);
    if (!key) {
      // `function msg(` / `t(` definitions and deliberate dynamic calls.
      if (usesI18n && !dynamicOk && !/^\s*(function|const|let)\b/.test(rawLines[line - 1] ?? "") && !/function\s+$/.test(src.slice(Math.max(0, m.index - 12), m.index)))
        problems.push(`${file}:${line}  ${kind}(…) with a non-literal key — it can never be translated`);
      continue;
    }
    if (!key.value.startsWith("mobile.")) continue; // not ours (e.g. some other t())
    calls++;
    if (!KEY_RE.test(key.value)) {
      problems.push(`${file}:${line}  bad key "${key.value}" (use mobile.<area>.<name>)`);
      continue;
    }
    i = skipWs(src, key.end);
    if (src[i] !== ",") {
      problems.push(`${file}:${line}  ${key.value}: missing English`);
      continue;
    }
    i = skipWs(src, i + 1);

    if (kind === "t.plural") {
      i = skipWs(src, skipExpr(src, i)); // the count
      if (src[i] !== ",") {
        problems.push(`${file}:${line}  ${key.value}: plural needs (key, count, { one, other })`);
        continue;
      }
      i = skipWs(src, i + 1);
      if (src[i] !== "{") {
        problems.push(`${file}:${line}  ${key.value}: plural forms must be an inline { one: "…", other: "…" }`);
        continue;
      }
      i++;
      const forms = {};
      let ok = true;
      for (;;) {
        i = skipWs(src, i);
        if (src[i] === "}") break;
        const name = /^(\w+)\s*:/.exec(src.slice(i, i + 40));
        if (!name) {
          ok = false;
          break;
        }
        i = skipWs(src, i + name[0].length);
        const v = readString(src, i);
        if (!v) {
          ok = false;
          break;
        }
        forms[name[1]] = v.value;
        i = skipWs(src, v.end);
        if (src[i] === ",") i++;
      }
      if (!ok || typeof forms.one !== "string" || typeof forms.other !== "string") {
        problems.push(`${file}:${line}  ${key.value}: plural forms must be string literals { one, other }`);
        continue;
      }
      add(`${key.value}.one`, forms.one, file, line);
      add(`${key.value}.other`, forms.other, file, line);
      continue;
    }

    const english = readString(src, i);
    if (!english) {
      problems.push(`${file}:${line}  ${key.value}: English must be a string literal (use {placeholders}, not \${})`);
      continue;
    }
    if (!english.value.trim()) {
      problems.push(`${file}:${line}  ${key.value}: English is empty`);
      continue;
    }
    add(key.value, english.value, file, line);
  }
}

const list = [...entries.entries()]
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([key, e]) => {
    const files = [...e.files].sort();
    return { key, english: e.english, context: `mobile:${files[0]}${files.length > 1 ? ` (+${files.length - 1})` : ""}` };
  });

if (problems.length) {
  console.error(`\n${problems.length} problem(s) — strings.json NOT written:`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(list, null, 2) + "\n");
console.log(`Found ${calls} calls → ${list.length} strings. Wrote ${path.relative(ROOT, OUT)}.`);
