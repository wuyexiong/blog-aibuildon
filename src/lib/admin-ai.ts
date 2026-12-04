import type { AdminContentType } from './admin-markdown';

export interface AiTranslationEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
}

export interface TranslateInput {
  type: AdminContentType;
  title: string;
  description?: string;
  body: string;
}

export interface TranslateResult {
  title: string;
  description: string;
  body: string;
  provider: string;
}

const SYSTEM_PROMPT = `You are a bilingual AI systems engineer and technical editor translating a Chinese blog post or field note into crisp, idiomatic English for international developers (Hacker News / AI engineering audience).

STRICT RULES:
1. Preserve ALL Markdown / MDX structure 100% intact:
   - Keep every \`import ... from ...\` statement unchanged.
   - Keep every JSX component tag (e.g. \`<MermaidDiagram ... />\`, \`<FinOpsQuotaSimulator ... />\`) intact. If a component has \`locale="zh"\`, change ONLY that prop to \`locale="en"\`; translate Chinese captions/labels inside props naturally.
   - Keep all fenced code blocks (\`\`\`lang title="..." {1-3}\`\`\`), code syntax, variable names, CLI commands, and URLs untouched (you may translate Chinese code comments inside code blocks to concise English comments).
   - Keep all KaTeX math expressions (\`$...$\` and \`$$...$$\`) untouched.
   -Note: In prose outside math mode, write currency like \`USD 40\` or \`$0.00/mo\` without pairing two bare \`$\` signs on the same paragraph that could trigger LaTeX inline math.
2. Keep brand and product names exact: AI Build On, AI Founder Radar, Global VPS Directory, Hahaxiong, Astro, Preact, Cloudflare Workers, Pagefind, Giscus.
3. Return ONLY a valid JSON object (no markdown fences around the JSON) matching exact keys:
{
  "title": "Idiomatic, high-signal English title",
  "description": "1-2 sentence concise English summary for SEO & post cards (empty string if input description is empty)",
  "body": "Full translated Markdown/MDX body"
}`;

function extractJsonObject(raw: string): { title: string; description?: string; body: string } {
  const trimmed = raw.trim();
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(stripped);
  if (!parsed || typeof parsed.title !== 'string' || typeof parsed.body !== 'string') {
    throw new Error('Invalid JSON structure returned by AI provider');
  }
  return parsed;
}

export async function translateZhToEn(
  input: TranslateInput,
  env: AiTranslationEnv
): Promise<TranslateResult> {
  const userContent = JSON.stringify(
    {
      type: input.type,
      title: input.title,
      description: input.description || '',
      body: input.body,
    },
    null,
    2
  );

  // 1. Try Google Gemini API (Free-tier friendly)
  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const preferred = env.GEMINI_MODEL?.trim();
    const models = preferred
      ? [preferred, 'gemini-2.5-flash', 'gemini-2.0-flash']
      : ['gemini-2.5-flash', 'gemini-2.0-flash'];
    const uniqueModels = [...new Set(models)];

    let lastErr = '';
    for (const model of uniqueModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ parts: [{ text: userContent }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
            },
          }),
          signal: AbortSignal.timeout(28_000),
        });

        if (!res.ok) {
          lastErr = `Gemini HTTP ${res.status}`;
          continue;
        }
        const data = (await res.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = extractJsonObject(text);
        return {
          title: parsed.title.trim(),
          description: (parsed.description || '').trim(),
          body: parsed.body.trim(),
          provider: `gemini:${model}`,
        };
      } catch (err: any) {
        lastErr = err?.message || String(err);
      }
    }
    if (!env.LLM_API_KEY) {
      throw new Error(`Gemini 翻译调用失败 (${lastErr})`);
    }
  }

  // 2. Try OpenAI-Compatible API (DeepSeek / SiliconFlow / OpenRouter / OpenAI)
  const llmKey = env.LLM_API_KEY?.trim();
  if (llmKey) {
    const baseUrl = (env.LLM_BASE_URL?.trim() || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
    const model = env.LLM_MODEL?.trim() || 'deepseek-chat';

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llmKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
      signal: AbortSignal.timeout(28_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`LLM HTTP ${res.status}: ${errText.slice(0, 160)}`);
    }
    const data = (await res.json()) as any;
    const text = data?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(text);
    return {
      title: parsed.title.trim(),
      description: (parsed.description || '').trim(),
      body: parsed.body.trim(),
      provider: `llm:${model}`,
    };
  }

  throw new Error(
    '尚未配置 AI 翻译密钥：请在本地 .dev.vars 或线上运行 `npx wrangler secret put GEMINI_API_KEY`（或 LLM_API_KEY）后重试。'
  );
}
