import React, { useState, useRef, useEffect, useCallback } from "react";
import { useProcessVoiceCommand } from "@workspace/api-client-react";
import { Card, Button, Input } from "@/components/ui";
import {
  Mic, MicOff, Send, Bot, User, Command, Lightbulb,
  AlertTriangle, ExternalLink, Volume2, RefreshCw, CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  isAction?: boolean;
  understood?: boolean;
}

const DEMO_COMMANDS = [
  "Включи светлините в хола",
  "Изключи всичко в спалнята",
  "Провери температурата в кухнята",
  "Включи вентилатора",
  "Задай температурата на 22 градуса",
  "Отвори завесите в хола",
  "Провери устройствата онлайн",
  "Изключи лампата в коридора",
];

// Detect if running inside an iframe (Replit canvas preview)
function isInsideIframe(): boolean {
  try { return window.self !== window.top; } catch { return true; }
}

// Get the direct URL of the app (not the iframe wrapper URL)
function getDirectAppUrl(path = "/assistant"): string {
  try {
    const url = new URL(window.location.href);
    // If this is a Replit workspace_iframe URL, extract the real app URL
    if (url.pathname.includes("workspace_iframe")) {
      // The app runs on the same host at the path prefix
      return `${url.origin}${path}`;
    }
    return `${url.origin}${path}`;
  } catch {
    return path;
  }
}

type MicState = "idle" | "listening" | "processing" | "error_permission" | "error_abort";

export default function Assistant() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Здравейте! Аз съм Мони. Напишете команда или натиснете 🎤 за гласово въвеждане. Примери: \"Включи светлините в хола\", \"Изключи вентилатора в спалнята\".",
    }
  ]);
  const [micState, setMicState] = useState<MicState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [showDemos, setShowDemos] = useState(true);
  const [inIframe] = useState(isInsideIframe);
  const [directUrl] = useState(() => getDirectAppUrl("/assistant"));

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const micStateRef = useRef<MicState>("idle");

  // Keep ref in sync with state (fixes closure bug in speech callbacks)
  useEffect(() => { micStateRef.current = micState; }, [micState]);

  const { mutate: sendCommand, isPending } = useProcessVoiceCommand({
    mutation: {
      onSuccess: (data) => {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          text: data.response,
          isAction: data.understood && !!data.action,
          understood: data.understood,
        }]);
      },
      onError: () => {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          text: "Не успях да се свържа. Моля опитайте отново.",
        }]);
      }
    }
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveTranscript]);

  const submitMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isPending) return;
    setMessages(prev => [...prev, { id: Date.now().toString(), role: "user", text: trimmed }]);
    setInput("");
    setLiveTranscript("");
    setShowDemos(false);
    sendCommand({ data: { text: trimmed, language: "bg" } });
  }, [isPending, sendCommand]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    submitMessage(input);
  };

  // ── Web Speech API ─────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setMicState("error_abort");
      return;
    }

    // Stop any existing session
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "bg-BG";
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setMicState("listening");
      setLiveTranscript("");
    };

    recognition.onaudiostart = () => {
      setMicState("listening");
    };

    recognition.onresult = (event: any) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += t;
        } else {
          interim += t;
        }
      }
      // Show live transcript (what the mic hears right now)
      setLiveTranscript(final || interim);
      if (final) {
        setMicState("processing");
        submitMessage(final);
        setTimeout(() => setMicState("idle"), 500);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setMicState("error_permission");
      } else if (event.error === "no-speech") {
        setMicState("idle");
      } else {
        setMicState("error_abort");
      }
      setLiveTranscript("");
    };

    recognition.onend = () => {
      if (micStateRef.current === "listening") {
        setMicState("idle");
      }
      setLiveTranscript("");
    };

    try {
      recognition.start();
    } catch {
      setMicState("error_abort");
    }
  }, [submitMessage]);

  const stopListening = useCallback(() => {
    try { recognitionRef.current?.stop(); } catch {}
    setMicState("idle");
    setLiveTranscript("");
  }, []);

  const toggleMic = () => {
    if (micState === "listening") stopListening();
    else startListening();
  };

  const micActive = micState === "listening" || micState === "processing";

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] max-w-4xl mx-auto">

      {/* ── IFRAME NOTICE: microphone requires new tab ── */}
      {inIframe && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-3 p-3 rounded-xl border border-yellow-500/30 bg-yellow-500/8 flex items-center gap-3"
        >
          <AlertTriangle size={18} className="text-yellow-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-yellow-200 font-medium">Гласовото въвеждане изисква директен таб</p>
            <p className="text-xs text-yellow-400/70">Браузърът блокира микрофона в iframe. Отворете в нов таб за гласово управление.</p>
          </div>
          <a
            href={directUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-yellow-500/20 border border-yellow-500/40 text-yellow-300 text-xs font-medium hover:bg-yellow-500/30 transition-colors shrink-0"
          >
            <ExternalLink size={13} /> Нов таб
          </a>
        </motion.div>
      )}

      {/* Header */}
      <div className="mb-3 flex items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-primary to-secondary p-[1px] shadow-lg shadow-primary/20 shrink-0">
          <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
            <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="Мони" className="w-full h-full object-cover" />
          </div>
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold font-display">Мони — Гласов Асистент</h1>
          <p className="text-sm text-primary flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${micState === "listening" ? "bg-red-400 animate-ping" : "bg-primary animate-pulse"}`} />
            {micState === "listening" ? "Слуша..." :
             micState === "processing" ? "Обработва..." :
             micState === "error_permission" ? "Микрофонът е блокиран" :
             "Готов за команди"}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setShowDemos(v => !v)} className="gap-1.5 text-muted-foreground hover:text-white text-xs">
          <Lightbulb size={13} /> {showDemos ? "Скрий примери" : "Примери"}
        </Button>
      </div>

      {/* Error banners */}
      <AnimatePresence>
        {micState === "error_permission" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm">
              <MicOff size={18} className="text-red-400 shrink-0" />
              <p className="text-red-300">
                <strong>Микрофонът е блокиран.</strong>{" "}
                {inIframe ? "Отворете в нов таб (бутон горе) и разрешете микрофона в Chrome." : "Разрешете достъп до микрофон в настройките на Chrome (иконката в адресната лента)."}
              </p>
            </div>
          </motion.div>
        )}
        {micState === "error_abort" && !inIframe && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 text-sm">
              <AlertTriangle size={18} className="text-orange-400 shrink-0" />
              <p className="text-orange-300">Гласовото разпознаване не е достъпно. Използвайте Chrome или Edge на Desktop/Android.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live transcript — shows what Мони hears in real-time */}
      <AnimatePresence>
        {micState === "listening" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30">
              <div className="flex gap-0.5 shrink-0">
                {[0, 100, 200, 100, 0].map((d, i) => (
                  <div key={i} className="w-1 rounded-full bg-red-400 animate-bounce" style={{ height: `${8 + i * 4}px`, animationDelay: `${d}ms` }} />
                ))}
              </div>
              <div className="flex-1">
                <p className="text-xs text-red-400 font-medium mb-0.5">Мони чува:</p>
                <p className="text-sm text-white italic">
                  {liveTranscript ? `"${liveTranscript}"` : "Говорете сега..."}
                </p>
              </div>
            </div>
          </motion.div>
        )}
        {micState === "processing" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 overflow-hidden">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-primary/10 border border-primary/20 text-sm">
              <CheckCircle2 size={16} className="text-primary shrink-0" />
              <p className="text-primary">Разбрах! Обработвам командата...</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo buttons */}
      <AnimatePresence>
        {showDemos && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3 overflow-hidden">
            <div className="p-3 rounded-xl border border-white/10 bg-card/40">
              <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
                <Lightbulb size={11} /> Тествайте с примерни команди — натиснете:
              </p>
              <div className="flex flex-wrap gap-2">
                {DEMO_COMMANDS.map(cmd => (
                  <button
                    key={cmd}
                    onClick={() => submitMessage(cmd)}
                    disabled={isPending || micActive}
                    className="text-xs px-3 py-1.5 rounded-full border border-primary/20 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="flex-1 flex flex-col p-4 md:p-5 overflow-hidden bg-card/60 backdrop-blur-xl border-white/5 relative z-10">
        {/* Chat messages */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4 mb-4">
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2 }}
                className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${msg.role === "user" ? "bg-muted text-muted-foreground" : "bg-primary/20 text-primary border border-primary/30"}`}>
                  {msg.role === "user" ? <User size={17} /> : <Bot size={17} />}
                </div>
                <div className={`max-w-[80%] flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                  <div className={`px-4 py-3 rounded-2xl ${msg.role === "user" ? "bg-secondary text-white rounded-tr-sm" : "bg-background/80 border border-white/5 text-foreground rounded-tl-sm shadow-md"}`}>
                    <p className="text-sm md:text-base leading-relaxed">{msg.text}</p>
                  </div>
                  {msg.isAction && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
                      <Command size={11} /> Действието е изпълнено
                    </div>
                  )}
                  {msg.role === "assistant" && msg.understood === false && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/20 px-3 py-1 rounded-full border border-white/5">
                      <RefreshCw size={10} /> Пробвайте отново с различна формулировка
                    </div>
                  )}
                </div>
              </motion.div>
            ))}

            {isPending && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                <div className="w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0 border border-primary/30">
                  <Bot size={17} />
                </div>
                <div className="px-5 py-3.5 bg-background/80 rounded-2xl rounded-tl-sm border border-white/5 flex items-center gap-1.5">
                  {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="pt-3 border-t border-white/10 shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMic}
              disabled={isPending}
              title={inIframe ? "Отворете в нов таб за гласово въвеждане" : micActive ? "Спри" : "Говорете на български"}
              className={`relative h-14 w-14 shrink-0 rounded-full border-2 flex items-center justify-center transition-all ${
                micActive
                  ? "border-red-500 bg-red-500/20 text-red-400"
                  : micState === "error_permission"
                    ? "border-orange-500/50 bg-orange-500/10 text-orange-400"
                    : "border-white/10 bg-background hover:bg-muted text-muted-foreground"
              }`}
            >
              {micActive
                ? <MicOff size={22} />
                : <Mic size={22} />
              }
              {micState === "listening" && (
                <span className="absolute inset-0 rounded-full border-2 border-red-500 animate-ping opacity-50" />
              )}
            </button>

            <div className="relative flex-1">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSubmit()}
                placeholder={micActive ? "Слуша... говорете сега" : "Напишете команда на български..."}
                className={`h-14 rounded-full pl-6 pr-14 bg-background/80 text-base transition-colors ${micActive ? "border-red-500/40" : "border-white/10"}`}
                disabled={isPending || micActive}
              />
              <Button
                type="submit"
                size="icon"
                className="absolute right-2 top-2 h-10 w-10 rounded-full bg-primary hover:bg-primary/90"
                disabled={!input.trim() || isPending || micActive}
              >
                <Send size={18} />
              </Button>
            </div>
          </form>

          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            {inIframe ? (
              <a href={directUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-yellow-400 hover:text-yellow-300">
                <ExternalLink size={11} /> Отвори в нов таб за гласово управление
              </a>
            ) : (
              <span className="flex items-center gap-1">
                <Mic size={11} className="text-green-400" /> Гласово въвеждане на български активно
              </span>
            )}
            <span className="flex items-center gap-1"><Volume2 size={11} /> Гласов синтез — очаквайте</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
