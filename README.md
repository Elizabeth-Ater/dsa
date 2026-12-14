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

## Programming Assignment 2: Sparse Matrix

Loads two sparse matrices from text files, then adds, subtracts or multiplies
them and writes the result to a file.

### Folder layout

```
sparse_matrix/
├── code/src/sparse_matrix.js   the solution
├── sample_inputs/              input matrix files
└── results/                    result files (created when you run an operation)
    ├── add/                    add1.txt, add2.txt, ...
    ├── subtract/               subtract1.txt, subtract2.txt, ...
    └── multiply/               multiply1.txt, multiply2.txt, ...
```

### Input file format

```
rows=8433
cols=3180
(0, 381, -694)
(0, 128, -838)
```

The first two lines give the number of rows and columns. Every other line is one
non-zero entry, `(row, column, value)`. All cells that are not listed are 0.
Blank lines and extra spaces are ignored. A file with the wrong format (other
brackets, decimals, missing fields, a bad header) stops with an
`InvalidArgument` error whose message is `Input file has wrong format`.
`InvalidArgument` is our JavaScript version of C++'s `std::invalid_argument`.

### How to run

From the repository root:

```
node sparse_matrix/code/src/sparse_matrix.js
```

The program shows a menu. Choose 1 (addition), 2 (subtraction) or 3
(multiplication), or 4 (or `q`) to quit. After each operation the menu appears
again, so you can run as many operations as you like and choose 4 when you are
done. For an operation, it lists the files in `sparse_matrix/sample_inputs/` with
numbers. For each of the two matrices, type either the file's number or a file
path. If the number is wrong or the file doesn't exist, it says so and asks
again.

The result is saved automatically; you are not asked for an output path. The
program creates the `sparse_matrix/results/` folder, and inside it one folder
per operation, and saves the result in the next free file, for example
`sparse_matrix/results/add/add1.txt`, then `add2.txt` the next time. Each run
gets a new number, so you can repeat an operation without losing earlier results.

Result files use the same format as the input files: a `rows=` line, a `cols=`
line, then one `(row, column, value)` line for each non-zero entry. Cells that are
not listed are 0. After each operation the program also prints a short summary on
screen: the size of the result, how many non-zero entries it has, and its first 5
entries.

**Multiplication results are large.** Multiplying two sample matrices gives a
result with millions of non-zero entries, so a single `multiply` file is about
130 to 200 MB. GitHub rejects files over 100 MB, so the `multiply` results are
not uploaded to this repository. The `add` and `subtract` results (about 10 MB
each) are included. To get a multiplication result, run the program and choose
3; it is saved in `sparse_matrix/results/multiply/` on your own computer.

For example, to add `easy_sample_02_1.txt` and `easy_sample_02_2.txt`, choose 1,
then type `3` and `4`. The result is saved in `sparse_matrix/results/add/` as the
next free file (`add1.txt` the first time).

### Which files go together

Numbers in the file list (alphabetical order) and their sizes:

| No. | File | Size |
|---|---|---|
| 1, 2 | `easy_sample_01_2`, `easy_sample_01_3` | 8433 x 3180, 3180 x 8433 |
| 3, 4, 5 | `easy_sample_02_1`, `_02_2`, `_02_3` | 3850 x 3969, 3850 x 3969, 3969 x 3850 |
| 6, 7, 8 | `easy_sample_03_1`, `_03_2`, `_03_3` | 4035 x 3018, 4035 x 3018, 3018 x 4035 |
| 9, 10, 11 | `easy_sample_04_1`, `matrixfile1`, `matrixfile3` | 4795 x 9302, 4795 x 9302, 9302 x 4795 |

- **Add or subtract** needs two matrices of the same size, for example 3 and 4.
- **Multiply** needs the first matrix's columns to equal the second's rows, for
  example 3 times 5.
- **To see the errors,** pick files that do not fit, for example 1 and 3 for any
  operation. The program prints a `DimensionMismatch` message, saves nothing and
  shows the menu again.
- **To see the wrong-format error,** type the path of a file with a bad line, such
  as `[0, 1, 5]` (square brackets) or `(0, 1, 5.5)` (a decimal). The program
  prints `Input file has wrong format` and stops.

### How it works

- **Storage:** Each row is a linked list of its non-zero entries, sorted by
  column. Only non-zero cells use memory, so a matrix with millions of cells but
  a few hundred thousand non-zeros stays small.
- **Add and subtract:** The two sorted row lists are merged in one pass, like the
  merge step of merge sort. Results that cancel to 0 are not stored.
- **Multiply:** For each non-zero entry in a row of the first matrix, the matching
  row of the second matrix is scaled and added into a one-row accumulator. The
  touched columns are sorted with our own merge sort so each result row stays in
  order.
- **Errors:** Adding or subtracting needs both matrices to be the same size.
  Multiplying needs the first matrix's columns to equal the second's rows. Both
  checks throw a `DimensionMismatch` error. The menu prints the message, saves
  nothing and shows the menu again so you can choose other files. A malformed
  input file throws `InvalidArgument` and the program stops. Values that cannot
  be stored exactly also throw.
- **Libraries:** The linked lists, the integer parser and the merge sort are all
  written in the file. Node's `fs`, `readline` and `path` are used only for files
  and typing. Plain arrays and string methods (`split`, `trim`, `slice`) are used
  only for simple bookkeeping.

### Main functions

- `new SparseMatrix(filePath)` loads a matrix from a file.
- `new SparseMatrix(numRows, numCols)` creates an empty matrix.
- `getElement(row, col)` and `setElement(row, col, value)` read and write one cell.
- `add(other)`, `subtract(other)` and `multiply(other)` return a new matrix.
- `countNonZero()` returns how many non-zero entries the matrix stores.
- `save(path)` writes a matrix in the input file format.
- `InvalidArgument` is the error class thrown for a bad input file or bad sizes.
- `DimensionMismatch` is the error class thrown when two matrices do not fit the
  operation (wrong sizes for add, subtract or multiply).

### Sample results

Checked against an independent calculation on `easy_sample_02_1` and
`easy_sample_02_2` (add and subtract, about 25 ms each) and on `easy_sample_02_1`
times `easy_sample_02_3` (multiply, a 3850 x 3850 result in about 4 seconds).
The sample files contain a few entries with a column equal to `cols` (one past
the end). The loader accepts these on purpose.
