import { Router, type IRouter } from "express";
import healthRouter from "./health";
import devicesRouter from "./devices";
import automationsRouter from "./automations";
import settingsRouter from "./settings";
import voiceRouter from "./voice";
import discoverRouter from "./discover";

const router: IRouter = Router();

router.use(healthRouter);
router.use(discoverRouter);
router.use(devicesRouter);
router.use(automationsRouter);
router.use(settingsRouter);
router.use(voiceRouter);

export default router;
