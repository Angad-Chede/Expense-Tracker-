export async function convertCurrency(from, to) {
  try {
    const url = new URL("https://api.frankfurter.dev/v2/rates");
    url.search = new URLSearchParams({ base: from, quotes: to });
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const [quote] = await response.json();
    return quote?.base === from && quote.quote === to && quote.rate > 0 ? quote : null;
  } catch {
    return null;
  }
}
