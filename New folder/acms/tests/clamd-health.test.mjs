import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { pingClamd } from '../scripts/clamd-health-core.mjs';

test('ClamAV health check sends PING and accepts PONG', async () => {
  const server = net.createServer(socket => socket.on('data', data => { if (data.toString('binary').includes('PING')) socket.write('PONG\0'); }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { const address = server.address(); await pingClamd({ host: '127.0.0.1', port: address.port }); }
  finally { await new Promise(resolve => server.close(resolve)); }
});

test('ClamAV health check rejects invalid configuration and unreachable daemon', async () => {
  await assert.rejects(() => pingClamd({ host: '', port: 3310 }));
  await assert.rejects(() => pingClamd({ host: '127.0.0.1', port: 1, timeoutMs: 200 }));
});
