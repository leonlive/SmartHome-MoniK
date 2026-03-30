import React, { useState, useRef, useEffect, useCallback } from "react";
import { useProcessVoiceCommand } from "@workspace/api-client-react";
import { Card, Button, Input } from "@/components/ui";
import { Mic, MicOff, Send, Bot, User, Command, Lightbulb, AlertCircle, Volume2, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  isAction?: boolean;
  understood?: boolean;
}

// Demo commands for easy testing — no microphone needed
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

// Detect if microphone is likely available
function isSpeechRecognitionSupported(): boolean {
  return typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
}

type MicState = "idle" | "listening" | "processing" | "error_no_support" | "error_permission";

export default function Assistant() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Здравейте! Аз съм Мони — вашият умен домашен асистент. Напишете команда или използвайте бутона 🎤 за гласово въвеждане. Примери: \"Включи светлините в хола\", \"Изключи вентилатора в спалнята\".",
    }
  ]);
  const [micState, setMicState] = useState<MicState>("idle");
  const [transcript, setTranscript] = useState("");
  const [showDemos, setShowDemos] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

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
          text: "Съжалявам, не успях да се свържа със сървъра. Моля опитайте отново.",
        }]);
      }
    }
  });

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  const submitMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isPending) return;
    setMessages(prev => [...prev, { id: Date.now().toString(), role: "user", text: trimmed }]);
    setInput("");
    setShowDemos(false);
    sendCommand({ data: { text: trimmed, language: "bg" } });
  }, [isPending, sendCommand]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    submitMessage(input);
  };

  // ── Web Speech API ─────────────────────────────────────────
  const startListening = useCallback(() => {
    if (!isSpeechRecognitionSupported()) {
      setMicState("error_no_support");
      return;
    }

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition: SpeechRecognition = new SpeechRecognitionAPI();
    recognition.lang = "bg-BG";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => {
      setMicState("listening");
      setTranscript("");
    };

    recognition.onresult = (event) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += t;
        else interim += t;
      }
      setTranscript(final || interim);
      if (final) {
        setMicState("processing");
        setInput(final);
        submitMessage(final);
        setTranscript("");
        setMicState("idle");
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") setMicState("error_permission");
      else if (event.error === "no-speech") setMicState("idle");
      else setMicState("error_no_support");
      setTranscript("");
    };

    recognition.onend = () => {
      if (micState === "listening") setMicState("idle");
      setTranscript("");
    };

    recognitionRef.current = recognition;
    try { recognition.start(); } catch { setMicState("error_no_support"); }
  }, [micState, submitMessage]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setMicState("idle");
    setTranscript("");
  }, []);

  const toggleMic = () => {
    if (micState === "listening") stopListening();
    else startListening();
  };

  const micButtonStyle = {
    idle: "border-white/10 bg-background hover:bg-muted text-muted-foreground",
    listening: "border-red-500 bg-red-500/20 text-red-400 animate-pulse",
    processing: "border-primary bg-primary/20 text-primary",
    error_no_support: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400",
    error_permission: "border-orange-500/30 bg-orange-500/10 text-orange-400",
  };

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-secondary p-[1px] shadow-lg shadow-primary/20 shrink-0">
          <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
            <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="Мони" className="w-full h-full object-cover" />
          </div>
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold font-display">Мони — Гласов Асистент</h1>
          <p className="text-sm text-primary flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            {micState === "listening" ? "Слуша..." : micState === "processing" ? "Обработва..." : "Готов за команди"}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setShowDemos(v => !v)} className="gap-2 text-muted-foreground hover:text-white text-xs">
          <Lightbulb size={14} /> {showDemos ? "Скрий" : "Примери"}
        </Button>
      </div>

      {/* Info banner — microphone state feedback */}
      <AnimatePresence>
        {micState === "error_no_support" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-sm">
              <AlertCircle size={18} className="text-yellow-400 shrink-0" />
              <div>
                <span className="text-yellow-300 font-medium">Гласовото въвеждане не се поддържа. </span>
                <span className="text-muted-foreground">Използвайте Chrome на Android или Desktop. Текстовото въвеждане работи нормално.</span>
              </div>
            </div>
          </motion.div>
        )}
        {micState === "error_permission" && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 text-sm">
              <MicOff size={18} className="text-orange-400 shrink-0" />
              <div>
                <span className="text-orange-300 font-medium">Достъпът до микрофона е отказан. </span>
                <span className="text-muted-foreground">Разрешете микрофон в настройките на браузъра или отворете приложението в нов таб.</span>
              </div>
            </div>
          </motion.div>
        )}
        {micState === "listening" && transcript && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm">
              <div className="flex gap-1">
                {[0, 150, 300].map(d => <div key={d} className="w-1.5 h-4 bg-red-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
              </div>
              <span className="text-red-200 italic">"{transcript}"</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo buttons */}
      <AnimatePresence>
        {showDemos && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3 overflow-hidden">
            <div className="p-3 rounded-xl border border-white/10 bg-card/40">
              <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1"><Lightbulb size={12} /> Примерни команди — натиснете за тест:</p>
              <div className="flex flex-wrap gap-2">
                {DEMO_COMMANDS.map(cmd => (
                  <button
                    key={cmd}
                    onClick={() => submitMessage(cmd)}
                    disabled={isPending}
                    className="text-xs px-3 py-1.5 rounded-full border border-primary/20 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/40 transition-all disabled:opacity-50"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="flex-1 flex flex-col p-4 md:p-6 overflow-hidden bg-card/60 backdrop-blur-xl border-white/5 relative z-10">
        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto pr-2 space-y-5 mb-4">
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${msg.role === "user" ? "bg-muted text-muted-foreground" : "bg-primary/20 text-primary border border-primary/30"}`}>
                  {msg.role === "user" ? <User size={18} /> : <Bot size={18} />}
                </div>
                <div className={`max-w-[82%] flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                  <div className={`px-5 py-3 rounded-2xl ${msg.role === "user" ? "bg-secondary text-white rounded-tr-sm" : "bg-background/80 border border-white/5 text-foreground rounded-tl-sm shadow-md"}`}>
                    <p className="text-sm md:text-base leading-relaxed">{msg.text}</p>
                  </div>
                  {msg.isAction && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
                      <Command size={11} /> Действието е изпълнено
                    </div>
                  )}
                  {msg.understood === false && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/20 px-3 py-1 rounded-full border border-white/5">
                      <RefreshCw size={11} /> Командата не беше разбрана — опитайте отново
                    </div>
                  )}
                </div>
              </motion.div>
            ))}

            {isPending && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                <div className="w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0 border border-primary/30">
                  <Bot size={18} />
                </div>
                <div className="px-5 py-4 bg-background/80 rounded-2xl rounded-tl-sm border border-white/5 flex items-center gap-1.5">
                  {[0, 150, 300].map(d => <div key={d} className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="pt-4 border-t border-white/10 shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-2 relative">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleMic}
              disabled={isPending}
              title={micState === "listening" ? "Спри слушане" : "Гласово въвеждане (Говорете на български)"}
              className={`h-14 w-14 shrink-0 rounded-full transition-all ${micButtonStyle[micState]}`}
            >
              {micState === "listening"
                ? <MicOff size={22} />
                : <Mic size={22} />
              }
            </Button>

            <div className="relative flex-1">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSubmit()}
                placeholder={micState === "listening" ? "Говорете сега... (ще се попълни автоматично)" : "Напишете команда на български..."}
                className="h-14 rounded-full pl-6 pr-14 bg-background/80 border-white/10 text-base"
                disabled={isPending || micState === "listening"}
              />
              <Button
                type="submit"
                size="icon"
                className="absolute right-2 top-2 h-10 w-10 rounded-full bg-primary hover:bg-primary/90"
                disabled={!input.trim() || isPending}
              >
                <Send size={18} />
              </Button>
            </div>
          </form>

          <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Mic size={12} className={isSpeechRecognitionSupported() ? "text-green-400" : "text-yellow-400"} />
              {isSpeechRecognitionSupported() ? "Гласово въвеждане поддържано" : "Гласово въвеждане: отворете в Chrome"}
            </span>
            <span className="flex items-center gap-1"><Volume2 size={12} /> Гласов синтез (очаквайте скоро)</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
