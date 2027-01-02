// A tiny stand-in for OpenAI's Responses API, for the Sen bot's end-to-end test.
// No package: Node's http only. It answers every POST /v1/responses with the
// made-up "Atlas Visa Services" receipt. GET /calls reports how many reads it
// answered, whether the last one carried the fake e2e key, and its model, so a
// test can prove the API talked to this fake and not to OpenAI. It never
// records or returns the key itself or the picture.
// Never point a real key at it, and never send it a real screenshot.
import { createServer } from 'node:http';

const port = Number(process.env.FAKE_OPENAI_PORT ?? 8899);
const reading = {
  status: 'success',
  direction: 'paid',
  paymentCount: 1,
  amountDigits: '₹15,600',
  amountWords: 'Fifteen Thousand Six Hundred Rupees Only',
  amountCount: 1,
  payee: 'Atlas Visa Services Privat…',
  upiId: 'atlasvisa@exampleupi',
  dateText: '24 Dec, 11:40 AM',
  method: 'upi',
};
const FAKE_KEY = 'Bearer fake-key-for-e2e';
let calls = 0;
let lastAuthIsFake = null;
let lastModel = null;
let lastHadImage = null;

createServer((req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, calls, lastAuthIsFake, lastModel, lastHadImage }));
  }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    calls += 1;
    lastAuthIsFake = req.headers.authorization === FAKE_KEY;
    let ok = false;
    try {
      const b = JSON.parse(body);
      lastModel = typeof b.model === 'string' ? b.model : null;
      ok = b.input?.[0]?.content?.some((p) => p.type === 'input_image' && String(p.image_url).startsWith('data:image/'));
    } catch {
      ok = false;
    }
    lastHadImage = ok;
    if (req.url !== '/v1/responses' || !ok) {
      res.writeHead(400, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'fake: expected a Responses call with an input_image' } }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        id: 'resp_fake',
        status: 'completed',
        output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(reading), annotations: [] }] }],
      }),
    );
  });
}).listen(port, '127.0.0.1', () => console.log(`fake OpenAI on http://127.0.0.1:${port}/v1`));
