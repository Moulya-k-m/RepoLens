import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Trash2,
  FileCode,
  AlertCircle,
  Loader2,
  Bot,
  User,
} from 'lucide-react';
import { api } from '../../services/api';
import { AIStatus, ChatMessageItem } from '../../types/api';

interface AIAssistantProps {
  repositoryId: number;
  repositoryName: string;
  activeFilePath?: string | null;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
  onOpenFileByPath: (path: string, line?: number) => void;
}

const SUGGESTED_QUESTIONS = [
  'What does this project do?',
  'Explain the architecture',
  'Where does execution begin?',
  'Which files should I understand first?',
  'How can I contribute to this repository?',
];

export const AIAssistant: React.FC<AIAssistantProps> = ({
  repositoryId,
  repositoryName,
  activeFilePath,
  pendingPrompt,
  onConsumePendingPrompt,
  onOpenFileByPath,
}) => {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([api.getAIStatus(), api.getChatHistory(repositoryId)])
      .then(([statusData, historyData]) => {
        if (!mounted) return;
        setAiStatus(statusData);
        setMessages(historyData);
      })
      .catch(() => {
        // Ignore silent history fetch error
      });
    return () => {
      mounted = false;
    };
  }, [repositoryId]);

  useEffect(() => {
    if (pendingPrompt) {
      handleAsk(pendingPrompt);
      onConsumePendingPrompt && onConsumePendingPrompt();
    }
  }, [pendingPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleAsk = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSending) return;

    setError(null);
    setInput('');
    const optimisticUser: ChatMessageItem = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      llm_configured: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setIsSending(true);

    try {
      const res = await api.askAssistant(repositoryId, trimmed, activeFilePath);
      if (res.notice) setNotice(res.notice);
      const assistantMsg: ChatMessageItem = {
        id: res.id,
        role: 'assistant',
        content: res.answer,
        references: res.references,
        llm_configured: res.llm_configured,
        created_at: res.created_at,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setError(err?.message || 'Failed to get response from assistant.');
    } finally {
      setIsSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearChatHistory(repositoryId);
      setMessages([]);
      setNotice(null);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to clear chat history.');
    }
  };

  const renderInlineFormatting = (text: string) => {
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return tokens.map((part, idx) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={idx}
            className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={idx} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        return (
          <em key={idx} className="italic text-slate-300">
            {part.slice(1, -1)}
          </em>
        );
      }
      return part;
    });
  };

  const renderMessageContent = (content: string) => {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBuffer: string[] = [];

    lines.forEach((line, i) => {
      if (line.trim().startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeBuffer = [];
        } else {
          inCodeBlock = false;
          elements.push(
            <pre
              key={`code-${i}`}
              className="my-2 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px] text-slate-200"
            >
              {codeBuffer.join('\n')}
            </pre>
          );
          codeBuffer = [];
        }
        return;
      }

      if (inCodeBlock) {
        codeBuffer.push(line);
        return;
      }

      if (line.startsWith('### ')) {
        elements.push(
          <h4 key={i} className="mt-2 mb-1 text-sm font-bold text-cyan-300">
            {renderInlineFormatting(line.replace('### ', ''))}
          </h4>
        );
      } else if (line.startsWith('#### ')) {
        elements.push(
          <h5 key={i} className="mt-2 mb-1 text-xs font-bold text-purple-300 font-mono">
            {renderInlineFormatting(line.replace('#### ', ''))}
          </h5>
        );
      } else if (line.startsWith('> ')) {
        elements.push(
          <blockquote key={i} className="my-1 border-l-2 border-purple-500/60 pl-3 text-slate-300 italic">
            {renderInlineFormatting(line.replace('> ', ''))}
          </blockquote>
        );
      } else if (line.trim().startsWith('- ')) {
        elements.push(
          <div key={i} className="flex items-start gap-2 pl-2 leading-relaxed">
            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-purple-400 flex-shrink-0" />
            <span>{renderInlineFormatting(line.trim().slice(2))}</span>
          </div>
        );
      } else {
        elements.push(
          <p key={i} className="min-h-[10px] leading-relaxed">
            {renderInlineFormatting(line)}
          </p>
        );
      }
    });

    return elements;
  };

  return (
    <div className="flex h-[640px] flex-col rounded-2xl border border-slate-800 bg-slate-900/60 shadow-2xl backdrop-blur-md overflow-hidden">
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600/30 to-cyan-500/30 border border-purple-500/30">
            <Sparkles className="h-4 w-4 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">AI Repository Assistant</h3>
            <p className="text-xs text-slate-400">
              Grounded Q&A for <span className="font-mono text-slate-200">{repositoryName}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {aiStatus && (
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                aiStatus.llm_configured
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {aiStatus.llm_configured
                ? `LLM Active: ${aiStatus.provider} (${aiStatus.model})`
                : 'Static Grounded Mode (No LLM Key)'}
            </span>
          )}

          {messages.length > 0 && (
            <button
              onClick={handleClear}
              className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Config Notice Banner */}
      {(notice || (aiStatus && !aiStatus.llm_configured)) && (
        <div className="flex items-start gap-2.5 border-b border-amber-500/20 bg-amber-950/20 px-5 py-2.5 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 flex-shrink-0 text-amber-400 mt-0.5" />
          <span>
            {notice ||
              'GEMINI_API_KEY is not configured on the backend. Answers are generated directly from retrieved AST symbols, dependency graphs, and source files without fabrication.'}
          </span>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center max-w-xl mx-auto">
            <Bot className="h-10 w-10 text-purple-400 mb-3" />
            <h4 className="text-sm font-semibold text-white">Ask anything about {repositoryName}</h4>
            <p className="mt-1 text-xs text-slate-400">
              Every response is grounded in actual analyzed files, AST symbols, and import relationships with clickable source citations.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => handleAsk(q)}
                  className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs text-slate-300 hover:border-purple-500/60 hover:text-white transition-colors"
                >
                  {q}
                </button>
              ))}
              {activeFilePath && (
                <button
                  onClick={() => handleAsk(`What is the purpose of ${activeFilePath}?`)}
                  className="rounded-xl border border-cyan-500/40 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-300 hover:border-cyan-400 transition-colors"
                >
                  What is the purpose of {activeFilePath.split('/').pop()}?
                </button>
              )}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-purple-600/20 border border-purple-500/30 text-purple-300">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-purple-600/30 to-indigo-600/30 border border-purple-500/30 text-white'
                    : 'bg-slate-950/80 border border-slate-800 text-slate-200 space-y-2'
                }`}
              >
                <div className="space-y-1">{renderMessageContent(msg.content)}</div>

                {msg.references && msg.references.length > 0 && (
                  <div className="mt-3 border-t border-slate-800 pt-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                      Grounded Sources
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.references.map((ref, idx) => (
                        <button
                          key={`${ref.file_path}-${idx}`}
                          onClick={() => onOpenFileByPath(ref.file_path, ref.line_number || undefined)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono text-[10px] text-cyan-300 hover:border-cyan-500/50 hover:text-white transition-colors"
                          title={ref.reason || ref.file_path}
                        >
                          <FileCode className="h-3 w-3 text-purple-400" />
                          <span>{ref.file_path}</span>
                          {ref.line_number && <span className="text-slate-500">:L{ref.line_number}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-600/20 border border-purple-500/30">
              <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
            </div>
            <span>Retrieving repository context and generating grounded answer...</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(input);
        }}
        className="border-t border-slate-800 bg-slate-900/90 p-3.5"
      >
        <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950 px-3 py-1.5 focus-within:border-purple-500">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about architecture, entry points, modules, or functions..."
            className="flex-1 bg-transparent py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
            disabled={isSending}
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Ask</span>
          </button>
        </div>
      </form>
    </div>
  );
};
