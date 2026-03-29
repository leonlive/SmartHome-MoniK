import React, { useState } from "react";
import { useListDevices, useAddDevice } from "@workspace/api-client-react";
import { DeviceCard } from "@/components/device-card";
import { Card, Button, Input, Label, Badge } from "@/components/ui";
import {
  Plus, Search, Cpu, Wifi, ScanLine, CheckCircle2, AlertCircle,
  Loader2, Download, Bluetooth, Radio, Zap, Info, ChevronDown, ChevronUp
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

// ─── Protocol definitions — matches Tuya's full protocol stack ───
const PROTOCOLS = [
  {
    id: "wifi", label: "Wi-Fi 2.4GHz", freq: "2.4 GHz", icon: "wifi",
    needsGateway: false, color: "blue",
    desc: "Директна Wi-Fi връзка. Стандартните Tuya устройства.",
    devices: ["Ключове", "Лампи", "Контакти", "Термостати", "Камери"]
  },
  {
    id: "ble", label: "Bluetooth LE", freq: "2.4 GHz (BLE)", icon: "bt",
    needsGateway: true, gatewayType: "ble_gateway", color: "violet",
    desc: "Bluetooth Low Energy. Малки устройства на батерия. Изисква BLE Gateway за дистанционен достъп.",
    devices: ["Малки сензори", "Бутони", "Ключалки", "Термометри"]
  },
  {
    id: "ble_mesh", label: "Bluetooth Mesh", freq: "2.4 GHz (BLE Mesh)", icon: "bt",
    needsGateway: true, gatewayType: "ble_gateway", color: "violet",
    desc: "Bluetooth Mesh мрежа. Лампите се свързват помежду си. Изисква Mesh Gateway.",
    devices: ["RGB крушки", "LED панели", "Лентови лампи"]
  },
  {
    id: "zigbee", label: "Zigbee", freq: "2.4 GHz (Zigbee)", icon: "zap",
    needsGateway: true, gatewayType: "zigbee_hub", color: "green",
    desc: "Nisko-мощностна mesh мрежа. Идеален за много устройства. Изисква Zigbee Gateway.",
    devices: ["Ключове", "Сензори", "Завеси", "Термостати", "Крушки"]
  },
  {
    id: "rf_433", label: "RF 433 MHz", freq: "433 MHz", icon: "radio",
    needsGateway: true, gatewayType: "rf_gateway", color: "orange",
    desc: "Нискочестотно радио. Пробива стени и тавани. Изисква RF Gateway. Много ключове и завеси работят на тази честота.",
    devices: ["RF ключове", "Завеси", "Жалузи", "Гаражни врати"]
  },
  {
    id: "rf_433_92", label: "RF 433.92 MHz", freq: "433.92 MHz", icon: "radio",
    needsGateway: true, gatewayType: "rf_gateway", color: "orange",
    desc: "Точна честота 433.92 MHz — европейски стандарт. Повечето RF дистанционни в Европа.",
    devices: ["Европейски RF дистанционни", "Охранителни системи", "RF ключове"]
  },
  {
    id: "rf_315", label: "RF 315 MHz", freq: "315 MHz", icon: "radio",
    needsGateway: true, gatewayType: "rf_gateway", color: "orange",
    desc: "315 MHz RF — използва се в САЩ и Азия. Гаражни врати, охранителни системи.",
    devices: ["Американски гаражни врати", "Охранителни панели"]
  },
  {
    id: "rf_868", label: "RF 868 MHz", freq: "868 MHz", icon: "radio",
    needsGateway: true, gatewayType: "rf_gateway", color: "orange",
    desc: "868 MHz — европейски RF с по-дълъг обхват и по-малко смущения от Wi-Fi.",
    devices: ["Z-Wave устройства", "LoRa сензори", "Умни електромери"]
  },
  {
    id: "ir", label: "Инфрачервено (IR)", freq: "38 kHz", icon: "zap",
    needsGateway: true, gatewayType: "ir_hub", color: "red",
    desc: "Инфрачервено — научи IR кодове от всяко дистанционно. Изисква IR Blaster в стаята.",
    devices: ["Телевизори", "Климатици", "HI-FI системи", "Проектори"]
  },
  {
    id: "matter_wifi", label: "Matter (Wi-Fi)", freq: "2.4 / 5 GHz", icon: "wifi",
    needsGateway: false, color: "blue",
    desc: "Нов универсален стандарт Matter. Съвместим с Apple Home, Google Home, Alexa и Tuya едновременно.",
    devices: ["Нови Matter ключове", "Matter лампи", "Matter контакти"]
  },
  {
    id: "matter_thread", label: "Matter (Thread)", freq: "2.4 GHz (Thread)", icon: "zap",
    needsGateway: true, gatewayType: "zigbee_hub", color: "green",
    desc: "Matter over Thread mesh мрежа. Изисква Thread Border Router (Apple HomePod, Google Nest Hub).",
    devices: ["Matter сензори", "Matter ключове"]
  },
  {
    id: "nb_iot", label: "NB-IoT / LTE", freq: "LTE (SIM)", icon: "radio",
    needsGateway: false, color: "violet",
    desc: "Мобилна мрежа с SIM карта. За устройства на открито без Wi-Fi достъп.",
    devices: ["Умни електромери", "GPS тракери", "Уличен осветителни стълбове"]
  },
] as const;

type ProtocolId = typeof PROTOCOLS[number]["id"];

const DEVICE_TYPE_OPTIONS = [
  { group: "Ключове и релета", items: [
    { v: "switch", l: "Ключ (Switch)" }, { v: "relay", l: "Реле" },
    { v: "double_switch", l: "Двоен ключ" }, { v: "triple_switch", l: "Троен ключ" },
    { v: "rf_switch", l: "RF Ключ (433/868 MHz)" }, { v: "socket", l: "Контакт/Розетка" },
    { v: "power_strip", l: "Разклонител" },
  ]},
  { group: "Осветление", items: [
    { v: "light", l: "Лампа" }, { v: "rgb_light", l: "RGB Лампа" },
    { v: "dimmer", l: "Диммер" }, { v: "led_strip", l: "LED Лента" },
  ]},
  { group: "Климатизация", items: [
    { v: "thermostat", l: "Термостат" }, { v: "fan", l: "Вентилатор" },
    { v: "humidifier", l: "Овлажнител" }, { v: "heater", l: "Отоплител" },
    { v: "air_purifier", l: "Пречиствател на въздух" },
  ]},
  { group: "Завеси и врати", items: [
    { v: "curtain", l: "Завеси/Щори" }, { v: "rf_curtain", l: "RF Завеси (433 MHz)" },
    { v: "garage_door", l: "Гаражна врата" }, { v: "lock", l: "Умна ключалка" },
  ]},
  { group: "Сензори", items: [
    { v: "temperature_sensor", l: "Сензор Температура" }, { v: "humidity_sensor", l: "Сензор Влажност" },
    { v: "motion_sensor", l: "Сензор Движение" }, { v: "door_sensor", l: "Сензор Врата/Прозорец" },
    { v: "smoke_detector", l: "Пожарен Детектор" }, { v: "water_leak_sensor", l: "Сензор Вода/Наводнение" },
    { v: "co2_sensor", l: "Сензор CO₂" }, { v: "air_quality_sensor", l: "Качество на въздух" },
  ]},
  { group: "Охрана", items: [
    { v: "camera", l: "Камера" }, { v: "alarm", l: "Алармена сирена" }, { v: "doorbell", l: "Видеозвънец" },
  ]},
  { group: "IR & RF дистанционни", items: [
    { v: "ir_blaster", l: "IR Blaster (универсално дистанционно)" },
    { v: "ir_ac", l: "Климатик (чрез IR)" }, { v: "ir_tv", l: "Телевизор (чрез IR)" },
    { v: "rf_remote", l: "RF Дистанционно копиращо устройство" },
  ]},
  { group: "Хъбове / Гейтуей", items: [
    { v: "zigbee_hub", l: "Zigbee Gateway" }, { v: "rf_gateway", l: "RF 433/868 MHz Gateway" },
    { v: "ble_gateway", l: "Bluetooth (BLE) Gateway" }, { v: "ir_hub", l: "IR Hub (IR Blaster с Wi-Fi)" },
  ]},
  { group: "Друго", items: [
    { v: "vacuum", l: "Прахосмукачка-робот" },
  ]},
] as const;

const addDeviceSchema = z.object({
  name: z.string().min(2, "Минимум 2 символа"),
  nameBg: z.string().optional(),
  type: z.string().min(1, "Изберете тип"),
  room: z.string().min(1, "Въведете стая"),
  mode: z.enum(["local", "cloud", "auto"]),
  commProtocol: z.string().default("wifi"),
  tuyaDeviceId: z.string().optional(),
  localIp: z.string().optional(),
  localKey: z.string().optional(),
  protocolVersion: z.enum(["3.1", "3.3", "3.4"]).optional(),
  parentDeviceId: z.string().optional(),
  rfFrequency: z.string().optional(),
  bleMac: z.string().optional(),
  zigbeeAddr: z.string().optional(),
});
type AddDeviceForm = z.infer<typeof addDeviceSchema>;

interface DiscoveredDevice {
  ip: string; gwId: string; version: string; productKey: string;
  suggestedType: string; alreadyAdded: boolean; encrypt: boolean;
}
interface DiscoveryResult { found: number; devices: DiscoveredDevice[]; message: string; }

// ─── Bluetooth scanning via Web Bluetooth API ───
interface BleDevice { id: string; name: string; rssi?: number; }

async function scanBluetooth(): Promise<BleDevice[]> {
  if (!navigator.bluetooth) throw new Error("no_bt");
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      "00001800-0000-1000-8000-00805f9b34fb",
      "0000a201-0000-1000-8000-00805f9b34fb", // Tuya BLE service
    ],
  });
  return [{ id: device.id, name: device.name || "Непознато BLE устройство" }];
}

export default function Devices() {
  const { data: devices, isLoading } = useListDevices();
  const [search, setSearch] = useState("");
  const [filterRoom, setFilterRoom] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [scanTab, setScanTab] = useState<"wifi" | "bluetooth">("wifi");

  // Wi-Fi scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<DiscoveryResult | null>(null);
  const [selectedForImport, setSelectedForImport] = useState<Set<string>>(new Set());
  const [importData, setImportData] = useState<Record<string, { name: string; room: string; localKey: string; type: string }>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [importDone, setImportDone] = useState(false);

  // BLE scan state
  const [bleDevices, setBleDevices] = useState<BleDevice[]>([]);
  const [isBleScanning, setIsBleScanning] = useState(false);
  const [bleError, setBleError] = useState<string | null>(null);

  // Protocol helper state in add modal
  const [showProtoInfo, setShowProtoInfo] = useState(false);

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

  const { register, handleSubmit, watch, formState: { errors }, reset, setValue } = useForm<AddDeviceForm>({
    resolver: zodResolver(addDeviceSchema),
    defaultValues: { mode: "auto", type: "switch", commProtocol: "wifi", protocolVersion: "3.3" }
  });

  const selectedProtocol = watch("commProtocol");
  const protoInfo = PROTOCOLS.find(p => p.id === selectedProtocol);
  const rooms = Array.from(new Set(devices?.map(d => d.room) || []));
  const filteredDevices = devices?.filter(d => {
    const matchesSearch = (d.nameBg || d.name).toLowerCase().includes(search.toLowerCase());
    const matchesRoom = filterRoom ? d.room === filterRoom : true;
    return matchesSearch && matchesRoom;
  });

  const onSubmit = (data: AddDeviceForm) => addDevice({ data } as any);

  // Wi-Fi scan
  const startScan = async () => {
    setIsScanning(true); setScanResult(null); setSelectedForImport(new Set()); setImportData({}); setImportDone(false);
    try {
      const res = await fetch("/api/devices/discover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ timeout: 6000 }) });
      const data: DiscoveryResult = await res.json();
      setScanResult(data);
      const preSelected = new Set<string>(data.devices.filter(d => !d.alreadyAdded).map(d => d.gwId || d.ip));
      setSelectedForImport(preSelected);
      const initData: typeof importData = {};
      data.devices.forEach(d => { const k = d.gwId || d.ip; initData[k] = { name: `Устройство ${d.ip}`, room: "Хол", localKey: "", type: d.suggestedType }; });
      setImportData(initData);
    } catch { setScanResult({ found: 0, devices: [], message: "Грешка при свързване." }); }
    finally { setIsScanning(false); }
  };

  // Bluetooth scan
  const startBleScan = async () => {
    setIsBleScanning(true); setBleError(null); setBleDevices([]);
    try {
      const found = await scanBluetooth();
      setBleDevices(found);
    } catch (e: any) {
      if (e.message === "no_bt") setBleError("Bluetooth не се поддържа от браузъра. Използвайте Chrome на Android или Desktop.");
      else if (e.message?.includes("cancelled") || e.name === "NotFoundError") setBleError(null);
      else setBleError("Грешка при Bluetooth сканирането: " + e.message);
    } finally { setIsBleScanning(false); }
  };

  const toggleSelect = (key: string) => {
    setSelectedForImport(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  };

  const doImport = async () => {
    if (selectedForImport.size === 0) return;
    setIsImporting(true);
    const toImport = scanResult!.devices.filter(d => selectedForImport.has(d.gwId || d.ip) && !d.alreadyAdded).map(d => {
      const k = d.gwId || d.ip; const extra = importData[k] || {};
      return { ip: d.ip, gwId: d.gwId, version: d.version, suggestedType: extra.type || d.suggestedType, name: extra.name || `Устройство ${d.ip}`, room: extra.room || "Хол", localKey: extra.localKey || "" };
    });
    try {
      await fetch("/api/devices/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ devices: toImport }) });
      queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
      setImportDone(true);
    } catch { alert("Грешка при импортиране."); }
    finally { setIsImporting(false); }
  };

  const protoColor: Record<string, string> = {
    blue: "text-blue-400 border-blue-400/30 bg-blue-400/10",
    violet: "text-violet-400 border-violet-400/30 bg-violet-400/10",
    green: "text-green-400 border-green-400/30 bg-green-400/10",
    orange: "text-orange-400 border-orange-400/30 bg-orange-400/10",
    red: "text-red-400 border-red-400/30 bg-red-400/10",
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Устройства</h1>
          <p className="text-muted-foreground">Управление на всички Tuya устройства — Wi-Fi, BLE, Zigbee, RF, IR и More.</p>
        </div>
        <div className="flex gap-3 flex-wrap">
          <Button variant="outline" onClick={() => { setIsScanModalOpen(true); setScanResult(null); setImportDone(false); setBleDevices([]); setBleError(null); }} className="gap-2 border-primary/30 text-primary hover:bg-primary/10">
            <ScanLine size={18} /> Сканирай мрежата
          </Button>
          <Button onClick={() => setIsAddModalOpen(true)} className="gap-2">
            <Plus size={18} /> Добави устройство
          </Button>
        </div>
      </div>

      {/* Protocol legend */}
      <div className="flex flex-wrap gap-2">
        {[
          { color: "bg-blue-400", label: "Wi-Fi / Matter" },
          { color: "bg-violet-400", label: "Bluetooth / BLE" },
          { color: "bg-green-400", label: "Zigbee" },
          { color: "bg-orange-400", label: "RF 315/433/868 MHz" },
          { color: "bg-red-400", label: "IR инфрачервено" },
        ].map(p => (
          <span key={p.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={`w-2 h-2 rounded-full ${p.color}`} /> {p.label}
          </span>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col md:flex-row gap-4 items-center">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
          <Input placeholder="Търсене по име..." className="pl-10 bg-background/50 border-white/10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          <Badge variant={filterRoom === null ? "default" : "outline"} className="cursor-pointer shrink-0" onClick={() => setFilterRoom(null)}>Всички стаи</Badge>
          {rooms.map(room => (
            <Badge key={room} variant={filterRoom === room ? "default" : "outline"} className="cursor-pointer shrink-0" onClick={() => setFilterRoom(room)}>{room}</Badge>
          ))}
        </div>
      </Card>

      {/* Device Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1,2,3,4,5,6].map(i => <Card key={i} className="p-5 h-48 animate-pulse bg-muted/20 border-white/5" />)}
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

      {/* ══ SCAN MODAL ══ */}
      {isScanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-2xl my-8">
            <Card className="p-6 md:p-8">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold font-display flex items-center gap-2">
                  <ScanLine size={22} className="text-primary" /> Сканиране за устройства
                </h2>
                <button onClick={() => setIsScanModalOpen(false)} className="text-muted-foreground hover:text-white text-2xl leading-none">&times;</button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-white/10 mb-6">
                <button onClick={() => setScanTab("wifi")} className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${scanTab === "wifi" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-white"}`}>
                  <Wifi size={16} /> Wi-Fi / LAN (UDP)
                </button>
                <button onClick={() => setScanTab("bluetooth")} className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${scanTab === "bluetooth" ? "border-violet-400 text-violet-400" : "border-transparent text-muted-foreground hover:text-white"}`}>
                  <Bluetooth size={16} /> Bluetooth (BLE)
                </button>
              </div>

              {/* Wi-Fi tab */}
              {scanTab === "wifi" && (
                <div className="space-y-4">
                  {!isScanning && !scanResult && !importDone && (
                    <>
                      <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/20 text-sm text-muted-foreground space-y-1">
                        <p className="font-semibold text-white mb-2">Сканира за:</p>
                        <p>• Wi-Fi Tuya устройства (UDP порт 6666/6667/7000)</p>
                        <p>• Работи <strong className="text-blue-400">без интернет</strong> — само локална мрежа</p>
                        <p>• Устройствата трябва вече да са свързани с Wi-Fi рутера</p>
                        <p className="text-yellow-400 pt-1">⚠ RF/Zigbee/BLE устройства се виждат чрез техния Gateway (ако е Wi-Fi)</p>
                      </div>
                      <Button onClick={startScan} className="w-full gap-2 h-14 text-base"><ScanLine size={22} /> Стартирай Wi-Fi сканирането</Button>
                    </>
                  )}

                  {isScanning && (
                    <div className="flex flex-col items-center justify-center py-12 gap-4">
                      <div className="relative"><div className="w-20 h-20 rounded-full border-4 border-primary/20 border-t-primary animate-spin" /><Wifi size={28} className="absolute inset-0 m-auto text-primary" /></div>
                      <p className="text-primary font-medium animate-pulse">Сканиране на мрежата...</p>
                      <p className="text-sm text-muted-foreground">Изчакайте около 6 секунди</p>
                    </div>
                  )}

                  {importDone && (
                    <div className="flex flex-col items-center py-10 gap-4">
                      <CheckCircle2 size={56} className="text-green-400" />
                      <h3 className="text-xl font-bold text-green-400">Импортирането е успешно!</h3>
                      <p className="text-muted-foreground text-sm text-center">Устройствата са добавени. За локално управление въведете Local Key за всяко от тях.</p>
                      <Button onClick={() => setIsScanModalOpen(false)}>Затвори</Button>
                    </div>
                  )}

                  {scanResult && !isScanning && !importDone && (
                    <div className="space-y-4">
                      <div className={`flex items-center gap-3 p-3 rounded-xl ${scanResult.found > 0 ? "bg-green-500/10 border border-green-500/20" : "bg-yellow-500/10 border border-yellow-500/20"}`}>
                        {scanResult.found > 0 ? <CheckCircle2 size={20} className="text-green-400 shrink-0" /> : <AlertCircle size={20} className="text-yellow-400 shrink-0" />}
                        <p className="text-sm">{scanResult.message}</p>
                      </div>

                      {scanResult.devices.length > 0 && (
                        <>
                          <p className="text-sm text-muted-foreground">Изберете устройства за импортиране:</p>
                          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                            {scanResult.devices.map(dev => {
                              const k = dev.gwId || dev.ip; const isSelected = selectedForImport.has(k); const data = importData[k] || { name: "", room: "Хол", localKey: "", type: dev.suggestedType };
                              return (
                                <div key={k} className={`rounded-xl border p-4 transition-all ${dev.alreadyAdded ? "opacity-50 border-white/10" : isSelected ? "border-primary/50 bg-primary/5" : "border-white/10"}`}>
                                  <div className="flex items-start gap-3">
                                    <input type="checkbox" checked={isSelected && !dev.alreadyAdded} disabled={dev.alreadyAdded} onChange={() => toggleSelect(k)} className="mt-1 w-4 h-4 accent-primary" />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-sm text-primary">{dev.ip}</span>
                                        <Badge variant="outline" className="text-xs">v{dev.version}</Badge>
                                        {dev.alreadyAdded && <Badge variant="outline" className="text-xs text-green-400 border-green-400/30">Вече добавено</Badge>}
                                      </div>
                                      {dev.gwId && <p className="text-xs text-muted-foreground mt-1 truncate">ID: {dev.gwId}</p>}
                                      {!dev.alreadyAdded && isSelected && (
                                        <div className="grid grid-cols-2 gap-2 mt-3">
                                          <div><label className="text-xs text-muted-foreground">Название</label><Input value={data.name} onChange={e => setImportData(p => ({ ...p, [k]: { ...p[k], name: e.target.value } }))} className="h-8 text-sm mt-1" /></div>
                                          <div><label className="text-xs text-muted-foreground">Стая</label><Input value={data.room} onChange={e => setImportData(p => ({ ...p, [k]: { ...p[k], room: e.target.value } }))} className="h-8 text-sm mt-1" /></div>
                                          <div><label className="text-xs text-muted-foreground">Тип</label>
                                            <select value={data.type} onChange={e => setImportData(p => ({ ...p, [k]: { ...p[k], type: e.target.value } }))} className="h-8 w-full rounded-lg border border-border bg-input/50 px-2 text-sm text-foreground mt-1">
                                              {DEVICE_TYPE_OPTIONS.map(g => <optgroup key={g.group} label={g.group}>{g.items.map(i => <option key={i.v} value={i.v}>{i.l}</option>)}</optgroup>)}
                                            </select>
                                          </div>
                                          <div><label className="text-xs text-muted-foreground">Local Key</label><Input value={data.localKey} onChange={e => setImportData(p => ({ ...p, [k]: { ...p[k], localKey: e.target.value } }))} type="password" className="h-8 text-sm mt-1" /></div>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10">
                            <p className="text-sm text-muted-foreground">{selectedForImport.size} избрани</p>
                            <div className="flex gap-3">
                              <Button variant="outline" onClick={startScan} disabled={isImporting} className="gap-2"><ScanLine size={16} /> Сканирай пак</Button>
                              <Button onClick={doImport} disabled={selectedForImport.size === 0 || isImporting} className="gap-2">
                                {isImporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Импортирай
                              </Button>
                            </div>
                          </div>
                        </>
                      )}
                      {scanResult.found === 0 && <Button onClick={startScan} className="w-full gap-2" variant="outline"><ScanLine size={18} /> Сканирай отново</Button>}
                    </div>
                  )}
                </div>
              )}

              {/* Bluetooth tab */}
              {scanTab === "bluetooth" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-violet-500/5 border border-violet-500/20 text-sm text-muted-foreground space-y-1">
                    <p className="font-semibold text-white mb-2">Bluetooth (BLE) сканиране:</p>
                    <p>• Използва Web Bluetooth API на браузъра</p>
                    <p>• Работи в <strong className="text-violet-400">Chrome на Android или Desktop</strong></p>
                    <p>• Не работи в Firefox, Safari или iOS</p>
                    <p>• Открива BLE устройства (Tuya BLE сензори, ключове, ключалки)</p>
                    <p className="text-yellow-400 pt-1">⚠ За пълно BLE управление е нужен Tuya BLE Gateway</p>
                  </div>

                  {!isBleScanning && bleDevices.length === 0 && !bleError && (
                    <Button onClick={startBleScan} className="w-full gap-2 h-14 text-base bg-violet-600 hover:bg-violet-700">
                      <Bluetooth size={22} /> Сканирай Bluetooth устройства
                    </Button>
                  )}

                  {isBleScanning && (
                    <div className="flex flex-col items-center py-10 gap-4">
                      <div className="relative"><div className="w-20 h-20 rounded-full border-4 border-violet-500/20 border-t-violet-500 animate-spin" /><Bluetooth size={28} className="absolute inset-0 m-auto text-violet-400" /></div>
                      <p className="text-violet-400 font-medium animate-pulse">Търсене на Bluetooth устройства...</p>
                      <p className="text-sm text-muted-foreground">Ще се отвори браузърски диалог за избор</p>
                    </div>
                  )}

                  {bleError && (
                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex gap-3">
                      <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm text-red-300">{bleError}</p>
                        <Button onClick={startBleScan} variant="outline" size="sm" className="mt-3 gap-2"><Bluetooth size={14} /> Опитай отново</Button>
                      </div>
                    </div>
                  )}

                  {bleDevices.length > 0 && (
                    <div className="space-y-3">
                      {bleDevices.map(dev => (
                        <div key={dev.id} className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 flex items-center justify-between">
                          <div>
                            <p className="font-medium flex items-center gap-2"><Bluetooth size={16} className="text-violet-400" /> {dev.name}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">ID: {dev.id}</p>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => { setValue("name", dev.name); setValue("nameBg", dev.name); setValue("commProtocol", "ble"); setValue("bleMac" as any, dev.id); setIsScanModalOpen(false); setIsAddModalOpen(true); }}>
                            + Добави
                          </Button>
                        </div>
                      ))}
                      <Button onClick={startBleScan} variant="outline" className="w-full gap-2"><Bluetooth size={16} /> Сканирай отново</Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </motion.div>
        </div>
      )}

      {/* ══ ADD DEVICE MODAL ══ */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-2xl my-8">
            <Card className="p-6 md:p-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold font-display">Ново Устройство</h2>
                <button onClick={() => { setIsAddModalOpen(false); reset(); }} className="text-muted-foreground hover:text-white text-2xl leading-none">&times;</button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

                {/* Names */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Техническо ime</Label>
                    <Input {...register("name")} placeholder="Main Light" />
                    {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Българско ime (за Мони)</Label>
                    <Input {...register("nameBg")} placeholder="Главна лампа" />
                  </div>
                </div>

                {/* Type + Room */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Тип устройство</Label>
                    <select {...register("type")} className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary appearance-none">
                      {DEVICE_TYPE_OPTIONS.map(g => (
                        <optgroup key={g.group} label={g.group}>
                          {g.items.map(i => <option key={i.v} value={i.v}>{i.l}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    {errors.type && <p className="text-xs text-destructive">{errors.type.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label>Стая</Label>
                    <Input {...register("room")} placeholder="Хол" />
                    {errors.room && <p className="text-xs text-destructive">{errors.room.message}</p>}
                  </div>
                </div>

                {/* Communication Protocol — THE CORE SELECTOR */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Комуникационен протокол</Label>
                    <button type="button" onClick={() => setShowProtoInfo(v => !v)} className="text-xs text-muted-foreground hover:text-white flex items-center gap-1">
                      <Info size={12} /> Какво е това? {showProtoInfo ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  </div>

                  {showProtoInfo && (
                    <div className="p-3 rounded-xl bg-card border border-white/10 text-xs text-muted-foreground grid grid-cols-2 gap-2">
                      <div><strong className="text-blue-400">Wi-Fi</strong> — директна мрежова връзка</div>
                      <div><strong className="text-violet-400">BLE/BT Mesh</strong> — Bluetooth (изисква BLE Gateway)</div>
                      <div><strong className="text-green-400">Zigbee</strong> — mesh, нисковолтов (изисква Zigbee Hub)</div>
                      <div><strong className="text-orange-400">RF 433/315/868</strong> — радиочестота (изисква RF Gateway)</div>
                      <div><strong className="text-red-400">IR</strong> — инфрачервено (изисква IR Blaster)</div>
                      <div><strong className="text-blue-300">Matter</strong> — нов универсален стандарт</div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-1">
                    {PROTOCOLS.map(p => (
                      <label key={p.id} className={`flex flex-col gap-1 p-3 rounded-xl border cursor-pointer transition-all ${selectedProtocol === p.id ? `border-2 ${protoColor[p.color] || "border-primary bg-primary/5"}` : "border-white/10 hover:border-white/20"}`}>
                        <input type="radio" value={p.id} {...register("commProtocol")} className="sr-only" />
                        <span className="text-xs font-semibold">{p.label}</span>
                        <span className="text-[10px] text-muted-foreground">{p.freq}</span>
                      </label>
                    ))}
                  </div>

                  {protoInfo && (
                    <div className={`p-3 rounded-xl border text-xs ${protoColor[protoInfo.color] || ""}`}>
                      <p>{protoInfo.desc}</p>
                      {protoInfo.needsGateway && (
                        <p className="mt-1 font-semibold">⚠ Изисква Gateway: добавете първо {protoInfo.gatewayType?.replace("_", " ")} устройство.</p>
                      )}
                      <p className="mt-1 text-muted-foreground">Примерни устройства: {protoInfo.devices.join(", ")}</p>
                    </div>
                  )}
                </div>

                {/* Mode */}
                <div className="space-y-2">
                  <Label>Режим на управление</Label>
                  <select {...register("mode")} className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary appearance-none">
                    <option value="auto">Автоматичен (локален → облак)</option>
                    <option value="local">Само Локален (без интернет)</option>
                    <option value="cloud">Само Облак (Tuya Cloud API)</option>
                  </select>
                </div>

                {/* Wi-Fi specific fields */}
                {(selectedProtocol === "wifi" || selectedProtocol === "matter_wifi") && (
                  <div className="space-y-4 rounded-xl border border-blue-500/20 p-4 bg-blue-500/5">
                    <p className="text-xs font-semibold text-blue-400">Wi-Fi настройки</p>
                    <div className="space-y-2">
                      <Label>Tuya Device ID <span className="text-muted-foreground text-xs">(от Tuya Developer Portal)</span></Label>
                      <Input {...register("tuyaDeviceId")} placeholder="eb1234567890abcdef" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Local IP адрес</Label>
                        <Input {...register("localIp")} placeholder="192.168.1.100" />
                      </div>
                      <div className="space-y-2">
                        <Label>Local Key (16 символа)</Label>
                        <Input {...register("localKey")} placeholder="Key за локален режим" type="password" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Версия на протокола</Label>
                      <select {...register("protocolVersion")} className="flex h-10 w-full rounded-xl border border-border bg-input/50 px-4 text-sm text-foreground appearance-none">
                        <option value="3.3">3.3 (препоръчан — повечето нови устройства)</option>
                        <option value="3.1">3.1 (по-стари устройства преди 2019)</option>
                        <option value="3.4">3.4 (най-нови устройства)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* BLE specific */}
                {(selectedProtocol === "ble" || selectedProtocol === "ble_mesh") && (
                  <div className="space-y-4 rounded-xl border border-violet-500/20 p-4 bg-violet-500/5">
                    <p className="text-xs font-semibold text-violet-400">Bluetooth настройки</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>BLE MAC адрес</Label>
                        <Input {...register("bleMac" as any)} placeholder="AA:BB:CC:DD:EE:FF" />
                      </div>
                      <div className="space-y-2">
                        <Label>Tuya Device ID</Label>
                        <Input {...register("tuyaDeviceId")} placeholder="Device ID от Tuya Cloud" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Local Key</Label>
                      <Input {...register("localKey")} placeholder="Key за BLE устройство" type="password" />
                    </div>
                  </div>
                )}

                {/* Zigbee specific */}
                {(selectedProtocol === "zigbee" || selectedProtocol === "matter_thread") && (
                  <div className="space-y-4 rounded-xl border border-green-500/20 p-4 bg-green-500/5">
                    <p className="text-xs font-semibold text-green-400">Zigbee настройки</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Tuya Device ID</Label>
                        <Input {...register("tuyaDeviceId")} placeholder="Device ID от Cloud" />
                      </div>
                      <div className="space-y-2">
                        <Label>Zigbee адрес <span className="text-muted-foreground text-xs">(опц.)</span></Label>
                        <Input {...register("zigbeeAddr" as any)} placeholder="0x1234" />
                      </div>
                    </div>
                  </div>
                )}

                {/* RF specific */}
                {(selectedProtocol === "rf_433" || selectedProtocol === "rf_433_92" || selectedProtocol === "rf_315" || selectedProtocol === "rf_868" || selectedProtocol === "rf_sub1ghz") && (
                  <div className="space-y-4 rounded-xl border border-orange-500/20 p-4 bg-orange-500/5">
                    <p className="text-xs font-semibold text-orange-400">RF настройки ({protoInfo?.freq})</p>
                    <div className="p-3 rounded-lg bg-orange-500/10 text-xs text-orange-300">
                      RF устройствата се управляват чрез RF Gateway. Добавете първо RF Gateway устройство, след което добавете RF под-устройствата.
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Tuya Device ID</Label>
                        <Input {...register("tuyaDeviceId")} placeholder="RF sub-device ID" />
                      </div>
                      <div className="space-y-2">
                        <Label>RF честота</Label>
                        <select {...register("rfFrequency" as any)} className="flex h-10 w-full rounded-xl border border-border bg-input/50 px-4 text-sm text-foreground appearance-none">
                          <option value="433">433 MHz</option>
                          <option value="433.92">433.92 MHz (Europe)</option>
                          <option value="315">315 MHz (US/Asia)</option>
                          <option value="868">868 MHz (Europe)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* IR specific */}
                {selectedProtocol === "ir" && (
                  <div className="space-y-4 rounded-xl border border-red-500/20 p-4 bg-red-500/5">
                    <p className="text-xs font-semibold text-red-400">IR инфрачервени настройки</p>
                    <div className="p-3 rounded-lg bg-red-500/10 text-xs text-red-300">
                      IR устройствата се управляват чрез IR Blaster. Добавете IR Hub, след което научете IR кодовете от всяко дистанционно.
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>IR Hub Device ID</Label>
                        <Input {...register("tuyaDeviceId")} placeholder="ID на IR Blaster-a" />
                      </div>
                      <div className="space-y-2">
                        <Label>IP на IR Hub</Label>
                        <Input {...register("localIp")} placeholder="192.168.1.x" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Local Key на IR Hub</Label>
                      <Input {...register("localKey")} placeholder="Key на IR Blaster-a" type="password" />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
                  <Button type="button" variant="ghost" onClick={() => { setIsAddModalOpen(false); reset(); }}>Отказ</Button>
                  <Button type="submit" disabled={isAdding}>{isAdding ? "Запазване..." : "Запази устройството"}</Button>
                </div>
              </form>
            </Card>
          </motion.div>
        </div>
      )}
    </div>
  );
}
