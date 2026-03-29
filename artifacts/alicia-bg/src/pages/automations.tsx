import React from "react";
import { useListAutomations, useDeleteAutomation, useUpdateAutomation } from "@workspace/api-client-react";
import { Card, Button, Badge, Switch } from "@/components/ui";
import { Zap, Clock, Sun, Moon, Plus, Trash2, ArrowRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";

export default function Automations() {
  const { data: automations, isLoading } = useListAutomations();
  const queryClient = useQueryClient();

  const { mutate: updateAutomation } = useUpdateAutomation({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/automations"] })
    }
  });

  const { mutate: deleteAutomation } = useDeleteAutomation({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/automations"] })
    }
  });

  const getTriggerIcon = (type: string) => {
    switch (type) {
      case 'time': return <Clock size={16} className="text-blue-400" />;
      case 'sunrise': return <Sun size={16} className="text-yellow-400" />;
      case 'sunset': return <Moon size={16} className="text-indigo-400" />;
      case 'device_state': return <Zap size={16} className="text-primary" />;
      default: return <Zap size={16} />;
    }
  };

  const getTriggerText = (trigger: any) => {
    if (!trigger) return "Неизвестен тригер";
    switch (trigger.type) {
      case 'time': return `В ${trigger.value?.time || 'зададено време'}`;
      case 'sunrise': return "При изгрев";
      case 'sunset': return "При залез";
      case 'device_state': return "При промяна на устройство";
      case 'manual': return "Ръчно стартиране";
      default: return "Специфичен тригер";
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Автоматизации</h1>
          <p className="text-muted-foreground">Правила и сценарии за умен дом.</p>
        </div>
        <Button className="gap-2 shrink-0">
          <Plus size={18} />
          Създай правило
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1,2,3].map(i => <Card key={i} className="h-32 animate-pulse bg-muted/20 border-white/5" />)}
        </div>
      ) : automations?.length === 0 ? (
        <Card className="p-12 text-center border-dashed bg-card/20">
          <Zap className="mx-auto text-muted-foreground mb-4 opacity-50" size={48} />
          <h3 className="text-xl font-bold mb-2">Няма активни правила</h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">Създайте първата си автоматизация, за да накарате дома си да работи за вас.</p>
          <Button>Създай Автоматизация</Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {automations?.map(automation => (
            <motion.div 
              key={automation.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card className={`p-6 transition-all duration-300 ${automation.enabled ? 'border-primary/20 bg-card/80' : 'border-white/5 bg-card/40 opacity-80'}`}>
                <div className="flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
                  
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-xl font-bold">{automation.nameBg || automation.name}</h3>
                      {!automation.enabled && <Badge variant="outline" className="text-xs">Изключено</Badge>}
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2 mt-4 bg-background/50 p-3 rounded-xl border border-white/5">
                      <div className="flex items-center gap-2 px-3 py-1.5 bg-card rounded-lg text-sm font-medium border border-white/5">
                        {getTriggerIcon(automation.trigger.type)}
                        {getTriggerText(automation.trigger)}
                      </div>
                      
                      <ArrowRight size={16} className="text-muted-foreground mx-1" />
                      
                      <div className="flex gap-2 flex-wrap">
                        {automation.actions.map((action, idx) => (
                          <div key={idx} className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-lg text-sm font-medium">
                            <span>{action.command === 'turn_on' ? 'Включи' : action.command === 'turn_off' ? 'Изключи' : action.command}</span>
                            <span className="opacity-70 text-xs truncate max-w-[100px]">устр. {action.deviceId.substring(0,4)}...</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 w-full md:w-auto justify-end border-t md:border-t-0 border-white/10 pt-4 md:pt-0 mt-2 md:mt-0">
                    <Switch 
                      checked={automation.enabled}
                      onCheckedChange={(checked) => {
                        // eslint-disable-next-line @typescript-eslint/no-unused-vars
                        const { id, createdAt, ...inputData } = automation;
                        updateAutomation({ id: automation.id, data: { ...inputData, enabled: checked } });
                      }}
                    />
                    <div className="w-px h-8 bg-white/10 mx-2 hidden md:block"></div>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="text-destructive hover:bg-destructive/20"
                      onClick={() => {
                        if (confirm('Сигурни ли сте, че искате да изтриете това правило?')) {
                          deleteAutomation({ id: automation.id });
                        }
                      }}
                    >
                      <Trash2 size={18} />
                    </Button>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
