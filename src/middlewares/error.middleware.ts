import { NextFunction, Request, Response } from "express";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ message: "Ressource introuvable" });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Erreurs du parseur JSON d'Express : ce sont des erreurs client, pas serveur
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.parse.failed") {
    res.status(400).json({ message: "JSON invalide" });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ message: "Corps de requête trop volumineux" });
    return;
  }

  // Le détail reste dans les logs, jamais dans la réponse
  console.error(err);
  res.status(500).json({ message: "Erreur interne du serveur" });
}
