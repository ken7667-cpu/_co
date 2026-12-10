# 第 14 週：課程總結 — 從 Compiler 到 Gate 的整條流程

> 本課程是 **Nand2Tetris（The Elements of Computing Systems）** 的完整實作。
> 一句話總結：**從一顆 NAND 閘，一路往上蓋出 ALU、CPU、組譯器、VM、
> 編譯器與作業系統；再反向把一支高階程式，一路降到閘電路去執行。**
>
> 老師給的分層架構（由上到下）：
>
> ```
> OS + Compiler
> VM : Virtual Machine
> Machine : Real CPU + Memory + Disk + IO
> Register + Memory + ALU
> Gates
> ```

---

## 0. 兩條方向：建造（bottom-up）與執行（top-down）

這門課最核心的體會，是同一套分層可以被「兩個方向」貫穿：

| 方向 | 動作 | 對應課程 |
|------|------|----------|
| **建造 bottom-up** | 用 NAND 一層一層往上「蓋」出整台電腦 | 專案 1 → 5（硬體） |
| **執行 top-down** | 一支高階程式一層一層往下「翻譯」成閘的動作 | 專案 6 → 12（軟體） |

兩條路在中間的 **ISA（指令集）/ Machine** 交會：
往上，機器碼被軟體堆疊「產生」；往下，機器碼被硬體「執行」。

```
                  ┌─────────────────────────────┐
   建造 ↑         │  執行 ↓（一支 Jack 程式）    │
                  └─────────────────────────────┘
  OS + Compiler  ←  高階語言 Jack  ──(Compiler)──►  VM code (.vm)
       VM        ←  VM 堆疊機器     ──(VM Translator)──►  Hack 組譯碼 (.asm)
     Machine     ←  Hack 平台 ISA   ──(Assembler)──►  機器碼 (.hack / 0/1)
 Register+Memory+ALU ← CPU 內部資料流（A/D/PC + ALU + RAM）
     Gates       ← NAND / DFF  的時序動作（tick / tock）
```

---

## 1. 整條流程：一支程式如何變成閘的動作（Compiler → Gate）

以 `Main.jack` 這個高階程式為例，走完每一層、看每一步的「檔案長相」：

```
① 高階語言        Main.jack      (class、method、while、array…)
        │  Compiler（詞法→語法→語意→產生程式碼）
        ▼
② VM 指令         Main.vm        push/pop、add、call、return、label、goto
        │  VM Translator（把堆疊機器翻成特定平台組合語言）
        ▼
③ 組合語言        Main.asm       @x、D=M、D;JGT、0;JMP…（Hack 助憶碼）
        │  Assembler（符號表 + 兩趟掃描）
        ▼
④ 機器碼          Main.hack      每行 16 個 0/1（A-instruction / C-instruction）
        │  載入 ROM32K
        ▼
⑤ 平台/機器       Computer.hdl   CPU + RAM16K + Screen + Keyboard
        │  CPU 每個 clock：fetch → decode → execute
        ▼
⑥ 資料通路        Register/Memory/ALU   A、D、PC、outM、writeM、ALU 控制位
        │  組合邏輯即時計算；正反器在 tick/tock 記憶狀態
        ▼
⑦ 閘              NAND、DFF      電子訊號（0/1）在導線上的流動
```

一句話：**Jack 原始碼 → VM 指令 → 組合語言 → 機器碼 → CPU 解碼 →
ALU/暫存器資料流 → NAND 閘的電位變化。** 中間每一層都只是「用比較好懂的
符號，描述下一層要發生的事」。

---

## 2. 分層詳解（對照老師的五層架構）

### 第 5 層：OS + Compiler（專案 9–12）

- **Jack 高階語言（專案 9）**：物件導向、無指標、記憶體由 OS 管理。
  寫過 Square、Pong、Fraction、List 等程式，理解陣列、物件、方法呼叫。
- **Compiler I — 語法分析（專案 10）**：Tokenizer（詞法分析）把字元切成
  token，Parser（遞迴下降）建出語法樹，輸出 XML。
- **Compiler II — 程式碼產生（專案 11）**：把語法樹翻成 VM 指令。
  重點是 **symbol table（類別/函式/區域/欄位）** 與
  `this`、`field`、`static` 對應到 VM 的 `THIS/THAT` 與 static 區。
- **OS / Jack OS（專案 12）**：用 Jack 自己寫一套作業系統 —
  `Sys / Math / String / Array / Memory / Output / Screen / Keyboard`。
  這是「語言自舉」的關鍵：**OS 用高階語言寫，卻替高階語言提供服務**。

> 課程總結：**Compiler 把「人的想法」變成「機器的指令」；OS 把「機器的
> 原始資源」包裝成「程式好用的服務」。** 兩者一上一下夾住 VM。

### 第 4 層：VM — Virtual Machine（專案 7–8）

- **VM I（專案 7）**：堆疊式虛擬機。`push/pop`、算術/邏輯指令，
  用 `SP`（stack pointer）操作記憶體。理解「運算式 → 後序 → 堆疊」。
- **VM II（專案 8）**：程式控制流。`label/goto/if-goto`，以及
  `function/call/return` 的 **函式呼叫協定**（LCL、ARG、THIS、THAT、
  返回位址、區域變數、參數搬移）。
- **VM Translator**：把 VM 指令翻成 Hack 組合語言，並負責 bootstrap
  （`SP=256; call Sys.init`）。

> 為什麼要有 VM？**讓編譯器只需要面對「一種好寫的機器」，不必直接面對
> 每種真實 CPU。** 同一份 `.vm` 可以再翻成 Hack、RISC-V 等不同後端
> （本課程的 `co/` 就實作了 RISC-V 後端）。

### 第 3 層：Machine — Real CPU + Memory + Disk + IO（專案 4–6）

- **Hack 平台（專案 5）**：`CPU.hdl` + `Memory.hdl` + `Computer.hdl`。
  - CPU = **A 暫存器、D 暫存器、PC** + ALU + 控制邏輯。
  - 每個 clock 做 **fetch（讀 ROM[PC]）→ decode（拆 C-instruction 各 bit）
    → execute（ALU 運算、寫 A/D/M、決定 PC）**。
  - I/O 採用 **memory-mapped I/O**：Screen 在 `16384–24575`、
    Keyboard 在 `24576`，讀寫記憶體就等於操作裝置。
- **機器語言（專案 4）**：用 Hack 組譯碼寫 `Mult`（移位相加乘法）、
  `Fill`（讀鍵盤、塗滿螢幕），理解「程式就是資料」。
- **Assembler（專案 6，本課在 w10 用 Python 實作）**：把 `.asm` 翻成 16-bit
  機器碼。兩趟掃描 + 符號表（label、預設變數 `R0–R15`、`SCREEN`、`KBD`）。

> 這一層就是「真假機器」的分界：**上方是抽象的 ISA，下方是實際的
> CPU/記憶體/IO。** 而「Disk」在 Hack 屬 ROM（程式）＋ RAM（資料）。

### 第 2 層：Register + Memory + ALU（專案 1–3）

- **ALU（專案 2）**：由 HalfAdder/FullAdder/Add16/Inc16 組合出 ALU，
  用 6 個控制位（`zx,nx,zy,ny,f,no`）選出 add/sub/and/or/not 等運算，
  輸出 `out` 與 `zr`（是否為 0）、`ng`（是否為負）。
- **循序邏輯（專案 3）**：`DFF` 為記憶基本單位 →
  `Bit`（1-bit 暫存器）→ `Register`（16-bit）→ `RAM8/64/512/4K/16K`
  （用 DMux/Mux 做定址）→ `PC`（count/load/reset/inc）。
- **組合邏輯（專案 1）** 則在第 1 層。

> 這裡的重點是 **時序（tick / tock）**：組合邏輯「即時算出」結果，
> 正反器「記住」上一個 clock 的值。CPU 的快取、暫存器、主記憶體，
> 都是這一層堆出來的。

### 第 1 層：Gates（專案 1）

- 從 **NAND** 出發，推導出 `Not`、`And`、`Or`、`Xor`、`Mux`、`DMux`，
  再做 16-bit / 多路（4-way、8-way）版本。
- 這是整個課程的「公理」：**只要 NAND 足夠多、接得對，就能做出任何邏輯。**
- 課程也提供 `DFF`（正反器）當作唯一的「有狀態」原始元件，形成時序電路。

---

## 3. 課程進度對照表

| 週次 | 專案 | 主題 | 產出 / 重點 |
|------|------|------|-------------|
| w1–w3 | 0–2 | 布林邏輯 → 布林算術 | NAND 做出 And/Or/Mux…；HalfAdder→ALU |
| **w4** | 3 | 循序邏輯 | Bit、Register、RAM8/64/512/4K/16K、PC |
| **w5** | 4 | 機器語言 | `Mult.asm`、`Fill.asm`（Hack 組譯碼） |
| w6 | 5 | 電腦架構 | CPU、Memory、Computer（`ComputerAdd/Max/Rect`） |
| **w7** | 5 | 電腦架構（驗證） | 用 CPU/Computer 跑 `Add/Max/Rect.hack` |
| **w8** | — | EDA 專題 | IC 設計流程、RTL→GDSII、veryl2chip、hack-computer |
| w9 | 6 | 組譯器 | Assembler 概念與符號表 |
| **w10** | 6 | 組譯器實作 | `assembler.py`：`Add.asm → Add.hack` |
| w11 | 7–8 | VM I / II | 堆疊算術、程式控制、函式呼叫 |
| w12 | 9–11 | Jack / Compiler | 高階語言、語法分析、程式碼產生 |
| **w13** | 12 | 作業系統 | 用 Jack 實作 OS 八大模組、跑通 Pong |
| **w14** | 13 / 總結 | 回顧與延伸 | 整條流程、EDA/RISC-V、學習心得 |

> 註：w6/w9/w11/w12 的產出同時也收錄在 `nand2tetris/projects/` 與
> `co/nand2tetris/` 的完整工具鏈中（`.hdl`、`.asm`、`.vm`、`.jack`）。

---

## 4. 我從這門課學到什麼

1. **抽象是分層的，不是魔法。**
   `Math.sqrt`、`Array.new`、函式呼叫、乘法、ALU、到 NAND，
   每一層都只是「把下一層包起來」。看懂一層，就能繼續往下拆一層。

2. **介面（contract）比實作重要。**
   每個晶片有固定的 input/output 腳位，每個 VM 指令有固定語意。
   只要介面不變，實作可以換（Hack 換 RISC-V、first-fit 換 best-fit）。

3. **「翻譯」是計算機科學的主旋律。**
   Compiler、VM Translator、Assembler 本質上都是同一件事：
   **把一種表示法有系統地轉成另一種表示法。**

4. **軟體與硬體是連續的。**
   高階程式的 `while`、物件、函式呼叫，最終都落在
   PC 的跳躍、記憶體的讀寫、ALU 的加減。中間沒有斷層。

5. **驗證要靠測試。**
   每個專案都用 `.tst` / `.cmp`（或自製的 Python/Rust oracle）比對輸出。
   這門課反覆練習「先定義正確行為，再讓實作對上」。

6. **從零實作，才真正理解「電腦」是什麼。**
   記憶體只是很多暫存器；CPU 只是「讀指令、解碼、算、寫回」；
   OS 只是「一堆用高階語言寫的函式庫」。

7. **時間／空間的取捨（trade-off）處處可見。**
   乘法用 shift-and-add、除法用遞迴逼近、sqrt 用二分法、
   heap 用 free list + coalescing、螢幕用 word 一次寫 16 點。

---

## 5. 延伸：從「教學電腦」到真實晶片流程（`co/` 的 EDA 實作）

課程不只停在 Hack，`co/nand2tetris/` 進一步把整條流程用現代工具重做：

- **`_rust_eda` / `_web_eda`**：用 Rust / JavaScript 重寫整條工具鏈
  （`hackhdl`、`hackasm`、`vm2asm`、`jack2vm`、`hackemu`），
  並在瀏覽器上做到 `.jack → .vm → .asm → .hack → 執行` 的完整鏈。
- **RISC-V 後端**：同一份 `.vm` 也能翻成 RISC-V，證明「VM 是平台中立」。
- **EDA 流程**（w8 的主題）：真實 IC 設計是 **RTL → 合成 → DFT →
  佈局 → CTS → 繞線 → STA → DRC/LVS → GDSII**。
  Nand2Tetris 做的，就是這條流程最上游「用 HDL 描述電路」的縮影。

```
真實晶片：RTL(Verilog/Veryl) → Synthesis → P&R → GDSII → 晶圓
本課程  ：.hdl / NAND        → 閘       → CPU  → ROM/模擬器 → 執行
```

---

## 6. 一句話帶走

> **電腦不是黑箱。** 它從一顆 NAND 閘開始，靠著一層又一層的抽象，
> 長成能編譯、能執行、能跑作業系統的機器。
> 這門課讓我親手把每一層都接起來——**所以我現在知道，
> 一行 `print("Hello")` 究竟在閘裡面發生了什麼事。**
