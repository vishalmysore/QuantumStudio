import { useState } from 'react';
import { Zap, Cpu } from 'lucide-react';
import Workspace from './components/Workspace';
import SetupScreen from './components/SetupScreen';

export default function App() {
  const [modelReady, setModelReady] = useState(false);

  return (
    <div className="app-container" style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <header className="glass-panel" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px 24px',
        margin: '16px',
        borderBottom: '1px solid var(--panel-border)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: 'var(--accent-gradient)', padding: '8px', borderRadius: '8px', display: 'flex' }}>
            <Zap size={24} color="white" />
          </div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Quantum <span className="text-gradient">Studio</span></h1>
        </div>
        {modelReady && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--success)' }}>
            <Cpu size={15} /> Local AI — no API key
          </div>
        )}
      </header>

      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: '0 16px 16px' }}>
        {!modelReady ? (
          <SetupScreen onReady={() => setModelReady(true)} />
        ) : (
          <Workspace />
        )}
      </main>
    </div>
  );
}
