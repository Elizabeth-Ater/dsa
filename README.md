# Data Structures and Algorithms

Course work for the Data Structures and Algorithms class (Enterprise Web Development).

## Programming Assignment 1: Unique Integers

Reads each input file (one integer per line) and writes a result file with the
unique integers in increasing order, one per line.

### Folder layout

```
hw01/
├── code/src/UniqueInt.js     the solution
├── sample_inputs/            input files
└── sample_results/           generated result files
```

### How to run

Requires [Node.js](https://nodejs.org/). From the repository root:

```
node hw01/code/src/UniqueInt.js
```

For every `.txt` file in `hw01/sample_inputs/`, it writes
`hw01/sample_results/<input name>_results.txt`
(for example `sample_input_02.txt` gives `sample_input_02.txt_results.txt`).
For each file it also prints the unique count, run time (ms), and memory use (bytes).

### How it works

1. The file is read in small 8 KB pieces, one line at a time, so the whole file
   is never held in memory.
2. A small state machine checks that each line holds exactly one integer.
   Spaces and tabs around the number are allowed. These lines are skipped:
   empty lines, two numbers on one line, letters, punctuation, decimals,
   and numbers outside -1023..1023.
3. Each valid integer is marked in a boolean array: a 2047-byte buffer with one
   flag per value from -1023 to 1023. A repeated number just sets the same flag
   again, so duplicates are ignored.
4. At the end the flags are read from -1023 up to 1023 and each marked value is
   written out. The output is already sorted, so no sorting is needed.

No built-in Array, List, Set, Map or sort is used for the solution.

### Main functions

- `UniqueInt.processFile(inputFilePath, outputFilePath)` processes one file and
  returns the number of unique integers.
- `UniqueInt.readNextItemFromFile(stream)` reads one line and returns the
  integer, `"SKIP"` for an invalid line, or `"EOF"` at the end of the file.

### Sample results

All 8 sample files produce correct output. The four large samples each contain
2047 unique integers and run in roughly 10 to 35 ms.
