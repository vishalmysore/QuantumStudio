# ⚛️ Quantum Studio

**Quantum Studio** is an AI-powered, browser-based quantum circuit designer. It converts natural language prompts (e.g., *"Create a Bell state and measure it"*) into structured quantum logic and **OpenQASM 2.0** code, visualized with a custom animated canvas renderer.

![Quantum Studio Desktop](public/studio.png)

👉 **[Launch Quantum Studio Live](https://vishalmysore.github.io/QuantumStudio/)**

## 💡 Why Quantum Studio?

I built **Quantum Studio** because I wanted to learn quantum computing in a truly visual and intuitive way. In the next few years, quantum computing will be critical to solving some of our most complex problems, but the barrier to entry is often seen as too high. 

I wanted a laboratory where I could:
1.  **Use Natural Language:** No need to memorize complex syntax first—just talk to the AI.
2.  **Visualize Instantly:** See the logic turn into a circuit diagram in real-time.
3.  **Animate Logic:** Watch exactly how the gates are applied across qubits.
4.  **Export to QASM:** Turn high-level intent into industry-standard code (OpenQASM 2.0).

---

## 🚀 Key Features

- **Natural Language Parsing:** Uses OpenAI-compatible LLMs (like Nvidia NIM Nemotron) to interpret circuit intent.
- **OpenQASM 2.0 Compiler:** Automatically generates standard quantum assembly code.
- **Animated Visualization:** A custom canvas-based circuit diagram with gate-by-gate animation.
- **CORS-Safe Architecture:** Includes a Cloudflare Worker proxy to securely bypass browser CORS restrictions when calling external LLM APIs from the frontend.
- **Privacy First:** API keys are stored only in your local browser's `localStorage`.

## 🛡️ Q-Day demo ([live](https://vishalmysore.github.io/QuantumStudio/qday.html))

A companion page, linked from the Studio header, that explains why quantum computers threaten today's encryption, in three acts:

1. **Why quantum breaks RSA**: an exact simulation of Shor's period-finding circuit factoring 15, 21, 33 or 35, next to your browser factoring toy RSA keys classically.
2. **Harvest now, decrypt later**: Alice and Bob exchange a secret while Eve records every byte. Jump to Q-Day: the classical session is decrypted, but the hybrid DH + ML-KEM-768 session (real FIPS 203 via `@noble/post-quantum`) is not. Includes a Q-Day clock (Mosca's rule) and measured key and signature sizes.
3. **QuantumSafe Scout**: scans a public GitHub repo (or a built-in sample) for RSA, ECDSA, ECDH/X25519, DH, legacy TLS and weak symmetric crypto. It maps each service to its crypto and the data that crypto protects, ranks findings against the Q-Day clock, answers questions from the graph plus NIST/NSA guidance, and writes suggested patches (JDK 24 ML-KEM/ML-DSA, Go 1.24 `crypto/mlkem`, noble, liboqs, nginx `X25519MLKEM768`).

It is plain JavaScript in `src/qday/` (entry `qday.html`) and needs no model download. Scout is a read-only inventory tool.

## 🛠️ Getting Started

### 1. Online Access (Recommended)
The app is pre-configured with a serverless proxy and ready to use at:
**[https://vishalmysore.github.io/QuantumStudio/](https://vishalmysore.github.io/QuantumStudio/)**

### 2. Local Development
```bash
# Install dependencies
npm install

# Start the dev server
npm run dev
```

## 🔐 Security & Proxying
For production use on GitHub Pages, many APIs (like Nvidia) block direct browser requests via CORS. 

- This repository includes a `cloudflare-worker.js` script to handle secure proxying.
- The live app is pre-configured to use the official **Quantum Studio Proxy** for seamless access.

## 📜 License
This project is licensed under the **MIT License**. See the `LICENSE` file for details.

---
Built with ❤️ by Vishal Mysore for the Quantum AI community.
