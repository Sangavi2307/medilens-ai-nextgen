import { app } from '../src/server/app.ts';
import type { NextFunction, Request, Response } from 'express';

export const maxDuration = 60;

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Vercel API error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error.' });
  }
});

export default app;
