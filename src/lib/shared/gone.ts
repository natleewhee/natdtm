// src/lib/shared/gone.ts
// The response for a retired tool's old URLs. A 410 (not a redirect) tells
// search engines the page is gone for good and has no new home, the same call
// /flow made when FlowState folded into MyLedger. Unlike that empty 410, this
// one carries a short page, so someone following an old bookmark or a shared
// link sees what happened instead of a blank screen.

/**
 * @param {string} name - The retired tool's name, e.g. "WhatETF".
 * @returns {Response} A 410 with a small HTML page and a link home.
 */
export function goneResponse(name: string): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${name} has been retired · nat does the math</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: system-ui, sans-serif; max-width: 32rem; margin: 15vh auto; padding: 0 1.25rem; line-height: 1.6; }
  a { display: inline-block; padding: 0.7rem 0; }
</style>
</head>
<body>
<h1>${name} has been retired</h1>
<p>This calculator was removed. The others are still here, and nothing you saved in them was changed.</p>
<p><a href="/">Back to nat does the math</a></p>
</body>
</html>
`
  return new Response(html, {
    status: 410,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
