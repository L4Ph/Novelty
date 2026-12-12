/-
Spec of the HTML ruby extractor used by the なろう / カクヨム parsers.

The current parsers are hand-written scanners. Their failure mode is always
the same: when a tag is missing, malformed, or a `<ruby>` has no `<rb>`, the
whole element (including its base text) is silently dropped.

This module fixes the contract instead:

* `Seg` is the token stream a body parser must produce.
* `extractRuby` is the reference implementation.
* `extractRuby_plain` says the visible text is exactly the text outside
  `<rt>` (the base) — never dropped, never duplicated.
* `extractRuby_reading` says the readings are exactly the text inside `<rt>`.

The presenter-only `<rp>` fallback is handled in tokenization; `Seg` has no
`rp` constructor on purpose.
-/
import Jlreq.Inline

open Jlreq

namespace App

/-- Token stream of one `<ruby>` element's inner content. -/
inductive Seg where
  /-- Literal text. -/
  | text (cs : List Char)
  /-- `<rb>` -/
  | rbOpen
  /-- `</rb>` -/
  | rbClose
  /-- `<rt>` -/
  | rtOpen
  /-- `</rt>` -/
  | rtClose
  deriving Repr, DecidableEq

/-- All literal text in a token stream. -/
def segsText : List Seg → List Char
  | [] => []
  | .text cs :: rest => cs ++ segsText rest
  | _ :: rest => segsText rest

/-- Split before the first `<rt>`. `none` when there is no `<rt>`. -/
def splitAtRtOpen : List Seg → Option (List Seg × List Seg)
  | [] => none
  | .rtOpen :: rest => some ([], rest)
  | s :: rest =>
    match splitAtRtOpen rest with
    | none => none
    | some (a, b) => some (s :: a, b)

/-- Split before the first `</rt>`. Returns the rest when it is absent. -/
def splitAtRtClose : List Seg → List Seg × List Seg
  | [] => ([], [])
  | .rtClose :: rest => ([], rest)
  | s :: rest =>
    let (a, b) := splitAtRtClose rest
    (s :: a, b)

/-- A single literal run, omitted when empty. -/
def plainOrEmpty (cs : List Char) : List Inline :=
  if cs.isEmpty then [] else [Inline.text cs]

/-- The reference implementation of the ruby extractor.

An unterminated `<rt>` takes everything to the end as its reading (the old
parser dropped the element). A missing `<rb>` does not matter: the base is
whatever text precedes `<rt>`, same as the `｜` markup. -/
def extractRuby (segs : List Seg) : List Inline :=
  match splitAtRtOpen segs with
  | none => plainOrEmpty (segsText segs)
  | some (before, after) =>
    let (inner, tail) := splitAtRtClose after
    [Inline.ruby (segsText before) (segsText inner)] ++ plainOrEmpty (segsText tail)

/-- Text outside `<rt>`: what must stay visible. -/
def baseText (segs : List Seg) : List Char :=
  match splitAtRtOpen segs with
  | none => segsText segs
  | some (before, after) => segsText before ++ segsText (splitAtRtClose after).2

/-- Text inside `<rt>`: the readings. -/
def rtText (segs : List Seg) : List Char :=
  match splitAtRtOpen segs with
  | none => []
  | some (_, after) => segsText (splitAtRtClose after).1

/-- Visible text: literal runs and ruby bases. -/
def plainText : List Inline → List Char
  | [] => []
  | Inline.text cs :: rest => cs ++ plainText rest
  | Inline.ruby b _ :: rest => b ++ plainText rest

/-- Readings: ruby annotations only. -/
def readingText : List Inline → List Char
  | [] => []
  | Inline.text _ :: rest => readingText rest
  | Inline.ruby _ r :: rest => r ++ readingText rest

theorem plainText_append (a b : List Inline) :
    plainText (a ++ b) = plainText a ++ plainText b := by
  induction a with
  | nil => simp [plainText]
  | cons x xs ih =>
    cases x <;> simp [plainText, ih, List.append_assoc]

theorem readingText_append (a b : List Inline) :
    readingText (a ++ b) = readingText a ++ readingText b := by
  induction a with
  | nil => simp [readingText]
  | cons x xs ih =>
    cases x <;> simp [readingText, ih, List.append_assoc]

theorem plainText_plainOrEmpty (cs : List Char) :
    plainText (plainOrEmpty cs) = cs := by
  unfold plainOrEmpty
  by_cases h : cs.isEmpty
  · simp [List.isEmpty_iff.mp h, plainText]
  · simp [h, plainText]

theorem readingText_plainOrEmpty (cs : List Char) :
    readingText (plainOrEmpty cs) = [] := by
  unfold plainOrEmpty
  by_cases h : cs.isEmpty
  · simp [h, readingText]
  · simp [h, readingText]

theorem segsText_splitAtRtOpen {segs before after : List Seg}
    (h : splitAtRtOpen segs = some (before, after)) :
    segsText segs = segsText before ++ segsText after := by
  induction segs generalizing before after with
  | nil => simp [splitAtRtOpen] at h
  | cons s rest ih =>
    cases s with
    | text cs =>
      simp only [splitAtRtOpen] at h
      split at h
      · simp at h
      · rename_i a b hr
        simp at h
        obtain ⟨rfl, rfl⟩ := h
        simp [segsText, ih hr, List.append_assoc]
    | rbOpen =>
      simp only [splitAtRtOpen] at h
      split at h
      · simp at h
      · rename_i a b hr
        simp at h
        obtain ⟨rfl, rfl⟩ := h
        simp [segsText, ih hr]
    | rbClose =>
      simp only [splitAtRtOpen] at h
      split at h
      · simp at h
      · rename_i a b hr
        simp at h
        obtain ⟨rfl, rfl⟩ := h
        simp [segsText, ih hr]
    | rtOpen =>
      simp [splitAtRtOpen] at h
      obtain ⟨rfl, rfl⟩ := h
      simp [segsText]
    | rtClose =>
      simp only [splitAtRtOpen] at h
      split at h
      · simp at h
      · rename_i a b hr
        simp at h
        obtain ⟨rfl, rfl⟩ := h
        simp [segsText, ih hr]

theorem segsText_splitAtRtClose (segs : List Seg) :
    segsText segs
      = segsText (splitAtRtClose segs).1 ++ segsText (splitAtRtClose segs).2 := by
  induction segs with
  | nil => simp [splitAtRtClose, segsText]
  | cons s rest ih =>
    cases s with
    | text cs => simp [splitAtRtClose, segsText, ih, List.append_assoc]
    | rbOpen => simp [splitAtRtClose, segsText, ih]
    | rbClose => simp [splitAtRtClose, segsText, ih]
    | rtOpen => simp [splitAtRtClose, segsText, ih]
    | rtClose => simp [splitAtRtClose, segsText]

/-- Nothing typed in the body is lost: the visible text is exactly the text
outside `<rt>`. -/
theorem extractRuby_plain (segs : List Seg) :
    plainText (extractRuby segs) = baseText segs := by
  unfold extractRuby baseText
  cases hsplit : splitAtRtOpen segs with
  | none => simp [plainText_plainOrEmpty]
  | some p =>
    obtain ⟨before, after⟩ := p
    cases hrest : splitAtRtClose after with
    | mk inner tail =>
      simp [hrest, plainText_plainOrEmpty, plainText]

/-- Nothing read is lost: the readings are exactly the text inside `<rt>`. -/
theorem extractRuby_reading (segs : List Seg) :
    readingText (extractRuby segs) = rtText segs := by
  unfold extractRuby rtText
  cases hsplit : splitAtRtOpen segs with
  | none => simp [readingText_plainOrEmpty]
  | some p =>
    obtain ⟨before, after⟩ := p
    cases hrest : splitAtRtClose after with
    | mk inner tail =>
      simp [hrest, readingText_plainOrEmpty, readingText]

end App
