import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Terminal,
  ArrowUpRight,
  Bot,
  User,
  ChevronDown,
  ChevronRight,
  PlusCircle,
  MessageSquare,
  Cpu,
  Mic,
  MicOff,
  ShieldCheck,
  Languages,
} from 'lucide-react';
import { apiService } from '../services/api';
import type { BackendStatus, ChatMessage, ChatThread, SuggestedPrompt, ToolExecution } from '../types';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { formatTime } from '../utils/formatters';
import { useUser } from '../context/UserContext';
import { useToast } from '../context/ToastContext';
import { useVoiceInput } from '../hooks/useVoiceInput';

const DEFAULT_THREAD = 'th_daily_brief';

const toolBadge = (status: ToolExecution['status']) =>
  status === 'completed' ? 'success' : status === 'failed' ? 'critical' : 'warning';

/** Plain text → paragraphs and line breaks; **bold** is supported. */
function FormattedText({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-wrap">
          {para.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith('**') && part.endsWith('**') ? <strong key={j}>{part.slice(2, -2)}</strong> : part
          )}
        </p>
      ))}
    </div>
  );
}

function needsApproval(msg: ChatMessage): boolean {
  return Boolean(msg.toolsExecuted?.some((t) => t.output?.needs_approval));
}

export const AssistantPage: React.FC = () => {
  const { profile } = useUser();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(DEFAULT_THREAD);
  const [suggestedPrompts, setSuggestedPrompts] = useState<SuggestedPrompt[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [language, setLanguage] = useState<'en' | 'hi'>(profile.preferredLanguage === 'hi' ? 'hi' : 'en');
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const initialPromptHandled = useRef(false);
  const sendingRef = useRef(false);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sendingRef.current) return;
      sendingRef.current = true;
      setInputMessage('');
      setIsThinking(true);
      // Show the user's message right away.
      setMessages((prev) => [
        ...prev,
        { id: `pending_${Date.now()}`, role: 'user', content: trimmed, createdAt: new Date().toISOString() },
      ]);
      try {
        const reply = await apiService.sendMessage(activeThreadId, trimmed, language);
        const [updated, threadList] = await Promise.all([
          apiService.getChatMessages(activeThreadId),
          apiService.getChatThreads(),
        ]);
        setMessages(updated);
        setThreads(threadList);
        if (needsApproval(reply)) {
          toast({ title: 'Approval needed', description: 'Nothing has been done yet. Review it on the Approvals page.', type: 'warning' });
        }
      } catch (err) {
        console.error('Failed to send message', err);
        toast({
          title: 'Could not reach the assistant',
          description: err instanceof Error ? err.message : undefined,
          type: 'critical',
        });
        setMessages(await apiService.getChatMessages(activeThreadId).catch(() => []));
        setInputMessage(trimmed);
      } finally {
        sendingRef.current = false;
        setIsThinking(false);
      }
    },
    [activeThreadId, language, toast]
  );

  // Load thread data.
  useEffect(() => {
    let active = true;
    Promise.all([
      apiService.getChatThreads(),
      apiService.getChatMessages(activeThreadId),
      apiService.getSuggestedPrompts(),
    ])
      .then(([threadsData, msgsData, promptsData]) => {
        if (!active) return;
        setThreads(threadsData);
        setMessages(msgsData);
        setSuggestedPrompts(promptsData);
      })
      .catch((err) => console.error('Failed to load chat data', err));
    return () => {
      active = false;
    };
  }, [activeThreadId]);

  useEffect(() => {
    apiService.getStatus().then(setStatus).catch(() => undefined);
  }, []);

  // A prompt sent from the command palette: send it exactly once, then clear it
  // from history so a refresh or StrictMode re-run does not send it again.
  useEffect(() => {
    const initialPrompt = (location.state as { initialPrompt?: string } | null)?.initialPrompt;
    if (!initialPrompt || initialPromptHandled.current) return;
    initialPromptHandled.current = true;
    navigate(location.pathname, { replace: true, state: null });
    send(initialPrompt);
  }, [location.state, location.pathname, navigate, send]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const voice = useVoiceInput(
    (text) => {
      setInputMessage(text);
      toast({ title: 'Voice input (demo stub)', description: 'Speech-to-text returns sample text for now.', type: 'info' });
    },
    (message) => toast({ title: 'Voice input failed', description: message, type: 'critical' })
  );

  const handleNewThread = async () => {
    const thread = await apiService.createThread();
    setThreads(await apiService.getChatThreads());
    setActiveThreadId(thread.id);
  };

  const connectionText =
    status?.mode === 'backend'
      ? status.reachable
        ? `Connected to backend${status.llm === 'gemini' ? ' · Gemini rewrite on' : ' · template answers'}`
        : 'Backend offline — start it with: uvicorn main:app --reload'
      : 'Sample data: mail, calendar, bills, refunds, licence form';

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col lg:flex-row gap-4 overflow-hidden">
      {/* Threads */}
      <aside className="hidden lg:flex w-72 flex-col rounded-2xl border p-3.5 bg-white border-slate-200/90 shadow-sm dark:bg-slate-900/60 dark:border-slate-800/80 dark:backdrop-blur-md">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 px-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Conversations</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-indigo-600 dark:text-indigo-400"
            onClick={handleNewThread}
          >
            <PlusCircle className="w-3.5 h-3.5 mr-1" />
            New
          </Button>
        </div>

        <nav className="mt-3 flex-1 overflow-y-auto space-y-1.5 pr-1" aria-label="Conversations">
          {threads.map((thread) => {
            const isActive = activeThreadId === thread.id;
            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => setActiveThreadId(thread.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-900 font-semibold dark:bg-slate-800 dark:text-white dark:border-slate-700'
                    : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs truncate">{thread.title}</span>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">{formatTime(thread.updatedAt)}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{thread.lastMessageSnippet}</p>
              </button>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 px-2">
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3 h-3 text-indigo-500" /> Keyword router + agents
            </span>
            <Badge variant={status?.mode === 'backend' && !status.reachable ? 'critical' : 'indigo'} size="sm">
              {status?.mode === 'backend' ? (status.reachable ? 'Backend' : 'Offline') : 'Mock'}
            </Badge>
          </div>
        </div>
      </aside>

      {/* Chat */}
      <section className="flex flex-1 flex-col rounded-3xl border overflow-hidden bg-white border-slate-200/90 shadow-sm dark:bg-slate-900/60 dark:border-slate-800/80 dark:backdrop-blur-md">
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-400 dark:border-indigo-500/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight">Personal Chief of Staff</h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{connectionText}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-0.5" role="group" aria-label="Reply language">
            <Languages className="w-3.5 h-3.5 text-slate-400 mx-1" />
            {(['en', 'hi'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                aria-pressed={language === lang}
                onClick={() => setLanguage(lang)}
                title={lang === 'hi' ? 'Hindi replies need the backend with a Gemini key' : 'English replies'}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  language === lang ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {lang === 'en' ? 'EN' : 'हिंदी'}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6" aria-live="polite">
          {messages.length === 0 && !isThinking && (
            <div className="text-center text-xs text-slate-400 py-12">
              Ask about mail, meetings, bills, refunds or the licence form. Try a suggestion below.
            </div>
          )}
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            if (msg.role === 'system') {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] bg-slate-100 border border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700/60 dark:text-slate-400">
                    <Terminal className="w-3 h-3 text-indigo-500" />
                    <span>{msg.content}</span>
                  </div>
                </div>
              );
            }
            return (
              <div key={msg.id} className={`flex gap-3 sm:gap-4 ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 dark:bg-indigo-950 dark:border-indigo-500/40 dark:text-indigo-400 mt-1">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div className={`flex flex-col max-w-[85%] sm:max-w-[75%] space-y-2 ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-br-xs shadow-sm shadow-indigo-600/20'
                        : 'bg-slate-50 border border-slate-200/90 text-slate-800 rounded-bl-xs dark:bg-slate-800/90 dark:border-slate-700/70 dark:text-slate-100'
                    }`}
                  >
                    <FormattedText text={msg.content} />
                  </div>

                  {!isUser && needsApproval(msg) && (
                    <Link
                      to="/approvals"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Approval needed → Review
                    </Link>
                  )}

                  {!isUser && msg.toolsExecuted && msg.toolsExecuted.length > 0 && (
                    <div className="w-full space-y-1.5 pt-1">
                      {msg.toolsExecuted.map((tool, tIdx) => {
                        const toolKey = `${msg.id}_tool_${tIdx}`;
                        const isExpanded = expandedTools[toolKey];
                        return (
                          <div key={toolKey} className="rounded-xl border text-[11px] overflow-hidden bg-white border-slate-200 dark:bg-slate-900/90 dark:border-slate-800">
                            <button
                              type="button"
                              aria-expanded={Boolean(isExpanded)}
                              onClick={() => setExpandedTools((prev) => ({ ...prev, [toolKey]: !prev[toolKey] }))}
                              className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Terminal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                <span className="font-mono text-indigo-700 dark:text-indigo-300 font-medium truncate">{tool.toolName}</span>
                                <Badge variant={toolBadge(tool.status)} size="sm">
                                  {tool.status}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2 text-slate-400 font-mono text-[10px]">
                                {tool.durationMs !== undefined && <span>{tool.durationMs}ms</span>}
                                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </div>
                            </button>
                            {isExpanded && (
                              <div className="p-3 border-t font-mono text-[10px] space-y-2 bg-slate-50 border-slate-200 dark:bg-slate-950 dark:border-slate-800/80">
                                {tool.input && (
                                  <pre className="text-slate-700 dark:text-slate-300 overflow-x-auto p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                    {JSON.stringify(tool.input, null, 2)}
                                  </pre>
                                )}
                                {tool.output && (
                                  <pre className="text-emerald-700 dark:text-emerald-300 overflow-x-auto p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                    {JSON.stringify(tool.output, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <span className="text-[10px] text-slate-400 font-mono px-1">{formatTime(msg.createdAt)}</span>
                </div>
                {isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 border border-slate-300 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 mt-1">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {isThinking && (
            <div className="flex gap-3 items-center text-xs" role="status">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 dark:bg-indigo-950 dark:border-indigo-500/40 dark:text-indigo-400">
                <Sparkles className="w-4 h-4 animate-spin" />
              </div>
              <div className="flex items-center gap-2 p-3 rounded-2xl border bg-slate-50 border-slate-200 dark:bg-slate-800/80 dark:border-slate-700/60">
                <span className="h-2 w-2 rounded-full bg-indigo-500 animate-ping" />
                <span className="font-mono text-xs text-indigo-700 dark:text-indigo-300">Thinking…</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">Try:</span>
            {suggestedPrompts.map((sug) => (
              <button
                key={sug.id}
                type="button"
                disabled={isThinking}
                onClick={() => send(sug.prompt)}
                className="shrink-0 px-3 py-1 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 bg-white text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700/60"
              >
                <span>{sug.title}</span>
                <ArrowUpRight className="w-3 h-3 text-slate-400" />
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950/80">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(inputMessage);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <label htmlFor="assistant-input" className="sr-only">
                Message
              </label>
              <input
                id="assistant-input"
                type="text"
                value={inputMessage}
                maxLength={2000}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder={language === 'hi' ? 'पूछें: बिजली का बिल कितना है?' : "Ask: 'pay the electricity bill', 'today's meetings'…"}
                className="w-full rounded-2xl border px-4 py-3 pr-12 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 bg-slate-50 border-slate-300/80 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
                disabled={isThinking}
              />
              <button
                type="button"
                onClick={voice.toggle}
                aria-label={voice.listening ? 'Stop voice input' : 'Start voice input'}
                title={voice.listening ? 'Stop listening' : 'Voice input (demo stub)'}
                className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer ${
                  voice.listening ? 'bg-rose-500 text-white animate-pulse' : 'text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400'
                }`}
              >
                {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!inputMessage.trim() || isThinking}
              leftIcon={<Send className="w-3.5 h-3.5" />}
              className="h-11 sm:px-5"
            >
              Send
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
};
