import { AppDataSource } from "../data-source";
import { Book } from "../entities/book.entity";

const repo = () => AppDataSource.getRepository(Book);

export type BookData = {
  title: string;
  author: string;
  description?: string | null;
  publishedYear: number;
  categoryId: string;
};

export const bookRepository = {
  // Jointure avec la catégorie (relations) ; paramètres toujours liés par TypeORM
  findAll(categoryId?: string): Promise<Book[]> {
    return repo().find({
      where: categoryId ? { categoryId } : {},
      relations: { category: true },
      order: { title: "ASC" },
    });
  },

  findById(id: string): Promise<Book | null> {
    return repo().findOne({ where: { id }, relations: { category: true } });
  },

  async create(data: BookData): Promise<Book> {
    const saved = await repo().save(repo().create(data));
    return (await this.findById(saved.id)) as Book;
  },

  async update(id: string, data: BookData): Promise<Book | null> {
    const book = await repo().findOneBy({ id });
    if (!book) return null;
    repo().merge(book, { description: null, ...data });
    await repo().save(book);
    return this.findById(id);
  },

  async remove(id: string): Promise<boolean> {
    const result = await repo().delete({ id });
    return (result.affected ?? 0) > 0;
  },
};
