# Nand2Tetris Project 11 - Jack Compiler

使用 Gemini 輔助製作。

## 檔案架構

- `JackCompiler.js`：CLI 主程式，支援編譯單一 `.jack` 檔案或整個資料夾中的所有 `.jack` 檔案（可使用 `--out <dir>` 指定輸出目錄，避免更動原始測試資料夾）。
- `JackTokenizer.js`：詞法分析器（Lexical Analyzer），移除註解並將 Jack 原始碼切分為 `KEYWORD`、`SYMBOL`、`IDENTIFIER`、`INT_CONST`、`STRING_CONST` 五種 token。
- `SymbolTable.js`：雙層符號表（Class 層級：`static`、`field`；Subroutine 層級：`argument`、`local`）。
- `VMWriter.js`：Hack VM 指令輸出器。
- `CompilationEngine.js`：遞迴下降語法分析器與 VM 程式碼產生器（支援類別變數、方法/建構子/函式、`let`/`if`/`while`/`do`/`return`、陣列存取、字串常數與運算式）。
- `test_all.js`：自動化測試腳本，編譯 `C:\Users\ken76\OneDrive\桌面\programming\HDL\co\nand2tetris\11\jack` 中的六個測試專案至 `./test_output/` 並驗證輸出。

## 使用方式

### 編譯單一檔案或資料夾

```bash
node JackCompiler.js <input.jack | input_dir> [--out <output_dir>]
```

### 執行 Project 11 測試

```bash
node test_all.js
```
