/-
Spec of what stays on screen when one page gives way to another.

A view keeps its name (`src/store/nav.ts`) across two pages, and the platform moves
it from one to the other while the rest fades. That goes wrong without anyone
noticing in review: two views with one name on a page, a second view that
happens to match, a page slipped in between that breaks the way back.

* `step` is the app's navigation: `openWork` and `resumeWork` in
  `src/store/nav.ts`, and the pages that render the names. It takes for granted
  that a list shows a work once: the database's keys and `uniqueWorks` in
  `src/data/catalog.ts` see to that. Of the rankings side by side, only the one
  the user looks at names its titles (`named` in `src/components/NovelTile.tsx`).
* `names_unique`: no page ever shows a name twice.
* `opened_thing_moves`: opening a page moves exactly the thing pressed.
* `nothing_else_moves`: whatever happened since, no other view ever moves.
* `settle_same_page`, `settle_lands`: slipping the table of contents below the
  reader changes nothing on screen, and going back twice ends where it began.

`lake exe vectors` runs `step` on a few walks, and `App.test.tsx` takes the same
walks in the app.
-/
namespace App.Shared

abbrev Work := Nat

/-- The lists of works. The home page holds three of them at once. -/
inductive Place where
  | library
  | explore
  | history
  | author
  | downloads
  deriving DecidableEq, Repr

inductive Key where
  | title (place : Place) (work : Work)
  | episode (work : Work) (n : Nat)
  deriving DecidableEq, Repr

inductive Page where
  /-- The home page with all its tabs, an author's works, the downloads. -/
  | shelf (titles : List (Place × Work))
  /-- A work's page, opened from its title at `place`. -/
  | detail (work : Work) (place : Place)
  /-- An episode, opened from a work's title, or from its row (`none`). -/
  | reader (work : Work) (n : Nat) (place : Option Place)
  /-- Settings and the like. -/
  | plain
  deriving DecidableEq, Repr

inductive Act where
  /-- Press a work on a shelf. -/
  | openWork (place : Place) (work : Work)
  /-- Press a row of the history. -/
  | resume (place : Place) (work : Work) (n : Nat)
  /-- The reader has come in: the work's page goes below it. -/
  | settle
  /-- The main button of a work's page. -/
  | readMain (n : Nat)
  /-- A row of the table of contents. -/
  | readRow (n : Nat)
  /-- Move to another episode inside the reader. -/
  | turn (n : Nat)
  /-- Open a page that shares nothing with this one. -/
  | leave (page : Page)
  /-- The home page changes, seen or not: a filter, a removed work, one read again. -/
  | refresh (titles : List (Place × Work))
  | back
  deriving Repr

/-- The names a page shows. `toc` is each work's table of contents. -/
def keys (toc : Work → List Nat) : Page → List Key
  | .shelf ts => ts.map fun t => .title t.1 t.2
  | .detail w p => .title p w :: (toc w).map (Key.episode w)
  | .reader w _ (some p) => [.title p w]
  | .reader w n none => [.episode w n]
  | .plain => []

/-- What a page grows out of, and goes back into. -/
def Page.name : Page → Option Key
  | .detail w p => some (.title p w)
  | .reader w _ (some p) => some (.title p w)
  | .reader w n none => some (.episode w n)
  | _ => none

/-- What moves between a page and the one below it. A page without a name takes
the system's own transition, whatever the two have in common. -/
def moving (toc : Work → List Nat) (below above : Page) : List Key :=
  match above.name with
  | none => []
  | some _ => (keys toc above).filter (· ∈ keys toc below)

def isShelf : Page → Bool
  | .shelf .. => true
  | _ => false

/-- The home page is the last one. -/
def refreshHome (ts : List (Place × Work)) : List Page → List Page
  | [] => []
  | [.shelf _] => [.shelf ts]
  | p :: rest => p :: refreshHome ts rest

/-- One step of the navigation, the top page first; `none` when the page does not offer it. -/
def step (toc : Work → List Nat) : List Page → Act → Option (List Page)
  | .shelf ts :: rest, .openWork p w =>
    if .title p w ∈ keys toc (.shelf ts) then some (.detail w p :: .shelf ts :: rest) else none
  | .shelf ts :: rest, .resume p w n =>
    if .title p w ∈ keys toc (.shelf ts) then some (.reader w n (some p) :: .shelf ts :: rest)
    else none
  | .reader w n (some p) :: .shelf ts :: rest, .settle =>
    some (.reader w n (some p) :: .detail w p :: .shelf ts :: rest)
  | .detail w p :: rest, .readMain n => some (.reader w n (some p) :: .detail w p :: rest)
  | .detail w p :: rest, .readRow n =>
    if n ∈ toc w then some (.reader w n none :: .detail w p :: rest) else none
  | .reader w _ p :: rest, .turn n =>
    if n ∈ toc w then some (.reader w n p :: rest) else none
  | s, .leave page =>
    if page.name = none ∧ (keys toc page).Nodup then some (page :: s) else none
  | s, .refresh ts => if ts.Nodup then some (refreshHome ts s) else none
  | _ :: q :: rest, .back => some (q :: rest)
  | _, _ => none

/-- Every stack the app can get to from its home page, where a restored backup starts it anew. -/
inductive Reach (toc : Work → List Nat) : List Page → Prop where
  | home (ts) : ts.Nodup → Reach toc [.shelf ts]
  | step (a) : Reach toc s → step toc s a = some s' → Reach toc s'

/-- What may lie below a page. -/
def Fits (toc : Work → List Nat) : Page → Page → Prop
  | .detail _ _, q => isShelf q
  | .reader w _ (some p), q => isShelf q ∨ q = .detail w p
  | .reader w n none, q => n ∈ toc w ∧ ∃ p, q = .detail w p
  | _, _ => True

inductive Good (toc : Work → List Nat) : List Page → Prop where
  | home (ts) : ts.Nodup → Good toc [.shelf ts]
  | push : (keys toc p).Nodup → Fits toc p q → Good toc (q :: s) → Good toc (p :: q :: s)

theorem keys_shelf_nodup (toc) {ts : List (Place × Work)} (h : ts.Nodup) :
    (keys toc (.shelf ts)).Nodup := by
  induction ts with
  | nil => simp [keys]
  | cons a t ih => simp_all [keys]

theorem Good.nodup {toc} (h : Good toc s) : ∀ p ∈ s, (keys toc p).Nodup := by
  induction h with
  | home ts hw => simpa using keys_shelf_nodup toc hw
  | push hp _ _ ih => simpa [hp] using ih

theorem refreshHome_shelf (ts q s) :
    ∃ q' s', refreshHome ts (q :: s) = q' :: s' ∧ isShelf q' = isShelf q ∧
      (isShelf q = false → q' = q) := by
  cases s with
  | cons a t => exact ⟨q, _, by cases q <;> rfl, rfl, fun _ => rfl⟩
  | nil =>
    cases q with
    | shelf _ => exact ⟨.shelf ts, [], rfl, rfl, by simp [isShelf]⟩
    | _ => exact ⟨_, [], rfl, rfl, fun _ => rfl⟩

theorem Fits.refresh {toc} (h : Fits toc p q) (hs : isShelf q' = isShelf q)
    (he : isShelf q = false → q' = q) : Fits toc p q' := by
  match p, h with
  | .detail _ _, h => simpa [Fits, hs] using h
  | .reader _ _ (some _), .inl h => exact .inl (hs.trans h)
  | .reader _ _ (some _), .inr h => exact .inr (by rw [he (by rw [h]; rfl), h])
  | .reader _ _ none, ⟨hn, p, h⟩ => exact ⟨hn, p, by rw [he (by rw [h]; rfl), h]⟩
  | .shelf _, _ => trivial
  | .plain, _ => trivial

theorem Good.refresh {toc} (h : Good toc s) {ts} (hw : ts.Nodup) :
    Good toc (refreshHome ts s) := by
  induction h with
  | home => exact .home ts hw
  | @push p q s hp hf _ ih =>
    obtain ⟨q', s', e, hs, he⟩ := refreshHome_shelf ts q s
    have : refreshHome ts (p :: q :: s) = p :: refreshHome ts (q :: s) := by
      cases p <;> rfl
    rw [this, e]
    exact .push hp (hf.refresh hs he) (e ▸ ih)

theorem Good.step {toc} (ht : ∀ w, (toc w).Nodup) (h : Good toc s)
    (e : step toc s a = some s') : Good toc s' := by
  have hd (w p) : (keys toc (.detail w p)).Nodup := by
    have : ((toc w).map (Key.episode w)).Nodup := by
      have := ht w
      revert this
      induction toc w with
      | nil => simp
      | cons a t ih => intro hn; simp_all
    simp [keys, this]
  have hr (w n p) : (keys toc (.reader w n p)).Nodup := by cases p <;> simp [keys]
  unfold App.Shared.step at e
  split at e
  · split at e <;> cases e; exact .push (hd ..) rfl h
  · split at e <;> cases e; exact .push (hr ..) (.inl rfl) h
  · cases e
    cases h with
    | push hp _ hg => exact .push hp (.inr rfl) (.push (hd ..) rfl hg)
  · cases e; exact .push (hr ..) (.inr rfl) h
  · split at e <;> cases e; exact .push (hr ..) ⟨‹_›, _, rfl⟩ h
  · rename_i p _ _
    split at e <;> cases e
    cases h with
    | push _ hf hg =>
      cases p with
      | some _ => exact .push (hr ..) hf hg
      | none => exact .push (hr ..) ⟨‹_›, hf.2⟩ hg
  · rename_i page
    split at e <;> cases e
    rename_i hc
    have hf (q) : Fits toc page q := by
      match page, hc.1 with
      | .shelf _, _ => trivial
      | .plain, _ => trivial
    cases h with
    | home ts hw => exact .push hc.2 (hf _) (.home ts hw)
    | push a b c => exact .push hc.2 (hf _) (.push a b c)
  · split at e <;> cases e; exact h.refresh ‹_›
  · cases e
    cases h with
    | push _ _ hg => exact hg
  · cases e

theorem Reach.good {toc} (ht : ∀ w, (toc w).Nodup) (h : Reach toc s) : Good toc s := by
  induction h with
  | home ts hw => exact .home ts hw
  | step _ _ e ih => exact ih.step ht e

/-- No page ever shows a name twice: what moves is never a matter of which one the platform picks. -/
theorem names_unique {toc} (ht : ∀ w, (toc w).Nodup) (h : Reach toc s) :
    ∀ p ∈ s, (keys toc p).Nodup :=
  (h.good ht).nodup

theorem Fits.moving {toc} (h : Fits toc p q) :
    moving toc q p = p.name.toList.filter (· ∈ keys toc q) := by
  match p, h with
  | .detail w p, h =>
    match q, h with
    | .shelf ts, _ =>
      have none_there : ((toc w).map (Key.episode w)).filter (· ∈ keys toc (.shelf ts)) = [] := by
        simp [List.filter_eq_nil_iff, keys]
      have : App.Shared.moving toc (.shelf ts) (.detail w p) =
        (Key.title p w :: (toc w).map (Key.episode w)).filter (· ∈ keys toc (.shelf ts)) := rfl
      rw [this, List.filter_cons, none_there]
      simp only [Page.name, Option.toList, List.filter_cons, List.filter_nil]
  | .reader _ _ (some _), _ => rfl
  | .reader _ _ none, _ => rfl
  | .shelf _, _ => rfl
  | .plain, _ => rfl

/-- Between any page and the one below it, in either direction, nothing moves
but what the page was opened from, and that only while the page below still
shows it. This holds whatever happened to the home page meanwhile. -/
theorem nothing_else_moves {toc} (ht : ∀ w, (toc w).Nodup) (h : Reach toc (p :: q :: s)) :
    moving toc q p = p.name.toList.filter (· ∈ keys toc q) := by
  cases h.good ht with
  | push _ hf _ => exact hf.moving

theorem refreshHome_length (ts) : ∀ s, (refreshHome ts s).length = s.length
  | [] => rfl
  | p :: q :: s => by
    have : refreshHome ts (p :: q :: s) = p :: refreshHome ts (q :: s) := by cases p <;> rfl
    rw [this, List.length_cons, refreshHome_length ts (q :: s)]; rfl
  | [p] => by cases p <;> rfl

/-- Opening a page moves exactly the thing that was pressed. -/
theorem opened_thing_moves {toc} (ht : ∀ w, (toc w).Nodup) (h : Reach toc (q :: s))
    (e : step toc (q :: s) a = some (p :: q :: s)) : moving toc q p = p.name.toList := by
  cases (h.good ht).step ht e with
  | push _ hf _ =>
    rw [hf.moving, List.filter_eq_self]
    have len {t : List Page} (h : some t = some (p :: q :: s)) : t.length = s.length + 2 := by
      cases h; rfl
    unfold step at e
    split at e
    · split at e <;> cases e; simpa [Page.name] using ‹_›
    · split at e <;> cases e; simpa [Page.name] using ‹_›
    · cases e; simp [Page.name, keys]
    · cases e; simp [Page.name, keys]
    · split at e <;> cases e; simpa [Page.name, keys] using ‹_›
    · split at e
      · have := len e; simp_all
      · cases e
    · split at e <;> cases e; simp_all
    · split at e
      · have := len e; simp [refreshHome_length] at this
      · cases e
    · rename_i hq
      have := len e; have := congrArg List.length hq; simp_all
    · cases e

/-- Slipping the work's page below the reader leaves the page on screen as it is. -/
theorem settle_same_page {toc} (e : step toc s .settle = some s') : s'.head? = s.head? := by
  unfold step at e
  split at e <;> try contradiction
  cases e; rfl

/-- After it, going back lands on the work's page, and from there where the reader would have. -/
theorem settle_lands (toc w n p ts) :
    moving toc (.detail w p) (.reader w n (some p)) = [.title p w] ∧
    moving toc (.shelf ts) (.detail w p) = moving toc (.shelf ts) (.reader w n (some p)) := by
  refine ⟨by simp [moving, Page.name, keys], ?_⟩
  rw [Fits.moving (p := .detail w p) (q := .shelf ts) rfl]
  rfl

end App.Shared
