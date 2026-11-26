// GET /api/status  Which connectors are configured. Never returns secret values.
export default function handler(req, res) {
  const e = process.env;
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    accessRequired: !!e.ACCESS_CODE,
    query: e.QUERY || 'wisuda "telkom university" tenda',
    connectors: {
      'Brand24': !!(e.BRAND24_API_KEY && e.BRAND24_PROJECT_ID),
      'Instagram': !!(e.IG_ACCESS_TOKEN && e.IG_USER_ID),
      'YouTube': !!e.YOUTUBE_API_KEY,
      'Google News': true
    },
    llm: !!(e.LLM_API_KEY || e.GROQ_API_KEY),
    llmModel: (e.LLM_API_KEY || e.GROQ_API_KEY) ? (e.LLM_MODEL || 'llama-3.3-70b-versatile') : null
  });
}
