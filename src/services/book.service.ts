import { CategoryNotFoundError, NotFoundError } from "../errors";
import { BookData, bookRepository } from "../repositories/book.repository";
import { categoryRepository } from "../repositories/category.repository";

async function assertCategoryExists(categoryId: string) {
  if (!(await categoryRepository.findById(categoryId))) {
    throw new CategoryNotFoundError();
  }
}

export const bookService = {
  list(categoryId?: string) {
    return bookRepository.findAll(categoryId);
  },

  async get(id: string) {
    const book = await bookRepository.findById(id);
    if (!book) throw new NotFoundError("Book");
    return book;
  },

  async create(data: BookData) {
    await assertCategoryExists(data.categoryId);
    return bookRepository.create(data);
  },

  async update(id: string, data: BookData) {
    await assertCategoryExists(data.categoryId);
    const book = await bookRepository.update(id, data);
    if (!book) throw new NotFoundError("Book");
    return book;
  },

  async remove(id: string) {
    if (!(await bookRepository.remove(id))) throw new NotFoundError("Book");
  },
};
