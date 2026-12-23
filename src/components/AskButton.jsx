import { Sparkles } from 'lucide-react';
import { useAppState } from '../lib/store.js';
import { openAssistant } from './Assistant.jsx';

// A question for the planner chat, ready to send. Hidden until there's an API key,
// so it never leads to a dead end; the round button in the corner explains the setup.
export default function AskButton({ prompt, before, children = 'Ask your planner', small, disabled }) {
  const { apiKey } = useAppState().settings;
  if (!apiKey) return null;
  return <button className={`btn ghost ${small ? 'sm' : ''}`} disabled={disabled} onClick={() => { if (before) before(); openAssistant(prompt); }}><Sparkles size={small ? 14 : 15} /> {children}</button>;
}
