module
prelude
public import Init.NotationExtra
public import Init.Data.List.Basic
public import Init.Data.Nat.Basic
import Init.SimpLemmas

/-
The rules between two characters of a line, as the reader sets it.

`ext/novelty-reader/src/tategaki/class.rs` tells sixteen kinds of character apart, each one or more
of the thirty classes of JLREQ (§3.9, Appendix A). Here is what JLREQ says of them:

* §3.1.7: what must not start a line.
* §3.1.8: what must not end a line.
* §3.1.10: what must not be parted.
* §3.1.2, §3.1.5, §3.1.6: the space between two of them (ベタ / 四分 / 二分), in eighths of an em
  so that the arithmetic is exact.
* §3.8.3: between which two a line may be stretched.

`lake exe vectors` writes all of it out, every kind and every pair, and the tests of `class.rs`
hold the reader to it: there are no other cases. `anneal/` proves the same of the compiled functions,
which is why this file starts from `prelude`: Anneal takes no more of Lean than it names.
-/
@[expose] public section

namespace Jlreq

/-- The kinds of character the reader tells apart. -/
inductive Kind where
  /-- cl-01 始め括弧類 -/
  | opening
  /-- cl-02 終わり括弧類 -/
  | closing
  /-- cl-07 読点類 -/
  | comma
  /-- cl-06 句点類 -/
  | period
  /-- cl-05 中点類 -/
  | middleDot
  /-- cl-11 小書きの仮名 -/
  | sutegana
  /-- cl-15 平仮名, cl-16 片仮名 -/
  | kana
  /-- cl-19 漢字等 -/
  | kanji
  /-- cl-27 欧文用文字 -/
  | latin
  /-- Digits, that stand upright one by one or as a cl-30 縦中横. -/
  | digit
  /-- cl-14 和字間隔 -/
  | space
  /-- cl-04 区切り約物 -/
  | dividing
  /-- cl-10 長音記号 -/
  | prolonged
  /-- cl-09 繰返し記号: 々 and ゝ -/
  | repeated
  /-- cl-08 分離禁止文字: two of … or of ― in a row are one mark -/
  | inseparable
  /-- The rest, set like a kanji that takes no space. -/
  | others
  deriving DecidableEq

open Kind

def Kind.all : List Kind :=
  [opening, closing, comma, period, middleDot, sutegana, kana, kanji, latin, digit, space,
   dividing, prolonged, repeated, inseparable, others]

/-- The characters of a kind, as the tables of Appendix A list them: a character that has a
full-width form stands for that. Kanji, letters and digits are told by their ranges. -/
def Kind.chars : Kind → String
  | opening => "‘“(〔[{〈《「『【⦅〘〖«〝"
  | closing => "’”)〕]}〉》」』】⦆〙〗»〟"
  | comma => "、,"
  | period => "。."
  | middleDot => "・:;"
  | sutegana => "ぁぃぅぇぉァィゥェォっゃゅょゎゕゖッャュョヮヵヶㇰㇱㇲㇳㇴㇵㇶㇷㇸㇹㇺㇻㇼㇽㇾㇿ"
  | dividing => "!?‼⁇⁈⁉"
  | repeated => "ヽヾゝゞ々〻"
  | inseparable => "—…‥〳〴〵"
  | prolonged => "‐〜゠–ー"
  | kana => "あいうえおかがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもやゆよらりるれろわゐゑをんゔアイウエオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモヤユヨラリルレロワヰヱヲンヴヷヸヹヺ"
  | _ => ""

/-- §3.1.7. -/
def isHeadProhibited : Kind → Bool
  | closing | comma | period | middleDot | sutegana | dividing | prolonged | repeated => true
  | _ => false

/-- §3.1.8. -/
def isTailProhibited : Kind → Bool
  | opening => true
  | _ => false

/-- §3.1.10. -/
def isHeldTogether (before after : Kind) : Bool :=
  before = inseparable && after = inseparable

/-- Whether a line may end between two characters. -/
def mayPart (before after : Kind) : Bool :=
  !isTailProhibited before && !isHeadProhibited after && !isHeldTogether before after

/-- The same where nothing else is left: §3.1.7 lets cl-09, cl-10 and cl-11 start a line. -/
def mayPartAtNeed (before after : Kind) : Bool :=
  mayPart before after
    || (!isTailProhibited before
      && (after = sutegana || after = prolonged || after = repeated))

/-- What closes something and has the space after it: 」 、 。 -/
def closes : Kind → Bool
  | closing | comma | period => true
  | _ => false

/-- What takes a quarter em beside Latin letters. -/
def isJapanese : Kind → Bool
  | kana | kanji | sutegana | prolonged | repeated | space => true
  | _ => false

/-- The space between two characters, in eighths of an em. -/
def aki (before after : Kind) : Nat :=
  if before = opening || after = closing then 0
  else if closes before then
    if closes after then 0 else if after = middleDot then 2 else 4
  else if before = middleDot || after = middleDot then 2
  else if after = opening then 4
  else if (isJapanese before && after = latin) || (before = latin && isJapanese after) then 2
  else 0

/-- Whether a line may be stretched between two characters. -/
def canExpand (before after : Kind) : Bool :=
  !(before = opening || after = closing || (before = latin && after = latin)
    || (before = digit && after = digit) || isHeldTogether before after)

/-- No kind is missing from what is written out. -/
theorem all_complete (k : Kind) : k ∈ Kind.all := by
  cases k <;> decide

/-- What may not end a line may start one, and the other way round: a line can always be broken
before one of two that follow each other. -/
theorem never_both (k : Kind) : ¬(isHeadProhibited k ∧ isTailProhibited k) := by
  cases k <;> decide

/-- The space is at most half an em (二分). -/
theorem aki_le_half (before after : Kind) : aki before after ≤ 4 := by
  cases before <;> cases after <;> decide

/-- A bracket is set solid with what it holds, and a line never opens up there. -/
theorem brackets_hold (k : Kind) :
    aki opening k = 0 ∧ aki k closing = 0 ∧ canExpand opening k = false
      ∧ canExpand k closing = false := by
  cases k <;> decide

/-- Marks that close one after another have no space between them: 」。 -/
theorem marks_are_solid (a b : Kind) (ha : closes a) (hb : closes b) : aki a b = 0 := by
  cases a <;> cases b <;> first | rfl | contradiction

/-- After 、 and 。 there is half an em, but for what closes and ・. -/
theorem half_after_marks (a b : Kind) (ha : closes a) (hb : ¬closes b) (hd : b ≠ middleDot) :
    aki a b = 4 := by
  cases a <;> cases b <;> first | rfl | contradiction | (exact absurd rfl hb) | (exact absurd rfl hd)

end Jlreq
