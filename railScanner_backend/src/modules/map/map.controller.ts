import type { RequestHandler } from "express";
import { getLineFeatures, getStationFeatures } from "./map.service.js";

function sendGeoJson(loadFeatures: typeof getStationFeatures): RequestHandler {
  return async (req, res, next) => {
    try {
      const { body, etag } = await loadFeatures();
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", "public, max-age=3600");
      if (req.fresh) {
        res.status(304).end();
        return;
      }
      res.status(200).json(body);
    } catch (error) {
      next(error);
    }
  };
}

export const getStations = sendGeoJson(getStationFeatures);
export const getLines = sendGeoJson(getLineFeatures);