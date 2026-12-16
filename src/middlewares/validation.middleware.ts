import { NextFunction, Request, Response } from "express";
import { z } from "zod";

const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email invalide"),
  password: z
    .string()
    .min(8, "8 caractères minimum")
    .max(128, "128 caractères maximum")
    .regex(/[a-z]/, "Au moins une minuscule")
    .regex(/[A-Z]/, "Au moins une majuscule")
    .regex(/[0-9]/, "Au moins un chiffre"),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis").max(128, "128 caractères maximum"),
});

const bookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullish(),
  publishedYear: z.number().int().min(1000).max(2100),
  categoryId: z.string().uuid(),
});

const idParamSchema = z.object({ id: z.string().uuid("Identifiant invalide") });

const bookQuerySchema = z.object({ categoryId: z.string().uuid().optional() });

/**
 * Valide body / params / query avec un schéma zod. Les clés inconnues sont
 * supprimées du body (ex. un "isAdmin" ou un "id" envoyé par le client est ignoré).
 */
function validate(schema: z.ZodTypeAny, source: "body" | "params" | "query") {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      res.status(400).json({ errors: result.error.flatten().fieldErrors });
      return;
    }
    if (source === "body") req.body = result.data;
    next();
  };
}

export const validateSignup = validate(signupSchema, "body");
export const validateLogin = validate(loginSchema, "body");
export const validateBook = validate(bookSchema, "body");
export const validateIdParam = validate(idParamSchema, "params");
export const validateBookQuery = validate(bookQuerySchema, "query");
