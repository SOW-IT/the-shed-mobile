/**
 * The World's own file on the web, loaded when the World or the Caverns' dark
 * test map (/e2e-plains-dark) opens. Both draw The Plains, and the web export
 * puts any module two lazily loaded parts share into the shared file every
 * page loads first: while each route loaded its own, the World and The Plains
 * (about 900 KB) came with every page. Both routes load this one instead.
 */
export { WorldScreen } from "./WorldScreen";
export { DarkTestField } from "./plains/DarkTestField";
