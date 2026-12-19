# Home: animated "Drift Vista" structure image (2026-12)

**Goal:** Make the home-page "Structure of the Everloop" image larger and alive — a slow, non-interactive moving picture that illustrates the Drift.

## What changed
- `components/drift-vista.tsx` — client component; renders the image through a raw WebGL2 fragment shader:
  - Ken Burns camera (zoom 1.03 → 1.16 over a 56 s cycle, wandering focus).
  - Domain-warped fbm flow that displaces only dark areas (mask = blurred luminance via `textureLod` on mipmaps), strongest at the bottom/rim — the painted labels, Anchors, Pattern and disc stay crisp.
  - Violet/teal mist (screen blend), highlight shimmer/sparkle, violet Fray flicker, vignette.
- `app/page.tsx` — frame widened to `max-w-6xl` (matches the card grid), native 3:2 aspect (no more 16:9 crop).

## Decisions
- Raw WebGL2 rather than three.js: one fullscreen triangle, no extra bundle weight.
- Texture is loaded from `/_next/image?url=…&w=2048&q=75` (same-origin WebP, ~10× smaller than the 7.7 MB PNG). `2048` / `75` must stay within Next's default `deviceSizes` / `qualities` or the optimizer returns 400.
- The static `next/image` stays underneath (pre-scaled 1.03 to match frame 0) and remains the fallback for no-WebGL2, `prefers-reduced-motion`, and context loss.
- Render loop pauses off-screen (IntersectionObserver); canvas capped at DPR 1.5 / 2.4 MP.

## Pitfalls
- Don't call `WEBGL_lose_context.loseContext()` in effect cleanup — React StrictMode re-runs the effect on the same canvas and `getContext` would return the lost context.
- Shader can be verified headlessly: Playwright Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` supports WebGL2.
