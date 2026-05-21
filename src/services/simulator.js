/**
 * FULL STATEVECTOR QUANTUM SIMULATOR
 * Tracks complete 2^n state for multi-qubit circuits.
 * Supports: H, X, Y, Z, S, T, RX, RY, RZ, CNOT, CZ, SWAP, CCX, CSWAP, CRZ
 */

const SQ2 = 1 / Math.sqrt(2);

function cadd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function cmul(a, b) { return [a[0]*b[0] - a[1]*b[1], a[0]*b[1] + a[1]*b[0]]; }
function cconj(a) { return [a[0], -a[1]]; }
function cmag2(a) { return a[0]*a[0] + a[1]*a[1]; }
function cneg(a) { return [-a[0], -a[1]]; }

// Qubit k in n-qubit system occupies bit position (n-1-k) in state index
function bp(n, k) { return n - 1 - k; }

// Apply 2x2 gate matrix [[m00,m01],[m10,m11]] to qubit q
function applyGate1(state, n, q, mat) {
    const b = bp(n, q);
    const next = state.map(s => [s[0], s[1]]);
    for (let i = 0; i < (1 << n); i++) {
        if ((i >> b) & 1) continue;
        const j = i | (1 << b);
        const a0 = state[i], a1 = state[j];
        next[i] = cadd(cmul(mat[0][0], a0), cmul(mat[0][1], a1));
        next[j] = cadd(cmul(mat[1][0], a0), cmul(mat[1][1], a1));
    }
    return next;
}

function applyCNOT(state, n, ctrl, tgt) {
    const cb = bp(n, ctrl), tb = bp(n, tgt);
    const next = state.map(s => [s[0], s[1]]);
    for (let i = 0; i < (1 << n); i++) {
        if (!((i >> cb) & 1) || ((i >> tb) & 1)) continue;
        const j = i | (1 << tb);
        next[i] = state[j]; next[j] = state[i];
    }
    return next;
}

function applyCZ(state, n, ctrl, tgt) {
    const cb = bp(n, ctrl), tb = bp(n, tgt);
    return state.map((amp, i) =>
        ((i >> cb) & 1) && ((i >> tb) & 1) ? cneg(amp) : [amp[0], amp[1]]
    );
}

function applySWAP(state, n, q1, q2) {
    const b1 = bp(n, q1), b2 = bp(n, q2);
    const next = state.map(s => [s[0], s[1]]);
    for (let i = 0; i < (1 << n); i++) {
        const v1 = (i >> b1) & 1, v2 = (i >> b2) & 1;
        if (v1 !== 1 || v2 !== 0) continue;
        const j = (i & ~(1 << b1)) | (1 << b2);
        next[i] = state[j]; next[j] = state[i];
    }
    return next;
}

function applyToffoli(state, n, c1, c2, tgt) {
    const b1 = bp(n, c1), b2 = bp(n, c2), bt = bp(n, tgt);
    const next = state.map(s => [s[0], s[1]]);
    for (let i = 0; i < (1 << n); i++) {
        if (!((i >> b1) & 1) || !((i >> b2) & 1) || ((i >> bt) & 1)) continue;
        const j = i | (1 << bt);
        next[i] = state[j]; next[j] = state[i];
    }
    return next;
}

function applyFredkin(state, n, ctrl, t1, t2) {
    const cb = bp(n, ctrl), b1 = bp(n, t1), b2 = bp(n, t2);
    const next = state.map(s => [s[0], s[1]]);
    for (let i = 0; i < (1 << n); i++) {
        if (!((i >> cb) & 1)) continue;
        const v1 = (i >> b1) & 1, v2 = (i >> b2) & 1;
        if (v1 !== 1 || v2 !== 0) continue;
        const j = (i & ~(1 << b1)) | (1 << b2);
        next[i] = state[j]; next[j] = state[i];
    }
    return next;
}

// CRZ: diagonal phase gate — ctrl=1 applies e^{±iθ/2} based on target bit
function applyCRZ(state, n, ctrl, tgt, theta) {
    const cb = bp(n, ctrl), tb = bp(n, tgt);
    return state.map((amp, i) => {
        if (!((i >> cb) & 1)) return [amp[0], amp[1]];
        const phi = ((i >> tb) & 1) ? theta / 2 : -theta / 2;
        const [cs, sn] = [Math.cos(phi), Math.sin(phi)];
        return [amp[0]*cs - amp[1]*sn, amp[0]*sn + amp[1]*cs];
    });
}

// Gate matrices
const H_MAT  = [[[SQ2,0],[SQ2,0]], [[SQ2,0],[-SQ2,0]]];
const X_MAT  = [[[0,0],[1,0]], [[1,0],[0,0]]];
const Y_MAT  = [[[0,0],[0,-1]], [[0,1],[0,0]]];
const Z_MAT  = [[[1,0],[0,0]], [[0,0],[-1,0]]];
const S_MAT  = [[[1,0],[0,0]], [[0,0],[0,1]]];
const T_MAT  = [[[1,0],[0,0]], [[0,0],[SQ2,SQ2]]];

function rxMat(t) {
    const [c, s] = [Math.cos(t/2), Math.sin(t/2)];
    return [[[c,0],[0,-s]], [[0,-s],[c,0]]];
}
function ryMat(t) {
    const [c, s] = [Math.cos(t/2), Math.sin(t/2)];
    return [[[c,0],[-s,0]], [[s,0],[c,0]]];
}
function rzMat(t) {
    const [c, s] = [Math.cos(t/2), Math.sin(t/2)];
    return [[[c,-s],[0,0]], [[0,0],[c,s]]];
}

export function simulateStatevector(steps) {
    if (!steps || steps.length === 0) return { probabilities: [1], stateVector: [[1,0]], numQubits: 1 };

    const init = steps.find(s => s.type === 'init');
    const n = Math.max(1, init ? init.qubits : 2);

    let state = new Array(1 << n).fill(null).map((_, i) => i === 0 ? [1, 0] : [0, 0]);

    for (const step of steps) {
        if (step.type !== 'gate') continue;
        const g = step.gate;
        const t0 = step.targets?.[0] ?? 0;
        const t1 = step.targets?.[1] ?? 1;
        const c0 = step.controls?.[0] ?? 0;
        const c1 = step.controls?.[1] ?? 1;
        const theta = step.angle ?? step.params ?? 0;

        switch (g) {
            case 'H':    state = applyGate1(state, n, t0, H_MAT); break;
            case 'X':    state = applyGate1(state, n, t0, X_MAT); break;
            case 'Y':    state = applyGate1(state, n, t0, Y_MAT); break;
            case 'Z':    state = applyGate1(state, n, t0, Z_MAT); break;
            case 'S':    state = applyGate1(state, n, t0, S_MAT); break;
            case 'T':    state = applyGate1(state, n, t0, T_MAT); break;
            case 'RX':   state = applyGate1(state, n, t0, rxMat(theta)); break;
            case 'RY':   state = applyGate1(state, n, t0, ryMat(theta)); break;
            case 'RZ':   state = applyGate1(state, n, t0, rzMat(theta)); break;
            case 'CNOT': case 'CX': state = applyCNOT(state, n, c0, t0); break;
            case 'CZ':   state = applyCZ(state, n, c0, t0); break;
            case 'SWAP': state = applySWAP(state, n, t0, t1); break;
            case 'CCX':  case 'TOFFOLI': state = applyToffoli(state, n, c0, c1, t0); break;
            case 'CSWAP': case 'FREDKIN': state = applyFredkin(state, n, c0, t0, t1); break;
            case 'CRZ':  state = applyCRZ(state, n, c0, t0, theta); break;
            default: break;
        }
    }

    const probabilities = state.map(s => cmag2(s));
    return { probabilities, stateVector: state, numQubits: n };
}

// Compute Bloch coordinates for qubit k via reduced density matrix
export function getBlochCoords(stateVector, n, qubitIndex) {
    const b = bp(n, qubitIndex);
    let rho00 = 0, rho11 = 0, rho01re = 0, rho01im = 0;

    for (let i = 0; i < (1 << n); i++) {
        if ((i >> b) & 1) continue;
        const j = i | (1 << b);
        const si = stateVector[i], sj = stateVector[j];
        rho00 += cmag2(si);
        rho11 += cmag2(sj);
        // rho01 = si * conj(sj)
        rho01re += si[0]*sj[0] + si[1]*sj[1];
        rho01im += si[1]*sj[0] - si[0]*sj[1];
    }

    return { x: 2*rho01re, y: 2*rho01im, z: rho00 - rho11, rho00, rho11 };
}

// Legacy wrapper — keeps backward compat with BlochSphere display
export function simulateQubit(steps, qubitIndex = 0) {
    const { stateVector, numQubits } = simulateStatevector(steps);
    const { x, y, z, rho00, rho11 } = getBlochCoords(stateVector, numQubits, qubitIndex);
    return { x, y, z, state: { alpha: [Math.sqrt(rho00), 0], beta: [Math.sqrt(rho11), 0] } };
}
