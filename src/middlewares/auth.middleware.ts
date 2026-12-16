import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";

export type AuthUser = { id: string; email: string; isAdmin: boolean };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** 401 si pas de jeton valide. Remplit req.user sinon. */
export function authenticate(req: Request, res: Response, next: NextFunction) {
  const [scheme, token, ...rest] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token || rest.length > 0) {
    res.status(401).json({ message: "Authentification requise" });
    return;
  }

  try {
    // algorithms : on impose HS256 (refuse notamment alg "none")
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Payload invalide");
    }
    req.user = {
      id: payload.sub,
      email: String(payload.email),
      isAdmin: payload.isAdmin === true,
    };
    next();
  } catch {
    res.status(401).json({ message: "Jeton invalide ou expiré" });
  }
}

/** 403 si connecté mais pas admin. À placer après authenticate. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) {
    res.status(403).json({ message: "Droits administrateur requis" });
    return;
  }
  next();
}
