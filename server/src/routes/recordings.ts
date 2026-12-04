import express, { Router } from "express";
import { HttpError } from "../services/storage";
import { convertRecordingToMp4 } from "../services/videoConversion";

export const recordingsRouter = Router();

recordingsRouter.post("/mp4", express.raw({ type: ["video/webm", "video/mp4"], limit: "300mb" }), async (req, res, next) => {
  if (!(req.is("video/webm") || req.is("video/mp4")) || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    next(new HttpError(400, "请提供非空的 MP4 或 WebM 视频"));
    return;
  }
  const controller = new AbortController();
  const stop = () => { if (!res.writableEnded) controller.abort(); };
  req.once("aborted", stop);
  res.once("close", stop);
  try {
    const mp4 = await convertRecordingToMp4(req.body, controller.signal);
    if (res.destroyed) return;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", 'attachment; filename="recording.mp4"');
    res.type("video/mp4").send(mp4);
  } catch (error) {
    if (!res.destroyed) next(error);
  } finally {
    req.off("aborted", stop);
    res.off("close", stop);
  }
});
