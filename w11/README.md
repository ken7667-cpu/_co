# Nand2Tetris VM Translator (第 7、8 章)

> 本作業由 Gemini 協助製作。

使用 Node.js 實作的 Nand2Tetris 虛擬機翻譯器（VM Translator），完整支援第 7 章與第 8 章的所有 VM 指令，能將 `.vm` 中間碼翻譯為 Hack 組合語言（`.asm`）。

## 支援的 VM 指令

- **算術與邏輯**：`add`、`sub`、`neg`、`eq`、`gt`、`lt`、`and`、`or`、`not`
- **記憶體存取**：`push` / `pop`（支援 `constant`、`local`、`argument`、`this`、`that`、`temp`、`pointer`、`static`）
- **程式流程控制**：`label`、`goto`、`if-goto`（自動依目前函式加上 `functionName$label` 前綴）
- **函式呼叫**：`function`、`call`、`return`（含完整 stack frame 保存與還原）
- **Bootstrap 開機碼**：編譯資料夾（多檔）時自動於開頭加入 `SP = 256` 與 `call Sys.init 0`

## 使用方式

需求：Node.js 18+（本專案無外部相依套件）。

### 1. 翻譯單一 `.vm` 檔案（不加入 Bootstrap）

```bash
node VMTranslator.js examples/SimpleAdd.vm
```

會在同目錄產生 `examples/SimpleAdd.asm`。

### 2. 翻譯整個資料夾（自動加入 Bootstrap）

```bash
node VMTranslator.js <資料夾路徑>
```

會將資料夾內所有 `.vm` 檔案合併翻譯，並產生 `<資料夾名稱>.asm`。

### 3. 進階參數

```bash
node VMTranslator.js <file.vm | directory> [-o output.asm] [--bootstrap | --no-bootstrap]
```

## 執行測試

內建 Hack 組譯器與 16-bit Hack CPU 模擬器（`test/hack_cpu.js`），涵蓋第 7、8 章全部 11 個標準測試案例（`SimpleAdd`、`StackTest`、`BasicTest`、`PointerTest`、`StaticTest`、`BasicLoop`、`FibonacciSeries`、`SimpleFunction`、`NestedCall`、`FibonacciElement`、`StaticsTest`）：

```bash
npm test
```

## 檔案結構

- `VMTranslator.js`：CLI 進入點與多檔/單檔翻譯流程
- `src/vmparse.js`：VM 語法解析器（去除註解與空白、指令分類）
- `src/codewriter.js`：Hack 組合語言程式碼產生器
- `test/hack_cpu.js`：Hack 組譯器與 CPU 模擬器
- `test/test.js`：第 7、8 章共 11 項整合測試
- `examples/SimpleAdd.vm`：範例 VM 檔案
