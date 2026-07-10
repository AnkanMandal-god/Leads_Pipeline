import { Router, type IRouter } from "express";
import healthRouter from "./health";
import leadsRouter from "./leads";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(leadsRouter);
router.use(settingsRouter);

export default router;
