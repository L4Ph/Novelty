import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { Reader } from "./src/Reader";

function App() {
  return <Window id="main"><Reader /></Window>;
}

mount(() => <App />);
