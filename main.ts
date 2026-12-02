// Sell Sunscreen to a Vampire in One Line
// make.fun bounty: u-azazex-sell-sunscreen-to-a-vampire-77171bae
// Writes the pitch line to $MAKEFUN_OUTPUT_DIR/entry.txt
// (falls back to /output/entry.txt), after validating it against the gate:
// UTF-8 text, 1-199 characters, a single line, not only whitespace.
// Runs on Node 22 (native TypeScript support), no dependencies, no network.

import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const LINE =
  "Four hundred years pale isn't mysterious, vampire — it's a sunburn waiting to happen. SPF 50: finally get a tan without the bursting-into-flames part.";

const MAX_CHARS = 199;
const DEFAULT_OUTPUT_DIR = "/output";

// Control characters, DEL, and invisible format characters that must never
// appear in a single-line pitch.
const FORBIDDEN_PATTERN = /[\u0000-\u001F\u007F\u200B-\u200F\uFEFF]/;

function assertPrintable(line: string): void {
  if (FORBIDDEN_PATTERN.test(line)) {
    throw new Error("Line contains a control or invisible character.");
  }
}

function assertSingleLine(line: string): void {
  if (/[\r\n]/.test(line)) {
    throw new Error("Line must be a single line (no CR or LF).");
  }
  if (line !== line.trim()) {
    throw new Error("Line must not have leading or trailing whitespace.");
  }
  if (line.trim().length === 0) {
    throw new Error("Line must not be only whitespace.");
  }
}

function assertValidUtf8(line: string): void {
  // Round-trip through UTF-8 to confirm it is valid UTF-8 text.
  if (Buffer.from(line, "utf8").toString("utf8") !== line) {
    throw new Error("Line is not valid UTF-8 text.");
  }
}

function validateLine(line: string): string {
  if (line.length < 1 || line.length > MAX_CHARS) {
    throw new Error(
      `Line must be 1-${MAX_CHARS} characters, got ${line.length}.`,
    );
  }
  assertSingleLine(line);
  assertPrintable(line);
  assertValidUtf8(line);
  return line;
}

function resolveOutputDir(): string {
  const dir = process.env.MAKEFUN_OUTPUT_DIR?.trim();
  if (dir) return dir;
  return DEFAULT_OUTPUT_DIR;
}

function writeEntry(line: string, outputDir: string): string {
  mkdirSync(outputDir, { recursive: true });
  const outPath = join(outputDir, "entry.txt");
  writeFileSync(outPath, line, "utf8");

  // Read the file back and confirm the write landed byte-identical.
  const written = readFileSync(outPath, "utf8");
  if (written !== line) {
    throw new Error("Verification failed: entry.txt does not match the line.");
  }
  return outPath;
}

function main(): void {
  const line = validateLine(LINE);
  const outPath = writeEntry(line, resolveOutputDir());
  console.log(`Wrote ${line.length} characters to ${outPath}`);
}

main();
