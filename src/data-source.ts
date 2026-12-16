import { DataSource } from "typeorm";
import { Book } from "./entities/book.entity";
import { Category } from "./entities/category.entity";
import { User } from "./entities/user.entity";

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? "postgres",
  password: process.env.DB_PASSWORD ?? "postgres",
  database: process.env.DB_NAME ?? "app",
  entities: [User, Category, Book],
  // Le schéma est piloté par les migrations (plus de synchronize)
  synchronize: false,
  migrations: [__dirname + "/migrations/*.{ts,js}"],
  migrationsRun: true,
});
