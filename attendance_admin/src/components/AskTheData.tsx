import React, { useState } from 'react';
import { MessageSquare, Sparkles, Send, BrainCircuit, ArrowRight, CornerDownLeft } from 'lucide-react';
import { adminFetch } from '../lib/api';

export default function AskTheData() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversation, setConversation] = useState<Array<{ role: 'user' | 'assistant'; text: string; category?: string; metrics?: any }>>([
    {
      role: 'assistant',
      text: 'Hello! I am your Attenda Telemetry Analyst. Ask me any operational, academic risk, or security integrity question about your live cohort data.',
    }
  ]);

  const presetChips = [
    'Students nearing 75% threshold',
    'Summarize security incidents from the last 30 days',
    'Face vs WebAuthn comparison (modality adoption)',
    'Stale token hotspots (sessions with verification rejections)',
  ];

  const handleAsk = async (questionText = query) => {
    if (!questionText.trim()) return;

    const userMessage = questionText.trim();
    setConversation((prev) => [...prev, { role: 'user', text: userMessage }]);
    setQuery('');
    setLoading(true);

    try {
      const res = await adminFetch('/admin/ask/', {
        method: 'POST',
        body: JSON.stringify({ query: userMessage })
      });

      const data = await res.json();
      if (res.ok) {
        setConversation((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.answer,
            category: data.category,
            metrics: data.metrics
          }
        ]);
      } else {
        setConversation((prev) => [
          ...prev,
          { role: 'assistant', text: `Error: ${data.error || 'Failed to analyze query'}` }
        ]);
      }
    } catch (e: any) {
      setConversation((prev) => [
        ...prev,
        { role: 'assistant', text: `Connection error: ${e.message}` }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              Ask The Data · AI Telemetry Analyst
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Execute conversational natural-language queries against live campus attendance telemetry
            </p>
          </div>
        </div>
      </div>

      {/* Preset Prompt Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 mr-1">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Suggested Inquiries:
        </span>
        {presetChips.map((chip, idx) => (
          <button
            key={idx}
            onClick={() => handleAsk(chip)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
          >
            {chip}
            <ArrowRight className="h-3 w-3 text-slate-500" />
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 min-h-[400px] flex flex-col justify-between">
        <div className="space-y-4 max-h-[460px] overflow-y-auto pr-2">
          {conversation.map((msg, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-2xl rounded-2xl p-4 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-none shadow-md'
                    : 'bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-none shadow-md'
                }`}
              >
                {msg.category && (
                  <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 mb-1 font-bold">
                    [Category: {msg.category}]
                  </div>
                )}
                <div>{msg.text}</div>

                {msg.metrics && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800 grid grid-cols-2 gap-2 text-[11px] font-mono">
                    {Object.entries(msg.metrics).map(([k, v]) => (
                      <div key={k} className="text-slate-400">
                        <span className="text-slate-500">{k}:</span> <span className="text-indigo-300 font-bold">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-2xl p-4 max-w-xs">
              <Sparkles className="h-4 w-4 animate-spin text-indigo-400" />
              Parsing telemetry metrics...
            </div>
          )}
        </div>

        {/* Freeform Query Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="mt-6 pt-4 border-t border-slate-800 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Which courses have attendance below statutory threshold this week?"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl transition-all cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
