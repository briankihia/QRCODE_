'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { apiRequest, endpoints } from '@/lib/api';
import { toast } from 'sonner';
import { Sparkles, Send, HelpCircle, Bot, Database } from 'lucide-react';

interface AskResponse {
  query: string;
  category: string;
  answer: string;
  metrics: Record<string, any>;
}

export default function AskTheData() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskResponse | null>(null);

  const sampleQueries = [
    "Which students are below the 75% attendance threshold?",
    "Summarize security incidents and device mismatches",
    "What is the biometric adoption split between Face and Fingerprint?",
    "How many teaching hours have been recovered this semester?"
  ];

  const handleAsk = async (textToAsk?: string) => {
    const q = textToAsk || query;
    if (!q.trim()) return;

    try {
      setLoading(true);
      const res = await apiRequest<AskResponse>(endpoints.adminAsk, {
        method: 'POST',
        body: JSON.stringify({ query: q })
      });
      setResponse(res);
      if (textToAsk) setQuery(textToAsk);
    } catch (err: any) {
      toast.error(err.message || 'Failed to query telemetry engine');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Card className="border shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary/10 rounded-lg text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold">Ask The Data (Conversational Telemetry)</CardTitle>
              <CardDescription className="text-xs">
                Query attendance compliance, security incidents, or biometric adoption in natural language
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={e => {
              e.preventDefault();
              handleAsk();
            }}
            className="flex gap-2"
          >
            <Input
              placeholder="e.g. Which courses have low attendance or who is at risk of disqualification?"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="text-xs h-10"
              disabled={loading}
            />
            <Button
              type="submit"
              disabled={loading || !query.trim()}
              className="h-10 px-4 flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? 'Analyzing...' : 'Ask'}
            </Button>
          </form>

          {/* Quick Prompts */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
              <HelpCircle className="h-3 w-3" /> Recommended Queries:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {sampleQueries.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAsk(sample)}
                  className="text-[11px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md transition-colors text-left"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Answer Container */}
      {response && (
        <Card className="border shadow-md animate-in fade-in-50 duration-300">
          <CardHeader className="pb-3 border-b bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Telemetry Response
                </span>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {response.category}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg text-xs leading-relaxed text-slate-800 dark:text-slate-200">
              {response.answer}
            </div>

            {/* Metrics Snapshot */}
            {Object.keys(response.metrics).length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                  <Database className="h-3 w-3" /> Underlying Audit Metrics:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(response.metrics).map(([key, val]) => (
                    <div key={key} className="p-2.5 bg-slate-50 dark:bg-slate-900 border rounded-md">
                      <span className="text-[10px] text-muted-foreground uppercase block font-medium">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {typeof val === 'number' && key.includes('usd') ? `$${val.toLocaleString()}` : String(val)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
