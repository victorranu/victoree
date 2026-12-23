// A local stand-in for the Claude API, used by tests and the showcase script. It speaks the same
// streaming format, so the real wrapper code runs, but it costs nothing and never leaves the machine.
import { createServer } from 'node:http'

/**
 * @param {(request: any) => { text: string, stopReason?: string, status?: number, delayMs?: number }} answer
 * @returns {Promise<{ url: string, requests: any[], close: () => Promise<void> }>}
 */
export async function startFakeClaude(answer) {
  const requests = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const request = { ...JSON.parse(body), headers: req.headers }
    requests.push(request)
    const { text, stopReason = 'end_turn', status = 200, delayMs = 0 } = answer(request)
    if (status !== 200) {
      res.writeHead(status, { 'content-type': 'application/json' })
      return res.end('{"type":"error","error":{"type":"overloaded_error","message":"busy"}}')
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (data) => res.write(`event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`)
    send({
      type: 'message_start',
      message: { model: request.model, usage: { input_tokens: 1000, output_tokens: 1 } },
    })
    send({
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'thinking', thinking: '' },
    })
    send({ type: 'content_block_stop', index: 0 })
    send({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } })
    for (let at = 0; at < text.length; at += 400) {
      send({
        type: 'content_block_delta',
        index: 1,
        delta: { type: 'text_delta', text: text.slice(at, at + 400) },
      })
      if (delayMs > 0) await new Promise((done) => setTimeout(done, delayMs))
    }
    send({ type: 'content_block_stop', index: 1 })
    send({
      type: 'message_delta',
      delta: { stop_reason: stopReason },
      usage: { output_tokens: 2000 },
    })
    send({ type: 'message_stop' })
    res.end()
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => new Promise((done) => server.close(() => done())),
  }
}
