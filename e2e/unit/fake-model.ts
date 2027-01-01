// Stands in for the Claude API. Import this before any route: two of them make
// their client as they load, and keep whatever fetch is there at that moment.
export const fake = { asked: 0, counted: 0, tokens: 1000, reply: "{}" };

const realFetch = globalThis.fetch;
const fakeFetch = (async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.endsWith("/v1/messages/count_tokens")) {
    fake.counted++;
    return Response.json({ input_tokens: fake.tokens });
  }
  if (url.endsWith("/v1/messages")) {
    fake.asked++;
    return Response.json({ type: "message", role: "assistant", content: [{ type: "text", text: fake.reply }] });
  }
  throw new Error(`no network in tests: ${url}`);
}) as typeof fetch;

export const fakeOn = () => { globalThis.fetch = fakeFetch; };
export const fakeOff = () => { globalThis.fetch = realFetch; };

process.env.ANTHROPIC_API_KEY ??= "test";
fakeOn();
