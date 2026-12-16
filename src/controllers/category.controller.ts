import { NextFunction, Request, Response } from "express";
import { NotFoundError } from "../errors";
import { categoryService } from "../services/category.service";

export const categoryController = {
  async list(_req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await categoryService.list());
    } catch (err) {
      next(err);
    }
  },

  async get(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await categoryService.get(req.params.id));
    } catch (err) {
      if (err instanceof NotFoundError) {
        res.status(404).json({ message: "Catégorie introuvable" });
        return;
      }
      next(err);
    }
  },
};
