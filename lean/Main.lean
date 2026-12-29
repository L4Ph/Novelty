import Lean
import Jlreq
import App

open Lean Jlreq

deriving instance Repr for Kind

/-- As the tests of `ext/novelty-reader` read it. -/
def Inline.toJson : Inline → Json
  | .text cs => Json.mkObj [("type", Json.str "text"), ("text", Json.str (String.ofList cs))]
  | .ruby b r => Json.mkObj
      [("type", Json.str "ruby"), ("base", Json.str (String.ofList b)),
       ("ruby", Json.str (String.ofList r))]

def inlineCase (input : String) : Json :=
  let elements := (Jlreq.parse input.toList).map Inline.toJson
  Json.mkObj [("input", Json.str input), ("elements", Json.arr elements.toArray)]

/-- Inputs that pin down the `｜...《...》` rules, including the malformed
cases that used to drop text. -/
def inlineCases : List String :=
  [ "ただの文",
    "吾輩は｜猫《ねこ》である。",
    "｜猫《ねこ》",
    "｜魔術帝《まじゅつてい》直属",
    "a｜b《c》d｜e《f》g",
    "a｜b",
    "｜《x》",
    "｜x《》",
    "｜x《y",
    "『銀河鉄道の夜』と《注記》",
    "｜a《b》｜c《d》" ]

/-- Every kind of character by its name in `class.rs`, and every pair of them. -/
def classTable : Json :=
  let name (k : Kind) : String := ((repr k).pretty.splitOn ".").getLast!.capitalize
  let kind (k : Kind) := Json.mkObj
    [("kind", name k), ("head", isHeadProhibited k), ("tail", isTailProhibited k),
     ("chars", k.chars)]
  let pair (a b : Kind) := Json.mkObj
    [("before", name a), ("after", name b), ("aki", aki a b), ("expand", canExpand a b),
     ("part", mayPart a b), ("need", mayPartAtNeed a b)]
  Json.mkObj
    [("kinds", Json.arr (Kind.all.map kind).toArray),
     ("pairs", Json.arr (Kind.all.flatMap fun a => Kind.all.map (pair a)).toArray)]

open App.Shared in
section

/-- Work 1 has three episodes and work 2 has two, as in `App.test.tsx`. -/
def toc : Work → List Nat
  | 1 => [1, 2, 3]
  | _ => [1, 2]

def placeName : Place → String
  | .library => "library"
  | .explore => "explore"
  | .history => "history"
  | .author => "author"
  | .downloads => "downloads"

/-- As `titleKey` and `episodeKey` in `src/store/nav.ts` write them. -/
def Key.toString : Key → String
  | .title p w => s!"title:{placeName p}:{w}"
  | .episode w n => s!"episode:{w}:{n}"

def Act.toJson : Act → Json
  | .openWork p w => Json.mkObj [("do", "openWork"), ("at", placeName p), ("work", w)]
  | .resume p w _ => Json.mkObj [("do", "resume"), ("at", placeName p), ("work", w)]
  | .settle => Json.mkObj [("do", "settle")]
  | .readMain _ => Json.mkObj [("do", "readMain")]
  | .readRow n => Json.mkObj [("do", "readRow"), ("episode", n)]
  | .turn n => Json.mkObj [("do", "turn"), ("episode", n)]
  | .leave (.shelf _) => Json.mkObj [("do", "downloads")]
  | .leave _ => Json.mkObj [("do", "settings")]
  | .refresh _ => Json.mkObj [("do", "refresh")]
  | .back => Json.mkObj [("do", "back")]

/-- The names on the top page after each step of a walk from the home page. -/
def walk (stack : List Page) : List Act → Except String (List Json)
  | [] => .ok []
  | a :: rest => do
    let some next@(top :: _) := step toc stack a | throw s!"not offered: {repr a}"
    let expect := Json.arr ((keys toc top).map (Json.str ∘ Key.toString)).toArray
    return (Act.toJson a).setObjVal! "shows" expect :: (← walk next rest)

def walks : Except String Json := do
  let home : Page := .shelf [(.library, 1), (.library, 2), (.history, 1)]
  let all ← [
    [.openWork .library 2, .readRow 1, .turn 2, .back, .back],
    [.openWork .library 1, .readMain 2, .turn 3, .back, .back],
    [.resume .history 1 2, .settle, .back, .back],
    [.resume .history 1 2, .back],
    [.leave (.shelf [(.downloads, 1)]), .openWork .downloads 1, .readRow 3, .back, .back, .back],
    [.leave .plain, .back] ].mapM (walk [home])
  return Json.arr (all.map (Json.arr ·.toArray)).toArray

end

def main : IO Unit := do
  let out := Json.mkObj
    [("inline", Json.arr (inlineCases.map inlineCase).toArray),
     ("class", classTable),
     ("shared", ← IO.ofExcept walks)]
  IO.println out.compress
