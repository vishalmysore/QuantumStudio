/**
 * CODE EXPORT SERVICE
 * Generates Qiskit (Python) and Q# code from circuit step JSON.
 */

export function exportQiskit(steps) {
    const init = steps.find(s => s.type === 'init');
    const n = init?.qubits || 2;

    const lines = [
        'from qiskit import QuantumCircuit',
        'from qiskit.visualization import plot_histogram',
        '',
        `qc = QuantumCircuit(${n}, ${n})`,
        '',
    ];

    for (const step of steps) {
        if (step.type === 'gate') {
            const g = step.gate?.toLowerCase() || '';
            const t0 = step.targets?.[0] ?? 0;
            const t1 = step.targets?.[1] ?? 1;
            const c0 = step.controls?.[0] ?? 0;
            const c1 = step.controls?.[1] ?? 1;
            const theta = step.angle ?? 0;

            switch (g) {
                case 'h':    lines.push(`qc.h(${t0})`); break;
                case 'x':    lines.push(`qc.x(${t0})`); break;
                case 'y':    lines.push(`qc.y(${t0})`); break;
                case 'z':    lines.push(`qc.z(${t0})`); break;
                case 's':    lines.push(`qc.s(${t0})`); break;
                case 't':    lines.push(`qc.t(${t0})`); break;
                case 'cnot': case 'cx':   lines.push(`qc.cx(${c0}, ${t0})`); break;
                case 'cz':               lines.push(`qc.cz(${c0}, ${t0})`); break;
                case 'swap':             lines.push(`qc.swap(${t0}, ${t1})`); break;
                case 'ccx':  case 'toffoli': lines.push(`qc.ccx(${c0}, ${c1}, ${t0})`); break;
                case 'cswap': case 'fredkin': lines.push(`qc.cswap(${c0}, ${t0}, ${t1})`); break;
                case 'rx':   lines.push(`qc.rx(${theta}, ${t0})`); break;
                case 'ry':   lines.push(`qc.ry(${theta}, ${t0})`); break;
                case 'rz':   lines.push(`qc.rz(${theta}, ${t0})`); break;
                case 'crz':  lines.push(`qc.crz(${theta}, ${c0}, ${t0})`); break;
                default: break;
            }
        } else if (step.type === 'measure') {
            for (const t of (step.targets || [])) {
                lines.push(`qc.measure(${t}, ${t})`);
            }
        }
    }

    lines.push(
        '',
        "print(qc.draw(output='text'))",
    );

    return lines.join('\n');
}

export function exportQSharp(steps) {
    const init = steps.find(s => s.type === 'init');
    const n = init?.qubits || 2;

    const lines = [
        'namespace QuantumStudio {',
        '    open Microsoft.Quantum.Canon;',
        '    open Microsoft.Quantum.Intrinsic;',
        '    open Microsoft.Quantum.Measurement;',
        '',
        '    operation RunCircuit() : Result[] {',
        `        use qubits = Qubit[${n}];`,
        '',
    ];

    for (const step of steps) {
        if (step.type === 'gate') {
            const g = step.gate?.toUpperCase() || '';
            const t0 = step.targets?.[0] ?? 0;
            const t1 = step.targets?.[1] ?? 1;
            const c0 = step.controls?.[0] ?? 0;
            const c1 = step.controls?.[1] ?? 1;
            const theta = (step.angle ?? 0).toFixed(6);

            switch (g) {
                case 'H':    lines.push(`        H(qubits[${t0}]);`); break;
                case 'X':    lines.push(`        X(qubits[${t0}]);`); break;
                case 'Y':    lines.push(`        Y(qubits[${t0}]);`); break;
                case 'Z':    lines.push(`        Z(qubits[${t0}]);`); break;
                case 'S':    lines.push(`        S(qubits[${t0}]);`); break;
                case 'T':    lines.push(`        T(qubits[${t0}]);`); break;
                case 'CNOT': case 'CX':  lines.push(`        CNOT(qubits[${c0}], qubits[${t0}]);`); break;
                case 'CZ':              lines.push(`        CZ(qubits[${c0}], qubits[${t0}]);`); break;
                case 'SWAP':            lines.push(`        SWAP(qubits[${t0}], qubits[${t1}]);`); break;
                case 'CCX': case 'TOFFOLI': lines.push(`        CCNOT(qubits[${c0}], qubits[${c1}], qubits[${t0}]);`); break;
                case 'RX':   lines.push(`        Rx(${theta}, qubits[${t0}]);`); break;
                case 'RY':   lines.push(`        Ry(${theta}, qubits[${t0}]);`); break;
                case 'RZ':   lines.push(`        Rz(${theta}, qubits[${t0}]);`); break;
                default: break;
            }
        }
    }

    lines.push(
        '',
        '        let results = MultiM(qubits);',
        '        ResetAll(qubits);',
        '        return results;',
        '    }',
        '}',
    );

    return lines.join('\n');
}

export function downloadText(filename, content, mimeType = 'text/plain') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
