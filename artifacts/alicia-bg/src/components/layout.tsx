import React from "react";
import { Link, useLocation } from "wouter";
import { useHealthCheck } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import { 
  Home, 
  Cpu, 
  Zap, 
  MessageSquare, 
  Settings, 
  Wifi, 
  WifiOff, 
  Server,
  Menu,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Начало", icon: Home },
  { href: "/devices", label: "Устройства", icon: Cpu },
  { href: "/automations", label: "Автоматизации", icon: Zap },
  { href: "/assistant", label: "Алисия", icon: MessageSquare },
  { href: "/settings", label: "Настройки", icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  
  const { data: health } = useHealthCheck({
    query: {
      refetchInterval: 30000, // Check every 30s
    }
  });

  const getStatusDisplay = () => {
    if (!health) return { icon: Wifi, text: "Свързване...", color: "text-muted-foreground", bg: "bg-muted" };
    switch (health.mode) {
      case "online": return { icon: Wifi, text: "Онлайн (Облак)", color: "text-primary", bg: "bg-primary/20", border: "border-primary/30" };
      case "local": return { icon: Server, text: "Локална мрежа", color: "text-secondary", bg: "bg-secondary/20", border: "border-secondary/30" };
      case "offline": return { icon: WifiOff, text: "Офлайн", color: "text-destructive", bg: "bg-destructive/20", border: "border-destructive/30" };
      default: return { icon: Wifi, text: "Свързан", color: "text-green-400", bg: "bg-green-500/20", border: "border-green-500/30" };
    }
  };

  const status = getStatusDisplay();
  const StatusIcon = status.icon;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row overflow-hidden font-sans">
      {/* Background Hero Image - Subtle */}
      <div className="fixed inset-0 z-0 opacity-20 pointer-events-none mix-blend-screen">
        <img 
          src={`${import.meta.env.BASE_URL}images/hero-bg.png`} 
          alt="Background" 
          className="w-full h-full object-cover"
        />
      </div>

      {/* Mobile Header */}
      <div className="md:hidden flex items-center justify-between p-4 border-b border-border bg-card/50 backdrop-blur-md z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-primary to-secondary p-[1px]">
            <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
               <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="Alicia" className="w-full h-full object-cover opacity-80" />
            </div>
          </div>
          <span className="font-display font-bold text-lg tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70">АЛИСИЯ</span>
        </div>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2 text-muted-foreground hover:text-white">
          {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <nav className={cn(
        "fixed md:relative inset-y-0 left-0 z-40 w-64 glass-panel border-y-0 border-l-0 border-r flex flex-col transition-transform duration-300 ease-in-out md:translate-x-0",
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 hidden md:flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-primary to-secondary p-[1px] shadow-lg shadow-primary/20">
            <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
               <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="Alicia" className="w-full h-full object-cover" />
            </div>
          </div>
          <div>
            <h1 className="font-display font-bold text-xl tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70">АЛИСИЯ</h1>
            <p className="text-[10px] uppercase tracking-widest text-primary font-semibold opacity-80">Умен дом</p>
          </div>
        </div>

        <div className="flex-1 px-4 py-6 md:py-2 space-y-2 overflow-y-auto mt-16 md:mt-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} onClick={() => setIsMobileMenuOpen(false)}>
                <div className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer relative group",
                  isActive ? "text-white bg-white/5" : "text-muted-foreground hover:text-white hover:bg-white/5"
                )}>
                  {isActive && (
                    <motion.div 
                      layoutId="activeNav" 
                      className="absolute inset-0 border border-primary/30 bg-gradient-to-r from-primary/10 to-transparent rounded-xl"
                      initial={false}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                  <Icon size={20} className={cn("relative z-10 transition-colors", isActive ? "text-primary drop-shadow-[0_0_8px_rgba(0,240,255,0.8)]" : "group-hover:text-primary/70")} />
                  <span className="font-medium relative z-10">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="p-4 mt-auto">
          <div className={cn("flex items-center gap-3 px-4 py-3 rounded-xl border", status.bg, status.border)}>
             <StatusIcon size={18} className={status.color} />
             <div>
               <p className="text-xs text-muted-foreground">Статус на мрежата</p>
               <p className={cn("text-sm font-semibold", status.color)}>{status.text}</p>
             </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 relative z-10 overflow-y-auto h-[calc(100vh-65px)] md:h-screen">
        <div className="max-w-7xl mx-auto p-4 md:p-8 w-full">
          <motion.div
            key={location}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        </div>
      </main>

      {/* Mobile overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
    </div>
  );
}
