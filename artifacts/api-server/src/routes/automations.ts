import { Router, type IRouter } from "express";
import { db, automationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const router: IRouter = Router();

router.get("/automations", async (req, res) => {
  try {
    const automations = await db.select().from(automationsTable);
    return res.json(automations);
  } catch (err) {
    req.log.error({ err }, "Грешка при извличане на автоматизации");
    return res.status(500).json({ error: "server_error", message: "Грешка при извличане на автоматизациите" });
  }
});

router.post("/automations", async (req, res) => {
  try {
    const body = req.body;
    const id = randomUUID();
    const [automation] = await db
      .insert(automationsTable)
      .values({
        id,
        name: body.name,
        nameBg: body.nameBg || body.name,
        enabled: body.enabled ?? true,
        trigger: body.trigger,
        conditions: body.conditions || [],
        actions: body.actions,
      })
      .returning();
    return res.status(201).json(automation);
  } catch (err) {
    req.log.error({ err }, "Грешка при създаване на автоматизация");
    return res.status(500).json({ error: "server_error", message: "Грешка при създаване на автоматизацията" });
  }
});

router.put("/automations/:id", async (req, res) => {
  try {
    const body = req.body;
    const [automation] = await db
      .update(automationsTable)
      .set({
        name: body.name,
        nameBg: body.nameBg,
        enabled: body.enabled,
        trigger: body.trigger,
        conditions: body.conditions,
        actions: body.actions,
        updatedAt: new Date(),
      })
      .where(eq(automationsTable.id, req.params.id))
      .returning();
    if (!automation) {
      return res.status(404).json({ error: "not_found", message: "Автоматизацията не е намерена" });
    }
    return res.json(automation);
  } catch (err) {
    req.log.error({ err }, "Грешка при обновяване на автоматизация");
    return res.status(500).json({ error: "server_error", message: "Грешка при обновяване на автоматизацията" });
  }
});

router.delete("/automations/:id", async (req, res) => {
  try {
    await db.delete(automationsTable).where(eq(automationsTable.id, req.params.id));
    return res.json({ success: true, message: "Автоматизацията е изтрита успешно" });
  } catch (err) {
    req.log.error({ err }, "Грешка при изтриване на автоматизация");
    return res.status(500).json({ error: "server_error", message: "Грешка при изтриване на автоматизацията" });
  }
});

export default router;
