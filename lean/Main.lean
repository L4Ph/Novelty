import Lean
import Jlreq
import App

open Lean Jlreq

/-- JSON shape consumed by the Dart conformance test. -/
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

def Seg.toJson : App.Seg → Json
  | .text cs => Json.mkObj [("kind", Json.str "text"), ("text", Json.str (String.ofList cs))]
  | .rbOpen => Json.mkObj [("kind", Json.str "rbOpen")]
  | .rbClose => Json.mkObj [("kind", Json.str "rbClose")]
  | .rtOpen => Json.mkObj [("kind", Json.str "rtOpen")]
  | .rtClose => Json.mkObj [("kind", Json.str "rtClose")]

def rubyCase (name : String) (segs : List App.Seg) : Json :=
  let elements := (App.extractRuby segs).map Inline.toJson
  Json.mkObj
    [("name", Json.str name), ("segments", Json.arr (segs.map Seg.toJson).toArray),
     ("elements", Json.arr elements.toArray)]

def t (s : String) : App.Seg := .text s.toList

/-- Ruby extraction cases: well-formed, missing `</rt>`, missing `<rb>`, empty
base, and text after `</rt>`. -/
def rubyCases : List Json :=
  [ rubyCase "well-formed" [t "a", .rbOpen, t "猫", .rbClose, .rtOpen, t "ねこ", .rtClose]
  , rubyCase "no-rb" [t "x", .rtOpen, t "y", .rtClose, t "z"]
  , rubyCase "unterminated-rt" [t "a", .rtOpen, t "b"]
  , rubyCase "empty-base" [.rtOpen, t "x", .rtClose]
  , rubyCase "text-after" [t "a", .rtOpen, t "r", .rtClose, t "b"]
  , rubyCase "no-rt" [t "a", .rbOpen, t "b", .rbClose] ]

open App.Shared in
section

/-- Work 1 has three episodes and work 2 has two, as in `App.test.tsx`. -/
def toc : Work → List Nat
  | 1 => [1, 2, 3]
  | _ => [1, 2]

def placeName : Place → String
  | .library => "library"
  | .resume => "resume"
  | .explore => "explore"
  | .history => "history"
  | .search => "search"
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
  let home : Page := .shelf [(.resume, 1), (.library, 1), (.library, 2), (.history, 1)]
  let all ← [
    [.openWork .library 2, .readRow 1, .turn 2, .back, .back],
    [.openWork .library 1, .readMain 2, .turn 3, .back, .back],
    [.resume .history 1 2, .settle, .back, .back],
    [.resume .history 1 2, .back],
    [.resume .resume 1 2, .settle, .back, .back],
    [.openWork .resume 1, .readMain 2, .back, .back],
    [.leave (.shelf [(.downloads, 1)]), .openWork .downloads 1, .readRow 3, .back, .back, .back],
    [.leave .plain, .back] ].mapM (walk [home])
  return Json.arr (all.map (Json.arr ·.toArray)).toArray

end

def main : IO Unit := do
  let out := Json.mkObj
    [("inline", Json.arr (inlineCases.map inlineCase).toArray),
     ("ruby", Json.arr rubyCases.toArray),
     ("shared", ← IO.ofExcept walks)]
  IO.println out.compress
