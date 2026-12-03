import { useState } from 'react';
import { Zap, Cpu, ShieldAlert } from 'lucide-react';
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {modelReady && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--success)' }}>
              <Cpu size={15} /> Local AI — no API key
            </div>
          )}
          <a
            href={`${import.meta.env.BASE_URL}qday.html`}
            title="Why quantum computers threaten today's encryption, and how to migrate"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: 'var(--text-primary, #fff)', textDecoration: 'none', border: '1px solid var(--panel-border)', borderRadius: '999px', padding: '5px 12px' }}
          >
            <ShieldAlert size={15} /> Q-Day demo
          </a>
        </div>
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
