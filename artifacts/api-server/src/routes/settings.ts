import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/settings", async (req, res) => {
  try {
    let [settings] = await db.select().from(settingsTable).where(eq(settingsTable.id, "default"));
    if (!settings) {
      [settings] = await db
        .insert(settingsTable)
        .values({
          id: "default",
          networkMode: "auto",
          assistantName: "Алисия",
          language: "bg",
          voiceEnabled: true,
          darkMode: true,
        })
        .returning();
    }
    res.json(settings);
  } catch (err) {
    req.log.error({ err }, "Грешка при извличане на настройки");
    res.status(500).json({ error: "server_error", message: "Грешка при извличане на настройките" });
  }
});

router.put("/settings", async (req, res) => {
  try {
    const body = req.body;
    const existing = await db.select().from(settingsTable).where(eq(settingsTable.id, "default"));

    let settings;
    if (existing.length === 0) {
      [settings] = await db
        .insert(settingsTable)
        .values({ id: "default", ...body, networkMode: body.networkMode || "auto" })
        .returning();
    } else {
      [settings] = await db
        .update(settingsTable)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(settingsTable.id, "default"))
        .returning();
    }
    res.json(settings);
  } catch (err) {
    req.log.error({ err }, "Грешка при запазване на настройки");
    res.status(500).json({ error: "server_error", message: "Грешка при запазване на настройките" });
  }
});

export default router;
