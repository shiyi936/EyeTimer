import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from './worker-bundle.mjs';
import { createJsonFileD1 } from './local-d1.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const dataFile = path.join(__dirname, 'data', 'state.json');

const env = {
  DB: createJsonFileD1(dataFile),
  API_TOKEN: process.env.API_TOKEN || '',
  DEFAULT_USER_ID: process.env.DEFAULT_USER_ID || 'default',
  TZ_OFFSET_MINUTES: process.env.TZ_OFFSET_MINUTES || '480',
};

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const bodyBuffer = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const protocol = 'http';
    const reqHost = req.headers.host || `127.0.0.1:${port}`;
    const url = `${protocol}://${reqHost}${req.url || '/'}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else if (v !== undefined) {
        headers.set(k, v);
      }
    }

    const request = new Request(url, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : bodyBuffer,
    });

    const response = await worker.fetch(request, env);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const out = Buffer.from(await response.arrayBuffer());
    res.end(out);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal Server Error' }));
  }
});

server.listen(port, host, () => {
  console.log('EyeTimer 本地多端同步服务已启动！');
  console.log(`- 本机访问：http://127.0.0.1:${port}`);
  for (const ip of getLanAddresses()) {
    console.log(`- 局域网访问（iPhone / iPad 填这个）：http://${ip}:${port}`);
  }
  console.log(`- 数据持久化文件：${dataFile}`);
});
