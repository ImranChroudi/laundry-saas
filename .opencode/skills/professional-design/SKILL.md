---
name: professional-design
description: Use when building or changing any UI page or component. Ensures a clean, consistent, professional design with proper spacing, hierarchy, RTL support and accessibility.
---

## What I do
Make every screen look professional and consistent with the rest of the site.

## Before writing any UI
1. Read DESIGN.md at the project root and follow it.
2. Look at one existing similar page and copy its structure.
3. Use components from @/components/ui. Never raw HTML buttons or inputs.

## Visual quality rules
- Hierarchy: one clear main action per screen. Page title > section title > body > helper text.
- Spacing: consistent scale (gap-2, gap-3, gap-5). Never random values.
- Color: theme tokens only. No hardcoded colors. Use color to carry meaning (success, warning, error), not decoration.
- Typography: max 2 font weights per card. Numbers use tabular-nums.
- Density: don't put more than 3 to 4 actions in one row. Group or hide secondary ones.
- States: every list needs a loading, empty and error state.
- Mobile first: check the layout at 375px width before desktop.

## RTL and accessibility
- Logical classes only (ms-, me-, ps-, pe-, start-, end-).
- Icon-only buttons need aria-label. Contrast must be readable.
- Don't nest interactive elements inside clickable cards.

## Before finishing
Run tsc and ESLint, then list what you changed and any DESIGN.md rule you could not follow.