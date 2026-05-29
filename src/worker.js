import { CreateMLCEngine } from '@mlc-ai/web-llm';

let engine = null;

function post(msg) {
  self.postMessage(msg);
}

self.addEventListener('message', async ({ data }) => {
  const { action, modelId, messages, systemPrompt, gen } = data;

  if (action === 'load') {
    try {
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw new Error('WebGPU not available in this browser. Try Chrome/Edge with hardware acceleration enabled.');

      engine = await CreateMLCEngine(modelId, {
        initProgressCallback: (progress) => {
          const text = progress.text ?? '';
          const pct = Math.round((progress.progress ?? 0) * 100);
          if (text.toLowerCase().includes('compil')) {
            post({ status: 'phase', phase: 'compile', text, gen });
          } else {
            post({ status: 'downloading', text, progress: pct, gen });
          }
        }
      });

      post({ status: 'ready', modelId, gen });
    } catch (err) {
      post({ status: 'error', error: err.message, gen });
    }
  }

  if (action === 'generate') {
    try {
      const reply = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
        max_tokens: 512,
        temperature: 0.1,
      });
      const generatedText = reply.choices[0]?.message?.content ?? '';
      post({ status: 'success', generatedText, gen });
    } catch (err) {
      post({ status: 'error', error: err.message, gen });
    }
  }
});
