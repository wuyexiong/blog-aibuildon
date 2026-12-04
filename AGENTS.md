# Zero-Cost Indie Stack Guardrails ($0 Free-Tier FinOps)

Target Stack & Tier: Cloudflare Workers & Static Assets Free (Astro 5 SSG + Preact/React Islands + Tailwind CSS v4 + Lucide Icons + Hono) + Cloudflare D1 Free + Cloudflare Access Free + GitHub Actions Free
Strictly enforce a $0 operational cost ceiling across all architecture and code decisions:

1. **Static & Edge-Cache First（动静剥离）**: Pages or responses identical across visitors MUST use build-time SSG or long-lived CDN/ISR caching. Trigger updates via targeted event/webhook invalidation — never short polling TTLs or full-site cache wipes.
2. **Zero Implicit Amplification（禁隐式放大）**: Disable viewport auto-prefetching on dense links (e.g., `prefetch={false}`); forbid unthrottled client `useEffect` fetch/retry loops; strip unused fields before crossing Server-to-Client or cache boundaries.
3. **Indexed & Narrow DB Reads（索引与窄列查询）**: Every `WHERE` / `ORDER BY` query MUST hit an index (zero full-table scans). Select only required columns on list scans (avoid `SELECT *` on large JSON/text) to protect DB row-read and egress quotas.
4. **Right Storage for Write Frequency（存储分层）**: Never write high-frequency caches to low-quota stores (e.g., Cloudflare KV 1k writes/day or short-TTL Vercel ISR); offload heavy batch jobs, scraping, and image rendering to offline CI (e.g., GitHub Actions) or long-TTL CDN routes.
5. **Edge Reject & Anti-Abuse（边缘早拒与防盗刷）**: Reject invalid enum routes (`dynamicParams = false`) and malformed slugs with fast 404s before touching DB or heavy CPU. Enforce rate limits, hard timeouts, and idempotency on all public write, email, and LLM APIs.
6. **Proactive Quota Disclosure（主动配额预警）**: Before adding any route, cron, scraper, or compute-heavy handler, explicitly state which free-tier meter it consumes (ISR Writes, 10ms CPU, DB Rows/Egress, Subrequests, Bandwidth) and its estimated daily volume.
