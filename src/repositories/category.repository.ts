import { AppDataSource } from "../data-source";
import { Category } from "../entities/category.entity";

const repo = () => AppDataSource.getRepository(Category);

export const categoryRepository = {
  findAll(): Promise<Category[]> {
    return repo().find({ order: { name: "ASC" } });
  },

  findById(id: string): Promise<Category | null> {
    return repo().findOneBy({ id });
  },
};
