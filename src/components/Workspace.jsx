import { useState } from 'react';
import InputPanel from './panels/InputPanel';
import ExplanationPanel from './panels/ExplanationPanel';
import VisualizerPanel from './panels/VisualizerPanel';
import { parseCircuitPrompt } from '../services/llm';
import { buildQASM, parseQASM } from '../services/converter';
import { detectHardcodedAlgorithm, generateAlgorithm } from '../services/hardcodedAlgorithms';

export default function Workspace({ apiKey, endpoint, model, useProxy }) {
    const [steps, setSteps] = useState([]);
    const [explanation, setExplanation] = useState('');
    const [qasm, setQasm] = useState('');
    const [error, setError] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const handleGenerate = async (prompt) => {
        setIsGenerating(true);
        setError(null);
        try {
            const algoConfig = detectHardcodedAlgorithm(prompt);
            let parsedSteps, parsedExplanation;

            if (algoConfig) {
                const result = generateAlgorithm(algoConfig);
                parsedSteps = result.steps;
                parsedExplanation = result.explanation;
            } else {
                const result = await parseCircuitPrompt(prompt, apiKey, endpoint, model, useProxy);
                parsedSteps = result.steps;
                parsedExplanation = result.explanation;
            }

            setSteps(parsedSteps);
            setExplanation(parsedExplanation);
            setQasm(buildQASM(parsedSteps));
        } catch (err) {
            console.error(err);
            setError(err.message);
            setSteps([]); setExplanation(''); setQasm('');
        } finally {
            setIsGenerating(false);
        }
    };

    const handleQasmChange = (newQasm) => {
        setQasm(newQasm);
        try {
            const newSteps = parseQASM(newQasm);
            if (newSteps && newSteps.length > 0) {
                setSteps(newSteps);
                setExplanation('Manually edited QASM — diagram, Bloch sphere, and probabilities updated.');
            }
        } catch (e) {
            console.warn('Invalid QASM edit ignored', e);
        }
    };

    return (
        <div className="workspace-grid">
            <InputPanel onGenerate={handleGenerate} isGenerating={isGenerating} />
            <ExplanationPanel steps={steps} explanation={explanation} error={error} />
            <VisualizerPanel qasm={qasm} steps={steps} isGenerating={isGenerating} onQasmChange={handleQasmChange} />
        </div>
    );
}
