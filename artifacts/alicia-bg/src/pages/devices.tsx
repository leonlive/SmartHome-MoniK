import React, { useState } from "react";
import { useListDevices, useAddDevice, useDeleteDevice, DeviceType } from "@workspace/api-client-react";
import { DeviceCard } from "@/components/device-card";
import { Card, Button, Input, Label, Badge } from "@/components/ui";
import { Plus, Search, Filter, Trash2, Cpu } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

const addDeviceSchema = z.object({
  name: z.string().min(2, "Името трябва да е поне 2 символа"),
  nameBg: z.string().optional(),
  type: z.enum([
    "switch", "relay", "light", "rgb_light", "dimmer", "socket", 
    "curtain", "thermostat", "temperature_sensor", "humidity_sensor", 
    "motion_sensor", "door_sensor", "smoke_detector", "camera", "fan"
  ] as const),
  room: z.string().min(2, "Въведете стая"),
  mode: z.enum(["local", "cloud", "auto"]),
  tuyaDeviceId: z.string().min(5, "Tuya Device ID е задължително"),
  localIp: z.string().optional(),
  localKey: z.string().optional(),
});

type AddDeviceForm = z.infer<typeof addDeviceSchema>;

export default function Devices() {
  const { data: devices, isLoading } = useListDevices();
  const [search, setSearch] = useState("");
  const [filterRoom, setFilterRoom] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  const queryClient = useQueryClient();
  const { mutate: addDevice, isPending: isAdding } = useAddDevice({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
        setIsAddModalOpen(false);
        reset();
      }
    }
  });

  const { register, handleSubmit, formState: { errors }, reset } = useForm<AddDeviceForm>({
    resolver: zodResolver(addDeviceSchema),
    defaultValues: { mode: "auto", type: "switch" }
  });

  const rooms = Array.from(new Set(devices?.map(d => d.room) || []));

  const filteredDevices = devices?.filter(d => {
    const matchesSearch = (d.nameBg || d.name).toLowerCase().includes(search.toLowerCase());
    const matchesRoom = filterRoom ? d.room === filterRoom : true;
    return matchesSearch && matchesRoom;
  });

  const onSubmit = (data: AddDeviceForm) => {
    addDevice({ data });
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Устройства</h1>
          <p className="text-muted-foreground">Управление на всички свързани Tuya модули.</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} className="gap-2 shrink-0">
          <Plus size={18} />
          Добави устройство
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col md:flex-row gap-4 items-center">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <Input 
            placeholder="Търсене по име..." 
            className="pl-10 bg-background/50 border-white/10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          <Badge 
            variant={filterRoom === null ? "default" : "outline"} 
            className="cursor-pointer shrink-0"
            onClick={() => setFilterRoom(null)}
          >
            Всички стаи
          </Badge>
          {rooms.map(room => (
            <Badge 
              key={room}
              variant={filterRoom === room ? "default" : "outline"} 
              className="cursor-pointer shrink-0"
              onClick={() => setFilterRoom(room)}
            >
              {room}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Device Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1,2,3,4,5,6].map(i => (
            <Card key={i} className="p-5 h-48 animate-pulse bg-muted/20 border-white/5" />
          ))}
        </div>
      ) : filteredDevices?.length === 0 ? (
        <Card className="p-12 text-center border-dashed bg-card/20">
            <Cpu className="mx-auto text-muted-foreground mb-4 opacity-50" size={48} />
            <h3 className="text-xl font-bold mb-2">Не са намерени устройства</h3>
            <p className="text-muted-foreground">Няма устройства, отговарящи на вашите критерии.</p>
        </Card>
      ) : (
        <motion.div 
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          layout
        >
          <AnimatePresence>
            {filteredDevices?.map(device => (
              <motion.div 
                key={device.id} 
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.2 }}
              >
                <DeviceCard device={device} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Add Device Modal - simplified for generated UI */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-lg my-8"
          >
            <Card className="p-6 md:p-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold font-display">Ново Устройство</h2>
                <button onClick={() => setIsAddModalOpen(false)} className="text-muted-foreground hover:text-white">
                  &times;
                </button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Име на английски (Tuya)</Label>
                    <Input {...register("name")} placeholder="Main Light" />
                    {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Българско име (за Алисия)</Label>
                    <Input {...register("nameBg")} placeholder="Главна лампа" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                   <div className="space-y-2">
                    <Label>Тип устройство</Label>
                    <select 
                      {...register("type")}
                      className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary appearance-none"
                    >
                      <option value="switch">Ключ (Switch)</option>
                      <option value="light">Лампа (Light)</option>
                      <option value="rgb_light">RGB Светлина</option>
                      <option value="socket">Контакт (Socket)</option>
                      <option value="temperature_sensor">Сензор Температура</option>
                      <option value="curtain">Завеси/Щори</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Стая</Label>
                    <Input {...register("room")} placeholder="Хол" />
                    {errors.room && <p className="text-xs text-destructive">{errors.room.message}</p>}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Tuya Device ID</Label>
                  <Input {...register("tuyaDeviceId")} placeholder="eb1234567890abcdef" />
                  {errors.tuyaDeviceId && <p className="text-xs text-destructive">{errors.tuyaDeviceId.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <Label>Local IP (Опционално)</Label>
                    <Input {...register("localIp")} placeholder="192.168.1.100" />
                  </div>
                  <div className="space-y-2">
                    <Label>Local Key (Опционално)</Label>
                    <Input {...register("localKey")} placeholder="Key за локален режим" type="password" />
                  </div>
                </div>

                <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-white/10">
                  <Button type="button" variant="ghost" onClick={() => setIsAddModalOpen(false)}>Отказ</Button>
                  <Button type="submit" isLoading={isAdding}>Запази</Button>
                </div>
              </form>
            </Card>
          </motion.div>
        </div>
      )}
    </div>
  );
}
