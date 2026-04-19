import { describe, it, expect } from "vitest";
import request from "supertest";
import express from "express";

describe("healthz", () => {
  it("returns ok", async () => {
    const app = express();
    app.get("/healthz", (_req, res) => {
      res.json({ ok: true });
    });
    const resp = await request(app).get("/healthz");
    expect(resp.status).toBe(200);
    expect(resp.body).toEqual({ ok: true });
  });
});
