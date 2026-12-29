module
prelude
public import Trusted.MirSemantics
public import Jlreq.Class

/-
What `request.json` has Anneal prove of `ext/novelty-reader/src/tategaki/class.rs`, as rustc compiles
it: that each rule answers as `Jlreq.Class` has it, for every kind and every pair.
-/

@[expose] public section

namespace Spec

open Trusted.MirAst Trusted.MirSemantics Jlreq

/-- A kind as a value of `Cls`, whose variants stand in the same order. -/
def arg (cls : EnumTy) (k : Kind) : Val := .enumVal cls k.ctorIdx

/-- The function at `f` answers with `out`, and nothing else can come of it. -/
def answers (p : Program) (f : Nat) (args : List Val) (out : Val) : Prop :=
  let call : Query := { args }
  let result : TerminalOut := .returned ⟨out, ⟨[]⟩⟩
  SatisfiesPost (entryProgForBody p f) call (fun outcome => outcome = result)
    ∧ ¬ Diverges (entryProgForBody p f) call
    ∧ Behavior (entryProgForBody p f) call result

/-- The functions of `class.rs`, in the order `request.json` names them, are those of the spec. -/
def asSpecified (p : Program) : Prop :=
  ∃ cls : EnumTy,
    (∀ a, answers p 0 [arg cls a] (.bool (isHeadProhibited a)))
    ∧ (∀ a, answers p 1 [arg cls a] (.bool (isTailProhibited a)))
    ∧ (∀ a b, answers p 2 [arg cls a, arg cls b] (.bool (mayPart a b)))
    ∧ (∀ a b, answers p 3 [arg cls a, arg cls b] (.bool (mayPartAtNeed a b)))
    ∧ (∀ a b, answers p 4 [arg cls a, arg cls b]
        (.scalar ⟨.i8, false, BitVec.ofNat 128 (aki a b)⟩))
    ∧ (∀ a b, answers p 5 [arg cls a, arg cls b] (.bool (canExpand a b)))

noncomputable def specs : Specs := ⟨fun _ _ => True, asSpecified⟩

end Spec

end
