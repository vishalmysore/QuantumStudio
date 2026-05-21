import { useEffect, useRef, useState, useCallback } from 'react';
import { Eye, Play, Square, Code, Globe, BarChart2, Download, ChevronDown, Image, FileCode } from 'lucide-react';
import { simulateStatevector, getBlochCoords } from '../../services/simulator';
import { exportQiskit, exportQSharp, downloadText } from '../../services/export';
import BlochSphere from './BlochSphere';

const GATE_COLORS = {
    H: '#8b5cf6', X: '#ef4444', Y: '#f59e0b', Z: '#3b82f6',
    CNOT: '#10b981', CX: '#10b981', CZ: '#0ea5e9', CRZ: '#06b6d4',
    RX: '#ec4899', RY: '#f97316', RZ: '#06b6d4',
    S: '#a855f7', T: '#d946ef',
    SWAP: '#84cc16', CCX: '#10b981', TOFFOLI: '#10b981',
    CSWAP: '#84cc16', FREDKIN: '#84cc16',
    MEASURE: '#6b7280',
};

function formatAngle(angle) {
    if (angle === undefined || angle === null) return '';
    const pi = Math.PI, eps = 0.005;
    if (Math.abs(angle) < eps) return '';
    if (Math.abs(angle - pi) < eps) return 'π';
    if (Math.abs(angle + pi) < eps) return '-π';
    if (Math.abs(angle - pi / 2) < eps) return 'π/2';
    if (Math.abs(angle + pi / 2) < eps) return '-π/2';
    if (Math.abs(angle - pi / 4) < eps) return 'π/4';
    if (Math.abs(angle - 3 * pi / 4) < eps) return '3π/4';
    if (Math.abs(angle - 2 * pi) < eps) return '2π';
    return angle.toFixed(2);
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function drawCircuit(ctx, W, H, steps, visibleGateCount) {
    ctx.clearRect(0, 0, W, H);
    if (!steps || steps.length === 0 || W === 0 || H === 0) return;

    const init = steps.find(s => s.type === 'init');
    const numQubits = init
        ? init.qubits
        : Math.max(2, ...steps.flatMap(s => [...(s.targets || []), ...(s.controls || [])]).map(t => t + 1));
    const gateSteps = steps.filter(s => s.type === 'gate' || s.type === 'measure');

    const PL = 72, PR = 32, PT = 50, PB = 30;
    const qubitSpacing = numQubits <= 1 ? H * 0.4 : Math.min(90, (H - PT - PB) / (numQubits - 1));
    const usableW = W - PL - PR;

    // Wires + labels
    for (let q = 0; q < numQubits; q++) {
        const y = PT + q * qubitSpacing;
        ctx.font = 'bold 13px "Fira Code", monospace';
        ctx.fillStyle = '#a78bfa';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`|0⟩`, PL - 8, y);
        ctx.strokeStyle = 'rgba(148,163,184,0.4)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(PL - 2, y);
        ctx.lineTo(W - PR, y);
        ctx.stroke();
    }

    // Group gates into horizontal layers (circuit depth)
    const layers = [];
    const qubitOccupiedUntil = new Array(numQubits).fill(0);

    gateSteps.forEach(step => {
        const involved = [...(step.targets || []), ...(step.controls || [])];
        let layerIdx = 0;
        involved.forEach(q => { layerIdx = Math.max(layerIdx, qubitOccupiedUntil[q]); });
        if (!layers[layerIdx]) layers[layerIdx] = [];
        layers[layerIdx].push(step);
        involved.forEach(q => { qubitOccupiedUntil[q] = layerIdx + 1; });
    });

    const totalLayers = layers.length;
    const gateSpacing = Math.min(90, usableW / Math.max(totalLayers + 0.5, 2));
    const startX = PL + (usableW - totalLayers * gateSpacing) / 2;

    let currentDrawCount = visibleGateCount == null ? gateSteps.length : visibleGateCount;

    layers.forEach((layerGates, lIdx) => {
        const x = startX + lIdx * gateSpacing + gateSpacing / 2;

        layerGates.forEach(step => {
            if (currentDrawCount <= 0) return;
            currentDrawCount--;

            const targets = step.targets || [];
            const controls = step.controls || [];
            const color = GATE_COLORS[step.gate] || '#94a3b8';

            if (step.type === 'measure') {
                const y = PT + targets[0] * qubitSpacing;
                ctx.strokeStyle = '#94a3b8';
                ctx.fillStyle = '#1e293b';
                ctx.lineWidth = 2;
                ctx.strokeRect(x - 12, y - 12, 24, 24);
                ctx.fillRect(x - 12, y - 12, 24, 24);
                ctx.beginPath(); ctx.arc(x, y + 6, 10, Math.PI, 0); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + 6, y - 4); ctx.stroke();
                return;
            }

            // Vertical connector line
            const allQubits = [...controls, ...targets];
            if (allQubits.length > 1 || (step.gate === 'SWAP' && targets.length >= 2)) {
                const ys = allQubits.map(q => PT + q * qubitSpacing);
                ctx.strokeStyle = color;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(x, Math.min(...ys));
                ctx.lineTo(x, Math.max(...ys));
                ctx.stroke();
            }

            // Control dots
            controls.forEach(c => {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(x, PT + c * qubitSpacing, 5, 0, Math.PI * 2);
                ctx.fill();
            });

            // Target rendering
            const isCNOTFamily = ['CNOT', 'CX', 'CCX', 'TOFFOLI'].includes(step.gate);
            const isCZFamily   = ['CZ', 'CRZ'].includes(step.gate);
            const isSWAPFamily = ['SWAP', 'CSWAP', 'FREDKIN'].includes(step.gate);

            targets.forEach(t => {
                const y = PT + t * qubitSpacing;

                if (isCZFamily && controls.length > 0) {
                    ctx.fillStyle = color;
                    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();

                } else if (isCNOTFamily && controls.length > 0) {
                    ctx.strokeStyle = color; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
                    ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
                    ctx.stroke();

                } else if (isSWAPFamily) {
                    const s = 8;
                    ctx.strokeStyle = color; ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
                    ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
                    ctx.stroke();

                } else {
                    // Standard gate box
                    ctx.fillStyle = color;
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = color;
                    roundRect(ctx, x - 16, y - 16, 32, 32, 6);
                    ctx.fill();
                    ctx.shadowBlur = 0;

                    ctx.fillStyle = 'white';
                    ctx.font = 'bold 12px Inter';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    const label = step.gate.length > 3 ? step.gate.slice(0, 3) : step.gate;
                    ctx.fillText(label, x, y);

                    // Angle label for parameterized gates
                    const angleStr = formatAngle(step.angle);
                    if (angleStr && qubitSpacing > 45) {
                        ctx.fillStyle = 'rgba(255,255,255,0.65)';
                        ctx.font = '9px Inter';
                        ctx.fillText(angleStr, x, y + 22);
                    }
                }
            });
        });
    });
}

// Measurement probability histogram (div-based for crisp text)
function Histogram({ probabilities, numQubits }) {
    if (!probabilities || probabilities.length === 0) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Generate a circuit to see probabilities</p>
            </div>
        );
    }

    const indexed = probabilities.map((p, i) => ({ idx: i, prob: p }))
        .filter(s => s.prob > 0.0005)
        .sort((a, b) => b.prob - a.prob)
        .slice(0, 20);

    const maxProb = Math.max(...indexed.map(s => s.prob), 0.0001);

    return (
        <div style={{ padding: '16px 20px', overflowY: 'auto', height: '100%' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                Measurement outcome probabilities — {indexed.length} non-zero state{indexed.length !== 1 ? 's' : ''}
            </div>
            {indexed.map(({ idx, prob }) => {
                const label = idx.toString(2).padStart(numQubits, '0');
                const barPct = (prob / maxProb * 100).toFixed(1);
                const probPct = (prob * 100).toFixed(1);
                return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '7px' }}>
                        <div style={{ width: '64px', fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--accent-primary)', textAlign: 'right', flexShrink: 0 }}>
                            |{label}⟩
                        </div>
                        <div style={{ flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: '4px', overflow: 'hidden', height: '22px' }}>
                            <div style={{
                                width: `${barPct}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #8b5cf6, #3b82f6)',
                                borderRadius: '4px',
                                transition: 'width 0.4s ease',
                            }} />
                        </div>
                        <div style={{ width: '46px', fontSize: '0.78rem', color: 'var(--text-secondary)', textAlign: 'right', flexShrink: 0 }}>
                            {probPct}%
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export default function VisualizerPanel({ qasm, steps = [], isGenerating, onQasmChange }) {
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const animRef = useRef(null);
    const isAnimatingRef = useRef(false);

    const [viewMode, setViewMode] = useState('diagram');
    const [localQasm, setLocalQasm] = useState(qasm);
    const [isAnimating, setIsAnimating] = useState(false);
    const [selectedQubit, setSelectedQubit] = useState(0);
    const [showExportMenu, setShowExportMenu] = useState(false);

    useEffect(() => { setLocalQasm(qasm); }, [qasm]);

    const handleLocalQasmChange = (e) => {
        const val = e.target.value;
        setLocalQasm(val);
        if (onQasmChange) onQasmChange(val);
    };

    // Compute statevector + Bloch
    const { probabilities, stateVector, numQubits: svN } = steps.length
        ? simulateStatevector(steps)
        : { probabilities: [1], stateVector: [[1, 0]], numQubits: 1 };

    const numQubits = (steps || []).find(s => s.type === 'init')?.qubits || svN;
    const blochCoords = stateVector && svN > 0
        ? getBlochCoords(stateVector, svN, Math.min(selectedQubit, svN - 1))
        : { x: 0, y: 0, z: 1, rho00: 1, rho11: 0 };

    const gateSteps = (steps || []).filter(s => s.type === 'gate' || s.type === 'measure');

    const getCtx = useCallback(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return null;
        const { width, height } = container.getBoundingClientRect();
        if (width <= 0 || height <= 0) return null;
        if (canvas.width !== Math.round(width) || canvas.height !== Math.round(height)) {
            canvas.width = Math.round(width);
            canvas.height = Math.round(height);
        }
        return { ctx: canvas.getContext('2d'), W: canvas.width, H: canvas.height };
    }, []);

    const renderFull = useCallback(() => {
        const r = getCtx();
        if (!r) return;
        drawCircuit(r.ctx, r.W, r.H, steps, null);
    }, [steps, getCtx]);

    useEffect(() => {
        if (!qasm || !steps.length) return;
        isAnimatingRef.current = false;
        if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
        setIsAnimating(false);
        let f1 = requestAnimationFrame(() => {
            let f2 = requestAnimationFrame(() => renderFull());
            return () => cancelAnimationFrame(f2);
        });
        return () => cancelAnimationFrame(f1);
    }, [steps, qasm, renderFull]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const ro = new ResizeObserver(() => { if (!isAnimatingRef.current) renderFull(); });
        ro.observe(container);
        return () => ro.disconnect();
    }, [renderFull]);

    const startAnimation = useCallback(() => {
        const r = getCtx();
        if (!r) return;
        isAnimatingRef.current = true;
        setIsAnimating(true);
        let current = 0, last = null;
        drawCircuit(r.ctx, r.W, r.H, steps, 0);
        const tick = (ts) => {
            if (!isAnimatingRef.current) return;
            if (!last) last = ts;
            if (ts - last >= 600) {
                current++; last = ts;
                const r2 = getCtx();
                if (r2) drawCircuit(r2.ctx, r2.W, r2.H, steps, current);
                if (current >= gateSteps.length) { isAnimatingRef.current = false; setIsAnimating(false); return; }
            }
            animRef.current = requestAnimationFrame(tick);
        };
        animRef.current = requestAnimationFrame(tick);
    }, [steps, gateSteps.length, getCtx]);

    const stopAnimation = useCallback(() => {
        isAnimatingRef.current = false;
        if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
        setIsAnimating(false);
        renderFull();
    }, [renderFull]);

    useEffect(() => () => {
        isAnimatingRef.current = false;
        if (animRef.current) cancelAnimationFrame(animRef.current);
    }, []);

    // Export handlers
    const handleExportPNG = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.toBlob(blob => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'quantum_circuit.png';
            document.body.appendChild(a); a.click();
            document.body.removeChild(a); URL.revokeObjectURL(url);
        }, 'image/png');
        setShowExportMenu(false);
    };

    const handleExportQiskit = () => {
        downloadText('circuit.py', exportQiskit(steps));
        setShowExportMenu(false);
    };

    const handleExportQSharp = () => {
        downloadText('circuit.qs', exportQSharp(steps));
        setShowExportMenu(false);
    };

    const tabBtn = (mode, icon, label) => (
        <button className="btn-secondary"
            style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', background: viewMode === mode ? 'rgba(255,255,255,0.1)' : 'transparent' }}
            onClick={() => setViewMode(mode)}>
            {icon} {label}
        </button>
    );

    return (
        <div className="glass-panel" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Header */}
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--panel-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Eye size={20} color="var(--accent-primary)" />
                    <h3 style={{ fontSize: '1.125rem' }}>3. Visualization</h3>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {tabBtn('diagram', <Eye size={13} />, 'Diagram')}
                    {tabBtn('bloch',   <Globe size={13} />, 'Sphere')}
                    {tabBtn('prob',    <BarChart2 size={13} />, 'Probs')}
                    {tabBtn('qasm',    <Code size={13} />, 'QASM')}
                    <button className="btn-secondary"
                        style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', color: isAnimating ? 'var(--accent-primary)' : 'inherit' }}
                        disabled={!qasm || !gateSteps.length || viewMode === 'bloch' || viewMode === 'prob'}
                        onClick={isAnimating ? stopAnimation : startAnimation}>
                        {isAnimating ? <><Square size={13} /> Stop</> : <><Play size={13} /> Animate</>}
                    </button>

                    {/* Export dropdown */}
                    <div style={{ position: 'relative' }}>
                        <button className="btn-secondary"
                            style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}
                            disabled={!qasm}
                            onClick={() => setShowExportMenu(v => !v)}>
                            <Download size={13} /> Export <ChevronDown size={11} />
                        </button>
                        {showExportMenu && (
                            <div style={{ position: 'absolute', right: 0, top: '100%', marginTop: '4px', background: '#1e1b2e', border: '1px solid var(--panel-border)', borderRadius: '8px', zIndex: 50, overflow: 'hidden', minWidth: '140px' }}>
                                <button onClick={handleExportPNG}
                                    style={{ width: '100%', padding: '9px 14px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left' }}
                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                    <Image size={13} /> PNG Image
                                </button>
                                <button onClick={handleExportQiskit}
                                    style={{ width: '100%', padding: '9px 14px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left' }}
                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                    <FileCode size={13} /> Qiskit (Python)
                                </button>
                                <button onClick={handleExportQSharp}
                                    style={{ width: '100%', padding: '9px 14px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left' }}
                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.07)'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                                    <FileCode size={13} /> Q# Code
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Body */}
            <div ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden', background: 'rgba(0,0,0,0.4)' }}
                onClick={() => showExportMenu && setShowExportMenu(false)}>

                {/* Empty state */}
                {!qasm && !isGenerating && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '12px', zIndex: 2 }}>
                        <Eye size={40} color="rgba(255,255,255,0.1)" />
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Generate a circuit to see visualization</p>
                    </div>
                )}

                {isGenerating && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                        <p style={{ color: 'var(--accent-primary)' }}>Building circuit...</p>
                    </div>
                )}

                {/* QASM editor */}
                {qasm && !isGenerating && viewMode === 'qasm' && (
                    <div style={{ position: 'absolute', inset: 0, padding: '20px', zIndex: 2, background: 'rgba(0,0,0,0.4)', display: 'flex', flexDirection: 'column' }}>
                        <div style={{ marginBottom: '8px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            Edit OpenQASM 2.0 directly — diagram updates automatically
                        </div>
                        <textarea value={localQasm} onChange={handleLocalQasmChange} spellCheck="false"
                            style={{ flex: 1, background: 'rgba(0,0,0,0.5)', color: '#a78bfa', border: '1px solid var(--panel-border)', borderRadius: '8px', padding: '16px', fontFamily: '"Fira Code", monospace', fontSize: '13px', lineHeight: '1.5', resize: 'none', outline: 'none' }}
                        />
                    </div>
                )}

                {/* Bloch Sphere */}
                {qasm && !isGenerating && viewMode === 'bloch' && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2, background: 'rgba(0,0,0,0.4)', padding: '20px' }}>
                        <div style={{ marginBottom: '10px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Select Qubit:</span>
                            {Array.from({ length: numQubits }).map((_, i) => (
                                <button key={i} className="btn-secondary" onClick={() => setSelectedQubit(i)}
                                    style={{ padding: '2px 8px', fontSize: '0.75rem', borderColor: selectedQubit === i ? 'var(--accent-primary)' : 'var(--panel-border)' }}>
                                    q[{i}]
                                </button>
                            ))}
                        </div>
                        <BlochSphere x={blochCoords.x} y={blochCoords.y} z={blochCoords.z} size={Math.min(260, 260)} />
                        <div style={{ marginTop: '12px', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 600, marginBottom: '6px' }}>Qubit q[{selectedQubit}] State</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'monospace', lineHeight: 1.8 }}>
                                P(|0⟩) = {((blochCoords.rho00 || 0) * 100).toFixed(1)}%
                                &nbsp;&nbsp;|&nbsp;&nbsp;
                                P(|1⟩) = {((blochCoords.rho11 || 0) * 100).toFixed(1)}%<br />
                                x={blochCoords.x.toFixed(3)}&nbsp; y={blochCoords.y.toFixed(3)}&nbsp; z={blochCoords.z.toFixed(3)}
                            </div>
                        </div>
                    </div>
                )}

                {/* Probability Histogram */}
                {qasm && !isGenerating && viewMode === 'prob' && (
                    <div style={{ position: 'absolute', inset: 0, zIndex: 2, background: 'rgba(0,0,0,0.4)', overflowY: 'auto' }}>
                        <Histogram probabilities={probabilities} numQubits={svN} />
                    </div>
                )}

                {/* Canvas — always in DOM for ResizeObserver + PNG export */}
                <canvas ref={canvasRef} style={{
                    position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block',
                    visibility: (qasm && !isGenerating && viewMode === 'diagram') ? 'visible' : 'hidden'
                }} />
            </div>

            {/* Legend */}
            {qasm && viewMode === 'diagram' && !isGenerating && gateSteps.length > 0 && (
                <div style={{ padding: '6px 20px', borderTop: '1px solid var(--panel-border)', fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', gap: '14px', flexWrap: 'wrap', flexShrink: 0 }}>
                    {[...new Set(gateSteps.map(s => s.gate || 'M'))].map(g => (
                        <span key={g} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: GATE_COLORS[g] || '#6b7280', display: 'inline-block' }} />
                            {g}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
