import React, { useState, useRef, useEffect } from "react";
import { useProcessVoiceCommand } from "@workspace/api-client-react";
import { Card, Button, Input } from "@/components/ui";
import { Mic, Send, Bot, User, Volume2, Command } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  isAction?: boolean;
}

export default function Assistant() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { id: "1", role: "assistant", text: "Здравейте! Аз съм Алисия. С какво мога да помогна днес? Можете да ми кажете да включа осветлението или да проверя температурата." }
  ]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { mutate: sendCommand, isPending } = useProcessVoiceCommand({
    mutation: {
      onSuccess: (data) => {
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          role: "assistant", 
          text: data.response,
          isAction: data.understood && !!data.action
        }]);
      },
      onError: () => {
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          role: "assistant", 
          text: "Съжалявам, възникна проблем при връзката със сървъра. Моля опитайте отново." 
        }]);
      }
    }
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isPending) return;

    const userText = input.trim();
    setMessages(prev => [...prev, { id: Date.now().toString(), role: "user", text: userText }]);
    setInput("");
    
    sendCommand({ data: { text: userText, language: "bg" } });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] max-w-4xl mx-auto">
      <div className="mb-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-secondary p-[1px] shadow-lg shadow-primary/20 shrink-0">
          <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
             <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="Alicia" className="w-full h-full object-cover" />
          </div>
        </div>
        <div>
          <h1 className="text-2xl font-bold font-display">Гласов Асистент</h1>
          <p className="text-sm text-primary flex items-center gap-1">
             <span className="w-2 h-2 rounded-full bg-primary animate-pulse" /> Слуша и очаква команди
          </p>
        </div>
      </div>

      <Card className="flex-1 flex flex-col p-4 md:p-6 overflow-hidden bg-card/60 backdrop-blur-xl border-white/5 relative z-10">
        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto pr-2 space-y-6 mb-4">
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`flex gap-4 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${msg.role === "user" ? "bg-muted text-muted-foreground" : "bg-primary/20 text-primary border border-primary/30"}`}>
                  {msg.role === "user" ? <User size={20} /> : <Bot size={20} />}
                </div>
                <div className={`max-w-[80%] flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                  <div 
                    className={`px-5 py-3 rounded-2xl ${
                      msg.role === "user" 
                        ? "bg-secondary text-white rounded-tr-sm" 
                        : "bg-background/80 border border-white/5 text-foreground rounded-tl-sm shadow-md"
                    }`}
                  >
                    <p className="text-sm md:text-base leading-relaxed">{msg.text}</p>
                  </div>
                  {msg.isAction && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20">
                      <Command size={12} /> Успешно изпълнено действие
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
            
            {isPending && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4">
                <div className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0">
                  <Bot size={20} />
                </div>
                <div className="px-5 py-4 bg-background/80 rounded-2xl rounded-tl-sm border border-white/5 flex items-center gap-2">
                   <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
                   <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
                   <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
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
                className="h-14 w-14 shrink-0 rounded-full border-white/10 bg-background hover:bg-muted"
                title="Гласово въвеждане (Mock)"
             >
               <Mic size={24} className="text-muted-foreground" />
             </Button>
             
             <div className="relative flex-1">
                <Input 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Напишете команда на български... (напр. 'Включи лампата в хола')"
                  className="h-14 rounded-full pl-6 pr-14 bg-background/80 border-white/10 text-base"
                  disabled={isPending}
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
           <div className="mt-4 flex justify-center gap-4 text-xs text-muted-foreground">
             <span className="flex items-center gap-1"><Volume2 size={14}/> Гласов синтез (Очаквайте скоро)</span>
           </div>
        </div>
      </Card>
      
      {/* Decorative background element behind card */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[100px] pointer-events-none -z-10" />
    </div>
  );
}
