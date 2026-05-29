import { useState } from 'react';
import { Cpu, Zap, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AVAILABLE_MODELS, loadModel } from '../services/llm';

const inputStyle = {
  background: 'rgba(0,0,0,0.3)',
  border: '1px solid var(--panel-border)',
  padding: '12px',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  width: '100%',
  outline: 'none',
};

const tutorials = [
  { name: "Superposition Explorers", file: "superposition_visualizer.html", desc: "Visualize the |+⟩ and |-⟩ states." },
  { name: "Bell State Correlation", file: "bell_state_visualizer.html", desc: "Interactive EPR pair entanglement." },
  { name: "Grover's Search Sim", file: "grovers_algorithm_visualizer.html", desc: "Watch amplitude amplification live." },
  { name: "Teleportation Lab", file: "teleportation_visualizer.html", desc: "Step-by-step state transfer." },
  { name: "Deutsch Algorithm", file: "deutsch_algorithm_visualizer.html", desc: "Oracle-based function classification." },
  { name: "Bloch Sphere 3D", file: "bloch_sphere_interactive.html", desc: "Full 3D rotation playground." },
  { name: "GHZ State (Cat States)", file: "ghz_state_visualizer.html", desc: "Maximum multi-qubit entanglement." },
  { name: "Measurement Collapse", file: "measurement_collapse_visualizer.html", desc: "See probabilities become reality." },
  { name: "Gate Transformer", file: "gate_transformer_visualizer.html", desc: "How gates change the Bloch vector." },
  { name: "Multi-Qubit Explorer", file: "multi_qubit_explorer.html", desc: "Visualizing higher-order Hilbert space." },
  { name: "Full Algorithm Lifecycle", file: "quantum_full_lifecycle.html", desc: "Step-by-step 3-qubit algorithm walkthrough." },
  { name: "Amplitude & Waves Sandbox", file: "quantum_superposition_visualizer.html", desc: "Interactive wave interference playground." },
  { name: "Drag & Drop Composer", file: "quantum_circuit_composer.html", desc: "Build circuits dynamically by dragging qubits and gates." },
];

export default function SetupScreen({ onReady }) {
  const [selectedModel, setSelectedModel] = useState(AVAILABLE_MODELS[0].id);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [phase, setPhase] = useState('idle'); // 'idle' | 'downloading' | 'compiling' | 'done'
  const [error, setError] = useState(null);

  const handleLoad = async () => {
    setIsLoading(true);
    setError(null);
    setPhase('downloading');
    setProgress(0);
    setProgressLabel('Starting download…');

    try {
      await loadModel(selectedModel, (ev) => {
        if (ev.type === 'downloading') {
          setPhase('downloading');
          setProgress(ev.progress);
          setProgressLabel(`Downloading… ${ev.progress}%`);
        } else if (ev.type === 'phase' && ev.phase === 'compile') {
          setPhase('compiling');
          setProgress(95);
          setProgressLabel('Compiling WebGPU shaders… (may take a minute the first time)');
        }
      });
      setPhase('done');
      setProgress(100);
      setProgressLabel('Model ready!');
      setTimeout(() => onReady(), 400);
    } catch (err) {
      setError(err.message);
      setPhase('idle');
      setIsLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100%', width: '100%', padding: '40px 20px', gap: '40px', flexWrap: 'wrap' }}>
      {/* MODEL LOAD COLUMN */}
      <div className="glass-panel animate-fade-in" style={{ maxWidth: '540px', width: '100%', padding: '40px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.75rem', marginBottom: '8px' }}>Quantum Studio</h2>
          <p style={{ color: 'var(--text-secondary)' }}>AI-Powered Circuit IDE — runs entirely in your browser, no API key required</p>
        </div>

        <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', padding: '14px', borderRadius: '8px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <CheckCircle2 color="var(--success)" style={{ flexShrink: 0, marginTop: '1px' }} />
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <strong>Fully local & private.</strong> The model runs on your GPU via WebGPU. Nothing leaves your machine. Requires Chrome or Edge with hardware acceleration enabled.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label style={{ fontSize: '0.875rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={16} /> Select Model
          </label>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={isLoading}
            style={{ ...inputStyle, cursor: 'pointer' }}
          >
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', paddingLeft: '4px' }}>
            Model is downloaded once and cached in your browser. Subsequent loads are instant.
          </p>
        </div>

        {isLoading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: '8px', overflow: 'hidden', height: '8px' }}>
              <div
                style={{
                  height: '100%',
                  width: `${progress}%`,
                  background: phase === 'done' ? 'var(--success)' : 'var(--accent-primary)',
                  transition: 'width 0.4s ease',
                  borderRadius: '8px',
                }}
              />
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center' }}>{progressLabel}</p>
          </div>
        )}

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid var(--danger)', padding: '12px', borderRadius: '8px', display: 'flex', gap: '8px', alignItems: 'flex-start', color: 'var(--danger)', fontSize: '0.875rem' }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{error}</span>
          </div>
        )}

        <button
          className="btn-primary"
          onClick={handleLoad}
          disabled={isLoading}
          style={{ width: '100%', padding: '16px', fontSize: '1rem' }}
        >
          {isLoading
            ? <><Loader2 className="animate-spin" size={18} /> {phase === 'compiling' ? 'Compiling shaders…' : 'Loading model…'}</>
            : <><Zap size={18} /> Load Model & Open Studio</>
          }
        </button>
      </div>

      {/* LEARN INTERACTIVE COLUMN */}
      <div style={{ maxWidth: '500px', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ paddingLeft: '8px' }}>
          <h3 style={{ fontSize: '1.25rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Zap size={20} color="var(--accent-primary)" /> Learn Interactive
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Hands-on visualizers to master the fundamentals.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          {tutorials.map((t, idx) => (
            <a
              key={idx}
              href={t.file}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel"
              style={{
                padding: '16px',
                textDecoration: 'none',
                color: 'inherit',
                transition: 'transform 0.2s, border-color 0.2s',
                border: '1px solid var(--panel-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent-primary)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--panel-border)'; e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-secondary)' }}>{t.name}</span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>{t.desc}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
