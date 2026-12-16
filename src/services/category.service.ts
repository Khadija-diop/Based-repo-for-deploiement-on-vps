import { NotFoundError } from "../errors";
import { categoryRepository } from "../repositories/category.repository";

export const categoryService = {
  list() {
    return categoryRepository.findAll();
  },

  async get(id: string) {
    const category = await categoryRepository.findById(id);
    if (!category) throw new NotFoundError("Category");
    return category;
  },
};
