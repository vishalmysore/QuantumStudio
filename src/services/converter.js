/**
 * QUANTUM ASSEMBLY CONVERTER (QASM 2.0)
 *
 * Bidirectional conversion between Step JSON and OpenQASM 2.0.
 * Supported gates: H, X, Y, Z, S, T, RX, RY, RZ, CNOT/CX, CZ, SWAP, CCX, CSWAP, CRZ
 */

export function buildQASM(steps) {
    if (!steps || steps.length === 0) return '';
    let qasm = 'OPENQASM 2.0;\ninclude "qelib1.inc";\n\n';

    const init = steps.find(s => s.type === 'init');
    const qubitCount = init ? init.qubits : 2;

    qasm += `qreg q[${qubitCount}];\n`;
    qasm += `creg c[${qubitCount}];\n\n`;

    steps.forEach(step => {
        if (step.type === 'gate') {
            const gate = step.gate?.toLowerCase() || 'h';
            const t0 = step.targets?.[0] ?? 0;
            const t1 = step.targets?.[1] ?? 1;
            const c0 = step.controls?.[0] ?? 0;
            const c1 = step.controls?.[1] ?? 1;

            switch (gate) {
                case 'cx': case 'cnot':
                    qasm += `cx q[${c0}], q[${t0}];\n`; break;
                case 'cz':
                    qasm += `cz q[${c0}], q[${t0}];\n`; break;
                case 'swap':
                    qasm += `swap q[${t0}], q[${t1}];\n`; break;
                case 'ccx': case 'toffoli':
                    qasm += `ccx q[${c0}], q[${c1}], q[${t0}];\n`; break;
                case 'cswap': case 'fredkin':
                    qasm += `cswap q[${c0}], q[${t0}], q[${t1}];\n`; break;
                case 'crz':
                    qasm += `crz(${step.angle ?? 0}) q[${c0}], q[${t0}];\n`; break;
                case 'rx': case 'ry': case 'rz':
                    if (step.angle !== undefined) {
                        qasm += `${gate}(${step.angle}) q[${t0}];\n`;
                    } else {
                        (step.targets || [0]).forEach(t => { qasm += `${gate}(0) q[${t}];\n`; });
                    }
                    break;
                default:
                    (step.targets || [0]).forEach(t => { qasm += `${gate} q[${t}];\n`; });
            }
        } else if (step.type === 'measure') {
            (step.targets || [0]).forEach(t => {
                qasm += `measure q[${t}] -> c[${t}];\n`;
            });
        }
    });

    return qasm;
}

export function parseQASM(qasm) {
    const steps = [];
    const lines = qasm.split('\n');
    let qubitCount = 0;

    const qregMatch = qasm.match(/qreg\s+q\[(\d+)\]/i);
    if (qregMatch) {
        qubitCount = parseInt(qregMatch[1]);
        steps.push({ type: 'init', qubits: qubitCount });
    }

    lines.forEach(line => {
        const clean = line.trim().toLowerCase().replace(/;$/, '');
        if (!clean || /^(openqasm|include|qreg|creg)/.test(clean)) return;

        // CX / CNOT
        let m = clean.match(/^c[xn](?:ot)?\s+q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'CNOT', controls: [+m[1]], targets: [+m[2]] }); return; }

        // CZ
        m = clean.match(/^cz\s+q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'CZ', controls: [+m[1]], targets: [+m[2]] }); return; }

        // SWAP
        m = clean.match(/^swap\s+q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'SWAP', targets: [+m[1], +m[2]] }); return; }

        // CCX (Toffoli)
        m = clean.match(/^ccx\s+q\[(\d+)\],\s*q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'CCX', controls: [+m[1], +m[2]], targets: [+m[3]] }); return; }

        // CSWAP (Fredkin)
        m = clean.match(/^cswap\s+q\[(\d+)\],\s*q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'CSWAP', controls: [+m[1]], targets: [+m[2], +m[3]] }); return; }

        // CRZ
        m = clean.match(/^crz\(([^)]+)\)\s+q\[(\d+)\],\s*q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: 'CRZ', controls: [+m[2]], targets: [+m[3]], angle: parseFloat(m[1]) }); return; }

        // RX / RY / RZ
        m = clean.match(/^(r[xyz])\(([^)]+)\)\s+q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: m[1].toUpperCase(), angle: parseFloat(m[2]), targets: [+m[3]] }); return; }

        // Single qubit gates: H, X, Y, Z, S, T
        m = clean.match(/^([hxyzst])\s+q\[(\d+)\]/);
        if (m) { steps.push({ type: 'gate', gate: m[1].toUpperCase(), targets: [+m[2]] }); return; }

        // Measure
        m = clean.match(/^measure\s+q\[(\d+)\]/);
        if (m) { steps.push({ type: 'measure', targets: [+m[1]] }); }
    });

    return steps;
}
