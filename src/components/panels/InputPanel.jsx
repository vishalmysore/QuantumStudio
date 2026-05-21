import { useState } from 'react';
import { Send, Zap, Loader2 } from 'lucide-react';

const PRESETS = [
    { label: 'Bell State', prompt: 'Create a Bell state between two qubits' },
    { label: 'GHZ (3q)', prompt: 'Build a 3-qubit GHZ state' },
    { label: 'Grover\'s', prompt: "Run Grover's search algorithm on 2 qubits" },
    { label: 'Teleportation', prompt: 'Quantum teleportation protocol' },
    { label: 'QFT (3q)', prompt: 'Build a Quantum Fourier Transform on 3 qubits' },
    { label: 'Bernstein-Vazirani', prompt: "Bernstein-Vazirani algorithm with hidden string 101" },
    { label: 'SWAP Test', prompt: 'SWAP test to compare two quantum states' },
    { label: 'Toffoli Gate', prompt: 'Demonstrate the Toffoli (CCX) gate as a quantum AND' },
    { label: 'Deutsch', prompt: "Run Deutsch's algorithm for a balanced oracle" },
];

export default function InputPanel({ onGenerate, isGenerating }) {
    const [prompt, setPrompt] = useState('Create a Bell state between two qubits');

    return (
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <Zap size={20} color="var(--accent-primary)" />
                <h3 style={{ fontSize: '1.125rem' }}>1. Natural Language</h3>
            </div>

            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                Describe a quantum circuit in plain English, or pick a preset below.
            </p>

            {/* Preset grid */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
                {PRESETS.map((p, i) => (
                    <button key={i} className="btn-secondary"
                        style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: '16px', whiteSpace: 'nowrap' }}
                        onClick={() => setPrompt(p.prompt)}>
                        {p.label}
                    </button>
                ))}
            </div>

            <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                style={{
                    flex: 1,
                    background: 'rgba(0,0,0,0.3)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    padding: '16px',
                    resize: 'none',
                    marginBottom: '16px',
                    fontSize: '0.95rem',
                    outline: 'none',
                }}
                placeholder="Type your quantum circuit prompt here..."
            />

            <button
                className="btn-primary"
                onClick={() => onGenerate(prompt)}
                disabled={isGenerating || !prompt.trim()}
                style={{ padding: '14px', width: '100%' }}
            >
                {isGenerating ? (
                    <><Loader2 className="animate-spin" size={18} /> Generating Circuit...</>
                ) : (
                    <><Send size={18} /> Generate Circuit</>
                )}
            </button>
        </div>
    );
}
