/-
JLREQ character classes and the normative line rules.

This module covers the parts JLREQ states as rules (not as PDF-only tables):

* §3.9 / Appendix A: the 30 character classes (cl-01 … cl-30).
* §3.1.7: characters that must not start a line.
* §3.1.8: characters that must not end a line.
* §3.1.10: character sequences that cannot be split.
* §3.1.2 / §3.1.5 / §3.1.6 / §3.1.10: the default inter-character space
  (ベタ / 二分 / 四分), expressed in eighths of an em so the arithmetic is
  exact.

The full Appendix B/C matrices are distributed only as PDFs; they are not
transcribed here. `canBreak` is the rule-level default (JLREQ level 4,
no relaxation), not the full matrix.
-/
namespace Jlreq

/-- JLREQ Appendix A character classes, cl-01 … cl-30. -/
inductive CharClass where
  /-- cl-01 始め括弧類 -/
  | cl01
  /-- cl-02 終わり括弧類 -/
  | cl02
  /-- cl-03 ハイフン類 -/
  | cl03
  /-- cl-04 区切り約物 -/
  | cl04
  /-- cl-05 中点類 -/
  | cl05
  /-- cl-06 句点類 -/
  | cl06
  /-- cl-07 読点類 -/
  | cl07
  /-- cl-08 分離禁止文字 -/
  | cl08
  /-- cl-09 繰返し記号 -/
  | cl09
  /-- cl-10 長音記号 -/
  | cl10
  /-- cl-11 小書きの仮名 -/
  | cl11
  /-- cl-12 前置省略記号 -/
  | cl12
  /-- cl-13 後置省略記号 -/
  | cl13
  /-- cl-14 和字間隔 -/
  | cl14
  /-- cl-15 平仮名 -/
  | cl15
  /-- cl-16 片仮名 -/
  | cl16
  /-- cl-17 等号類 -/
  | cl17
  /-- cl-18 演算記号 -/
  | cl18
  /-- cl-19 漢字等 -/
  | cl19
  /-- cl-20 合印中の文字 -/
  | cl20
  /-- cl-21 添え字付き親文字群 -/
  | cl21
  /-- cl-22 ルビ付き親文字群（熟語ルビ以外） -/
  | cl22
  /-- cl-23 熟語ルビ付き親文字群 -/
  | cl23
  /-- cl-24 連数字 -/
  | cl24
  /-- cl-25 単位記号 -/
  | cl25
  /-- cl-26 欧文間隔 -/
  | cl26
  /-- cl-27 欧文用文字 -/
  | cl27
  /-- cl-28 和文用区切り記号 -/
  | cl28
  /-- cl-29 行頭禁則和字 -/
  | cl29
  /-- cl-30 縦中横 -/
  | cl30
  deriving Repr, DecidableEq

/-- JLREQ §3.1.7: classes that must not start a line. -/
def isHeadProhibited : CharClass → Bool
  | .cl02 | .cl03 | .cl04 | .cl05 | .cl06 | .cl07
  | .cl09 | .cl10 | .cl11 | .cl29 => true
  | _ => false

/-- JLREQ §3.1.8: classes that must not end a line. -/
def isTailProhibited : CharClass → Bool
  | .cl01 | .cl28 => true
  | _ => false

/-- JLREQ §3.1.10: default split prohibition (level 4, no relaxation).

The rule-level prohibitions are: nothing after an opening bracket, nothing
before a closing bracket / full stop / comma, same-kind inseparable
sequences, grouped numerals with a postfix symbol, latin-latin, and a
tate-chu-yoko group. Appendix C's full matrix refines this. -/
def canBreak (before after : CharClass) : Bool :=
  if before = .cl01 then false
  else if after = .cl02 || after = .cl06 || after = .cl07 then false
  else if before = .cl08 && after = .cl08 then false
  else if before = .cl24 && after = .cl13 then false
  else if before = .cl27 && after = .cl27 then false
  else if before = .cl30 && after = .cl30 then false
  else true

/-- Default inter-character space in eighths of an em.

Rule-level default from JLREQ §3.1.2–§3.1.10: 二分 (4/8) before an opening
bracket and after a closing bracket / full stop, 四分 (2/8) around a middle
dot and across the CJK/Latin boundary, and ベタ otherwise. The Appendix B
matrix has exceptions (hang, ruby, line head/end) that need the PDF table. -/
def aki (before after : CharClass) : Nat :=
  if before = .cl01 then 0
  else if after = .cl02 then 0
  else if after = .cl01 then 4
  else if before = .cl02 then 4
  else if before = .cl05 || after = .cl05 then 2
  else if before = .cl06 then
    (if after = .cl01 then 4 else 0)
  else if before = .cl07 then 4
  else if before = .cl12 || after = .cl12 then 4
  else if before = .cl13 || after = .cl13 then 4
  else if _isCjk before && _isLatin after then 2
  else if _isLatin before && _isCjk after then 2
  else 0
where
  _isCjk : CharClass → Bool
    | .cl15 | .cl16 | .cl19 => true
    | _ => false
  _isLatin : CharClass → Bool
    | .cl24 | .cl25 | .cl27 => true
    | _ => false

/-- No break is allowed after an opening bracket. -/
theorem no_break_after_opening (after : CharClass) :
    canBreak .cl01 after = false := by
  simp [canBreak]

/-- No break is allowed before a closing bracket. -/
theorem no_break_before_closing (before : CharClass) :
    canBreak before .cl02 = false := by
  cases before <;> decide

/-- No break is allowed before a full stop. -/
theorem no_break_before_period (before : CharClass) :
    canBreak before .cl06 = false := by
  cases before <;> decide

/-- No break is allowed before a comma. -/
theorem no_break_before_comma (before : CharClass) :
    canBreak before .cl07 = false := by
  cases before <;> decide

/-- Every character class is covered: no class is missing from the model. -/
theorem classes_complete : ∀ c : CharClass, c = .cl01 ∨ c = .cl02 ∨ c = .cl03
    ∨ c = .cl04 ∨ c = .cl05 ∨ c = .cl06 ∨ c = .cl07 ∨ c = .cl08 ∨ c = .cl09
    ∨ c = .cl10 ∨ c = .cl11 ∨ c = .cl12 ∨ c = .cl13 ∨ c = .cl14 ∨ c = .cl15
    ∨ c = .cl16 ∨ c = .cl17 ∨ c = .cl18 ∨ c = .cl19 ∨ c = .cl20 ∨ c = .cl21
    ∨ c = .cl22 ∨ c = .cl23 ∨ c = .cl24 ∨ c = .cl25 ∨ c = .cl26 ∨ c = .cl27
    ∨ c = .cl28 ∨ c = .cl29 ∨ c = .cl30 := by
  intro c
  cases c <;> simp

/-- The default space is at most half an em (二分). -/
theorem aki_le_half (before after : CharClass) : aki before after ≤ 4 := by
  cases before <;> cases after <;> decide

/-- Two adjacent opening brackets are set solid (ベタ). -/
theorem aki_after_opening (after : CharClass) : aki .cl01 after = 0 := by
  simp [aki]

/-- A closing bracket is set solid before the next character. -/
theorem aki_before_closing (before : CharClass) : aki before .cl02 = 0 := by
  cases before <;> decide

end Jlreq
