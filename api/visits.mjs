import {createBlobStore} from '../server/blob-store.mjs';
import {createVisitStore, handleVisit} from '../server/visits.mjs';

const store = createVisitStore(createBlobStore);

export default async function handler(req, res) {
  let body;
  if (req.method === 'POST') {
    if (req.body !== undefined) {
      body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
    } else {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 512) {
          res.writeHead(413, {'Cache-Control': 'no-store'}).end();
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
  }
  const headers = new Headers();
  for (const name of ['origin', 'content-type']) {
    const value = req.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  const request = new Request(new URL(req.url, `https://${req.headers.host}`), {method: req.method, headers, body});
  const response = await handleVisit(request, store);
  res.writeHead(response.status, Object.fromEntries(response.headers)).end();
}
