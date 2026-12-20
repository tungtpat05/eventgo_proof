# EventGo Proof — Design System (Customer & Public Surface)

## Overview
- **Direction:** Option A — Clean Surface Architecture + Ink Action Hierarchy (`#18181b`) + Lime Chartreuse Brand Accent (`#e2f051`)
- **Brand Mark:** Custom geometric Slanted-E (`ProductMark`), rendered on `#e2f051` tile with `#18181b` ink (`variant="lime"`, ~13.5:1 contrast) across Landing, Auth, and Customer Workspace. Admin Portal keeps its isolated `.admin-shell` monochrome surface (`variant="monochrome"`).

## Core Tokens (`src/app/globals.css` / `.customer-shell`)
| Token | Value | Usage |
| --- | --- | --- |
| `--cust-bg` | `#f4f4f6` | App canvas background |
| `--cust-surface` | `#ffffff` | Cards, panels, modals, header, sidebar |
| `--cust-fg` | `#18181b` | Headings, primary copy, KPI figures |
| `--cust-muted` | `#52525b` | Subtitles, metadata, placeholders (`>= 7:1` on white) |
| `--cust-border` | `#f0f0f3` | Hairline inner dividers |
| `--cust-border-strong` | `#e4e4e7` | Inputs, outline buttons, header/sidebar seams |
| `--cust-primary` | `#18181b` | Dense in-app primary actions (`#ffffff` foreground) |
| `--cust-brand-tile` | `#e2f051` | Logo tile, Landing primary CTA, plan highlights (`#18181b` ink) |
| `--cust-tab-selected` | `#e7e8ec` | Active sidebar navigation & active filter pills |
| `--cust-item-hover` | `#f1f1f3` | Row / navigation item hover fill |

## Layout & Navigation
- **Desktop (`>= lg`):** Collapsible white left sidebar (`w-60` expanded ↔ `w-16` icon rail, icon & logo fixed at `32px` center). Collapse toggle placed at start of the sticky top header (`h-14`).
- **Mobile (`< lg`):** Slide-in left navigation drawer (`500ms/350ms` cubic-bezier) + `5`-item fixed bottom tab bar (`h-16 pb-safe`) with concise labels (`Tổng quan`, `Chiến dịch`, `Hiện trường`, `Duyệt`, `Báo cáo`).
- **Controls:** Native `<select>` and unstyled native checkboxes are replaced by accessible `<SelectMenu>` (`role="listbox"`) and `<CheckboxControl>` (`role="checkbox"`).
- **Loading States:** Every Customer route defines a synchronous `loading.tsx` mapped to its exact visual shape in `src/features/dashboard/components/customer-skeletons.tsx`.
