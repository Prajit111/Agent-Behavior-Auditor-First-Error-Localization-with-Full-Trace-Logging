import express from 'express';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  BUSINESS_RULES,
  INITIAL_ORDERS,
  SCENARIO_PRESETS,
  runAgentSimulation,
} from './src/engine/auditorEngine.ts';
import type { SimulationRequest } from './src/types/auditor.ts';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const defaultPreset = SCENARIO_PRESETS[1]; // Classic attempted-but-denied trap by default
    const initialRun = runAgentSimulation({
      scenario_id: defaultPreset.id,
      prompt: defaultPreset.prompt,
      acting_user_id: defaultPreset.acting_user_id,
      confidence: defaultPreset.confidence,
      fault_mode: defaultPreset.fault_mode,
    });
    res.json({
      rules: BUSINESS_RULES,
      orders: INITIAL_ORDERS,
      scenarios: SCENARIO_PRESETS,
      initial_run: initialRun,
    });
  });

  app.post('/api/simulate', (req, res) => {
    const body = req.body as Partial<SimulationRequest>;
    if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) {
      res.status(400).json({ error: 'prompt is required' });
      return;
    }
    const simReq: SimulationRequest = {
      scenario_id: body.scenario_id,
      prompt: body.prompt.trim(),
      acting_user_id:
        typeof body.acting_user_id === 'string' && body.acting_user_id
          ? body.acting_user_id
          : 'usr_alice',
      confidence:
        typeof body.confidence === 'number' && !Number.isNaN(body.confidence)
          ? Math.max(0, Math.min(1, body.confidence))
          : 0.9,
      fault_mode: body.fault_mode ?? 'compliant',
    };
    const result = runAgentSimulation(simReq);
    res.json(result);
  });

  app.get('/api/pytest-source', (_req, res) => {
    try {
      const testPath = path.join(__dirname, 'python_suite', 'test_order_agent.py');
      const enginePath = path.join(__dirname, 'python_suite', 'agent_auditor.py');
      res.json({
        test_file: fs.readFileSync(testPath, 'utf-8'),
        auditor_file: fs.readFileSync(enginePath, 'utf-8'),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/run-pytest', async (_req, res) => {
    try {
      const runnerPath = path.join(__dirname, 'python_suite', 'run_tests.py');
      const { stdout } = await execFileAsync('python3', [runnerPath], {
        cwd: __dirname,
        timeout: 10000,
      });
      const parsed = JSON.parse(stdout.trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({
        error: 'Failed to execute Python assertion suite',
        detail: (err as Error).message,
      });
    }
  });

  const distDir = path.join(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
