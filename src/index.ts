import "reflect-metadata";
import express from "express";
import { AppDataSource } from "./data-source";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import { authRouter, bookRouter, categoryRouter } from "./router";

async function main() {
  await AppDataSource.initialize();
  console.log("Connecté à PostgreSQL (migrations à jour)");

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use("/auth", authRouter);
  app.use("/categories", categoryRouter);
  app.use("/books", bookRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => console.log(`API démarrée sur http://localhost:${port}`));
}

main().catch((err) => {
  console.error("Échec du démarrage", err);
  process.exit(1);
});
