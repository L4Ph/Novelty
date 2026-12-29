module
prelude

public import Expected
import Anneal.MirWp

namespace Proof

open Trusted.MirAst Trusted.MirSemantics Anneal.MirWp Jlreq

/-- `Cls`, as it was taken in. -/
def cls : EnumTy :=
  match Captured.ty_0 with
  | .enum ety => ety
  | _ => ⟨0, .i8, false, .zeroSized, []⟩

/-- How the function at `f` ends, told by running it. -/
def Runs (f : Nat) (args : List Val) (out : Val) : Prop :=
  execProg (entryProgForBody Captured.program f) 200 { args }
    (fun outcome => outcome = .returned ⟨out, ⟨[]⟩⟩)

theorem sound {f : Nat} {args : List Val} {out : Val} (h : Runs f args out) :
    WellFormed (entryProgForBody Captured.program f) { args }
      ∧ Spec.answers Captured.program f args out := by
  have ⟨post, terminates, _, returned, result⟩ :=
    wellFormed_and_spec_of_wp (entryProgForBody Captured.program f) { args } 200 _
      (wpProg_of_execProg h)
  exact ⟨post.1, post, terminates, result ▸ returned⟩

theorem head (a : Kind) :
    Runs 0 [Spec.arg cls a] (.bool (isHeadProhibited a)) := by
  cases a <;> exact rfl

theorem tail (a : Kind) :
    Runs 1 [Spec.arg cls a] (.bool (isTailProhibited a)) := by
  cases a <;> exact rfl

set_option maxHeartbeats 0 in
theorem part (a b : Kind) :
    Runs 2 [Spec.arg cls a, Spec.arg cls b] (.bool (mayPart a b)) := by
  cases a <;> as_aux_lemma => cases b <;> exact Eq.refl _

set_option maxHeartbeats 0 in
theorem need (a b : Kind) :
    Runs 3 [Spec.arg cls a, Spec.arg cls b] (.bool (mayPartAtNeed a b)) := by
  cases a <;> as_aux_lemma => cases b <;> exact Eq.refl _

set_option maxHeartbeats 0 in
theorem space (a b : Kind) :
    Runs 4 [Spec.arg cls a, Spec.arg cls b]
      (.scalar ⟨.i8, false, BitVec.ofNat 128 (aki a b)⟩) := by
  cases a <;> as_aux_lemma => cases b <;> exact Eq.refl _

set_option maxHeartbeats 0 in
theorem expand (a b : Kind) :
    Runs 5 [Spec.arg cls a, Spec.arg cls b] (.bool (canExpand a b)) := by
  cases a <;> as_aux_lemma => cases b <;> exact Eq.refl _

theorem held (a b : Kind) :
    Runs 6 [Spec.arg cls a, Spec.arg cls b] (.bool (isHeldTogether a b)) := by
  cases a <;> as_aux_lemma => cases b <;> exact Eq.refl _

theorem closing (a : Kind) :
    Runs 7 [Spec.arg cls a] (.bool (closes a)) := by
  cases a <;> exact Eq.refl _

theorem japanese (a : Kind) :
    Runs 8 [Spec.arg cls a] (.bool (isJapanese a)) := by
  cases a <;> exact Eq.refl _

/-- There is no value of `Cls` but the kinds. -/
theorem of_value {v : Val} (h : checkVal v (.enum cls) = true) : ∃ a, v = Spec.arg cls a := by
  have ⟨_, ⟨n, small⟩, same⟩ := checkVal_enum_iff.mp h
  subst same
  match n, small with
  | 0, _ => exact ⟨.opening, rfl⟩
  | 1, _ => exact ⟨.closing, rfl⟩
  | 2, _ => exact ⟨.comma, rfl⟩
  | 3, _ => exact ⟨.period, rfl⟩
  | 4, _ => exact ⟨.middleDot, rfl⟩
  | 5, _ => exact ⟨.sutegana, rfl⟩
  | 6, _ => exact ⟨.kana, rfl⟩
  | 7, _ => exact ⟨.kanji, rfl⟩
  | 8, _ => exact ⟨.latin, rfl⟩
  | 9, _ => exact ⟨.digit, rfl⟩
  | 10, _ => exact ⟨.space, rfl⟩
  | 11, _ => exact ⟨.dividing, rfl⟩
  | 12, _ => exact ⟨.prolonged, rfl⟩
  | 13, _ => exact ⟨.repeated, rfl⟩
  | 14, _ => exact ⟨.inseparable, rfl⟩
  | 15, _ => exact ⟨.others, rfl⟩
  | n + 16, small => exact absurd small (Nat.not_lt.mpr (Nat.le_add_left 16 n))

/-- Nothing goes wrong in a function of one kind, or of two, that ends whatever they are. -/
theorem one {f : Nat} {args : List Val} {out : Kind → Val}
    (runs : ∀ a, Runs f [Spec.arg cls a] (out a))
    (h : checkArgsMatch args [.enum cls] = true) :
    WellFormed (entryProgForBody Captured.program f) { args } := by
  have ⟨_, _, same, first, rest⟩ := checkArgsMatch_cons_iff.mp h
  have ⟨a, isA⟩ := of_value first
  have none := checkArgsMatch_nil_iff.mp rest
  subst none; subst isA; subst same
  exact (sound (runs a)).1

theorem two {f : Nat} {args : List Val} {out : Kind → Kind → Val}
    (runs : ∀ a b, Runs f [Spec.arg cls a, Spec.arg cls b] (out a b))
    (h : checkArgsMatch args [.enum cls, .enum cls] = true) :
    WellFormed (entryProgForBody Captured.program f) { args } := by
  have ⟨_, _, same, first, more⟩ := checkArgsMatch_cons_iff.mp h
  have ⟨_, _, same', second, rest⟩ := checkArgsMatch_cons_iff.mp more
  have ⟨a, isA⟩ := of_value first
  have ⟨b, isB⟩ := of_value second
  have none := checkArgsMatch_nil_iff.mp rest
  subst none; subst isA; subst isB; subst same'; subst same
  exact (sound (runs a b)).1

theorem specified : Spec.asSpecified Captured.program :=
  ⟨cls, fun a => (sound (head a)).2, fun a => (sound (tail a)).2,
    fun a b => (sound (part a b)).2, fun a b => (sound (need a b)).2,
    fun a b => (sound (space a b)).2, fun a b => (sound (expand a b)).2⟩

public theorem verify : Expected.claim := by
  refine ⟨rfl, rfl, rfl, rfl, rfl, rfl, ?_, specified⟩
  intro id body found
  match id with
  | 0 => cases found; exact ⟨rfl, rfl, fun _ valid _ => one head valid⟩
  | 1 => cases found; exact ⟨rfl, rfl, fun _ valid _ => one tail valid⟩
  | 2 => cases found; exact ⟨rfl, rfl, fun _ valid _ => two part valid⟩
  | 3 => cases found; exact ⟨rfl, rfl, fun _ valid _ => two need valid⟩
  | 4 => cases found; exact ⟨rfl, rfl, fun _ valid _ => two space valid⟩
  | 5 => cases found; exact ⟨rfl, rfl, fun _ valid _ => two expand valid⟩
  | 6 => cases found; exact ⟨rfl, rfl, fun _ valid _ => two held valid⟩
  | 7 => cases found; exact ⟨rfl, rfl, fun _ valid _ => one closing valid⟩
  | 8 => cases found; exact ⟨rfl, rfl, fun _ valid _ => one japanese valid⟩
  | _ + 9 => cases found

end Proof
