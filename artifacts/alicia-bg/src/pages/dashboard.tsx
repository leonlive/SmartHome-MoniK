import React from "react";
import { useListDevices, useHealthCheck, useListAutomations } from "@workspace/api-client-react";
import { DeviceCard } from "@/components/device-card";
import { Card, Button } from "@/components/ui";
import { Server, Wifi, ShieldCheck, Zap, Activity } from "lucide-react";
import { Link } from "wouter";
import { motion } from "framer-motion";

export default function Dashboard() {
  const { data: devices, isLoading: loadingDevices } = useListDevices();
  const { data: health, isLoading: loadingHealth } = useHealthCheck();
  const { data: automations } = useListAutomations();

  const onlineDevices = devices?.filter(d => d.isOnline).length || 0;
  const totalDevices = devices?.length || 0;
  const activeAutomations = automations?.filter(a => a.enabled).length || 0;

  // Stagger animation variants
  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  if (loadingDevices || loadingHealth) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <p className="text-primary font-medium animate-pulse">Алисия зарежда системата...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      <header>
        <h1 className="text-3xl md:text-4xl font-bold mb-2">Здравейте,</h1>
        <p className="text-muted-foreground text-lg">Системата ви функционира нормално. Всичко е под контрол.</p>
      </header>

      {/* System Overview Grid */}
      <motion.div 
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        variants={container}
        initial="hidden"
        animate="show"
      >
        <motion.div variants={item}>
          <Card className="p-6 relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-primary/10 rounded-full blur-2xl group-hover:bg-primary/20 transition-colors" />
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-primary/20 rounded-xl text-primary"><Wifi size={24} /></div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Статус Мрежа</p>
                <h3 className="text-xl font-bold text-white capitalize">{health?.mode === 'local' ? 'Локална' : health?.mode === 'online' ? 'Облак' : 'Офлайн'}</h3>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">Връзката е стабилна</p>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card className="p-6 relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-secondary/10 rounded-full blur-2xl group-hover:bg-secondary/20 transition-colors" />
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-secondary/20 rounded-xl text-secondary"><Server size={24} /></div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Устройства</p>
                <h3 className="text-xl font-bold text-white"><span className="text-secondary">{onlineDevices}</span> / {totalDevices}</h3>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">Устройства са онлайн</p>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card className="p-6 relative overflow-hidden group">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-accent/10 rounded-full blur-2xl group-hover:bg-accent/20 transition-colors" />
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-accent/20 rounded-xl text-accent"><Zap size={24} /></div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Автоматизации</p>
                <h3 className="text-xl font-bold text-white">{activeAutomations} Активни</h3>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">От общо {automations?.length || 0} правила</p>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card className="p-6 bg-gradient-to-br from-card to-card/50 border-primary/20 flex flex-col justify-between h-full relative overflow-hidden">
             <div className="absolute right-0 bottom-0 opacity-10">
               <img src={`${import.meta.env.BASE_URL}images/alicia-avatar.png`} alt="" className="w-32 h-32 object-cover mix-blend-screen" />
             </div>
             <div>
                <h3 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
                  <Activity size={18} className="text-primary" />
                  Гласов Асистент
                </h3>
                <p className="text-sm text-muted-foreground">Алисия е готова за команди</p>
             </div>
             <Link href="/assistant">
               <Button size="sm" variant="secondary" className="w-full mt-4 bg-white/10 hover:bg-white/20 text-white border-none shadow-none z-10 relative">
                 Говори сега
               </Button>
             </Link>
          </Card>
        </motion.div>
      </motion.div>

      {/* Quick Devices */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold font-display">Бърз Контрол</h2>
          <Link href="/devices" className="text-primary hover:text-primary/80 text-sm font-medium transition-colors">
            Виж всички &rarr;
          </Link>
        </div>
        
        {devices && devices.length > 0 ? (
          <motion.div 
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
            variants={container}
            initial="hidden"
            animate="show"
          >
            {devices.slice(0, 8).map(device => (
              <motion.div key={device.id} variants={item}>
                <DeviceCard device={device} />
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <Card className="p-12 text-center border-dashed bg-card/20">
            <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
              <Server className="text-muted-foreground" size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">Няма добавени устройства</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">Системата не открива свързани смарт устройства. Добавете ново Tuya устройство, за да започнете.</p>
            <Link href="/devices">
              <Button>Добави Устройство</Button>
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}
