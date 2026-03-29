import React, { useEffect } from "react";
import { useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { Card, Button, Input, Label, Switch } from "@/components/ui";
import { Save, Cloud, Server, Shield, Globe } from "lucide-react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const settingsSchema = z.object({
  assistantName: z.string().min(2, "Името трябва да е поне 2 символа"),
  networkMode: z.enum(["online", "offline", "auto"]),
  tuyaClientId: z.string().optional(),
  tuyaClientSecret: z.string().optional(),
  tuyaRegion: z.enum(["eu", "us", "cn", "in"]).optional(),
  localNetworkSubnet: z.string().optional(),
  voiceEnabled: z.boolean().optional(),
  language: z.string(),
  darkMode: z.boolean().optional()
});

type SettingsForm = z.infer<typeof settingsSchema>;

export default function Settings() {
  const { data: settings, isLoading } = useGetSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { mutate: updateSettings, isPending } = useUpdateSettings({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
        queryClient.invalidateQueries({ queryKey: ["/api/healthz"] }); // Recheck health as mode might change
        toast({
          title: "Успешно записване",
          description: "Настройките бяха запазени успешно.",
        });
      },
      onError: () => {
        toast({
          variant: "destructive",
          title: "Грешка",
          description: "Възникна проблем при запазването.",
        });
      }
    }
  });

  const { register, handleSubmit, control, reset, formState: { isDirty } } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      networkMode: "auto",
      language: "bg",
      voiceEnabled: true,
      darkMode: true
    }
  });

  useEffect(() => {
    if (settings) {
      reset({
        ...settings,
        tuyaClientId: settings.tuyaClientId || "",
        tuyaClientSecret: settings.tuyaClientSecret || "",
        tuyaRegion: settings.tuyaRegion || "eu",
        localNetworkSubnet: settings.localNetworkSubnet || "",
      });
    }
  }, [settings, reset]);

  const onSubmit = (data: SettingsForm) => {
    updateSettings({ data });
  };

  if (isLoading) {
    return (
       <div className="space-y-6 max-w-4xl mx-auto pb-20">
          <div className="h-12 w-64 bg-muted animate-pulse rounded-lg mb-8"></div>
          <Card className="h-96 bg-muted/20 animate-pulse border-white/5"></Card>
       </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-20">
      <header>
        <h1 className="text-3xl font-bold font-display">Настройки на системата</h1>
        <p className="text-muted-foreground">Конфигурирайте локалния и облачния достъп на Алисия.</p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        
        {/* General Settings */}
        <Card className="p-6 md:p-8">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-white/10">
             <div className="p-2 bg-primary/20 text-primary rounded-lg"><Globe size={20} /></div>
             <h2 className="text-xl font-semibold">Основни предпочитания</h2>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <Label className="text-muted-foreground">Име на асистента</Label>
              <Input {...register("assistantName")} className="bg-background" />
            </div>
            
            <div className="space-y-3 flex flex-col justify-center pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-muted-foreground">Гласови отговори</Label>
                <Controller
                  name="voiceEnabled"
                  control={control}
                  render={({ field }) => (
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
              </div>
              <p className="text-xs text-muted-foreground">Позволява на Алисия да говори на глас.</p>
            </div>
          </div>
        </Card>

        {/* Network & Tuya Cloud */}
        <Card className="p-6 md:p-8 border-primary/20 relative overflow-hidden">
          <div className="absolute right-0 top-0 w-64 h-64 bg-primary/5 rounded-full blur-[80px] pointer-events-none" />
          
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-white/10">
             <div className="p-2 bg-secondary/20 text-secondary rounded-lg"><Cloud size={20} /></div>
             <h2 className="text-xl font-semibold">Мрежа и Tuya Cloud</h2>
          </div>

          <div className="space-y-8">
            <div className="space-y-3">
              <Label className="text-muted-foreground mb-2 block">Режим на работа</Label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {['auto', 'local', 'online'].map((mode) => (
                  <label key={mode} className="cursor-pointer relative">
                    <input type="radio" value={mode} {...register("networkMode")} className="peer sr-only" />
                    <div className="p-4 rounded-xl border border-white/10 bg-background/50 peer-checked:border-primary peer-checked:bg-primary/10 transition-all text-center flex flex-col items-center gap-2">
                      {mode === 'auto' && <Globe size={24} className="text-primary" />}
                      {mode === 'local' && <Server size={24} className="text-secondary" />}
                      {mode === 'online' && <Cloud size={24} className="text-accent" />}
                      <span className="font-medium capitalize">{
                        mode === 'auto' ? 'Автоматичен' : mode === 'local' ? 'Строго Локален' : 'Само Облак'
                      }</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 bg-background/40 rounded-xl border border-white/5">
              <div className="space-y-3 md:col-span-2">
                <div className="flex items-center gap-2 mb-2">
                  <Shield size={16} className="text-yellow-500" />
                  <Label className="text-white font-medium">Tuya Cloud API Credentials</Label>
                </div>
                <p className="text-xs text-muted-foreground mb-4">Нужни са за автоматично откриване на устройства и облачно управление. Извлечете ги от Tuya IoT Platform.</p>
              </div>

              <div className="space-y-3">
                <Label className="text-muted-foreground">Client ID (Access ID)</Label>
                <Input {...register("tuyaClientId")} placeholder="xxxxxxxxxxxxxxxxxxxx" className="font-mono text-sm" />
              </div>
              <div className="space-y-3">
                <Label className="text-muted-foreground">Client Secret</Label>
                <Input {...register("tuyaClientSecret")} type="password" placeholder="••••••••••••••••••••" className="font-mono text-sm" />
              </div>
              
              <div className="space-y-3">
                <Label className="text-muted-foreground">Регион (Region)</Label>
                <select 
                  {...register("tuyaRegion")}
                  className="flex h-12 w-full rounded-xl border border-border bg-input/50 px-4 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary appearance-none"
                >
                  <option value="eu">Европа (eu)</option>
                  <option value="us">Америка (us)</option>
                  <option value="cn">Китай (cn)</option>
                  <option value="in">Индия (in)</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-muted-foreground">Локална подмрежа (за сканиране)</Label>
              <Input {...register("localNetworkSubnet")} placeholder="напр. 192.168.1.0/24" className="bg-background" />
              <p className="text-xs text-muted-foreground">Използва се за локално откриване на устройства без интернет.</p>
            </div>
          </div>
        </Card>

        {/* Sticky Action Bar */}
        <div className="fixed bottom-0 left-0 right-0 md:left-64 p-4 bg-background/80 backdrop-blur-xl border-t border-white/10 flex justify-end gap-4 z-40">
           <Button type="button" variant="ghost" onClick={() => reset()} disabled={!isDirty || isPending}>Отмени промените</Button>
           <Button type="submit" disabled={!isDirty} isLoading={isPending} className="gap-2 min-w-[150px]">
             <Save size={18} />
             Запази настройките
           </Button>
        </div>
      </form>
    </div>
  );
}
