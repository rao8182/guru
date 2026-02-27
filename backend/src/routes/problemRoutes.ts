import { Router } from "express";
import {
  getProblemById,
  getProblems,
  likeProblem,
  searchProblems,
  triggerIngestion
} from "../controllers/problemsController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.get("/problems", asyncHandler(getProblems));
router.get("/problems/:id", asyncHandler(getProblemById));
router.post("/problems/:id/like", asyncHandler(likeProblem));
router.get("/search", asyncHandler(searchProblems));
router.post("/admin/ingest", asyncHandler(triggerIngestion));

export default router;
