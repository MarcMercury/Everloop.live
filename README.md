# Everloop.live

Stories from the Fractured World

- **World** — Learn the setting and explore the interactive map.
- **Research** — Read published stories and browse the canon archive.
- **Quests** — Build and run custom adventures. Quest Maker opens the existing character, creature, location and monster tools in separate tabs so the setup stays open.
- **Missions** — Play The Eight Fares at /missions. Each account has one local save per browser. The eight protagonists, route overlays and two Shards per region belong to this campaign only.

The public writing studio is retired. Old drafts and published stories remain in storage.

## The World

The Everloop is a world held together by the **Pattern**, a hidden structure woven by the First Architects. They became the **Anchors** to keep it stable — but the Anchors were shattered, and now the Pattern is thinning. **Hollows** erase what was. The **Fray** fractures what remains. The **Shards** of the Anchors can force reality to hold, but never without cost.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 14+ (App Router) |
| Language | TypeScript (Strict) |
| Database | Supabase (PostgreSQL + pgvector) |
| Auth | Supabase Auth (SSR) |
| Styling | Tailwind CSS + Shadcn/UI |
| AI | OpenAI via Vercel AI SDK |
| Deployment | Vercel |

## Getting Started

```bash
npm install
npm run dev       # Start dev server
npm run build     # Production build
npm run lint      # ESLint
```

