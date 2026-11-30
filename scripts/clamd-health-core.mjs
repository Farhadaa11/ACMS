import net from 'node:net';

export function pingClamd({ host, port = 3310, timeoutMs = 3000 }) {
  if (!host || !Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) {
    return Promise.reject(new Error('CLAMD_HOST/CLAMD_PORT configuration is invalid.'));
  }
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port: Number(port) });
    let response = '';
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error); else resolve(true);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => socket.write('zPING\0'));
    socket.on('data', (chunk) => {
      response += chunk.toString('utf8');
      if (response.includes('PONG')) finish();
      else if (response.includes('ERROR')) finish(new Error('ClamAV daemon returned an error to PING.'));
    });
    socket.once('timeout', () => finish(new Error('ClamAV PING timed out.')));
    socket.once('error', () => finish(new Error('ClamAV daemon is unreachable.')));
    socket.once('close', () => { if (!settled) finish(new Error('ClamAV closed the connection without PONG.')); });
  });
}
