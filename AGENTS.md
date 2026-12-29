# SlideForge frontend guidance

Use the approved dashboard (`client/src/pages/DashboardPage.jsx` and `client/src/components/dashboard/`) as the reference for SlideForge’s white-first, editorial monochrome identity. Inspect the live page and its styles locally before making design decisions. Use the existing tokens and primitives in `client/src/index.css` and `client/src/studio.css`. Preserve the dashboard's layout and scoped palette. Use Bricolage Grotesque for display headings, Geist for interface and body text, and Geist Mono for technical labels and counters. Never apply interface typography or colors to presentation content, theme previews or exports. Keep the homepage intact unless the user explicitly asks to change it.

For approved frontend design work:

1. Load `hallmark` to establish a direction grounded in SlideForge and the user’s task. Treat its themes as references; keep the product identity.
2. Use the `21st-dev` MCP for free component and pattern research. Search with generic terms such as “project filters” or “workspace empty state.”
3. Use the `hairline-ui` MCP to evaluate polished controls, including their states, accessibility, and dependency requirements.
4. Consult Astryx (`astryx search`, `astryx component`, and `astryx docs`) for accessible component patterns and token conventions. Adapt the patterns to SlideForge; do not install a second styling system.
5. Load [Taste Skill](https://github.com/Leonxlnx/taste-skill) as `design-taste-frontend`. Use its relevant subskill and local tools to refine hierarchy, type, whitespace and interaction. For workspaces, start with the primary task and test selection, errors, keyboard return and phone layouts. Keep authenticated captures local.
6. Load `unslop` for the initial audit and final local visual review. Check hierarchy, density, responsive layouts, keyboard focus, and reduced-motion behavior before proposing refinements.

Prefer reusable components that fit React 19, Vite, Tailwind CSS, and Framer Motion. Reuse existing components before importing new ones, verify licenses and dependencies, and keep a consistent visual language. Use free resources; never purchase or unlock paid items without approval. Do not send private code, screenshots, data, or credentials to remote design services. Do not publish boards or enable paid generation for design research.

## Required frontend workflow

1. Audit the existing interface and identify the behavior and visual identity to preserve.
2. Load Hallmark and Taste Skill to establish a direction grounded in SlideForge’s approved identity.
3. Research with Hairline UI, Astryx, and 21st.dev wherever relevant; record references and what they influenced.
4. Implement with SlideForge’s existing architecture, shared components, and design tokens.
5. Review the result using Unslop, Hallmark and Taste Skill; address weaknesses before handoff.
6. Verify the browser experience, accessibility, responsiveness, and performance. Report any unavailable tool or unverified check.

Follow the approved SlideForge visual identity on every UI change. A review proposal does not replace the current identity until approved. Skip the design toolkit on purely backend work.
