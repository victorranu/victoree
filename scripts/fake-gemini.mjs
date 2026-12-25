// A local stand-in for the Gemini API, used by tests. It speaks the same streaming SSE format,
// so the real wrapper code runs without spending quota or leaving the machine.
import { createServer } from 'node:http'

/**
 * @param {(request: any) => { text: string, thought?: string, finishReason?: string, blockReason?: string, status?: number, delayMs?: number }} answer
 * @returns {Promise<{ url: string, requests: any[], close: () => Promise<void> }>}
 */
export async function startFakeGemini(answer) {
  const requests = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const match = /\/models\/([^:]+):streamGenerateContent/.exec(req.url ?? '')
    const model = match ? decodeURIComponent(match[1]) : ''
    const request = { ...JSON.parse(body), model, path: req.url, headers: req.headers }
    requests.push(request)
    const {
      text,
      thought = 'planning silently',
      finishReason = 'STOP',
      blockReason,
      status = 200,
      delayMs = 0,
    } = answer(request)
    if (status !== 200) {
      res.writeHead(status, { 'content-type': 'application/json' })
      return res.end('{"error":{"code":503,"message":"busy"}}')
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`)
    if (blockReason) {
      send({
        promptFeedback: { blockReason },
        usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 0, thoughtsTokenCount: 0 },
      })
      return res.end()
    }
    if (thought) {
      send({
        candidates: [{ content: { role: 'model', parts: [{ text: thought, thought: true }] } }],
      })
    }
    for (let at = 0; at < text.length; at += 400) {
      send({
        candidates: [{ content: { role: 'model', parts: [{ text: text.slice(at, at + 400) }] } }],
      })
      if (delayMs > 0) await new Promise((done) => setTimeout(done, delayMs))
    }
    send({
      candidates: [{ content: { role: 'model', parts: [] }, finishReason }],
      usageMetadata: {
        promptTokenCount: 1000,
        candidatesTokenCount: 1500,
        thoughtsTokenCount: 500,
      },
    })
    res.end()
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => new Promise((done) => server.close(() => done())),
  }
}
