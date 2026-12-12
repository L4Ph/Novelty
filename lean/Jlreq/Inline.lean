/-
Formal spec of the inline content model and the ruby markup syntax
`｜親文字《ルビ》` used by 小説家になろう / カクヨム / 青空文庫.

This is the input side of the vertical-text layout spec: it says what an
episode body is, before any measurement or painting happens.

Scope: only the explicit `｜` form is a ruby marker. A bare `《...》` is
literal text because it is ambiguous with book titles.

The key property is `parse_render`: parsing then rendering reproduces the
input character for character. That rules out the failure mode where a
malformed ruby element silently drops its base text.
-/
namespace Jlreq

/-- One inline unit of an episode body. -/
inductive Inline where
  /-- Literal characters. -/
  | text (chars : List Char)
  /-- `｜base《ruby》`. Both parts are non-empty by construction. -/
  | ruby (base ruby : List Char)
  deriving Repr, DecidableEq

/-- Surface syntax of a single inline unit. -/
def Inline.render : Inline → List Char
  | .text cs => cs
  | .ruby base rt => '｜' :: (base ++ '《' :: (rt ++ '》' :: []))

/-- Surface syntax of a body. -/
def renderList : List Inline → List Char
  | [] => []
  | i :: is => i.render ++ renderList is

theorem renderList_append (a b : List Inline) :
    renderList (a ++ b) = renderList a ++ renderList b := by
  induction a with
  | nil => simp [renderList]
  | cons x xs ih => simp [renderList, ih, List.append_assoc]

/-- Split at the first `stop`. Returns `none` if `stop` is absent. -/
def takeUntil (stop : Char) : List Char → Option (List Char × List Char)
  | [] => none
  | c :: cs =>
    if c = stop then some ([], cs)
    else
      match takeUntil stop cs with
      | none => none
      | some (a, rest) => some (c :: a, rest)

theorem takeUntil_spec {stop : Char} {cs a rest : List Char}
    (h : takeUntil stop cs = some (a, rest)) : cs = a ++ stop :: rest := by
  induction cs generalizing a rest with
  | nil => simp [takeUntil] at h
  | cons c cs ih =>
    simp only [takeUntil] at h
    split at h
    · rename_i hc
      simp at h
      obtain ⟨rfl, rfl⟩ := h
      simp [hc]
    · rename_i hc
      split at h
      · simp at h
      · rename_i a' rest' hta
        simp at h
        obtain ⟨rfl, rfl⟩ := h
        rw [ih hta]
        simp

/-- Try to read `base《ruby》` from the characters following a `｜`. -/
def tryRuby (cs : List Char) : Option (List Char × List Char × List Char) :=
  match takeUntil '《' cs with
  | none => none
  | some (base, after) =>
    if base.isEmpty then none
    else
      match takeUntil '》' after with
      | none => none
      | some (rt, rest) => if rt.isEmpty then none else some (base, rt, rest)

theorem tryRuby_spec {cs b r rest : List Char}
    (h : tryRuby cs = some (b, r, rest)) :
    cs = b ++ '《' :: (r ++ '》' :: rest) := by
  unfold tryRuby at h
  split at h
  · simp at h
  · rename_i base after hta
    split at h
    · simp at h
    · split at h
      · simp at h
      · rename_i rt rest' htb
        split at h
        · simp at h
        · simp at h
          obtain ⟨rfl, rfl, rfl⟩ := h
          have h1 := takeUntil_spec hta
          have h2 := takeUntil_spec htb
          rw [h1, h2]

/-- Parse a body. `pend` holds the current literal run, reversed.
`fuel` bounds the scan; it exists so the definition is structurally recursive. -/
def parseFuel : Nat → List Char → List Char → List Inline → List Inline
  | 0, cs, pend, acc => acc ++ [.text (pend.reverse ++ cs)]
  | _ + 1, [], pend, acc => acc ++ [.text pend.reverse]
  | n + 1, c :: cs', pend, acc =>
    if c = '｜' then
      match tryRuby cs' with
      | some (base, rt, rest) =>
        parseFuel n rest [] (acc ++ [.text pend.reverse, .ruby base rt])
      | none => parseFuel n cs' (c :: pend) acc
    else parseFuel n cs' (c :: pend) acc

/-- Drop the empty literal runs that flushing an empty buffer produces. -/
def dropEmpty : List Inline → List Inline
  | [] => []
  | i :: is =>
    match i with
    | .text [] => dropEmpty is
    | _ => i :: dropEmpty is

theorem renderList_dropEmpty (l : List Inline) :
    renderList (dropEmpty l) = renderList l := by
  induction l with
  | nil => simp [dropEmpty]
  | cons i is ih =>
    cases i with
    | text cs =>
      cases cs with
      | nil => simp [dropEmpty, renderList, Inline.render, ih]
      | cons c cs => simp [dropEmpty, renderList, Inline.render, ih]
    | ruby b r => simp [dropEmpty, renderList, Inline.render, ih]

/-- Split a body into literal runs and ruby units. -/
def parse (cs : List Char) : List Inline :=
  dropEmpty (parseFuel (cs.length + 1) cs [] [])

/-- `parseFuel` preserves every character, in order, as long as the fuel
covers the remaining input. -/
theorem parseFuel_render : ∀ (n : Nat) (cs pend acc) (_ : cs.length ≤ n),
    renderList (parseFuel n cs pend acc) = renderList acc ++ pend.reverse ++ cs
  | 0, cs, pend, acc, h => by
    have hnil : cs = [] := List.eq_nil_of_length_eq_zero (Nat.le_zero.mp h)
    subst hnil
    simp [parseFuel, renderList, Inline.render, renderList_append]
  | n + 1, cs, pend, acc, h => by
    cases cs with
    | nil => simp [parseFuel, renderList, Inline.render, renderList_append]
    | cons c cs' =>
      by_cases hc : c = '｜'
      · subst hc
        cases hr : tryRuby cs' with
        | none =>
          have hle : cs'.length ≤ n := by simp at h ⊢; omega
          simp only [parseFuel, hr, ↓reduceIte]
          rw [parseFuel_render n cs' ('｜' :: pend) acc hle]
          simp [List.reverse_cons, List.append_assoc]
        | some p =>
          obtain ⟨base, rt, rest⟩ := p
          have hs := tryRuby_spec hr
          have hle : rest.length ≤ n := by
            rw [hs] at h
            simp at h
            omega
          simp only [parseFuel, hr, ↓reduceIte]
          have ih := parseFuel_render n rest [] (acc ++ [.text pend.reverse, .ruby base rt]) hle
          rw [ih]
          rw [hs]
          simp [renderList_append, renderList, Inline.render, List.append_assoc]
      · have hle : cs'.length ≤ n := by simp at h ⊢; omega
        simp only [parseFuel, hc, ↓reduceIte]
        rw [parseFuel_render n cs' (c :: pend) acc hle]
        simp [List.reverse_cons, List.append_assoc]

/-- The spec's main character-preservation property. -/
theorem parse_render (cs : List Char) : renderList (parse cs) = cs := by
  have h := parseFuel_render (cs.length + 1) cs [] [] (Nat.le_succ _)
  have := renderList_dropEmpty (parseFuel (cs.length + 1) cs [] [])
  simp only [parse]
  rw [this]
  simpa [renderList] using h

end Jlreq
