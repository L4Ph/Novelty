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

def main : IO Unit := do
  let out := Json.mkObj
    [("inline", Json.arr (inlineCases.map inlineCase).toArray),
     ("ruby", Json.arr rubyCases.toArray)]
  IO.println out.compress
