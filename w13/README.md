# Nand2Tetris Jack OS 設計與運作原理

本文件說明 Nand2Tetris（The Elements of Computing Systems）專案 12 所實作的
**Jack 作業系統（Jack OS）**。內容同時涵蓋官方第 12 章課程的概念，以及
`nand2tetris/12` 目錄中八個 `.jack` 檔案的實際設計。

> 參考資料
> - 課程講義：`lecture 12.pdf`（<https://drive.google.com/file/d/137PiYjt4CAZ3ROWiD0DJ8XMUbMM0_VHR/view>）
> - 原始碼：<https://github.com/ccc115a/co/tree/main/nand2tetris/12>
> - 教材：*The Elements of Computing Systems*, Chapter 12: Operating System

---

## 摘要

Jack OS 是一個以 **Jack 語言**撰寫、提供給 Hack 電腦使用的**教學用作業系統**。
它介於「高階語言執行期」與「硬體」之間，負責：

- 提供數學、字串、陣列等語言層服務；
- 管理 heap 記憶體；
- 驅動螢幕與鍵盤；
- 在開機時初始化系統並呼叫 `Main.main()`。

本文件依序說明：OS 的定位與服務範疇、Hack 的記憶體映射、開機流程、
完整 API、各模組的演算法與資料結構、跨模組運作範例、設計原則、
與官方規格的差異、限制、開發與測試流程，以及延伸觀點。

### 學習目標

官方課程將本章的重點整理為「理論」與「實作」兩部分：

- **理論**：如何有效率地實現 OS 服務，包括時間複雜度、記憶體管理、
  輸入處理、輸出處理、字串處理與型別轉換。
- **實作**：如何巧妙地實作這些服務，包括經典演算法、技巧、典型的取捨
  （trade-off）與實作細節。

---

## 1. Jack OS 的定位

Jack OS 並不是像 Linux、Windows 那樣的核心（kernel），而是一組
「**硬體抽象層 + 執行期程式庫 + 啟動程式**」：

- 它跑在 **VM 實作（project 7–8）** 之上，由 VM 翻譯器轉成 Hack 組合語言執行。
- 應用程式（例如 `Main.main`）與 OS 本身位於**同一個位址空間**，
  沒有使用者模式／核心模式之分。
- OS 的介面由各類別的 API 定義；應用程式透過函式呼叫使用這些服務。

```
┌─────────────────────────────────────────────┐
│  應用程式（Main.jack、Pong、遊戲…）           │
├─────────────────────────────────────────────┤
│  Jack OS：Sys / Math / String / Array /      │
│           Memory / Output / Screen / Keyboard│
├─────────────────────────────────────────────┤
│  Jack 編譯器產生的 VM 碼                      │
├─────────────────────────────────────────────┤
│  VM 實作（Stack machine、function call…）     │
├─────────────────────────────────────────────┤
│  Hack 硬體（CPU、RAM、Screen、Keyboard）       │
└─────────────────────────────────────────────┘
```

同一個 OS API 可以有三種實作來源：

| 實作來源 | 說明 |
|----------|------|
| VM Emulator 內建 OS | 模擬器軟體本身提供 OS API，方便測試 VM 程式。 |
| `nand2tetris/tools/os` | 官方預先編譯好的 8 個 `.vm` 檔。 |
| Project 12 | 學生用 Jack 自己實作的 OS。 |

因此，實作 OS 時可以「**只替換其中一個模組**」，其餘模組仍由模擬器內建的
OS 提供服務。這種「以現有可執行模組支撐待開發模組」的策略，就是專案 12
所採用的**逆向工程（reverse engineering）** 方法。

---

## 2. OS 的服務範疇

作業系統提供的服務大致可分為兩大類：

| 類別 | 服務 | Jack OS 是否實作 |
|------|------|------------------|
| **語言擴充** | 數學運算（`abs`、`sqrt`…） | 是（`Math`） |
| | 抽象資料型別（`String`、`Array`…） | 是（`String`、`Array`） |
| | 輸入函式（`readChar`、`readLine`…） | 是（`Keyboard`） |
| | 文字輸出（`printChar`、`printString`…） | 是（`Output`） |
| | 圖形輸出（`drawLine`、`drawCircle`…） | 是（`Screen`） |
| **系統服務** | 記憶體管理（物件、陣列…） | 是（`Memory`） |
| | I/O 裝置驅動 | 是（螢幕、鍵盤） |
| | 檔案系統 | 否 |
| | UI 管理（shell／視窗） | 否 |
| | 多工（multi-tasking） | 否 |
| | 網路 | 否 |
| | 安全 | 否 |

Jack OS 的重點是「**語言擴充**」與「**最基本的系統服務**」：
記憶體管理與 I/O 驅動。它刻意省略了檔案系統、多工、網路與安全，
以維持教學上的可理解性。

### 典型用法

下面這個程式展示了 OS 服務如何讓應用程式不必接觸硬體細節：

```jack
class Main {
    function void main() {
        var int a;
        var int b;
        let a = Keyboard.readInt("Enter the length of side 1: ");
        let b = Keyboard.readInt("Enter the length of side 2: ");
        do Output.printString("The hypotenuse length is: ");
        do Output.printInt(Main.hypot(a, b));
        return;
    }

    function int hypot(int x, int y) {
        return Math.sqrt((x * x) + (y * y));
    }
}
```

`Keyboard.readInt` 內部處理了鍵盤輪詢、字元回顯與字串轉整數；
`Output.printInt` 內部處理了整數轉字串與字型點陣；`Math.sqrt` 則用
軟體演算法補足硬體沒有平方根指令的缺口。

---

## 3. Hack 平台的執行環境

### 3.1 記憶體映射

Hack 是 16 位元、word-addressable 的機器，RAM 共 32K words（位址 0–32767）。
Jack OS 直接依賴下列固定映射：

| 位址範圍        | 大小        | 用途                                   |
|-----------------|-------------|----------------------------------------|
| `0 – 16383`     | 16384 words | 一般 RAM（stack、heap、靜態變數…）      |
| `16384 – 24575` | 8192 words  | 螢幕記憶體映射（256 列 × 512 欄像素）    |
| `24576`         | 1 word      | 鍵盤記憶體映射（目前按鍵的 ASCII 碼）    |

### 3.2 記憶體佈局

| 區域            | 位址範圍        | 說明                                   |
|-----------------|-----------------|----------------------------------------|
| Stack pointer   | `RAM[0]`        | VM 堆疊指標                            |
| LCL / ARG / THIS / THAT | `RAM[1]–RAM[4]` | VM 函式呼叫使用的段指標        |
| Temp            | `RAM[5]–RAM[12]`| VM 暫存區                              |
| 靜態變數        | `RAM[16]–RAM[255]` | Jack `static` 欄位                  |
| Stack           | `256–2047`      | VM 執行堆疊                            |
| **Heap**        | `2048–16383`    | `Memory.alloc` 管理的動態記憶體         |

- 螢幕：每列 32 words，每個 word 存 16 個像素；整個畫面 512 像素寬 × 256 像素高。
- 鍵盤：CPU 直接讀 `RAM[24576]` 即可取得按鍵，`0` 表示目前沒有按鍵。

### 3.3 Memory-mapped I/O

這種「把裝置當成記憶體位址」的做法稱為 **memory-mapped I/O**。
OS 不需要裝置驅動程式或中斷，只要讀寫這些位址即可控制硬體：

```jack
// 螢幕像素位址
address = 16384 + 32 * y + x / 16;

// 鍵盤狀態
key = Memory.peek(24576);
```

OS 的 `Screen`、`Output`、`Keyboard` 本質上都是在封裝這些位址，
讓上層程式可以使用「畫線」、「印字元」、「讀一行」這種高階操作。

---

## 4. 開機流程與 `Sys`

### 4.1 四個契約

Jack OS 的啟動牽涉四層契約：

| 層次 | 契約 |
|------|------|
| **Jack 程式** | 程式執行從 `Main.main()` 開始。 |
| **硬體** | 電腦重置後，執行 `ROM[0]` 的指令。 |
| **VM** | 在 `ROM[0]` 放置機器碼：`sp = 256; call Sys.init`。 |
| **OS** | `Sys.init()` 初始化 OS，然後呼叫 `Main.main()`。 |

`Sys.init()` 是整個軟體的入口：

```jack
function void init() {
    do Math.init();
    do Output.init();
    do Screen.init();
    do Keyboard.init();
    do Memory.init();
    do Main.main();
    do Sys.halt();
    return;
}
```

流程如下：

```
硬體重置
  └─ bootstrap（ROM[0]）
       ├─ sp = 256
       └─ call Sys.init()
            ├─ 初始化各 OS 模組
            ├─ Main.main()      執行使用者程式
            └─ Sys.halt()       無窮迴圈，程式結束
```

> **初始化順序的注意事項**
> 官方講義的順序是 `Memory.init()` → `Math.init()` → `Screen.init()` →
> `Output.init()` → `Keyboard.init()`。本專案原始碼則把 `Memory.init()`
> 放在最後。由於 `Math.init()` 與 `Output.init()` 內部會呼叫 `Array.new()`，
> 而 `Array.new()` 會呼叫 `Memory.alloc()`，配置器必須先初始化完成。
> 因此實際執行時應把 `Memory.init()` 移到最前面，否則 free list 尚未建立，
> 配置行為會不正確。

### 4.2 `halt`、`wait`、`error`

Hack 指令集沒有 `HALT`，所以 `Sys.halt()` 用一個空的無限迴圈模擬停機：

```jack
function void halt() {
    while(true){}
    return;
}
```

`Sys.wait(duration)` 是**忙碌等待（busy-wait）**：外層跑 `duration` 次，
內層固定跑 200 次空迴圈，用來粗略模擬毫秒級延遲。它不會讓 CPU 休眠，
只是消耗時脈。

`Sys.error(code)` 會印出 `"Err"` 加錯誤碼，然後停機：

```jack
function void error(int errorCode) {
    do Output.printString("Err");
    do Output.printInt(errorCode);
    do Sys.halt();
    return;
}
```

這是沒有除錯器時最基本的錯誤診斷方式。

---

## 5. 完整 API 規格

以下整理八個類別的公開 API（`init` 多為內部使用，但一併列出）。

### 5.1 `Math`

| 函式 | 說明 |
|------|------|
| `init()` | 建立 2 的次方表。 |
| `abs(x)` | 絕對值。 |
| `multiply(x, y)` | 乘積。 |
| `divide(x, y)` | 整數除法（商）。 |
| `mod(x, y)` | 餘數（本專案額外提供）。 |
| `sqrt(x)` | 整數平方根。 |
| `min(a, b)` / `max(a, b)` | 最小值／最大值。 |

### 5.2 `Memory`

| 函式 | 說明 |
|------|------|
| `init()` | 初始化 free list。 |
| `peek(address)` | 讀取 `RAM[address]`。 |
| `poke(address, value)` | 寫入 `RAM[address]`。 |
| `alloc(size)` | 從 heap 配置 `size` words，回傳資料起點。 |
| `deAlloc(object)` | 釋放物件並嘗試合併相鄰空閒區塊。 |

### 5.3 `Array`

| 函式 | 說明 |
|------|------|
| `new(size)` | 配置 `size` words 的陣列。 |
| `dispose()` | 釋放陣列。 |

### 5.4 `String`

| 函式 | 說明 |
|------|------|
| `new(maxLength)` | 建立最大長度為 `maxLength` 的空字串。 |
| `dispose()` | 釋放字串。 |
| `length()` | 目前長度。 |
| `charAt(j)` | 取得第 j 個字元。 |
| `setCharAt(j, c)` | 設定第 j 個字元。 |
| `appendChar(c)` | 附加字元，回傳字串本身。 |
| `eraseLastChar()` | 刪除最後一個字元。 |
| `intValue()` | 字串轉整數（遇到非數字停止）。 |
| `setInt(number)` | 整數轉字串。 |
| `newLine()` | 換行字元（128）。 |
| `backSpace()` | 退格字元（129）。 |
| `doubleQuote()` | 雙引號字元（34）。 |

### 5.5 `Output`

| 函式 | 說明 |
|------|------|
| `init()` | 建立字元點陣表，游標歸零。 |
| `moveCursor(i, j)` | 游標移到第 i 列第 j 欄。 |
| `printChar(c)` | 在游標位置印出字元並前進。 |
| `printString(s)` | 印出字串。 |
| `printInt(i)` | 印出整數。 |
| `println()` | 換行。 |
| `backSpace()` | 游標退回一格。 |

### 5.6 `Screen`

| 函式 | 說明 |
|------|------|
| `init()` | 設定螢幕基底與顏色。 |
| `clearScreen()` | 清除整個畫面。 |
| `setColor(b)` | 設定顏色（`true` = 黑，`false` = 白）。 |
| `drawPixel(x, y)` | 畫一個像素。 |
| `drawLine(x1, y1, x2, y2)` | 畫線。 |
| `drawRectangle(x1, y1, x2, y2)` | 畫填滿矩形。 |
| `drawCircle(x, y, r)` | 畫填滿圓。 |

### 5.7 `Keyboard`

| 函式 | 說明 |
|------|------|
| `init()` | 設定鍵盤位址 24576。 |
| `keyPressed()` | 回傳目前按鍵，沒有按鍵時回傳 0。 |
| `readChar()` | 等待按下並放開，回顯字元後回傳。 |
| `readLine(message)` | 顯示提示，讀入一行直到換行。 |
| `readInt(message)` | 顯示提示，讀入一行並轉成整數。 |

### 5.8 `Sys`

| 函式 | 說明 |
|------|------|
| `init()` | 初始化 OS 並呼叫 `Main.main()`。 |
| `halt()` | 停機（無限迴圈）。 |
| `wait(duration)` | 忙碌等待約 `duration` 毫秒。 |
| `error(errorCode)` | 印出 `Err<code>` 後停機。 |

---

## 6. 核心模組設計詳解

### 6.1 `Memory`：Heap 配置器

`Memory` 管理 `2048–16383` 的 heap。它是整個 OS 最核心的模組，
因為 `Array`、`String` 與所有物件都依賴它。

#### 6.1.1 從最簡單的配置器談起

最簡單的 heap 配置器是 **bump allocator**：

```
init:
    freeList = 2048

alloc(size):
    block = freeList
    freeList = freeList + size
    return block

deAlloc(object):
    do nothing
```

它只會一直往高位址前進，從不回收。缺點很明顯：`deAlloc` 無法重用空間，
程式很快就會耗盡 heap。因此真實的配置器需要維護「空閒區塊」的資料結構。

#### 6.1.2 Free list 與配置策略

本專案把所有未使用的區塊組織成一個**依位址排序的鏈結串列（free list）**。
配置時有兩種常見策略：

| 策略 | 做法 | 特性 |
|------|------|------|
| **first-fit** | 找到第一個足夠大的區塊就配置。 | 搜尋快，但容易留下碎片。 |
| **best-fit** | 找最小的足夠區塊。 | 空間利用率較好，但需走訪整個串列。 |

官方講義的範例採用 first-fit；本專案採用 **best-fit**。
無論哪種策略，重點都是：找到區塊、切割、更新 free list。
`deAlloc` 則把區塊接回 free list；若不合併相鄰區塊，反覆配置與釋放會造成
**外部碎片（external fragmentation）**，最後即使總空閒量足夠，也找不到
連續的大區塊。本專案因此在 `deAlloc` 中實作了**前後合併（coalescing）**。

#### 6.1.3 本專案的資料結構

空閒區塊的 header 有 2 個 word：

```
free block:
  word 0 : FL_LENGTH = 0   區塊總長度（含這 2 個 header words）
  word 1 : FL_NEXT   = 1   下一個空閒區塊的位址（null = 串列尾）
  word 2 ...              可用的空間
```

已配置區塊的 header 只有 1 個 word，位於使用者指標的前一個 word：

```
allocated block:
  word -1 : ALLOC_SIZE    區塊總長度（含這 1 個 header word）
  word  0 ...             使用者可用空間（alloc 回傳的指標）
```

因此 `alloc()` 回傳的是「使用者空間起點」，header 的偏移量是 `ALLOC_SIZE = -1`。

初始化時，整個 heap 是一個巨大的空閒區塊：

```jack
let freeList = 2048;
let freeList[FL_LENGTH] = 16384 - 2048;    // 14336（含 2 個 header words）
let freeList[FL_NEXT] = null;
```

`NO_BLOCK = 16384` 是「找不到區塊」的哨兵值（剛好是 heap 結尾再加一）。

#### 6.1.4 `alloc(size)`：配置與分割

1. **`best_fit(size)`**：走訪整個 free list，找「可用空間 ≥ size 且最小」的區塊。
   比較時 `cur_size = FL_LENGTH - 1`，因為 free block 的 2 個 header word 中，
   有 1 個會留下來當配置區塊的 header。函式回傳的是「目標區塊的前一個區塊」，
   方便把它從串列中摘除。
2. **`do_alloc(found_block, size)`**：若區塊夠大就**分割**：
   - 配出 `size + 1` words（1 個 header + size 個資料）；
   - 剩下的部分成為新的 free block，接回串列。
   若區塊不夠大（剩餘空間不足以形成有效 free block），就**整塊配出**。
3. 回傳 `found_block + 1`，也就是跳過 header 後的使用者指標。

分割條件為 `FL_LENGTH > size + 1 + 2`：`size+1` 給配置區塊，
`+2` 給剩餘空閒區塊的 header。只有嚴格大於時分割才有意義。

#### 6.1.5 `deAlloc(object)`：釋放與合併

1. 從 `object[-1]` 讀回區塊大小。
2. 用 `find_prev_free()` 在依位址排序的 free list 中，找到 object 前面的空閒區塊。
3. 插入 free list，並嘗試與**前一個**空閒區塊合併（若位址相鄰）。
4. 再檢查是否與**後一個**空閒區塊相鄰，若相鄰則合併。

合併是配置器的關鍵最佳化。官方講義也提到，若要進一步消除碎片，
可以實作**週期性重組（defragmentation）**：把散落的區塊搬移、壓縮成連續空間。
本專案只做相鄰合併，沒有做搬移式重組（因為搬移會使既有指標失效）。

#### 6.1.6 `peek` / `poke`

```jack
function int peek(int address) { return memory[address]; }
function void poke(int address, int value) { let memory[address] = value; }
```

`memory` 是一個值為 `0` 的 `Array`。Jack 是弱型別語言，`let memory = 0`
不會被編譯器拒絕；而 `memory[address]` 會編譯成「基底 0 加偏移 address」，
因此等同於直接存取 `RAM[address]`。這是 Hack 上實作 memory-mapped I/O 的
慣用技巧。

---

### 6.2 `Array`：陣列物件

`Array` 只是 `Memory` 的薄包裝：

```jack
function Array new(int size) { return Memory.alloc(size); }
method void dispose()        { do Memory.deAlloc(this); return; }
```

在 Jack 中陣列就是「指向連續記憶體」的指標，`arr[i]` 會編譯成基底位址加偏移。
因此 `Array.new` 直接向 heap 要空間即可。`String` 的緩衝區也是用 `Array` 實作。

官方講義特別提醒：`Array.new` 必須是 `function`，不能寫成 `constructor`，
因為陣列沒有 `field`，不需要 `this` 指標。`dispose` 則是 `method`，
用 `Memory.deAlloc(this)` 釋放。

---

### 6.3 `Math`：整數數學函式庫

Hack CPU 只有加、減、位元運算，沒有乘法、除法、平方根指令，
所以 `Math` 用演算法補齊。

#### 6.3.1 2 的次方表

`Math.init()` 建立長度 16 的 `powers_of_two` 陣列，存放 `2^0` 到 `2^15`。
`bit(x, n)` 用 `x & powers_of_two[n]` 判斷第 n 個位元；
`two_to_the(n)` 直接查表。`Screen.drawPixel` 就靠 `two_to_the` 產生位元遮罩。

#### 6.3.2 乘法：移位相加

```jack
sum = 0; shiftedX = x;
for j = 0..15:
    if bit(y, j): sum += shiftedX;
    shiftedX += shiftedX;       // 左移一位，等同乘 2
```

掃過 `y` 的 16 個位元，把對應的 `x` 左移後加起來。這是標準的
**shift-and-add** 乘法，16 次迭代完成，也自然處理了二補數的負數。

#### 6.3.3 除法：遞迴倍增

```jack
if (y > x) return 0;
q = divide(x, y + y);
if (x - 2*q*y < y) return 2*q;
else               return 2*q + 1;
```

每次把除數加倍並遞迴，直到除數超過被除數，再從最內層逐層把商加倍
（必要時加 1）。最後依 `x`、`y` 的正負號決定結果正負。
`mod(x, y)` 則用 `x - divide(x, y) * y` 求得。

#### 6.3.4 平方根：逐位還原法

從 `j = 7` 往下到 `0`，每次嘗試 `approx = y + 2^j`：

```jack
approx_squared = approx * approx;
if (!(approx_squared > x) && approx_squared > 0) y = approx;
```

條件 `approx_squared > 0` 是為了避免平方後溢位變成負數。
這相當於從高位元逐位建立答案，是整數平方根的標準做法。

#### 6.3.5 時間複雜度

官方講義指出：

- 乘法與除法演算法的執行時間是 **O(N)** 次加法，N 是位元數（此處 N = 16）。
- 但 Hack 的加法本身也是 O(N)（逐位進位），所以整體是 **O(N²)**。
- 因為 N = 16 很小，實務上可視為 **O(1)**。
- 存在漸近上更快的乘法／除法演算法，但只有位元數非常大時才有明顯效益。

---

### 6.4 `String`：字串物件

`String` 是一個真正的物件，有三個欄位：

| 欄位         | 意義                         |
|--------------|------------------------------|
| `buffer`     | 實際存放字元的 `Array`        |
| `buffer_len` | 緩衝區容量（最大長度）        |
| `str_len`    | 目前字串長度                  |

- `new(maxLength)`：配置緩衝區；`maxLength = 0` 時強制設為 1，避免空陣列。
- `appendChar` / `eraseLastChar`：在尾端增刪字元，並維護 `str_len`。
- `charAt` / `setCharAt`：讀寫指定位置。
- `length`：回傳目前長度。

#### 6.4.1 字串轉整數 `intValue`

1. 若第一個字元是 `'-'`（ASCII 45），標記為負數，從索引 1 開始。
2. 逐字元解析，直到遇到非數字：
   `int_val = int_val * 10 + (c - 48)`。
3. 最後依負號回傳。

這是官方講義的 `string2Int` 演算法，假設 `str[0]` 是最高位數字。

#### 6.4.2 整數轉字串 `setInt`

先清空字串；若為負數，先取絕對值並附加 `'-'`，再用遞迴 `do_set_int()`：

```jack
q = number / 10;
mod = number - q*10;
if (number < 10) appendChar(mod + 48);
else { do_set_int(q); appendChar(mod + 48); }
```

從最高位開始遞迴，依序附加每個數字。這是官方講義的 `int2String` 演算法。

#### 6.4.3 特殊字元

| 名稱          | 值  | ASCII |
|---------------|-----|-------|
| `newLine()`   | 128 | 換行  |
| `backSpace()` | 129 | 退格  |
| `doubleQuote()` | 34 | `"`  |

`Keyboard` 與 `Output` 就是靠這組約定來處理換行與退格。

---

### 6.5 `Output`：文字模式輸出

#### 6.5.1 文字模式

螢幕被切成文字格子：**23 列 × 64 欄**，每格 **8 像素寬 × 11 像素高**
（含間距），整格以點陣圖繪製。這是在 512 × 256 的實體像素網格上，
用軟體實作出的文字抽象。

#### 6.5.2 Hack 字元集

| 範圍 | 字元 |
|------|------|
| 32–126 | 可列印 ASCII（空白、英文字母、數字、標點、`{|}~` 等） |
| 128 | newline（換行） |
| 129 | backspace（退格） |
| 130–133 | 左、上、右、下方向鍵 |
| 134–139 | Home、End、Page Up、Page Down、Insert、Delete |
| 140 | ESC |
| 141–152 | F1–F12 |

這是 Unicode 的子集。`Output` 只負責 32–126 的字型，其餘控制字元由
`Keyboard` 與游標控制邏輯處理。

#### 6.5.3 字型與點陣表

Hack 字型的每個字元佔用固定 **11 像素高 × 8 像素寬**的框架；
框架右側保留 2 個空白欄、底部保留 1 個空白列作為字元間距
（其中 1 列用於 `Q` 之類的下擺）。

`charMaps` 是長度 127 的陣列，索引為 ASCII 碼（0–126）。每個元素是一個
長度 11 的 `Array`，代表 11 列像素；每個整數的低 8 位元就是該列的 8 個像素。

`create()` 負責把一個字元的 11 個列值存進 `charMaps`。例如字母 `A`：

```jack
do Output.create(65,12,30,51,51,63,51,51,51,51,0,0);
```

`getMap(c)` 遇到不可列印字元（`c < 32` 或 `c > 126`）時，會回傳索引 0 的
「黑色方塊」點陣。

#### 6.5.4 `printChar`：把字元畫到螢幕

```jack
address = (cursor_y * 32 * 11) + (cursor_x / 2);
mask    = cursor_x & 1;
```

- `cursor_y * 32 * 11`：每個文字列佔 11 個像素列，每個像素列 32 words。
- `cursor_x / 2`：每兩個文字欄共用一個 16 位元 word。
- `mask = cursor_x & 1`：偶數欄用低 byte，奇數欄用高 byte。

奇數欄時 `bitmap * 256` 把 8 位元點陣移到高 byte，再用
`screen[address] & 255 | bitmap` 合併，保留另一個 byte 不變。
每畫完一列，位址加 32（往下一列像素）。

繪製後游標前進；若 `cursor_x = 63` 則呼叫 `println()` 換行。
`printString` 逐字元呼叫 `printChar`；`printInt` 則是
`String.new` → `setInt` → `printString` → `dispose`。

#### 6.5.5 游標控制

- `moveCursor(i, j)`：直接設定 `cursor_x`、`cursor_y`。
- `println()`：游標歸零並移到下一列；若已在第 22 列則呼叫 `scroll()`。
- `backSpace()`：游標往回一格，必要時退回上一列結尾。

官方講義定義的游標行為：

| 輸入 | 行為 |
|------|------|
| newline | 游標移到下一列開頭。 |
| backspace | 游標往左一格。 |
| 其他字元 | 顯示點陣，然後游標往右一格。 |

> 本專案的 `scroll()` 目前是簡化版：只把游標重設到左上角，並沒有真正把畫面內容上移。
> 因此畫面滿了之後不會捲動，而是覆寫回頂端。

---

### 6.6 `Screen`：圖形繪製

`Screen` 直接操作螢幕記憶體映射：

- 基底位址 `16384`，共 `8192` words。
- 每個 pixel 位址：`address = y * 32 + x / 16`。
- `clearScreen()` 把 8192 個 word 全部寫成白色（0）。

#### 6.6.1 `drawPixel`

```jack
address = (y * 32) + (x / 16);
mask    = Math.two_to_the(15 - (x & 15));
```

- 每個 word 存 16 個水平像素，`x / 16` 選 word，`x & 15` 選 word 內的位元。
- 本實作把 **bit 15 當成最左邊的像素**（MSB-first），所以遮罩是
  `2^(15 - (x & 15))`。
- 黑色：`screen[address] | mask`；白色：`screen[address] & ~mask`。

官方講義的標準做法是把 **bit (x % 16)**（LSB-first）當成該 word 內的像素，
螢幕左上角是 `(0,0)`。兩種慣例的差異會在下一節說明。

#### 6.6.2 線繪製：Bresenham 風格演算法

影像可以由一連串線段組成，所以 `drawLine` 是圖形函式的核心。
官方講義先假設線段往「東北」方向（x、y 都增加），再用整數運算判斷
每一步要往右還是往上。

設 `dx = x2 - x1`、`dy = y2 - y1`，`a` 是往右走了幾格、`b` 是往上走了幾格。
理想斜率是 `dy/dx`，目前斜率是 `b/a`。比較兩者：

```
b/a > dy/dx
⇔ b*dx > a*dy
⇔ a*dy - b*dx < 0
```

令 `diff = a*dy - b*dx`，則：

- 往右一步（`a++`）時，`diff` 增加 `dy`；
- 往上一步（`b++`）時，`diff` 減少 `dx`。

因此每一步只需比較 `diff < 0`，完全不需要除法或浮點數：

```jack
x = x1; y = y1; dx = x2 - x1; dy = y2 - y1;
a = 0; b = 0; diff = 0;
while ((a <= dx) and (b <= dy)) {
    drawPixel(x + a, y + b);
    if (diff < 0) { a++; diff += dy; }
    else          { b++; diff -= dx; }
}
```

本專案的 `drawDiagonalLine` 使用同樣的誤差累積概念，並用 `y_incr`
處理 `dy < 0` 的情況。`drawLine` 先把 `x1`、`x2` 正規化，再依情況分派：

- `dx = 0` → 垂直線；
- `dy = 0` → 水平線；
- 其他 → 對角線。

#### 6.6.3 水平線的最佳化

`drawHorizontalLine` 對齊 word 邊界。中間完整的 word 直接整字寫入
`cur_colour`，頭尾不足 16 像素的部分才用 `drawPixel` 一點一點畫，
大幅減少記憶體寫入次數。這是把「逐像素」最佳化成「逐 word」的典型技巧。

#### 6.6.4 圓繪製

`drawCircle` 對 `dy = -r..r`，算出 `dx = sqrt(r² - dy²)`，
再畫從 `cx-dx` 到 `cx+dx` 的水平線；等於用水平掃描線填滿圓。

平方會佔用 16 位元有符號整數的範圍，因此 `r` 不能太大。
官方講義建議限制 `r <= 181`，因為 `181² = 32761`，仍在正數範圍內；
再大就會溢位。

---

### 6.7 `Keyboard`：鍵盤輸入

鍵盤是記憶體映射裝置，位址 `24576`：

```jack
function void init()     { let keyboard = 24576; return; }
function char keyPressed(){ return keyboard[0]; }
```

`keyPressed()` 直接讀 `RAM[24576]`；`0` 表示沒有按鍵。
這是**輪詢（polling）** 模型，沒有中斷。

#### 6.7.1 `readChar`

1. 一直等到 `keyPressed() != 0`（按下）；
2. 記下按鍵；
3. 一直等到 `keyPressed() == 0`（放開），避免重複觸發；
4. 把字元回顯到螢幕並回傳。

等待按鍵放開是必要的，否則按住鍵盤會連續觸發同一個字元。

#### 6.7.2 `readLine`

先印出提示字串，建立 `String.new(50)`，逐字元讀入：

- 遇到 `newLine()`（128）結束；
- 遇到 `backSpace()`（129）則刪除最後一個字元，並呼叫 `Output.backSpace()`；
- 其他字元附加到字串。

#### 6.7.3 `readInt`

先 `readLine`，再呼叫 `String.intValue()`，解析到第一個非數字字元為止。

> `readLine` 的緩衝區長度固定為 50，超過的部分會被 `appendChar` 忽略。
> 這是此實作為了簡化而做的限制。

---

## 7. 跨模組運作範例

### 7.1 `Output.printInt(123)`

```
Output.printInt(123)
  └─ String.new(10)            → Memory.alloc 配置字串物件與緩衝區
  └─ String.setInt(123)        → 遞迴拆數字，appendChar('1','2','3')
  └─ Output.printString(s)     → 逐字元 printChar
        └─ Output.getMap(c)    → 取出 11 列點陣
        └─ 寫入 screen[...]     → 直接改記憶體映射
  └─ String.dispose()          → Memory.deAlloc 歸還空間
```

一個 `printInt` 就串起了 `Output → String → Memory` 三層。

### 7.2 `Screen.drawCircle(cx, cy, r)`

```
drawCircle
  └─ 對每個 dy：Math.sqrt(r² - dy²) → 得到 dx
       └─ drawHorizontalLine(cx-dx, cx+dx, cy+dy)
            └─ drawPixel（頭尾）或整字寫入 screen[...]
```

繪圖用到 `Math` 的平方根，最後仍落到同一個螢幕記憶體映射。

### 7.3 `Keyboard.readInt("x? ")`

```
readInt
  └─ readLine → Output.printString(prompt)、String.new(50)
       └─ readChar → 輪詢 RAM[24576]，等待按下/放開，Output.printChar 回顯
       └─ 遇到 128 換行結束
  └─ String.intValue() → 解析可選負號與數字
```

### 7.4 `Memory.alloc` / `deAlloc` 的追蹤

假設 heap 初始為一個 14336 words 的空閒區塊，配置 3 words：

```
alloc(3):
  best_fit 找到唯一的區塊
  do_alloc 分割：
    配置區塊：header 1 word + 資料 3 words = 4 words
    剩餘空閒：14336 - 4 = 14332 words，成為新的 free block
  回傳資料起點
```

之後 `deAlloc(obj)`：

```
deAlloc(obj):
  alloc_size = obj[-1]
  找到 obj 前面的 free block
  若位址相鄰 → 合併
  再檢查後面的 free block → 若相鄰 → 合併
```

這讓 heap 在反覆配置／釋放後仍能保持較大的連續空間。

---

## 8. 設計原則總結

1. **Memory-mapped I/O**
   螢幕與鍵盤不是透過系統呼叫或驅動程式存取，而是固定的記憶體位址。
   `Screen`、`Output`、`Keyboard` 本質上都是在讀寫這些位址。

2. **輪詢而非中斷**
   Hack 沒有中斷機制。鍵盤靠 `while` 迴圈反覆檢查 `RAM[24576]`，
   延遲靠忙碌等待。程式是單一執行流，不會被事件打斷。

3. **程式庫式 OS（Library OS）**
   沒有 kernel/user mode、沒有系統呼叫邊界、沒有記憶體保護。
   OS 只是一組會被連結進應用程式的 Jack 類別。

4. **物件與 heap**
   `String`、`Array` 都是 heap 上的物件，透過 `Memory.alloc` / `deAlloc` 管理。
   `this` 指標、`field` 欄位與 `static` 變數由 Jack 編譯器對應到 VM 的
   `THIS`/`THAT` 與靜態段。

5. **以演算法補足硬體**
   Hack CPU 只有加法與位元運算；乘法、除法、平方根、整數轉字串全部用
   軟體演算法實作。

6. **分層重用**
   `Array` 包裝 `Memory`，`String` 使用 `Array`，`Output` 使用 `String`，
   `Screen` 使用 `Math`。每一層都建立在下層的穩定介面上。

7. **逆向工程式開發**
   每個 OS 模組都可以單獨開發，其餘模組由現有可執行版本提供。
   這讓大型系統可以在高度相依的情況下逐步完成。

---

## 9. 與官方規格／參考實作的差異

本專案的實作與官方講義的範例並非逐字相同。閱讀時應注意以下差異：

| 項目 | 官方講義／標準實作 | 本專案實作 |
|------|--------------------|------------|
| Heap 配置策略 | 範例使用 first-fit | 使用 best-fit |
| Free block header | 部分範例把 `next`、`size` 放在 `heap[addr-1]`、`heap[addr-2]` | 集中在區塊開頭的 2 個 word |
| 初始 free block 長度 | 14334（扣掉 2 個 header） | 14336（長度含 2 個 header） |
| 螢幕像素位元順序 | `bit (x % 16)`，bit 0 是最左像素 | `bit (15 - (x % 16))`，bit 15 是最左像素 |
| `Sys.init` 順序 | `Memory` → `Math` → `Screen` → `Output` → `Keyboard` | `Math` → `Output` → `Screen` → `Keyboard` → `Memory` |
| `Output.scroll` | 真正把畫面內容上移 | 只重設游標到左上角 |
| `readLine` 長度 | 依實作而定 | 固定 50 字元 |
| `Math.mod` | 部分版本未列在 API | 本專案有實作 |

其中「螢幕像素位元順序」特別重要：若在標準 Hack 模擬器上執行，
硬體是把每個 word 的 bit 0 畫在最左邊；本專案的 `Screen.drawPixel`
卻把 bit 15 當成最左邊。這會使圖形在每個 16 像素區段內水平鏡像。
`Output` 的字型輸出則採用低 byte／高 byte 的配置，與標準螢幕的 bit 0
在左側較為一致。也就是說，`Screen` 與 `Output` 對位元順序的假設並不統一，
這是移植或除錯時需要留意的地方。

另外，`drawHorizontalLine` 的端點計算使用 `(x2mod16 = 0)` 的布林值。
在 Jack 中 `true` 是 -1、`false` 是 0，因此當 `x2` 對齊 word 邊界且線段
跨越多個 word 時，最後一個像素可能少畫。若測試發現水平線少一點，
可以檢查這個地方。

---

## 10. 已知限制

| 項目 | 說明 |
|------|------|
| 無中斷／無排程 | 單一執行流，沒有 process、thread、context switch。 |
| 無記憶體保護 | 所有程式碼共用同一空間，可任意 `poke` 任何位址。 |
| 忙碌等待 | `Sys.wait`、`Keyboard.readChar` 都會佔住 CPU。 |
| 無檔案系統 | 沒有磁碟或持久化儲存抽象。 |
| `Output.scroll` 簡化 | 只重設游標，未真正上移畫面內容。 |
| 螢幕位元順序 | 本實作以 MSB（bit 15）為最左像素，與標準實作相反。 |
| 水平線端點 | 當 `x2` 對齊 word 邊界且跨 word 時，可能少畫最後一個像素。 |
| `String.setInt` 邊界 | `-32768` 取負會溢位，屬於 16 位元二補數的邊界情況。 |
| 除法邊界 | `divide(x, 0)` 會無限遞迴；使用前應自行檢查除數。 |
| 配置失敗 | `Memory.alloc` 找不到區塊時回傳 `null`，上層未強制檢查。 |
| `readLine` 長度 | 固定 50 字元，超過部分會被截斷。 |
| 初始化依賴 | `Memory.init` 必須早於任何 `Array.new`／`Memory.alloc`。 |
| 無重組 | 只做相鄰區塊合併，沒有搬移式 defragmentation。 |

這些限制多半是教學設計上的取捨：在只有 16 位元、32K words RAM 的 Hack 上，
把重點放在「作業系統如何用軟體管理硬體資源」，而不是完整的功能或效能。

---

## 11. 專案 12 的開發與測試

### 11.1 逆向工程策略

假設要實作一個由 n 個模組組成、彼此高度相依的 OS，而且手上已經有這 n 個
模組的可執行版本。策略是：

> **一次只實作一個模組，其餘 n−1 個模組使用現成的可執行版本來支撐它。**

例如實作 `Screen` 時，可以呼叫 `Math.sqrt`、`Memory.peek` 等由模擬器內建
OS 提供的函式；等到 `Screen` 測試通過，再換下一個模組。這就是許多 Unix
版本的開發方式，也是專案 12 的核心方法。

### 11.2 分階段開發

| 模組 | 測試方式 |
|------|----------|
| `Screen`、`Output`、`String`、`Keyboard`、`Sys` | 使用官方提供的 `Main.jack` 測試程式，單獨開發與測試。 |
| `Memory`、`Array`、`Math` | 使用官方提供的 `.jack`、`.tst`、`.cmp` 檔案測試。 |

這些模組可以用任何順序開發，因為每個模組都可以獨立替換。

### 11.3 使用 VM Emulator

1. 編譯整個資料夾。
2. 把資料夾載入 VM Emulator 執行。
3. 你實作的類別會由你的程式服務；其餘 OS 類別由模擬器內建實作服務。

這種方式最方便，因為不需要準備其他 7 個 `.vm` 檔。

### 11.4 使用 CPU Emulator

1. 把其餘 7 個官方 `nand2tetris/tools/os/*.vm` 放進資料夾。
2. 編譯整個資料夾。
3. 用 VM Translator 把資料夾翻譯成 `folderName.asm`。
4. 把 `.asm` 載入 CPU Emulator 執行。

### 11.5 最終測試

1. 複製 `nand2tetris/projects/11/Pong` 資料夾。
2. 把自己編譯出的 8 個 OS `.vm` 檔放進這個資料夾。
3. 在 VM Emulator 載入並執行。

如果 Pong 能正常啟動、顯示、接收鍵盤輸入，就代表 OS 的核心服務都已正確。

### 11.6 測試資料夾

`nand2tetris/12` 目錄下附有各模組的測試資料夾：

| 資料夾        | 對應模組   |
|---------------|------------|
| `ArrayTest`   | `Array`    |
| `MathTest`    | `Math`     |
| `MemoryTest`  | `Memory`   |
| `OutputTest`  | `Output`   |
| `ScreenTest`  | `Screen`   |
| `StringTest`  | `String`   |
| `KeyboardTest`| `Keyboard` |
| `SysTest`     | `Sys`      |

---

## 12. 觀點與延伸

### 12.1 這個 OS 缺少什麼

官方講義列出現代 OS 常見、但 Jack OS 沒有提供的服務：

- 多執行緒（multi-threading）
- 多處理程序（multi-processing）
- 檔案系統
- Shell／視窗管理
- 安全機制
- 通訊／網路
- 以及其他許多服務

Jack OS 只實作了「語言擴充」與「最基本的記憶體與 I/O 管理」，
但這已足以支撐高階語言與應用程式。

### 12.2 OS 程式通常是特權程式

在真實系統中，OS 程式碼通常被視為**特權（privileged）**：

- 存取 OS 服務需要比一般函式呼叫更複雜的權限機制；
- OS 函式在特殊的保護模式下執行；
- OS 函式能取得更多硬體資源。

但在 Hack 系統中，使用者程式與 OS 程式被一視同仁，
沒有保護模式、沒有權限檢查。這是教學平台的簡化。

### 12.3 效率：數學運算

- 在多數電腦中，核心數學運算由硬體實作。
- 硬體與軟體的實作往往基於相同的演算法概念。
- 本課程的乘法與除法是 O(N) 次加法；加法本身是 O(N)，
  所以整體是 O(N²)。但 N = 16，實務上等同 O(1)。
- 存在漸近上更快的演算法，但只有位元數非常大時才值得使用。

### 12.4 效率：圖形運算

- 本課程的線繪製演算法（Bresenham 風格）只使用加減法，效率很好。
- 在多數系統中，圖形基本操作由軟體與特殊圖形加速硬體共同完成。
- 現代電腦通常有 GPU，負責 3D 繪圖、平滑曲面等高負載工作。
- 在 Hack-Jack 平台上，CPU 與其他處理器之間沒有這種分工。

### 12.5 這個 OS 的價值

雖然 Jack OS 很小，但它：

- 填補了硬體與應用程式之間的巨大落差；
- 隱藏了許多低階細節；
- 以優雅且有效率的方式完成工作；
- 讓學習者體會設計與實作 OS 軟體需要什麼。

---

## 13. 檔案索引

| 檔案            | 內容摘要 |
|-----------------|----------|
| `Sys.jack`      | 啟動、初始化順序、`halt`、`wait`、`error` |
| `Memory.jack`   | free list、best-fit、分割、合併、`peek`/`poke` |
| `Array.jack`    | `new` / `dispose`，包裝 heap 配置 |
| `Math.jack`     | 次方表、乘法、除法、`mod`、`sqrt`、`abs`、`max`、`min` |
| `String.jack`   | 字串物件、`intValue`、`setInt`、特殊字元 |
| `Output.jack`   | 字元點陣、`printChar`、`printString`、`printInt`、游標 |
| `Screen.jack`   | `drawPixel`、線、矩形、圓、清除畫面 |
| `Keyboard.jack` | `keyPressed`、`readChar`、`readLine`、`readInt` |

---

## 14. 參考資料

- Nand2Tetris 官方網站：<https://www.nand2tetris.org/>
- 本專案原始碼：<https://github.com/ccc115a/co/tree/main/nand2tetris/12>
- 課程講義：`lecture 12.pdf`（Operating System）：
  <https://drive.google.com/file/d/137PiYjt4CAZ3ROWiD0DJ8XMUbMM0_VHR/view>
- 《The Elements of Computing Systems》第 12 章：Operating System
