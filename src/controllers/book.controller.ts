import { NextFunction, Request, Response } from "express";
import { CategoryNotFoundError, NotFoundError } from "../errors";
import { bookService } from "../services/book.service";

// Traduit les erreurs métier en réponses HTTP ; le reste part au errorHandler
function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof NotFoundError) {
    res.status(404).json({ message: "Livre introuvable" });
    return;
  }
  if (err instanceof CategoryNotFoundError) {
    res.status(400).json({ message: "Catégorie inconnue" });
    return;
  }
  next(err);
}

export const bookController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const categoryId = req.query.categoryId as string | undefined;
      res.status(200).json(await bookService.list(categoryId));
    } catch (err) {
      handleError(err, res, next);
    }
  },

  async get(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await bookService.get(req.params.id));
    } catch (err) {
      handleError(err, res, next);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(201).json(await bookService.create(req.body));
    } catch (err) {
      handleError(err, res, next);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await bookService.update(req.params.id, req.body));
    } catch (err) {
      handleError(err, res, next);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await bookService.remove(req.params.id);
      res.status(204).send();
    } catch (err) {
      handleError(err, res, next);
    }
  },
};
