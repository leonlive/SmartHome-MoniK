import React from "react";
import { Card, Switch, Badge } from "@/components/ui";
import { Device, DeviceType, useSendDeviceCommand } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Lightbulb, 
  Power, 
  Thermometer, 
  Wind, 
  DoorOpen, 
  Activity,
  Flame,
  Camera,
  Blinds,
  Server,
  Cloud
} from "lucide-react";

interface DeviceCardProps {
  device: Device;
}

export function DeviceCard({ device }: DeviceCardProps) {
  const queryClient = useQueryClient();
  const { mutate: sendCommand, isPending } = useSendDeviceCommand({
    mutation: {
      onSuccess: () => {
        // Optimistically invalidate devices to refresh state
        queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
        queryClient.invalidateQueries({ queryKey: [`/api/devices/${device.id}/status`] });
      }
    }
  });

  const handleToggle = (checked: boolean) => {
    sendCommand({
      id: device.id,
      data: { command: checked ? "turn_on" : "turn_off" }
    });
  };

  const getIcon = () => {
    switch (device.type) {
      case "light":
      case "rgb_light":
      case "dimmer": return Lightbulb;
      case "switch":
      case "relay":
      case "socket": return Power;
      case "thermostat":
      case "temperature_sensor":
      case "humidity_sensor": return Thermometer;
      case "fan": return Wind;
      case "curtain": return Blinds;
      case "door_sensor": return DoorOpen;
      case "motion_sensor": return Activity;
      case "smoke_detector": return Flame;
      case "camera": return Camera;
      default: return Power;
    }
  };

  const Icon = getIcon();
  
  // Try to determine state safely
  const isStateOn = device.state?.power === true || device.state?.state === "ON" || device.state?.switch_1 === true;
  
  // Format device type in BG
  const typeMap: Record<string, string> = {
    "light": "Осветление",
    "rgb_light": "RGB Светлина",
    "switch": "Ключ",
    "relay": "Реле",
    "socket": "Контакт",
    "thermostat": "Термостат",
    "temperature_sensor": "Сензор Темп.",
    "humidity_sensor": "Сензор Влага",
    "motion_sensor": "Движение",
    "door_sensor": "Врата/Прозорец",
    "smoke_detector": "Пожароизвестител",
    "camera": "Камера",
    "curtain": "Завеси",
    "fan": "Вентилатор",
  };

  const isSensorOnly = [
    "temperature_sensor", "humidity_sensor", "motion_sensor", "door_sensor", "smoke_detector", "camera"
  ].includes(device.type);

  return (
    <Card className="p-5 flex flex-col group hover:border-primary/40 transition-colors">
      <div className="flex justify-between items-start mb-4">
        <div className={`p-3 rounded-xl ${isStateOn ? 'bg-primary/20 text-primary neon-glow' : 'bg-muted text-muted-foreground'} transition-all duration-500`}>
          <Icon size={24} />
        </div>
        <div className="flex flex-col items-end gap-2">
          {device.isOnline ? (
            <Badge variant="outline" className="text-green-400 border-green-500/30 bg-green-500/10 gap-1.5 py-1">
               <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
               Онлайн
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground border-border gap-1.5 py-1">
               <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
               Офлайн
            </Badge>
          )}
          
          {device.mode === "local" && <Server size={14} className="text-secondary opacity-70" title="Локален режим" />}
          {device.mode === "cloud" && <Cloud size={14} className="text-primary opacity-70" title="Облачен режим" />}
        </div>
      </div>
      
      <div className="mt-auto">
        <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wider">{device.room}</p>
        <h3 className="text-lg font-bold text-foreground truncate" title={device.nameBg || device.name}>
          {device.nameBg || device.name}
        </h3>
        <p className="text-sm text-muted-foreground mb-4">{typeMap[device.type] || device.type}</p>
        
        <div className="pt-4 border-t border-white/5 flex items-center justify-between h-10">
          {!isSensorOnly ? (
            <>
              <span className="text-sm font-medium text-foreground/80">{isStateOn ? "Включено" : "Изключено"}</span>
              <Switch 
                checked={isStateOn} 
                onCheckedChange={handleToggle} 
                disabled={isPending || !device.isOnline}
              />
            </>
          ) : (
             <div className="flex items-center gap-2 w-full">
               {/* Display mock sensor values based on type for demonstration */}
               {device.type === 'temperature_sensor' && <span className="text-xl font-bold text-primary">23.5°C</span>}
               {device.type === 'humidity_sensor' && <span className="text-xl font-bold text-secondary">45%</span>}
               {device.type === 'motion_sensor' && <span className="text-sm font-medium text-green-400">Няма движение</span>}
               {device.type === 'door_sensor' && <span className="text-sm font-medium text-destructive">Отворена</span>}
               <span className="text-xs text-muted-foreground ml-auto">Само четене</span>
             </div>
          )}
        </div>
      </div>
    </Card>
  );
}
