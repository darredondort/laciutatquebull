// Shared context key for the LayoutScatter ⇄ ScatterItem pair.
//
// LayoutScatter runs ONE rAF scroll loop and pushes a drift value to every
// registered ScatterItem, instead of each item attaching its own scroll
// listener. Kept in its own module so both components import the identical
// symbol (a key defined inside either component would not be shared).
export const SCATTER_CTX = Symbol('scatter');
