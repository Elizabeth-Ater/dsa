/**
 * UniqueInt.js
 * ---------------------------------------------------------------------------
 * Programming Assignment 1: Unique Integers
 *
 * Reads every input file in sample_inputs, finds the unique integers in it
 * and writes them (sorted, one per line) to sample_results/<name>_results.txt.
 *
 * APPROACH
 *  - Valid integers are in the range -1023..1023 (2047 possible values).
 *  - A "seen" table (Uint8Array, 2047 bytes) is indexed by value + 1023.
 *  - Reading a number just sets seen[value + 1023] = 1 (O(1), no duplicates).
 *  - Walking the table from index 0 to 2046 outputs the numbers already in
 *    increasing order, so NO sorting algorithm is needed.
 *  - No built-in sort / filter / indexOf / Set / Array helpers are used.
 *
 * LINE RULES (a line is accepted only if it holds exactly ONE integer)
 *  - Spaces and tabs before/after the integer are ignored.
 *  - Blank / whitespace-only lines are skipped.
 *  - Lines with two numbers, letters, punctuation or decimals are skipped.
 *  - Integers outside -1023..1023 are skipped (they cannot be stored).
 *
 * MEMORY: the file is read in 64 KB chunks and parsed byte by byte, so the
 * whole file is never held in memory.
 *
 * Run from this folder:   node UniqueInt.js
 * ---------------------------------------------------------------------------
 */

const fs = require("fs");
const path = require("path");

const MIN_VALUE = -1023;
const MAX_VALUE = 1023;
const OFFSET = 1023;                 // maps -1023 -> index 0
const TABLE_SIZE = 2047;             // -1023..1023 inclusive
const CHUNK_SIZE = 64 * 1024;        // bytes read from disk at a time

// Byte codes used by the parser
const TAB = 9, LF = 10, CR = 13, SPACE = 32, PLUS = 43, MINUS = 45;
const DIGIT_0 = 48, DIGIT_9 = 57;

// What readNextItemFromFile returns when there is no number to report
const END_OF_FILE = "EOF";           // nothing left to read
const SKIP_LINE = "SKIP";            // line was invalid/blank/out of range

class UniqueInt {
  /**
   * Wraps an open file with a reusable read buffer.
   * (Created by processFile; readNextItemFromFile uses it.)
   */
  static openStream(filePath) {
    return {
      fd: fs.openSync(filePath, "r"),
      buffer: Buffer.alloc(CHUNK_SIZE),
      length: 0,                     // bytes currently in buffer
      position: 0                    // next unread byte in buffer
    };
  }

  /** Returns the next byte of the stream, or -1 at end of file. */
  static nextByte(stream) {
    if (stream.position >= stream.length) {
      stream.length = fs.readSync(stream.fd, stream.buffer, 0, CHUNK_SIZE, null);
      stream.position = 0;
      if (stream.length === 0) return -1;
    }
    return stream.buffer[stream.position++];
  }

  /**
   * Reads ONE line from the stream and decides what it contains.
   * Returns: an integer (valid line), SKIP_LINE (bad/blank/out-of-range line)
   *          or END_OF_FILE (no more data).
   *
   * Parser states for a line:
   *   0 = leading whitespace      1 = sign seen, need a digit
   *   2 = reading digits          3 = trailing whitespace
   *   4 = line is invalid (just consume it until the line ends)
   */
  static readNextItemFromFile(stream) {
    let state = 0;
    let negative = false;
    let value = 0;
    let sawDigit = false;
    let outOfRange = false;
    let sawAnything = false;         // false until the first byte of the line

    while (true) {
      const b = UniqueInt.nextByte(stream);

      // ---- end of line / end of file: decide the result ----
      if (b === -1 || b === LF || b === CR) {
        if (b === -1 && !sawAnything) return END_OF_FILE;
        if (b === CR) {              // swallow the LF of a Windows "\r\n"
          if (stream.position < stream.length && stream.buffer[stream.position] === LF) {
            stream.position++;
          } else if (stream.position >= stream.length) {
            const next = UniqueInt.nextByte(stream);
            if (next !== -1 && next !== LF) stream.position--;
          }
        }
        if (state === 2 || state === 3) {
          if (outOfRange) return SKIP_LINE;
          return negative ? -value : value;
        }
        return SKIP_LINE;            // blank line or invalid line
      }

      sawAnything = true;
      if (state === 4) continue;     // already invalid, ignore the rest

      const isSpace = (b === SPACE || b === TAB);
      const isDigit = (b >= DIGIT_0 && b <= DIGIT_9);

      if (state === 0) {
        if (isSpace) continue;
        if (b === MINUS || b === PLUS) { negative = (b === MINUS); state = 1; }
        else if (isDigit) { value = b - DIGIT_0; sawDigit = true; state = 2; }
        else state = 4;
      } else if (state === 1) {
        if (isDigit) { value = b - DIGIT_0; sawDigit = true; state = 2; }
        else state = 4;              // "-" followed by space/letter
      } else if (state === 2) {
        if (isDigit) {
          value = value * 10 + (b - DIGIT_0);
          if (value > MAX_VALUE) { outOfRange = true; value = MAX_VALUE + 1; } // cap: avoids overflow
        } else if (isSpace) state = 3;
        else state = 4;              // letter, '.', etc.
      } else if (state === 3) {
        if (!isSpace) state = 4;     // a second token -> invalid line
      }
    }
  }

  /**
   * Reads inputFilePath, writes the sorted unique integers to outputFilePath.
   * Returns the number of unique integers written.
   */
  static processFile(inputFilePath, outputFilePath) {
    const seen = new Uint8Array(TABLE_SIZE);   // 0 = not seen, 1 = seen
    const stream = UniqueInt.openStream(inputFilePath);

    try {
      while (true) {
        const item = UniqueInt.readNextItemFromFile(stream);
        if (item === END_OF_FILE) break;
        if (item === SKIP_LINE) continue;
        seen[item + OFFSET] = 1;               // mark as seen
      }
    } finally {
      fs.closeSync(stream.fd);
    }

    // Walk the table in order -> output is automatically sorted ascending.
    let text = "";
    let count = 0;
    for (let i = 0; i < TABLE_SIZE; i++) {
      if (seen[i] === 1) { text += (i - OFFSET) + "\n"; count++; }
    }
    fs.writeFileSync(outputFilePath, text);
    return count;
  }
}

/** True if name ends with the given suffix (manual check, no helpers). */
function endsWith(name, suffix) {
  if (name.length < suffix.length) return false;
  for (let i = 0; i < suffix.length; i++) {
    if (name[name.length - suffix.length + i] !== suffix[i]) return false;
  }
  return true;
}

/** Runs UniqueInt on every input file and reports time and memory. */
function main() {
  const inputDir = path.join(__dirname, "..", "..", "sample_inputs");
  const outputDir = path.join(__dirname, "..", "..", "sample_results");
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const names = fs.readdirSync(inputDir);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    // Only real input files: skip provided answer files and non-.txt files
    if (!endsWith(name, ".txt")) continue;
    if (endsWith(name, "_result.txt") || endsWith(name, "_results.txt")) continue;

    const inputPath = path.join(inputDir, name);
    const outputPath = path.join(outputDir, name + "_results.txt");

    const memBefore = process.memoryUsage().heapUsed;
    const start = process.hrtime.bigint();
    const count = UniqueInt.processFile(inputPath, outputPath);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const memAfter = process.memoryUsage();

    console.log(name + " -> " + name + "_results.txt");
    console.log("  unique integers : " + count);
    console.log("  run time        : " + ms.toFixed(2) + " ms");
    console.log("  heap used       : " + memAfter.heapUsed + " bytes (change: " +
                (memAfter.heapUsed - memBefore) + " bytes)");
    console.log("  total (rss)     : " + memAfter.rss + " bytes");
  }
}

if (require.main === module) main();
module.exports = UniqueInt;
