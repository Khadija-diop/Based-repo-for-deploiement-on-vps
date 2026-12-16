import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Relation,
  UpdateDateColumn,
} from "typeorm";
import { Category } from "./category.entity";

@Entity({ name: "books" })
export class Book {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "title", type: "varchar", length: 200 })
  title!: string;

  @Column({ name: "author", type: "varchar", length: 120 })
  author!: string;

  @Column({ name: "description", type: "text", nullable: true })
  description!: string | null;

  @Column({ name: "published_year", type: "int" })
  publishedYear!: number;

  @Column({ name: "category_id", type: "uuid" })
  categoryId!: string;

  // Jointure : un livre appartient à une catégorie, une catégorie a plusieurs livres
  @ManyToOne(() => Category, (category) => category.books, {
    nullable: false,
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "category_id" })
  category!: Relation<Category>;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
