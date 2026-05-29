export const AVAILABLE_MODELS = [
  { id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', label: 'Llama 3.2 1B (~0.9 GB) — fastest' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 1.5B (~1.1 GB) — fast' },
  { id: 'Gemma-2-2b-it-q4f16_1-MLC', label: 'Gemma 2 2B (~1.5 GB) — balanced' },
  { id: 'Phi-3.5-mini-instruct-q4f16_1-MLC', label: 'Phi 3.5 Mini (~2.2 GB) — best quality' },
];

let _worker = null;
let _status = 'idle'; // 'idle' | 'loading' | 'ready'
let _loadResolve = null;
let _loadReject = null;
let _genResolve = null;
let _genReject = null;
let _onProgress = null;
let _genCounter = 0;

function _ensureWorker() {
  if (_worker) return;
  _worker = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
  _worker.addEventListener('message', ({ data }) => {
    const { status } = data;
    if (status === 'downloading' || status === 'phase') {
      _onProgress?.({ type: status, ...data });
    } else if (status === 'ready') {
      _status = 'ready';
      _onProgress = null;
      const r = _loadResolve; _loadResolve = null; _loadReject = null;
      r?.(data.modelId);
    } else if (status === 'success') {
      const r = _genResolve; _genResolve = null; _genReject = null;
      r?.(data.generatedText);
    } else if (status === 'error') {
      _status = 'idle';
      const lr = _loadReject; _loadReject = null; _loadResolve = null;
      const gr = _genReject; _genReject = null; _genResolve = null;
      lr?.(new Error(data.error));
      gr?.(new Error(data.error));
    }
  });
}

export function getModelStatus() { return _status; }

export async function loadModel(modelId, onProgress) {
  _ensureWorker();
  _status = 'loading';
  _onProgress = onProgress ?? null;
  return new Promise((resolve, reject) => {
    _loadResolve = resolve;
    _loadReject = reject;
    _worker.postMessage({ action: 'load', modelId, gen: ++_genCounter });
  });
}

const SYSTEM_PROMPT = `You are a Ph.D. level Quantum Computing assistant. Your task is to accurately translate natural language into a structured JSON quantum circuit plan AND provide a scientific insight.

ONLY output a valid JSON object matching the following schema. No markdown, no extra text.
{
  "steps": [
    {"type": "init", "qubits": 2},
    {"type": "gate", "gate": "H", "targets": [0]},
    {"type": "gate", "gate": "CNOT", "controls": [0], "targets": [1]}
  ],
  "explanation": "A high-level scientific insight about the circuit logic."
}

Rules:
1. Always include an "init" element FIRST with the total number of qubits.
2. Every 'gate' MUST specify a 'targets' array (e.g. [0]).
3. CNOT gates MUST also specify a 'controls' array.
4. 0-indexed qubits.
5. "gate" values MUST be exact: H, X, Y, Z, CNOT, RX, RY.`;

export async function parseCircuitPrompt(prompt) {
  if (_status !== 'ready' || !_worker) {
    throw new Error('No model loaded. Please load a model first.');
  }
  _genCounter++;
  return new Promise((resolve, reject) => {
    _genResolve = (text) => {
      try {
        let content = text.trim();
        if (content.startsWith('```')) {
          content = content.replace(/```json/g, '').replace(/```/g, '').trim();
        }
        resolve(JSON.parse(content));
      } catch {
        reject(new Error(`Model output was not valid JSON:\n${text.slice(0, 300)}`));
      }
    };
    _genReject = reject;
    _worker.postMessage({
      action: 'generate',
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: SYSTEM_PROMPT,
      gen: _genCounter,
    });
  });
}
