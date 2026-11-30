import { loadAcmsEnv } from './env-bootstrap.mjs';
import { pingClamd } from './clamd-health-core.mjs';
loadAcmsEnv();
try {
  await pingClamd({ host: process.env.CLAMD_HOST, port: Number(process.env.CLAMD_PORT || 3310), timeoutMs: 3000 });
  console.log('PASS ClamAV daemon responded to PING. This confirms reachability only; use a controlled staging EICAR test to verify scan verdicts.');
} catch (error) {
  console.error('CLAMD_CHECK_FAILED:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
