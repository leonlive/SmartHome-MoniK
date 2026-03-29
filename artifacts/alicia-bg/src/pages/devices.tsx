import React, { useState } from "react";
import { useListDevices, useAddDevice } from "@workspace/api-client-react";
import { DeviceCard } from "@/components/device-card";
import { Card, Button, Input, Label, Badge } from "@/components/ui";
import { Plus, Search, Cpu, Wifi, ScanLine, CheckCircle2, AlertCircle, Loader2, Download } from "lucide-react";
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
    "motion_sensor", "door_sensor", "smoke_detector", "camera", "fan", "ir_remote"
  ] as const),
  room: z.string().min(2, "Въведете стая"),
  mode: z.enum(["local", "cloud", "auto"]),
  tuyaDeviceId: z.string().optional(),
  localIp: z.string().optional(),
  localKey: z.string().optional(),
  protocolVersion: z.enum(["3.1", "3.3", "3.4"]).optional(),
});
type AddDeviceForm = z.infer<typeof addDeviceSchema>;

interface DiscoveredDevice {
  ip: string;
  gwId: string;
  version: string;
  productKey: string;
  suggestedType: string;
  alreadyAdded: boolean;
  encrypt: boolean;
}

interface DiscoveryResult {
  found: number;
  devices: DiscoveredDevice[];
  message: string;
}

const DEVICE_TYPE_LABELS: Record<string, string> = {
  switch: "Ключ", relay: "Реле", light: "Лампа", rgb_light: "RGB Светлина",
  dimmer: "Диммер", socket: "Контакт", curtain: "Завеси", thermostat: "Термостат",
  temperature_sensor: "Сензор Темп.", humidity_sensor: "Сензор Вл.", motion_sensor: "Сензор Движение",
  door_sensor: "Сензор Врата", smoke_detector: "Пожарен Детектор", camera: "Камера",
  fan: "Вентилатор", ir_remote: "IR Дистанционно",
};

export default function Devices() {
  const { data: devices, isLoading } = useListDevices();
  const [search, setSearch] = useState("");
  const [filterRoom, setFilterRoom] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<DiscoveryResult | null>(null);
  const [selectedForImport, setSelectedForImport] = useState<Set<string>>(new Set());
  const [importData, setImportData] = useState<Record<string, { name: string; room: string; localKey: string; type: string }>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [importDone, setImportDone] = useState(false);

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
    defaultValues: { mode: "auto", type: "switch", protocolVersion: "3.3" }
  });

  const rooms = Array.from(new Set(devices?.map(d => d.room) || []));

  const filteredDevices = devices?.filter(d => {
    const matchesSearch = (d.nameBg || d.name).toLowerCase().includes(search.toLowerCase());
    const matchesRoom = filterRoom ? d.room === filterRoom : true;
    return matchesSearch && matchesRoom;
  });

  const onSubmit = (data: AddDeviceForm) => {
    addDevice({ data: { ...data, tuyaDeviceId: data.tuyaDeviceId || undefined } });
  };

  const startScan = async () => {
    setIsScanning(true);
    setScanResult(null);
    setSelectedForImport(new Set());
    setImportData({});
    setImportDone(false);
    try {
      const res = await fetch("/api/devices/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeout: 6000 }),
      });
      const data: DiscoveryResult = await res.json();
      setScanResult(data);
      // Pre-select non-added devices
      const preSelected = new Set<string>(
        data.devices.filter(d => !d.alreadyAdded).map(d => d.gwId || d.ip)
      );
      setSelectedForImport(preSelected);
      // Init import data
      const initData: typeof importData = {};
      data.devices.forEach(d => {
        const key = d.gwId || d.ip;
        initData[key] = { name: `Устройство ${d.ip}`, room: "Хол", localKey: "", type: d.suggestedType };
      });
      setImportData(initData);
    } catch {
      setScanResult({ found: 0, devices: [], message: "Грешка при свързване със сървъра за сканиране." });
    } finally {
      setIsScanning(false);
    }
  };

  const toggleSelect = (key: string) => {
    setSelectedForImport(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const doImport = async () => {
    if (selectedForImport.size === 0) return;
    setIsImporting(true);
    const toImport = scanResult!.devices
      .filter(d => selectedForImport.has(d.gwId || d.ip) && !d.alreadyAdded)
      .map(d => {
        const key = d.gwId || d.ip;
        const extra = importData[key] || {};
        return {
          ip: d.ip,
          gwId: d.gwId,
          version: d.version,
          suggestedType: extra.type || d.suggestedType,
          name: extra.name || `Устройство ${d.ip}`,
          room: extra.room || "Хол",
          localKey: extra.localKey || "",
        };
      });

    try {
      await fetch("/api/devices/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ devices: toImport }),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
      setImportDone(true);
    } catch {
      alert("Грешка при импортиране.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Устройства</h1>
          <p className="text-muted-foreground">Управление на всички свързани Tuya модули.</p>
        </div>
        <div className="flex gap-3 flex-wrap">
          <Button
            variant="outline"
            onClick={() => { setIsScanModalOpen(true); setScanResult(null); setImportDone(false); }}
            className="gap-2 border-primary/30 text-primary hover:bg-primary/10"
          >
            <ScanLine size={18} />
            Сканирай мрежата
          </Button>
          <Button onClick={() => setIsAddModalOpen(true)} className="gap-2">
            <Plus size={18} />
            Добави устройство
          </Button>
        </div>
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
          <Badge variant={filterRoom === null ? "default" : "outline"} className="cursor-pointer shrink-0" onClick={() => setFilterRoom(null)}>
            Всички стаи
          </Badge>
          {rooms.map(room => (
            <Badge key={room} variant={filterRoom === room ? "default" : "outline"} className="cursor-pointer shrink-0" onClick={() => setFilterRoom(room)}>
              {room}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Device Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} className="p-5 h-48 animate-pulse bg-muted/20 border-white/5" />
          ))}
        </div>
      ) : filteredDevices?.length === 0 ? (
        <Card className="p-12 text-center border-dashed bg-card/20">
          <Cpu className="mx-auto text-muted-foreground mb-4 opacity-50" size={48} />
          <h3 className="text-xl font-bold mb-2">Не са намерени устройства</h3>
          <p className="text-muted-foreground mb-6">Сканирайте мрежата или добавете устройство ръчно.</p>
          <Button variant="outline" onClick={() => { setIsScanModalOpen(true); setScanResult(null); }} className="gap-2 border-primary/30 text-primary">
            <ScanLine size={18} /> Сканирай мрежата
          </Button>
        </Card>
      ) : (
        <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" layout>
          <AnimatePresence>
            {filteredDevices?.map(device => (
              <motion.div key={device.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.2 }}>
                <DeviceCard device={device} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* ── SCAN MODAL ── */}
      {isScanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-2xl my-8">
            <Card className="p-6 md:p-8">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-bold font-display flex items-center gap-2">
                    <Wifi size={22} className="text-primary" /> Сканиране на мрежата
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">Открива Tuya устройства в локалната Wi-Fi мрежа без интернет</p>
                </div>
                <button onClick={() => setIsScanModalOpen(false)} className="text-muted-foreground hover:text-white text-2xl leading-none">&times;</button>
              </div>

              {/* How it works info */}
              {!scanResult && !isScanning && (
                <div className="mb-6 p-4 rounded-xl bg-primary/5 border border-primary/20 space-y-2 text-sm text-muted-foreground">
                  <p className="font-semibold text-white">Как работи:</p>
                  <ul className="space-y-1 list-disc list-inside">
                    <li>Изпраща UDP broadcast в локалната мрежа</li>
                    <li>Tuya устройства отговарят автоматично</li>
                    <li>Работи <strong className="text-primary">без интернет</strong> — само локална мрежа</li>
                    <li>Устройствата трябва да са <strong className="text-white">вече свързани</strong> към Wi-Fi</li>
                  </ul>
                </div>
              )}

              {isScanning && (
                <div className="flex flex-col items-center justify-center py-12 gap-4">
                  <div className="relative">
                    <div className="w-20 h-20 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                    <Wifi size={28} className="absolute inset-0 m-auto text-primary" />
                  </div>
                  <p className="text-primary font-medium animate-pulse">Сканиране на мрежата...</p>
                  <p className="text-sm text-muted-foreground">Изчакайте около 6 секунди</p>
                </div>
              )}

              {importDone && (
                <div className="flex flex-col items-center justify-center py-10 gap-4">
                  <CheckCircle2 size={56} className="text-green-400" />
                  <h3 className="text-xl font-bold text-green-400">Импортирането е успешно!</h3>
                  <p className="text-muted-foreground text-sm">Устройствата са добавени. Не забравяйте да въведете Local Key за всяко от тях.</p>
                  <Button onClick={() => setIsScanModalOpen(false)}>Затвори</Button>
                </div>
              )}

              {scanResult && !isScanning && !importDone && (
                <div className="space-y-4">
                  {/* Result summary */}
                  <div className={`flex items-center gap-3 p-3 rounded-xl ${scanResult.found > 0 ? "bg-green-500/10 border border-green-500/20" : "bg-yellow-500/10 border border-yellow-500/20"}`}>
                    {scanResult.found > 0
                      ? <CheckCircle2 size={20} className="text-green-400 shrink-0" />
                      : <AlertCircle size={20} className="text-yellow-400 shrink-0" />
                    }
                    <p className="text-sm">{scanResult.message}</p>
                  </div>

                  {scanResult.devices.length > 0 && (
                    <>
                      <p className="text-sm text-muted-foreground">Изберете устройства за импортиране и попълнете данните:</p>
                      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {scanResult.devices.map(dev => {
                          const key = dev.gwId || dev.ip;
                          const isSelected = selectedForImport.has(key);
                          const data = importData[key] || { name: "", room: "Хол", localKey: "", type: dev.suggestedType };
                          return (
                            <div key={key} className={`rounded-xl border p-4 transition-all ${dev.alreadyAdded ? "opacity-50 border-white/10" : isSelected ? "border-primary/50 bg-primary/5" : "border-white/10"}`}>
                              <div className="flex items-start gap-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected && !dev.alreadyAdded}
                                  disabled={dev.alreadyAdded}
                                  onChange={() => toggleSelect(key)}
                                  className="mt-1 w-4 h-4 accent-primary"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-sm text-primary">{dev.ip}</span>
                                    <Badge variant="outline" className="text-xs">v{dev.version}</Badge>
                                    {dev.alreadyAdded && <Badge variant="outline" className="text-xs text-green-400 border-green-400/30">Вече добавено</Badge>}
                                    {dev.encrypt && <Badge variant="outline" className="text-xs text-yellow-400 border-yellow-400/30">Шифровано</Badge>}
                                  </div>
                                  {dev.gwId && <p className="text-xs text-muted-foreground mt-1 truncate">ID: {dev.gwId}</p>}

                                  {!dev.alreadyAdded && isSelected && (
                                    <div className="grid grid-cols-2 gap-2 mt-3">
                                      <div>
                                        <label className="text-xs text-muted-foreground">Название</label>
                                        <Input
                                          value={data.name}
                                          onChange={e => setImportData(prev => ({ ...prev, [key]: { ...prev[key], name: e.target.value } }))}
                                          placeholder="Моето устройство"
                                          className="h-8 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-muted-foreground">Стая</label>
                                        <Input
                                          value={data.room}
                                          onChange={e => setImportData(prev => ({ ...prev, [key]: { ...prev[key], room: e.target.value } }))}
                                          placeholder="Хол"
                                          className="h-8 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs text-muted-foreground">Тип</label>
                                        <select
                                          value={data.type}
                                          onChange={e => setImportData(prev => ({ ...prev, [key]: { ...prev[key], type: e.target.value } }))}
                                          className="h-8 w-full rounded-lg border border-border bg-input/50 px-2 text-sm text-foreground mt-1"
                                        >
                                          {Object.entries(DEVICE_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                        </select>
                                      </div>
                                      <div>
                                        <label className="text-xs text-muted-foreground">Local Key</label>
                                        <Input
                                          value={data.localKey}
                                          onChange={e => setImportData(prev => ({ ...prev, [key]: { ...prev[key], localKey: e.target.value } }))}
                                          placeholder="16-символен ключ"
                                          type="password"
                                          className="h-8 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/10">
                        <p className="text-sm text-muted-foreground">{selectedForImport.size} избрани за импортиране</p>
                        <div className="flex gap-3">
                          <Button variant="outline" onClick={startScan} disabled={isImporting} className="gap-2">
                            <ScanLine size={16} /> Сканирай пак
                          </Button>
                          <Button onClick={doImport} disabled={selectedForImport.size === 0 || isImporting} className="gap-2">
                            {isImporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                            Импортирай
                          </Button>
                        </div>
                      </div>
                    </>
                  )}

                  {scanResult.found === 0 && (
                    <Button onClick={startScan} className="w-full gap-2" variant="outline">
                      <ScanLine size={18} /> Сканирай отново
                    </Button>
                  )}
                </div>
              )}

              {!isScanning && !scanResult && !importDone && (
                <Button onClick={startScan} className="w-full gap-2 h-14 text-base">
                  <ScanLine size={22} />
                  Стартирай сканирането
                </Button>
              )}
            </Card>
          </motion.div>
        </div>
      )}

      {/* ── ADD DEVICE MODAL ── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-lg my-8">
            <Card className="p-6 md:p-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold font-display">Ново Устройство</h2>
                <button onClick={() => setIsAddModalOpen(false)} className="text-muted-foreground hover:text-white text-2xl leading-none">&times;</button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Техническо имe</Label>
                    <Input {...register("name")} placeholder="Main Light" />
                    {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Българско ime (за Мони)</Label>
                    <Input {...register("nameBg")} placeholder="Главна лампа" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Тип устройство</Label>
                    <select {...register("type")} className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary appearance-none">
                      {Object.entries(DEVICE_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Стая</Label>
                    <Input {...register("room")} placeholder="Хол" />
                    {errors.room && <p className="text-xs text-destructive">{errors.room.message}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Режим</Label>
                    <select {...register("mode")} className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary appearance-none">
                      <option value="auto">Автоматичен</option>
                      <option value="local">Само Локален</option>
                      <option value="cloud">Само Облак</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Протокол</Label>
                    <select {...register("protocolVersion")} className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary appearance-none">
                      <option value="3.3">3.3 (препоръчан)</option>
                      <option value="3.1">3.1 (стари устройства)</option>
                      <option value="3.4">3.4 (нови)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Tuya Device ID <span className="text-muted-foreground text-xs">(опционално)</span></Label>
                  <Input {...register("tuyaDeviceId")} placeholder="eb1234567890abcdef" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Local IP</Label>
                    <Input {...register("localIp")} placeholder="192.168.1.100" />
                  </div>
                  <div className="space-y-2">
                    <Label>Local Key</Label>
                    <Input {...register("localKey")} placeholder="16-символен ключ" type="password" />
                  </div>
                </div>

                <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-white/10">
                  <Button type="button" variant="ghost" onClick={() => setIsAddModalOpen(false)}>Отказ</Button>
                  <Button type="submit" disabled={isAdding}>{isAdding ? "Запазване..." : "Запази"}</Button>
                </div>
              </form>
            </Card>
          </motion.div>
        </div>
      )}
    </div>
  );
}
