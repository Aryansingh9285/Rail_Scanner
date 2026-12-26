import { Router } from "express";
import { getLines, getStations } from "./map.controller.js";

export const mapRouter = Router();

mapRouter.get("/stations", getStations);
mapRouter.get("/lines", getLines);