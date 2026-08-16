# tentacle-ik

A Vite + TypeScript canvas sketch for exploring tentacle-like inverse kinematics.

The scene is a unit square. A connector runs from a fixed prefix (quarter-circle into the top-midpoint) to a tip that follows the pointer, clamped to the square along the ray from the square’s center. The connector is a circular arc tangent to the vertical midline at the origin, parameterized by **signed radius** `r` and **arc length**. Positive `r` bends into the positive-`x` half of the square.

Scene coordinates put that origin at `(0, 0)`: left/right edges at `x = ±0.5`, bottom at `y = 1`. The canvas transform only fits and centers that scene; it does not change the formulas.

## Run

```bash
npm install
npm run dev
```

## Controls

| Input | Action |
| --- | --- |
| Mouse | Move the connector tip (clamped to the square) |
| **F7** | Toggle drawing the variable segment as a true arc vs a single cubic Bézier |
| **W / A / S / D** | Snap toward the top / left / bottom / right edge midpoints (hold to park, release to ease back to the pointer) |

The lower-left overlay shows drawing mode, current length, a *reference* length (arc of the same `r` whose tip lies on the lower semicircle when possible), and `r`.

Snap interpolates `(r, length)`. Same-sign finite radii lerp in `r`; opposite signs or infinities lerp in `1/r` so the arc flattens through a straight line instead of collapsing through `r = 0`.
